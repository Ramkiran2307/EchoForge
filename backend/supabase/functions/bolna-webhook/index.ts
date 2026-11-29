// Supabase Edge Function: bolna-webhook. Logic lives in ../_shared/webhook.ts.
// Paste into Bolna (agent → Extractions → Push all execution data to webhook):
//   https://<project-ref>.supabase.co/functions/v1/bolna-webhook?token=<BOLNA_WEBHOOK_TOKEN>
import { createClient } from "@supabase/supabase-js";
import { serviceKey, supabaseStore } from "../_shared/store.ts";
import { handleWebhook } from "../_shared/webhook.ts";

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void } | undefined;

const env = (name: string) => Deno.env.get(name);
const db = createClient(env("SUPABASE_URL")!, serviceKey(env), { auth: { persistSession: false, autoRefreshToken: false } });
const store = supabaseStore(db);
// Answer Bolna at once; finish the transcript analysis and voice note in the background.
const waitUntil = (work: Promise<unknown>) => (typeof EdgeRuntime !== "undefined" ? EdgeRuntime.waitUntil(work) : void work);

Deno.serve((req) => handleWebhook(req, { env, store, fetch, now: () => new Date() }, waitUntil));
