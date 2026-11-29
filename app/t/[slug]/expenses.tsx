"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDay, formatMoney } from "@/lib/format";
import type { ExpensesData, MemberDto, PaymentDetailsDto, PoolDto, TransferDto } from "./types";

type Props = {
  slug: string;
  tripName: string;
  members: MemberDto[];
  meId: string;
  data: ExpensesData;
  pools: PoolDto[];
};

export const METHOD_LABEL: Record<string, string> = { upi: "UPI", bank: "Bank transfer", cash: "Cash", other: "Other" };

export function rupees(cents: number) {
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

export function hasDetails(p?: PaymentDetailsDto) {
  return !!p && !!(p.upiId || p.accountNumber);
}

export async function postJson(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

export function Ava({ m, size = 26 }: { m?: MemberDto; size?: number }) {
  return (
    <div className="ava" style={{ background: m?.color ?? "var(--line)", width: size, height: size, fontSize: size * 0.42 }}>
      {m?.initials ?? "?"}
    </div>
  );
}

export function CopyBtn({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="cp"
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export default function Expenses({ slug, tripName, members, meId, data, pools }: Props) {
  const router = useRouter();
  const byId = new Map(members.map((m) => [m.id, m]));
  const first = (id: string) => (id === meId ? "You" : byId.get(id)?.name.split(" ")[0] ?? "Someone");

  // ---------------- add expense ----------------
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [splitAll, setSplitAll] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(members.map((m) => m.id)));
  const [adding, setAdding] = useState(false);
  const [expErr, setExpErr] = useState("");
  const myPools = pools.filter((p) => p.holderId === meId && !p.closed);
  const [paidFrom, setPaidFrom] = useState<string>(""); // "" = my own pocket, else pool id
  const fromPool = myPools.find((p) => p.id === paidFrom);
  const hasOpenPools = pools.some((p) => !p.closed);

  const splitIds = splitAll ? members.map((m) => m.id) : members.filter((m) => selected.has(m.id)).map((m) => m.id);
  const amountNum = Number(amount);
  const perHead = splitIds.length && amountNum > 0 ? (amountNum * 100) / splitIds.length : 0;

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!desc.trim() || !amount || splitIds.length === 0) return;
    setAdding(true);
    setExpErr("");
    try {
      await postJson(`/api/trips/${slug}/expenses`, "POST", {
        description: desc.trim(),
        amount: amountNum,
        splitWith: splitAll ? undefined : splitIds,
        poolId: fromPool?.id,
      });
      setDesc("");
      setAmount("");
      setSplitAll(true);
      setSelected(new Set(members.map((m) => m.id)));
      router.refresh();
    } catch (err) {
      setExpErr((err as Error).message);
    } finally {
      setAdding(false);
    }
  }

  // ---------------- settle ----------------
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [settleAmt, setSettleAmt] = useState("");
  const [method, setMethod] = useState("upi");
  const [settling, setSettling] = useState(false);
  const [settleErr, setSettleErr] = useState("");

  function openTransfer(t: TransferDto) {
    const key = `${t.fromId}>${t.toId}`;
    if (openKey === key) return setOpenKey(null);
    setOpenKey(key);
    setSettleAmt(rupees(t.amountCents));
    const p = data.payDetails[t.toId];
    setMethod(p?.upiId ? "upi" : p?.accountNumber ? "bank" : "cash");
    setSettleErr("");
  }

  async function recordSettlement(t: TransferDto) {
    setSettling(true);
    setSettleErr("");
    try {
      await postJson(`/api/trips/${slug}/settlements`, "POST", {
        fromId: t.fromId,
        toId: t.toId,
        amount: Number(settleAmt),
        method,
      });
      setOpenKey(null);
      router.refresh();
    } catch (err) {
      setSettleErr((err as Error).message);
    } finally {
      setSettling(false);
    }
  }

  async function undoSettlement(id: string) {
    await fetch(`/api/trips/${slug}/settlements?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    router.refresh();
  }

  // ---------------- my payment details ----------------
  const mine = data.payDetails[meId];
  const [editingPay, setEditingPay] = useState(false);
  const [pay, setPay] = useState({
    upiId: mine?.upiId ?? "",
    accountName: mine?.accountName ?? "",
    accountNumber: mine?.accountNumber ?? "",
    ifsc: mine?.ifsc ?? "",
  });
  const [savingPay, setSavingPay] = useState(false);
  const [payErr, setPayErr] = useState("");

  async function savePay(e: React.FormEvent) {
    e.preventDefault();
    setSavingPay(true);
    setPayErr("");
    try {
      await postJson(`/api/trips/${slug}/payment-details`, "PUT", pay);
      setEditingPay(false);
      router.refresh();
    } catch (err) {
      setPayErr((err as Error).message);
    } finally {
      setSavingPay(false);
    }
  }

  const iAmOwedSomething = data.transfers.some((t) => t.toId === meId);

  return (
    <>
      {/* ================= Expenses ================= */}
      <div className="card">
        <p className="lbl">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
          Split expenses
        </p>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
          <span style={{ fontSize: 13, color: "var(--ink-faint)", fontWeight: 600 }}>Total spent</span>
          <span style={{ fontFamily: "var(--font-d)", fontWeight: 700, fontSize: 20 }}>{formatMoney(data.total)}</span>
        </div>
        <div style={{ marginBottom: 14, fontSize: 13.5, fontWeight: 600 }}>
          {data.myNet > 0 ? (
            <span className="pos">You&apos;re owed {formatMoney(data.myNet)}</span>
          ) : data.myNet < 0 ? (
            <span className="neg">You owe {formatMoney(-data.myNet)}</span>
          ) : (
            <span style={{ color: "var(--ink-faint)" }}>You&apos;re all settled up</span>
          )}
        </div>

        {hasOpenPools && (
          <p className="note-sm" style={{ marginBottom: 10 }}>
            Spending from an open pool is tracked in the pool card. It joins these balances when the pool is closed.
          </p>
        )}
        {data.items.length === 0 && <p className="empty">No expenses logged yet.</p>}
        {data.items.map((e) => (
          <div className="exp" key={e.id}>
            <div style={{ minWidth: 0 }}>
              <div className="desc">{e.description}</div>
              <div className="who">
                {e.poolName ? (
                  <>
                    <span className="poolchip">{e.poolName}</span> spent by {e.paidByMe ? "you" : e.paidByName} ·{" "}
                  </>
                ) : (
                  <>Paid by {e.paidByMe ? "you" : e.paidByName} · </>
                )}
                {e.splitAll ? `split equally, everyone (${e.splitCount})` : `split between ${e.splitNames.join(", ")}`}
              </div>
              {e.myShare > 0 && !e.paidByMe && <div className="who">Your share {formatMoney(e.myShare)}</div>}
            </div>
            <div className="amt">{formatMoney(e.amountCents)}</div>
          </div>
        ))}

        {data.balances.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <p className="lbl" style={{ marginBottom: 4 }}>Who&apos;s up, who&apos;s down</p>
            {data.balances.map((b) => (
              <div className="balance" key={b.id}>
                <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <Ava m={byId.get(b.id)} />
                  {b.name}
                </span>
                <b className={b.net >= 0 ? "pos" : "neg"}>
                  {b.net >= 0 ? "+" : "−"}
                  {formatMoney(Math.abs(b.net))}
                </b>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={addExpense} className="addexp">
          <p className="lbl" style={{ marginBottom: 8 }}>Add an expense you paid</p>
          {myPools.length > 0 && (
            <div className="chips" style={{ marginBottom: 10 }} role="radiogroup" aria-label="Paid from">
              <button type="button" className="chip" aria-pressed={!fromPool} onClick={() => setPaidFrom("")}>
                💳 My own money
              </button>
              {myPools.map((p) => (
                <button type="button" key={p.id} className="chip" aria-pressed={paidFrom === p.id} onClick={() => setPaidFrom(p.id)}>
                  🪙 {p.name} · {formatMoney(p.remaining)} left
                </button>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <input className="inp" placeholder="What was it? e.g. Villa deposit" value={desc} maxLength={120} onChange={(e) => setDesc(e.target.value)} style={{ flex: 2 }} />
            <input className="inp" type="number" inputMode="decimal" min="0" step="0.01" placeholder="₹" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
          </div>

          <div className="splitmode" role="radiogroup" aria-label="Split between">
            <button type="button" role="radio" aria-checked={splitAll} className={splitAll ? "on" : ""} onClick={() => setSplitAll(true)}>
              Everyone
            </button>
            <button type="button" role="radio" aria-checked={!splitAll} className={!splitAll ? "on" : ""} onClick={() => setSplitAll(false)}>
              Selected members
            </button>
          </div>

          {!splitAll && (
            <div className="chips" style={{ marginTop: 10 }}>
              {members.map((m) => (
                <button type="button" key={m.id} className="chip" aria-pressed={selected.has(m.id)} onClick={() => toggle(m.id)}>
                  <Ava m={m} size={20} />
                  {m.id === meId ? "You" : m.name.split(" ")[0]}
                </button>
              ))}
            </div>
          )}

          <div className="splithint">
            {splitIds.length === 0
              ? "Pick at least one person"
              : perHead > 0
                ? `${formatMoney(Math.round(perHead))} each · ${splitIds.length} ${splitIds.length === 1 ? "person" : "people"}`
                : `Split equally between ${splitIds.length} ${splitIds.length === 1 ? "person" : "people"}`}
            {fromPool && amountNum > 0 && amountNum * 100 > fromPool.remaining && (
              <span className="neg">
                {" "}· goes {formatMoney(Math.round(amountNum * 100 - Math.max(0, fromPool.remaining)))} over the pool — you&apos;ll cover the gap
              </span>
            )}
          </div>

          <button className="btn primary sm block" disabled={adding || !desc.trim() || !(amountNum > 0) || splitIds.length === 0}>
            {adding ? "Adding…" : fromPool ? `Pay from ${fromPool.name}` : "Add expense"}
          </button>
          {expErr && <p className="err">{expErr}</p>}
        </form>
      </div>

      {/* ================= Settle up ================= */}
      <div className="card">
        <p className="lbl">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" />
          </svg>
          Settle up
        </p>

        {data.transfers.length === 0 ? (
          <p className="empty">{data.items.length ? "Everyone's square 🎉" : "Nothing to settle yet."}</p>
        ) : (
          <p className="sub" style={{ marginBottom: 10 }}>
            The fewest payments that square everyone up.
          </p>
        )}

        {data.transfers.map((t) => {
          const key = `${t.fromId}>${t.toId}`;
          const open = openKey === key;
          const iPay = t.fromId === meId;
          const iReceive = t.toId === meId;
          const to = byId.get(t.toId);
          const p = data.payDetails[t.toId];
          const upiHref = p?.upiId
            ? `upi://pay?pa=${encodeURIComponent(p.upiId)}&pn=${encodeURIComponent(to?.name ?? "")}&am=${rupees(t.amountCents)}&cu=INR&tn=${encodeURIComponent(tripName.slice(0, 40))}`
            : null;

          return (
            <div className={`xfer${open ? " open" : ""}${iPay || iReceive ? " mine" : ""}`} key={key}>
              <div className="xrow">
                <Ava m={byId.get(t.fromId)} />
                <span className="xtxt">
                  <b>{first(t.fromId)}</b> {iPay ? "pay" : "pays"} <b>{iReceive ? "you" : first(t.toId)}</b>
                </span>
                <b className="xamt">{formatMoney(t.amountCents)}</b>
                {(iPay || iReceive) && (
                  <button className="btn ghost sm" onClick={() => openTransfer(t)}>
                    {open ? "Close" : iPay ? "Pay" : "Received?"}
                  </button>
                )}
              </div>

              {open && (
                <div className="xpanel">
                  {iPay && (
                    <>
                      {hasDetails(p) ? (
                        <div className="paydet">
                          {p.upiId && (
                            <div className="pd">
                              <span className="k">UPI</span>
                              <span className="v">{p.upiId}</span>
                              <CopyBtn text={p.upiId} />
                            </div>
                          )}
                          {p.accountNumber && (
                            <>
                              <div className="pd">
                                <span className="k">Name</span>
                                <span className="v">{p.accountName}</span>
                              </div>
                              <div className="pd">
                                <span className="k">A/c</span>
                                <span className="v">{p.accountNumber}</span>
                                <CopyBtn text={p.accountNumber} />
                              </div>
                              <div className="pd">
                                <span className="k">IFSC</span>
                                <span className="v">{p.ifsc}</span>
                                <CopyBtn text={p.ifsc ?? ""} />
                              </div>
                            </>
                          )}
                          {upiHref && (
                            <a className="btn primary sm block" href={upiHref}>
                              Open UPI app · {formatMoney(t.amountCents)}
                            </a>
                          )}
                          {upiHref && <p className="hint">Opens GPay / PhonePe / Paytm on your phone.</p>}
                        </div>
                      ) : (
                        <p className="note-sm">
                          {first(t.toId)} hasn&apos;t added UPI or bank details yet. Ask them in the group chat, or pay
                          in cash.
                        </p>
                      )}
                      <p className="lbl" style={{ margin: "12px 0 6px" }}>After paying, record it</p>
                    </>
                  )}
                  {iReceive && <p className="lbl" style={{ margin: "0 0 6px" }}>Got paid by {first(t.fromId)}? Record it</p>}

                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      className="inp"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={settleAmt}
                      onChange={(e) => setSettleAmt(e.target.value)}
                      aria-label="Amount"
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    <select className="inp" value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Method" style={{ flex: 1, minWidth: 0 }}>
                      {Object.entries(METHOD_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    className="btn primary sm block"
                    style={{ marginTop: 8 }}
                    disabled={settling || !(Number(settleAmt) > 0)}
                    onClick={() => recordSettlement(t)}
                  >
                    {settling ? "Saving…" : iPay ? "Mark as paid" : "Mark as received"}
                  </button>
                  {settleErr && <p className="err">{settleErr}</p>}
                </div>
              )}
            </div>
          );
        })}

        {data.settlements.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <p className="lbl" style={{ marginBottom: 4 }}>Payments made</p>
            {data.settlements.map((s) => (
              <div className="exp" key={s.id}>
                <div>
                  <div className="desc">
                    {first(s.fromId)} → {s.toId === meId ? "you" : first(s.toId)}
                  </div>
                  <div className="who">
                    {METHOD_LABEL[s.method] ?? s.method} · {formatDay(s.createdAt)}
                    {s.canUndo && (
                      <>
                        {" · "}
                        <button className="linkbtn" onClick={() => undoSettlement(s.id)}>Undo</button>
                      </>
                    )}
                  </div>
                </div>
                <div className="amt pos">{formatMoney(s.amountCents)}</div>
              </div>
            ))}
          </div>
        )}

        {/* ---- my payment details ---- */}
        <div className="mypay">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <p className="lbl" style={{ margin: 0 }}>How you get paid back</p>
            {!editingPay && (
              <button className="linkbtn" onClick={() => setEditingPay(true)}>
                {hasDetails(mine) ? "Edit" : "Add details"}
              </button>
            )}
          </div>

          {!editingPay &&
            (hasDetails(mine) ? (
              <div className="paydet" style={{ marginTop: 8 }}>
                {mine.upiId && (
                  <div className="pd"><span className="k">UPI</span><span className="v">{mine.upiId}</span></div>
                )}
                {mine.accountNumber && (
                  <div className="pd">
                    <span className="k">Bank</span>
                    <span className="v">
                      {mine.accountName} · ••{mine.accountNumber.slice(-4)} · {mine.ifsc}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className={`note-sm${iAmOwedSomething ? " warn" : ""}`} style={{ marginTop: 8 }}>
                {iAmOwedSomething
                  ? "People owe you money. Add your UPI ID or bank details so they can pay you."
                  : "Add your UPI ID or bank details so others can pay you back."}
              </p>
            ))}

          {editingPay && (
            <form onSubmit={savePay} style={{ marginTop: 8 }}>
              <label className="f" style={{ marginTop: 6 }}>UPI ID</label>
              <input className="inp" placeholder="yourname@okhdfc" value={pay.upiId} onChange={(e) => setPay({ ...pay, upiId: e.target.value })} autoComplete="off" />
              <label className="f">Bank account (optional)</label>
              <input className="inp" placeholder="Account holder name" value={pay.accountName} onChange={(e) => setPay({ ...pay, accountName: e.target.value })} />
              <div className="row2" style={{ marginTop: 8 }}>
                <input className="inp" placeholder="Account number" inputMode="numeric" value={pay.accountNumber} onChange={(e) => setPay({ ...pay, accountNumber: e.target.value })} autoComplete="off" />
                <input className="inp" placeholder="IFSC" value={pay.ifsc} onChange={(e) => setPay({ ...pay, ifsc: e.target.value.toUpperCase() })} autoComplete="off" />
              </div>
              <p className="hint">Only people on this trip can see these.</p>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button className="btn primary sm" disabled={savingPay}>{savingPay ? "Saving…" : "Save"}</button>
                <button type="button" className="btn ghost sm" onClick={() => { setEditingPay(false); setPayErr(""); }}>Cancel</button>
              </div>
              {payErr && <p className="err">{payErr}</p>}
            </form>
          )}
        </div>
      </div>
    </>
  );
}
