import { describe, expect, it } from "vitest";
import { analyseCall, parseResult } from "../supabase/functions/_shared/analysis.ts";
import { callBody, FALLBACK_RETRY_CONFIG, RETRY_CONFIG, startBolnaCall } from "../supabase/functions/_shared/bolna.ts";
import { handleStartCall } from "../supabase/functions/_shared/start-call.ts";
import type { CallRow, Customer, Deps, LogEntry, Notification, Shop, Store } from "../supabase/functions/_shared/types.ts";
import { inCallWindow, istAt, toE164 } from "../supabase/functions/_shared/util.ts";
import { handleWebhook, processEvent } from "../supabase/functions/_shared/webhook.ts";

const API_KEY = "bn-test-key-never-logged";
const SHOP: Shop = { id: "11111111-1111-4111-8111-111111111111", name: "Gupta Store", owner_user_id: "owner-1", upi_id: "gupta@upi", settings: { reply: "hinglish" } };
const customer = (patch: Partial<Customer> = {}): Customer => ({
  id: "33333333-3333-4333-8333-333333333333", shop_id: SHOP.id, name: "Ramesh Verma", short_name: "Ramesh ji", phone: "98765 43210",
  language: "Telugu", consent_call: true, consent_whatsapp: true, flags: [], balance: 1200, oldest_due_date: "2026-10-01",
  last_promise_date: null, last_promise_amount: null, last_call_at: null, opted_out: false, open_dispute: false, ...patch,
});
// 12:00 IST on 29 Nov 2026 (inside the 10:00-19:00 window); 21:00 IST is outside.
const NOON = new Date("2026-11-29T06:30:00Z"), NIGHT = new Date("2026-11-29T15:30:00Z");

function memoryStore(person = customer()) {
  const calls = new Map<string, CallRow & Record<string, unknown>>();
  const state = { customer: { ...person } as Customer & Record<string, unknown>, logs: [] as LogEntry[], notes: [] as Notification[],
    outbox: [] as string[], uploads: [] as string[], calls };
  let n = 0;
  const store: Store = {
    async userFromToken(token) { return token === "good-token" ? "owner-1" : null; },
    async shopForUser(userId) { return userId === "owner-1" ? SHOP : null; },
    async loadCall(id) { return calls.get(id) ?? null; },
    async loadCustomer(id) { return id === state.customer.id ? { customer: state.customer, shop: SHOP } : null; },
    async callsToCheck(shop) {
      return [...calls.values()].filter((c) => c.shop_id === shop && c.status === "queued" && c.execution_id)
        .map((c) => ({ execution_id: c.execution_id!, status: c.status }));
    },
    async reserveCall(shop, customer, recipient, test, request, scheduled) {
      if ([...calls.values()].some((c) => (request && c.request_id === request) ||
          (c.recipient === recipient && ["queued", "start-unknown"].includes(c.status)))) return null;
      const call = scheduled ? calls.get(scheduled) : await store.insertCall({ shop_id: shop, customer_id: customer, status: "queued", test_mode: test });
      if (!call) return null;
      Object.assign(call, { recipient, request_id: request, status: "queued" });
      return call.id;
    },
    async insertCall(row) {
      const call = { id: "call-" + ++n, execution_id: null, attempt: 1, retry_plan: null, retry_count: 0, source: "manual", test_mode: false,
        scheduled_for: null, result: null, processed_at: null, ...row } as CallRow & Record<string, unknown>;
      calls.set(call.id, call); return call;
    },
    async updateCall(id, patch) { Object.assign(calls.get(id)!, patch); },
    async claimCall(id) { const c = calls.get(id)!; if (c.processed_at) return false; c.processed_at = "now"; return true; },
    async updateCustomer(_id, patch) { Object.assign(state.customer, patch); },
    async bolnaEvent(executionId, status, payload) {
      const call = [...calls.values()].find((c) => c.execution_id === executionId);
      if (!call) return null;
      if (call.status !== "completed") { call.status = status; call.retry_count = Math.max(call.retry_count, (payload as { retry_count?: number }).retry_count ?? 0); }
      let process = false;
      if (status === "completed" && !call.processed_at) { call.processed_at = "now"; process = true; }
      return { call, process };
    },
    async log(entry) { state.logs.push(entry); },
    async notify(note) { state.notes.push(note); },
    async outbox(_s, _c, kind, body) { state.outbox.push(kind + ": " + body); },
    async uploadNote(path) { state.uploads.push(path); return path; },
  };
  return { store, state };
}

type Route = (url: string, init: RequestInit) => Response | Promise<Response>;
function fakeFetch(route: Route) {
  const seen: { url: string; body: unknown; headers: Record<string, string> }[] = [];
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    seen.push({ url, body: init.body ? JSON.parse(String(init.body)) : null, headers: (init.headers ?? {}) as Record<string, string> });
    return route(url, init);
  }) as typeof fetch;
  return { fn, seen };
}
const env = (values: Record<string, string>) => (name: string) => values[name];
const BASE_ENV = { BOLNA_API_KEY: API_KEY, BOLNA_AGENT_ID: "agent-1", KATHAI_INTERNAL_TOKEN: "internal-secret", BOLNA_WEBHOOK_TOKEN: "hook-secret" };
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("phone numbers and the IST call window", () => {
  it("turns Indian numbers into E.164 and rejects bad ones", () => {
    expect(toE164("98765 43210")).toBe("+919876543210");
    expect(toE164("09876543210")).toBe("+919876543210");
    expect(toE164("+91 98765-43210")).toBe("+919876543210");
    expect(toE164("+14155550123")).toBe("+14155550123");
    expect(toE164("12345")).toBeNull();
    expect(toE164("5876543210")).toBeNull();
  });
  it("allows calls only from 10:00 to 19:00 IST", () => {
    expect(inCallWindow(NOON)).toBe(true);
    expect(inCallWindow(NIGHT)).toBe(false);
    expect(inCallWindow(istAt(NOON, 0, 10))).toBe(true);
    expect(inCallWindow(istAt(NOON, 0, 19))).toBe(false);
  });
});

describe("Bolna call request", () => {
  it("sends the agent, E.164 number, every prompt variable and the retry policy, never bypassing guardrails", () => {
    const body = callBody("agent-1", "+919876543210", customer(), SHOP);
    expect(body).toMatchObject({ agent_id: "agent-1", recipient_phone_number: "+919876543210", retry_config: RETRY_CONFIG });
    expect(body.retry_config).toEqual({ enabled: true, max_retries: 2, retry_on_statuses: ["no-answer", "busy"], retry_intervals_minutes: [120, 1440] });
    expect(body).not.toHaveProperty("bypass_call_guardrails");
    expect(body.user_data).toEqual({
      customer_name: "Ramesh Verma", shop_name: "Gupta Store", due_amount: "1200", oldest_due_date: "1 October 2026",
      last_promise_date: "none", last_promise_amount: "none", customer_language: "telugu",
      committed_amount: "none", committed_date: "none", upi_link_available: "yes",
      upi_link: "upi://pay?pa=gupta%40upi&pn=Gupta%20Store&am=1200&cu=INR", callback_date: "none", callback_time: "none",
    });
  });

  it("falls back to a 120-minute retry when Bolna refuses the 1440-minute gap, and logs without the key", async () => {
    const logs: LogEntry[] = [];
    const { fn, seen } = fakeFetch((_url, init) => {
      const body = JSON.parse(String(init.body));
      return body.retry_config.retry_intervals_minutes.includes(1440)
        ? ok({ error: 1001, message: "retry_intervals_minutes values must be at most 720" }, 400)
        : ok({ message: "done", status: "queued", execution_id: "exec-9" });
    });
    const result = await startBolnaCall(fn, API_KEY, callBody("agent-1", "+919876543210", customer(), SHOP), async (e) => { logs.push(e); });
    expect(result).toEqual({ ok: true, executionId: "exec-9", status: "queued", retryPlan: "own_next_day" });
    expect((seen[1].body as { retry_config: unknown }).retry_config).toEqual(FALLBACK_RETRY_CONFIG);
    expect(logs.map((l) => l.direction)).toEqual(["request", "response", "request", "response"]);
    expect(JSON.stringify(logs)).not.toContain(API_KEY);
  });

  it("turns Bolna failures into friendly errors", async () => {
    const run = (route: Route) => startBolnaCall(fakeFetch(route).fn, API_KEY, callBody("a", "+919876543210", customer(), SHOP), async () => {});
    expect(await run(() => ok({ message: "Too many requests", retry_after_seconds: 95 }, 429))).toMatchObject({ ok: false, code: "rate_limited", httpStatus: 429, retryAfter: 95 });
    expect(await run(() => { throw new TypeError("fetch failed"); })).toMatchObject({ ok: false, code: "bolna_down", httpStatus: 502 });
    expect(await run(() => ok({ message: "upstream" }, 503))).toMatchObject({ code: "bolna_down" });
    expect(await run(() => ok({ error: 1002, message: "recipient_phone_number must be E.164" }, 400))).toMatchObject({ code: "invalid_phone", httpStatus: 400 });
    expect(await run(() => ok({ message: "bad key" }, 401))).toMatchObject({ code: "bolna_auth" });
    // Bolna's real reply for a trial account calling an unverified number
    expect(await run(() => ok({ message: "Trial accounts can only make calls to verified phone numbers." }, 400)))
      .toMatchObject({ code: "bolna_trial", message: expect.stringContaining("verified in the Bolna dashboard") });
  });
});

describe("start-call", () => {
  const request = (body: unknown, headers: Record<string, string> = { Authorization: "Bearer good-token" }) =>
    new Request("https://x.supabase.co/functions/v1/start-call", { method: "POST", body: JSON.stringify(body), headers });
  const bolnaOk = () => fakeFetch(() => ok({ message: "done", status: "queued", execution_id: "exec-1" }));

  it("needs a signed-in owner or the internal token", async () => {
    const { store } = memoryStore();
    const res = await handleStartCall(request({ customer_id: customer().id }, {}), { env: env({ ...BASE_ENV }), store, fetch: bolnaOk().fn, now: () => NOON });
    expect(res.status).toBe(401);
  });

  it("in test mode calls only the owner's number, saves the execution id and last call time", async () => {
    const { store, state } = memoryStore();
    const { fn, seen } = bolnaOk();
    const deps: Deps = { env: env({ ...BASE_ENV, BOLNA_TEST_PHONE: "9000000001" }), store, fetch: fn, now: () => NIGHT };
    const res = await handleStartCall(request({ customer_id: customer().id }), deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "queued", execution_id: "exec-1", test_mode: true });
    expect((seen[0].body as { recipient_phone_number: string }).recipient_phone_number).toBe("+919000000001");
    expect(seen[0].headers.Authorization).toBe("Bearer " + API_KEY);
    expect([...state.calls.values()][0]).toMatchObject({ execution_id: "exec-1", status: "queued", test_mode: true, retry_plan: "none" });
    expect(state.customer.last_call_at).toBe(NIGHT.toISOString());
  });

  it("submits one manual attempt for a repeated command, including after completion", async () => {
    const { store, state } = memoryStore();
    const provider = bolnaOk();
    const deps = { env: env({ ...BASE_ENV, BOLNA_MODE: "live" }), store, fetch: provider.fn, now: () => NOON };
    const command = { customer_id: customer().id, request_id: crypto.randomUUID() };
    expect((await handleStartCall(request(command), deps)).status).toBe(200);
    expect((await handleStartCall(request({ ...command, request_id: crypto.randomUUID() }), deps)).status).toBe(409);
    const event = { status: "busy" };
    await processEvent("exec-1", event, deps);
    await processEvent("exec-1", event, deps);
    expect(state.notes).toHaveLength(1);
    expect(state.notes[0].body).toContain("busy");
    expect((await handleStartCall(request(command), deps)).status).toBe(409);
    expect(provider.seen).toHaveLength(1);
    expect(provider.seen[0].body).toMatchObject({ retry_config: { enabled: false } });
    expect(state.calls.size).toBe(1);
  });

  it("recovers a missed no-answer webhook using only GET, once", async () => {
    const { store, state } = memoryStore();
    await store.insertCall({ shop_id: SHOP.id, customer_id: customer().id, execution_id: "old-exec", status: "queued", retry_plan: "none" });
    const provider = fakeFetch((_url, init) => {
      expect(init.method ?? "GET").toBe("GET");
      return ok({ id: "old-exec", status: "completed", transcript: "", conversation_duration: 0 });
    });
    const deps = { env: env(BASE_ENV), store, fetch: provider.fn, now: () => NOON };
    for (let i = 0; i < 2; i++) expect((await handleStartCall(request({ action: "sync_status" }), deps)).status).toBe(200);
    expect(provider.seen.map((req) => req.url)).toEqual(["https://api.bolna.ai/executions/old-exec"]);
    expect(state.notes).toHaveLength(1);
    expect([...state.calls.values()][0].status).toBe("no-answer");
  });

  it("keeps a timed-out submission reserved and does not dial again", async () => {
    const { store } = memoryStore();
    const provider = fakeFetch(() => { throw new Error("timeout"); });
    const deps = { env: env({ ...BASE_ENV, BOLNA_MODE: "live" }), store, fetch: provider.fn, now: () => NOON };
    const body = { customer_id: customer().id };
    expect((await handleStartCall(request(body), deps)).status).toBe(502);
    expect((await handleStartCall(request(body), deps)).status).toBe(409);
    expect(provider.seen).toHaveLength(1);
  });

  it("asks for a test number, and skips scheduled calls while in test mode", async () => {
    const { store, state } = memoryStore();
    const noPhone = await handleStartCall(request({ customer_id: customer().id }), { env: env({ ...BASE_ENV }), store, fetch: bolnaOk().fn, now: () => NOON });
    expect(await noPhone.json()).toMatchObject({ error: { code: "test_phone_missing" } });
    const call = await store.insertCall({ shop_id: SHOP.id, customer_id: customer().id, status: "dispatching", source: "scheduler" });
    const res = await handleStartCall(request({ call_id: call.id }, { "x-kathai-internal": "internal-secret" }),
      { env: env({ ...BASE_ENV, BOLNA_TEST_PHONE: "9000000001" }), store, fetch: bolnaOk().fn, now: () => NOON });
    expect(res.status).toBe(409);
    expect(state.calls.get(call.id)).toMatchObject({ status: "skipped", error: "test_mode" });
  });

  it("in live mode refuses calls outside 10 am-7 pm, bad numbers and opted-out customers", async () => {
    const live = { ...BASE_ENV, BOLNA_MODE: "live" };
    const night = memoryStore();
    const scheduled = await night.store.insertCall({ shop_id: SHOP.id, customer_id: customer().id, status: "dispatching", source: "scheduler" });
    const res = await handleStartCall(request({ call_id: scheduled.id }, { "x-kathai-internal": "internal-secret" }), { env: env(live), store: night.store, fetch: bolnaOk().fn, now: () => NIGHT });
    expect(await res.json()).toMatchObject({ error: { code: "outside_hours" } });
    expect(night.state.calls.get(scheduled.id)).toMatchObject({ status: "scheduled", scheduled_for: "2026-11-30T04:35:00.000Z" });

    const bad = memoryStore(customer({ phone: "12345" }));
    expect(await (await handleStartCall(request({ customer_id: customer().id }), { env: env(live), store: bad.store, fetch: bolnaOk().fn, now: () => NOON })).json())
      .toMatchObject({ error: { code: "invalid_phone" } });
    const out = memoryStore(customer({ opted_out: true }));
    expect((await handleStartCall(request({ customer_id: customer().id }), { env: env(live), store: out.store, fetch: bolnaOk().fn, now: () => NOON })).status).toBe(409);
  });

  it("shows Bolna's rate limit as a friendly error and marks the call failed", async () => {
    const { store, state } = memoryStore();
    const res = await handleStartCall(request({ customer_id: customer().id }), {
      env: env({ ...BASE_ENV, BOLNA_MODE: "live" }), store, fetch: fakeFetch(() => ok({ message: "slow down" }, 429)).fn, now: () => NOON,
    });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: { code: "rate_limited", message: expect.stringContaining("busy") } });
    expect([...state.calls.values()][0]).toMatchObject({ status: "failed", error: "rate_limited" });
  });
});

const GOOD_RESULT = {
  call_status: "answered", language_used: "telugu", response_type: "promise_to_pay",
  promise: { amount: 500, date: "2026-12-05" }, promise_balance: { amount: 700, date: "2026-12-20" },
  payment_claimed: { paid: true, amount: 200, date: "2026-11-20", mode: "upi", during_call: false },
  due_cleared: false, dispute: { raised: false, customer_claimed_amount: null, reason: null }, delay_reason: "salary late",
  satisfaction_rating: 4, callback_time: null, upi_link_sent: true, opt_out: false, customer_sentiment: "neutral",
  owner_flag: { required: true, reasons: ["payment_claim"] }, next_call_suggested_date: "2026-12-06",
  summary_for_owner: "Ramesh ji ne 5 December tak 500 dene ka vaada kiya; 200 UPI se diye bataya.",
};

describe("call analysis", () => {
  const gemini = (texts: string[]) => fakeFetch((url) => {
    if (url.includes("generativelanguage")) return ok({ candidates: [{ content: { parts: [{ text: texts.shift() ?? "{}" }] } }] });
    if (url.includes("groq")) return ok({ choices: [{ message: { content: JSON.stringify(GOOD_RESULT) } }] });
    return ok({}, 404);
  });
  const input = { transcript: "assistant: Namaste\nuser: 5 ki de dunga", customerName: "Ramesh", dueAmount: 1200, today: "2026-11-29", ownerLanguage: "hinglish" };

  it("validates the JSON and retries Gemini once when it is invalid", async () => {
    const { fn, seen } = gemini(["not json", JSON.stringify(GOOD_RESULT)]);
    const result = await analyseCall(input, env({ GEMINI_API_KEY: "g" }), fn);
    expect(result).toMatchObject({ ok: true, provider: "gemini", result: { promise: { amount: 500 } } });
    expect(seen).toHaveLength(2);
    expect(JSON.stringify(seen[1].body)).toContain("previous answer was invalid");
  });

  it("uses the previous Flash model when the newest one is busy", async () => {
    const busy = fakeFetch((url) => (url.includes("gemini-3.8-flash") ? ok({ error: { code: 503, status: "UNAVAILABLE" } }, 503)
      : ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(GOOD_RESULT) }] } }] })));
    expect(await analyseCall(input, env({ GEMINI_API_KEY: "g" }), busy.fn)).toMatchObject({ ok: true, provider: "gemini" });
    expect(busy.seen.map((s) => s.url.match(/models\/([^:]+)/)?.[1])).toEqual(["gemini-3.8-flash", "gemini-3.6-flash"]);
  });

  it("falls back to Groq when Gemini is down, and rejects long summaries", async () => {
    const down = fakeFetch((url) => (url.includes("groq") ? ok({ choices: [{ message: { content: JSON.stringify(GOOD_RESULT) } }] }) : ok({}, 503)));
    expect(await analyseCall(input, env({ GEMINI_API_KEY: "g", GROQ_API_KEY: "q" }), down.fn)).toMatchObject({ ok: true, provider: "groq" });
    expect(parseResult(JSON.stringify({ ...GOOD_RESULT, summary_for_owner: "word ".repeat(30) })).ok).toBe(false);
    expect(await analyseCall(input, env({}), down.fn)).toMatchObject({ ok: false });
  });
});

describe("bolna-webhook", () => {
  const hook = (body: unknown, { token = "hook-secret", ip = "13.203.39.153" } = {}) =>
    new Request("https://x.supabase.co/functions/v1/bolna-webhook?token=" + token, { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip + ", 10.0.0.1" } });
  const services = () => fakeFetch((url) => {
    if (url.includes("generativelanguage")) return ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(GOOD_RESULT) }] } }] });
    if (url.includes("sarvam")) return ok({ audios: [btoa("ID3-fake-mp3")] });
    return ok({}, 404);
  });
  const deps = (store: Store): Deps => ({ env: env({ ...BASE_ENV, GEMINI_API_KEY: "g", SARVAM_API_KEY: "s" }), store, fetch: services().fn, now: () => NOON });

  it("checks the token and Bolna's IPs, and answers 200 straight away", async () => {
    const { store } = memoryStore();
    const work: Promise<unknown>[] = [];
    expect((await handleWebhook(hook({ id: "e", status: "queued" }, { token: "wrong" }), deps(store), (w) => work.push(w))).status).toBe(401);
    expect((await handleWebhook(hook({ id: "e", status: "queued" }, { ip: "1.2.3.4" }), deps(store), (w) => work.push(w))).status).toBe(403);
    expect((await handleWebhook(hook({ id: "e", status: "queued" }, { ip: "13.126.9.249" }), deps(store), (w) => work.push(w))).status).toBe(200);
    expect(work).toHaveLength(1);
  });

  it("ignores call-disconnected, then on completed saves the transcript, result, promise and a voice note once", async () => {
    const { store, state } = memoryStore();
    const call = await store.insertCall({ shop_id: SHOP.id, customer_id: customer().id, status: "queued", execution_id: "exec-1" });
    const d = deps(store);
    await processEvent("exec-1", { id: "exec-1", status: "call-disconnected" }, d);
    expect(state.notes).toHaveLength(0);
    const completed = { id: "exec-1", status: "completed", conversation_duration: 42, transcript: "assistant: Namaste\nuser: 5 December tak 500 de dunga",
      telephony_data: { recording_url: "https://rec/1.mp3" } };
    await processEvent("exec-1", completed, d);
    await processEvent("exec-1", completed, d);   // Bolna can deliver the same event twice
    expect(state.calls.get(call.id)).toMatchObject({
      status: "completed", transcript: ["assistant: Namaste", "user: 5 December tak 500 de dunga"], recording_url: "https://rec/1.mp3",
      summary: GOOD_RESULT.summary_for_owner, outcome: "paid_claim", promise_date: "2026-12-05", result: { analysed_by: "gemini" },
    });
    expect(state.customer).toMatchObject({ last_promise_date: "2026-12-05", last_promise_amount: 500, verify_payment: true });
    expect(state.customer.balance).toBe(1200);   // a claimed payment is never booked automatically
    expect(state.notes).toHaveLength(1);
    expect(state.notes[0]).toMatchObject({ kind: "verify_payment", audio_path: SHOP.id + "/notes/" + call.id + ".mp3", flags: expect.arrayContaining(["verify_payment"]) });
  });

  it("waits while Bolna still has retries, then sends a WhatsApp reminder and flags 'not_reachable'", async () => {
    const { store, state } = memoryStore();
    const call = await store.insertCall({ shop_id: SHOP.id, customer_id: customer().id, status: "queued", execution_id: "exec-2", source: "scheduler" });
    const retry_config = { enabled: true, max_retries: 2, retry_on_statuses: ["no-answer", "busy"] };
    await processEvent("exec-2", { id: "exec-2", status: "no-answer", retry_count: 1, retry_config }, deps(store));
    expect(state.notes).toHaveLength(0);
    await processEvent("exec-2", { id: "exec-2", status: "no-answer", retry_count: 2, retry_config }, deps(store));
    expect(state.outbox[0]).toMatch(/^reminder: Namaste Ramesh ji, Gupta Store mein aapke ₹1,200 baaki hain\. UPI: upi:\/\//);
    expect(state.notes[0]).toMatchObject({ kind: "not_reachable", flags: ["not_reachable"] });
    expect(state.calls.get(call.id)).toMatchObject({ outcome: "noanswer" });
  });

  it("schedules its own next-day retry when Bolna only took the 120-minute retry", async () => {
    const { store, state } = memoryStore();
    await store.insertCall({ shop_id: SHOP.id, customer_id: customer().id, status: "queued", execution_id: "exec-3", source: "scheduler", retry_plan: "own_next_day" });
    const retry_config = { enabled: true, max_retries: 1, retry_on_statuses: ["no-answer", "busy"] };
    await processEvent("exec-3", { id: "exec-3", status: "busy", retry_count: 1, retry_config }, deps(store));
    const next = [...state.calls.values()].find((c) => c.source === "retry");
    expect(next).toMatchObject({ status: "scheduled", attempt: 3, scheduled_for: "2026-11-30T05:30:00.000Z" });
    expect(state.notes).toHaveLength(0);
  });
});
