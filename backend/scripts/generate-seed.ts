import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

process.env.TZ = "Asia/Kolkata";
const anchor = Date.parse("2026-11-28T00:00:00+05:30");
const sandbox = { window: { KathAI: {} } };
runInNewContext(readFileSync(new URL("../../frontend/assets/js/core/data.js", import.meta.url), "utf8"), sandbox);
type Demo = {
  store: unknown; settings: unknown; items: unknown[]; customers: unknown[];
  ledger: { id: string; ts: number; [key: string]: unknown }[];
  calls: { id: string; ts: number; promise?: number; [key: string]: unknown }[];
};
const data = (sandbox.window.KathAI as { data: { seed: (ts: number) => Demo } }).data.seed(anchor + 21 * 3600000);
const payload = {
  ...data, ledger: data.ledger.map(({ id: _id, ts, ...entry }) => ({ ...entry, offset: ts - anchor })),
  calls: data.calls.map(({ id: _id, ts, promise, ...call }) => ({ ...call, offset: ts - anchor, promiseOffset: promise && promise - anchor })),
};
const sql = [
  "-- Generated from the Counter demo. Set kathai.seed_owner_id to an Auth user UUID before applying.",
  "-- During a standard local Supabase reset this skips cleanly if no seed owner was supplied.",
  "do $seed$",
  "declare",
  "  owner_id uuid := nullif(current_setting('kathai.seed_owner_id', true), '')::uuid;",
  "  shop_id_seed uuid;",
  "  customer_id_seed uuid;",
  "  shop_has_data boolean;",
  "  demo jsonb := $kathai_demo_data$" + JSON.stringify(payload) + "$kathai_demo_data$::jsonb;",
  "  record jsonb;",
  "  item_ids jsonb;",
  "  customer_ids jsonb := '{}';",
  "  anchor timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';",
  "begin",
  "  if owner_id is null then return; end if;",
  "  if not exists (select from auth.users where id = owner_id) then raise exception 'Seed owner must exist in Supabase Auth'; end if;",
  "  insert into public.shops (owner_user_id, name, owner_name, area, upi_id, settings)",
  "  values (owner_id, demo->'store'->>'name', demo->'store'->>'owner', demo->'store'->>'area', demo->'store'->>'upi', demo->'settings')",
  "  on conflict (owner_user_id) do nothing;",
  "  select id into shop_id_seed from public.shops where owner_user_id = owner_id and not deleting for update;",
  "  if shop_id_seed is null then raise exception 'The shop is being deleted'; end if;",
  "  select exists (select from public.items where shop_id = shop_id_seed) or",
  "    exists (select from public.customers where shop_id = shop_id_seed) or",
  "    exists (select from public.ledger_entries where shop_id = shop_id_seed) into shop_has_data;",
  "  if shop_has_data then return; end if;",
  "  update public.shops set name = demo->'store'->>'name', owner_name = demo->'store'->>'owner',",
  "    area = demo->'store'->>'area', upi_id = demo->'store'->>'upi', settings = demo->'settings', revision = revision + 1",
  "  where id = shop_id_seed;",
  "  insert into public.items (shop_id, slug, name, unit, sell_price, buy_price, stock, pack_size, is_daily, last_sold_days, aliases)",
  "  select shop_id_seed, item->>'id', item->>'name', item->>'unit', (item->>'sell')::numeric, (item->>'buy')::numeric,",
  "    (item->>'stock')::numeric, (item->>'pack')::int, coalesce((item->>'daily')::boolean, false), (item->>'lastSoldDays')::int,",
  "    array(select jsonb_array_elements_text(item->'aliases'))",
  "  from jsonb_array_elements(demo->'items') item;",
  "  select jsonb_object_agg(slug, id) into item_ids from public.items where shop_id = shop_id_seed;",
  "  for record in select jsonb_array_elements(demo->'customers') loop",
  "    insert into public.customers (shop_id, name, short_name, phone, area, language, aliases, consent_call, consent_whatsapp, seeded_late)",
  "    values (shop_id_seed, record->>'name', record->>'short', record->>'phone', record->>'area', record->>'lang',",
  "      array(select jsonb_array_elements_text(record->'aliases')), (record->'consent'->>'call')::boolean,",
  "      (record->'consent'->>'whatsapp')::boolean, coalesce((record->>'late')::boolean, false)) returning id into customer_id_seed;",
  "    customer_ids := customer_ids || jsonb_build_object(record->>'id', customer_id_seed);",
  "  end loop;",
  "  insert into public.ledger_entries (shop_id, type, customer_id, pay_type, amount, lines, spoken_text, source, confirmed_at, created_at)",
  "  select shop_id_seed, entry->>'type', (customer_ids->>(entry->>'customerId'))::uuid, entry->>'payType',",
  "    (entry->>'amount')::numeric, coalesce((select jsonb_agg(line || jsonb_build_object('id', item_ids->(line->>'id')))",
  "      from jsonb_array_elements(entry->'items') line), '[]'::jsonb), entry->>'text', entry->>'source', historical.ts, historical.ts",
  "  from jsonb_array_elements(demo->'ledger') entry",
  "  cross join lateral (select least(now(), anchor + (entry->>'offset')::bigint * interval '1 millisecond') as ts) historical;",
  "  insert into public.calls (shop_id, customer_id, outcome, summary, promise_date, transcript, created_at)",
  "  select shop_id_seed, (customer_ids->>(call->>'customerId'))::uuid, call->>'outcome', call->>'summary',",
  "    ((anchor + (call->>'promiseOffset')::bigint * interval '1 millisecond') at time zone 'Asia/Kolkata')::date,",
  "    call->'transcript', anchor + (call->>'offset')::bigint * interval '1 millisecond'",
  "  from jsonb_array_elements(demo->'calls') call;",
  "end $seed$;",
].join("\n") + "\n";
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), sql);
