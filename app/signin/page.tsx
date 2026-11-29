import Link from "next/link";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/session";
import { maskPhone } from "@/lib/phone";
import { Brandbar } from "../trip-list";
import SignInForm from "./signin-form";
import SignOutButton from "../signout-button";

export const metadata: Metadata = { title: "Sign in · Caravan" };

function safeNext(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.startsWith("/") && !s.startsWith("//") ? s : "/trips";
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const user = await getCurrentUser();

  return (
    <main className="page">
      <Brandbar />
      <div className="card">
        {user ? (
          <>
            <h1 className="title">You&apos;re signed in</h1>
            <p className="sub">As {maskPhone(user.phone)}. Your trips follow this number to any device.</p>
            <div style={{ display: "flex", gap: 8 }}>
              <Link href={next} className="btn primary sm">Continue</Link>
              <SignOutButton className="btn ghost sm" />
            </div>
          </>
        ) : (
          <>
            <h1 className="title">Sign in with your phone</h1>
            <p className="sub">
              Get back into your trips on any device — even after clearing your browser. We&apos;ll text you a one-time
              code. Your number is never shown to other members.
            </p>
            <SignInForm next={next} />
          </>
        )}
      </div>
      <p className="footlink">
        Joining a trip still only needs your name. Signing in just keeps your spot safe.
      </p>
    </main>
  );
}
