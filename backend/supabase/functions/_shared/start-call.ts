// start-call: places one Bolna call for a customer.
// Called by the app's "Call now" button (user session) or by the pg_cron dispatcher (internal token).
import { processEvent } from "./webhook.ts";
import { BOLNA_URL, callBody, startBolnaCall } from "./bolna.ts";
import type { CallRow, Deps, LogEntry } from "./types.ts";
import { CORS, inCallWindow, json, nextWindowStart, problem, safeEqual, toE164 } from "./util.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleStartCall(req: Request, deps: Deps): Promise<Response> {
  const { env, store } = deps;
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return problem(405, "method_not_allowed", "Use POST.");

  const apiKey = env("BOLNA_API_KEY"), agentId = env("BOLNA_AGENT_ID");
  if (!apiKey || !agentId) return problem(503, "not_configured", "AI calling is not set up yet (BOLNA_API_KEY / BOLNA_AGENT_ID).");

  let input: { action?: unknown; customer_id?: unknown; call_id?: unknown; request_id?: unknown };
  try { input = await req.json(); } catch { return problem(400, "invalid_json", "Send a JSON body."); }

  // Who is asking: the scheduler (internal token) or a signed-in shop owner.
  const internal = safeEqual(req.headers.get("x-kathai-internal"), env("KATHAI_INTERNAL_TOKEN"));
  let ownerShopId: string | null = null;
  if (!internal) {
    const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
    const userId = token ? await store.userFromToken(token) : null;
    if (!userId) return problem(401, "unauthorized", "Sign in to your shop first.");
    ownerShopId = (await store.shopForUser(userId))?.id ?? null;
    if (!ownerShopId) return problem(404, "shop_missing", "Shop not found.");
  }

  if (input.action === "sync_status" && ownerShopId) {
    const pending = await store.callsToCheck(ownerShopId);
    await Promise.all(pending.map(async (row) => {
      const response = await deps.fetch(BOLNA_URL + "/executions/" + encodeURIComponent(row.execution_id), {
        headers: { Authorization: "Bearer " + apiKey }, signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Bolna status lookup returned " + response.status);
      const payload = await response.json();
      // Only reconcile definitive outcomes. A late poll must never move a call back to ringing.
      if (["completed", "busy", "no-answer", "failed", "error", "canceled", "stopped", "balance-low"].includes(payload.status)) {
        await processEvent(row.execution_id, payload, deps);
      }
    }));
    return json({ checked: pending.length });
  }
  if (input.action !== undefined) return problem(400, "invalid_action", "Unknown call action.");

  let scheduled: CallRow | null = null;
  let customerId = typeof input.customer_id === "string" ? input.customer_id : "";
  if (internal && typeof input.call_id === "string") {
    scheduled = await store.loadCall(input.call_id);
    if (!scheduled || scheduled.execution_id || !["dispatching", "scheduled"].includes(scheduled.status)) return problem(409, "call_not_pending", "This scheduled call was already handled.");
    customerId = scheduled.customer_id;
  }
  if (internal && !scheduled) return problem(400, "invalid_input", "A scheduled call_id is required.");
  if (input.request_id != null && (typeof input.request_id !== "string" || !UUID.test(input.request_id))) {
    return problem(400, "invalid_input", "Invalid request_id.");
  }
  if (!UUID.test(customerId)) return problem(400, "invalid_input", "customer_id is required.");

  const loaded = await store.loadCustomer(customerId);
  if (!loaded || (ownerShopId && loaded.customer.shop_id !== ownerShopId)) return problem(404, "customer_not_found", "Customer not found.");
  const { customer, shop } = loaded;
  const now = deps.now();
  const testMode = env("BOLNA_MODE") !== "live";
  const skip = async (status: number, code: string, message: string, extra: Record<string, unknown> = {}) => {
    if (scheduled) await store.updateCall(scheduled.id, { status: "skipped", error: code, updated_at: now.toISOString(), ...extra });
    return problem(status, code, message);
  };

  // Test mode calls only the owner's own number, and only when asked from the app.
  const testPhone = toE164(env("BOLNA_TEST_PHONE"));
  if (testMode && scheduled) return skip(409, "test_mode", "Test mode is on, so scheduled calls are skipped. Set BOLNA_MODE=live to call customers.");
  if (testMode && !testPhone) return problem(400, "test_phone_missing", "Test mode needs your own number in BOLNA_TEST_PHONE (for example +919876543210).");
  if (customer.opted_out) return skip(409, "opted_out", "This customer asked not to be called.");
  if (!testMode && !customer.consent_call) return skip(409, "no_consent", "Turn on \"AI call ki permission\" for this customer first.");
  if (scheduled && customer.open_dispute) return skip(409, "open_dispute", "This customer has an open dispute. Talk to them yourself first.");
  if (!testMode && !(customer.balance > 0)) return skip(409, "nothing_due", "This customer owes nothing.");
  if (!testMode && !inCallWindow(now)) {
    if (scheduled) {
      await store.updateCall(scheduled.id, { status: "scheduled", scheduled_for: nextWindowStart(now).toISOString(), updated_at: now.toISOString() });
    }
    return problem(409, "outside_hours", "Calls are made only between 10 am and 7 pm IST.");
  }
  const recipient = testMode ? testPhone! : toE164(customer.phone);
  if (!recipient) return skip(400, "invalid_phone", "This phone number is not valid for calling. Check the customer's number (10 digits, starting 6-9).");

  const callId = await store.reserveCall(shop.id, customer.id, recipient, testMode,
    typeof input.request_id === "string" ? input.request_id : null, scheduled?.id ?? null);
  if (!callId) return problem(409, "duplicate_call", "A call is already active for this number or this request was already handled. Check Calls for its status.");

  const log = (entry: LogEntry) => store.log({ ...entry, shop_id: shop.id, call_id: callId });
  const outcome = await startBolnaCall(deps.fetch, apiKey, callBody(agentId, recipient, customer, shop, scheduled ? undefined : { enabled: false }), log);
  if (!outcome.ok) {
    await store.updateCall(callId, { status: outcome.code === "bolna_down" ? "start-unknown" : "failed", error: outcome.code, updated_at: now.toISOString() });
    return problem(outcome.httpStatus, outcome.code, outcome.message, outcome.retryAfter ? { retry_after_seconds: outcome.retryAfter } : {});
  }
  await store.updateCall(callId, {
    execution_id: outcome.executionId, status: outcome.status, retry_plan: outcome.retryPlan, error: null, updated_at: now.toISOString(),
  });
  await store.updateCustomer(customer.id, { last_call_at: now.toISOString() });
  return json({ status: outcome.status, execution_id: outcome.executionId, call_id: callId, test_mode: testMode });
}
