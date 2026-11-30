-- A reservation commits before the Edge Function contacts Bolna.
alter table public.calls add column if not exists request_id uuid,
  add column if not exists dial_target bigint;
create unique index if not exists kathai_call_request on public.calls(shop_id, request_id)
  where request_id is not null;
create index if not exists kathai_calls_target on public.calls(dial_target) where dial_target is not null;

create or replace function public.kathai_reserve_call(
  p_shop uuid, p_customer uuid, p_recipient text, p_test boolean, p_request uuid, p_scheduled uuid
) returns uuid language plpgsql set search_path = '' as $$
declare
  target bigint := pg_catalog.hashtextextended(p_recipient, 0);
  reserved uuid;
begin
  -- Serialize starts for both the physical phone (also used by all test shops)
  -- and the customer, even if the owner has just changed their phone number.
  perform pg_advisory_xact_lock(target);
  perform 1 from public.customers where id = p_customer and shop_id = p_shop for update;
  if not found then return null; end if;
  if p_scheduled is not null then
    perform 1 from public.calls where id = p_scheduled and shop_id = p_shop and customer_id = p_customer
      and execution_id is null and status in ('dispatching','scheduled') for update;
    if not found then return null; end if;
  end if;
  if exists (select from public.calls where
      (dial_target = target or (shop_id = p_shop and customer_id = p_customer)
       or (p_test and test_mode and dial_target is null))
      and (status in ('queued','initiated','ringing','in-progress','rescheduled','call-disconnected','start-unknown')
           or (status = 'scheduled' and execution_id is not null))
      and source <> 'simulated') then
    if p_scheduled is not null then
      update public.calls set status = 'skipped', error = 'call_already_active', updated_at = now() where id = p_scheduled;
    end if;
    return null;
  end if;
  if p_scheduled is null then
    insert into public.calls(shop_id, customer_id, status, source, attempt, test_mode, request_id, dial_target, retry_plan)
      values(p_shop, p_customer, 'queued', 'manual', 1, p_test, p_request, target, 'none')
      on conflict (shop_id, request_id) where request_id is not null do nothing returning id into reserved;
  else
    update public.calls set status = 'queued', test_mode = p_test, dial_target = target, updated_at = now()
      where id = p_scheduled returning id into reserved;
  end if;
  return reserved;
end $$;
revoke all on function public.kathai_reserve_call(uuid,uuid,text,boolean,uuid,uuid) from public, anon, authenticated;
grant execute on function public.kathai_reserve_call(uuid,uuid,text,boolean,uuid,uuid) to service_role;

create or replace function public.kathai_bolna_event(p_execution text, p_status text, p_payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  call public.calls;
  claim boolean := false;
begin
  select * into call from public.calls where execution_id = p_execution for update;
  if not found then return null; end if;
  -- New one-shot calls keep their terminal outcome if Bolna repeats or reorders events.
  if call.retry_plan = 'none' and call.status in
    ('no-answer','busy','failed','error','canceled','stopped','balance-low') then
    return jsonb_build_object('call', to_jsonb(call), 'process', false);
  end if;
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
    select id from public.calls where status = 'scheduled' and execution_id is null and scheduled_for <= p_now
    order by scheduled_for limit p_limit for update skip locked
  )
  returning k.*;
end $$;

-- Recover missed status webhooks without submitting another call. Lease a small
-- group per shop so multiple open browser tabs do not poll the same execution.
alter table public.calls add column if not exists status_checked_at timestamptz;
create or replace function public.kathai_calls_to_check(p_shop uuid)
returns table(execution_id text, status text) language sql set search_path = '' as $$
  with candidates as (
    select k.id from public.calls k where k.shop_id = p_shop and k.execution_id is not null
      and k.status in ('scheduled','queued','initiated','ringing','in-progress','rescheduled','call-disconnected')
      and greatest(k.updated_at, k.status_checked_at) < now() - interval '1 minute'
    order by k.status_checked_at nulls first, (k.status <> 'scheduled') desc, k.created_at desc
    limit 3 for update skip locked
  )
  update public.calls k set status_checked_at = now() from candidates c where k.id = c.id
  returning k.execution_id, k.status;
$$;
revoke all on function public.kathai_calls_to_check(uuid) from public, anon, authenticated;
grant execute on function public.kathai_calls_to_check(uuid) to service_role;
