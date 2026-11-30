import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const alice = "00000000-0000-4000-8000-000000000001";
const bob = "00000000-0000-4000-8000-000000000002";
let shop: string;
let atta: string;
let verma: string;

beforeAll(async () => {
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;" +
    "create schema auth; create table auth.users (id uuid primary key);" +
    "create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;" +
    "grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;" +
    "create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);" +
    "create table storage.objects (bucket_id text, name text); alter table storage.objects enable row level security;",
  );
  for (const file of ["001_init.sql", "002_operations.sql", "003_sample_data.sql", "004_remove_sample_data.sql", "005_razorpay_payment_links.sql", "006_remove_wrong_entries.sql", "007_payment_links_skip_removed.sql", "008_bolna_calls.sql", "009_bolna_skip_removed.sql", "010_reserve_call.sql"]) {
    await db.exec(readFileSync(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
  }
  await db.query("insert into auth.users values ($1), ($2)", [alice, bob]);
  await db.query("select set_config('kathai.seed_owner_id', $1, false)", [alice]);
  await db.exec(readFileSync(new URL("../supabase/seed.sql", import.meta.url), "utf8"));
  shop = (await db.query<{ id: string }>("select id from public.shops where owner_user_id = $1", [alice])).rows[0].id;
  atta = (await db.query<{ id: string }>("select id from public.items where slug = 'atta'")).rows[0].id;
  verma = (await db.query<{ id: string }>("select id from public.customers where name = 'Mahesh Verma'")).rows[0].id;
}, 20000);

afterAll(() => db.close());

describe("KathAI migrations", () => {
  it("seeds one shop with identical catalog and customer balances", async () => {
    const result = await db.query<{ items: number; customers: number; days: number; balance: number; verma_days: number }>(
      "select (select count(*) from items)::int as items, (select count(*) from customers)::int as customers, " +
      "(select count(distinct (created_at at time zone 'Asia/Kolkata')::date) from ledger_entries where type='sale')::int as days, " +
      "(select sum(case when e.type='payment' then -e.amount else e.amount end) from ledger_entries e join customers c on c.id=e.customer_id where c.name='Ramesh Verma')::numeric::float8 as balance, " +
      "(select (now() at time zone 'Asia/Kolkata')::date - min((e.created_at at time zone 'Asia/Kolkata')::date) from ledger_entries e where e.customer_id=$1) as verma_days",
      [verma],
    );
    expect(result.rows[0]).toEqual({ items: 20, customers: 8, days: 40, balance: 1200, verma_days: 45 });
    expect((await db.query("select public, file_size_limit from storage.buckets")).rows[0]).toMatchObject({ public: false, file_size_limit: 2097152 });
  });

  it("starts a new shop empty and no longer has the sample-data seed", async () => {
    const carol = "00000000-0000-4000-8000-000000000003";
    await db.query("insert into auth.users values ($1)", [carol]);
    const shopId = (await db.query<{ id: string }>("insert into public.shops (owner_user_id) values ($1) returning id", [carol])).rows[0].id;
    const counts = (await db.query<{ items: number; customers: number; entries: number }>(
      "select (select count(*) from items where shop_id=$1)::int as items, (select count(*) from customers where shop_id=$1)::int as customers, " +
      "(select count(*) from ledger_entries where shop_id=$1)::int as entries", [shopId])).rows[0];
    expect(counts).toEqual({ items: 0, customers: 0, entries: 0 });
    expect((await db.query("select from pg_proc where proname = 'kathai_seed_sample'")).rows).toHaveLength(0);
  });

  it("isolates shop rows with RLS and denies direct ledger edits", async () => {
    await db.exec("set role authenticated");
    try {
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [bob]);
      expect((await db.query("select id from public.items")).rows).toHaveLength(0);
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [alice]);
      expect((await db.query("select id from public.items")).rows).toHaveLength(20);
      await expect(db.query("update public.items set stock = 1")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.kathai_state($1)", [shop])).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });

  it("commits confirmed stock and ledger updates atomically, deduplicates retries, and rejects stale revisions", async () => {
    const id = "00000000-0000-4000-8000-000000000050", revision = 1;
    const command = { entry: { type: "sale", customerId: null, payType: "cash", amount: 90, items: [{ id: atta, qty: 2, price: 45 }] },
      itemUpdates: [{ id: atta, stock: 48 }] };
    const commit = (requestId: string, rev: number, confirmed: boolean) => db.query(
      "select public.kathai_commit_entry($1,$2,$3,$4,$5)->>'id' as id", [
        shop, rev, requestId, JSON.stringify(command), JSON.stringify({ confirmed, source: "typed" }),
      ]);
    await expect(commit(id, revision, false)).rejects.toThrow(/confirmation_required/);
    const first = await commit(id, revision, true);
    const second = await commit(id, revision, true);
    expect(second.rows).toEqual(first.rows);
    await expect(commit(crypto.randomUUID(), revision, true)).rejects.toThrow(/stale_state/);
    expect((await db.query("select stock::float8 as stock from items where id=$1", [atta])).rows[0]).toEqual({ stock: 48 });
  });

  it("checks call hours and weekly caps under the shop lock", async () => {
    const info = () => db.query<{ revision: number }>("select revision::float8 as revision from shops where id=$1", [shop]);
    const invoke = (revision: number) => db.query("select public.kathai_record_call($1,$2,$3,'Asia/Kolkata',$4)", [
      shop, revision, verma, JSON.stringify({ outcome: "noanswer", summary: "No answer", transcript: [] }),
    ]);
    await db.query("update shops set settings = settings || '{\"callStart\":23,\"callEnd\":23}'::jsonb where id=$1", [shop]);
    await expect(invoke((await info()).rows[0].revision)).rejects.toThrow(/outside_call_hours/);
    await db.query("update shops set settings = settings || '{\"callStart\":0,\"callEnd\":24,\"maxCallsPerWeek\":2}'::jsonb where id=$1", [shop]);
    await invoke((await info()).rows[0].revision);
    await expect(invoke((await info()).rows[0].revision)).rejects.toThrow(/weekly_call_limit/);
  });

  it("keeps customer dues in step with the ledger, first-in-first-out", async () => {
    const row = () => db.query<{ balance: number; days: number; verify: boolean }>(
      "select balance::float8 as balance, (now() at time zone 'Asia/Kolkata')::date - oldest_due_date as days, verify_payment as verify from customers where id=$1", [verma]);
    const before = (await row()).rows[0];
    expect(before.days).toBe(45);
    await db.query("update customers set verify_payment = true where id=$1", [verma]);
    await db.query("insert into ledger_entries (shop_id, type, customer_id, amount, source, confirmed_at) values ($1, 'payment', $2, 50, 'typed', now())", [shop, verma]);
    const after = (await row()).rows[0];
    expect(after.balance).toBe(before.balance - 50);
    expect(after.verify).toBe(false);
  });

  it("plans eligible calls inside 10:00-19:00 IST, skips opted-out customers, and never duplicates", async () => {
    await db.query("update customers set consent_call = true, phone = '9876543210', opted_out = false, open_dispute = false, last_call_at = null where shop_id = $1", [shop]);
    await db.query("update calls set status = 'completed' where shop_id = $1", [shop]);
    // a second customer 40 days overdue, so one can be excluded and one planned
    const extra = (await db.query<{ id: string }>("insert into customers (shop_id, name, phone, consent_call) values ($1, 'Lakshmi Devi', '9876500001', true) returning id", [shop])).rows[0].id;
    await db.query("insert into ledger_entries (shop_id, type, customer_id, amount, source, confirmed_at, created_at) values ($1, 'udhaar', $2, 300, 'typed', now() - interval '40 days', now() - interval '40 days')", [shop, extra]);
    const eligible = (await db.query<{ id: string }>("select id from customers where shop_id=$1 and balance > 0 and oldest_due_date <= (now() at time zone 'Asia/Kolkata')::date - 30", [shop])).rows;
    expect(eligible.length).toBeGreaterThan(1);
    await db.query("update customers set opted_out = true where id = $1", [eligible[0].id]);
    const morning = "date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '9 hours'";
    const planned = (await db.query<{ n: number }>(`select public.kathai_plan_daily_calls(${morning}) as n`)).rows[0].n;
    expect(planned).toBe(eligible.length - 1);
    const slots = (await db.query<{ hour: number; customer_id: string }>(
      "select extract(hour from scheduled_for at time zone 'Asia/Kolkata')::int as hour, customer_id from calls where status='scheduled' and shop_id=$1", [shop])).rows;
    expect(slots.every((s) => s.hour >= 10 && s.hour < 19)).toBe(true);
    expect(slots.some((s) => s.customer_id === eligible[0].id)).toBe(false);
    expect((await db.query<{ n: number }>(`select public.kathai_plan_daily_calls(${morning}) as n`)).rows[0].n).toBe(0);
  });

  it("dispatches due calls only inside the call window", async () => {
    const at = (hour: string) => `date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '${hour}'`;
    expect((await db.query(`select * from public.kathai_claim_due_calls(${at("21 hours")}, 50)`)).rows).toHaveLength(0);
    expect((await db.query(`select * from public.kathai_claim_due_calls(${at("9 hours 59 minutes")}, 50)`)).rows).toHaveLength(0);
    const claimed = (await db.query<{ status: string }>(`select * from public.kathai_claim_due_calls(${at("19 hours")} - interval '1 minute', 50)`)).rows;
    expect(claimed.length).toBeGreaterThan(0);
    expect(claimed.every((c) => c.status === "dispatching")).toBe(true);
  });

  it("records Bolna webhook events idempotently and never moves a completed call backwards", async () => {
    const callId = (await db.query<{ id: string }>("update calls set execution_id = 'exec-1', status = 'queued' where id = (select id from calls where shop_id=$1 limit 1) returning id", [shop])).rows[0].id;
    const event = async (status: string, payload: object = {}) => (await db.query<{ r: { process: boolean; call: { status: string } } | null }>(
      "select public.kathai_bolna_event('exec-1', $1, $2) as r", [status, JSON.stringify(payload)])).rows[0].r;
    expect((await event("call-disconnected"))!.process).toBe(false);
    expect((await event("completed", { retry_count: 1, telephony_data: { recording_url: "https://rec/1.mp3" } }))!.process).toBe(true);
    expect((await event("completed"))!.process).toBe(false);
    expect((await event("in-progress"))!.call.status).toBe("completed");
    expect((await db.query("select status, retry_count, recording_url from calls where id=$1", [callId])).rows[0])
      .toEqual({ status: "completed", retry_count: 1, recording_url: "https://rec/1.mp3" });
    expect((await db.query<{ r: unknown }>("select public.kathai_bolna_event('unknown', 'completed', '{}') as r")).rows[0].r).toBeNull();
  });

  it("isolates test payments and records each captured live payment once at the exact balance", async () => {
    const customerId = crypto.randomUUID();
    await db.query("insert into public.customers (id, shop_id, name, phone) values ($1,$2,'Payment Test','98765 43210')", [customerId, shop]);
    await db.query("insert into public.ledger_entries (shop_id,customer_id,type,amount,source,confirmed_at) values ($1,$2,'udhaar',30.25,'typed',now()),($1,$2,'payment',10.23,'typed',now())", [shop, customerId]);
    const prepare = async (live: boolean, sms = true) => (await db.query<{ link: { id: string; amount_paise: number; sms_requested: boolean; contact: string | null } }>(
      "select public.kathai_prepare_payment_link($1,$2,$3,$4) as link", [shop, customerId, sms, live],
    )).rows[0].link;
    const record = async (id: string, live: boolean, amount: number, suffix: string) => (await db.query<{ recorded: boolean }>(
      "select public.kathai_record_razorpay_payment($1,$2,$3,$4,$5,$6,'upi') as recorded",
      [shop, id, live, "plink_" + suffix, "pay_" + suffix, amount],
    )).rows[0].recorded;

    await db.exec("set role service_role");
    try {
      const test = await prepare(false);
      expect(test).toMatchObject({ amount_paise: 2002, sms_requested: false, contact: null });
      expect(await record(test.id, true, 2002, "Test")).toBe(false);
      expect(await record(test.id, false, 2002, "Test")).toBe(true);
      expect((await db.query("select id from public.ledger_entries where request_id=$1", [test.id])).rows).toHaveLength(0);
      await expect(prepare(true)).rejects.toThrow(/sms_not_allowed/);
      await db.query("select public.kathai_set_consent($1,$2,'sms',true)", [shop, customerId]);
      const live = await prepare(true);
      expect(live).toMatchObject({ amount_paise: 2002, sms_requested: true, contact: "+919876543210" });
      expect((await prepare(true)).id).toBe(live.id);
      expect(await record(live.id, true, 2001, "Live")).toBe(false);
      expect(await record(live.id, true, 2002, "Live")).toBe(true);
      expect(await record(live.id, true, 2002, "Live")).toBe(true);
      expect((await db.query("select amount::float8, pay_type, source from public.ledger_entries where request_id=$1", [live.id])).rows)
        .toEqual([{ amount: 20.02, pay_type: "upi", source: "gateway" }]);
      await expect(prepare(true)).rejects.toThrow(/invalid_payment_balance/);
    } finally {
      await db.exec("reset role");
    }
  });

  it("reserves one physical number across customers and never replays a handled request", async () => {
    const other = crypto.randomUUID(), key = crypto.randomUUID();
    await db.query("insert into customers(id, shop_id, name) values($1,$2,'Other test recipient')", [other, shop]);
    const reserve = async (customer: string, id: string, scheduled: string | null = null) =>
      (await db.query<{ id: string | null }>("select public.kathai_reserve_call($1,$2,'+919000000001',true,$3,$4) as id",
        [shop, customer, id, scheduled])).rows[0].id;
    const id = await reserve(other, key);
    expect(id).toBeTruthy();
    expect(await reserve(verma, crypto.randomUUID())).toBeNull();
    await db.query("update calls set execution_id = 'one-shot' where id = $1", [id]);
    await db.query("update calls set status='scheduled', updated_at=now()-interval '2 minutes' where id=$1", [id]);
    expect(await reserve(verma, crypto.randomUUID())).toBeNull();
    const check = () => db.query("select execution_id from public.kathai_calls_to_check($1)", [shop]);
    expect((await check()).rows).toContainEqual({ execution_id: "one-shot" });
    expect((await check()).rows).not.toContainEqual({ execution_id: "one-shot" });
    await db.query("select public.kathai_bolna_event('one-shot','busy','{}')");
    await db.query("select public.kathai_bolna_event('one-shot','queued','{}')");
    expect((await db.query("select status from calls where id=$1", [id])).rows[0]).toEqual({status: "busy"});
    expect(await reserve(other, key)).toBeNull();
    const scheduled = (await db.query<{id: string}>("insert into calls(shop_id,customer_id,status,source) values($1,$2,'dispatching','scheduler') returning id", [shop, other])).rows[0].id;
    expect(await reserve(other, crypto.randomUUID(), scheduled)).toBe(scheduled);
    expect(await reserve(other, crypto.randomUUID(), scheduled)).toBeNull();
  });

  // runs last: it bumps the shop revision and changes stock, which earlier tests rely on
  it("removes a wrong entry once: keeps it, marks it, puts stock back, bumps the revision, server only", async () => {
    const due = async () => Number((await db.query<{ b: string }>("select balance as b from public.customers where id = $1", [verma])).rows[0].b);
    const dueBefore = await due();
    const entry = (await db.query<{ id: string }>("insert into public.ledger_entries (shop_id, type, customer_id, amount, source, confirmed_at) values ($1, 'udhaar', $2, 100, 'typed', now()) returning id", [shop, verma])).rows[0].id;
    const revision = Number((await db.query<{ revision: string }>("select revision from public.shops where id = $1", [shop])).rows[0].revision);
    await expect(db.query("select public.kathai_void_entry($1, $2, $3, '[]'::jsonb)", [shop, revision + 5, entry])).rejects.toThrow(/stale_state/);
    await db.query("select public.kathai_void_entry($1, $2, $3, $4::jsonb)", [shop, revision, entry, JSON.stringify([{ id: atta, stock: 77 }])]);
    const row = (await db.query<{ voided: boolean; stock: string; revision: string }>("select (select voided_at is not null from public.ledger_entries where id = $2) as voided, (select stock from public.items where id = $3) as stock, (select revision from public.shops where id = $1) as revision", [shop, entry, atta])).rows[0];
    expect(row).toMatchObject({ voided: true, stock: "77.00" });
    expect(Number(row.revision)).toBe(revision + 1);
    expect(await due()).toBe(dueBefore);   // the AI-call balance drops the removed entry at once
    await expect(db.query("select public.kathai_void_entry($1, $2, $3, '[]'::jsonb)", [shop, revision + 1, entry])).rejects.toThrow(/entry_missing/);
    expect((await db.query("select from public.ledger_entries where id = $1", [entry])).rows).toHaveLength(1);   // kept, not deleted
    await db.exec("set role authenticated");
    try {
      await expect(db.query("select public.kathai_void_entry($1, $2, $3, '[]'::jsonb)", [shop, revision + 1, entry])).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });
});
