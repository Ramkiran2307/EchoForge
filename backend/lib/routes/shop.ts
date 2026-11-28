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
  lang: z.enum(["hi-IN", "en-IN"]).optional(), reply: z.enum(["hinglish", "english"]).optional(), tts: z.boolean().optional(), sound: z.boolean().optional(),
  rate: z.number().min(0.7).max(1.5).optional(), silenceMs: z.number().int().min(1500).max(6000).optional(),
  callStart: z.number().int().min(0).max(23).optional(), callEnd: z.number().int().min(1).max(24).optional(),
  maxCallsPerWeek: z.number().int().min(1).max(10).optional(),
});
const patch = z.object({
  name: z.string().trim().min(1).max(120).optional(), owner: z.string().trim().max(120).optional(),
  area: z.string().trim().max(120).optional(), upi: z.string().trim().max(120).regex(/^(?:[\w.-]+@[\w.-]+)?$/).optional(),
  settings: settings.optional(),
  sample: z.boolean().optional(),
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
    const input = consentInput.parse(data);
    const result = await scope.db.rpc("kathai_set_consent", {
      p_shop: scope.shopId, p_customer: input.customer_id, p_channel: input.channel, p_allowed: input.allowed,
    });
    if (result.error) dbError(result.error);
    if (!result.data) throw new ApiError(404, "customer_not_found", "Customer not found.");
    return { data: { saved: true } };
  }
  const { sample, ...input } = patch.parse(data);
  // "Start with sample data" (first-run shop setup): fill an empty shop before the
  // owner's own name and settings are applied, so theirs win. Skips shops that have data.
  if (sample) {
    const seeded = await scope.db.rpc("kathai_seed_sample", { p_owner: scope.ownerId });
    if (seeded.error) dbError(seeded.error);
  }
  const result = await scope.db.rpc("kathai_patch_shop", { p_shop: scope.shopId, p_patch: input });
  if (result.error) dbError(result.error);
  return { data: { saved: true } };
});

const consentInput = z.object({ customer_id: z.uuid(), channel: z.enum(["call", "whatsapp"]), allowed: z.boolean() });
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
