-- "Galat entry": a wrong entry is marked removed instead of deleted, so the khata history stays
-- honest (it is shown crossed out) while every balance, total and score skips it.
alter table public.ledger_entries add column if not exists voided_at timestamptz;

create or replace function public.kathai_void_entry(p_shop uuid, p_revision bigint, p_entry uuid, p_item_updates jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  shop public.shops;
  result public.ledger_entries;
  update_row jsonb;
begin
  select * into shop from public.shops where id = p_shop and not deleting for update;
  if not found then raise exception using errcode = 'P0002', message = 'shop_missing'; end if;
  if shop.revision <> p_revision then raise exception using errcode = '40001', message = 'stale_state'; end if;

  update public.ledger_entries set voided_at = now()
  where shop_id = p_shop and id = p_entry and voided_at is null and type <> 'customer'
  returning * into result;
  if not found then raise exception using errcode = 'P0002', message = 'entry_missing'; end if;

  -- put back what the entry changed: stock for bills and stock-in, the old price for a price change
  for update_row in select jsonb_array_elements(coalesce(p_item_updates, '[]'::jsonb)) loop
    update public.items set
      stock = coalesce((update_row->>'stock')::numeric, stock),
      sell_price = coalesce((update_row->>'sell')::numeric, sell_price)
    where shop_id = p_shop and id = (update_row->>'id')::uuid;
  end loop;

  update public.shops set revision = revision + 1 where id = p_shop;
  return to_jsonb(result);
end
$fn$;

revoke all on function public.kathai_void_entry(uuid, bigint, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.kathai_void_entry(uuid, bigint, uuid, jsonb) to service_role;
