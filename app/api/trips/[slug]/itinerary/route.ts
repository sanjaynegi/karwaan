import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { bad, requireMember } from "@/lib/trip-auth";
import { cleanItemFields, parseQuickAdd, totalDays } from "@/lib/itinerary";

const MAX_ITEMS = 500;

// Add a plan to a day. Either `text` (quick add: "9am breakfast at the shack")
// or explicit fields (title, time, category, location, note).
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;
  const { trip, me } = auth;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const maxDay = await prisma.itineraryItem.aggregate({ where: { tripId: trip.id }, _max: { day: true }, _count: true });
  if (maxDay._count >= MAX_ITEMS) return bad("This itinerary is full");

  const days = totalDays(trip.startDate, trip.endDate, trip.planDays, maxDay._max.day ?? 0);
  const day = Number(body.day);
  if (!Number.isInteger(day) || day < 1 || day > days) return bad("Pick a day");

  let fields = cleanItemFields(body);
  if (typeof body.text === "string") {
    const parsed = parseQuickAdd(body.text);
    fields = { ...parsed, ...fields, title: fields.title || parsed.title };
  }
  if (!fields.title) return bad("What's the plan?");

  const last = await prisma.itineraryItem.aggregate({ where: { tripId: trip.id, day }, _max: { sortOrder: true } });
  const item = await prisma.itineraryItem.create({
    data: {
      tripId: trip.id,
      day,
      title: fields.title,
      time: fields.time ?? null,
      note: fields.note ?? null,
      location: fields.location ?? null,
      category: fields.category ?? "other",
      sortOrder: (last._max.sortOrder ?? 0) + 1,
      createdById: me.id,
    },
  });
  return NextResponse.json({ id: item.id });
}
