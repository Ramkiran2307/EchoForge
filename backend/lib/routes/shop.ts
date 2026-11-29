import { z } from "zod";
import { ApiError } from "../errors.ts";
import { endpoint, jsonBody } from "../http.ts";
import { eveningSummary, morningPlan, passport as scorePassport } from "../ledger.ts";
import { authorize, clipBucket, dbError, readState } from "../supabase.ts";

export const state = endpoint("GET", async (req) => ({ data: await readState(await authorize(req.headers.authorization)) }));

export const summary = endpoint("GET", async (req, url) => {
  const kind = z.enum(["plan", "day"]).parse(url.searchParams.get("kind"));
  const shop = await readState(await authorize(req.headers.authorization));
  return { data: { text: (kind === "plan" ? morningPlan(shop) : eveningSummary(shop)).text } };
});

export const passport = endpoint("GET", async (req) => {
  const shop = await readState(await authorize(req.headers.authorization));
  return { data: scorePassport(shop) };
});

const settings = z.object({
  lang: z.enum(["hi-IN", "en-IN", "te-IN"]).optional(), reply: z.enum(["hinglish", "english", "telugu", "hindi"]).optional(), tts: z.boolean().optional(), sound: z.boolean().optional(),
  rate: z.number().min(0.7).max(1.5).optional(), silenceMs: z.number().int().min(1500).max(6000).optional(),
  callStart: z.number().int().min(0).max(23).optional(), callEnd: z.number().int().min(1).max(24).optional(),
  maxCallsPerWeek: z.number().int().min(1).max(10).optional(),
});
const patch = z.object({
  name: z.string().trim().min(1).max(120).optional(), owner: z.string().trim().max(120).optional(),
  area: z.string().trim().max(120).optional(), upi: z.string().trim().max(120).regex(/^(?:[\w.-]+@[\w.-]+)?$/).optional(),
  settings: settings.optional(),
});

export const shop = endpoint(["PATCH", "DELETE", "POST"], async (req) => {
  const deleting = req.method === "DELETE";
  const scope = await authorize(req.headers.authorization, deleting);
  const data = await jsonBody(req);
  if (deleting) {
    z.object({ confirm: z.literal("DELETE") }).parse(data);
    const mark = await scope.db.from("shops").update({ deleting: true }).eq("id", scope.shopId).eq("owner_user_id", scope.ownerId);
    if (mark.error) dbError(mark.error);
    const bucket = scope.db.storage.from(clipBucket);
    // Delete in batches from the front so offset changes cannot skip surviving clips.
    while (true) {
      const folder = await bucket.list(scope.shopId, { limit: 100 });
      if (folder.error) dbError(folder.error);
      if (!folder.data.length) break;
      const removed = await bucket.remove(folder.data.map(({ name }) => scope.shopId + "/" + name));
      if (removed.error) dbError(removed.error);
      if (!removed.data.length) throw new ApiError(503, "delete_incomplete", "Some recordings could not be deleted. Retry.");
    }
    const result = await scope.db.from("shops").delete().eq("id", scope.shopId).eq("owner_user_id", scope.ownerId);
    if (result.error) dbError(result.error);
    return { data: { deleted: true } };
  }
  if (req.method === "POST") {
    if (data && typeof data === "object" && "name" in data) {
      const input = renameInput.parse(data);
      const name = tidyName(input.name), lower = name.toLowerCase();
      const saved = await scope.db.from("customers")
        .update({ name, short_name: name.split(" ")[0] + " ji", aliases: [...new Set([...lower.split(" "), lower])] })
        .eq("id", input.customer_id).eq("shop_id", scope.shopId).not("flags", "cs", "{removed}").select("id").maybeSingle();
      if (saved.error) dbError(saved.error);
      if (!saved.data) throw new ApiError(404, "customer_not_found", "Customer not found.");
      return { data: { saved: true, name } };
    }
    if (data && typeof data === "object" && "remove" in data) {
      const { customer_id } = removeInput.parse(data);
      const found = await scope.db.from("customers").select("flags").eq("id", customer_id).eq("shop_id", scope.shopId).maybeSingle();
      if (found.error) dbError(found.error);
      const flags = (found.data?.flags as string[] | null) ?? [];
      if (!found.data || flags.includes("removed")) throw new ApiError(404, "customer_not_found", "Customer not found.");
      // money history is never hidden: only a khata whose entries were all removed ("Galat") can go
      const live = await scope.db.from("ledger_entries").select("id").eq("shop_id", scope.shopId).eq("customer_id", customer_id)
        .neq("type", "customer").is("voided_at", null).limit(1);
      if (live.error) dbError(live.error);
      if ((live.data ?? []).length) throw new ApiError(409, "customer_has_entries", "This khata still has entries. Remove them with Galat first, or rename the khata.");
      const hidden = await scope.db.from("customers")
        .update({ flags: [...flags, "removed"], aliases: [], consent_call: false, consent_whatsapp: false })
        .eq("id", customer_id).eq("shop_id", scope.shopId);
      if (hidden.error) dbError(hidden.error);
      return { data: { removed: true } };
    }
    if (data && typeof data === "object" && "phone" in data) {
      const { customer_id, phone } = phoneInput.parse(data);
      const found = await scope.db.from("customers").select("flags").eq("id", customer_id).eq("shop_id", scope.shopId).maybeSingle();
      if (found.error) dbError(found.error);
      if (!found.data) throw new ApiError(404, "customer_not_found", "Customer not found.");
      // a new number clears an old "wrong number" mark
      const flags = ((found.data.flags as string[] | null) ?? []).filter((flag) => flag !== "wrong");
      const saved = await scope.db.from("customers").update({ phone, flags }).eq("id", customer_id).eq("shop_id", scope.shopId);
      if (saved.error) dbError(saved.error);
      return { data: { saved: true, phone } };
    }
    const input = consentInput.parse(data);
    const result = await scope.db.rpc("kathai_set_consent", {
      p_shop: scope.shopId, p_customer: input.customer_id, p_channel: input.channel, p_allowed: input.allowed,
    });
    if (result.error) dbError(result.error);
    if (!result.data) throw new ApiError(404, "customer_not_found", "Customer not found.");
    return { data: { saved: true } };
  }
  const input = patch.parse(data);
  const result = await scope.db.rpc("kathai_patch_shop", { p_shop: scope.shopId, p_patch: input });
  if (result.error) dbError(result.error);
  return { data: { saved: true } };
});

/** An Indian mobile number in any common form ("+91 98765 43210", "09876543210") -> "9876543210". */
const indianMobile = z.string().max(24).transform((raw) => {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
}).refine((digits) => /^[6-9]\d{9}$/.test(digits), "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.");
const phoneInput = z.object({ customer_id: z.uuid(), phone: indianMobile });
/** A person's name in any script: letters (and marks), spaces, dots, apostrophes, hyphens. */
const renameInput = z.object({
  customer_id: z.uuid(),
  name: z.string().trim().min(2).max(60).regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u, "Use letters for the name."),
});
const removeInput = z.object({ customer_id: z.uuid(), remove: z.literal(true) });
const tidyName = (raw: string) => raw.replace(/\s+/g, " ").trim().split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
const consentInput = z.object({ customer_id: z.uuid(), channel: z.enum(["call", "whatsapp", "sms"]), allowed: z.boolean() });
// The login screen needs the same two public values as any Supabase browser client.
export const sessionConfig = endpoint("GET", () => {
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return { data: { disabled: true } };

  let publicKey = anonKey.startsWith("sb_publishable_");
  if (!publicKey) {
    try { publicKey = JSON.parse(Buffer.from(anonKey.split(".")[1], "base64url").toString("utf8")).role === "anon"; } catch {}
  }
  return { data: publicKey ? { url, anonKey } : { disabled: true } };
});
