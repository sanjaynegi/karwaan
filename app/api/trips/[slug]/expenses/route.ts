import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";
import { equalShares } from "@/lib/settle";

// Log an expense the current member paid, split equally across either everyone
// or the members listed in `splitWith`.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await prisma.trip.findUnique({ where: { slug }, include: { members: true } });
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

  const memberId = await getMemberId(trip.id);
  if (!memberId || !trip.members.some((m) => m.id === memberId))
    return NextResponse.json({ error: "Join the trip first" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const description = String(body.description ?? "").trim();
  const amount = Number(body.amount);
  if (!description) return NextResponse.json({ error: "Add a description" }, { status: 400 });
  if (description.length > 120) return NextResponse.json({ error: "Description is too long" }, { status: 400 });
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000)
    return NextResponse.json({ error: "Enter a valid amount" }, { status: 400 });

  const amountCents = Math.round(amount * 100);
  const tripMemberIds = new Set(trip.members.map((m) => m.id));

  let splitIds: string[];
  if (Array.isArray(body.splitWith) && body.splitWith.length > 0) {
    splitIds = [...new Set(body.splitWith.map(String))] as string[];
    if (splitIds.some((id) => !tripMemberIds.has(id)))
      return NextResponse.json({ error: "Someone in that split isn't on this trip" }, { status: 400 });
  } else {
    splitIds = trip.members.map((m) => m.id);
  }
  if (amountCents < splitIds.length)
    return NextResponse.json({ error: "Amount is too small to split" }, { status: 400 });

  // Paying out of a shared pool: only its holder can, and only while it's open.
  let poolId: string | null = null;
  if (body.poolId) {
    const pool = await prisma.pool.findFirst({ where: { id: String(body.poolId), tripId: trip.id } });
    if (!pool) return NextResponse.json({ error: "Pool not found" }, { status: 404 });
    if (pool.holderId !== memberId)
      return NextResponse.json({ error: "Only the pool holder can spend from it" }, { status: 403 });
    if (pool.closedAt) return NextResponse.json({ error: "This pool is closed" }, { status: 400 });
    poolId = pool.id;
  }

  await prisma.expense.create({
    data: {
      tripId: trip.id,
      poolId,
      description,
      amountCents,
      currency: "INR",
      paidById: memberId,
      shares: { create: equalShares(amountCents, splitIds) },
    },
  });

  return NextResponse.json({ ok: true });
}
