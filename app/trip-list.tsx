import Link from "next/link";
import type { MyTrip } from "@/lib/my-trips";
import { formatMoney } from "@/lib/format";
import { TYPE_META } from "./t/[slug]/types";
import { maskPhone } from "@/lib/phone";

/** "Sign in" link, or the signed-in number linking to the account page. */
export function AuthNav({ user, next }: { user: { phone: string } | null; next: string }) {
  return user ? (
    <Link href={`/signin?next=${encodeURIComponent(next)}`} className="navlink" title="Signed in" style={{ color: "var(--ink-soft)" }}>
      📱 {maskPhone(user.phone).replace("+91 ", "")}
    </Link>
  ) : (
    <Link href={`/signin?next=${encodeURIComponent(next)}`} className="navlink">Sign in</Link>
  );
}

export function Brandbar({ right }: { right?: React.ReactNode }) {
  return (
    <div className="brandbar">
      <Link href="/" className="mark" aria-label="Caravan home">
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 17h13V7H3z" /><path d="M16 10h3l2 3v4h-5z" />
          <circle cx="7" cy="17" r="1.6" fill="#fff" /><circle cx="17.5" cy="17" r="1.6" fill="#fff" />
        </svg>
      </Link>
      <b>Caravan</b>
      {right && <span className="sp navrow">{right}</span>}
    </div>
  );
}

const STATUS_LABEL = { upcoming: "Upcoming", undated: "Dates not set", past: "Past trips" } as const;

export default function TripList({ trips, grouped = true }: { trips: MyTrip[]; grouped?: boolean }) {
  const sections = grouped
    ? (["upcoming", "undated", "past"] as const)
        .map((s) => ({ s, items: trips.filter((t) => t.status === s) }))
        .filter((g) => g.items.length)
    : [{ s: null, items: trips }];

  return (
    <>
      {sections.map(({ s, items }) => (
        <div key={s ?? "all"} className="tripgroup">
          {s && <p className="lbl">{STATUS_LABEL[s]} · {items.length}</p>}
          <div className="triplist">
            {items.map((t) => {
              const meta = TYPE_META[t.type] ?? TYPE_META.group;
              return (
                <Link key={t.slug} href={`/t/${t.slug}`} className={`tripcard${t.status === "past" ? " past" : ""}`}>
                  <span className="emo" aria-hidden>{meta.emoji}</span>
                  <span className="body">
                    <span className="nm">{t.name}</span>
                    <span className="mt">
                      {[t.destination, t.dateText, `${t.memberCount} ${t.memberCount === 1 ? "member" : "members"}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="tags">
                      <span className={`role${t.role === "coordinator" ? " coord" : ""}`}>
                        {t.role === "coordinator" ? "Created by you" : "Joined"}
                      </span>
                      {t.myNet > 0 && <span className="pos">Owed {formatMoney(t.myNet)}</span>}
                      {t.myNet < 0 && <span className="neg">You owe {formatMoney(-t.myNet)}</span>}
                    </span>
                  </span>
                  <svg className="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}
