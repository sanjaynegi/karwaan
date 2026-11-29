import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";
import { ACCOUNT_RE, IFSC_RE, UPI_RE } from "@/lib/settle";

// Save how the current member wants to be paid back. Empty fields clear them.
export async function PUT(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await prisma.trip.findUnique({ where: { slug }, select: { id: true } });
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

  const memberId = await getMemberId(trip.id);
  const member = memberId ? await prisma.member.findFirst({ where: { id: memberId, tripId: trip.id } }) : null;
  if (!member) return NextResponse.json({ error: "Join the trip first" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const clean = (v: unknown) => String(v ?? "").trim();
  const upiId = clean(body.upiId);
  const accountName = clean(body.accountName);
  const accountNumber = clean(body.accountNumber).replace(/\s+/g, "");
  const ifsc = clean(body.ifsc).toUpperCase();

  if (upiId && !UPI_RE.test(upiId))
    return NextResponse.json({ error: "That UPI ID doesn't look right (e.g. name@okhdfc)" }, { status: 400 });

  const anyBank = accountName || accountNumber || ifsc;
  if (anyBank) {
    if (!accountName || !accountNumber || !ifsc)
      return NextResponse.json({ error: "For bank transfer, fill account holder, number and IFSC" }, { status: 400 });
    if (accountName.length > 100) return NextResponse.json({ error: "Account holder name is too long" }, { status: 400 });
    if (!ACCOUNT_RE.test(accountNumber))
      return NextResponse.json({ error: "Account number should be 9–18 digits" }, { status: 400 });
    if (!IFSC_RE.test(ifsc))
      return NextResponse.json({ error: "IFSC should look like HDFC0001234" }, { status: 400 });
  }

  await prisma.member.update({
    where: { id: member.id },
    data: {
      upiId: upiId || null,
      accountName: accountName || null,
      accountNumber: accountNumber || null,
      ifsc: ifsc || null,
    },
  });
  return NextResponse.json({ ok: true });
}
