"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TripDto, MemberDto } from "./types";
import { TYPE_META } from "./types";

export default function JoinView({ trip, members, signedIn }: { trip: TripDto; members: MemberDto[]; signedIn: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const meta = TYPE_META[trip.type] ?? TYPE_META.group;
  const shown = members.slice(0, 4);
  const extra = members.length - shown.length;

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${trip.slug}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="brandbar">
        <div className="mark" aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 17h13V7H3z" /><path d="M16 10h3l2 3v4h-5z" />
            <circle cx="7" cy="17" r="1.6" fill="#fff" /><circle cx="17.5" cy="17" r="1.6" fill="#fff" />
          </svg>
        </div>
        <b>Caravan</b>
      </div>

      <div className="card">
        <p className="sub" style={{ margin: "0 0 14px" }}>
          <b style={{ color: "var(--ink)" }}>{trip.createdBy}</b> invited you to join
        </p>

        <div className="triphead">
          <span className="badge">{meta.emoji} {meta.label}</span>
          <h1>{trip.name}</h1>
          <div className="meta">
            {trip.destination && (
              <span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0 1 18 0Z" /><circle cx="12" cy="10" r="3" />
                </svg>
                {trip.destination}
              </span>
            )}
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
              {trip.dateText}
            </span>
          </div>
        </div>

        <div className="avarow stack" style={{ marginTop: 16 }}>
          {shown.map((m) => (
            <div key={m.id} className="ava" style={{ background: m.color }} title={m.name}>{m.initials}</div>
          ))}
          {extra > 0 && <div className="ava" style={{ background: "var(--panel-2)", color: "var(--ink-soft)" }}>+{extra}</div>}
          <span style={{ marginLeft: 12, fontSize: 13.5, color: "var(--ink-soft)", fontWeight: 600 }}>
            {members.length} {members.length === 1 ? "person" : "people"} going
          </span>
        </div>

        <form onSubmit={join}>
          <label className="f" htmlFor="jn">Add your name to join</label>
          <input id="jn" className="inp big" placeholder="e.g. Aditi Verma" value={name} onChange={(e) => setName(e.target.value)} required />
          {error && <p className="err">{error}</p>}
          <div style={{ marginTop: 16 }}>
            <button className="btn primary block" disabled={busy}>
              {busy ? "Joining…" : "Join this trip"}
            </button>
          </div>
        </form>

        <div className="note" style={{ marginTop: 16 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          </svg>
          {signedIn
            ? "You're signed in — this spot will be tied to your phone, so you can get back in from any device."
            : "No account needed — just your name. This device remembers you for the trip."}
        </div>

        {!signedIn && (
          <p className="hint" style={{ textAlign: "center", marginTop: 14 }}>
            Already on this trip, but on a new device or after clearing your browser?{" "}
            <Link href={`/signin?next=${encodeURIComponent(`/t/${trip.slug}`)}`} className="navlink">
              Sign in with your phone
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
