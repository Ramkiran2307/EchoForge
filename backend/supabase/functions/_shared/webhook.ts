// bolna-webhook: Bolna pushes execution data here on every status change.
// Protected by a secret ?token= and Bolna's source IPs. Always answers 200 fast; the work
// runs afterwards (EdgeRuntime.waitUntil in production).
import { analyseCall, type CallResult } from "./analysis.ts";
import { upiLink } from "./bolna.ts";
import { noteLanguage, voiceNote } from "./tts.ts";
import type { CallRow, Customer, Deps, Notification, Shop } from "./types.ts";
import { callLanguage, istAt, istDate, json, problem, rupees, safeEqual } from "./util.ts";

/** Bolna documents three webhook source IPs. */
export const BOLNA_IPS = ["13.203.39.153", "13.126.9.249", "13.202.133.53"];
const UNANSWERED = new Set(["no-answer", "busy", "failed", "error", "canceled", "stopped"]);
const MAX_TRIES = 3;   // the first call plus two retries

/* Checked on the live project: Supabase is behind Cloudflare, which sets cf-connecting-ip and
   rejects requests that try to send it; x-forwarded-for is rewritten so a caller cannot forge it. */
export function clientIp(headers: Headers) {
  return headers.get("cf-connecting-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
}

type Payload = {
  id?: string; execution_id?: string; status?: string; transcript?: string | null; summary?: string | null;
  conversation_duration?: number | string | null; retry_count?: number | null;
  retry_config?: { enabled?: boolean; max_retries?: number; retry_on_statuses?: string[] } | null;
  telephony_data?: { recording_url?: string | null; duration?: number | string | null } | null;
};

export async function handleWebhook(req: Request, deps: Deps, waitUntil: (work: Promise<unknown>) => void): Promise<Response> {
  const { env } = deps;
  if (req.method !== "POST") return problem(405, "method_not_allowed", "Use POST.");
  const secret = env("BOLNA_WEBHOOK_TOKEN");
  if (!secret) return problem(503, "not_configured", "BOLNA_WEBHOOK_TOKEN is not set.");
  if (!safeEqual(new URL(req.url).searchParams.get("token"), secret)) return problem(401, "unauthorized", "Invalid token.");
  if (env("BOLNA_WEBHOOK_IP_CHECK") !== "off") {
    const allowed = (env("BOLNA_WEBHOOK_IPS") || BOLNA_IPS.join(",")).split(",").map((ip) => ip.trim()).filter(Boolean);
    const ip = clientIp(req.headers);
    if (!allowed.includes(ip)) {
      console.warn("bolna-webhook: refused request from", ip || "(no IP header)");
      return problem(403, "forbidden", "Source not allowed.");
    }
  }
  let payload: Payload;
  try { payload = await req.json(); } catch { return problem(400, "invalid_json", "Send JSON."); }
  const executionId = payload.id ?? payload.execution_id;
  if (typeof executionId !== "string" || typeof payload.status !== "string") return json({ received: true, ignored: true });
  waitUntil(processEvent(executionId, payload, deps).catch((error) => {
    console.error("bolna-webhook: processing failed", executionId, error);
    return deps.store.log({ execution_id: executionId, direction: "error", endpoint: "webhook", body: { error: String(error) } }).catch(() => {});
  }));
  return json({ received: true });
}

export async function processEvent(executionId: string, payload: Payload, deps: Deps) {
  const { store } = deps;
  const status = payload.status!;
  await store.log({ execution_id: executionId, direction: "webhook", endpoint: "bolna-webhook", body: payload });
  const event = await store.bolnaEvent(executionId, status, payload);
  if (!event) return;   // not a call we started
  const { call } = event;
  await store.log({ shop_id: call.shop_id, call_id: call.id, execution_id: executionId, direction: "webhook", endpoint: "status", body: { status } });

  // 'call-disconnected' is ignored: the recording and data arrive with 'completed'.
  if (call.status !== status) return;
  if (status === "completed") {
    if (event.process) await completeCall(call, payload, deps);
    return;
  }
  if (status === "balance-low") {
    if (await store.claimCall(call.id)) {
      await store.notify({ shop_id: call.shop_id, customer_id: call.customer_id, call_id: call.id, kind: "bolna_problem",
        title: "Bolna balance is low", body: "The call was not placed because the Bolna wallet is low. Top it up in Bolna.", flags: ["bolna_balance_low"] });
    }
    return;
  }
  if (UNANSWERED.has(status) && (call.retry_plan === "none" || !bolnaWillRetry(status, payload))) await unanswered(call, payload, deps, false);
}

function bolnaWillRetry(status: string, payload: Payload) {
  const config = payload.retry_config;
  if (!config?.enabled || !(config.retry_on_statuses ?? []).includes(status)) return false;
  return (payload.retry_count ?? 0) < (config.max_retries ?? 0);
}

async function loadParties(call: CallRow, deps: Deps): Promise<{ customer: Customer; shop: Shop } | null> {
  return deps.store.loadCustomer(call.customer_id);
}

async function unanswered(call: CallRow, payload: Payload, deps: Deps, claimed: boolean) {
  const { store } = deps;
  if (!claimed && !(await store.claimCall(call.id))) return;
  const now = deps.now();
  const tries = call.attempt + Math.max(call.retry_count, payload.retry_count ?? 0);
  const parties = await loadParties(call, deps);
  if (!parties) return;
  const { customer, shop } = parties;

  if (call.source === "manual") {
    const status = payload.status === "completed" ? "no-answer" : payload.status;
    const summary = status === "busy" ? customer.name + "'s line was busy."
      : status === "no-answer" ? customer.name + " did not answer."
      : "The call to " + customer.name + " did not connect (" + status + ").";
    await store.updateCall(call.id, { status, outcome: "noanswer", summary, updated_at: now.toISOString() });
    await store.notify({ shop_id: shop.id, customer_id: customer.id, call_id: call.id, kind: "not_reachable",
      title: "Call did not connect", body: summary, flags: ["not_reachable"] });
    return;
  }
  if (tries < MAX_TRIES && call.retry_plan === "own_next_day") {
    // Bolna would not take the 1440-minute gap, so the next-day try is ours (11:00 IST tomorrow).
    await store.insertCall({ shop_id: call.shop_id, customer_id: call.customer_id, status: "scheduled", source: "retry",
      attempt: tries + 1, scheduled_for: istAt(now, 1, 11).toISOString() });
    await store.updateCall(call.id, { outcome: "noanswer", summary: customer.name + " did not answer. Trying again tomorrow.", updated_at: now.toISOString() });
    return;
  }
  if (tries >= MAX_TRIES) {
    const link = upiLink(shop, customer.balance);
    const body = "Namaste " + (customer.short_name || customer.name) + ", " + shop.name + " mein aapke " + rupees(customer.balance) +
      " baaki hain." + (link ? " UPI: " + link : "");
    await store.outbox(shop.id, customer.id, "reminder", body);   // simulated WhatsApp
    const summary = customer.name + " did not answer after " + tries + " tries. WhatsApp reminder sent.";
    await store.updateCall(call.id, {
      outcome: "noanswer", summary, updated_at: now.toISOString(),
      result: { call_status: "not_answered", owner_flag: { required: true, reasons: ["not_reachable"] }, summary_for_owner: summary },
    });
    await store.notify({ shop_id: shop.id, customer_id: customer.id, call_id: call.id, kind: "not_reachable",
      title: customer.name + " not reachable", body: summary, flags: ["not_reachable"] });
    return;
  }
  await store.updateCall(call.id, { outcome: "noanswer", summary: customer.name + " did not answer.", updated_at: now.toISOString() });
}

function outcomeOf(result: CallResult) {
  if (result.opt_out) return "stop";
  if (result.dispute.raised) return "dispute";
  if (result.payment_claimed.paid) return "paid_claim";
  if (result.call_status === "wrong_number") return "wrong";
  if (result.promise.date || result.promise.amount) return result.response_type === "partial_payment_promise" ? "part" : "date";
  if (result.response_type === "cannot_pay") return "cant";
  if (result.call_status !== "answered") return "noanswer";
  return "completed";
}

async function completeCall(call: CallRow, payload: Payload, deps: Deps) {
  const { store, env } = deps;
  const now = deps.now();
  const transcript = String(payload.transcript ?? "").trim();
  const duration = Number(payload.conversation_duration ?? payload.telephony_data?.duration ?? 0) || 0;
  // Bolna can report 'completed' for a rejected call: no conversation means not answered.
  if (duration === 0 && !/\buser:/i.test(transcript)) return unanswered(call, payload, deps, true);

  const parties = await loadParties(call, deps);
  if (!parties) return;
  const { customer, shop } = parties;
  const lines = transcript.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  await store.updateCall(call.id, { transcript: lines, recording_url: payload.telephony_data?.recording_url ?? null, updated_at: now.toISOString() });

  if (!transcript) {
    const summary = payload.summary || customer.name + "'s call ended. Bolna supplied no transcript.";
    await store.updateCall(call.id, { outcome: "completed", summary, updated_at: now.toISOString() });
    await store.notify({ shop_id: shop.id, customer_id: customer.id, call_id: call.id, kind: "call_summary",
      title: "Call finished: " + customer.name, body: summary, flags: ["analysis_failed"] });
    return;
  }

  const ownerLanguage = callLanguage(null, shop.settings?.reply, shop.settings?.lang);
  const analysis = await analyseCall({
    transcript, customerName: customer.name, dueAmount: customer.balance, today: istDate(now), ownerLanguage,
  }, env, deps.fetch);

  if (!analysis.ok) {
    const summary = (payload.summary || customer.name + " call finished. Listen to the recording.").slice(0, 300);
    await store.updateCall(call.id, { result: { analysis_error: analysis.error, bolna_summary: payload.summary ?? null }, summary, outcome: "completed", updated_at: now.toISOString() });
    await store.notify({ shop_id: shop.id, customer_id: customer.id, call_id: call.id, kind: "call_summary",
      title: "Call finished: " + customer.name, body: summary, flags: ["analysis_failed"] });
    return;
  }

  const result = analysis.result;
  await store.updateCall(call.id, {
    result: { ...result, analysed_by: analysis.provider },
    summary: result.summary_for_owner, outcome: outcomeOf(result), promise_date: result.promise.date, updated_at: now.toISOString(),
  });

  const patch: Record<string, unknown> = {};
  if (result.promise.date || result.promise.amount != null) {
    patch.last_promise_date = result.promise.date;
    patch.last_promise_amount = result.promise.amount;
  }
  if (result.opt_out) patch.opted_out = true;
  if (result.dispute.raised) patch.open_dispute = true;
  if (result.payment_claimed.paid) patch.verify_payment = true;   // the owner checks; never marked paid here
  if (Object.keys(patch).length) await store.updateCustomer(customer.id, patch);

  const flags = [...new Set([
    ...(result.owner_flag.required ? result.owner_flag.reasons : []),
    ...(result.payment_claimed.paid ? ["verify_payment"] : []),
    ...(result.dispute.raised ? ["dispute"] : []),
    ...(result.opt_out ? ["opt_out"] : []),
  ])];
  const kind: Notification["kind"] = result.payment_claimed.paid ? "verify_payment" : result.dispute.raised ? "dispute" : result.opt_out ? "opt_out" : "call_summary";
  const audio = await voiceNote(result.summary_for_owner, noteLanguage(shop.settings?.reply, shop.settings?.lang), env, deps.fetch);
  const audioPath = audio ? await store.uploadNote(shop.id + "/notes/" + call.id + ".mp3", audio) : null;
  await store.notify({ shop_id: shop.id, customer_id: customer.id, call_id: call.id, kind,
    title: (kind === "verify_payment" ? "Verify payment: " : "Call finished: ") + customer.name,
    body: result.summary_for_owner, flags, audio_path: audioPath });
}
