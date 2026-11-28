create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'My Shop',
  owner_name text,
  area text,
  upi_id text,
  settings jsonb not null default '{}'::jsonb,
  revision bigint not null default 0,
  deleting boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  slug text not null,
  name text not null,
  unit text not null check (unit in ('kg', 'pc')),
  sell_price numeric(10,2) not null check (sell_price >= 0),
  buy_price numeric(10,2) not null check (buy_price >= 0),
  stock numeric(12,2) not null default 0,
  pack_size integer check (pack_size > 0),
  is_daily boolean not null default false,
  last_sold_days integer,
  aliases text[] not null default '{}',
  unique (shop_id, slug),
  unique (shop_id, id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  name text not null,
  short_name text,
  phone text,
  area text,
  language text,
  consent_call boolean not null default false,
  consent_whatsapp boolean not null default false,
  flags text[] not null default '{}',
  aliases text[] not null default '{}',
  seeded_late boolean not null default false,
  created_at timestamptz not null default now(),
  unique (shop_id, id)
);

create table public.voice_clips (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  storage_path text not null unique,
  seconds numeric(5,2) not null check (seconds > 0 and seconds <= 30),
  transcript text,
  language_code text,
  stt_request_id text,
  created_at timestamptz not null default now(),
  unique (shop_id, id)
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  request_id uuid not null default gen_random_uuid(),
  type text not null check (type in ('sale', 'udhaar', 'payment', 'stock', 'price', 'customer')),
  customer_id uuid,
  pay_type text check (pay_type in ('cash', 'upi', 'udhaar')),
  amount numeric(12,2) not null default 0 check (amount >= 0),
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'),
  old_price numeric(10,2),
  spoken_text text,
  clip_id uuid,
  source text not null check (source in ('voice', 'typed', 'seed', 'seed-adjust')),
  llm_json jsonb,
  confidence numeric(3,2) check (confidence between 0 and 1),
  confirmed_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (shop_id, request_id),
  foreign key (shop_id, customer_id) references public.customers (shop_id, id),
  foreign key (shop_id, clip_id) references public.voice_clips (shop_id, id),
  check (type not in ('customer', 'udhaar', 'payment') or customer_id is not null),
  check (type <> 'sale' or pay_type <> 'udhaar' or customer_id is not null)
);

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  customer_id uuid not null,
  outcome text not null,
  summary text not null,
  promise_date date,
  transcript jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (shop_id, customer_id) references public.customers (shop_id, id)
);

create table public.outbox (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  customer_id uuid not null,
  kind text not null,
  body text not null,
  status text not null default 'simulated' check (status = 'simulated'),
  created_at timestamptz not null default now(),
  foreign key (shop_id, customer_id) references public.customers (shop_id, id)
);

create table public.kathai_rate_limits (
  shop_id uuid primary key references public.shops on delete cascade,
  minute timestamptz not null,
  requests integer not null
);

create index kathai_ledger_recent on public.ledger_entries (shop_id, created_at);
create index kathai_calls_customer_recent on public.calls (shop_id, customer_id, created_at);
create index kathai_outbox_recent on public.outbox (shop_id, created_at);

alter table public.shops enable row level security;
alter table public.kathai_rate_limits enable row level security;
revoke all on public.shops, public.kathai_rate_limits from anon, authenticated;
grant select on public.shops to authenticated;
create policy shop_owner_read on public.shops for select to authenticated using (owner_user_id = (select auth.uid()));

do $$
declare name text;
begin
  foreach name in array array['items', 'customers', 'voice_clips', 'ledger_entries', 'calls', 'outbox'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select on public.%I to authenticated', name);
    execute format(
      'create policy shop_owner_read on public.%I for select to authenticated using '
      || '(shop_id in (select id from public.shops where owner_user_id = (select auth.uid())))',
      name
    );
  end loop;
end $$;

grant select, insert, update, delete on public.shops, public.items, public.customers, public.voice_clips,
  public.ledger_entries, public.calls, public.outbox, public.kathai_rate_limits to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-clips', 'voice-clips', false, 2097152, array['audio/webm', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/mpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy kathai_voice_owner_read on storage.objects for select to authenticated
using (bucket_id = 'voice-clips' and split_part(name, '/', 1) in (
  select id::text from public.shops where owner_user_id = (select auth.uid()) and not deleting
));
