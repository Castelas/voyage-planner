import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isNotNull } from "drizzle-orm";
import { appRouter } from "./routers";
import { getDb, getUserByEmail, upsertUser, getUserByOpenId, createTrip } from "./db";
import { users } from "../drizzle/schema";
import { COOKIE_NAME } from "@shared/const";
import type { TrpcContext } from "./_core/context";
import { hashPassword, verifyPassword } from "./_core/password";
import { LEGACY_ADMIN_OPEN_ID } from "./accounts";

const req = { protocol: "https", headers: {} } as TrpcContext["req"];

function anonymous() {
  const cookies: { name: string; value: string }[] = [];
  const res = {
    cookie: (name: string, value: string) => {
      cookies.push({ name, value });
    },
  } as unknown as TrpcContext["res"];
  return { caller: appRouter.createCaller({ user: null, req, res }), cookies };
}

async function callerFor(email: string) {
  const user = await getUserByEmail(email);
  if (!user) throw new Error(`No account for ${email}`);
  return appRouter.createCaller({ user, req, res: {} as TrpcContext["res"] });
}

const emailFor = (name: string) => `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`;

async function signUp(name: string, email = emailFor(name)) {
  const { caller, cookies } = anonymous();
  const user = await caller.auth.register({ name, email, password: "senha-secreta" });
  // The server stores the normalized address, so look the account up by that.
  return { email: user.email!, user, cookies, caller: await callerFor(user.email!) };
}

describe("passwords", () => {
  it("verifies only the right password", async () => {
    const hash = await hashPassword("senha-secreta");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("senha-secreta", hash)).toBe(true);
    expect(await verifyPassword("senha-errada", hash)).toBe(false);
    expect(await verifyPassword("senha-secreta", null)).toBe(false);
    expect(await verifyPassword("senha-secreta", "plain-text")).toBe(false);
    expect(await hashPassword("senha-secreta")).not.toBe(hash);
  });
});

describe("accounts", () => {
  // Runs first: it needs a database where no email account exists yet.
  it("gives the first account the trips made with the old shared password", async () => {
    const db = await getDb();
    if (!db) throw new Error("DATABASE_URL is required to run these tests");
    await db.update(users).set({ passwordHash: null }).where(isNotNull(users.passwordHash));
    await upsertUser({ openId: LEGACY_ADMIN_OPEN_ID, name: "Admin" });
    const admin = await getUserByOpenId(LEGACY_ADMIN_OPEN_ID);
    const oldTripId = await createTrip({ name: "Viagem antiga", ownerId: admin!.id });

    const first = await signUp("Primeira");
    expect(first.user.id).toBe(admin!.id);
    expect((await first.caller.trips.list()).map((t) => t.id)).toContain(oldTripId);

    const second = await signUp("Segunda");
    expect(second.user.id).not.toBe(admin!.id);
    expect((await second.caller.trips.list()).map((t) => t.id)).not.toContain(oldTripId);
  });

  it("signs up and in with a normalized email and never exposes the hash", async () => {
    const email = emailFor("Ana");
    const { user, cookies } = await signUp("Ana", `  ${email.toUpperCase()} `);
    expect(user.email).toBe(email);
    expect(Object.keys(user).sort()).toEqual(["email", "id", "name", "role"]);
    expect(cookies.map((c) => c.name)).toEqual([COOKIE_NAME]);

    const { caller, cookies: loginCookies } = anonymous();
    const signedIn = await caller.auth.login({ email, password: "senha-secreta" });
    expect(signedIn.id).toBe(user.id);
    expect(loginCookies).toHaveLength(1);

    const me = await (await callerFor(email)).auth.me();
    expect(me).not.toHaveProperty("passwordHash");
  });

  it("refuses a taken email, a short password and wrong credentials", async () => {
    const { email } = await signUp("Bruno");
    const { caller } = anonymous();
    await expect(caller.auth.register({ name: "Outro", email, password: "outra-senha" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(caller.auth.register({ name: "Curta", email: emailFor("Curta"), password: "1234567" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(caller.auth.login({ email, password: "senha-errada" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.auth.login({ email: emailFor("Ninguem"), password: "senha-secreta" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("locks an email after 10 failed sign-ins", async () => {
    const { email } = await signUp("Carla");
    const { caller } = anonymous();
    for (let i = 0; i < 10; i++) {
      await expect(caller.auth.login({ email, password: `errada-${i}` })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    await expect(caller.auth.login({ email, password: "senha-secreta" })).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });
});

describe("trip access and sharing", () => {
  async function tripWithContent(owner: Awaited<ReturnType<typeof signUp>>) {
    const trip = await owner.caller.trips.create({ name: "Sicília em grupo", numDays: 2 });
    const place = await owner.caller.attractions.create({ tripId: trip!.id, name: "Teatro Massimo" });
    const [day] = await owner.caller.itinerary.getDays({ tripId: trip!.id });
    return { tripId: trip!.id, placeId: place!.id, dayId: day.id };
  }

  it("hides a trip, and everything in it, from people outside it", async () => {
    const owner = await signUp("Dono");
    const outsider = await signUp("Estranho");
    const { tripId, placeId, dayId } = await tripWithContent(owner);
    const notFound = { code: "NOT_FOUND" };

    await expect(outsider.caller.trips.get({ tripId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.trips.update({ tripId, name: "Minha" })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.trips.delete({ tripId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.attractions.listByTrip({ tripId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.attractions.update({ id: placeId, name: "x" })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.attractions.delete({ id: placeId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.attractions.vote({ attractionId: placeId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.itinerary.updateDay({ dayId, startTime: "08:00" })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.itinerary.assignToDay({ attractionId: placeId, dayId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.itinerary.removeFromDay({ attractionId: placeId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.itinerary.reorder({ dayId, orderedAttractionIds: [placeId] })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.budget.listExpenses({ tripId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.packing.list({ tripId })).rejects.toMatchObject(notFound);
    await expect(outsider.caller.sharing.members({ tripId })).rejects.toMatchObject(notFound);

    expect((await owner.caller.attractions.listByTrip({ tripId })).map((a) => a.name)).toEqual(["Teatro Massimo"]);
  });

  it("lets an added person plan the trip but not delete it or manage people", async () => {
    const owner = await signUp("Organizadora");
    const friend = await signUp("Amigo");
    const { tripId, placeId, dayId } = await tripWithContent(owner);

    expect(await owner.caller.sharing.invite({ tripId, email: friend.email.toUpperCase() })).toMatchObject({
      status: "added",
      name: "Amigo",
    });

    const listed = (await friend.caller.trips.list()).find((t) => t.id === tripId);
    expect(listed).toMatchObject({ role: "editor", ownerName: "Organizadora" });
    expect(await friend.caller.trips.get({ tripId })).toMatchObject({ role: "editor" });

    await friend.caller.itinerary.assignToDay({ attractionId: placeId, dayId, time: "10:00" });
    await friend.caller.budget.addExpense({ tripId, title: "Ingressos", amount: 30, category: "activities" });
    expect(await owner.caller.itinerary.getSchedule({ tripId })).toMatchObject([{ attractionId: placeId, dayId }]);
    expect((await owner.caller.budget.listExpenses({ tripId })).map((e) => e.title)).toEqual(["Ingressos"]);

    await expect(friend.caller.trips.delete({ tripId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(friend.caller.sharing.invite({ tripId, email: emailFor("Mais") })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(owner.caller.sharing.invite({ tripId, email: owner.email })).rejects.toMatchObject({ code: "CONFLICT" });

    const members = await friend.caller.sharing.members({ tripId });
    expect(members.owner.name).toBe("Organizadora");
    expect(members.collaborators.map((c) => c.name)).toEqual(["Amigo"]);

    await owner.caller.sharing.removeMember({ tripId, userId: friend.user.id });
    await expect(friend.caller.trips.get({ tripId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("keeps an invite for an email without an account until it signs up", async () => {
    const owner = await signUp("Anfitria");
    const { tripId } = await tripWithContent(owner);
    const email = emailFor("Convidada");

    expect(await owner.caller.sharing.invite({ tripId, email })).toMatchObject({ status: "invited" });
    expect((await owner.caller.sharing.members({ tripId })).invites).toEqual([{ email }]);

    const guest = await signUp("Convidada", email);
    expect((await guest.caller.trips.list()).find((t) => t.id === tripId)).toMatchObject({ role: "editor" });
    expect((await owner.caller.sharing.members({ tripId })).invites).toEqual([]);

    await guest.caller.sharing.leave({ tripId });
    await expect(guest.caller.trips.get({ tripId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(owner.caller.sharing.leave({ tripId })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("does not link a place to a day of another trip", async () => {
    const owner = await signUp("Viajante");
    const first = await tripWithContent(owner);
    const second = await tripWithContent(owner);
    await expect(
      owner.caller.itinerary.assignToDay({ attractionId: first.placeId, dayId: second.dayId })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      owner.caller.itinerary.updateDay({ dayId: second.dayId, accommodationId: first.placeId })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
