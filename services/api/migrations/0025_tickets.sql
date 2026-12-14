-- 0025: buying event tickets.
--   ticket_orders    one purchase of one kind of ticket: who, which event (written down, so it stays true if the event changes),
--                    how many, and what it cost. "refund": the money arrived after the last tickets had gone.
--   ticket_payments  every Paystack reference started for a ticket order. A reference is applied once.
--   tickets          one row per ticket bought, with the code shown at the door.
-- Safe to run twice. Undo with 0025_tickets.down.sql.

create table if not exists ticket_orders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,
  email       text not null default '',
  event_id    uuid references events(id) on delete set null,
  ticket_id   uuid references event_tickets(id) on delete set null,
  event_title text not null,
  ticket_name text not null,
  venue       text not null default '',
  city        text not null default '',
  starts_at   timestamptz not null,
  qty         int  not null check (qty between 1 and 10),
  unit_price  int  not null check (unit_price >= 0),     -- naira
  total       int  not null check (total >= 0),
  status      text not null default 'waiting' check (status in ('waiting','paid','refund','cancelled')),
  created_at  timestamptz not null default now(),
  paid_at     timestamptz
);
create index if not exists ticket_orders_user on ticket_orders (user_id, created_at desc);
create index if not exists ticket_orders_kind on ticket_orders (ticket_id, status, created_at);
create index if not exists ticket_orders_event on ticket_orders (event_id);

create table if not exists ticket_payments (
  reference  text primary key,
  order_id   uuid not null references ticket_orders(id) on delete cascade,
  created_at timestamptz not null default now(),
  paid_at    timestamptz
);
create index if not exists ticket_payments_order on ticket_payments (order_id);

create table if not exists tickets (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references ticket_orders(id) on delete cascade,
  seq        int  not null check (seq >= 1),
  code       text not null unique,
  created_at timestamptz not null default now(),
  unique (order_id, seq)
);

alter table ticket_orders enable row level security;
alter table ticket_payments enable row level security;
alter table tickets enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on ticket_orders, ticket_payments, tickets from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on ticket_orders, ticket_payments, tickets from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
