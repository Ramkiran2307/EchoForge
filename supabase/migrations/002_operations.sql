create function public.kathai_state(p_shop uuid, p_lexicon boolean default false)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'shop', to_jsonb(s),
    'items', coalesce((select jsonb_agg(i order by i.name) from public.items i where i.shop_id = s.id), '[]'),
    'customers', coalesce((select jsonb_agg(c order by c.name) from public.customers c where c.shop_id = s.id), '[]'),
    'ledger', coalesce((select jsonb_agg(e order by e.created_at, e.id) from public.ledger_entries e where not p_lexicon and e.shop_id = s.id), '[]'),
    'calls', coalesce((select jsonb_agg(k order by k.created_at) from public.calls k where not p_lexicon and k.shop_id = s.id
      and k.created_at >= now() - interval '60 days'), '[]'),
    'outbox', coalesce((select jsonb_agg(o order by o.created_at) from public.outbox o where not p_lexicon and o.shop_id = s.id
      and o.created_at >= now() - interval '60 days'), '[]')
  )
  from public.shops s where s.id = p_shop and not s.deleting
$$;

create function public.kathai_rate_limit(p_shop uuid)
returns boolean language plpgsql set search_path = '' as $$
declare
  current_minute timestamptz := date_trunc('minute', clock_timestamp());
  current_count integer;
begin
  insert into public.kathai_rate_limits as limit_row (shop_id, minute, requests) values (p_shop, current_minute, 1)
  on conflict (shop_id) do update set
    requests = case when limit_row.minute < current_minute then 1 else least(limit_row.requests + 1, 61) end,
    minute = greatest(limit_row.minute, current_minute)
  returning requests into current_count;
  return current_count <= 60;
end $$;

create function public.kathai_commit_entry(p_shop uuid, p_revision bigint, p_request uuid, p_plan jsonb, p_meta jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  shop public.shops;
  result public.ledger_entries;
  new_customer jsonb := p_plan->'customer';
  entry jsonb := p_plan->'entry';
  target_customer uuid := (entry->>'customerId')::uuid;
  update_row jsonb;
begin
  select * into shop from public.shops where id = p_shop and not deleting for update;
  if not found then raise exception using errcode = 'P0002', message = 'shop_missing'; end if;

  if p_meta->'confirmed' is distinct from 'true'::jsonb then
    raise exception using errcode = '22023', message = 'confirmation_required';
  end if;

  select * into result from public.ledger_entries where shop_id = p_shop and request_id = p_request;
  if found then return to_jsonb(result); end if;

  if shop.revision <> p_revision then
    raise exception using errcode = '40001', message = 'stale_state';
  end if;

  if new_customer is not null then
    insert into public.customers (shop_id, name, short_name, phone, area, language, aliases, consent_call, consent_whatsapp)
    values (p_shop, new_customer->>'name', new_customer->>'short', new_customer->>'phone', new_customer->>'area',
      new_customer->>'lang', array(select jsonb_array_elements_text(new_customer->'aliases')),
      (new_customer->'consent'->>'call')::boolean, (new_customer->'consent'->>'whatsapp')::boolean)
    returning id into target_customer;
  end if;

  for update_row in select jsonb_array_elements(p_plan->'itemUpdates') loop
    update public.items set
      stock = coalesce((update_row->>'stock')::numeric, stock),
      sell_price = coalesce((update_row->>'sell')::numeric, sell_price)
    where shop_id = p_shop and id = (update_row->>'id')::uuid;
    if not found then raise exception using errcode = 'P0002', message = 'item_missing'; end if;
  end loop;

  insert into public.ledger_entries (shop_id, request_id, type, customer_id, pay_type, amount, lines, old_price,
    spoken_text, clip_id, source, llm_json, confidence, confirmed_at)
  values (p_shop, p_request, entry->>'type', target_customer, entry->>'payType', (entry->>'amount')::numeric,
    entry->'items', (entry->>'old')::numeric, p_meta->>'spoken_text', (p_meta->>'clip_id')::uuid,
    p_meta->>'source', p_meta->'llm_json', (p_meta->>'confidence')::numeric, now())
  returning * into result;
  if target_customer is not null and p_meta->>'receipt_text' is not null and exists (
    select 1 from public.customers where id = target_customer and shop_id = p_shop and consent_whatsapp
      and not ('wrong' = any(flags))
  ) then
    insert into public.outbox (shop_id, customer_id, kind, body)
    values (p_shop, target_customer, 'voice receipt', p_meta->>'receipt_text');
  end if;
  update public.shops set revision = revision + 1 where id = p_shop;
  return to_jsonb(result);
end $$;

create function public.kathai_record_clip(p_shop uuid, p_id uuid, p_path text, p_seconds numeric, p_transcript text,
  p_language text, p_request text) returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.shops where id = p_shop and not deleting for update;
  if not found then raise exception using errcode = 'P0002', message = 'shop_missing'; end if;
  insert into public.voice_clips (id, shop_id, storage_path, seconds, transcript, language_code, stt_request_id)
  values (p_id, p_shop, p_path, p_seconds, p_transcript, p_language, p_request);
end $$;

create function public.kathai_record_call(p_shop uuid, p_revision bigint, p_customer uuid, p_timezone text, p_call jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  shop public.shops;
  customer public.customers;
  result public.calls;
  n_calls int;
  local_hour integer := extract(hour from clock_timestamp() at time zone p_timezone);
  starts integer;
  ends integer;
  weekly_max integer;
begin
  select * into shop from public.shops where id = p_shop and not deleting for update;
  if not found then raise exception using errcode = 'P0002', message = 'shop_missing'; end if;
  if shop.revision <> p_revision then raise exception using errcode = '40001', message = 'stale_state'; end if;

  select * into customer from public.customers where id = p_customer and shop_id = p_shop;
  if not found or not customer.consent_call or 'wrong' = any(customer.flags) or coalesce(customer.phone, '') = '' then
    raise exception using errcode = '22023', message = 'call_not_allowed';
  end if;

  starts := coalesce((shop.settings->>'callStart')::integer, 8);
  ends := coalesce((shop.settings->>'callEnd')::integer, 19);
  weekly_max := coalesce((shop.settings->>'maxCallsPerWeek')::integer, 2);
  if local_hour < starts or local_hour >= ends then
    raise exception using errcode = '22023', message = 'outside_call_hours';
  end if;
  select count(*) into n_calls from public.calls where shop_id = p_shop and customer_id = p_customer
    and outcome <> 'queued' and created_at > now() - interval '7 days';
  if n_calls >= weekly_max then raise exception using errcode = '22023', message = 'weekly_call_limit'; end if;

  insert into public.calls (shop_id, customer_id, outcome, summary, promise_date, transcript)
  values (p_shop, p_customer, p_call->>'outcome', p_call->>'summary', (p_call->>'promiseDate')::date, p_call->'transcript')
  returning * into result;

  if p_call->>'outcome' = 'stop' then
    update public.customers set consent_call = false where id = p_customer and shop_id = p_shop;
  elsif p_call->>'outcome' = 'wrong' then
    update public.customers set flags = array_append(flags, 'wrong') where id = p_customer and shop_id = p_shop;
  elsif p_call->>'outcome' = 'dispute' and not ('dispute' = any(customer.flags)) then
    update public.customers set flags = array_append(flags, 'dispute') where id = p_customer and shop_id = p_shop;
  end if;

  if customer.consent_whatsapp and p_call->>'upiLink' is not null then
    insert into public.outbox (shop_id, customer_id, kind, body) values (p_shop, p_customer, 'UPI link', p_call->>'upiLink');
  end if;

  update public.shops set revision = revision + 1 where id = p_shop;
  return to_jsonb(result);
end $$;

create function public.kathai_record_outbox(p_shop uuid, p_customer uuid, p_kind text, p_body text)
returns jsonb language plpgsql set search_path = '' as $$
declare result public.outbox;
begin
  perform 1 from public.shops where id = p_shop and not deleting for update;
  if not found then raise exception using errcode = 'P0002', message = 'shop_missing'; end if;
  if not exists (select 1 from public.customers where shop_id = p_shop and id = p_customer and consent_whatsapp and not ('wrong' = any(flags))) then
    raise exception using errcode = '22023', message = 'whatsapp_not_allowed';
  end if;
  insert into public.outbox (shop_id, customer_id, kind, body) values (p_shop, p_customer, p_kind, p_body) returning * into result;
  return to_jsonb(result);
end $$;

create function public.kathai_patch_shop(p_shop uuid, p_patch jsonb)
returns void language sql set search_path = '' as $$
  update public.shops set name = coalesce(p_patch->>'name', name), owner_name = coalesce(p_patch->>'owner', owner_name),
    area = coalesce(p_patch->>'area', area), upi_id = coalesce(p_patch->>'upi', upi_id),
    settings = settings || coalesce(p_patch->'settings', '{}'::jsonb), revision = revision + 1
  where id = p_shop and not deleting
$$;

create function public.kathai_set_consent(p_shop uuid, p_customer uuid, p_channel text, p_allowed boolean)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.shops where id = p_shop and not deleting for update;
  if not found then return false; end if;
  update public.customers set
    consent_call = case when p_channel = 'call' then p_allowed else consent_call end,
    consent_whatsapp = case when p_channel = 'whatsapp' then p_allowed else consent_whatsapp end
  where id = p_customer and shop_id = p_shop;
  if not found then return false; end if;
  update public.shops set revision = revision + 1 where id = p_shop;
  return true;
end $$;

revoke all on function public.kathai_state(uuid,boolean),
  public.kathai_rate_limit(uuid), public.kathai_commit_entry(uuid,bigint,uuid,jsonb,jsonb),
  public.kathai_record_clip(uuid,uuid,text,numeric,text,text,text), public.kathai_record_call(uuid,bigint,uuid,text,jsonb),
  public.kathai_record_outbox(uuid,uuid,text,text), public.kathai_patch_shop(uuid,jsonb),
  public.kathai_set_consent(uuid,uuid,text,boolean)
from public, anon, authenticated;
grant execute on function public.kathai_state(uuid,boolean),
  public.kathai_rate_limit(uuid), public.kathai_commit_entry(uuid,bigint,uuid,jsonb,jsonb),
  public.kathai_record_clip(uuid,uuid,text,numeric,text,text,text), public.kathai_record_call(uuid,bigint,uuid,text,jsonb),
  public.kathai_record_outbox(uuid,uuid,text,text), public.kathai_patch_shop(uuid,jsonb),
  public.kathai_set_consent(uuid,uuid,text,boolean)
to service_role;
