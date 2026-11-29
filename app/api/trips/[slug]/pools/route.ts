import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { bad, requireMember } from "@/lib/trip-auth";

// Create a shared pool held by `holderId` (defaults to the creator).
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;
  const { trip, me } = auth;

  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim() || "Trip kitty";
  if (name.length > 60) return bad("Pool name is too long");
  const holderId = body.holderId ? String(body.holderId) : me.id;
  if (!trip.members.some((m) => m.id === holderId)) return bad("Pick a holder who's on this trip");

  const pool = await prisma.pool.create({ data: { tripId: trip.id, name, holderId } });
  return NextResponse.json({ id: pool.id });
}
