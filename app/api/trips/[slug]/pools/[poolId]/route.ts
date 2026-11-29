import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { bad, requireMember } from "@/lib/trip-auth";

type Ctx = { params: Promise<{ slug: string; poolId: string }> };

// Close (fold into Settle up) or reopen a pool. Holder or coordinator only.
export async function PATCH(req: Request, { params }: Ctx) {
  const { slug, poolId } = await params;
  const auth = await requireMember(slug);
  if ("error" in auth) return auth.error;
  const { trip, me } = auth;

  const pool = await prisma.pool.findFirst({ where: { id: poolId, tripId: trip.id } });
  if (!pool) return bad("Pool not found", 404);
  if (pool.holderId !== me.id && me.role !== "coordinator")
    return bad("Only the holder or coordinator can do this", 403);

  const body = await req.json().catch(() => ({}));
  if (body.action === "close") {
    await prisma.pool.update({ where: { id: pool.id }, data: { closedAt: new Date() } });
  } else if (body.action === "reopen") {
    await prisma.pool.update({ where: { id: pool.id }, data: { closedAt: null } });
  } else {
    return bad("Unknown action");
  }
  return NextResponse.json({ ok: true });
}
