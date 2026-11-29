import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sendOtp, smsDevMode } from "@/lib/sms";
import { normalizePhone } from "@/lib/phone";

const RESEND_SECONDS = 45;
const MAX_PER_HOUR = 5;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(body.phone);
  if (!phone) return NextResponse.json({ error: "Enter a valid 10-digit mobile number" }, { status: 400 });

  // Rate limits per number: one send per 45s, five per hour.
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await prisma.otpRequest.findMany({
    where: { phone, createdAt: { gte: hourAgo } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (recent[0]) {
    const wait = RESEND_SECONDS - Math.floor((Date.now() - recent[0].createdAt.getTime()) / 1000);
    if (wait > 0)
      return NextResponse.json({ error: `Please wait ${wait}s before requesting another code`, resendIn: wait }, { status: 429 });
  }
  if (recent.length >= MAX_PER_HOUR)
    return NextResponse.json({ error: "Too many codes requested. Try again in an hour." }, { status: 429 });

  const sent = await sendOtp(phone);
  if (!sent.ok) return NextResponse.json({ error: sent.error }, { status: 502 });

  await prisma.otpRequest.create({ data: { phone, verificationId: sent.verificationId } });
  // Housekeeping: drop day-old requests.
  await prisma.otpRequest.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });

  return NextResponse.json({ ok: true, resendIn: RESEND_SECONDS, ...(smsDevMode() ? { devHint: "Dev mode: use 12345" } : {}) });
}
