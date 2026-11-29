// Balance math for a trip. All amounts are integer paise ("cents").
//
// net > 0  → the group owes this member money
// net < 0  → this member owes the group money
// Sum of all nets is always 0.

type ExpenseLike = { paidById: string; amountCents: number; shares: { memberId: string; amountCents: number }[] };
type SettlementLike = { fromId: string; toId: string; amountCents: number };

export type Transfer = { fromId: string; toId: string; amountCents: number };

export function computeNet(expenses: ExpenseLike[], settlements: SettlementLike[]): Map<string, number> {
  const net = new Map<string, number>();
  const add = (id: string, v: number) => net.set(id, (net.get(id) ?? 0) + v);
  for (const e of expenses) {
    add(e.paidById, e.amountCents);
    for (const s of e.shares) add(s.memberId, -s.amountCents);
  }
  // Paying someone back reduces what you owe and what they're owed.
  for (const s of settlements) {
    add(s.fromId, s.amountCents);
    add(s.toId, -s.amountCents);
  }
  return net;
}

type PoolLike = {
  id: string;
  holderId: string;
  closedAt: Date | null;
  contributions: { memberId: string; amountCents: number }[];
};

/**
 * Trip balances, with shared pools handled:
 * - Open pool: its spends and contributions are tracked only inside the pool,
 *   so Settle up doesn't ask anyone to pay out kitty money mid-trip.
 * - Closed pool: a contribution counts as "member paid the holder", and each
 *   pool spend as "holder paid for the split". Leftover cash then shows up as
 *   the holder owing refunds; an overdraft as members owing the holder.
 */
export function tripNet(
  expenses: (ExpenseLike & { poolId: string | null })[],
  settlements: SettlementLike[],
  pools: PoolLike[],
): Map<string, number> {
  const closed = new Map(pools.filter((p) => p.closedAt).map((p) => [p.id, p]));
  const counted = expenses.filter((e) => !e.poolId || closed.has(e.poolId));
  const flows = [...settlements];
  for (const p of closed.values())
    for (const c of p.contributions) flows.push({ fromId: c.memberId, toId: p.holderId, amountCents: c.amountCents });
  return computeNet(counted, flows);
}

/**
 * Fewest-ish payments to square everyone up: repeatedly match the biggest
 * debtor with the biggest creditor. At most (n - 1) transfers.
 */
export function simplifyDebts(net: Map<string, number>): Transfer[] {
  const creditors = [...net].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
  const debtors = [...net].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  creditors.sort((a, b) => b.v - a.v);
  debtors.sort((a, b) => b.v - a.v);

  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amt = Math.min(debtors[i].v, creditors[j].v);
    if (amt > 0) out.push({ fromId: debtors[i].id, toId: creditors[j].id, amountCents: amt });
    debtors[i].v -= amt;
    creditors[j].v -= amt;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }
  return out;
}

/** Split `total` equally across `ids`, handing leftover paise to the first few. */
export function equalShares(total: number, ids: string[]): { memberId: string; amountCents: number }[] {
  const base = Math.floor(total / ids.length);
  let remainder = total - base * ids.length;
  return ids.map((memberId) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return { memberId, amountCents: base + extra };
  });
}

// ---- payment details validation ----
export const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const ACCOUNT_RE = /^\d{9,18}$/;
