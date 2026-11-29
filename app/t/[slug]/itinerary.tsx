"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CATEGORIES,
  CATEGORY_IDS,
  formatTime,
  parseQuickAdd,
  starterSuggestions,
  type Category,
} from "@/lib/itinerary";
import type { ItineraryDto, ItineraryItemDto } from "./types";

type Props = { slug: string; tripName: string; destination: string | null; data: ItineraryDto };

const EXAMPLES = [
  "9am breakfast at the beach shack",
  "Check in at the villa 2pm",
  "4:30pm sunset cruise",
  "Dinner at 8:30 pm",
  "Drive to the fort 7am",
];

const catOf = (c: string) => CATEGORIES[(c in CATEGORIES ? c : "other") as Category];

function mapsHref(location: string, destination: string | null) {
  const q = destination && !location.toLowerCase().includes(destination.toLowerCase()) ? `${location}, ${destination}` : location;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

export default function Itinerary({ slug, tripName, destination, data }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const refresh = () => startTransition(() => router.refresh());
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(() => {
    // Mid-trip: fold away days that are already done.
    const ongoing = data.days.some((d) => d.isToday);
    return new Set(ongoing ? data.days.filter((d) => d.isPast).map((d) => d.day) : []);
  });

  const byDay = useMemo(() => {
    const m = new Map<number, ItineraryItemDto[]>();
    for (const it of data.items) m.set(it.day, [...(m.get(it.day) ?? []), it]);
    return m;
  }, [data.items]);

  const total = data.days.length;
  const planned = data.items.length;

  function toggle(day: number) {
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(day)) n.delete(day);
      else n.add(day);
      return n;
    });
  }

  function jump(day: number) {
    setCollapsed((s) => {
      const n = new Set(s);
      n.delete(day);
      return n;
    });
    requestAnimationFrame(() => document.getElementById(`day-${day}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function changeDays(action: "add" | "remove") {
    setErr("");
    try {
      await send(`/api/trips/${slug}/itinerary/days`, "POST", { action });
      refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  function share() {
    const url = `${window.location.origin}/t/${slug}`;
    const lines = [`*${tripName} — plan* 🗓️`];
    for (const d of data.days) {
      const items = byDay.get(d.day) ?? [];
      if (!items.length) continue;
      lines.push("", `*Day ${d.day}${d.dateLabel ? ` · ${d.dateLabel}` : ""}*`);
      for (const it of items)
        lines.push(`${catOf(it.category).emoji} ${it.time ? `${formatTime(it.time)} — ` : ""}${it.title}${it.location ? ` (📍 ${it.location})` : ""}`);
    }
    lines.push("", `Full plan & edits: ${url}`);
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className={`card itin${pending ? " busy" : ""}`}>
      <div className="itinhead">
        <p className="lbl" style={{ margin: 0 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" />
          </svg>
          Itinerary · {total} {total === 1 ? "day" : "days"}
          {planned > 0 && ` · ${planned} ${planned === 1 ? "plan" : "plans"}`}
        </p>
        {planned > 0 && (
          <button className="btn wa sm" onClick={share}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.7 4.8-1.3A10 10 0 1 0 12 2Z" /></svg>
            Share plan
          </button>
        )}
      </div>

      {planned === 0 && (
        <p className="sub" style={{ margin: "8px 0 0" }}>
          Type plans the way you&apos;d text them — <i>&ldquo;9am breakfast at the shack&rdquo;</i> — and Caravan sorts them by time.
          Anyone on the trip can add or edit.
        </p>
      )}

      {total > 1 && (
        <div className="daystrip" role="tablist" aria-label="Jump to day">
          {data.days.map((d) => {
            const n = byDay.get(d.day)?.length ?? 0;
            return (
              <button
                key={d.day}
                role="tab"
                className={`daypill${d.isToday ? " today" : ""}${d.isPast ? " past" : ""}`}
                onClick={() => jump(d.day)}
                title={d.dateLabel ?? undefined}
              >
                <b>Day {d.day}</b>
                <span>{d.isToday ? "Today" : d.dateLabel?.split(", ")[1] ?? (n ? `${n} plan${n === 1 ? "" : "s"}` : "Empty")}</span>
                {n > 0 && <i className="dot" aria-label={`${n} plans`} />}
              </button>
            );
          })}
        </div>
      )}

      {data.days.map((d, idx) => {
        const items = byDay.get(d.day) ?? [];
        const isCollapsed = collapsed.has(d.day);
        return (
          <section key={d.day} id={`day-${d.day}`} className={`day${d.isToday ? " today" : ""}${d.isPast ? " past" : ""}`}>
            <button className="dayhead" onClick={() => toggle(d.day)} aria-expanded={!isCollapsed}>
              <span className="dnum">Day {d.day}</span>
              {d.dateLabel && <span className="ddate">{d.dateLabel}</span>}
              {d.isToday && <span className="tbadge">Today</span>}
              <span className="dcount">{items.length ? `${items.length} ${items.length === 1 ? "plan" : "plans"}` : "Nothing yet"}</span>
              <svg className={`chev${isCollapsed ? "" : " open"}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
            </button>

            {!isCollapsed && (
              <>
                {items.length > 0 && (
                  <ol className="timeline">
                    {items.map((it) =>
                      editing === it.id ? (
                        <li key={it.id} className="tl editing">
                          <EditItem
                            slug={slug}
                            item={it}
                            dayCount={total}
                            dayLabels={data.days}
                            onDone={(changed) => {
                              setEditing(null);
                              if (changed) refresh();
                            }}
                          />
                        </li>
                      ) : (
                        <li key={it.id} className={`tl c-${it.category}`}>
                          <button className="tlbtn" onClick={() => setEditing(it.id)} aria-label={`Edit ${it.title}`}>
                            <span className="tt">{it.time ? formatTime(it.time) : <span className="anytime">Anytime</span>}</span>
                            <span className="te" aria-hidden>{catOf(it.category).emoji}</span>
                            <span className="tb">
                              <span className="ttl">{it.title}</span>
                              {it.note && <span className="tnote">{it.note}</span>}
                              {it.addedBy && <span className="tby">added by {it.addedBy}</span>}
                            </span>
                          </button>
                          {it.location && (
                            <a className="tloc" href={mapsHref(it.location, destination)} target="_blank" rel="noopener noreferrer">
                              📍 {it.location}
                            </a>
                          )}
                        </li>
                      ),
                    )}
                  </ol>
                )}

                {items.length === 0 && (
                  <div className="starters">
                    {starterSuggestions(d.day, total).map((s) => (
                      <StarterChip key={s.title} slug={slug} day={d.day} s={s} onAdded={refresh} onError={setErr} />
                    ))}
                  </div>
                )}

                <QuickAdd slug={slug} day={d.day} placeholder={EXAMPLES[idx % EXAMPLES.length]} onAdded={refresh} onError={setErr} />
              </>
            )}
          </section>
        );
      })}

      {err && <p className="err">{err}</p>}

      <div className="dayactions">
        <button className="btn ghost sm" onClick={() => changeDays("add")} disabled={pending}>+ Add a day</button>
        {data.canRemoveLastDay && (
          <button className="linkbtn" onClick={() => changeDays("remove")} disabled={pending}>Remove Day {total}</button>
        )}
      </div>
    </div>
  );
}

function StarterChip({
  slug,
  day,
  s,
  onAdded,
  onError,
}: {
  slug: string;
  day: number;
  s: { title: string; time: string | null; category: Category };
  onAdded: () => void;
  onError: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="starter"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await send(`/api/trips/${slug}/itinerary`, "POST", { day, title: s.title, time: s.time, category: s.category });
          onAdded();
        } catch (e) {
          onError((e as Error).message);
          setBusy(false);
        }
      }}
    >
      + {CATEGORIES[s.category].emoji} {s.title}
      {s.time && <span>{formatTime(s.time)}</span>}
    </button>
  );
}

function QuickAdd({
  slug,
  day,
  placeholder,
  onAdded,
  onError,
}: {
  slug: string;
  day: number;
  placeholder: string;
  onAdded: () => void;
  onError: (m: string) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const preview = text.trim() ? parseQuickAdd(text) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || !preview?.title) return;
    setBusy(true);
    setText(""); // clear right away so the next plan can be typed
    try {
      await send(`/api/trips/${slug}/itinerary`, "POST", { day, text: t });
      onAdded();
    } catch (x) {
      setText(t);
      onError((x as Error).message);
    } finally {
      setBusy(false);
      ref.current?.focus();
    }
  }

  return (
    <form className="quickadd" onSubmit={submit}>
      <div className="qarow">
        <input
          ref={ref}
          className="inp"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Add a plan… e.g. ${placeholder}`}
          maxLength={160}
          aria-label={`Add a plan to day ${day}`}
          enterKeyHint="done"
        />
        <button className="btn primary sm" disabled={busy || !preview?.title} aria-label="Add plan">Add</button>
      </div>
      {preview?.title && (
        <div className="qapreview" aria-live="polite">
          {CATEGORIES[preview.category].emoji}{" "}
          <b>{preview.time ? formatTime(preview.time) : "Anytime"}</b> · {preview.title}
          <span className="hint" style={{ margin: 0 }}>↵ to add · tap it later to edit</span>
        </div>
      )}
    </form>
  );
}

function EditItem({
  slug,
  item,
  dayCount,
  dayLabels,
  onDone,
}: {
  slug: string;
  item: ItineraryItemDto;
  dayCount: number;
  dayLabels: { day: number; dateLabel: string | null }[];
  onDone: (changed: boolean) => void;
}) {
  const [f, setF] = useState({
    title: item.title,
    time: item.time ?? "",
    category: item.category as Category,
    location: item.location ?? "",
    note: item.note ?? "",
    day: item.day,
  });
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await send(`/api/trips/${slug}/itinerary/${item.id}`, "PATCH", { ...f, time: f.time || null });
      onDone(true);
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  }

  async function del() {
    setBusy(true);
    try {
      await send(`/api/trips/${slug}/itinerary/${item.id}`, "DELETE");
      onDone(true);
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="editform" onSubmit={save} onKeyDown={(e) => e.key === "Escape" && onDone(false)}>
      <input className="inp" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} autoFocus aria-label="Plan" />
      <div className="row2" style={{ marginTop: 8 }}>
        <div className="timefield">
          <input className="inp" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} aria-label="Time" />
          {f.time && <button type="button" className="linkbtn" onClick={() => setF({ ...f, time: "" })}>Anytime</button>}
        </div>
        {dayCount > 1 ? (
          <select className="inp" value={f.day} onChange={(e) => setF({ ...f, day: Number(e.target.value) })} aria-label="Day">
            {dayLabels.map((d) => (
              <option key={d.day} value={d.day}>Day {d.day}{d.dateLabel ? ` · ${d.dateLabel}` : ""}</option>
            ))}
          </select>
        ) : (
          <span />
        )}
      </div>
      <div className="chips" style={{ marginTop: 8 }}>
        {CATEGORY_IDS.map((c) => (
          <button type="button" key={c} className="chip" aria-pressed={f.category === c} onClick={() => setF({ ...f, category: c })}>
            {CATEGORIES[c].emoji} {CATEGORIES[c].label}
          </button>
        ))}
      </div>
      <input className="inp" style={{ marginTop: 8 }} placeholder="📍 Place (opens in Maps)" value={f.location} maxLength={120} onChange={(e) => setF({ ...f, location: e.target.value })} />
      <textarea className="inp" style={{ marginTop: 8, resize: "vertical" }} rows={2} placeholder="Notes — booking ref, what to carry, who's driving…" value={f.note} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} />
      {err && <p className="err">{err}</p>}
      <div className="editactions">
        <button className="btn primary sm" disabled={busy || !f.title.trim()}>Save</button>
        <button type="button" className="btn ghost sm" onClick={() => onDone(false)}>Cancel</button>
        <span style={{ marginLeft: "auto" }}>
          {confirmDel ? (
            <>
              <span className="hint" style={{ margin: "0 8px 0 0" }}>Delete this plan?</span>
              <button type="button" className="linkbtn" style={{ color: "var(--coral)" }} onClick={del} disabled={busy}>Delete</button>
              {" · "}
              <button type="button" className="linkbtn" onClick={() => setConfirmDel(false)}>Keep</button>
            </>
          ) : (
            <button type="button" className="linkbtn" style={{ color: "var(--coral)" }} onClick={() => setConfirmDel(true)}>Delete</button>
          )}
        </span>
      </div>
    </form>
  );
}
