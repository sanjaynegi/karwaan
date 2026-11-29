export type TripDto = {
  slug: string;
  name: string;
  type: string;
  destination: string | null;
  dateText: string;
  datesLocked: boolean;
  createdBy: string;
};

export type MemberDto = {
  id: string;
  name: string;
  role: string;
  color: string;
  initials: string;
};

export type PollOptionDto = {
  id: string;
  label: string;
  count: number;
  mine: boolean;
};

export type ExpenseItemDto = {
  id: string;
  description: string;
  amountCents: number;
  paidByName: string;
  paidByMe: boolean;
  splitCount: number;
  splitAll: boolean;
  splitNames: string[];
  myShare: number; // 0 if I'm not in the split
  createdAt: string;
  poolName: string | null; // paid out of a shared pool
  poolOpen: boolean;
};

export type PoolDto = {
  id: string;
  name: string;
  holderId: string;
  closed: boolean;
  collected: number;
  spent: number;
  remaining: number;
  rows: { memberId: string; contributed: number; used: number; remaining: number }[];
  contributions: {
    id: string;
    memberId: string;
    amountCents: number;
    method: string;
    createdAt: string;
    canUndo: boolean;
  }[];
  spends: ExpenseItemDto[];
};

export type PaymentDetailsDto = {
  upiId: string | null;
  accountName: string | null;
  accountNumber: string | null;
  ifsc: string | null;
};

export type TransferDto = { fromId: string; toId: string; amountCents: number };

export type SettlementDto = {
  id: string;
  fromId: string;
  toId: string;
  amountCents: number;
  method: string;
  createdAt: string;
  canUndo: boolean;
};

export type ExpensesData = {
  items: ExpenseItemDto[];
  total: number;
  myNet: number;
  balances: BalanceDto[];
  transfers: TransferDto[];
  settlements: SettlementDto[];
  payDetails: Record<string, PaymentDetailsDto>;
};

export type BalanceDto = {
  id: string;
  name: string;
  color: string;
  initials: string;
  net: number;
};

export const TYPE_META: Record<string, { label: string; emoji: string }> = {
  reunion: { label: "Reunion", emoji: "🎓" },
  family: { label: "Family", emoji: "👨‍👩‍👧" },
  group: { label: "Group", emoji: "🧳" },
  office: { label: "Office", emoji: "💼" },
};

export type ItineraryItemDto = {
  id: string;
  day: number;
  title: string;
  time: string | null; // "HH:MM"
  note: string | null;
  location: string | null;
  category: string;
  addedBy: string | null;
};

export type ItineraryDayDto = {
  day: number;
  dateLabel: string | null; // "Fri, 12 Feb" when the trip has dates
  isToday: boolean;
  isPast: boolean;
};

export type ItineraryDto = {
  days: ItineraryDayDto[];
  items: ItineraryItemDto[]; // already in display order within each day
  canRemoveLastDay: boolean;
};
