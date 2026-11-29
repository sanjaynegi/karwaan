"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignOutButton({ className = "linkbtn" }: { className?: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);

  async function signOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }

  if (!confirm) {
    return (
      <button type="button" className={className} onClick={() => setConfirm(true)}>
        Sign out
      </button>
    );
  }
  return (
    <span className="hint" style={{ margin: 0, display: "inline-flex", gap: 8, alignItems: "center" }}>
      Your trips leave this device until you sign in again.
      <button type="button" className="linkbtn" onClick={signOut}>Sign out</button>
      <button type="button" className="linkbtn" style={{ color: "var(--ink-faint)" }} onClick={() => setConfirm(false)}>Cancel</button>
    </span>
  );
}
