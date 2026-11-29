import { prisma } from "@/lib/db";
import { getMemberId } from "@/lib/session";
import { subscribe, toDto, type ChatMessageDto } from "@/lib/chat";

export const runtime = "nodejs";

// Server-Sent Events stream of new chat messages for a trip.
// Each event's `id` is the message's createdAt, so when the browser's EventSource
// reconnects it sends `Last-Event-ID` and we replay anything it missed from the DB.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await prisma.trip.findUnique({ where: { slug }, select: { id: true } });
  if (!trip) return new Response("Trip not found", { status: 404 });

  const memberId = await getMemberId(trip.id);
  const member = memberId
    ? await prisma.member.findFirst({ where: { id: memberId, tripId: trip.id }, select: { id: true } })
    : null;
  if (!member) return new Response("Join the trip first", { status: 403 });

  const resumeFrom = req.headers.get("last-event-id") || new URL(req.url).searchParams.get("after");
  const resumeDate = resumeFrom ? new Date(resumeFrom) : null;

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const sendMessage = (m: ChatMessageDto) =>
        send(`id: ${m.createdAt}\nevent: message\ndata: ${JSON.stringify(m)}\n\n`);

      // Subscribe before the catch-up query so nothing slips through the gap;
      // the client de-duplicates by id.
      const unsubscribe = subscribe(trip.id, sendMessage);
      const heartbeat = setInterval(() => send(`: ping\n\n`), 25_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      };
      req.signal.addEventListener("abort", cleanup);

      send(`retry: 3000\n\n`);

      if (resumeDate && !isNaN(resumeDate.getTime())) {
        const missed = await prisma.message.findMany({
          where: { tripId: trip.id, createdAt: { gte: resumeDate } },
          include: { member: true },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 200,
        });
        missed.map(toDto).forEach(sendMessage);
      }
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
