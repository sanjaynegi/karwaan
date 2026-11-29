// Phone OTP via Message Central VerifyNow (same integration as shuddhi-naturals).
// Message Central generates and checks the code; we only keep its verificationId.
//
// Env:
//   MSG_CENTRAL_AUTH         auth token (header `authToken`)
//   MSG_CENTRAL_CUSTOMER_ID  customer id (needed to validate)
//
// Dev fallback: if MSG_CENTRAL_AUTH is unset and NODE_ENV !== "production",
// no SMS is sent and the code is always 12345 (logged to the server console).

const BASE_URL = "https://cpaas.messagecentral.com";
const COUNTRY_CODE = "91";
export const OTP_LENGTH = 5;
const DEV_CODE = "12345";

export function smsDevMode(): boolean {
  return !process.env.MSG_CENTRAL_AUTH && process.env.NODE_ENV !== "production";
}

export async function sendOtp(phone: string): Promise<{ ok: true; verificationId: string } | { ok: false; error: string }> {
  if (smsDevMode()) {
    console.warn(`[sms:dev] MSG_CENTRAL_AUTH not set — not sending SMS. OTP for ${phone} is ${DEV_CODE}`);
    return { ok: true, verificationId: `dev-${Date.now()}` };
  }
  const authToken = process.env.MSG_CENTRAL_AUTH;
  if (!authToken) return { ok: false, error: "SMS service isn't configured" };

  try {
    const params = new URLSearchParams({
      countryCode: COUNTRY_CODE,
      flowType: "SMS",
      mobileNumber: phone,
      otpLength: String(OTP_LENGTH),
    });
    const res = await fetch(`${BASE_URL}/verification/v3/send?${params}`, {
      method: "POST",
      headers: { authToken },
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    const verificationId = json?.data?.verificationId;
    if (!res.ok || json?.responseCode !== 200 || !verificationId) {
      console.error("[sms] send failed", res.status, json?.responseCode, json?.data?.errorMessage ?? json?.message);
      return { ok: false, error: "Couldn't send the OTP. Please try again." };
    }
    return { ok: true, verificationId: String(verificationId) };
  } catch (e) {
    console.error("[sms] send error", e);
    return { ok: false, error: "Couldn't send the OTP. Please try again." };
  }
}

const VERIFY_ERRORS: Record<string, string> = {
  "702": "Wrong code. Check and try again.",
  "705": "That code has expired. Request a new one.",
  "703": "That code was already used. Request a new one.",
  "800": "Too many attempts. Request a new code.",
  "700": "Verification failed. Please try again.",
};

export async function verifyOtp(
  phone: string,
  verificationId: string,
  code: string,
): Promise<{ ok: true } | { ok: false; error: string; final?: boolean }> {
  if (smsDevMode() && verificationId.startsWith("dev-")) {
    return code === DEV_CODE ? { ok: true } : { ok: false, error: VERIFY_ERRORS["702"] };
  }
  const authToken = process.env.MSG_CENTRAL_AUTH;
  const customerId = process.env.MSG_CENTRAL_CUSTOMER_ID;
  if (!authToken || !customerId) return { ok: false, error: "SMS service isn't configured" };

  try {
    const params = new URLSearchParams({ countryCode: COUNTRY_CODE, mobileNumber: phone, verificationId, customerId, code });
    const res = await fetch(`${BASE_URL}/verification/v3/validateOtp?${params}`, {
      method: "GET",
      headers: { authToken },
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    const responseCode = String(json?.data?.responseCode ?? json?.responseCode ?? res.status);
    if (responseCode === "200" && json?.data?.verificationStatus === "VERIFICATION_COMPLETED") return { ok: true };
    return {
      ok: false,
      error: VERIFY_ERRORS[responseCode] ?? "Verification failed. Please try again.",
      final: ["705", "703", "800"].includes(responseCode),
    };
  } catch (e) {
    console.error("[sms] verify error", e);
    return { ok: false, error: "Couldn't verify right now. Please try again." };
  }
}
