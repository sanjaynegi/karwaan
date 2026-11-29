import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { bad, METHODS, requireMember, toCents } from "@/lib/trip-auth";

type Ctx = { params: Promise<{ slug: string; poolId: string }> };

async function loadOpenPool(tripId: string, poolId: string) {
  const pool = await prisma.pool.findFirst({ where: { id: poolId, tripId } });
  if (!pool) return { error: bad("Pool not found", 404) } as const;
  if (pool.closedAt) return { error: bad("This pool is closed. Reopen it to make changes.") } as const;
  return { pool } as const;
}

// Record money put into the pool. Members record their own; the holder can
// also record on someone's behalf (e.g. "Bilal handed me ₹2,000 cash").
export async function POST(req: Request, { params }: Ctx) {
  const { slug, poolId } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;
  const { trip, me } = auth;

  const p = await loadOpenPool(trip.id, poolId);
  if ("error" in p) return p.error;

  const body = await req.json().catch(() => ({}));
  const memberId = body.memberId ? String(body.memberId) : me.id;
  if (!trip.members.some((m) => m.id === memberId)) return bad("That person isn't on this trip");
  if (memberId !== me.id && p.pool.holderId !== me.id)
    return bad("Only the holder can record contributions for others", 403);
  const amountCents = toCents(body.amount);
  if (!amountCents) return bad("Enter a valid amount");
  const method = METHODS.includes(String(body.method)) ? String(body.method) : "other";

  await prisma.poolContribution.create({
    data: { poolId: p.pool.id, memberId, amountCents, method, recordedById: me.id },
  });
  return NextResponse.json({ ok: true });
}

// Undo a contribution (whoever recorded it, or the holder).
export async function DELETE(req: Request, { params }: Ctx) {
  const { slug, poolId } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;
  const { trip, me } = auth;

  const p = await loadOpenPool(trip.id, poolId);
  if ("error" in p) return p.error;

  const id = new URL(req.url).searchParams.get("id") ?? "";
  const c = await prisma.poolContribution.findFirst({ where: { id, poolId: p.pool.id } });
  if (!c) return bad("Not found", 404);
  if (c.recordedById !== me.id && p.pool.holderId !== me.id) return bad("You can't undo this one", 403);

  await prisma.poolContribution.delete({ where: { id: c.id } });
  return NextResponse.json({ ok: true });
}
