-- Removed ("galat") entries must not count toward what the AI call asks for.
-- 008 (Bolna calls) was written before entries could be removed. This re-creates its two
-- balance functions with "voided_at is null" and makes the dues refresh run when an entry is
-- removed, not only when one is added. Everything else is unchanged from 008.

create or replace function public.kathai_refresh_dues(p_shop uuid default null, p_customer uuid default null)
returns void language sql set search_path = '' as $$
  with entries as (
    select e.customer_id, e.created_at, e.id,
      case when e.type = 'payment' then 0 else e.amount end as debit,
      case when e.type = 'payment' then e.amount else 0 end as paid
    from public.ledger_entries e
    where e.customer_id is not null and e.voided_at is null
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
        where e.customer_id = c.id and e.type = 'payment' and e.voided_at is null and e.created_at >= c.last_call_at), 0)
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

-- only a newly recorded payment settles the "customer says they paid" check, not a removal
create or replace function public.kathai_ledger_dues_trigger()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.customer_id is not null then
    perform public.kathai_refresh_dues(null, new.customer_id);
    -- a recorded payment settles the "customer says they paid" check
    if tg_op = 'INSERT' and new.type = 'payment' then
      update public.customers set verify_payment = false where id = new.customer_id;
    end if;
  end if;
  return null;
end $$;

drop trigger if exists kathai_ledger_dues on public.ledger_entries;
create trigger kathai_ledger_dues after insert or update of voided_at on public.ledger_entries
  for each row execute function public.kathai_ledger_dues_trigger();

select public.kathai_refresh_dues();
