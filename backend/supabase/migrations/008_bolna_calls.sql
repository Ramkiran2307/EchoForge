-- Bolna AI collection calls: live call records, customer dues, owner alerts, request logs,
-- and the daily scheduler. Edge Functions start-call and bolna-webhook are the only code
-- that talks to Bolna; the browser never sees the Bolna API key.

/* ---------------------------------------------------------------- customers */
alter table public.customers
  add column if not exists balance numeric(12,2) not null default 0,
  add column if not exists oldest_due_date date,
  add column if not exists last_promise_date date,
  add column if not exists last_promise_amount numeric(12,2),
  add column if not exists last_call_at timestamptz,
  add column if not exists opted_out boolean not null default false,
  add column if not exists open_dispute boolean not null default false,
  add column if not exists verify_payment boolean not null default false;
-- phone stays as entered (10-digit Indian numbers today); start-call converts it to E.164 (+91...).
-- language stays free text; start-call maps it to telugu / hindi / english / hinglish.
comment on column public.customers.phone is 'Entered number; start-call sends it to Bolna in E.164 (e.g. +919876543210).';
comment on column public.customers.verify_payment is 'Customer said on a call that they paid. The owner must check; it is never marked paid automatically.';

/* -------------------------------------------------------------------- calls */
-- One row per Bolna execution (Bolna's own retries reuse the same execution id).
-- Older simulated calls keep working: they are status 'completed', source 'simulated'.
alter table public.calls
  add column if not exists execution_id text unique,
  add column if not exists status text not null default 'queued',
  add column if not exists result jsonb,
  add column if not exists attempt integer not null default 1,
  add column if not exists source text not null default 'simulated',
  add column if not exists scheduled_for timestamptz,
  add column if not exists dispatched_at timestamptz,
  add column if not exists processed_at timestamptz,
  add column if not exists retry_plan text,
  add column if not exists retry_count integer not null default 0,
  add column if not exists test_mode boolean not null default false,
  add column if not exists recording_url text,
  add column if not exists error text,
  add column if not exists updated_at timestamptz not null default now();
alter table public.calls alter column outcome set default 'queued';
alter table public.calls alter column summary set default '';
update public.calls set status = 'completed' where source = 'simulated' and status = 'queued';
-- The older simulated-call function inserts finished calls without a status; keep them out of the live queue.
create or replace function public.kathai_calls_simulated_status()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.source = 'simulated' and new.execution_id is null then new.status := 'completed'; end if;
  return new;
end $$;
drop trigger if exists kathai_calls_simulated on public.calls;
create trigger kathai_calls_simulated before insert on public.calls
  for each row execute function public.kathai_calls_simulated_status();
create index if not exists kathai_calls_due on public.calls (status, scheduled_for) where status = 'scheduled';
create index if not exists kathai_calls_execution on public.calls (execution_id);

/* ------------------------------------------------------------ owner alerts */
create table if not exists public.owner_notifications (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  customer_id uuid,
  call_id uuid references public.calls on delete set null,
  kind text not null check (kind in ('call_summary', 'verify_payment', 'not_reachable', 'dispute', 'opt_out', 'bolna_problem')),
  title text not null,
  body text not null,
  flags text[] not null default '{}',
  audio_path text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (shop_id, customer_id) references public.customers (shop_id, id) on delete cascade
);
create index if not exists kathai_notifications_recent on public.owner_notifications (shop_id, created_at desc);

/* ----------------------------------------------------- Bolna request log */
-- Every request to and response from Bolna, and every webhook. Never contains the API key.
create table if not exists public.bolna_logs (
  id bigint generated always as identity primary key,
  shop_id uuid references public.shops on delete cascade,
  call_id uuid references public.calls on delete set null,
  execution_id text,
  direction text not null check (direction in ('request', 'response', 'webhook', 'error')),
  endpoint text,
  http_status integer,
  body jsonb,
  created_at timestamptz not null default now()
);
create index if not exists kathai_bolna_logs_recent on public.bolna_logs (created_at desc);

alter table public.owner_notifications enable row level security;
alter table public.bolna_logs enable row level security;
revoke all on public.owner_notifications, public.bolna_logs from anon, authenticated;
grant select on public.owner_notifications to authenticated;
drop policy if exists shop_owner_read on public.owner_notifications;
create policy shop_owner_read on public.owner_notifications for select to authenticated
  using (shop_id in (select id from public.shops where owner_user_id = (select auth.uid())));
grant select, insert, update, delete on public.owner_notifications, public.bolna_logs to service_role;
grant usage on sequence public.bolna_logs_id_seq to service_role;

/* --------------------------------------------- dues: balance + oldest unpaid */
-- Same rules as lib/ledger.ts: udhaar and udhaar sales add, payments subtract, and the
-- oldest unpaid entry is found first-in-first-out.
create or replace function public.kathai_refresh_dues(p_shop uuid default null, p_customer uuid default null)
returns void language sql set search_path = '' as $$
  with entries as (
    select e.customer_id, e.created_at, e.id,
      case when e.type = 'payment' then 0 else e.amount end as debit,
      case when e.type = 'payment' then e.amount else 0 end as paid
    from public.ledger_entries e
    where e.customer_id is not null
      and (e.type in ('udhaar', 'payment') or (e.type = 'sale' and e.pay_type = 'udhaar'))
      and (p_shop is null or e.shop_id = p_shop) and (p_customer is null or e.customer_id = p_customer)
  ), totals as (
    select customer_id, sum(debit) - sum(paid) as balance, sum(paid) as paid from entries group by customer_id
  ), running as (
    select customer_id, created_at,
      sum(debit) over (partition by customer_id order by created_at, id rows unbounded preceding) as cumulative
    from entries where debit > 0
  ), oldest as (
    select r.customer_id, min(r.created_at) as oldest
    from running r join totals t using (customer_id) where r.cumulative > t.paid group by r.customer_id
  )
  update public.customers c
  set balance = coalesce(t.balance, 0),
      oldest_due_date = case when coalesce(t.balance, 0) > 0 then (o.oldest at time zone 'Asia/Kolkata')::date end
  from public.customers x
  left join totals t on t.customer_id = x.id
  left join oldest o on o.customer_id = x.id
  where c.id = x.id and (p_shop is null or x.shop_id = p_shop) and (p_customer is null or x.id = p_customer);
$$;

create or replace function public.kathai_ledger_dues_trigger()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.customer_id is not null then
    perform public.kathai_refresh_dues(null, new.customer_id);
    -- a recorded payment settles the "customer says they paid" check
    if new.type = 'payment' then
      update public.customers set verify_payment = false where id = new.customer_id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists kathai_ledger_dues on public.ledger_entries;
create trigger kathai_ledger_dues after insert on public.ledger_entries
  for each row execute function public.kathai_ledger_dues_trigger();
select public.kathai_refresh_dues();

/* ------------------------------------------------------- call window (IST) */
create or replace function public.kathai_in_call_window(p_at timestamptz default now())
returns boolean language sql stable set search_path = '' as $$
  select (p_at at time zone 'Asia/Kolkata')::time >= time '10:00' and (p_at at time zone 'Asia/Kolkata')::time < time '19:00';
$$;

/* --------------------------------------------------------- daily planning */
-- Picks customers who need a reminder today and spreads their calls across 10:00-19:00 IST.
create or replace function public.kathai_plan_daily_calls(p_now timestamptz default now())
returns integer language plpgsql set search_path = '' as $$
declare
  today date := (p_now at time zone 'Asia/Kolkata')::date;
  window_start timestamptz;
  window_end timestamptz;
  span interval;
  n integer;
  planned integer := 0;
  rec record;
begin
  perform public.kathai_refresh_dues();
  window_start := (today + time '10:00') at time zone 'Asia/Kolkata';
  window_end := (today + time '19:00') at time zone 'Asia/Kolkata' - interval '10 minutes';
  if p_now > window_start then window_start := p_now + interval '2 minutes'; end if;
  if window_start >= window_end then return 0; end if;   -- too late today; tomorrow's run picks them up

  create temporary table kathai_due on commit drop as
  select c.id, c.shop_id, row_number() over (order by c.oldest_due_date, c.balance desc, c.id) as slot
  from public.customers c
  join public.shops s on s.id = c.shop_id and not s.deleting
  where c.balance > 0
    and c.oldest_due_date <= today - 30
    and not c.opted_out and not c.open_dispute
    and c.consent_call and coalesce(c.phone, '') <> '' and not ('wrong' = any(c.flags))
    and (
      c.last_call_at is null or c.last_call_at < p_now - interval '10 days'
      or (c.last_promise_date = today - 1 and coalesce((
        select sum(e.amount) from public.ledger_entries e
        where e.customer_id = c.id and e.type = 'payment' and e.created_at >= c.last_call_at), 0)
        < coalesce(c.last_promise_amount, c.balance))
    )
    and not exists (
      select from public.calls k where k.customer_id = c.id
        and k.status in ('scheduled', 'dispatching', 'queued', 'initiated', 'ringing', 'in-progress', 'rescheduled', 'call-disconnected')
    );

  select count(*) into n from kathai_due;
  if n = 0 then return 0; end if;
  span := (window_end - window_start) / n;
  for rec in select * from kathai_due order by slot loop
    insert into public.calls (shop_id, customer_id, status, outcome, summary, source, attempt, scheduled_for)
    values (rec.shop_id, rec.id, 'scheduled', 'queued', '', 'scheduler', 1, window_start + span * (rec.slot - 1) + span / 2);
    planned := planned + 1;
  end loop;
  return planned;
end $$;

/* --------------------------------------------------------- dispatching */
-- Claims scheduled calls whose time has come, only inside 10:00-19:00 IST.
create or replace function public.kathai_claim_due_calls(p_now timestamptz default now(), p_limit integer default 10)
returns setof public.calls language plpgsql set search_path = '' as $$
begin
  -- a dispatch that never reached start-call is marked failed after 30 minutes
  update public.calls set status = 'failed', error = 'dispatch_timeout', updated_at = p_now
  where status = 'dispatching' and execution_id is null and dispatched_at < p_now - interval '30 minutes';
  if not public.kathai_in_call_window(p_now) then return; end if;
  return query
  update public.calls k set status = 'dispatching', dispatched_at = p_now, updated_at = p_now
  where k.id in (
    select id from public.calls where status = 'scheduled' and scheduled_for <= p_now
    order by scheduled_for limit p_limit for update skip locked
  )
  returning k.*;
end $$;

-- Sends each claimed call to the start-call Edge Function through pg_net.
-- Needs two Vault secrets: kathai_project_url and kathai_internal_token (see BACKEND.md).
create or replace function public.kathai_dispatch_due_calls()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  call public.calls;
  sent integer := 0;
  base_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'kathai_project_url');
  token text := (select decrypted_secret from vault.decrypted_secrets where name = 'kathai_internal_token');
begin
  if base_url is null or token is null then
    raise warning 'KathAI dispatcher: Vault secrets kathai_project_url / kathai_internal_token are missing';
    return 0;
  end if;
  for call in select * from public.kathai_claim_due_calls(now(), 10) loop
    perform net.http_post(
      url := base_url || '/functions/v1/start-call',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-kathai-internal', token),
      body := jsonb_build_object('call_id', call.id, 'customer_id', call.customer_id),
      timeout_milliseconds := 20000
    );
    sent := sent + 1;
  end loop;
  return sent;
end $$;

/* ------------------------------------------------------- webhook events */
-- Records a Bolna status update. Returns the call and whether this request should run
-- the one-time completion work (only the first 'completed' event claims it).
create or replace function public.kathai_bolna_event(p_execution text, p_status text, p_payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  call public.calls;
  claim boolean := false;
begin
  select * into call from public.calls where execution_id = p_execution for update;
  if not found then return null; end if;
  -- once completed, later or out-of-order events never move the status back
  if call.status <> 'completed' then
    update public.calls set
      status = p_status,
      retry_count = greatest(retry_count, coalesce((p_payload->>'retry_count')::integer, 0)),
      recording_url = coalesce(p_payload->'telephony_data'->>'recording_url', recording_url),
      updated_at = now()
    where id = call.id returning * into call;
  end if;
  if p_status = 'completed' and call.processed_at is null then
    update public.calls set processed_at = now() where id = call.id returning * into call;
    claim := true;
  end if;
  return jsonb_build_object('call', to_jsonb(call), 'process', claim);
end $$;

revoke execute on function public.kathai_refresh_dues(uuid, uuid), public.kathai_plan_daily_calls(timestamptz),
  public.kathai_claim_due_calls(timestamptz, integer), public.kathai_dispatch_due_calls(),
  public.kathai_bolna_event(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.kathai_refresh_dues(uuid, uuid), public.kathai_plan_daily_calls(timestamptz),
  public.kathai_claim_due_calls(timestamptz, integer), public.kathai_dispatch_due_calls(),
  public.kathai_bolna_event(text, text, jsonb), public.kathai_in_call_window(timestamptz) to service_role;

/* ------------------------------------------------ realtime + pg_cron */
-- The Calls screen updates live when a call row or owner alert changes.
do $$
begin
  if exists (select from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'calls') then
      alter publication supabase_realtime add table public.calls;
    end if;
    if not exists (select from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'owner_notifications') then
      alter publication supabase_realtime add table public.owner_notifications;
    end if;
  end if;
end $$;

-- 10:00 IST = 04:30 UTC: plan the day. Every 5 minutes: dispatch calls that are due.
-- Skipped where pg_cron / pg_net are not available (local tests).
do $$
begin
  if exists (select from pg_available_extensions where name = 'pg_cron')
     and exists (select from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;
    perform cron.schedule('kathai-plan-daily-calls', '30 4 * * *', 'select public.kathai_plan_daily_calls()');
    perform cron.schedule('kathai-dispatch-calls', '*/5 * * * *', 'select public.kathai_dispatch_due_calls()');
  end if;
end $$;
