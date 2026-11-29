import { NextResponse } from "next/server";
import { customAlphabet } from "nanoid";
import { prisma } from "@/lib/db";
import { getCurrentUser, setMemberCookie } from "@/lib/session";
import { colorFor } from "@/lib/avatar";

const nano = customAlphabet("23456789abcdefghjkmnpqrstuvwxyz", 6);
const TYPES = ["reunion", "family", "group", "office"];

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "trip"
  );
}

function parseDate(v: unknown): Date | null {
  if (!v || typeof v !== "string") return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const name = String(body.name ?? "").trim();
  const coordinatorName = String(body.coordinatorName ?? "").trim();
  if (!name) return NextResponse.json({ error: "Trip name is required" }, { status: 400 });
  if (!coordinatorName) return NextResponse.json({ error: "Your name is required" }, { status: 400 });

  const type = TYPES.includes(String(body.type)) ? String(body.type) : "group";
  const slug = `${slugify(name)}-${nano()}`;

  const user = await getCurrentUser();
  const trip = await prisma.trip.create({
    data: {
      slug,
      name,
      type,
      destination: body.destination ? String(body.destination).trim() || null : null,
      startDate: parseDate(body.startDate),
      endDate: parseDate(body.endDate),
      members: {
        create: {
          name: coordinatorName,
          role: "coordinator",
          avatarColor: colorFor(coordinatorName),
          userId: user?.id,
        },
      },
    },
    include: { members: true },
  });

  await setMemberCookie(trip.id, trip.members[0].id);
  return NextResponse.json({ slug: trip.slug });
}
