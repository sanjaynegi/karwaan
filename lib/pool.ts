// Per-pool bookkeeping: how much each member put in, how much of it their share
// of pool spends has used, and what's left.

type PoolInput = {
  contributions: { memberId: string; amountCents: number }[];
  expenses: { amountCents: number; shares: { memberId: string; amountCents: number }[] }[];
};

export type PoolLedgerRow = { memberId: string; contributed: number; used: number; remaining: number };

export function poolLedger(pool: PoolInput, memberIds: string[]) {
  const contributed = new Map<string, number>();
  const used = new Map<string, number>();
  for (const c of pool.contributions) contributed.set(c.memberId, (contributed.get(c.memberId) ?? 0) + c.amountCents);
  for (const e of pool.expenses)
    for (const s of e.shares) used.set(s.memberId, (used.get(s.memberId) ?? 0) + s.amountCents);

  const rows: PoolLedgerRow[] = memberIds.map((id) => {
    const c = contributed.get(id) ?? 0;
    const u = used.get(id) ?? 0;
    return { memberId: id, contributed: c, used: u, remaining: c - u };
  });

  const collected = pool.contributions.reduce((s, c) => s + c.amountCents, 0);
  const spent = pool.expenses.reduce((s, e) => s + e.amountCents, 0);
  return { rows, collected, spent, remaining: collected - spent };
}
