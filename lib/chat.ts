import { EventEmitter } from "events";
import type { Message, Member } from "@prisma/client";
import { initials } from "@/lib/avatar";

export const MAX_MESSAGE_LENGTH = 2000;
export const PAGE_SIZE = 50;

export type ChatMessageDto = {
  id: string;
  body: string;
  createdAt: string; // ISO
  memberId: string;
  name: string;
  color: string;
  initials: string;
};

export function toDto(m: Message & { member: Member }): ChatMessageDto {
  return {
    id: m.id,
    body: m.body,
    createdAt: m.createdAt.toISOString(),
    memberId: m.memberId,
    name: m.member.name,
    color: m.member.avatarColor,
    initials: initials(m.member.name),
  };
}

// In-process pub/sub that fans new messages out to open SSE connections.
// Works for a single Node server (`next dev` / `next start`). If you run more
// than one instance, replace this with Redis pub/sub or Postgres LISTEN/NOTIFY;
// the DB stays the source of truth, so clients that miss an event catch up on reconnect.
const g = globalThis as unknown as { chatBus?: EventEmitter };
const bus = g.chatBus ?? (g.chatBus = new EventEmitter());
bus.setMaxListeners(0);

export function publish(tripId: string, msg: ChatMessageDto) {
  bus.emit(tripId, msg);
}

export function subscribe(tripId: string, fn: (msg: ChatMessageDto) => void): () => void {
  bus.on(tripId, fn);
  return () => bus.off(tripId, fn);
}
