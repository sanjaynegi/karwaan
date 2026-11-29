import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";

const METHODS = ["upi", "bank", "cash", "other"];

// Record a repayment. The current member must be the payer or the receiver,
// so either side can mark it ("I paid" / "I received").
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await prisma.trip.findUnique({ where: { slug }, include: { members: { select: { id: true } } } });
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

  const memberId = await getMemberId(trip.id);
  const ids = new Set(trip.members.map((m) => m.id));
  if (!memberId || !ids.has(memberId)) return NextResponse.json({ error: "Join the trip first" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const fromId = String(body.fromId ?? "");
  const toId = String(body.toId ?? "");
  const amount = Number(body.amount);
  const method = METHODS.includes(String(body.method)) ? String(body.method) : "other";

  if (!ids.has(fromId) || !ids.has(toId) || fromId === toId)
    return NextResponse.json({ error: "Pick who paid whom" }, { status: 400 });
  if (memberId !== fromId && memberId !== toId)
    return NextResponse.json({ error: "Only the payer or receiver can record this" }, { status: 403 });
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000)
    return NextResponse.json({ error: "Enter a valid amount" }, { status: 400 });

  await prisma.settlement.create({
    data: { tripId: trip.id, fromId, toId, amountCents: Math.round(amount * 100), method, recordedById: memberId },
  });
  return NextResponse.json({ ok: true });
}

// Undo a recorded settlement (only whoever recorded it, or the receiver).
export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await prisma.trip.findUnique({ where: { slug }, select: { id: true } });
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

  const memberId = await getMemberId(trip.id);
  if (!memberId) return NextResponse.json({ error: "Join the trip first" }, { status: 403 });

  const id = new URL(req.url).searchParams.get("id") ?? "";
  const s = await prisma.settlement.findFirst({ where: { id, tripId: trip.id } });
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (s.recordedById !== memberId && s.toId !== memberId)
    return NextResponse.json({ error: "You can't undo this one" }, { status: 403 });

  await prisma.settlement.delete({ where: { id: s.id } });
  return NextResponse.json({ ok: true });
}
