// Supabase Edge Function: start-call. Logic lives in ../_shared/start-call.ts.
import { createClient } from "@supabase/supabase-js";
import { handleStartCall } from "../_shared/start-call.ts";
import { serviceKey, supabaseStore } from "../_shared/store.ts";

const env = (name: string) => Deno.env.get(name);
const db = createClient(env("SUPABASE_URL")!, serviceKey(env), { auth: { persistSession: false, autoRefreshToken: false } });
const store = supabaseStore(db);

Deno.serve((req) => handleStartCall(req, { env, store, fetch, now: () => new Date() }));
