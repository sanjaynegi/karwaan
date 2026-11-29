"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChatMessageDto } from "@/lib/chat";
import { formatClock, formatDay, istDateKey } from "@/lib/format";

type Props = {
  slug: string;
  meId: string;
  initial: ChatMessageDto[];
  initialHasMore: boolean;
  /** Server time when `initial` was read — the stream replays anything after it. */
  since: string;
};

type Item = ChatMessageDto & { pending?: boolean; failed?: boolean };

const MAX_LEN = 2000;

const timeOf = formatClock;
function dayOf(iso: string) {
  const key = istDateKey(iso);
  const now = Date.now();
  if (key === istDateKey(new Date(now))) return "Today";
  if (key === istDateKey(new Date(now - 86_400_000))) return "Yesterday";
  return formatDay(iso, true);
}

/** Insert/replace messages by id, keeping chronological order. */
function merge(list: Item[], incoming: Item[]): Item[] {
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) =>
    a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt < b.createdAt ? -1 : 1,
  );
}

export default function Chat({ slug, meId, initial, initialHasMore, since }: Props) {
  const [messages, setMessages] = useState<Item[]>(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState(false);

  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const prevScrollHeight = useRef<number | null>(null);
  const tempSeq = useRef(0);

  // ---- live stream ----
  useEffect(() => {
    const last = initial[initial.length - 1]?.createdAt ?? since;
    const es = new EventSource(`/api/trips/${slug}/messages/stream?after=${encodeURIComponent(last)}`);
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false); // EventSource retries on its own
    es.addEventListener("message", (ev) => {
      const msg = JSON.parse((ev as MessageEvent).data) as ChatMessageDto;
      setMessages((list) => merge(list, [msg]));
    });
    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // ---- scrolling ----
  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  }

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (prevScrollHeight.current !== null) {
      // Older page was prepended: keep the view anchored where it was.
      el.scrollTop += el.scrollHeight - prevScrollHeight.current;
      prevScrollHeight.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  // ---- history ----
  const loadOlder = useCallback(async () => {
    const oldest = messages.find((m) => !m.pending);
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(`/api/trips/${slug}/messages?before=${encodeURIComponent(oldest.createdAt)}`);
      if (res.ok) {
        const data = (await res.json()) as { messages: ChatMessageDto[]; hasMore: boolean };
        prevScrollHeight.current = scroller.current?.scrollHeight ?? null;
        setMessages((list) => merge(list, data.messages));
        setHasMore(data.hasMore);
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [messages, slug, loadingOlder]);

  // ---- sending ----
  async function send(text: string, retryId?: string) {
    const tempId = retryId ?? `tmp-${++tempSeq.current}`;
    const me = messages.find((m) => m.memberId === meId);
    const optimistic: Item = {
      id: tempId,
      body: text,
      createdAt: new Date().toISOString(),
      memberId: meId,
      name: me?.name ?? "You",
      color: me?.color ?? "var(--teal)",
      initials: me?.initials ?? "",
      pending: true,
    };
    stickToBottom.current = true;
    setMessages((list) => merge(list, [optimistic]));

    try {
      const res = await fetch(`/api/trips/${slug}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      if (!res.ok) throw new Error();
      const { message } = (await res.json()) as { message: ChatMessageDto };
      setMessages((list) => merge(list.filter((m) => m.id !== tempId), [message]));
    } catch {
      setMessages((list) => list.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)));
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    send(text);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSubmit(e);
    }
  }

  return (
    <div className="card">
      <p className="lbl">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        Group chat
        <span className={`livedot${live ? " on" : ""}`} title={live ? "Live" : "Reconnecting…"} />
      </p>

      <div className="chat" ref={scroller} onScroll={onScroll} aria-live="polite">
        {hasMore && (
          <button className="older" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? "Loading…" : "Load earlier messages"}
          </button>
        )}
        {messages.length === 0 && <p className="empty">No messages yet. Say hi to the group 👋</p>}

        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayOf(prev.createdAt) !== dayOf(m.createdAt);
          const grouped =
            !newDay && prev?.memberId === m.memberId &&
            new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60_000;
          const mine = m.memberId === meId;
          return (
            <div key={m.id}>
              {newDay && <div className="day">{dayOf(m.createdAt)}</div>}
              <div className={`msg${mine ? " mine" : ""}${grouped ? " grouped" : ""}`}>
                {!mine && (
                  <div className="ava" style={{ background: m.color, visibility: grouped ? "hidden" : "visible" }}>
                    {m.initials}
                  </div>
                )}
                <div className="bubblewrap">
                  {!grouped && !mine && <div className="from">{m.name}</div>}
                  <div className={`bubble${m.pending ? " pending" : ""}${m.failed ? " failed" : ""}`}>
                    {m.body}
                    <span className="t">{m.pending ? "sending…" : timeOf(m.createdAt)}</span>
                  </div>
                  {m.failed && (
                    <button
                      className="retry"
                      onClick={() => {
                        setMessages((list) => list.filter((x) => x.id !== m.id));
                        send(m.body);
                      }}
                    >
                      Not sent · Retry
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <form className="composer" onSubmit={onSubmit}>
        <textarea
          className="inp"
          rows={1}
          placeholder="Message the group…"
          value={draft}
          maxLength={MAX_LEN}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button className="btn primary sm" disabled={!draft.trim()} aria-label="Send">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m22 2-7 20-4-9-9-4z" /><path d="M22 2 11 13" />
          </svg>
        </button>
      </form>
    </div>
  );
}
