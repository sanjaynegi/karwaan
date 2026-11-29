import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";

function parseDate(v: unknown): Date | null {
  if (!v || typeof v !== "string") return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

// Add a candidate date option to the poll.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await prisma.trip.findUnique({ where: { slug } });
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

  const memberId = await getMemberId(trip.id);
  if (!memberId) return NextResponse.json({ error: "Join the trip first" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const label = String(body.label ?? "").trim();
  if (!label) return NextResponse.json({ error: "Add a label for the option" }, { status: 400 });

  const option = await prisma.pollOption.create({
    data: {
      tripId: trip.id,
      label,
      startDate: parseDate(body.startDate),
      endDate: parseDate(body.endDate),
    },
  });
  return NextResponse.json({ id: option.id });
}
