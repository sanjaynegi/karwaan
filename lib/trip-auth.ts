import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";

/** Resolve the trip by slug and the current member, or an error response. */
export async function requireMember(slug: string) {
  const trip = await prisma.trip.findUnique({ where: { slug }, include: { members: true } });
  if (!trip) return { error: NextResponse.json({ error: "Trip not found" }, { status: 404 }) } as const;
  const memberId = await getMemberId(trip.id);
  const me = trip.members.find((m) => m.id === memberId);
  if (!me) return { error: NextResponse.json({ error: "Join the trip first" }, { status: 403 }) } as const;
  return { trip, me } as const;
}

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Parse a rupee amount from the request into paise, or null if invalid. */
export function toCents(v: unknown): number | null {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) return null;
  return Math.round(n * 100);
}

export const METHODS = ["upi", "bank", "cash", "other"];
