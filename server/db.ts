import { eq, desc, asc, and, inArray, isNotNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  attractions,
  InsertAttraction,
  itineraryDays,
  attractionDays,
  votes,
  trips,
  InsertTrip,
  Trip,
  attractionsV2,
  InsertAttractionV2,
  AttractionV2,
  itineraryDaysV2,
  ItineraryDayV2,
  attractionDaysV2,
  AttractionDayV2,
  votesV2,
  VoteV2,
  tripCollaborators,
  InsertTripCollaborator,
  tripInvites,
  tripCities,
  flights,
  Flight,
  InsertFlight,
  expenses,
  Expense,
  InsertExpense,
  packingItems,
  PackingItem,
  InsertPackingItem,
} from "../drizzle/schema";
import type { PoolOptions } from "mysql2";
import { ENV } from "./_core/env";

// TiDB Cloud, the free database in DEPLOY.md, refuses connections without TLS,
// and the connection string it hands out does not always ask for it. TLS is
// switched on for its hosts, or for any host with DATABASE_SSL=true, unless the
// URL already carries an ssl parameter of its own.
export function poolOptionsFor(url: string, forceTls = process.env.DATABASE_SSL === "true"): PoolOptions {
  const { hostname, searchParams } = new URL(url);
  const wantsTls = forceTls || hostname.endsWith(".tidbcloud.com");
  if (!wantsTls || searchParams.has("ssl")) return { uri: url };
  return { uri: url, ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true } };
}

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle({ connection: poolOptionsFor(process.env.DATABASE_URL) });
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;

  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── Email accounts ─────────────────────────────────────────────────────────

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result[0];
}

/** Emails are stored lowercase; pass a normalized address. */
export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return result[0];
}

export async function getUserNames(ids: number[]): Promise<Map<number, string | null>> {
  const db = await getDb();
  if (!db || ids.length === 0) return new Map();
  const rows = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids));
  return new Map(rows.map((row) => [row.id, row.name]));
}

export async function hasPasswordAccounts(): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select({ id: users.id }).from(users).where(isNotNull(users.passwordHash)).limit(1);
  return rows.length > 0;
}

export async function createPasswordUser(data: { openId: string; name: string; email: string; passwordHash: string }): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(users).values({ ...data, loginMethod: "email", lastSignedIn: new Date() });
  return result.insertId as number;
}

/** Turns an existing user (the old shared "admin" login) into an email account, keeping its trips. */
export async function convertToPasswordUser(userId: number, data: { name: string; email: string; passwordHash: string }): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(users)
    .set({ ...data, loginMethod: "email", lastSignedIn: new Date() })
    .where(eq(users.id, userId));
}

// ─── Attractions ────────────────────────────────────────────────────────────

export async function getAllAttractions() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(attractions).orderBy(desc(attractions.createdAt));
}

export async function getAttractionById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(attractions).where(eq(attractions.id, id)).limit(1);
  return result[0];
}

export async function createAttraction(data: InsertAttraction) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(attractions).values(data);
  return result.insertId as number;
}

export async function updateAttraction(id: number, data: Partial<InsertAttraction>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(attractions).set(data).where(eq(attractions.id, id));
}

export async function deleteAttraction(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(attractions).where(eq(attractions.id, id));
}

// ─── Itinerary Days ──────────────────────────────────────────────────────────

export async function getAllDays() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(itineraryDays).orderBy(asc(itineraryDays.dayNumber));
}

export async function getDayWithAttractions(dayId: number) {
  const db = await getDb();
  if (!db) return null;
  const dayRows = await db.select().from(itineraryDays).where(eq(itineraryDays.id, dayId)).limit(1);
  if (!dayRows[0]) return null;
  const adRows = await db
    .select()
    .from(attractionDays)
    .where(eq(attractionDays.dayId, dayId))
    .orderBy(asc(attractionDays.order));
  if (adRows.length === 0) return { day: dayRows[0], attractions: [] };
  const ids = adRows.map((r) => r.attractionId);
  const attrRows = await db.select().from(attractions).where(inArray(attractions.id, ids));
  const attrMap = new Map(attrRows.map((a) => [a.id, a]));
  const orderedAttractions = adRows.map((ad) => ({
    ...attrMap.get(ad.attractionId)!,
    order: ad.order,
    adId: ad.id,
  }));
  return { day: dayRows[0], attractions: orderedAttractions };
}

export async function getAllDaysWithAttractions() {
  const db = await getDb();
  if (!db) return [];
  const days = await db.select().from(itineraryDays).orderBy(asc(itineraryDays.dayNumber));
  const adRows = await db.select().from(attractionDays).orderBy(asc(attractionDays.order));
  if (adRows.length === 0) return days.map((d) => ({ day: d, attractions: [] }));
  const ids = Array.from(new Set(adRows.map((r) => r.attractionId)));
  const attrRows = await db.select().from(attractions).where(inArray(attractions.id, ids));
  const attrMap = new Map(attrRows.map((a) => [a.id, a]));
  return days.map((d) => ({
    day: d,
    attractions: adRows
      .filter((ad) => ad.dayId === d.id)
      .map((ad) => ({ ...attrMap.get(ad.attractionId)!, order: ad.order, adId: ad.id }))
      .filter((a) => a.id != null),
  }));
}

export async function addAttractionToDay(attractionId: number, dayId: number, order: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Remove from any existing day first
  await db.delete(attractionDays).where(eq(attractionDays.attractionId, attractionId));
  await db.insert(attractionDays).values({ attractionId, dayId, order });
}

export async function removeAttractionFromDay(attractionId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(attractionDays).where(eq(attractionDays.attractionId, attractionId));
}

export async function reorderAttractionInDay(dayId: number, orderedAttractionIds: number[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  for (let i = 0; i < orderedAttractionIds.length; i++) {
    await db
      .update(attractionDays)
      .set({ order: i })
      .where(
        and(
          eq(attractionDays.dayId, dayId),
          eq(attractionDays.attractionId, orderedAttractionIds[i])
        )
      );
  }
}

// ─── Votes ───────────────────────────────────────────────────────────────────

export async function getVotesForAttractions(attractionIds: number[]) {
  const db = await getDb();
  if (!db || attractionIds.length === 0) return [];
  return db.select().from(votes).where(inArray(votes.attractionId, attractionIds));
}

export async function getUserVotes(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(votes).where(eq(votes.userId, userId));
}

export async function toggleVote(userId: number, attractionId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db
    .select()
    .from(votes)
    .where(and(eq(votes.userId, userId), eq(votes.attractionId, attractionId)))
    .limit(1);
  if (existing.length > 0) {
    await db
      .delete(votes)
      .where(and(eq(votes.userId, userId), eq(votes.attractionId, attractionId)));
    return false; // removed
  } else {
    await db.insert(votes).values({ userId, attractionId });
    return true; // added
  }
}

// ─── Trips (V2) ──────────────────────────────────────────────────────────────

export async function createTrip(data: InsertTrip): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(trips).values(data);
  return result.insertId as number;
}

export async function getTripsByUserId(userId: number): Promise<Trip[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(trips).where(eq(trips.ownerId, userId)).orderBy(desc(trips.createdAt));
}

export async function getTripById(tripId: number): Promise<Trip | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  return result[0];
}

export async function updateTrip(tripId: number, data: Partial<InsertTrip>): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(trips).set(data).where(eq(trips.id, tripId));
}

export async function deleteTrip(tripId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(trips).where(eq(trips.id, tripId));
}

// ─── Attractions V2 ──────────────────────────────────────────────────────────

export async function getAttractionsByTrip(tripId: number): Promise<AttractionV2[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(attractionsV2).where(eq(attractionsV2.tripId, tripId)).orderBy(desc(attractionsV2.createdAt));
}

export async function createAttractionV2(data: InsertAttractionV2): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(attractionsV2).values(data);
  return result.insertId as number;
}

export async function updateAttractionV2(id: number, data: Partial<InsertAttractionV2>): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(attractionsV2).set(data).where(eq(attractionsV2.id, id));
}

export async function deleteAttractionV2(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(attractionsV2).where(eq(attractionsV2.id, id));
}

// ─── Itinerary Days V2 ───────────────────────────────────────────────────────

export async function createItineraryDays(rows: (typeof itineraryDaysV2.$inferInsert)[]): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (rows.length === 0) return;
  await db.insert(itineraryDaysV2).values(rows);
}

export async function getScheduleByTrip(tripId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: attractionDaysV2.id,
      attractionId: attractionDaysV2.attractionId,
      dayId: attractionDaysV2.dayId,
      time: attractionDaysV2.time,
    })
    .from(attractionDaysV2)
    .innerJoin(itineraryDaysV2, eq(attractionDaysV2.dayId, itineraryDaysV2.id))
    .where(eq(itineraryDaysV2.tripId, tripId))
    .orderBy(asc(attractionDaysV2.id));
}

export async function getDaysByTrip(tripId: number): Promise<ItineraryDayV2[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(itineraryDaysV2).where(eq(itineraryDaysV2.tripId, tripId)).orderBy(asc(itineraryDaysV2.dayNumber));
}

export async function updateItineraryDay(dayId: number, data: Partial<ItineraryDayV2>): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(itineraryDaysV2).set(data).where(eq(itineraryDaysV2.id, dayId));
}

export async function setDayCities(rows: { dayId: number; city: string | null }[]): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  for (const row of rows) {
    await db.update(itineraryDaysV2).set({ city: row.city }).where(eq(itineraryDaysV2.id, row.dayId));
  }
}

export async function getDayWithAttractionsV2(dayId: number) {
  const db = await getDb();
  if (!db) return null;
  const dayRows = await db.select().from(itineraryDaysV2).where(eq(itineraryDaysV2.id, dayId)).limit(1);
  if (!dayRows[0]) return null;
  const adRows = await db
    .select()
    .from(attractionDaysV2)
    .where(eq(attractionDaysV2.dayId, dayId))
    .orderBy(asc(attractionDaysV2.order));
  if (adRows.length === 0) return { day: dayRows[0], attractions: [] };
  const ids = adRows.map((r) => r.attractionId);
  const attrRows = await db.select().from(attractionsV2).where(inArray(attractionsV2.id, ids));
  const attrMap = new Map(attrRows.map((a) => [a.id, a]));
  const orderedAttractions = adRows.map((ad) => ({
    ...attrMap.get(ad.attractionId)!,
    order: ad.order,
    adId: ad.id,
    time: ad.time,
  }));
  return { day: dayRows[0], attractions: orderedAttractions };
}

export async function addAttractionToDayV2(attractionId: number, dayId: number, order: number, time?: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(attractionDaysV2).where(eq(attractionDaysV2.attractionId, attractionId));
  await db.insert(attractionDaysV2).values({ attractionId, dayId, order, time });
}

export async function removeAttractionFromDayV2(attractionId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(attractionDaysV2).where(eq(attractionDaysV2.attractionId, attractionId));
}

export async function reorderAttractionInDayV2(dayId: number, orderedAttractionIds: number[]): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  for (let i = 0; i < orderedAttractionIds.length; i++) {
    await db
      .update(attractionDaysV2)
      .set({ order: i })
      .where(
        and(
          eq(attractionDaysV2.dayId, dayId),
          eq(attractionDaysV2.attractionId, orderedAttractionIds[i])
        )
      );
  }
}

// ─── Votes V2 ────────────────────────────────────────────────────────────────

export async function toggleVoteV2(userId: number, attractionId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db
    .select()
    .from(votesV2)
    .where(and(eq(votesV2.userId, userId), eq(votesV2.attractionId, attractionId)))
    .limit(1);
  if (existing.length > 0) {
    await db
      .delete(votesV2)
      .where(and(eq(votesV2.userId, userId), eq(votesV2.attractionId, attractionId)));
    return false;
  } else {
    await db.insert(votesV2).values({ userId, attractionId });
    return true;
  }
}

export async function getUserVotesV2(userId: number): Promise<VoteV2[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(votesV2).where(eq(votesV2.userId, userId));
}


// ─── Trip Collaborators ──────────────────────────────────────────────────────

export async function addCollaborator(tripId: number, userId: number, role: "owner" | "editor" | "viewer" = "editor"): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(tripCollaborators).values({ tripId, userId, role }).onDuplicateKeyUpdate({ set: { role } });
}

export async function removeCollaborator(tripId: number, userId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(tripCollaborators).where(and(eq(tripCollaborators.tripId, tripId), eq(tripCollaborators.userId, userId)));
}

export async function getCollaboratorsByTrip(tripId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(tripCollaborators).where(eq(tripCollaborators.tripId, tripId));
}

export async function getUserTripsAsCollaborator(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const collaborations = await db.select().from(tripCollaborators).where(eq(tripCollaborators.userId, userId));
  if (collaborations.length === 0) return [];
  const tripIds = collaborations.map((c) => c.tripId);
  return db.select().from(trips).where(inArray(trips.id, tripIds));
}

// ─── Expenses ────────────────────────────────────────────────────────────────

export async function getExpensesByTrip(tripId: number): Promise<Expense[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(expenses).where(eq(expenses.tripId, tripId)).orderBy(desc(expenses.createdAt), desc(expenses.id));
}

export async function getExpenseById(id: number): Promise<Expense | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(expenses).where(eq(expenses.id, id)).limit(1);
  return result[0];
}

export async function createExpense(data: InsertExpense): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(expenses).values(data);
  return result.insertId as number;
}

export async function updateExpense(id: number, data: Partial<InsertExpense>): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(expenses).set(data).where(eq(expenses.id, id));
}

export async function deleteExpense(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(expenses).where(eq(expenses.id, id));
}

// ─── Packing items ───────────────────────────────────────────────────────────

export async function getPackingItemsByTrip(tripId: number): Promise<PackingItem[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(packingItems).where(eq(packingItems.tripId, tripId)).orderBy(asc(packingItems.id));
}

export async function getPackingItemById(id: number): Promise<PackingItem | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(packingItems).where(eq(packingItems.id, id)).limit(1);
  return result[0];
}

export async function createPackingItems(rows: InsertPackingItem[]): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (rows.length === 0) return;
  await db.insert(packingItems).values(rows);
}

export async function updatePackingItem(id: number, data: Partial<InsertPackingItem>): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(packingItems).set(data).where(eq(packingItems.id, id));
}

export async function deletePackingItem(id: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(packingItems).where(eq(packingItems.id, id));
}

export async function setAllPackingItemsPacked(tripId: number, isPacked: boolean): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(packingItems).set({ isPacked }).where(eq(packingItems.tripId, tripId));
}

export async function getAttractionV2ById(id: number): Promise<AttractionV2 | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(attractionsV2).where(eq(attractionsV2.id, id)).limit(1);
  return result[0];
}

export async function getItineraryDayById(id: number): Promise<ItineraryDayV2 | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(itineraryDaysV2).where(eq(itineraryDaysV2.id, id)).limit(1);
  return result[0];
}

export async function getCollaboratorUsers(tripId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ userId: users.id, name: users.name, email: users.email })
    .from(tripCollaborators)
    .innerJoin(users, eq(tripCollaborators.userId, users.id))
    .where(eq(tripCollaborators.tripId, tripId))
    .orderBy(asc(tripCollaborators.id));
}

// ─── Trip cities on the map ──────────────────────────────────────────────────

export async function getTripCities(tripId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(tripCities).where(eq(tripCities.tripId, tripId));
}

export async function saveTripCity(row: typeof tripCities.$inferInsert): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Two people opening the map at once may look the same city up; the first answer stays.
  await db.insert(tripCities).values(row).onDuplicateKeyUpdate({ set: { nameKey: row.nameKey } });
}

// ─── Flights ─────────────────────────────────────────────────────────────────

export async function getFlightsByTrip(tripId: number): Promise<Flight[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(flights).where(eq(flights.tripId, tripId)).orderBy(asc(flights.position), asc(flights.id));
}

/** Swaps the trip's flights for these in one transaction, so a failed save keeps the old ones. */
export async function replaceFlights(tripId: number, rows: Omit<InsertFlight, "tripId">[]): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.transaction(async (tx) => {
    await tx.delete(flights).where(eq(flights.tripId, tripId));
    if (rows.length > 0) await tx.insert(flights).values(rows.map((row) => ({ ...row, tripId })));
  });
}

// ─── Trip invites ────────────────────────────────────────────────────────────

export async function getInvitesByTrip(tripId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ email: tripInvites.email })
    .from(tripInvites)
    .where(eq(tripInvites.tripId, tripId))
    .orderBy(asc(tripInvites.id));
}

export async function createInvite(tripId: number, email: string, invitedBy: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(tripInvites).values({ tripId, email, invitedBy }).onDuplicateKeyUpdate({ set: { invitedBy } });
}

export async function deleteInvite(tripId: number, email: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(tripInvites).where(and(eq(tripInvites.tripId, tripId), eq(tripInvites.email, email)));
}

/** Gives a new account the trips its email was invited to, then clears those invites. */
export async function acceptInvites(email: string, userId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const invites = await db.select({ tripId: tripInvites.tripId }).from(tripInvites).where(eq(tripInvites.email, email));
  for (const invite of invites) await addCollaborator(invite.tripId, userId, "editor");
  if (invites.length > 0) await db.delete(tripInvites).where(eq(tripInvites.email, email));
  return invites.length;
}

export async function getCollaboratorRole(tripId: number, userId: number): Promise<string | null> {
  const db = await getDb();
  if (!db) return null;
  const result = await db
    .select()
    .from(tripCollaborators)
    .where(and(eq(tripCollaborators.tripId, tripId), eq(tripCollaborators.userId, userId)))
    .limit(1);
  return result[0]?.role || null;
}
