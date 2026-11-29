import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { bad, requireMember } from "@/lib/trip-auth";
import { cleanItemFields, totalDays } from "@/lib/itinerary";

type Ctx = { params: Promise<{ slug: string; itemId: string }> };

// Edit a plan, or move it to another day. Any member can edit — it's a shared plan.
export async function PATCH(req: Request, { params }: Ctx) {
  const { slug, itemId } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;
  const { trip } = auth;

  const item = await prisma.itineraryItem.findFirst({ where: { id: itemId, tripId: trip.id } });
  if (!item) return bad("Plan not found", 404);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const fields = cleanItemFields(body);
  if ("title" in fields && !fields.title) return bad("What's the plan?");

  let day: number | undefined;
  let sortOrder: number | undefined;
  if (body.day !== undefined && Number(body.day) !== item.day) {
    const max = await prisma.itineraryItem.aggregate({ where: { tripId: trip.id }, _max: { day: true } });
    const days = totalDays(trip.startDate, trip.endDate, trip.planDays, max._max.day ?? 0);
    day = Number(body.day);
    if (!Number.isInteger(day) || day < 1 || day > days) return bad("Pick a day");
    const last = await prisma.itineraryItem.aggregate({ where: { tripId: trip.id, day }, _max: { sortOrder: true } });
    sortOrder = (last._max.sortOrder ?? 0) + 1;
  }

  await prisma.itineraryItem.update({ where: { id: item.id }, data: { ...fields, day, sortOrder } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { slug, itemId } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;

  const res = await prisma.itineraryItem.deleteMany({ where: { id: itemId, tripId: auth.trip.id } });
  if (!res.count) return bad("Plan not found", 404);
  return NextResponse.json({ ok: true });
}
