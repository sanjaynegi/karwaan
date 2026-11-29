import { NextResponse } from "next/server";
import { clearSession } from "@/lib/session";

// Forget the phone sign-in and every trip membership on this browser.
// Nothing is deleted server-side; signing in again restores linked trips.
export async function POST() {
  await clearSession();
  return NextResponse.json({ ok: true });
}
