-- 0019: partner stores, album sales to stores, and the Atelier's logs.
--   stores              a shop that applied in the app. waiting -> partner (approved by a super admin) or declined.
--   store_album_sales   a partner asked to buy a whole album (one copy of every piece in it); delivered once agreed and paid outside the app.
--   artwork_copies      gains store_id / store_price / store_sold_at / album_sale_id: a copy held by a store is a copy of the edition like any other,
--                       with the store's own price, until the store marks it sold. Copies held by stores have no user_id.
--   admin_audit         who did what in the Atelier. Written by the server only; never edited.
--   server_logs         errors the server hit, for the Atelier's Errors page.
-- Safe to run twice. Undo with 0019_stores_logs.down.sql.

create table if not exists stores (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null unique,
  name          text not null check (length(btrim(name)) > 0),
  contact_name  text not null,
  phone         text not null,
  email         text,
  street        text not null,
  city          text not null,
  state         text not null,
  note          text not null default '',
  status        text not null default 'waiting' check (status in ('waiting', 'partner', 'declined')),
  decline_reason text not null default '',
  decided_by    text,
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists stores_status on stores (status);

create table if not exists store_album_sales (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references stores(id) on delete cascade,
  category_id  uuid references categories(id) on delete set null,
  album_name   text not null,
  price        int check (price is null or price >= 0),
  status       text not null default 'requested' check (status in ('requested', 'delivered', 'cancelled')),
  pieces       int not null default 0,
  requested_at timestamptz not null default now(),
  delivered_at timestamptz,
  delivered_by text
);
create index if not exists store_album_sales_store on store_album_sales (store_id);
create index if not exists store_album_sales_status on store_album_sales (status);

alter table artwork_copies add column if not exists store_id       uuid references stores(id) on delete set null;
alter table artwork_copies add column if not exists store_price    int check (store_price is null or store_price >= 0);
alter table artwork_copies add column if not exists store_sold_at  timestamptz;
alter table artwork_copies add column if not exists album_sale_id  uuid references store_album_sales(id) on delete set null;
create index if not exists artwork_copies_store on artwork_copies (store_id) where store_id is not null;

create table if not exists admin_audit (
  id           uuid primary key default gen_random_uuid(),
  admin_email  text not null,
  action       text not null,
  target_type  text not null default '',
  target_label text not null default '',
  detail       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists admin_audit_when on admin_audit (created_at desc);

create table if not exists server_logs (
  id         uuid primary key default gen_random_uuid(),
  level      text not null,
  category   text not null default '',
  message    text not null,
  created_at timestamptz not null default now()
);
create index if not exists server_logs_when on server_logs (created_at desc);

alter table stores enable row level security;
alter table store_album_sales enable row level security;
alter table admin_audit enable row level security;
alter table server_logs enable row level security;
do $$
declare t text;
begin
  foreach t in array array['stores', 'store_album_sales', 'admin_audit', 'server_logs'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on %I from authenticated', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
