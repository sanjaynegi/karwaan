"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const TYPES = [
  { id: "reunion", label: "Reunion", emoji: "🎓" },
  { id: "family", label: "Family", emoji: "👨‍👩‍👧" },
  { id: "group", label: "Group", emoji: "🧳" },
  { id: "office", label: "Office", emoji: "💼" },
];

export default function CreateTripForm({ heading = "Start a trip" }: { heading?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState("reunion");
  const [destination, setDestination] = useState("");
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [coordinatorName, setCoordinator] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type, destination, startDate, endDate, coordinatorName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      router.push(`/t/${data.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="card" id="create">
      <h1 className="title">{heading}</h1>
      <p className="sub">
        You&apos;ll be the coordinator. Add the basics — you can change everything later, and run a date poll once
        people join.
      </p>

      <form onSubmit={submit}>
        <label className="f" htmlFor="name">Trip name</label>
        <input
          id="name"
          className="inp big"
          placeholder="e.g. Goa Reunion 2026"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <label className="f">What kind of trip?</label>
        <div className="chips">
          {TYPES.map((t) => (
            <button
              type="button"
              key={t.id}
              className="chip"
              aria-pressed={type === t.id}
              onClick={() => setType(t.id)}
            >
              <span aria-hidden>{t.emoji}</span> {t.label}
            </button>
          ))}
        </div>

        <label className="f" htmlFor="dest">Destination <span style={{ textTransform: "none", color: "var(--ink-faint)" }}>(optional)</span></label>
        <input
          id="dest"
          className="inp"
          placeholder="e.g. Goa, India"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        />

        <div className="row2">
          <div>
            <label className="f" htmlFor="start">From</label>
            <input id="start" type="date" className="inp" value={startDate} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className="f" htmlFor="end">To</label>
            <input id="end" type="date" className="inp" value={endDate} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>

        <label className="f" htmlFor="coord">Your name</label>
        <input
          id="coord"
          className="inp"
          placeholder="So the group knows who set this up"
          value={coordinatorName}
          onChange={(e) => setCoordinator(e.target.value)}
          required
        />

        {error && <p className="err">{error}</p>}

        <div style={{ marginTop: 18 }}>
          <button className="btn primary block" disabled={busy}>
            {busy ? "Creating…" : "Create trip & get link"}
            {!busy && (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
