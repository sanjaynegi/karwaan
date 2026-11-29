import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, getMemberId, setMemberCookie } from "@/lib/session";
import { colorFor } from "@/lib/avatar";

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "Please enter your name" }, { status: 400 });

  const trip = await prisma.trip.findUnique({ where: { slug } });
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

  // Already a member on this device? Just confirm.
  const existing = await getMemberId(trip.id);
  if (existing) {
    const member = await prisma.member.findFirst({ where: { id: existing, tripId: trip.id } });
    if (member) {
      await setMemberCookie(trip.id, member.id);
      return NextResponse.json({ ok: true, alreadyMember: true });
    }
  }

  const member = await prisma.member.create({
    data: {
      tripId: trip.id,
      name,
      role: "participant",
      avatarColor: colorFor(name + trip.id),
      // Signed in with a phone? Tie this spot to it so it survives cleared cookies.
      userId: (await getCurrentUser())?.id,
    },
  });

  await setMemberCookie(trip.id, member.id);
  return NextResponse.json({ ok: true });
}
