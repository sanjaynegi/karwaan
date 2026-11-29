import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";

// Toggle the current member's vote on a poll option.
export async function POST(_req: Request, { params }: { params: Promise<{ optionId: string }> }) {
  const { optionId } = await params;

  const option = await prisma.pollOption.findUnique({ where: { id: optionId } });
  if (!option) return NextResponse.json({ error: "Option not found" }, { status: 404 });

  const memberId = await getMemberId(option.tripId);
  if (!memberId) return NextResponse.json({ error: "Join the trip first" }, { status: 403 });

  const existing = await prisma.pollVote.findUnique({
    where: { optionId_memberId: { optionId, memberId } },
  });

  if (existing) {
    await prisma.pollVote.delete({ where: { id: existing.id } });
    return NextResponse.json({ voted: false });
  }

  await prisma.pollVote.create({ data: { optionId, memberId } });
  return NextResponse.json({ voted: true });
}
