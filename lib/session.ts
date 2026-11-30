import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

// Two layers of identity:
// 1. A signed cookie per trip (`cv_m_<tripId>`) holding the member id — joining
//    a trip needs nothing more than a name.
// 2. Optional phone sign-in (`cv_u`) holding a User id. A signed-in user is
//    recognised as their linked member on every trip, on any device, even after
//    the per-trip cookies are cleared.

// Checked on use (not at import) so `next build` works without the secret.
function secret(): string {
  const s = process.env.CARAVAN_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("CARAVAN_SECRET is not set");
  return "caravan-dev-secret-change-me";
}
const COOKIE_PREFIX = "cv_m_";
const USER_COOKIE = "cv_u";
const YEAR = 60 * 60 * 24 * 365;

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function makeToken(id: string, ns = ""): string {
  return `${id}.${sign(ns + id)}`;
}

function readToken(token: string | undefined, ns = ""): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  const id = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = sign(ns + id);
  if (sig.length !== expected.length) return null;
  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  return id;
}

export const tokenFor = (memberId: string) => makeToken(memberId);
export const verifyToken = (token: string | undefined) => readToken(token);

export function cookieName(tripId: string): string {
  return `${COOKIE_PREFIX}${tripId}`;
}

const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
  maxAge: YEAR,
};

// ---------------- user (phone sign-in) ----------------

/** The signed-in user's id, or null. */
export async function getUserId(): Promise<string | null> {
  const store = await cookies();
  return readToken(store.get(USER_COOKIE)?.value, "user:");
}

/** The signed-in user (id + phone), or null if not signed in / user deleted. */
export async function getCurrentUser(): Promise<{ id: string; phone: string } | null> {
  const id = await getUserId();
  if (!id) return null;
  return prisma.user.findUnique({ where: { id }, select: { id: true, phone: true } });
}

export async function setUserCookie(userId: string): Promise<void> {
  const store = await cookies();
  store.set(USER_COOKIE, makeToken(userId, "user:"), cookieOpts);
}

/**
 * Sign out: forget the user, plus the trip cookies of members tied to their
 * phone (they come back on next sign-in). Cookies for trips that *aren't* tied
 * to the phone are kept — deleting them would lose that spot for good.
 */
export async function clearSession(): Promise<void> {
  const store = await cookies();
  const userId = readToken(store.get(USER_COOKIE)?.value, "user:");
  const linked = userId
    ? new Set((await prisma.member.findMany({ where: { userId }, select: { id: true } })).map((m) => m.id))
    : new Set<string>();
  for (const c of store.getAll()) {
    if (c.name === USER_COOKIE) store.delete(c.name);
    else if (c.name.startsWith(COOKIE_PREFIX)) {
      const memberId = readToken(c.value);
      if (memberId && linked.has(memberId)) store.delete(c.name);
    }
  }
}

// ---------------- trip membership ----------------

/**
 * The member id for this trip, or null if the viewer isn't on it.
 * A signed-in user's linked member wins over the per-trip cookie.
 */
export async function getMemberId(tripId: string): Promise<string | null> {
  const userId = await getUserId();
  if (userId) {
    const linked = await prisma.member.findFirst({ where: { tripId, userId }, select: { id: true } });
    if (linked) return linked.id;
  }
  const store = await cookies();
  return readToken(store.get(cookieName(tripId))?.value);
}

/**
 * Every trip this viewer is on: per-trip cookies on this browser plus, when
 * signed in, every member linked to their phone. Callers must still check each
 * member id really belongs to its trip.
 */
export async function getAllMemberships(): Promise<{ tripId: string; memberId: string }[]> {
  const byTrip = new Map<string, string>();
  const store = await cookies();
  for (const c of store.getAll()) {
    if (!c.name.startsWith(COOKIE_PREFIX)) continue;
    const memberId = readToken(c.value);
    if (memberId) byTrip.set(c.name.slice(COOKIE_PREFIX.length), memberId);
  }
  const userId = await getUserId();
  if (userId) {
    const linked = await prisma.member.findMany({ where: { userId }, select: { id: true, tripId: true } });
    for (const m of linked) byTrip.set(m.tripId, m.id);
  }
  return [...byTrip].map(([tripId, memberId]) => ({ tripId, memberId }));
}

/** Persist membership (call from route handlers / server actions only). */
export async function setMemberCookie(tripId: string, memberId: string): Promise<void> {
  const store = await cookies();
  store.set(cookieName(tripId), tokenFor(memberId), cookieOpts);
}

/**
 * Attach this browser's cookie memberships to `userId`, so they follow the
 * phone from now on. Skips members already owned by someone else, and trips
 * where this user already has a (different) member.
 */
export async function linkCookieMembers(userId: string): Promise<number> {
  const store = await cookies();
  const candidates: { tripId: string; memberId: string }[] = [];
  for (const c of store.getAll()) {
    if (!c.name.startsWith(COOKIE_PREFIX)) continue;
    const memberId = readToken(c.value);
    if (memberId) candidates.push({ tripId: c.name.slice(COOKIE_PREFIX.length), memberId });
  }
  if (!candidates.length) return 0;

  const owned = new Set(
    (await prisma.member.findMany({ where: { userId }, select: { tripId: true } })).map((m) => m.tripId),
  );
  let linked = 0;
  for (const { tripId, memberId } of candidates) {
    if (owned.has(tripId)) continue;
    const res = await prisma.member.updateMany({ where: { id: memberId, tripId, userId: null }, data: { userId } });
    if (res.count) {
      linked++;
      owned.add(tripId);
    }
  }
  return linked;
}
