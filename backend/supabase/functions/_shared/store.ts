// The Store backed by Supabase (service role, server side only).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CallRow, Customer, Shop, Store } from "./types.ts";

const CALL_COLUMNS = "id,shop_id,customer_id,execution_id,status,attempt,retry_plan,retry_count,source,test_mode,scheduled_for,result";
const CUSTOMER_COLUMNS = "id,shop_id,name,short_name,phone,language,consent_call,consent_whatsapp,flags,balance,oldest_due_date," +
  "last_promise_date,last_promise_amount,last_call_at,opted_out,open_dispute";

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(what + ": " + result.error.message);
  return result.data;
}

export function supabaseStore(db: SupabaseClient): Store {
  return {
    async userFromToken(token) {
      const { data, error } = await db.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async shopForUser(userId) {
      return check(await db.from("shops").select("id,name,owner_user_id,upi_id,settings").eq("owner_user_id", userId).eq("deleting", false).maybeSingle(), "shop") as Shop | null;
    },
    async loadCall(callId) {
      return check(await db.from("calls").select(CALL_COLUMNS).eq("id", callId).maybeSingle(), "call") as CallRow | null;
    },
    async loadCustomer(customerId) {
      check(await db.rpc("kathai_refresh_dues", { p_customer: customerId }), "refresh dues");
      const customer = check(await db.from("customers").select(CUSTOMER_COLUMNS).eq("id", customerId).maybeSingle(), "customer") as Customer | null;
      if (!customer) return null;
      const shop = check(await db.from("shops").select("id,name,owner_user_id,upi_id,settings").eq("id", customer.shop_id).eq("deleting", false).maybeSingle(), "shop") as Shop | null;
      if (!shop) return null;
      return { customer: { ...customer, balance: Number(customer.balance), last_promise_amount: customer.last_promise_amount == null ? null : Number(customer.last_promise_amount) }, shop };
    },
    async callsToCheck(shop) {
      return check(await db.rpc("kathai_calls_to_check", { p_shop: shop }), "check call statuses");
    },
    async reserveCall(shop, customer, recipient, test, request, scheduled) {
      return check(await db.rpc("kathai_reserve_call", { p_shop: shop, p_customer: customer, p_recipient: recipient,
        p_test: test, p_request: request, p_scheduled: scheduled }), "reserve call") as string | null;
    },
    async insertCall(row) {
      return check(await db.from("calls").insert({ outcome: "queued", summary: "", ...row }).select(CALL_COLUMNS).single(), "insert call") as CallRow;
    },
    async updateCall(id, patch) {
      check(await db.from("calls").update(patch).eq("id", id), "update call");
    },
    async claimCall(id) {
      const rows = check(await db.from("calls").update({ processed_at: new Date().toISOString() }).eq("id", id).is("processed_at", null).select("id"), "claim call");
      return Array.isArray(rows) && rows.length > 0;
    },
    async updateCustomer(id, patch) {
      check(await db.from("customers").update(patch).eq("id", id), "update customer");
    },
    async bolnaEvent(executionId, status, payload) {
      return check(await db.rpc("kathai_bolna_event", { p_execution: executionId, p_status: status, p_payload: payload }), "bolna event") as
        { call: CallRow; process: boolean } | null;
    },
    async log(entry) {
      // Logging must never break a call; failures only go to the function log.
      const { error } = await db.from("bolna_logs").insert(entry);
      if (error) console.error("bolna_logs insert failed", error.message);
      console.log("[bolna]", entry.direction, entry.endpoint ?? "", entry.http_status ?? "", entry.execution_id ?? "");
    },
    async notify(notification) {
      check(await db.from("owner_notifications").insert(notification), "notify owner");
    },
    async outbox(shopId, customerId, kind, body) {
      check(await db.from("outbox").insert({ shop_id: shopId, customer_id: customerId, kind, body }), "outbox");
    },
    async uploadNote(path, audio) {
      const { error } = await db.storage.from("voice-clips").upload(path, audio, { contentType: "audio/mpeg", upsert: true });
      if (error) { console.error("voice note upload failed", error.message); return null; }
      return path;
    },
  };
}

/** Service-role key: new projects expose SUPABASE_SECRET_KEYS, older ones SUPABASE_SERVICE_ROLE_KEY. */
export function serviceKey(env: (name: string) => string | undefined) {
  const keys = env("SUPABASE_SECRET_KEYS");
  if (keys) {
    try { const parsed = JSON.parse(keys); if (parsed?.default) return String(parsed.default); } catch { /* fall through */ }
  }
  const legacy = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!legacy) throw new Error("No Supabase service key in the function environment.");
  return legacy;
}
