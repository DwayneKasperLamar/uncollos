-- 0014: orders.
--   orders          one purchase: who, where it goes, what it cost (worked out by the server and frozen here), and how far along it is.
--   order_items     what was bought, written down as words and prices so an order stays true even if the piece is later changed or deleted.
--   order_payments  every Paystack payment reference started for an order. A reference is applied once, however often Paystack tells us.
-- Safe to run twice. Undo with 0014_orders.down.sql.

create sequence if not exists order_number_seq start 1001;

create table if not exists orders (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default ('UN-' || nextval('order_number_seq')::text),
  user_id       uuid not null,
  email         text not null default '',
  status        text not null default 'waiting' check (status in ('waiting','paid','made','ready','sent','delivered','cancelled')),
  items_total   int  not null check (items_total >= 0),   -- naira
  delivery_fee  int  not null check (delivery_fee >= 0),
  total         int  not null check (total >= 0),
  delivery_time text not null default '',
  name          text not null,
  phone         text not null,
  street        text not null,
  city          text not null,
  state         text not null,
  note          text not null default '',                 -- for staff: anything that needs a person (a double payment, no stock)
  steps         jsonb not null default '{}'::jsonb,       -- when each step was reached
  created_at    timestamptz not null default now(),
  paid_at       timestamptz
);
create index if not exists orders_user on orders (user_id, created_at desc);
create index if not exists orders_recent on orders (created_at desc);

create table if not exists order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders(id) on delete cascade,
  kind       text not null default 'art' check (kind in ('art','furniture')),
  piece_id   uuid not null,
  title      text not null,
  detail     text not null default '',
  image_url  text,
  qty        int  not null check (qty > 0),
  unit_price int  not null check (unit_price >= 0),
  position   int  not null default 0
);
create index if not exists order_items_order on order_items (order_id, position);

create table if not exists order_payments (
  reference  text primary key,
  order_id   uuid not null references orders(id) on delete cascade,
  created_at timestamptz not null default now(),
  paid_at    timestamptz
);
create index if not exists order_payments_order on order_payments (order_id);

alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_payments enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on orders, order_items, order_payments from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on orders, order_items, order_payments from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on sequence order_number_seq to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
