"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export default function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code" | "done">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [result, setResult] = useState<{ linked: number; trips: number } | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    const { ok, data } = await post("/api/auth/send-otp", { phone });
    setBusy(false);
    if (data.resendIn) setResendIn(data.resendIn);
    if (!ok) return setError(data.error || "Couldn't send the code");
    setHint(data.devHint ?? "");
    setStep("code");
    setCode("");
    setTimeout(() => codeRef.current?.focus(), 0);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { ok, data } = await post("/api/auth/verify-otp", { phone, code });
    if (!ok) {
      setBusy(false);
      return setError(data.error || "Couldn't verify the code");
    }
    setResult({ linked: data.linked, trips: data.trips });
    setStep("done");
    setTimeout(() => {
      router.replace(next);
      router.refresh();
    }, 1200);
  }

  if (step === "done" && result) {
    return (
      <div className="note-sm warn" style={{ background: "var(--teal-tint)" }}>
        ✅ Signed in.{" "}
        {result.trips > 0
          ? `${result.trips} ${result.trips === 1 ? "trip is" : "trips are"} now tied to your number${result.linked ? ` (${result.linked} just linked from this device)` : ""}.`
          : "Trips you create or join from now on will be tied to your number."}{" "}
        Taking you back…
      </div>
    );
  }

  return step === "phone" ? (
    <form onSubmit={send}>
      <label className="f" htmlFor="ph" style={{ marginTop: 0 }}>Mobile number</label>
      <div className="phonebox">
        <span>+91</span>
        <input
          id="ph"
          className="inp big"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="98765 43210"
          maxLength={14}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          autoFocus
        />
      </div>
      {error && <p className="err">{error}</p>}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy || phone.replace(/\D/g, "").length < 10}>
        {busy ? "Sending…" : "Send code"}
      </button>
    </form>
  ) : (
    <form onSubmit={verify}>
      <p className="sub" style={{ margin: "0 0 4px" }}>
        Code sent to <b style={{ color: "var(--ink)" }}>+91 {phone.replace(/\D/g, "").slice(-10)}</b>{" "}
        <button type="button" className="linkbtn" onClick={() => { setStep("phone"); setError(""); }}>Change</button>
      </p>
      {hint && <p className="hint">{hint}</p>}
      <label className="f" htmlFor="otp">Enter the code</label>
      <input
        id="otp"
        ref={codeRef}
        className="inp big otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={8}
        placeholder="• • • • •"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        required
      />
      {error && <p className="err">{error}</p>}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy || code.length < 4}>
        {busy ? "Checking…" : "Verify & sign in"}
      </button>
      <p className="hint" style={{ textAlign: "center", marginTop: 12 }}>
        {resendIn > 0 ? (
          `Resend code in ${resendIn}s`
        ) : (
          <button type="button" className="linkbtn" onClick={() => send()} disabled={busy}>Resend code</button>
        )}
      </p>
    </form>
  );
}
