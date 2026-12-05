-- 0009: delivery areas, and the four frame colours.
--   shipping_areas  where Uncollos delivers, how long it takes and what it costs. Dwayne edits it in the Atelier (Shipping).
--                   Starting rows: Port Harcourt and Rivers State, same day or within 24 hours, N1,000; rest of Nigeria, about 14 days, N2,500.
--   frame colours   the shop now offers Black, White, Gold and Grey. Oak and Walnut are switched off (not deleted, so an old cart
--                   line can still be understood). Black first, so it is the default. Done once: running this again changes nothing,
--                   so it never undoes a change made later in the Atelier (Frames).
-- Safe to run twice. Undo with 0009_shipping_and_frame_colours.down.sql. Run it in Supabase: SQL Editor > New query > paste > Run.

create table if not exists shipping_areas (
  id        uuid primary key default gen_random_uuid(),
  name      text not null unique check (length(btrim(name)) > 0),
  how_long  text not null check (length(btrim(how_long)) > 0),
  fee       int  not null default 0 check (fee >= 0),       -- naira
  published boolean not null default true,
  position  int  not null default 0
);
alter table shipping_areas enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on shipping_areas from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on shipping_areas from authenticated;
  end if;
end $$;

insert into shipping_areas (name, how_long, fee, position) values
  ('Port Harcourt and Rivers State', 'Same day or within 24 hours', 1000, 0),
  ('Rest of Nigeria', 'About 14 days', 2500, 1)
on conflict (name) do nothing;

do $$
begin
  if not exists (select 1 from frame_colours where key = 'gold') then
    update frame_colours set active = false where key in ('oak', 'walnut');
    insert into frame_colours (key, label, hex, price_multiplier, sort_order, active) values
      ('gold', 'Gold', '#C9A24B', 1, 2, true),
      ('grey', 'Grey', '#8E9196', 1, 3, true)
    on conflict (key) do nothing;
    update frame_colours set sort_order = 0, active = true where key = 'black';
    update frame_colours set sort_order = 1, active = true where key = 'white';
  end if;
end $$;
