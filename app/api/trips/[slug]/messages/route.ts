import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";
import { MAX_MESSAGE_LENGTH, PAGE_SIZE, publish, toDto } from "@/lib/chat";

async function authorize(slug: string) {
  const trip = await prisma.trip.findUnique({ where: { slug }, select: { id: true } });
  if (!trip) return { error: NextResponse.json({ error: "Trip not found" }, { status: 404 }) };
  const memberId = await getMemberId(trip.id);
  const member = memberId
    ? await prisma.member.findFirst({ where: { id: memberId, tripId: trip.id }, select: { id: true } })
    : null;
  if (!member) return { error: NextResponse.json({ error: "Join the trip first" }, { status: 403 }) };
  return { tripId: trip.id, memberId: member.id };
}

// History, newest page first. `?before=<ISO date>` pages further back.
// Response messages are in chronological order (oldest → newest).
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const auth = await authorize(slug);
  if ("error" in auth) return auth.error;

  const before = new URL(req.url).searchParams.get("before");
  const beforeDate = before ? new Date(before) : null;

  const rows = await prisma.message.findMany({
    where: {
      tripId: auth.tripId,
      ...(beforeDate && !isNaN(beforeDate.getTime()) ? { createdAt: { lt: beforeDate } } : {}),
    },
    include: { member: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
  });

  const hasMore = rows.length > PAGE_SIZE;
  const page = rows.slice(0, PAGE_SIZE).reverse().map(toDto);
  return NextResponse.json({ messages: page, hasMore });
}

// Send a message as the current member.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const auth = await authorize(slug);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => ({}));
  const text = String(body.body ?? "").trim();
  if (!text) return NextResponse.json({ error: "Message is empty" }, { status: 400 });
  if (text.length > MAX_MESSAGE_LENGTH)
    return NextResponse.json({ error: `Keep it under ${MAX_MESSAGE_LENGTH} characters` }, { status: 400 });

  const msg = await prisma.message.create({
    data: { tripId: auth.tripId, memberId: auth.memberId, body: text },
    include: { member: true },
  });

  const dto = toDto(msg);
  publish(auth.tripId, dto);
  return NextResponse.json({ message: dto });
}
