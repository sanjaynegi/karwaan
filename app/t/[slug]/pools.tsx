"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDay, formatMoney } from "@/lib/format";
import type { MemberDto, PaymentDetailsDto, PoolDto } from "./types";
import { Ava, CopyBtn, METHOD_LABEL, hasDetails, postJson, rupees } from "./expenses";

type Props = {
  slug: string;
  members: MemberDto[];
  me: { id: string; role: string };
  pools: PoolDto[];
  payDetails: Record<string, PaymentDetailsDto>;
};

function rowStatus(r: { contributed: number; used: number; remaining: number }) {
  if (r.contributed === 0 && r.used === 0) return { label: "Not in yet", cls: "" };
  if (r.remaining > 0) return { label: `${formatMoney(r.remaining)} left`, cls: "pos" };
  if (r.remaining === 0) return { label: "Used up", cls: "warn" };
  return { label: `${formatMoney(-r.remaining)} over`, cls: "neg" };
}

export default function Pools({ slug, members, me, pools, payDetails }: Props) {
  const router = useRouter();
  const byId = new Map(members.map((m) => [m.id, m]));
  const first = (id: string) => (id === me.id ? "You" : byId.get(id)?.name.split(" ")[0] ?? "Someone");

  // ---- create ----
  const [creating, setCreating] = useState(pools.length === 0 ? "closed" : "hidden"); // hidden | closed(=collapsed cta) | open
  const [newName, setNewName] = useState("Trip kitty");
  const [newHolder, setNewHolder] = useState(me.id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function createPool(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await postJson(`/api/trips/${slug}/pools`, "POST", { name: newName, holderId: newHolder });
      setCreating("hidden");
      router.refresh();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <p className="lbl">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6" /><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
        </svg>
        Shared pool
        {pools.length > 0 && creating === "hidden" && (
          <button className="linkbtn" style={{ marginLeft: "auto", textTransform: "none", letterSpacing: 0 }} onClick={() => setCreating("open")}>
            + New pool
          </button>
        )}
      </p>

      {pools.length === 0 && creating !== "open" && (
        <>
          <p className="sub" style={{ marginBottom: 12 }}>
            Everyone chips in to one person, who pays for cabs, meals and tickets from it. Caravan tracks how much of each
            person&apos;s money is left.
          </p>
          <button className="btn ghost sm block" onClick={() => setCreating("open")}>Start a pool</button>
        </>
      )}

      {creating === "open" && (
        <form onSubmit={createPool} className="poolnew">
          <label className="f" style={{ marginTop: 0 }}>Pool name</label>
          <input className="inp" value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Food & cabs kitty" />
          <label className="f">Who holds the money?</label>
          <div className="chips">
            {members.map((m) => (
              <button type="button" key={m.id} className="chip" aria-pressed={newHolder === m.id} onClick={() => setNewHolder(m.id)}>
                <Ava m={m} size={20} /> {m.id === me.id ? "Me" : m.name.split(" ")[0]}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button className="btn primary sm" disabled={busy}>{busy ? "Creating…" : "Create pool"}</button>
            <button type="button" className="btn ghost sm" onClick={() => setCreating(pools.length ? "hidden" : "closed")}>Cancel</button>
          </div>
          {err && <p className="err">{err}</p>}
        </form>
      )}

      {pools.map((p) => (
        <PoolPanel key={p.id} slug={slug} pool={p} me={me} byId={byId} first={first} holderPay={payDetails[p.holderId]} />
      ))}
    </div>
  );
}

function PoolPanel({
  slug,
  pool: p,
  me,
  byId,
  first,
  holderPay,
}: {
  slug: string;
  pool: PoolDto;
  me: { id: string; role: string };
  byId: Map<string, MemberDto>;
  first: (id: string) => string;
  holderPay?: PaymentDetailsDto;
}) {
  const router = useRouter();
  const iHold = p.holderId === me.id;
  const canManage = iHold || me.role === "coordinator";
  const mine = p.rows.find((r) => r.memberId === me.id)!;
  const active = p.rows.filter((r) => r.contributed || r.used);
  const notIn = p.rows.filter((r) => !r.contributed && !r.used);
  const pct = p.collected > 0 ? Math.min(100, (p.spent / p.collected) * 100) : p.spent > 0 ? 100 : 0;

  const [adding, setAdding] = useState(false);
  const [who, setWho] = useState(me.id);
  const [amt, setAmt] = useState(mine.remaining < 0 ? rupees(-mine.remaining) : "");
  const [method, setMethod] = useState(holderPay?.upiId ? "upi" : "cash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const giverIsMe = who === me.id;
  const payingHolder = giverIsMe && !iHold;
  const amtCents = Math.round(Number(amt) * 100);
  const upiHref =
    payingHolder && holderPay?.upiId && amtCents > 0
      ? `upi://pay?pa=${encodeURIComponent(holderPay.upiId)}&pn=${encodeURIComponent(byId.get(p.holderId)?.name ?? "")}&am=${rupees(amtCents)}&cu=INR&tn=${encodeURIComponent(p.name.slice(0, 40))}`
      : null;

  async function contribute(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await postJson(`/api/trips/${slug}/pools/${p.id}/contributions`, "POST", { memberId: who, amount: Number(amt), method });
      setAdding(false);
      setAmt("");
      router.refresh();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function undo(id: string) {
    await fetch(`/api/trips/${slug}/pools/${p.id}/contributions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    router.refresh();
  }

  async function setClosed(close: boolean) {
    setBusy(true);
    try {
      await postJson(`/api/trips/${slug}/pools/${p.id}`, "PATCH", { action: close ? "close" : "reopen" });
      setConfirmClose(false);
      router.refresh();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const myStatus = rowStatus(mine);

  return (
    <div className={`pool${p.closed ? " closed" : ""}`}>
      <div className="poolhead">
        <div style={{ minWidth: 0 }}>
          <div className="pname">🪙 {p.name}</div>
          <div className="who">
            Held by {iHold ? "you" : byId.get(p.holderId)?.name ?? "someone"} · {p.closed ? "Closed — moved to Settle up" : "Open"}
          </div>
        </div>
        <div className="pleft">
          <div className={`big ${p.remaining < 0 ? "neg" : ""}`}>{formatMoney(p.remaining)}</div>
          <div className="who">left in pool</div>
        </div>
      </div>

      <div className="pbar" aria-label={`${Math.round(pct)}% spent`}>
        <span style={{ width: `${pct}%` }} className={p.remaining < 0 ? "over" : ""} />
      </div>
      <div className="pstats">
        <span>Collected <b>{formatMoney(p.collected)}</b></span>
        <span>Spent <b>{formatMoney(p.spent)}</b></span>
      </div>
      {p.remaining < 0 && (
        <p className="note-sm warn" style={{ marginTop: 8 }}>
          Pool is overdrawn by {formatMoney(-p.remaining)} — {iHold ? "you're" : `${first(p.holderId)} is`} covering it.
          Members marked &ldquo;over&rdquo; should top up.
        </p>
      )}

      {/* my position */}
      {!p.closed && (mine.contributed > 0 || mine.used > 0) && (
        <div className={`pmine ${myStatus.cls}`}>
          You put in {formatMoney(mine.contributed)}, your share of spends is {formatMoney(mine.used)} →{" "}
          <b>{mine.remaining >= 0 ? myStatus.label : `top up ${formatMoney(-mine.remaining)}`}</b>
        </div>
      )}

      {/* per-member ledger */}
      {active.length > 0 && (
        <div className="ledger" role="table" aria-label="Pool balances">
          <div className="lrow lhead" role="row">
            <span role="columnheader">Member</span>
            <span role="columnheader">Put in</span>
            <span role="columnheader">Used</span>
            <span role="columnheader">Status</span>
          </div>
          {active.map((r) => {
            const st = rowStatus(r);
            const usedPct = r.contributed > 0 ? Math.min(100, (r.used / r.contributed) * 100) : 100;
            return (
              <div className="lrow" role="row" key={r.memberId}>
                <span className="lname" role="cell">
                  <Ava m={byId.get(r.memberId)} size={22} /> {first(r.memberId)}
                  {r.memberId === p.holderId && <span className="rl">Holder</span>}
                </span>
                <span role="cell">{formatMoney(r.contributed)}</span>
                <span role="cell">{formatMoney(r.used)}</span>
                <span role="cell" className={`lstat ${st.cls}`}>
                  {st.label}
                  <span className="mini"><span style={{ width: `${usedPct}%` }} className={r.remaining < 0 ? "over" : ""} /></span>
                </span>
              </div>
            );
          })}
        </div>
      )}
      {notIn.length > 0 && (
        <p className="who" style={{ marginTop: 8 }}>
          Not in yet: {notIn.map((r) => first(r.memberId)).join(", ")}
        </p>
      )}

      {/* actions */}
      {!p.closed && !adding && (
        <div className="pactions">
          <button className="btn primary sm" onClick={() => { setAdding(true); setWho(me.id); setErr(""); }}>
            {iHold ? "Record money received" : mine.remaining < 0 ? "Top up" : "Add money"}
          </button>
          {iHold && <span className="hint" style={{ margin: 0 }}>To spend, pick &ldquo;{p.name}&rdquo; under <i>Paid from</i> when adding an expense.</span>}
        </div>
      )}

      {!p.closed && adding && (
        <form className="xpanel" onSubmit={contribute}>
          {iHold && (
            <>
              <p className="lbl" style={{ margin: "0 0 6px" }}>Who gave you money?</p>
              <div className="chips" style={{ marginBottom: 10 }}>
                {[...byId.values()].map((m) => (
                  <button type="button" key={m.id} className="chip" aria-pressed={who === m.id} onClick={() => setWho(m.id)}>
                    <Ava m={m} size={20} /> {m.id === me.id ? "Me" : m.name.split(" ")[0]}
                  </button>
                ))}
              </div>
            </>
          )}

          {payingHolder && (
            <div className="paydet" style={{ marginBottom: 10 }}>
              {hasDetails(holderPay) ? (
                <>
                  {holderPay!.upiId && (
                    <div className="pd"><span className="k">UPI</span><span className="v">{holderPay!.upiId}</span><CopyBtn text={holderPay!.upiId} /></div>
                  )}
                  {holderPay!.accountNumber && (
                    <div className="pd"><span className="k">A/c</span><span className="v">{holderPay!.accountName} · {holderPay!.accountNumber} · {holderPay!.ifsc}</span><CopyBtn text={holderPay!.accountNumber} /></div>
                  )}
                </>
              ) : (
                <p className="note-sm">{first(p.holderId)} hasn&apos;t added UPI or bank details yet — hand over cash or ask in the chat.</p>
              )}
            </div>
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <input className="inp" type="number" inputMode="decimal" min="0" step="0.01" placeholder="₹ amount" value={amt} onChange={(e) => setAmt(e.target.value)} style={{ flex: 1, minWidth: 0 }} aria-label="Amount" />
            <select className="inp" value={method} onChange={(e) => setMethod(e.target.value)} style={{ flex: 1, minWidth: 0 }} aria-label="Method">
              {Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {upiHref && <a className="btn ghost sm block" style={{ marginTop: 8 }} href={upiHref}>Open UPI app · {formatMoney(amtCents)}</a>}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn primary sm" style={{ flex: 1 }} disabled={busy || !(Number(amt) > 0)}>
              {busy ? "Saving…" : payingHolder ? "I've sent it" : `Record ${giverIsMe ? "my" : `${first(who)}'s`} contribution`}
            </button>
            <button type="button" className="btn ghost sm" onClick={() => setAdding(false)}>Cancel</button>
          </div>
          {err && <p className="err">{err}</p>}
        </form>
      )}

      {/* history */}
      {(p.spends.length > 0 || p.contributions.length > 0) && (
        <button className="linkbtn" style={{ marginTop: 12 }} onClick={() => setShowHistory((s) => !s)}>
          {showHistory ? "Hide" : "Show"} activity ({p.contributions.length} in · {p.spends.length} spent)
        </button>
      )}
      {showHistory && (
        <div style={{ marginTop: 6 }}>
          {[
            ...p.contributions.map((c) => ({ kind: "in" as const, at: c.createdAt, c })),
            ...p.spends.map((s) => ({ kind: "out" as const, at: s.createdAt, s })),
          ]
            .sort((a, b) => (a.at < b.at ? 1 : -1))
            .map((x) =>
              x.kind === "in" ? (
                <div className="exp" key={x.c.id}>
                  <div>
                    <div className="desc">{first(x.c.memberId)} added money</div>
                    <div className="who">
                      {METHOD_LABEL[x.c.method] ?? x.c.method} · {formatDay(x.c.createdAt)}
                      {x.c.canUndo && <> · <button className="linkbtn" onClick={() => undo(x.c.id)}>Undo</button></>}
                    </div>
                  </div>
                  <div className="amt pos">+{formatMoney(x.c.amountCents)}</div>
                </div>
              ) : (
                <div className="exp" key={x.s.id}>
                  <div style={{ minWidth: 0 }}>
                    <div className="desc">{x.s.description}</div>
                    <div className="who">
                      For {x.s.splitAll ? "everyone" : x.s.splitNames.join(", ")} · {formatDay(x.s.createdAt)}
                    </div>
                  </div>
                  <div className="amt">−{formatMoney(x.s.amountCents)}</div>
                </div>
              ),
            )}
        </div>
      )}

      {/* close / reopen */}
      {canManage && (
        <div className="pclose">
          {p.closed ? (
            <button className="linkbtn" disabled={busy} onClick={() => setClosed(false)}>Reopen pool</button>
          ) : confirmClose ? (
            <div className="note-sm warn">
              Closing moves this pool into <b>Settle up</b>: whatever is left of each person&apos;s money is refunded by{" "}
              {iHold ? "you" : first(p.holderId)}, and anyone who went over pays the difference. You can reopen it later.
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button className="btn primary sm" disabled={busy} onClick={() => setClosed(true)}>Close &amp; settle</button>
                <button className="btn ghost sm" onClick={() => setConfirmClose(false)}>Not yet</button>
              </div>
            </div>
          ) : (
            <button className="linkbtn" onClick={() => setConfirmClose(true)}>Close pool &amp; settle up…</button>
          )}
        </div>
      )}
    </div>
  );
}
