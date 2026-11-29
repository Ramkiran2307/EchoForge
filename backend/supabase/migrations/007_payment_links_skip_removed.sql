-- Payment links must never ask for money from removed ("galat") entries.
-- 005 was applied before that rule existed, so this re-creates the same function with the filter
-- (from 005, unchanged except "create or replace" and "and voided_at is null" in the balance sum).
create or replace function public.kathai_prepare_payment_link(p_shop uuid, p_customer uuid, p_sms boolean, p_live boolean)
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
