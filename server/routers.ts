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
  setDayCities,
  getFlightsByTrip,
  getTripCities,
  saveTripCity,
  replaceFlights,
  getDayWithAttractionsV2,
  addAttractionToDayV2,
  removeAttractionFromDayV2,
  reorderAttractionInDayV2,
  toggleVoteV2,
  getUserVotesV2,
  addCollaborator,
  removeCollaborator,
  getCollaboratorRole,
  getCollaboratorUsers,
  getUserTripsAsCollaborator,
  getUserById,
  getUserByEmail,
  getUserNames,
  getAttractionV2ById,
  getItineraryDayById,
  getInvitesByTrip,
  createInvite,
  deleteInvite,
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
import {
  computeRoute,
  findCity,
  mapsConfigured,
  placesSearchAvailable,
  searchAirports,
  searchPlaces,
} from "./_core/map";
import { cityKey } from "@shared/cities";
import { publicUser, registerAccount, signIn } from "./accounts";
import type { Trip } from "../drizzle/schema";
import { flightAirport, flightsFor, flightWhen } from "@shared/flights";

// ─── Access ──────────────────────────────────────────────────────────────────
// The owner and the people they add (editors) can change everything in a trip;
// only the owner can delete it or manage who is in it. Everyone else gets
// "not found", so trip ids reveal nothing.

type TripRole = "owner" | "editor";

async function requireTrip(tripId: number, userId: number): Promise<{ trip: Trip; role: TripRole }> {
  const trip = await getTripById(tripId);
  if (trip?.ownerId === userId) return { trip, role: "owner" };
  if (trip && (await getCollaboratorRole(tripId, userId))) return { trip, role: "editor" };
  throw new TRPCError({ code: "NOT_FOUND", message: "Trip not found" });
}

async function requireTripOwner(tripId: number, userId: number) {
  const { trip, role } = await requireTrip(tripId, userId);
  if (role !== "owner") throw new TRPCError({ code: "FORBIDDEN", message: "Only the trip owner can do this" });
  return trip;
}

async function requireAttraction(id: number, userId: number) {
  const attraction = await getAttractionV2ById(id);
  if (!attraction) throw new TRPCError({ code: "NOT_FOUND", message: "Attraction not found" });
  await requireTrip(attraction.tripId, userId);
  return attraction;
}

async function requireDay(id: number, userId: number) {
  const day = await getItineraryDayById(id);
  if (!day) throw new TRPCError({ code: "NOT_FOUND", message: "Day not found" });
  await requireTrip(day.tripId, userId);
  return day;
}

function requireSameTrip(a: { tripId: number }, b: { tripId: number }) {
  if (a.tripId !== b.tripId) throw new TRPCError({ code: "BAD_REQUEST", message: "Not in the same trip" });
}

const emailInput = z.string().trim().toLowerCase().pipe(z.email().max(320));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function addDaysToIsoDate(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ─── Trips Router ─────────────────────────────────────────────────────────────

const tripsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const owned = await getTripsByUserId(ctx.user.id);
    const shared = await getUserTripsAsCollaborator(ctx.user.id);
    const ownerNames = await getUserNames(Array.from(new Set(shared.map((trip) => trip.ownerId))));
    return [
      ...owned.map((trip) => ({ ...trip, role: "owner" as TripRole, ownerName: null as string | null })),
      ...shared.map((trip) => ({ ...trip, role: "editor" as TripRole, ownerName: ownerNames.get(trip.ownerId) ?? null })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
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
      const { trip, role } = await requireTrip(input.tripId, ctx.user.id);
      return { ...trip, role };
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
      const { role } = await requireTrip(input.tripId, ctx.user.id);
      const { tripId, ...data } = input;
      await updateTrip(tripId, data);
      const trip = await getTripById(tripId);
      return trip ? { ...trip, role } : undefined;
    }),

  delete: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireTripOwner(input.tripId, ctx.user.id);
      await deleteTrip(input.tripId);
      return { success: true };
    }),
});

// ─── Attractions Router (V2) ──────────────────────────────────────────────────

const attractionsRouter = router({
  listByTrip: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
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
      await requireTrip(input.tripId, ctx.user.id);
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
    .mutation(async ({ input, ctx }) => {
      await requireAttraction(input.id, ctx.user.id);
      const { id, ...data } = input;
      await updateAttractionV2(id, data);
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireAttraction(input.id, ctx.user.id);
      await deleteAttractionV2(input.id);
      return { success: true };
    }),

  vote: protectedProcedure
    .input(z.object({ attractionId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireAttraction(input.attractionId, ctx.user.id);
      const added = await toggleVoteV2(ctx.user.id, input.attractionId);
      return { added };
    }),

  searchPlaces: publicProcedure
    .input(z.object({ query: z.string().min(1), near: z.string().max(255).optional() }))
    .query(async ({ input }) => {
      if (!mapsConfigured()) return [];
      try {
        return await searchPlaces(input.near ? `${input.query} ${input.near}` : input.query);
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
      await requireTrip(input.tripId, ctx.user.id);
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
    .mutation(async ({ input, ctx }) => {
      const day = await requireDay(input.dayId, ctx.user.id);
      if (input.accommodationId != null) {
        requireSameTrip(day, await requireAttraction(input.accommodationId, ctx.user.id));
      }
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
    .mutation(async ({ input, ctx }) => {
      const attraction = await requireAttraction(input.attractionId, ctx.user.id);
      requireSameTrip(attraction, await requireDay(input.dayId, ctx.user.id));
      await addAttractionToDayV2(input.attractionId, input.dayId, input.order, input.time);
      return { success: true };
    }),

  removeFromDay: protectedProcedure
    .input(z.object({ attractionId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireAttraction(input.attractionId, ctx.user.id);
      await removeAttractionFromDayV2(input.attractionId);
      return { success: true };
    }),

  getSchedule: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
      return getScheduleByTrip(input.tripId);
    }),

  // The city of any number of days in one go; an empty name clears it.
  setCities: protectedProcedure
    .input(
      z.object({
        tripId: z.number(),
        days: z
          .array(
            z.object({
              dayId: z.number(),
              city: z.string().trim().max(120).transform((city) => city.replace(/\s+/g, " ")),
            })
          )
          .min(1)
          .max(100),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
      const tripDayIds = new Set((await getDaysByTrip(input.tripId)).map((day) => day.id));
      if (input.days.some((day) => !tripDayIds.has(day.dayId))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Day not in this trip" });
      }
      await setDayCities(input.days.map((day) => ({ dayId: day.dayId, city: day.city || null })));
      return getDaysByTrip(input.tripId);
    }),

  // Where the trip's cities are on the map. Cities not looked up yet are looked up once (when a
  // Google key is set); a failed request is not stored, so it is tried again next time.
  cityPlaces: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      const { trip } = await requireTrip(input.tripId, ctx.user.id);
      let places = await getTripCities(trip.id);
      if (placesSearchAvailable()) {
        const known = new Set(places.map((place) => place.nameKey));
        const missing = new Map<string, string>();
        for (const day of await getDaysByTrip(trip.id)) {
          if (day.city && !known.has(cityKey(day.city))) missing.set(cityKey(day.city), day.city);
        }
        for (const [nameKey, name] of Array.from(missing).slice(0, 15)) {
          try {
            const hit = await findCity(name, trip.location);
            await saveTripCity({ tripId: trip.id, nameKey, ...(hit ?? {}) });
          } catch (err) {
            console.error("findCity error:", err);
          }
        }
        if (missing.size > 0) places = await getTripCities(trip.id);
      }
      return places.map(({ nameKey, address, lat, lng }) => ({ nameKey, address, lat, lng }));
    }),

  reorder: protectedProcedure
    .input(
      z.object({
        dayId: z.number(),
        orderedAttractionIds: z.array(z.number()),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireDay(input.dayId, ctx.user.id);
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
      if (!mapsConfigured()) return null;
      try {
        return await computeRoute(input.waypoints);
      } catch (err) {
        console.error("getDirections error:", err);
        return null;
      }
    }),
});

// ─── Flights Router ──────────────────────────────────────────────────────────

// Optional free text: tidied, and blank becomes null.
const optionalText = (max: number, upper = false) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => {
      const tidy = value.replace(/\s+/g, " ");
      return (upper ? tidy.toUpperCase() : tidy) || null;
    })
    .nullable()
    .optional();
const optionalDate = z.union([isoDate, z.literal("")]).nullable().optional().transform((value) => value || null);
const optionalTime = z
  .union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), z.literal("")])
  .nullable()
  .optional()
  .transform((value) => value || null);

const flightInput = z.object({
  direction: z.enum(["arrival", "departure"]),
  flightNumber: optionalText(20, true),
  airline: optionalText(80),
  fromAirport: optionalText(80),
  toAirport: optionalText(80),
  departureDate: optionalDate,
  departureTime: optionalTime,
  arrivalDate: optionalDate,
  arrivalTime: optionalTime,
  bookingCode: optionalText(20, true),
  airportName: optionalText(160),
  airportAddress: optionalText(255),
  airportLat: z.number().min(-90).max(90).nullable().optional(),
  airportLng: z.number().min(-180).max(180).nullable().optional(),
  airportPlaceId: z.string().max(255).nullable().optional(),
});

const flightsRouter = router({
  // Airports for what the person typed; `available` is false until a Google key is set.
  searchAirports: protectedProcedure
    .input(z.object({ query: z.string().trim().min(2).max(80) }))
    .query(async ({ input }) => {
      if (!placesSearchAvailable()) return { available: false, airports: [] };
      try {
        return { available: true, airports: await searchAirports(input.query) };
      } catch (err) {
        console.error("searchAirports error:", err);
        return { available: true, airports: [] };
      }
    }),

  list: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
      return getFlightsByTrip(input.tripId);
    }),

  // Replaces the trip's flights with the ones sent, in order; blank ones are dropped.
  save: protectedProcedure
    .input(z.object({ tripId: z.number(), flights: z.array(flightInput).max(12) }))
    .mutation(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
      const filled = input.flights.filter((flight) =>
        Object.entries(flight).some(([key, value]) => key !== "direction" && value)
      );
      const next = { arrival: 0, departure: 0 };
      await replaceFlights(
        input.tripId,
        filled.map((flight) => ({ ...flight, position: next[flight.direction]++ }))
      );
      return getFlightsByTrip(input.tripId);
    }),
});

// ─── Export Router ────────────────────────────────────────────────────────────

const exportRouter = router({
  exportToGoogleDrive: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const { trip } = await requireTrip(input.tripId, ctx.user.id);

      // Generate document content
      let content = `# Roteiro de Viagem: ${trip.name}\n\n`;
      if (trip.description) content += `${trip.description}\n\n`;
      if (trip.startDate) content += `**Data:** ${trip.startDate} a ${trip.endDate}\n\n`;
      
      const tripFlights = await getFlightsByTrip(input.tripId);
      if (tripFlights.length > 0) {
        content += `## Voos\n`;
        for (const direction of ["arrival", "departure"] as const) {
          for (const f of flightsFor(tripFlights, direction)) {
            const when = flightWhen(f);
            const parts = [
              flightAirport(f),
              f.airportAddress,
              [when.date, when.time].filter(Boolean).join(" "),
              [f.airline, f.flightNumber].filter(Boolean).join(" "),
              f.bookingCode && `localizador ${f.bookingCode}`,
            ].filter(Boolean);
            content += `- **${direction === "arrival" ? "Chegada" : "Partida"}:** ${parts.join(", ")}\n`;
          }
        }
        content += `\n`;
      }

      const days = await getDaysByTrip(input.tripId);
      for (const day of days) {
        content += `## ${day.label || `Dia ${day.dayNumber}`}\n`;
        if (day.date) content += `**Data:** ${day.date}\n`;
        if (day.city) content += `**Cidade:** ${day.city}\n`;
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

// ─── Sharing Router ──────────────────────────────────────────────────────────

const sharingRouter = router({
  members: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      const { trip, role } = await requireTrip(input.tripId, ctx.user.id);
      const [owner, collaborators, invites] = await Promise.all([
        getUserById(trip.ownerId),
        getCollaboratorUsers(trip.id),
        getInvitesByTrip(trip.id),
      ]);
      return {
        role,
        owner: { userId: trip.ownerId, name: owner?.name ?? null, email: owner?.email ?? null },
        collaborators,
        invites,
      };
    }),

  // Someone with an account joins right away; any other email waits until it signs up.
  invite: protectedProcedure
    .input(z.object({ tripId: z.number(), email: emailInput }))
    .mutation(async ({ input, ctx }) => {
      const trip = await requireTripOwner(input.tripId, ctx.user.id);
      const user = await getUserByEmail(input.email);
      if (user?.id === trip.ownerId) throw new TRPCError({ code: "CONFLICT", message: "Already in this trip" });
      if (user) {
        await addCollaborator(trip.id, user.id, "editor");
        return { status: "added" as const, name: user.name };
      }
      await createInvite(trip.id, input.email, ctx.user.id);
      return { status: "invited" as const, name: null };
    }),

  removeMember: protectedProcedure
    .input(z.object({ tripId: z.number(), userId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const trip = await requireTripOwner(input.tripId, ctx.user.id);
      if (input.userId === trip.ownerId) throw new TRPCError({ code: "BAD_REQUEST", message: "The owner stays" });
      await removeCollaborator(trip.id, input.userId);
      return { success: true };
    }),

  cancelInvite: protectedProcedure
    .input(z.object({ tripId: z.number(), email: emailInput }))
    .mutation(async ({ input, ctx }) => {
      const trip = await requireTripOwner(input.tripId, ctx.user.id);
      await deleteInvite(trip.id, input.email);
      return { success: true };
    }),

  leave: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const { role } = await requireTrip(input.tripId, ctx.user.id);
      if (role === "owner") throw new TRPCError({ code: "BAD_REQUEST", message: "The owner cannot leave" });
      await removeCollaborator(input.tripId, ctx.user.id);
      return { success: true };
    }),
});

// ─── Budget Router ───────────────────────────────────────────────────────────

const money = z.number().positive().max(9_999_999_999);

async function requireExpense(id: number, userId: number) {
  const expense = await getExpenseById(id);
  if (!expense) throw new TRPCError({ code: "NOT_FOUND", message: "Expense not found" });
  await requireTrip(expense.tripId, userId);
  return expense;
}

const budgetRouter = router({
  listExpenses: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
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
      await requireTrip(input.tripId, ctx.user.id);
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
      await requireExpense(input.id, ctx.user.id);
      const { id, ...data } = input;
      await updateExpense(id, data);
      return getExpenseById(id);
    }),

  deleteExpense: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireExpense(input.id, ctx.user.id);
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

async function requirePackingItem(id: number, userId: number) {
  const item = await getPackingItemById(id);
  if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Item not found" });
  await requireTrip(item.tripId, userId);
  return item;
}

const packingRouter = router({
  list: protectedProcedure
    .input(z.object({ tripId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
      return getPackingItemsByTrip(input.tripId);
    }),

  // Ignora itens que já estão na lista (mesmo nome), para as sugestões não duplicarem.
  addItems: protectedProcedure
    .input(z.object({ tripId: z.number(), items: z.array(packingItemInput).min(1).max(100) }))
    .mutation(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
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
      await requirePackingItem(input.id, ctx.user.id);
      const { id, ...data } = input;
      await updatePackingItem(id, data);
      return { success: true };
    }),

  removeItem: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requirePackingItem(input.id, ctx.user.id);
      await deletePackingItem(input.id);
      return { success: true };
    }),

  setAllPacked: protectedProcedure
    .input(z.object({ tripId: z.number(), isPacked: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      await requireTrip(input.tripId, ctx.user.id);
      await setAllPackingItemsPacked(input.tripId, input.isPacked);
      return { success: true };
    }),
});

// ─── App Router ───────────────────────────────────────────────────────────────

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => (ctx.user ? publicUser(ctx.user) : null)),
    register: publicProcedure
      .input(
        z.object({
          name: z.string().trim().min(1).max(80),
          email: emailInput,
          password: z.string().min(8).max(200),
        })
      )
      .mutation(({ ctx, input }) => registerAccount(ctx, input)),
    login: publicProcedure
      .input(z.object({ email: emailInput, password: z.string().min(1).max(200) }))
      .mutation(({ ctx, input }) => signIn(ctx, input)),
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
  flights: flightsRouter,
  sharing: sharingRouter,
  budget: budgetRouter,
  packing: packingRouter,
});

export type AppRouter = typeof appRouter;
