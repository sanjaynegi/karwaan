"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/** Nudges members whose spot on this trip isn't tied to a verified phone yet. */
export default function AccountBanner({ slug, signedIn, linked }: { slug: string; signedIn: boolean; linked: boolean }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (linked || hidden) return null;

  async function link() {
    setBusy(true);
    const res = await fetch("/api/auth/link", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && data.linked) router.refresh();
    else setMsg("Couldn't link this spot — you may already have another one on this trip.");
  }

  return (
    <div className="acctbar" role="status">
      <span aria-hidden>🔐</span>
      <span className="t">
        {msg ||
          (signedIn
            ? "This trip isn't tied to your phone yet."
            : "Keep your spot safe: if you clear your browser or switch phones, you'd lose access to this trip.")}
      </span>
      {signedIn ? (
        <button className="btn primary sm" onClick={link} disabled={busy}>{busy ? "Linking…" : "Link to my phone"}</button>
      ) : (
        <Link className="btn primary sm" href={`/signin?next=${encodeURIComponent(`/t/${slug}`)}`}>Verify phone</Link>
      )}
      <button className="linkbtn" style={{ color: "var(--ink-faint)" }} onClick={() => setHidden(true)}>Later</button>
    </div>
  );
}
