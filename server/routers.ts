import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  COOKIE_NAME,
  CURRENCIES,
  EXPENSE_CATEGORIES,
  PACKING_CATEGORIES,
} from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import {
  getTripsByUserId,
  getTripById,
  createTrip,
  updateTrip,
  deleteTrip,
  getAttractionsByTrip,
  createAttractionV2,
  updateAttractionV2,
  deleteAttractionV2,
  getDaysByTrip,
  createItineraryDays,
  getScheduleByTrip,
  updateItineraryDay,
  getDayWithAttractionsV2,
  addAttractionToDayV2,
  removeAttractionFromDayV2,
  reorderAttractionInDayV2,
  toggleVoteV2,
  getUserVotesV2,
  removeCollaborator,
  getCollaboratorsByTrip,
  getExpensesByTrip,
  getExpenseById,
  createExpense,
  updateExpense,
  deleteExpense,
  getPackingItemsByTrip,
  getPackingItemById,
  createPackingItems,
  updatePackingItem,
  deletePackingItem,
  setAllPackingItemsPacked,
} from "./db";
import { makeRequest } from "./_core/map";

async function requireOwnTrip(tripId: number, userId: number) {
  const trip = await getTripById(tripId);
  if (!trip || trip.ownerId !== userId) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Trip not found" });
  }
  return trip;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function addDaysToIsoDate(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ─── Trips Router ─────────────────────────────────────────────────────────────

const tripsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return getTripsByUserId(ctx.user.id);
  }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(255),
        description: z.string().max(2000).optional(),
        startDate: isoDate.optional(),
        numDays: z.number().int().min(1).max(60).default(5),
        location: z.string().trim().max(255).optional(),
        locationLat: z.number().optional(),
        locationLng: z.number().optional(),
        travelers: z.number().int().min(1).max(50).default(1),
        currency: z.enum(CURRENCIES).default("EUR"),
        budget: z.number().nonnegative().max(9_999_999_999).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const endDate = input.startDate
        ? addDaysToIsoDate(input.startDate, input.numDays - 1)
        : undefined;
      const tripId = await createTrip({
        ...input,
        location: input.location || undefined,
        endDate,
        ownerId: ctx.user.id,
      });
      await createItineraryDays(
        Array.from({ length: input.numDays }, (_, i) => ({
          tripId,
          dayNumber: i + 1,
          label: `Dia ${i + 1}`,
          date: input.startDate ? addDaysToIsoDate(input.startDate, i) : undefined,
        }))
      );
      return getTripById(tripId);
    }),

  get: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Trip not found");
      return trip;
    }),

  update: protectedProcedure
    .input(
      z.object({
        tripId: z.number(),
        name: z.string().trim().min(1).max(255).optional(),
        description: z.string().max(2000).optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        location: z.string().trim().max(255).optional(),
        budget: z.number().nonnegative().max(9_999_999_999).nullable().optional(),
        currency: z.enum(CURRENCIES).optional(),
        travelers: z.number().int().min(1).max(50).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireOwnTrip(input.tripId, ctx.user.id);
      const { tripId, ...data } = input;
      await updateTrip(tripId, data);
      return getTripById(tripId);
    }),

  delete: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Trip not found");
      await deleteTrip(input.tripId);
      return { success: true };
    }),
});

// ─── Attractions Router (V2) ──────────────────────────────────────────────────

const attractionsRouter = router({
  listByTrip: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Trip not found");
      const attractions = await getAttractionsByTrip(input.tripId);
      const ids = attractions.map((a) => a.id);
      const userVotes = ids.length > 0 ? await getUserVotesV2(ctx.user.id) : [];
      const userVoteSet = new Set(userVotes.map((v) => v.attractionId));
      return attractions.map((a) => ({
        ...a,
        userVoted: userVoteSet.has(a.id),
      }));
    }),

  create: protectedProcedure
    .input(
      z.object({
        tripId: z.number(),
        name: z.string().min(1),
        description: z.string().optional(),
        address: z.string().optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
        placeId: z.string().optional(),
        photoUrl: z.string().optional(),
        rating: z.number().optional(),
        type: z.enum(["attraction", "accommodation"]).default("attraction"),
        category: z.string().optional(),
        website: z.string().optional(),
        phoneNumber: z.string().optional(),
        status: z.enum(["idea", "confirmed"]).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Trip not found");
      const { tripId, ...data } = input;
      const id = await createAttractionV2({
        ...data,
        tripId,
        status: data.status ?? "idea",
        createdBy: ctx.user.id,
      });
      const db = await (await import("./db")).getDb();
      if (db) {
        const { attractionsV2 } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        const result = await db.select().from(attractionsV2).where(eq(attractionsV2.id, id)).limit(1);
        return result[0];
      }
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().optional(),
        description: z.string().optional(),
        address: z.string().optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
        photoUrl: z.string().optional(),
        rating: z.number().optional(),
        status: z.enum(["idea", "confirmed"]).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      await updateAttractionV2(id, data);
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      await deleteAttractionV2(input.id);
      return { success: true };
    }),

  vote: protectedProcedure
    .input(z.object({ attractionId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const added = await toggleVoteV2(ctx.user.id, input.attractionId);
      return { added };
    }),

  searchPlaces: publicProcedure
    .input(z.object({ query: z.string().min(1), near: z.string().max(255).optional() }))
    .query(async ({ input }) => {
      try {
        const data = await makeRequest<{
          results: Array<{
            place_id: string;
            name: string;
            formatted_address: string;
            geometry: { location: { lat: number; lng: number } };
            rating?: number;
            photos?: Array<{ photo_reference: string }>;
            types?: string[];
          }>;
          status: string;
        }>("/maps/api/place/textsearch/json", {
          query: input.near ? `${input.query} ${input.near}` : input.query,
          language: "pt",
        });
        if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
          console.error("Places API error:", data.status);
          return [];
        }
        return (data.results ?? []).slice(0, 8).map((r) => ({
          placeId: r.place_id,
          name: r.name,
          address: r.formatted_address,
          lat: r.geometry.location.lat,
          lng: r.geometry.location.lng,
          rating: r.rating,
          photoReference: r.photos?.[0]?.photo_reference,
          category: r.types?.[0],
        }));
      } catch (err) {
        console.error("searchPlaces error:", err);
        return [];
      }
    }),

  getPlacePhoto: publicProcedure
    .input(z.object({ photoReference: z.string(), maxWidth: z.number().default(400) }))
    .query(async ({ input }) => {
      const url = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=${input.maxWidth}&photo_reference=${input.photoReference}`;
      return { url };
    }),
});

// ─── Itinerary Router (V2) ────────────────────────────────────────────────────

const itineraryRouter = router({
  getDays: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Trip not found");
      return getDaysByTrip(input.tripId);
    }),

  updateDay: protectedProcedure
    .input(
      z.object({
        dayId: z.number(),
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        accommodationId: z.number().nullable().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { dayId, ...data } = input;
      await updateItineraryDay(dayId, data);
      return { success: true };
    }),

  assignToDay: protectedProcedure
    .input(
      z.object({
        attractionId: z.number(),
        dayId: z.number(),
        order: z.number().default(0),
        time: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await addAttractionToDayV2(input.attractionId, input.dayId, input.order, input.time);
      return { success: true };
    }),

  removeFromDay: protectedProcedure
    .input(z.object({ attractionId: z.number() }))
    .mutation(async ({ input }) => {
      await removeAttractionFromDayV2(input.attractionId);
      return { success: true };
    }),

  getSchedule: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireOwnTrip(input.tripId, ctx.user.id);
      return getScheduleByTrip(input.tripId);
    }),

  reorder: protectedProcedure
    .input(
      z.object({
        dayId: z.number(),
        orderedAttractionIds: z.array(z.number()),
      })
    )
    .mutation(async ({ input }) => {
      await reorderAttractionInDayV2(input.dayId, input.orderedAttractionIds);
      return { success: true };
    }),

  getDirections: publicProcedure
    .input(
      z.object({
        waypoints: z.array(
          z.object({
            lat: z.number(),
            lng: z.number(),
            name: z.string(),
          })
        ),
      })
    )
    .query(async ({ input }) => {
      if (input.waypoints.length < 2) return null;
      try {
        const origin = `${input.waypoints[0].lat},${input.waypoints[0].lng}`;
        const destination = `${input.waypoints[input.waypoints.length - 1].lat},${input.waypoints[input.waypoints.length - 1].lng}`;
        const middle = input.waypoints.slice(1, -1);
        const waypointsStr = middle
          .map((w) => `${w.lat},${w.lng}`)
          .join("|");
        const params: Record<string, string> = {
          origin,
          destination,
          mode: "driving",
          language: "pt",
        };
        if (waypointsStr) params.waypoints = waypointsStr;
        const data = await makeRequest<{
          routes: Array<{
            legs: Array<{
              distance: { text: string; value: number };
              duration: { text: string; value: number };
              start_address: string;
              end_address: string;
            }>;
            overview_polyline: { points: string };
          }>;
          status: string;
        }>("/maps/api/directions/json", params);
        if (data.status !== "OK" || !data.routes[0]) return null;
        const route = data.routes[0];
        const totalDistance = route.legs.reduce((sum, l) => sum + l.distance.value, 0);
        const totalDuration = route.legs.reduce((sum, l) => sum + l.duration.value, 0);
        return {
          polyline: route.overview_polyline.points,
          legs: route.legs.map((l) => ({
            distance: l.distance.text,
            duration: l.duration.text,
          })),
          totalDistance: (totalDistance / 1000).toFixed(1) + " km",
          totalDuration: Math.round(totalDuration / 60) + " min",
        };
      } catch (err) {
        console.error("getDirections error:", err);
        return null;
      }
    }),
});

// ─── Export Router ────────────────────────────────────────────────────────────

const exportRouter = router({
  exportToGoogleDrive: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Trip not found");
      
      // Generate document content
      let content = `# Roteiro de Viagem: ${trip.name}\n\n`;
      if (trip.description) content += `${trip.description}\n\n`;
      if (trip.startDate) content += `**Data:** ${trip.startDate} a ${trip.endDate}\n\n`;
      
      const days = await getDaysByTrip(input.tripId);
      for (const day of days) {
        content += `## ${day.label || `Dia ${day.dayNumber}`}\n`;
        if (day.date) content += `**Data:** ${day.date}\n`;
        if (day.startTime) content += `**Horário:** ${day.startTime} - ${day.endTime || "Aberto"}\n`;
        
        const dayData = await getDayWithAttractionsV2(day.id);
        if (dayData?.attractions && dayData.attractions.length > 0) {
          content += `\n### Atrações\n`;
          for (const attr of dayData.attractions) {
            content += `- **${attr.name}** (${attr.type})\n`;
            if (attr.time) content += `  - Horário: ${attr.time}\n`;
            if (attr.address) content += `  - Endereço: ${attr.address}\n`;
            if (attr.rating) content += `  - Avaliação: ${attr.rating}⭐\n`;
          }
        }
        
        if (day.accommodationId) {
          const db = await (await import("./db")).getDb();
          if (db) {
            const { attractionsV2 } = await import("../drizzle/schema");
            const { eq } = await import("drizzle-orm");
            const acc = await db.select().from(attractionsV2).where(eq(attractionsV2.id, day.accommodationId)).limit(1);
            if (acc[0]) {
              content += `\n### Alojamento\n`;
              content += `- **${acc[0].name}**\n`;
              if (acc[0].address) content += `  - Endereço: ${acc[0].address}\n`;
              if (acc[0].phoneNumber) content += `  - Telefone: ${acc[0].phoneNumber}\n`;
            }
          }
        }
        
        content += `\n`;
      }
      
      // For now, return the content as a string
      // In production, this would integrate with Google Drive API
      return {
        success: true,
        documentContent: content,
        message: "Documento gerado. Integração com Google Drive em desenvolvimento.",
      };
    }),
});

// ─── Collaborators Router ────────────────────────────────────────────────────

const collaboratorsRouter = router({
  add: protectedProcedure
    .input(
      z.object({
        tripId: z.number(),
        userEmail: z.string().email(),
        role: z.enum(["owner", "editor", "viewer"]).default("editor"),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Not authorized");
      // In production, lookup user by email
      // For now, just return success
      return { success: true };
    }),

  list: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Not authorized");
      return getCollaboratorsByTrip(input.tripId);
    }),

  remove: protectedProcedure
    .input(z.object({ tripId: z.number(), userId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const trip = await getTripById(input.tripId);
      if (!trip || trip.ownerId !== ctx.user.id) throw new Error("Not authorized");
      await removeCollaborator(input.tripId, input.userId);
      return { success: true };
    }),
});

// ─── Budget Router ───────────────────────────────────────────────────────────

const money = z.number().positive().max(9_999_999_999);

async function requireOwnExpense(id: number, userId: number) {
  const expense = await getExpenseById(id);
  if (!expense) throw new TRPCError({ code: "NOT_FOUND", message: "Expense not found" });
  await requireOwnTrip(expense.tripId, userId);
  return expense;
}

const budgetRouter = router({
  listExpenses: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireOwnTrip(input.tripId, ctx.user.id);
      return getExpensesByTrip(input.tripId);
    }),

  addExpense: protectedProcedure
    .input(
      z.object({
        tripId: z.number(),
        title: z.string().trim().min(1).max(255),
        amount: money,
        category: z.enum(EXPENSE_CATEGORIES),
        isPaid: z.boolean().default(false),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireOwnTrip(input.tripId, ctx.user.id);
      const id = await createExpense({ ...input, createdBy: ctx.user.id });
      return getExpenseById(id);
    }),

  updateExpense: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        title: z.string().trim().min(1).max(255).optional(),
        amount: money.optional(),
        category: z.enum(EXPENSE_CATEGORIES).optional(),
        isPaid: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireOwnExpense(input.id, ctx.user.id);
      const { id, ...data } = input;
      await updateExpense(id, data);
      return getExpenseById(id);
    }),

  deleteExpense: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireOwnExpense(input.id, ctx.user.id);
      await deleteExpense(input.id);
      return { success: true };
    }),
});

// ─── Packing Router ──────────────────────────────────────────────────────────

const packingItemInput = z.object({
  name: z.string().trim().min(1).max(255),
  category: z.enum(PACKING_CATEGORIES),
  quantity: z.number().int().min(1).max(99).default(1),
});

async function requireOwnPackingItem(id: number, userId: number) {
  const item = await getPackingItemById(id);
  if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Item not found" });
  await requireOwnTrip(item.tripId, userId);
  return item;
}

const packingRouter = router({
  list: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireOwnTrip(input.tripId, ctx.user.id);
      return getPackingItemsByTrip(input.tripId);
    }),

  // Ignora itens que já estão na lista (mesmo nome), para as sugestões não duplicarem.
  addItems: protectedProcedure
    .input(z.object({ tripId: z.number(), items: z.array(packingItemInput).min(1).max(100) }))
    .mutation(async ({ input, ctx }) => {
      await requireOwnTrip(input.tripId, ctx.user.id);
      const existing = await getPackingItemsByTrip(input.tripId);
      const seen = new Set(existing.map((i) => i.name.toLocaleLowerCase("pt-BR")));
      const rows = input.items.filter((item) => {
        const key = item.name.toLocaleLowerCase("pt-BR");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      await createPackingItems(rows.map((item) => ({ ...item, tripId: input.tripId })));
      return { added: rows.length };
    }),

  updateItem: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().trim().min(1).max(255).optional(),
        category: z.enum(PACKING_CATEGORIES).optional(),
        quantity: z.number().int().min(1).max(99).optional(),
        isPacked: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireOwnPackingItem(input.id, ctx.user.id);
      const { id, ...data } = input;
      await updatePackingItem(id, data);
      return { success: true };
    }),

  removeItem: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireOwnPackingItem(input.id, ctx.user.id);
      await deletePackingItem(input.id);
      return { success: true };
    }),

  setAllPacked: protectedProcedure
    .input(z.object({ tripId: z.number(), isPacked: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      await requireOwnTrip(input.tripId, ctx.user.id);
      await setAllPackingItemsPacked(input.tripId, input.isPacked);
      return { success: true };
    }),
});

// ─── App Router ───────────────────────────────────────────────────────────────

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  trips: tripsRouter,
  attractions: attractionsRouter,
  itinerary: itineraryRouter,
  export: exportRouter,
  collaborators: collaboratorsRouter,
  budget: budgetRouter,
  packing: packingRouter,
});

export type AppRouter = typeof appRouter;
