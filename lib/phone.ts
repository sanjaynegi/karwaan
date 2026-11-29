const PHONE_RE = /^[6-9]\d{9}$/;

/** Accepts "98765 43210", "+91 9876543210", "09876543210" → "9876543210", else null. */
export function normalizePhone(v: unknown): string | null {
  const digits = String(v ?? "").replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "");
  return PHONE_RE.test(digits) ? digits : null;
}

/** "9876543210" → "+91 ••••• 43210" */
export function maskPhone(phone: string): string {
  return `+91 ••••• ${phone.slice(-5)}`;
}
