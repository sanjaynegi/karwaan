// Itinerary helpers shared by the server (labels, ordering) and the client
// (live preview of quick-add). Pure functions only — safe to import anywhere.

export const CATEGORIES = {
  travel: { emoji: "🚗", label: "Travel" },
  stay: { emoji: "🏨", label: "Stay" },
  food: { emoji: "🍽️", label: "Food" },
  activity: { emoji: "🎯", label: "Activity" },
  other: { emoji: "📌", label: "Other" },
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as Category[];

// First match wins, so more specific groups come first ("check in at hotel" → stay,
// "lunch at the beach shack" → food, "drive to the fort" → travel).
const KEYWORDS: [Category, RegExp][] = [
  ["stay", /\b(check[\s-]?in|check[\s-]?out|hotel|villa|resort|homestay|hostel|airbnb|room|stay)\b/i],
  ["travel", /\b(flight|fly|train|bus|cab|taxi|uber|ola|drive|airport|station|depart|leave|arrive|arrival|pick[\s-]?up|drop|ferry|road ?trip|ride|rental|scooty|bike|head (back|home)|transfer)\b/i],
  ["food", /\b(breakfast|brunch|lunch|dinner|supper|cafe|café|restaurant|eat|food|snacks?|drinks?|bar|pub|coffee|chai|dhaba|meal|bbq|barbecue|thali|street food)\b/i],
  ["activity", /\b(trek|hike|tour|visit|museum|beach|fort|temple|church|sightseeing|swim|dive|snorkel|party|show|cruise|market|shopping|explore|sunset|sunrise|game|spa|yoga|waterfall|safari|kayak|paraglid\w*|camp\w*|bonfire|club)\b/i],
];

export function guessCategory(text: string): Category {
  for (const [cat, re] of KEYWORDS) if (re.test(text)) return cat;
  return "other";
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Pull a time out of free text: "9am breakfast", "Dinner at 8:30 pm",
 * "14:00 check in", "noon lunch". Returns the 24h time and the text without it.
 */
export function extractTime(text: string): { time: string | null; rest: string } {
  const patterns: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    [
      /(?:\b(?:at|@|by)\s*)?\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?=[^a-z]|$)/i,
      (m) => {
        let h = Number(m[1]) % 12;
        if (m[3].toLowerCase().startsWith("p")) h += 12;
        return `${pad(h)}:${m[2] ?? "00"}`;
      },
    ],
    [/(?:\b(?:at|@|by)\s*)?\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/, (m) => `${pad(Number(m[1]))}:${m[2]}`],
    [/(?:\b(?:at|@|by)\s*)?\bnoon\b/i, () => "12:00"],
    [/(?:\b(?:at|@|by)\s*)?\bmidnight\b/i, () => "00:00"],
  ];
  for (const [re, toTime] of patterns) {
    const m = text.match(re);
    if (m) {
      const time = toTime(m);
      const rest = (text.slice(0, m.index) + " " + text.slice((m.index ?? 0) + m[0].length)).trim();
      return { time, rest };
    }
  }
  return { time: null, rest: text };
}

function tidyTitle(s: string): string {
  const t = s
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,:;\-–—·]+|[\s,:;\-–—·]+$/g, "")
    .replace(/^(?:at|@)\s+/i, "")
    .trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

/** "9am breakfast at the shack" → { time: "09:00", title: "Breakfast at the shack", category: "food" } */
export function parseQuickAdd(text: string): { title: string; time: string | null; category: Category } {
  const { time, rest } = extractTime(text.trim());
  const title = tidyTitle(rest);
  return { title, time, category: guessCategory(title || text) };
}

export function isValidTime(t: unknown): t is string {
  return typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

/** "14:30" → "2:30 PM" */
export function formatTime(t: string | null): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
}

/** Items in a day: timed ones by time, then untimed ones in the order they were added. */
export function compareItems(
  a: { time: string | null; sortOrder: number; createdAt: Date | string },
  b: { time: string | null; sortOrder: number; createdAt: Date | string },
): number {
  if (a.time && b.time && a.time !== b.time) return a.time < b.time ? -1 : 1;
  if (a.time && !b.time) return -1;
  if (!a.time && b.time) return 1;
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days the trip's dates cover (0 if undated). */
export function datedDays(start: Date | null, end: Date | null): number {
  if (!start) return 0;
  if (!end || end < start) return 1;
  return Math.round((Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) -
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())) / DAY_MS) + 1;
}

export function totalDays(start: Date | null, end: Date | null, planDays: number, maxItemDay: number): number {
  return Math.max(datedDays(start, end) + planDays, maxItemDay, 1);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Calendar date of a day number, as YYYY-MM-DD plus a short label, or null if undated. */
export function dayDate(start: Date | null, day: number): { iso: string; label: string } | null {
  if (!start) return null;
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()) + (day - 1) * DAY_MS);
  return {
    iso: d.toISOString().slice(0, 10),
    label: `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`,
  };
}

/** Today's date in India as YYYY-MM-DD. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** One-tap starters for an empty day. */
export function starterSuggestions(day: number, total: number): { title: string; time: string | null; category: Category }[] {
  const meals = [
    { title: "Breakfast", time: "09:00", category: "food" as const },
    { title: "Lunch", time: "13:30", category: "food" as const },
    { title: "Dinner", time: "20:30", category: "food" as const },
  ];
  if (total > 1 && day === 1)
    return [{ title: "Arrive", time: null, category: "travel" }, { title: "Check in", time: "14:00", category: "stay" }, meals[2]];
  if (total > 1 && day === total)
    return [meals[0], { title: "Check out", time: "11:00", category: "stay" }, { title: "Head home", time: null, category: "travel" }];
  return [...meals, { title: "Sightseeing", time: "10:30", category: "activity" }];
}

/** Validate + trim editable item fields from a request body (only keys present). */
export function cleanItemFields(body: Record<string, unknown>) {
  const out: { title?: string; time?: string | null; note?: string | null; location?: string | null; category?: Category } = {};
  if ("title" in body) out.title = String(body.title ?? "").trim().slice(0, 120);
  if ("time" in body) out.time = isValidTime(body.time) ? body.time : null;
  if ("note" in body) out.note = String(body.note ?? "").trim().slice(0, 500) || null;
  if ("location" in body) out.location = String(body.location ?? "").trim().slice(0, 120) || null;
  if ("category" in body && CATEGORY_IDS.includes(body.category as Category)) out.category = body.category as Category;
  return out;
}
