"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TripDto, MemberDto, PollOptionDto, ExpensesData, PoolDto, ItineraryDto } from "./types";
import { TYPE_META } from "./types";
import type { ChatMessageDto } from "@/lib/chat";
import Chat from "./chat";
import Expenses from "./expenses";
import Pools from "./pools";
import AccountBanner from "./account-banner";
import Itinerary from "./itinerary";

type Props = {
  chat: { initial: ChatMessageDto[]; hasMore: boolean; since: string };
  trip: TripDto;
  members: MemberDto[];
  me: { id: string; name: string; role: string };
  poll: PollOptionDto[];
  maxVotes: number;
  expenses: ExpensesData;
  pools: PoolDto[];
  account: { signedIn: boolean; linked: boolean };
  itinerary: ItineraryDto;
};

export default function Dashboard({ chat, trip, members, me, poll, maxVotes, expenses, pools, account, itinerary }: Props) {
  const router = useRouter();
  const meta = TYPE_META[trip.type] ?? TYPE_META.group;
  const isCoordinator = me.role === "coordinator";

  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => setLink(window.location.href), []);

  function copy() {
    navigator.clipboard?.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  const waText = encodeURIComponent(`Join our trip "${trip.name}" on Caravan 👉 ${link}`);
  const waHref = `https://wa.me/?text=${waText}`;

  // ---- poll ----
  const [voting, setVoting] = useState<string | null>(null);
  async function vote(optionId: string) {
    setVoting(optionId);
    await fetch(`/api/poll/${optionId}/vote`, { method: "POST" });
    setVoting(null);
    router.refresh();
  }
  const [newOption, setNewOption] = useState("");
  const [addingOption, setAddingOption] = useState(false);
  async function addOption(e: React.FormEvent) {
    e.preventDefault();
    if (!newOption.trim()) return;
    setAddingOption(true);
    await fetch(`/api/trips/${trip.slug}/poll`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: newOption.trim() }),
    });
    setNewOption("");
    setAddingOption(false);
    router.refresh();
  }

  return (
    <main className="page wide">
      <div className="brandbar">
        <div className="mark" aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 17h13V7H3z" /><path d="M16 10h3l2 3v4h-5z" />
            <circle cx="7" cy="17" r="1.6" fill="#fff" /><circle cx="17.5" cy="17" r="1.6" fill="#fff" />
          </svg>
        </div>
        <b>Caravan</b>
        <span className="sp" style={{ fontSize: 13, color: "var(--ink-faint)", fontWeight: 600, display: "flex", gap: 12, alignItems: "center" }}>
          <Link href="/trips" className="navlink">My trips</Link>
          <span>Hi, {me.name.split(" ")[0]}</span>
        </span>
      </div>

      <AccountBanner slug={trip.slug} signedIn={account.signedIn} linked={account.linked} />

      <div className="triphead">
        {isCoordinator && (
          <span className="badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 2 2.9 6.3 6.9.6-5.2 4.6 1.6 6.8L12 17.3 5.8 20.9l1.6-6.8L2.2 8.9l6.9-.6z" />
            </svg>
            You&apos;re the coordinator
          </span>
        )}
        {!isCoordinator && <span className="badge">{meta.emoji} {meta.label}</span>}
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
          <span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
            </svg>
            {members.length} joined
          </span>
        </div>
      </div>

      {/* Share */}
      <div className="card dashed">
        <p className="lbl">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" /><path d="M16 6l-4-4-4 4M12 2v14" />
          </svg>
          Invite your group
        </p>
        <div className="linkbox">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
          </svg>
          <span>{link || `…/t/${trip.slug}`}</span>
          <button className="cp" onClick={copy}>{copied ? "Copied!" : "Copy"}</button>
        </div>
        <div className="sharerow">
          <a className="btn wa" href={waHref} target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.7 4.8-1.3A10 10 0 1 0 12 2Zm5.6 14.2c-.2.7-1.4 1.3-1.9 1.3-.5.1-1.1.1-1.8-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5.1-4.5-.1-.2-1.2-1.5-1.2-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.3 0 .5l-.4.6c-.2.2-.3.4-.1.7.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.2.1.4.1.6-.1l.7-.9c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.5.3 0 .3 0 .8-.2 1.4Z" />
            </svg>
            Share on WhatsApp
          </a>
          <button className="btn ghost" onClick={copy}>Copy link</button>
        </div>
      </div>

      {/* Members */}
      <div className="card">
        <p className="lbl">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
          </svg>
          Who&apos;s in · {members.length}
        </p>
        <div className="memlist">
          {members.map((m) => (
            <div className="mem" key={m.id}>
              <div className="ava" style={{ background: m.color }}>{m.initials}</div>
              <span className="nm">{m.name}</span>
              {m.id === me.id && <span className="you">You</span>}
              {m.role === "coordinator" && <span className="rl">Coordinator</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Group chat */}
      <Chat slug={trip.slug} meId={me.id} initial={chat.initial} initialHasMore={chat.hasMore} since={chat.since} />

      {/* Date poll */}
      <div className="card">
        <p className="lbl">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18M8 15h2M14 15h2" />
          </svg>
          Date poll
        </p>
        {poll.length === 0 && <p className="empty">No date options yet. Add a few and let everyone vote.</p>}
        <div className="poll">
          {poll.map((o) => (
            <button
              key={o.id}
              className={`opt${o.mine ? " mine" : ""}`}
              onClick={() => vote(o.id)}
              disabled={voting === o.id}
            >
              <span className="fill" style={{ width: `${(o.count / maxVotes) * 100}%` }} />
              <span className="check">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
              </span>
              <span className="lab">{o.label}</span>
              <span className="cnt">{o.count} {o.count === 1 ? "vote" : "votes"}</span>
            </button>
          ))}
        </div>
        <form onSubmit={addOption} style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <input className="inp" placeholder="Add an option, e.g. 12–16 Feb" value={newOption} onChange={(e) => setNewOption(e.target.value)} />
          <button className="btn ghost sm" disabled={addingOption || !newOption.trim()}>Add</button>
        </form>
      </div>

      {/* Itinerary */}
      <Itinerary slug={trip.slug} tripName={trip.name} destination={trip.destination} data={itinerary} />

      {/* Shared pool, expenses, settle up */}
      <Pools slug={trip.slug} members={members} me={me} pools={pools} payDetails={expenses.payDetails} />
      <Expenses slug={trip.slug} tripName={trip.name} members={members} meId={me.id} data={expenses} pools={pools} />

      <p className="footlink">
        Anyone with the link can join · <Link href="/">Create another trip</Link>
      </p>
    </main>
  );
}
