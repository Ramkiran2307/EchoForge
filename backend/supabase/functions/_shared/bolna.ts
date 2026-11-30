// Bolna REST client: builds the call request, starts the call, and turns failures into
// friendly error codes. Every request and response goes through `log` (never the API key).
import type { Customer, LogEntry, Shop } from "./types.ts";
import { callLanguage, spokenDate } from "./util.ts";

export const BOLNA_URL = "https://api.bolna.ai";
export const RETRY_STATUSES = ["no-answer", "busy"];
/** Retry after 2 hours, then the next day. */
export const RETRY_CONFIG = { enabled: true, max_retries: 2, retry_on_statuses: RETRY_STATUSES, retry_intervals_minutes: [120, 1440] };
/** If Bolna will not accept a 1440-minute gap: one retry after 2 hours, and the next-day try is ours. */
export const FALLBACK_RETRY_CONFIG = { enabled: true, max_retries: 1, retry_on_statuses: RETRY_STATUSES, retry_intervals_minutes: [120] };

const amount = (value: number | null | undefined) => (value == null ? "none" : String(Math.round(Number(value) * 100) / 100));

export function upiLink(shop: Shop, due: number) {
  if (!shop.upi_id || !(due > 0)) return null;
  return "upi://pay?pa=" + encodeURIComponent(shop.upi_id) + "&pn=" + encodeURIComponent(shop.name) + "&am=" + amount(due) + "&cu=INR";
}

/** Values the agent's prompt fills in. Missing ones are "none" so nothing is read out as a placeholder. */
export function userData(customer: Customer, shop: Shop) {
  const link = upiLink(shop, customer.balance);
  return {
    customer_name: customer.name,
    shop_name: shop.name,
    due_amount: amount(customer.balance),
    oldest_due_date: spokenDate(customer.oldest_due_date),
    last_promise_date: spokenDate(customer.last_promise_date),
    last_promise_amount: amount(customer.last_promise_amount),
    customer_language: callLanguage(customer.language, shop.settings?.reply, shop.settings?.lang),
    // also used by the "Galla Bhaiya" agent prompt
    committed_amount: amount(customer.last_promise_amount),
    committed_date: spokenDate(customer.last_promise_date),
    upi_link_available: link ? "yes" : "no",
    upi_link: link ?? "none",
    callback_date: "none",
    callback_time: "none",
  };
}

/** bypass_call_guardrails is deliberately never sent, so Bolna's calling-hour checks stay on. */
export function callBody(agentId: string, recipient: string, customer: Customer, shop: Shop, retry: typeof RETRY_CONFIG | { enabled: false } = RETRY_CONFIG) {
  return { agent_id: agentId, recipient_phone_number: recipient, user_data: userData(customer, shop), retry_config: retry };
}

export type StartResult =
  | { ok: true; executionId: string; status: string; retryPlan: "none" | "bolna" | "own_next_day" }
  | { ok: false; httpStatus: number; code: string; message: string; retryAfter?: number };

const FRIENDLY: Record<string, [number, string]> = {
  invalid_phone: [400, "This phone number is not valid for calling. Check the customer's number (10 digits, starting 6-9)."],
  rate_limited: [429, "Bolna is busy right now. Wait a minute and try again."],
  bolna_down: [502, "Bolna did not confirm whether the call was placed. Check the call in Bolna."],
  bolna_auth: [503, "Bolna rejected the API key. Check BOLNA_API_KEY in Supabase secrets."],
  bolna_rejected: [400, "Bolna did not accept this call."],
  bolna_trial: [403, "Your Bolna account is on a trial plan, so it only calls phone numbers verified in the Bolna dashboard. Verify this number in Bolna (or upgrade the plan), or switch to test mode to call your own verified number."],
};
export function failure(code: keyof typeof FRIENDLY, detail?: string, retryAfter?: number): StartResult {
  const [httpStatus, message] = FRIENDLY[code];
  return { ok: false, httpStatus, code, message: detail && code === "bolna_rejected" ? message + " " + detail : message, retryAfter };
}

type Send = (body: unknown) => Promise<{ status: number; data: Record<string, unknown> | null } | { error: string }>;

export async function startBolnaCall(
  fetcher: typeof fetch, apiKey: string, body: ReturnType<typeof callBody>,
  log: (entry: LogEntry) => Promise<void>,
): Promise<StartResult> {
  const send: Send = async (payload) => {
    await log({ direction: "request", endpoint: "POST /call", body: payload });
    try {
      const response = await fetcher(BOLNA_URL + "/call", {
        method: "POST",
        headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
      const text = await response.text();
      let data: Record<string, unknown> | null = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 500) }; }
      await log({ direction: "response", endpoint: "POST /call", http_status: response.status, body: data });
      return { status: response.status, data };
    } catch (error) {
      const message = error instanceof Error ? error.name + ": " + error.message : String(error);
      await log({ direction: "error", endpoint: "POST /call", body: { error: message } });
      return { error: message };
    }
  };

  let retryPlan: "none" | "bolna" | "own_next_day" = body.retry_config.enabled ? "bolna" : "none";
  let reply = await send(body);
  // Bolna documents no maximum for retry_intervals_minutes. If it refuses the 1440-minute gap,
  // retry once after 2 hours and schedule the next-day attempt ourselves.
  if (body.retry_config.enabled && !("error" in reply) && reply.status === 400 && /retry|interval/i.test(messageOf(reply.data))) {
    retryPlan = "own_next_day";
    reply = await send({ ...body, retry_config: FALLBACK_RETRY_CONFIG });
  }
  if ("error" in reply) return failure("bolna_down");
  const { status, data } = reply;
  const executionId = data?.execution_id ?? data?.call_id;
  if (status >= 200 && status < 300 && typeof executionId === "string") {
    return { ok: true, executionId, status: typeof data?.status === "string" ? data.status : "queued", retryPlan };
  }
  const message = messageOf(data);
  if (status === 429) return failure("rate_limited", undefined, Number(data?.retry_after_seconds) || 60);
  if (status === 401 || status === 403) return failure("bolna_auth");
  if (status >= 500 || status === 0 || (status >= 200 && status < 300)) return failure("bolna_down");
  // "Trial accounts can only make calls to verified phone numbers." is about the account, not the number's format.
  if (/trial/i.test(message) || /verif/i.test(message)) return failure("bolna_trial");
  if (/phone|number|e\.?164/i.test(message)) return failure("invalid_phone");
  return failure("bolna_rejected", message);
}

function messageOf(data: Record<string, unknown> | null) {
  if (!data) return "";
  const value = data.message ?? data.detail ?? data.error;
  return typeof value === "string" ? value : JSON.stringify(value ?? "");
}
