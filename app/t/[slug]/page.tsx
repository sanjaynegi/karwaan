import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser, getMemberId } from "@/lib/session";
import { initials } from "@/lib/avatar";
import { formatDateRange } from "@/lib/format";
import { PAGE_SIZE, toDto } from "@/lib/chat";
import { simplifyDebts, tripNet } from "@/lib/settle";
import { poolLedger } from "@/lib/pool";
import { compareItems, datedDays, dayDate, todayInIndia, totalDays } from "@/lib/itinerary";
import type { ExpensesData, ItineraryDto, PoolDto } from "./types";
import JoinView from "./join-view";
import Dashboard from "./dashboard";

export default async function TripPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const trip = await prisma.trip.findUnique({
    where: { slug },
    include: {
      members: { orderBy: { createdAt: "asc" } },
      pollOptions: { include: { votes: true }, orderBy: { startDate: "asc" } },
      expenses: { include: { shares: true, paidBy: true }, orderBy: { createdAt: "desc" } },
      settlements: { orderBy: { createdAt: "desc" } },
      pools: { include: { contributions: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "asc" } },
      itinerary: true,
    },
  });

  if (!trip) notFound();

  const [memberId, user] = await Promise.all([getMemberId(trip.id), getCurrentUser()]);
  const me = memberId ? trip.members.find((m) => m.id === memberId) ?? null : null;

  const tripDto = {
    slug: trip.slug,
    name: trip.name,
    type: trip.type,
    destination: trip.destination,
    dateText: formatDateRange(trip.startDate, trip.endDate),
    datesLocked: trip.datesLocked,
    createdBy: trip.members.find((m) => m.role === "coordinator")?.name ?? "the coordinator",
  };

  const members = trip.members.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    color: m.avatarColor,
    initials: initials(m.name),
  }));

  if (!me) {
    return <JoinView trip={tripDto} members={members} signedIn={!!user} />;
  }

  // ----- poll -----
  const poll = trip.pollOptions.map((o) => ({
    id: o.id,
    label: o.label,
    count: o.votes.length,
    mine: o.votes.some((v) => v.memberId === me.id),
  }));
  const maxVotes = Math.max(1, ...poll.map((o) => o.count));

  // ----- expenses & balances -----
  const total = trip.expenses.reduce((s, e) => s + e.amountCents, 0);
  const nameOf = new Map(trip.members.map((m) => [m.id, m.name.split(" ")[0]]));
  const netByMember = tripNet(trip.expenses, trip.settlements, trip.pools);
  const poolById = new Map(trip.pools.map((p) => [p.id, p]));
  const balances = members
    .map((m) => ({ id: m.id, name: m.name, color: m.color, initials: m.initials, net: netByMember.get(m.id) ?? 0 }))
    .filter((b) => b.net !== 0)
    .sort((a, b) => b.net - a.net);

  const expenses = trip.expenses.map((e) => ({
    id: e.id,
    description: e.description,
    amountCents: e.amountCents,
    paidByName: e.paidBy.name,
    paidByMe: e.paidById === me.id,
    splitCount: e.shares.length,
    splitAll: e.shares.length === trip.members.length,
    splitNames: e.shares.map((s) => (s.memberId === me.id ? "you" : nameOf.get(s.memberId) ?? "someone")),
    myShare: e.shares.find((s) => s.memberId === me.id)?.amountCents ?? 0,
    createdAt: e.createdAt.toISOString(),
    poolName: e.poolId ? poolById.get(e.poolId)?.name ?? "pool" : null,
    poolOpen: e.poolId ? !poolById.get(e.poolId)?.closedAt : false,
  }));

  // ----- shared pools -----
  const memberIds = trip.members.map((m) => m.id);
  const pools: PoolDto[] = trip.pools.map((p) => {
    const spends = trip.expenses.filter((e) => e.poolId === p.id);
    const ledger = poolLedger({ contributions: p.contributions, expenses: spends }, memberIds);
    return {
      id: p.id,
      name: p.name,
      holderId: p.holderId,
      closed: !!p.closedAt,
      collected: ledger.collected,
      spent: ledger.spent,
      remaining: ledger.remaining,
      rows: ledger.rows,
      contributions: p.contributions.map((c) => ({
        id: c.id,
        memberId: c.memberId,
        amountCents: c.amountCents,
        method: c.method,
        createdAt: c.createdAt.toISOString(),
        canUndo: !p.closedAt && (c.recordedById === me.id || p.holderId === me.id),
      })),
      spends: expenses.filter((e) => spends.some((s) => s.id === e.id)),
    };
  });

  const payDetails = Object.fromEntries(
    trip.members.map((m) => [
      m.id,
      { upiId: m.upiId, accountName: m.accountName, accountNumber: m.accountNumber, ifsc: m.ifsc },
    ]),
  );

  const expensesData: ExpensesData = {
    items: expenses,
    total,
    myNet: netByMember.get(me.id) ?? 0,
    balances,
    transfers: simplifyDebts(netByMember),
    settlements: trip.settlements.map((s) => ({
      id: s.id,
      fromId: s.fromId,
      toId: s.toId,
      amountCents: s.amountCents,
      method: s.method,
      createdAt: s.createdAt.toISOString(),
      canUndo: s.recordedById === me.id || s.toId === me.id,
    })),
    payDetails,
  };

  // ----- itinerary -----
  const maxItemDay = Math.max(0, ...trip.itinerary.map((i) => i.day));
  const dayCount = totalDays(trip.startDate, trip.endDate, trip.planDays, maxItemDay);
  const today = todayInIndia();
  const memberName = new Map(trip.members.map((m) => [m.id, m.name.split(" ")[0]]));
  const itinerary: ItineraryDto = {
    days: Array.from({ length: dayCount }, (_, i) => {
      const d = dayDate(trip.startDate, i + 1);
      return { day: i + 1, dateLabel: d?.label ?? null, isToday: d?.iso === today, isPast: !!d && d.iso < today };
    }),
    items: [...trip.itinerary].sort((a, b) => a.day - b.day || compareItems(a, b)).map((i) => ({
      id: i.id,
      day: i.day,
      title: i.title,
      time: i.time,
      note: i.note,
      location: i.location,
      category: i.category,
      addedBy: i.createdById ? (i.createdById === me.id ? "you" : memberName.get(i.createdById) ?? null) : null,
    })),
    canRemoveLastDay: dayCount > Math.max(datedDays(trip.startDate, trip.endDate), 1) && maxItemDay < dayCount,
  };

  // ----- chat (latest page) -----
  const chatSince = new Date().toISOString();
  const chatRows = await prisma.message.findMany({
    where: { tripId: trip.id },
    include: { member: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
  });
  const chat = {
    initial: chatRows.slice(0, PAGE_SIZE).reverse().map(toDto),
    hasMore: chatRows.length > PAGE_SIZE,
    since: chatSince,
  };

  return (
    <Dashboard
      chat={chat}
      trip={tripDto}
      members={members}
      me={{ id: me.id, name: me.name, role: me.role }}
      poll={poll}
      maxVotes={maxVotes}
      expenses={expensesData}
      pools={pools}
      itinerary={itinerary}
      account={{ signedIn: !!user, linked: !!me.userId && me.userId === user?.id }}
    />
  );
}
