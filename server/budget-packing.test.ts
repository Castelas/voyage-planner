import { beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { getDb } from "./db";
import { users } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

function callerFor(userId: number) {
  const ctx: TrpcContext = {
    user: {
      id: userId,
      openId: `test-user-${userId}`,
      email: null,
      name: `Test User ${userId}`,
      loginMethod: null,
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
  return appRouter.createCaller(ctx);
}

beforeAll(async () => {
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL is required to run these tests");
  for (const id of [1, 2]) {
    await db
      .insert(users)
      .values({ id, openId: `test-user-${id}`, name: `Test User ${id}` })
      .onDuplicateKeyUpdate({ set: { lastSignedIn: new Date() } });
  }
});

async function newTrip() {
  const trip = await callerFor(1).trips.create({ name: "Budget trip" });
  if (!trip?.id) throw new Error("Trip creation failed");
  return trip.id;
}

describe("budget router", () => {
  it("stores budget settings on the trip", async () => {
    const tripId = await newTrip();
    const updated = await callerFor(1).trips.update({
      tripId,
      budget: 2500.5,
      currency: "BRL",
      travelers: 2,
    });
    expect(updated?.budget).toBe(2500.5);
    expect(updated?.currency).toBe("BRL");
    expect(updated?.travelers).toBe(2);

    const cleared = await callerFor(1).trips.update({ tripId, budget: null });
    expect(cleared?.budget).toBeNull();
  });

  it("adds, updates and deletes expenses with exact amounts", async () => {
    const caller = callerFor(1);
    const tripId = await newTrip();

    const hotel = await caller.budget.addExpense({
      tripId,
      title: "Hotel Palermo",
      amount: 412.35,
      category: "accommodation",
      isPaid: true,
    });
    await caller.budget.addExpense({ tripId, title: "Jantar", amount: 0.1, category: "food" });
    expect(hotel?.amount).toBe(412.35);
    expect(hotel?.isPaid).toBe(true);

    let list = await caller.budget.listExpenses({ tripId });
    expect(list).toHaveLength(2);
    expect(list.reduce((sum, e) => sum + e.amount, 0)).toBeCloseTo(412.45, 2);
    expect(list.find((e) => e.title === "Jantar")?.isPaid).toBe(false);

    const updated = await caller.budget.updateExpense({ id: hotel!.id, amount: 380, isPaid: false });
    expect(updated?.amount).toBe(380);
    expect(updated?.isPaid).toBe(false);

    await caller.budget.deleteExpense({ id: hotel!.id });
    list = await caller.budget.listExpenses({ tripId });
    expect(list.map((e) => e.title)).toEqual(["Jantar"]);
  });

  it("rejects invalid amounts and categories", async () => {
    const tripId = await newTrip();
    await expect(
      callerFor(1).budget.addExpense({ tripId, title: "Grátis", amount: 0, category: "food" })
    ).rejects.toThrow();
    await expect(
      callerFor(1).budget.addExpense({
        tripId,
        title: "Errado",
        amount: 10,
        category: "spaceship" as never,
      })
    ).rejects.toThrow();
  });

  it("does not let another user read or change the expenses", async () => {
    const tripId = await newTrip();
    const expense = await callerFor(1).budget.addExpense({
      tripId,
      title: "Trem",
      amount: 25,
      category: "transport",
    });

    await expect(callerFor(2).budget.listExpenses({ tripId })).rejects.toThrow("Trip not found");
    await expect(callerFor(2).budget.updateExpense({ id: expense!.id, amount: 1 })).rejects.toThrow(
      "Trip not found"
    );
    await expect(callerFor(2).budget.deleteExpense({ id: expense!.id })).rejects.toThrow(
      "Trip not found"
    );
  });
});

describe("packing router", () => {
  it("adds items and skips names that are already on the list", async () => {
    const caller = callerFor(1);
    const tripId = await newTrip();

    const first = await caller.packing.addItems({
      tripId,
      items: [
        { name: "Passaporte", category: "documents" },
        { name: "Protetor solar", category: "toiletries", quantity: 2 },
      ],
    });
    expect(first.added).toBe(2);

    const second = await caller.packing.addItems({
      tripId,
      items: [
        { name: "passaporte", category: "documents" },
        { name: "Adaptador de tomada", category: "electronics" },
        { name: "Adaptador de tomada", category: "electronics" },
      ],
    });
    expect(second.added).toBe(1);

    const items = await caller.packing.list({ tripId });
    expect(items.map((i) => i.name)).toEqual(["Passaporte", "Protetor solar", "Adaptador de tomada"]);
    expect(items.find((i) => i.name === "Protetor solar")?.quantity).toBe(2);
    expect(items.every((i) => !i.isPacked)).toBe(true);
  });

  it("packs, edits, unpacks everything and removes items", async () => {
    const caller = callerFor(1);
    const tripId = await newTrip();
    await caller.packing.addItems({
      tripId,
      items: [
        { name: "Camisetas", category: "clothes" },
        { name: "Carregador", category: "electronics" },
      ],
    });
    let items = await caller.packing.list({ tripId });
    const shirts = items.find((i) => i.name === "Camisetas")!;

    await caller.packing.updateItem({ id: shirts.id, isPacked: true, quantity: 5 });
    items = await caller.packing.list({ tripId });
    expect(items.find((i) => i.id === shirts.id)).toMatchObject({ isPacked: true, quantity: 5 });

    await caller.packing.setAllPacked({ tripId, isPacked: true });
    items = await caller.packing.list({ tripId });
    expect(items.every((i) => i.isPacked)).toBe(true);

    await caller.packing.setAllPacked({ tripId, isPacked: false });
    items = await caller.packing.list({ tripId });
    expect(items.every((i) => !i.isPacked)).toBe(true);

    await caller.packing.removeItem({ id: shirts.id });
    items = await caller.packing.list({ tripId });
    expect(items.map((i) => i.name)).toEqual(["Carregador"]);
  });

  it("does not let another user touch the list", async () => {
    const tripId = await newTrip();
    await callerFor(1).packing.addItems({ tripId, items: [{ name: "Chinelo", category: "clothes" }] });
    const [item] = await callerFor(1).packing.list({ tripId });

    await expect(callerFor(2).packing.list({ tripId })).rejects.toThrow("Trip not found");
    await expect(callerFor(2).packing.updateItem({ id: item.id, isPacked: true })).rejects.toThrow(
      "Trip not found"
    );
    await expect(callerFor(2).packing.removeItem({ id: item.id })).rejects.toThrow("Trip not found");
    await expect(callerFor(2).packing.setAllPacked({ tripId, isPacked: true })).rejects.toThrow(
      "Trip not found"
    );
  });
});

describe("itinerary schedule", () => {
  it("returns every assignment of the trip in one call", async () => {
    const caller = callerFor(1);
    const tripId = await newTrip();
    const days = await caller.itinerary.getDays({ tripId });
    const a = await caller.attractions.create({ tripId, name: "Teatro Massimo", type: "attraction" });
    const b = await caller.attractions.create({ tripId, name: "Mondello", type: "attraction" });

    await caller.itinerary.assignToDay({ attractionId: a!.id, dayId: days[0].id, time: "10:00" });
    await caller.itinerary.assignToDay({ attractionId: b!.id, dayId: days[1].id });

    const schedule = await caller.itinerary.getSchedule({ tripId });
    expect(schedule).toHaveLength(2);
    expect(schedule.find((s) => s.attractionId === a!.id)).toMatchObject({ dayId: days[0].id, time: "10:00" });
    expect(schedule.find((s) => s.attractionId === b!.id)).toMatchObject({ dayId: days[1].id, time: null });

    await expect(callerFor(2).itinerary.getSchedule({ tripId })).rejects.toThrow("Trip not found");
  });
});
