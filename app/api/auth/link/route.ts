import { NextResponse } from "next/server";
import { getCurrentUser, linkCookieMembers } from "@/lib/session";

// Tie this browser's trip spots to the signed-in phone (e.g. a trip joined
// before signing in on this device).
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const linked = await linkCookieMembers(user.id);
  return NextResponse.json({ ok: true, linked });
}
