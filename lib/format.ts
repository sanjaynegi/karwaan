export function formatMoney(cents: number, currency = "INR"): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function d(date: Date): string {
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

export function formatDateRange(start?: Date | null, end?: Date | null): string {
  if (!start && !end) return "Dates not set";
  if (start && end) {
    const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
    const y = end.getUTCFullYear();
    return `${d(start)} – ${d(end)}${sameYear ? ` ${y}` : ""}`;
  }
  const one = (start ?? end)!;
  return `${d(one)} ${one.getUTCFullYear()}`;
}

// Times/dates shown in client components must render identically on the server
// and in the browser (or React hydration fails), so we never use the runtime's
// locale or timezone here. The app is India-first: everything is shown in IST.
const IST_OFFSET_MS = 330 * 60 * 1000;

function ist(iso: string | Date): Date {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS); // read with getUTC*
}

/** "10:54 am" */
export function formatClock(iso: string | Date): string {
  const t = ist(iso);
  const h = t.getUTCHours();
  return `${h % 12 || 12}:${String(t.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** "26 Nov", plus the year if it isn't the current one. */
export function formatDay(iso: string | Date, withYearIfOld = false): string {
  const t = ist(iso);
  const base = `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
  return withYearIfOld && t.getUTCFullYear() !== ist(new Date()).getUTCFullYear() ? `${base} ${t.getUTCFullYear()}` : base;
}

/** IST calendar date as YYYY-MM-DD. */
export function istDateKey(iso: string | Date): string {
  return ist(iso).toISOString().slice(0, 10);
}
