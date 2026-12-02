import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import type { User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import { getSessionCookieOptions } from "./_core/cookies";
import { hashPassword, verifyPassword } from "./_core/password";
import { sdk } from "./_core/sdk";
import * as db from "./db";

/** The old shared-password login (ADMIN_PASSWORD) kept every trip under this user. */
export const LEGACY_ADMIN_OPEN_ID = "admin";

export type PublicUser = Pick<User, "id" | "name" | "email" | "role">;

/** What the browser may see of a user: never the password hash. */
export function publicUser(user: User): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

// Failed sign-ins per email, kept in memory: 10 tries every 15 minutes.
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; since: number }>();

function assertNotThrottled(email: string) {
  const entry = failures.get(email);
  if (!entry) return;
  if (Date.now() - entry.since > WINDOW_MS) failures.delete(email);
  else if (entry.count >= MAX_FAILURES) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many sign-in attempts" });
  }
}

function recordFailure(email: string) {
  const entry = failures.get(email);
  if (!entry || Date.now() - entry.since > WINDOW_MS) failures.set(email, { count: 1, since: Date.now() });
  else entry.count += 1;
}

async function requireDatabase() {
  if (!(await db.getDb())) {
    throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Database not configured" });
  }
}

async function startSession(ctx: TrpcContext, user: User) {
  // The session check rejects tokens without a name, so fall back to the email.
  const token = await sdk.createSessionToken(user.openId, {
    name: user.name || user.email || "Viajante",
    expiresInMs: ONE_YEAR_MS,
  });
  ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), maxAge: ONE_YEAR_MS });
}

function isDuplicateEntry(error: unknown) {
  const err = error as { code?: string; cause?: { code?: string } } | null;
  return err?.code === "ER_DUP_ENTRY" || err?.cause?.code === "ER_DUP_ENTRY";
}

const emailTaken = () => new TRPCError({ code: "CONFLICT", message: "Email already registered" });

export async function registerAccount(ctx: TrpcContext, input: { name: string; email: string; password: string }) {
  await requireDatabase();
  if (await db.getUserByEmail(input.email)) throw emailTaken();
  const passwordHash = await hashPassword(input.password);
  const account = { name: input.name, email: input.email, passwordHash };

  // The first account takes over the trips made with the old shared password.
  const legacy = await db.getUserByOpenId(LEGACY_ADMIN_OPEN_ID);
  const takeOver = legacy && !legacy.passwordHash && !(await db.hasPasswordAccounts());
  let userId: number;
  try {
    if (takeOver) {
      await db.convertToPasswordUser(legacy.id, account);
      userId = legacy.id;
    } else {
      userId = await db.createPasswordUser({ ...account, openId: `u_${randomUUID()}` });
    }
  } catch (error) {
    if (isDuplicateEntry(error)) throw emailTaken();
    throw error;
  }

  await db.acceptInvites(input.email, userId);
  const user = await db.getUserById(userId);
  if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Account not saved" });
  await startSession(ctx, user);
  return publicUser(user);
}

export async function signIn(ctx: TrpcContext, input: { email: string; password: string }) {
  await requireDatabase();
  assertNotThrottled(input.email);
  const user = await db.getUserByEmail(input.email);
  const valid = user ? await verifyPassword(input.password, user.passwordHash) : false;
  if (!user || !valid) {
    recordFailure(input.email);
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Wrong email or password" });
  }
  failures.delete(input.email);
  await db.upsertUser({ openId: user.openId, lastSignedIn: new Date() });
  await startSession(ctx, user);
  return publicUser(user);
}
