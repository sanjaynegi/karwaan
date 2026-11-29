import { prisma } from "@/lib/db";
import { getAllMemberships } from "@/lib/session";
import { formatDateRange } from "@/lib/format";
import { tripNet } from "@/lib/settle";

export type MyTrip = {
  slug: string;
  name: string;
  type: string;
  destination: string | null;
  dateText: string;
  role: string; // my role on this trip
  memberCount: number;
  myNet: number;
  status: "upcoming" | "undated" | "past";
  sortKey: number;
};

/** Trips this browser has created or joined, upcoming first, then undated, then past. */
export async function getMyTrips(): Promise<MyTrip[]> {
  const memberships = await getAllMemberships();
  if (memberships.length === 0) return [];

  const members = await prisma.member.findMany({
    where: { OR: memberships.map((m) => ({ id: m.memberId, tripId: m.tripId })) },
    include: {
      trip: {
        include: {
          _count: { select: { members: true } },
          expenses: { select: { paidById: true, amountCents: true, poolId: true, shares: { select: { memberId: true, amountCents: true } } } },
          settlements: { select: { fromId: true, toId: true, amountCents: true } },
          pools: { select: { id: true, holderId: true, closedAt: true, contributions: { select: { memberId: true, amountCents: true } } } },
        },
      },
    },
  });

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  const trips = members.map((me): MyTrip => {
    const t = me.trip;
    const end = (t.endDate ?? t.startDate)?.getTime();
    const start = (t.startDate ?? t.endDate)?.getTime();
    const status = end === undefined ? "undated" : end + day < now ? "past" : "upcoming";
    return {
      slug: t.slug,
      name: t.name,
      type: t.type,
      destination: t.destination,
      dateText: formatDateRange(t.startDate, t.endDate),
      role: me.role,
      memberCount: t._count.members,
      myNet: tripNet(t.expenses, t.settlements, t.pools).get(me.id) ?? 0,
      status,
      // upcoming: soonest first · undated: newest first · past: most recent first
      sortKey: status === "upcoming" ? start! : status === "undated" ? -t.createdAt.getTime() : -end!,
    };
  });

  const order = { upcoming: 0, undated: 1, past: 2 };
  return trips.sort((a, b) => order[a.status] - order[b.status] || a.sortKey - b.sortKey);
}
