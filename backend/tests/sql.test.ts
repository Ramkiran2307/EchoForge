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
  for (const file of ["001_init.sql", "002_operations.sql", "003_sample_data.sql"]) {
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

  it("fills a new tester's empty shop with sample data once, and only for the server", async () => {
    const carol = "00000000-0000-4000-8000-000000000003";
    await db.query("insert into auth.users values ($1)", [carol]);
    await db.query("insert into public.shops (owner_user_id) values ($1)", [carol]);
    const counts = async () => (await db.query<{ items: number; customers: number }>(
      "select (select count(*) from items i join shops s on s.id=i.shop_id where s.owner_user_id=$1)::int as items, " +
      "(select count(*) from customers c join shops s on s.id=c.shop_id where s.owner_user_id=$1)::int as customers", [carol])).rows[0];
    expect(await counts()).toEqual({ items: 0, customers: 0 });
    await db.query("select public.kathai_seed_sample($1)", [carol]);
    expect(await counts()).toEqual({ items: 20, customers: 8 });
    await db.query("select public.kathai_seed_sample($1)", [carol]);      // second call must not duplicate
    expect(await counts()).toEqual({ items: 20, customers: 8 });
    await db.exec("set role authenticated");
    try {
      await expect(db.query("select public.kathai_seed_sample($1)", [carol])).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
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
});
