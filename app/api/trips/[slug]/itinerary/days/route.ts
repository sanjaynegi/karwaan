import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { bad, requireMember } from "@/lib/trip-auth";
import { datedDays, totalDays } from "@/lib/itinerary";

// Add a day at the end, or remove the last day if it's empty and was added by hand.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;
  const { trip } = auth;

  const body = await req.json().catch(() => ({}));
  const max = await prisma.itineraryItem.aggregate({ where: { tripId: trip.id }, _max: { day: true } });
  const maxItemDay = max._max.day ?? 0;
  const days = totalDays(trip.startDate, trip.endDate, trip.planDays, maxItemDay);
  const base = datedDays(trip.startDate, trip.endDate);

  if (body.action === "add") {
    if (days >= 60) return bad("That's a long trip! 60 days max.");
    // planDays is measured from the dated days; make sure the new total is days + 1.
    await prisma.trip.update({ where: { id: trip.id }, data: { planDays: days + 1 - base } });
  } else if (body.action === "remove") {
    if (days <= Math.max(base, 1)) return bad("This day is part of the trip dates");
    if (maxItemDay >= days) return bad("Move or delete this day's plans first");
    await prisma.trip.update({ where: { id: trip.id }, data: { planDays: Math.max(0, days - 1 - base) } });
  } else {
    return bad("Unknown action");
  }
  return NextResponse.json({ ok: true });
}
