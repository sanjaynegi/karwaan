import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyOtp } from "@/lib/sms";
import { linkCookieMembers, setUserCookie } from "@/lib/session";
import { normalizePhone } from "@/lib/phone";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(body.phone);
  const code = String(body.code ?? "").replace(/\D/g, "");
  if (!phone) return NextResponse.json({ error: "Enter a valid 10-digit mobile number" }, { status: 400 });
  if (code.length < 4 || code.length > 8) return NextResponse.json({ error: "Enter the code from the SMS" }, { status: 400 });

  const request = await prisma.otpRequest.findFirst({
    where: { phone, createdAt: { gte: new Date(Date.now() - OTP_TTL_MS) } },
    orderBy: { createdAt: "desc" },
  });
  if (!request) return NextResponse.json({ error: "Code expired. Request a new one." }, { status: 400 });
  if (request.attempts >= MAX_ATTEMPTS)
    return NextResponse.json({ error: "Too many wrong attempts. Request a new code." }, { status: 429 });

  await prisma.otpRequest.update({ where: { id: request.id }, data: { attempts: { increment: 1 } } });

  const result = await verifyOtp(phone, request.verificationId, code);
  if (!result.ok) {
    if (result.final) await prisma.otpRequest.delete({ where: { id: request.id } }).catch(() => {});
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  await prisma.otpRequest.deleteMany({ where: { phone } });
  const user = await prisma.user.upsert({ where: { phone }, update: {}, create: { phone } });
  await setUserCookie(user.id);
  const linked = await linkCookieMembers(user.id);
  const trips = await prisma.member.count({ where: { userId: user.id } });

  return NextResponse.json({ ok: true, linked, trips });
}
