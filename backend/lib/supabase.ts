import { createClient } from "@supabase/supabase-js";
import { ApiError, requiredEnv } from "./errors.ts";
import type { Call, Customer, Entry, EntryType, Item, PaymentType, Settings, State } from "./types.ts";

export type Db = ReturnType<typeof serviceClient>;
export interface Scope { db: Db; shopId: string; ownerId: string }

export function serviceClient() {
  return createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

type DbFailure = { code?: string; message: string };
export function dbError(error: DbFailure): never {
  const known: Record<string, [number, string]> = {
    stale_state: [409, "The shop changed. Review the updated details and confirm again."],
    confirmation_required: [400, "The entry must be confirmed."],
    shop_missing: [404, "Shop not found."],
    item_missing: [404, "Item not found."],
    entry_missing: [404, "Entry not found or already removed."],
    customer_not_found: [404, "Customer not found."],
    invalid_payment_balance: [409, "A payment link requires an outstanding balance of at least Rs. 1 and within the supported limit."],
    payment_balance_changed: [409, "The balance changed. Wait for the existing payment link to expire before creating another one."],
    sms_not_allowed: [409, "SMS requires a valid Indian mobile number and customer consent."],
    call_not_allowed: [409, "Calling requires a valid number and customer consent."],
    outside_call_hours: [409, "This is outside the shop's calling hours."],
    weekly_call_limit: [409, "The weekly call limit was reached."],
    whatsapp_not_allowed: [409, "WhatsApp requires customer consent and a valid number."],
  };
  const match = known[error.message];
  if (match) throw new ApiError(match[0], error.message, match[1]);
  console.error("KathAI storage operation failed", error.code ?? "storage_error");
  throw new ApiError(503, "database_unavailable", "The shop database could not complete the request.");
}

interface ShopRow {
  id: string; revision: number; name: string; owner_name: string | null; area: string | null;
  upi_id: string | null; settings: Partial<Settings> | null;
}
type ItemRow = {
  id: string; slug: string; name: string; unit: Item["unit"]; sell_price: number; buy_price: number;
  stock: number; pack_size: number | null; is_daily: boolean; last_sold_days: number | null; aliases: string[];
};
type CustomerRow = {
  id: string; name: string; short_name: string | null; phone: string | null; area: string | null; language: string | null;
  consent_call: boolean; consent_whatsapp: boolean; consent_sms?: boolean; flags: string[]; aliases: string[]; seeded_late: boolean;
};
export type EntryRow = {
  id: string; created_at: string; type: EntryType; customer_id: string | null; pay_type: PaymentType | null;
  amount: number; lines: Entry["items"]; spoken_text: string | null; clip_id: string | null;
  source: Entry["source"]; confidence: number | null; old_price: number | null; voided_at?: string | null;
};
type CallRow = {
  id: string; created_at: string; customer_id: string; outcome: string; summary: string;
  promise_date: string | null; transcript: string[];
};
type OutboxRow = { customer_id: string; created_at: string; kind: string; body: string };
type StateRow = { shop: ShopRow; items: ItemRow[]; customers: CustomerRow[]; ledger: EntryRow[]; calls: CallRow[]; outbox: OutboxRow[] };

export const defaults: Settings = {
  lang: "en-IN", reply: "hinglish", tts: true, rate: 0.95, sound: true, silenceMs: 3000, callStart: 8, callEnd: 19, maxCallsPerWeek: 2, demoAnyHour: false,
};
const mapItem = (row: ItemRow): Item => ({
  id: row.id, slug: row.slug, name: row.name, unit: row.unit, sell: Number(row.sell_price), buy: Number(row.buy_price), stock: Number(row.stock),
  pack: row.pack_size ?? undefined, daily: row.is_daily, lastSoldDays: row.last_sold_days ?? undefined, aliases: row.aliases,
});
const mapCustomer = (row: CustomerRow): Customer => ({
  id: row.id, name: row.name, short: row.short_name || row.name, phone: row.phone || "", area: row.area || "", lang: row.language || "Hindi",
  consent: { call: row.consent_call, whatsapp: row.consent_whatsapp, sms: row.consent_sms ?? false }, flags: row.flags, aliases: row.aliases, late: row.seeded_late,
});
export const mapEntry = (row: EntryRow): Entry => ({
  id: row.id, ts: Date.parse(row.created_at), type: row.type, customerId: row.customer_id, payType: row.pay_type,
  amount: Number(row.amount), items: row.lines, text: row.spoken_text || "", clipId: row.clip_id, source: row.source,
  conf: row.confidence === null ? undefined : Number(row.confidence), old: row.old_price === null ? undefined : Number(row.old_price),
  voided: row.voided_at ? Date.parse(row.voided_at) : undefined,
});
export const mapCall = (row: CallRow): Call => ({
  id: row.id, ts: Date.parse(row.created_at), customerId: row.customer_id, outcome: row.outcome, summary: row.summary,
  promise: row.promise_date ? Date.parse(row.promise_date + "T00:00:00+05:30") : null, transcript: row.transcript,
});
export const mapOutbox = (row: OutboxRow) => ({
  to: row.customer_id, ts: Date.parse(row.created_at), kind: row.kind, text: row.body,
});

export async function authorize(authorization?: string, deleting = false): Promise<Scope> {
  const match = /^Bearer ([^\s]+)$/i.exec(authorization ?? "");
  if (!match) throw new ApiError(401, "unauthorized", "Sign in to the shop first.");
  const db = serviceClient();
  const { data: identity, error } = await db.auth.getUser(match[1]);
  if (error || !identity.user) throw new ApiError(401, "unauthorized", "Your session expired or is invalid.");
  const ownerId = identity.user.id;
  let shop = await db.from("shops").select("id,deleting").eq("owner_user_id", ownerId).maybeSingle();
  if (shop.error) dbError(shop.error);
  if (!shop.data && !deleting) {
    const created = await db.from("shops").upsert({ owner_user_id: ownerId }, { onConflict: "owner_user_id", ignoreDuplicates: true });
    if (created.error) dbError(created.error);
    shop = await db.from("shops").select("id,deleting").eq("owner_user_id", ownerId).single();
    if (shop.error) dbError(shop.error);
  }
  if (!shop.data) throw new ApiError(404, "shop_missing", "Shop not found.");
  if (shop.data.deleting && !deleting) throw new ApiError(409, "shop_deleting", "Shop deletion is in progress.");
  const shopId = shop.data.id as string;
  const limit = await db.rpc("kathai_rate_limit", { p_shop: shopId });
  if (limit.error) dbError(limit.error);
  if (!limit.data) throw new ApiError(429, "rate_limit", "This shop has reached its request limit. Try in a minute.");
  return { db, shopId, ownerId };
}

export async function readState({ db, shopId }: Scope): Promise<State> {
  const { data, error } = await db.rpc("kathai_state", { p_shop: shopId });
  if (error) dbError(error);
  if (!data) throw new ApiError(404, "shop_missing", "Shop not found.");
  const { shop, items, customers: allCustomers, ledger: allLedger, calls: allCalls, outbox: allOutbox } = data as StateRow;
  // a deleted khata is hidden, never erased (its rows stay so nothing that points at it breaks)
  const removed = new Set(allCustomers.filter((row) => (row.flags ?? []).includes("removed")).map((row) => row.id));
  const customers = allCustomers.filter((row) => !removed.has(row.id));
  const ledger = allLedger.filter((row) => !row.customer_id || !removed.has(row.customer_id));
  const calls = allCalls.filter((row) => !removed.has(row.customer_id));
  const outbox = allOutbox.filter((row) => !removed.has(row.customer_id));
  return {
    shopId, revision: Number(shop.revision),
    store: { name: shop.name, owner: shop.owner_name || "", area: shop.area || "", upi: shop.upi_id || "" },
    settings: { ...defaults, ...shop.settings, demoAnyHour: false },
    items: items.map(mapItem), customers: customers.map(mapCustomer), ledger: ledger.map(mapEntry),
    calls: calls.map(mapCall), outbox: outbox.map(mapOutbox),
  };
}

export const clipBucket = "voice-clips";

export async function readLexicon({ db, shopId }: Scope) {
  const { data, error } = await db.rpc("kathai_state", { p_shop: shopId, p_lexicon: true });
  if (error) dbError(error);
  if (!data) throw new ApiError(404, "shop_missing", "Shop not found.");
  const { shop, items, customers } = data as StateRow;
  return { settings: { ...defaults, ...shop.settings }, items: items.map(mapItem), customers: customers.filter((row) => !(row.flags ?? []).includes("removed")).map(mapCustomer) };
}
