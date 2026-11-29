// Small helpers: phone numbers, India time, responses, safe comparisons.

/** Indian mobile numbers (98765 43210, 09876543210, +91 98765-43210) or any E.164 number → E.164. */
export function toE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    if (digits.startsWith("91")) return /^91[6-9]\d{9}$/.test(digits) ? "+" + digits : null;
    return /^[1-9]\d{7,14}$/.test(digits) ? "+" + digits : null;
  }
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2)
    : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(local) ? "+91" + local : null;
}

/* India has no daylight saving: IST is always UTC+05:30. */
const IST_MS = 330 * 60000;
export const CALL_START_MIN = 10 * 60;   // 10:00 IST
export const CALL_END_MIN = 19 * 60;     // 19:00 IST
export function istDate(at: Date) {
  return new Date(at.getTime() + IST_MS).toISOString().slice(0, 10);
}
export function istMinutes(at: Date) {
  const shifted = new Date(at.getTime() + IST_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}
export function inCallWindow(at: Date) {
  const minutes = istMinutes(at);
  return minutes >= CALL_START_MIN && minutes < CALL_END_MIN;
}
/** A moment in IST: day offset from `at`'s IST date, plus hh:mm. */
export function istAt(at: Date, dayOffset: number, hour: number, minute = 0) {
  const day = new Date(istDate(at) + "T00:00:00.000Z").getTime() + dayOffset * 86400000;
  return new Date(day + (hour * 60 + minute) * 60000 - IST_MS);
}
export function nextWindowStart(at: Date) {
  return istMinutes(at) < CALL_START_MIN ? istAt(at, 0, 10, 5) : istAt(at, 1, 10, 5);
}
/** "2026-11-14" → "14 November 2026", which the voice agent reads naturally. */
export function spokenDate(iso: string | null | undefined) {
  if (!iso) return "none";
  const date = new Date(iso.slice(0, 10) + "T00:00:00Z");
  if (isNaN(date.getTime())) return "none";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
export const rupees = (value: number) => "₹" + Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function safeEqual(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
/** Friendly error the app can show as-is. */
export function problem(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return json({ error: { code, message, ...extra } }, status);
}

/** telugu / hindi / english / hinglish, from the customer's language, else the shop's language. */
export function callLanguage(customerLanguage: string | null | undefined, shopReply?: string, shopLang?: string) {
  const value = (customerLanguage || "").toLowerCase();
  if (/telugu|తెలుగు|^te\b/.test(value)) return "telugu";
  if (/hinglish/.test(value)) return "hinglish";
  if (/english|^en\b/.test(value)) return "english";
  if (/hindi|हिंदी|^hi\b/.test(value)) return "hindi";
  if (shopReply === "telugu" || shopLang === "te-IN") return "telugu";
  if (shopReply === "english") return "english";
  return "hinglish";
}
