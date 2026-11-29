import http from "node:http";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import stt from "../api/stt.ts";
import understand from "../api/understand.ts";
import tts from "../api/tts.ts";
import entries from "../api/entries.ts";
import clip from "../api/clips/[id].ts";
import calls from "../api/calls/run.ts";
import outbox from "../api/outbox.ts";
import state from "../api/state.ts";
import summary from "../api/summary.ts";
import passport from "../api/passport.ts";
import shopRoute from "../api/shop.ts";
import session from "../api/session-config.ts";
import { wav } from "./fixtures.ts";

const clientFetch = fetch;
const shop = "11111111-1111-4111-8111-111111111111";
const owner = "22222222-2222-4222-8222-222222222222";
const customer = "33333333-3333-4333-8333-333333333333";
const atta = "44444444-4444-4444-8444-444444444444";
const clipId = "55555555-5555-4555-8555-555555555555";
const entryId = "66666666-6666-4666-8666-666666666666";
const spare = "77777777-7777-4777-8777-777777777777";   // a khata with no live entries
const Supabase = "https://kathai.example.test";
const razorpayLink = { id: "plink_Test", short_url: "https://rzp.io/rzp/Example", reference_id: entryId, amount: 3025, currency: "INR" };
const stamp = new Date(Date.now() - 45 * 86400000).toISOString();
const receipt = {
  type: "udhaar", amount: 1200, pay_type: null, id: entryId, customer_id: customer,
  lines: [], spoken_text: "", clip_id: null, source: "seed", created_at: stamp, confidence: null, old_price: null,
};
const mockState = {
  shop: { id: shop, revision: 0, name: "Gupta Store", upi_id: "guptastore@upi", settings: {} },
  items: [{ id: atta, slug: "atta", name: "Atta 1kg", unit: "kg", sell_price: 45, buy_price: 40, stock: 50, aliases: ["atta", "aata"] }],
  customers: [{ id: customer, name: "Ramesh Verma", short_name: "Ramesh ji", area: "Gali 4", phone: "9876543210",
    consent_call: true, consent_whatsapp: true, flags: [], aliases: ["ramesh", "ramesh verma"] }],
  ledger: [receipt], calls: [], outbox: [],
};
const mp3 = Buffer.from("ID3abc");
let base: string;
let modelReplies: string[];
let seen: { path: string; body: unknown }[];
let cap = false;

async function fetchUpstream(input: string | URL | Request, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : input);
  const json = (value: unknown, status = 200) => Response.json(value, { status });
  const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
  seen.push({ path: url.pathname, body });
  if (url.origin === Supabase) {
    const headers = new Headers(init?.headers);
    if (url.pathname.endsWith("/auth/v1/user")) {
      return headers.get("Authorization") === "Bearer test-user-token"
        ? json({ id: owner, aud: "authenticated", role: "authenticated", email: "owner@example.test" })
        : json({ message: "bad session" }, 401);
    }
    const route = url.pathname.replace("/rest/v1/", "");
    if (route === "shops" && init?.method !== "DELETE") return json([{ id: shop, deleting: false }]);
    if (route === "rpc/kathai_rate_limit") return json(!cap);
    if (route === "rpc/kathai_state") return json(mockState);
    // the main customer still has a live entry; the spare khata has none
    if (route === "ledger_entries") return json(url.searchParams.get("customer_id") === "eq." + customer ? [{ id: entryId }] : []);
    if (route === "rpc/kathai_commit_entry") {
      const args = body as { p_plan: { entry: { amount: number; items: object[] } } };
      return json({ ...receipt, id: crypto.randomUUID(), type: "sale", pay_type: "cash", customer_id: null,
        amount: args.p_plan.entry.amount, lines: args.p_plan.entry.items, source: "typed" });
    }
    if (route === "voice_clips") return json([{ id: clipId, storage_path: shop + "/voice.wav" }]);
    if (route === "rpc/kathai_record_clip") return json(null);
    if (route === "rpc/kathai_record_call") return json({ id: clipId, customer_id: customer, created_at: stamp, outcome: "date",
      summary: "Vaada", promise_date: "2026-12-05", transcript: ["AI sahayak. Call record ho rahi hai."] });
    if (route === "rpc/kathai_prepare_payment_link") return json({
      id: entryId, amount_paise: 3025, expires_at: "2030-01-01T00:00:00Z", sms_requested: false, contact: null,
    });
    if (route === "rpc/kathai_record_razorpay_payment") return json(true);
    if (route === "payment_requests") return json([{ id: entryId }]);
    if (route === "rpc/kathai_record_outbox") return json({ customer_id: customer, created_at: stamp, kind: "reminder", body: "Namaste" });
    if (route === "rpc/kathai_patch_shop") return json(null);
    if (route === "rpc/kathai_void_entry") return json({ ...receipt, voided_at: stamp });
    if (route === "rpc/kathai_set_consent") return json(true);
    if (route === "customers") {
      const id = url.searchParams.get("id");
      if (init?.method === "PATCH") {
        const hit = id === "eq." + customer || id === "eq." + spare ? { id: id.slice(3) } : null;
        return headers.get("Accept")?.includes("vnd.pgrst.object") ? (hit ? json(hit) : json({ code: "PGRST116", message: "no rows" }, 406)) : json(hit ? [hit] : []);
      }
      const row = id === "eq." + customer ? { flags: ["wrong"] } : id === "eq." + spare ? { flags: [] } : null;
      return headers.get("Accept")?.includes("vnd.pgrst.object") ? (row ? json(row) : json({ code: "PGRST116", message: "no rows" }, 406)) : json(row ? [row] : []);
    }
    if (url.pathname.startsWith("/storage/v1/object/sign/")) return json({ signedURL: "/object/sign/voice-clips/test?token=test" });
    if (url.pathname.startsWith("/storage/v1/object/voice-clips/")) return json({ Key: "voice-clips/test" });
  }
  if (url.origin === "https://api.razorpay.com") {
    if (init?.method === "POST") return json({ error: "already created" }, 400);
    if (url.searchParams.get("reference_id") === entryId) return json({ payment_links: [razorpayLink] });
  }
  if (url.origin === "https://api.sarvam.ai") {
    if (url.pathname === "/speech-to-text") return json({ transcript: "Do kilo atta", language_code: "hi-IN", language_probability: 0.92, request_id: "sarvam" });
    if (url.pathname === "/text-to-speech") return json({ audios: [mp3.toString("base64")] });
  }
  if (url.origin === "https://integrate.api.nvidia.com" && url.pathname === "/v1/chat/completions") {
    return json({ choices: [{ finish_reason: "stop", message: { content: modelReplies.shift() ?? "bad JSON" } }] });
  }
  throw new Error("Unexpected upstream " + url.pathname);
}

const routes = new Map(Object.entries({
  stt, understand, tts, entries, "calls/run": calls, outbox, state, summary, passport, shop: shopRoute, "session-config": session,
}));
const server = http.createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost").pathname.slice(5);
  const match = path.startsWith("clips/") ? clip : path === "webhooks/razorpay" ? outbox : routes.get(path);
  if (!match) return res.writeHead(404).end();
  void match(req, res);
});

beforeAll(async () => {
  vi.stubEnv("SUPABASE_URL", Supabase);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "mock-service-key");
  vi.stubEnv("SUPABASE_ANON_KEY", "sb_publishable_mock");
  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_example");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "example-key-secret");
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "example-webhook-secret");
  vi.stubEnv("RAZORPAY_SHOP_ID", shop);
  vi.stubEnv("SARVAM_API_KEY", "mock-sarvam-key");
  vi.stubEnv("NVIDIA_API_KEY", "mock-nvidia-key");
  vi.stubEnv("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1");
  vi.stubGlobal("fetch", fetchUpstream);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Server did not start");
  base = "http://127.0.0.1:" + address.port + "/api/";
});
beforeEach(() => { cap = false; seen = []; modelReplies = []; });
afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function request(path: string, options: { method?: string; body?: object; auth?: string } = {}) {
  const headers = { Authorization: options.auth ?? "Bearer test-user-token" } as Record<string, string>;
  const form = options.body instanceof FormData;
  if (options.body && !form) headers["Content-Type"] = "application/json";
  return clientFetch(base + path, {
    method: options.method ?? (options.body ? "POST" : "GET"), headers,
    body: options.body ? form ? options.body as FormData : JSON.stringify(options.body) : undefined,
  });
}

describe("authenticated API contracts", () => {
  it("requires a valid JWT and limits requests per shop; bootstrap exposes only the anon key", async () => {
    expect((await request("state", { auth: "" })).status).toBe(401);
    expect((await request("state", { auth: "Bearer wrong" })).status).toBe(401);
    cap = true;
    expect((await request("state")).status).toBe(429);
    expect(await (await request("session-config", { auth: "" })).json()).toEqual({ url: Supabase, anonKey: "sb_publishable_mock" });
  });

  it.each(["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"])(
    "disables session bootstrap when %s is missing",
    async (name) => {
      const previous = process.env[name];
      vi.stubEnv(name, undefined);
      try {
        const response = await request("session-config", { auth: "" });
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ disabled: true });
      } finally {
        vi.stubEnv(name, previous);
      }
    },
  );

  it("checks multipart audio, sends shop keyterms, and saves a private recording", async () => {
    const audio = new FormData();
    audio.set("audio", new Blob([new Uint8Array(wav(1))], { type: "audio/wav" }), "test.wav");
    audio.set("language", "unknown");
    const response = await request("stt", { body: audio });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ transcript: "Do kilo atta", confidence: null, clip_id: expect.any(String) });
    const form = seen.find(({ path }) => path === "/speech-to-text")?.body as FormData;
    expect(form.get("mode")).toBe("codemix");
    expect(form.get("model")).toBe("saaras:v4");
    expect(JSON.parse(String(form.get("keyterms")))).toContain("Ramesh Verma");
    expect(seen.some(({ path }) => path === "/rest/v1/rpc/kathai_record_clip")).toBe(true);
    const tooLong = new FormData();
    tooLong.set("audio", new Blob([new Uint8Array(wav(31))], { type: "audio/wav" }), "long.wav");
    expect((await request("stt", { body: tooLong })).status).toBe(413);
  });

  it("uses rules first and retries malformed Nemotron JSON once", async () => {
    const quick = await request("understand", { body: { text: "Do kilo atta cash" } });
    expect(await quick.json()).toMatchObject({ intent: "sale", items: [{ id: atta, qty: 2 }] });
    expect(seen.filter(({ path }) => path === "/v1/chat/completions")).toHaveLength(0);
    modelReplies = ["not-json", JSON.stringify({
      intent: "sale", customer_heard: null, area_heard: null, phone: null,
      items: [{ heard: "aata", qty: 500, unit: "g" }], amount: null, pack_size: null,
      payment_type: "cash", corrected: false, confidence: 0.99,
    })];
    const answer = await request("understand", { body: { text: "weigh a small order", sttConfidence: 0.75 } });
    expect(await answer.json()).toMatchObject({ intent: "sale", confidence: 0.75, items: [{ id: atta, qty: 0.5 }] });
    const attempts = seen.filter(({ path }) => path === "/v1/chat/completions");
    expect(attempts).toHaveLength(2);
    expect(attempts[0].body).toMatchObject({ chat_template_kwargs: { enable_thinking: false }, max_tokens: 400 });
    expect((await (await request("understand", { body: { text: "whatsoever" } })).json()).intent).toBe("unknown");
  });

  it("returns MP3 and signed recording URLs", async () => {
    const voice = await request("tts", { body: { text: "Sahi hai?" } });
    expect(voice.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(Buffer.from(await voice.arrayBuffer())).toEqual(mp3);
    expect(seen.find(({ path }) => path === "/text-to-speech")?.body).toMatchObject({
      speaker: "priya", model: "bulbul:v3", output_audio_codec: "mp3", pace: 1,
    });
    expect(await (await request("clips/" + clipId)).json()).toMatchObject({ url: expect.stringContaining("token=test"), expires_in: 60 });
  });

  it("removes a wrong entry through the void RPC, and refuses unconfirmed or unknown entries", async () => {
    expect((await request("entries", { method: "PATCH", body: { entry_id: entryId } })).status).toBe(400);
    expect((await request("entries", { method: "PATCH", body: { entry_id: crypto.randomUUID(), confirmed: true } })).status).toBe(404);
    const removed = await request("entries", { method: "PATCH", body: { entry_id: entryId, confirmed: true } });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({ removed: true, entry: { id: entryId, voided: expect.any(Number) } });
    expect([...seen].reverse().find(({ path }) => path.endsWith("kathai_void_entry"))?.body).toMatchObject({ p_shop: shop, p_entry: entryId, p_item_updates: [] });
  });

  it("rejects unconfirmed writes and sends server-calculated entries to the commit RPC", async () => {
    const action = { intent: "sale", items: [{ id: atta, qty: 2 }], payType: "cash" };
    expect((await request("entries", { body: { action, spoken_text: "2 atta", confirmed: false } })).status).toBe(400);
    expect(seen.some(({ path }) => path.endsWith("kathai_commit_entry"))).toBe(false);
    const saved = await request("entries", { body: { action, spoken_text: "2 atta", confirmed: true } });
    expect(saved.status).toBe(201);
    expect(await saved.json()).toMatchObject({ entry: { amount: 90 }, replyText: expect.any(String) });
    expect(seen.find(({ path }) => path.endsWith("kathai_commit_entry"))?.body)
      .toMatchObject({ p_shop: shop, p_plan: { itemUpdates: [{ id: atta, stock: 48 }] } });
  });

  it("saves amount lines ('100 ka namak') by name, totals them in code, and leaves stock alone", async () => {
    const action = { intent: "sale", items: [], extras: [{ name: "Namak", amount: 100 }, { name: "Tata Salt", amount: 100 }], payType: "cash" };
    const saved = await request("entries", { body: { action, spoken_text: "100 ka namak aur 100 ka Tata salt", confirmed: true } });
    expect(saved.status).toBe(201);
    expect(await saved.json()).toMatchObject({ entry: { amount: 200, items: [{ name: "Namak", qty: 1, price: 100 }, { name: "Tata Salt", qty: 1, price: 100 }] } });
    expect([...seen].reverse().find(({ path }) => path.endsWith("kathai_commit_entry"))?.body).toMatchObject({ p_plan: { itemUpdates: [] } });
    const empty = await request("entries", { body: { action: { ...action, extras: [] }, spoken_text: "kuch nahi", confirmed: true } });
    expect(empty.status).toBe(400);
  });

  it("uses the server's exact balance, disables test SMS, and recovers a previously created link", async () => {
    const body = { kind: "payment_link", customer_id: customer, send_sms: true, amount: 1 };
    expect((await request("outbox", { auth: "", body })).status).toBe(401);
    vi.stubEnv("RAZORPAY_SHOP_ID", owner);
    try {
      expect((await request("outbox", { body })).status).toBe(503);
      expect(seen.some(({ path }) => path === "/v1/payment_links")).toBe(false);
    } finally {
      vi.stubEnv("RAZORPAY_SHOP_ID", shop);
    }
    const response = await request("outbox", { body });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ url: razorpayLink.short_url, amountPaise: 3025, mode: "test", smsRequested: false });
    const upstream = seen.filter(({ path }) => path === "/v1/payment_links");
    expect(upstream).toHaveLength(2);
    expect(upstream[0].body).toMatchObject({ amount: 3025, accept_partial: false, notify: { sms: false, email: false } });
    expect(upstream[0].body).not.toHaveProperty("customer");
  });

  it("checks the Razorpay signature against the raw body and validates captured amounts", async () => {
    const event = {
      event: "payment_link.paid",
      payload: {
        payment_link: { entity: { ...razorpayLink, amount_paid: 3025, status: "paid" } },
        payment: { entity: { id: "pay_Test", method: "upi", amount: 3025, currency: "INR", captured: true, status: "captured" } },
      },
    };
    const body = JSON.stringify(event, null, 2);
    const sign = (value: string) => createHmac("sha256", "example-webhook-secret").update(value).digest("hex");
    const post = (value: string, signature: string, path = "webhooks/razorpay") => clientFetch(base + path, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Razorpay-Signature": signature }, body: value,
    });
    expect((await post(body, sign(JSON.stringify(event)))).status).toBe(401);
    const mismatch = body.replace('"amount_paid": 3025', '"amount_paid": 3024');
    expect(await (await post(mismatch, sign(mismatch))).json()).toEqual({ received: true, recorded: false });
    expect(seen).toHaveLength(0);
    expect(await (await post(body, sign(body), "outbox?webhook=razorpay")).json()).toEqual({ received: true, recorded: true });
    expect(seen[0].body).toMatchObject({ p_shop: shop, p_request: entryId, p_amount: 3025, p_live: false, p_method: "upi" });
  });

  it("saves a customer phone number in any common form, clears a wrong-number mark, and rejects bad numbers", async () => {
    const ok = await request("shop", { body: { customer_id: customer, phone: "+91 98765-43210" } });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ saved: true, phone: "9876543210" });
    expect([...seen].reverse().find(({ path, body }) => path === "/rest/v1/customers" && body)?.body).toEqual({ phone: "9876543210", flags: [] });
    expect((await request("shop", { body: { customer_id: customer, phone: "12345" } })).status).toBe(400);
    expect((await request("shop", { body: { customer_id: customer, phone: "5876543210" } })).status).toBe(400);
    expect((await request("shop", { body: { customer_id: crypto.randomUUID(), phone: "9876543210" } })).status).toBe(404);
  });

  it("renames a khata (tidy name, short name, search words) and refuses bad names", async () => {
    const ok = await request("shop", { body: { customer_id: customer, name: "  harsha   vardhan " } });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ saved: true, name: "Harsha Vardhan" });
    expect([...seen].reverse().find(({ path, body }) => path === "/rest/v1/customers" && body)?.body)
      .toEqual({ name: "Harsha Vardhan", short_name: "Harsha ji", aliases: ["harsha", "vardhan", "harsha vardhan"] });
    expect((await request("shop", { body: { customer_id: customer, name: "12345" } })).status).toBe(400);
    expect((await request("shop", { body: { customer_id: customer, name: "x" } })).status).toBe(400);
    expect((await request("shop", { body: { customer_id: crypto.randomUUID(), name: "Harsha" } })).status).toBe(404);
  });

  it("deletes a khata only when it has no live entries, by hiding it (never erasing money history)", async () => {
    const busy = await request("shop", { body: { customer_id: customer, remove: true } });
    expect(busy.status).toBe(409);
    expect((await busy.json()).error.code).toBe("customer_has_entries");
    const ok = await request("shop", { body: { customer_id: spare, remove: true } });
    expect(ok.status).toBe(200);
    expect([...seen].reverse().find(({ path, body }) => path === "/rest/v1/customers" && body)?.body)
      .toEqual({ flags: ["removed"], aliases: [], consent_call: false, consent_whatsapp: false });
    expect(seen.some(({ path }) => path.includes("ledger_entries") && path.includes("delete"))).toBe(false);
    expect((await request("shop", { body: { customer_id: crypto.randomUUID(), remove: true } })).status).toBe(404);
  });

  it("hides deleted khatas and their rows from the shop state", async () => {
    const hidden = { ...mockState.customers[0], id: spare, name: "Hass", flags: ["removed"], aliases: [] };
    const extra = { ...receipt, id: crypto.randomUUID(), customer_id: spare, type: "customer", amount: 0 };
    (mockState.customers as unknown[]).push(hidden); (mockState.ledger as unknown[]).push(extra);
    try {
      const state = await (await request("state")).json();
      expect(state.customers.map((c: { id: string }) => c.id)).toEqual([customer]);
      expect(state.ledger.some((e: { customerId: string }) => e.customerId === spare)).toBe(false);
    } finally {
      mockState.customers.pop(); mockState.ledger.pop();
    }
  });

  it("saves Telugu settings and answers a Telugu shop in Telugu script", async () => {
    expect((await request("shop", { method: "PATCH", body: { settings: { lang: "te-IN", reply: "telugu" } } })).status).toBe(200);
    expect((await request("shop", { method: "PATCH", body: { settings: { lang: "ta-IN" } } })).status).toBe(400);
    const shopRow = mockState.shop as { settings: Record<string, string> };
    shopRow.settings = { lang: "te-IN", reply: "telugu" };
    try {
      const parsed = await (await request("understand", { body: { text: "రమేష్ కి మూడు వందల అప్పు రాయి" } })).json();
      expect(parsed).toMatchObject({ intent: "udhaar", amount: 300, customer: { ids: [customer] } });
      const action = { intent: "udhaar", customerId: customer, amount: 300 };
      const saved = await request("entries", { body: { action, spoken_text: "రమేష్ కి మూడు వందల అప్పు", confirmed: true, acknowledgements: { late: true, unusual: true } } });
      expect(saved.status).toBe(201);
      // The mocked commit RPC always returns a cash sale, so check the reply's script and the receipt built from the real udhaar entry.
      expect((await saved.json()).replyText).toMatch(/[ఀ-౿]/);
      expect([...seen].reverse().find(({ path }) => path.endsWith("kathai_commit_entry"))?.body)
        .toMatchObject({ p_meta: { receipt_text: "Gupta Store: Ramesh ji కి ₹300 అప్పు రాశాను. మొత్తం బాకీ ₹1,500." } });
      expect(await (await request("summary?kind=day")).json()).toMatchObject({ text: expect.stringContaining("ఈ రోజు") });
    } finally {
      shopRow.settings = {};
    }
  });

  it("serves state, summary, passport, and simulated outreach", async () => {
    expect(await (await request("state")).json()).toMatchObject({ shopId: shop, ledger: [{ amount: 1200 }] });
    expect(await (await request("summary?kind=plan")).json()).toMatchObject({ text: expect.stringContaining("Aaj") });
    const result = await (await request("passport")).text();
    expect(JSON.parse(result)).toMatchObject({ score: expect.any(Number) });
    expect(result).not.toContain("9876543210");
    expect((await request("calls/run", { body: { customer_id: customer, simulate_outcome: "date" } })).status).toBe(201);
    expect((await request("outbox", { body: { customer_id: customer, kind: "reminder" } })).status).toBe(201);
    expect((await request("shop", { method: "PATCH", body: { settings: { tts: false } } })).status).toBe(200);
    expect((await request("shop", { body: { customer_id: customer, channel: "call", allowed: false } })).status).toBe(200);
  });
});
