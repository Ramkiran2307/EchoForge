-- Removed ("galat") entries never count toward the balance a payment link asks for (see 006).
alter table public.ledger_entries add column if not exists voided_at timestamptz;

alter table public.customers add column consent_sms boolean not null default false;

alter table public.ledger_entries drop constraint ledger_entries_source_check;
alter table public.ledger_entries add check (source in ('voice', 'typed', 'seed', 'seed-adjust', 'gateway'));

create table public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  customer_id uuid not null,
  amount_paise bigint not null check (amount_paise between 100 and 999999999999),
  live_mode boolean not null,
  sms_requested boolean not null,
  expires_at timestamptz not null,
  provider_link_id text unique,
  short_url text,
  provider_payment_id text unique,
  paid_at timestamptz,
  foreign key (shop_id, customer_id) references public.customers (shop_id, id),
  check (live_mode or not sms_requested)
);

create index payment_requests_customer_idx
  on public.payment_requests (shop_id, customer_id, live_mode, expires_at desc) where paid_at is null;

alter table public.payment_requests enable row level security;
revoke all on public.payment_requests from public, anon, authenticated;
grant select, insert, update on public.payment_requests to service_role;

create or replace function public.kathai_set_consent(p_shop uuid, p_customer uuid, p_channel text, p_allowed boolean)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.shops where id = p_shop and not deleting for update;
  if not found then return false; end if;
  update public.customers set
    consent_call = case when p_channel = 'call' then p_allowed else consent_call end,
    consent_whatsapp = case when p_channel = 'whatsapp' then p_allowed else consent_whatsapp end,
    consent_sms = case when p_channel = 'sms' then p_allowed else consent_sms end
  where id = p_customer and shop_id = p_shop;
  if not found then return false; end if;
  update public.shops set revision = revision + 1 where id = p_shop;
  return true;
end $$;

create function public.kathai_prepare_payment_link(p_shop uuid, p_customer uuid, p_sms boolean, p_live boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare
  customer public.customers;
  payment public.payment_requests;
  due_paise numeric;
  contact text;
begin
  -- Serialize link creation with ledger updates and consent changes.
  perform 1 from public.shops where id = p_shop and not deleting for update;
  if not found then raise exception using message = 'shop_missing'; end if;
  select * into customer from public.customers where shop_id = p_shop and id = p_customer;
  if not found then raise exception using message = 'customer_not_found'; end if;

  if p_live and customer.consent_sms and not ('wrong' = any(customer.flags)) then
    contact := regexp_replace(customer.phone, '[[:space:]().-]', '', 'g');
    if contact ~ '^[6-9][0-9]{9}$' then contact := '+91' || contact;
    elsif contact ~ '^91[6-9][0-9]{9}$' then contact := '+' || contact;
    elsif contact !~ '^\+91[6-9][0-9]{9}$' then contact := null;
    end if;
  end if;
  if p_live and p_sms and contact is null then raise exception using message = 'sms_not_allowed'; end if;

  select coalesce(sum(case
    when type = 'payment' then -amount
    when type = 'udhaar' or (type = 'sale' and pay_type = 'udhaar') then amount
    else 0
  end), 0) * 100 into due_paise
  from public.ledger_entries where shop_id = p_shop and customer_id = p_customer and voided_at is null;

  if due_paise not between 100 and 999999999999 then raise exception using message = 'invalid_payment_balance'; end if;
  select * into payment from public.payment_requests
  where shop_id = p_shop and customer_id = p_customer and live_mode = p_live
    and paid_at is null and expires_at > now()
  order by expires_at desc limit 1;

  if found then
    if payment.amount_paise <> due_paise then raise exception using message = 'payment_balance_changed'; end if;
  else
    insert into public.payment_requests (shop_id, customer_id, amount_paise, live_mode, sms_requested, expires_at)
    values (p_shop, p_customer, due_paise, p_live, p_live and p_sms, date_trunc('second', now()) + interval '1 day')
    returning * into payment;
  end if;

  return to_jsonb(payment) || jsonb_build_object('contact', case when payment.sms_requested then contact end);
end $$;

create function public.kathai_record_razorpay_payment(
  p_shop uuid, p_request uuid, p_live boolean, p_link text, p_payment text, p_amount bigint, p_method text
)
returns boolean language plpgsql set search_path = '' as $$
declare payment public.payment_requests;
begin
  perform 1 from public.shops where id = p_shop and not deleting for update;
  if not found then return false; end if;
  select * into payment from public.payment_requests
    where id = p_request and shop_id = p_shop and live_mode = p_live for update;
  if not found or payment.amount_paise <> p_amount
    or (payment.provider_link_id is not null and payment.provider_link_id <> p_link) then return false; end if;
  if payment.paid_at is not null then return payment.provider_payment_id = p_payment; end if;

  update public.payment_requests
    set paid_at = now(), provider_link_id = p_link, provider_payment_id = p_payment where id = p_request;
  if p_live then
    insert into public.ledger_entries
      (shop_id, request_id, type, customer_id, amount, pay_type, source, spoken_text, confirmed_at)
    values (p_shop, p_request, 'payment', payment.customer_id, p_amount::numeric / 100,
      case when p_method = 'upi' then 'upi' end, 'gateway', 'Razorpay payment', now());
    update public.shops set revision = revision + 1 where id = p_shop;
  end if;
  return true;
end $$;

revoke all on function public.kathai_prepare_payment_link(uuid,uuid,boolean,boolean),
  public.kathai_record_razorpay_payment(uuid,uuid,boolean,text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.kathai_prepare_payment_link(uuid,uuid,boolean,boolean),
  public.kathai_record_razorpay_payment(uuid,uuid,boolean,text,text,bigint,text) to service_role;
