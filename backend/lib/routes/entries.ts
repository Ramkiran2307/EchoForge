import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../errors.ts";
import { endpoint, jsonBody } from "../http.ts";
import { applyAction, balance, entryWarnings, hindiShop, paise, planVoid } from "../ledger.ts";
import { authorize, dbError, mapEntry, readState, type EntryRow } from "../supabase.ts";
import type { Entry, State } from "../types.ts";

const id = z.uuid();
const money = z.number().positive().max(99999999).refine((amount) => Math.abs(amount * 100 - paise(amount)) < 0.001, "Use paise precision.");
const quantity = z.number().positive().max(1000000).refine((qty) => Math.abs(qty * 100 - Math.round(qty * 100)) < 0.0001, "Use at most two decimal places.");
const actionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("sale"), customerId: id.nullish(), items: z.array(z.object({ id, qty: quantity })).max(20).default([]),
    extras: z.array(z.object({ name: z.string().trim().min(1).max(60), amount: money })).max(20).default([]),
    payType: z.enum(["cash", "upi", "udhaar"]).default("cash") }),
  z.object({ intent: z.literal("udhaar"), customerId: id, amount: money }),
  z.object({ intent: z.literal("payment"), customerId: id, amount: money, payType: z.enum(["cash", "upi"]).optional() }),
  z.object({ intent: z.literal("stock_in"), itemId: id, qty: quantity }),
  z.object({ intent: z.literal("price"), itemId: id, price: money }),
  z.object({ intent: z.literal("new_customer"), name: z.string().trim().min(1).max(120),
    phone: z.union([z.literal(""), z.string().regex(/^\d{10}$/)]).nullish(),
    area: z.string().trim().max(120).nullish(), consent: z.boolean().default(false) }),
]);

const entrySchema = z.object({
  action: actionSchema, clip_id: id.nullish(), spoken_text: z.string().max(1500), confirmed: z.literal(true),
  source: z.enum(["typed", "voice"]).optional(), confidence: z.number().min(0).max(1).optional(), request_id: id.optional(),
  revision: z.number().int().nonnegative().optional(), llm_json: z.record(z.string(), z.unknown()).optional(),
  acknowledgements: z.object({ unusual: z.boolean().optional(), late: z.boolean().optional() }).optional(),
});

const format = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
function reply(entry: Entry, state: State) {
  const customer = state.customers.find((value) => value.id === entry.customerId);
  const item = state.items.find((value) => value.id === entry.items[0]?.id);
  const currentBalance = customer ? format(balance(state, customer.id)) : "";
  // Fixed templates in Telugu script, so Sarvam's Telugu voice reads them naturally. Names and amounts are never translated.
  if (state.settings.reply === "telugu") {
    if (entry.type === "payment") return format(entry.amount) + " అందాయి. ఇంకా " + currentBalance + " బాకీ.";
    if (entry.type === "udhaar" || (entry.type === "sale" && entry.payType === "udhaar")) {
      return customer?.short + " కి " + format(entry.amount) + " అప్పు రాశాను. మొత్తం బాకీ " + currentBalance + ".";
    }
    if (entry.type === "sale") return format(entry.amount) + " అమ్మకం రాశాను.";
    if (entry.type === "stock") return entry.items[0].qty + " " + item?.name + " చేర్చాను. ఇప్పుడు స్టాక్ " + item?.stock + ".";
    if (entry.type === "price") return item?.name + " ధర " + format(entry.old ?? 0) + " నుండి " + format(entry.items[0].price) + " కి మార్చాను.";
    return (customer?.name ?? "కొత్త") + " ఖాతా తెరిచాను.";
  }
  // Hindi shops: fixed templates in Hindi script, read naturally by Sarvam's Hindi voice.
  if (hindiShop(state)) {
    if (entry.type === "payment") return format(entry.amount) + " मिल गए। अब " + currentBalance + " बाकी।";
    if (entry.type === "udhaar" || (entry.type === "sale" && entry.payType === "udhaar")) {
      return customer?.short + " के " + format(entry.amount) + " उधार लिख दिए। अब " + currentBalance + " बाकी।";
    }
    if (entry.type === "sale") return format(entry.amount) + " की बिक्री लिख दी।";
    if (entry.type === "stock") return entry.items[0].qty + " " + item?.name + " जोड़ दिए। अब स्टॉक " + item?.stock + "।";
    if (entry.type === "price") return item?.name + " अब " + format(entry.old ?? 0) + " से " + format(entry.items[0].price) + "।";
    return (customer?.name ?? "नया") + " का खाता बन गया।";
  }
  if (entry.type === "payment") return format(entry.amount) + " mil gaye. Ab " + currentBalance + " baaki.";
  if (entry.type === "udhaar" || (entry.type === "sale" && entry.payType === "udhaar")) {
    return customer?.short + " ke " + format(entry.amount) + " udhaar likh diye. Ab " + currentBalance + " baaki.";
  }
  if (entry.type === "sale") return format(entry.amount) + " ki bikri likh di.";
  if (entry.type === "stock") return entry.items[0].qty + " " + item?.name + " jod diye. Ab stock " + item?.stock + ".";
  if (entry.type === "price") return item?.name + " ab " + format(entry.old ?? 0) + " se " + format(entry.items[0].price) + ".";
  return (customer?.name ?? "Naya") + " ka khata ban gaya.";
}

function result(entry: Entry, state: State) {
  return {
    entry,
    balanceAfter: entry.customerId ? balance(state, entry.customerId) : null,
    stockAfter: Object.fromEntries(entry.items.map((line) => [line.id, state.items.find((item) => item.id === line.id)?.stock])),
    replyText: reply(entry, state),
  };
}

const removeSchema = z.object({ entry_id: id, confirmed: z.literal(true), revision: z.number().int().nonnegative().optional() });

export const entries = endpoint(["POST", "PATCH"], async (req) => {
  const scope = await authorize(req.headers.authorization);
  const body = await jsonBody(req);
  // PATCH = "galat entry": mark it removed (kept in history, crossed out) and put back stock or price
  if (req.method === "PATCH") {
    const input = removeSchema.parse(body);
    const state = await readState(scope);
    if (input.revision !== undefined && state.revision !== input.revision) {
      throw new ApiError(409, "stale_state", "The shop changed. Review the updated details and confirm again.");
    }
    const plan = planVoid(state, input.entry_id);
    const removed = await scope.db.rpc("kathai_void_entry", { p_shop: scope.shopId, p_revision: state.revision, p_entry: input.entry_id, p_item_updates: plan.itemUpdates });
    if (removed.error) dbError(removed.error);
    return { data: { entry: mapEntry(removed.data as EntryRow), removed: true } };
  }
  const input = entrySchema.parse(body);
  const requestId = input.request_id ?? randomUUID();
  if (input.request_id) {
    const existing = await scope.db.from("ledger_entries").select("*").eq("shop_id", scope.shopId).eq("request_id", requestId).maybeSingle();
    if (existing.error) dbError(existing.error);
    if (existing.data) return { data: result(mapEntry(existing.data), await readState(scope)) };
  }

  const state = await readState(scope);
  if (input.revision !== undefined && state.revision !== input.revision) {
    throw new ApiError(409, "stale_state", "The shop changed. Review the updated details and confirm again.");
  }
  if (input.clip_id) {
    const clip = await scope.db.from("voice_clips").select("id").eq("shop_id", scope.shopId).eq("id", input.clip_id).maybeSingle();
    if (clip.error) dbError(clip.error);
    if (!clip.data) throw new ApiError(404, "clip_not_found", "Recording not found.");
  }
  const plan = applyAction(state, input.action);
  const warnings = entryWarnings(state, plan.entry);
  if (warnings.unusual && !input.acknowledgements?.unusual) {
    throw new ApiError(409, "unusual_amount", "Confirm the unusual amount before saving.");
  }
  if (warnings.late && !input.acknowledgements?.late) {
    throw new ApiError(409, "late_customer", "Confirm the customer's overdue balance before saving.");
  }

  const entry: Entry = {
    ...plan.entry, id: requestId, ts: Date.now(), text: input.spoken_text, clipId: input.clip_id ?? null,
    source: input.source ?? (input.clip_id ? "voice" : "typed"),
  };
  const receipt = entry.customerId && ["sale", "udhaar", "payment"].includes(entry.type)
    ? state.store.name + ": " + reply(entry, { ...state, ledger: [...state.ledger, entry] })
    : null;
  const saved = await scope.db.rpc("kathai_commit_entry", {
    p_shop: scope.shopId, p_revision: state.revision, p_request: requestId, p_plan: plan,
    p_meta: {
      confirmed: input.confirmed, spoken_text: input.spoken_text, clip_id: input.clip_id, source: entry.source,
      confidence: input.confidence, llm_json: input.llm_json, receipt_text: receipt,
    },
  });
  if (saved.error) dbError(saved.error);
  return { data: result(mapEntry(saved.data), await readState(scope)), status: 201 };
});
