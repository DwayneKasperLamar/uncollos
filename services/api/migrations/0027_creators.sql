-- 0027: creators (artists who sell or show their own art) and who accepted which version of the Terms.
--   creators          a person who applied in the app. waiting -> accepted (staff) or declined. Staff only see legal_name.
--   creator_proofs    the documents a creator sent to show a piece is theirs. Stored privately; only staff open them.
--   artworks          gains creator_id (who made it), creator_stage (where its review stands) and creator_note (what staff
--                     agreed or why not, shown to the creator); kind may now also be 'showcase': shown on the artist's page,
--                     never sold and never in the shop.
--   terms_acceptances one row per person per version of the Terms they accepted (date kept).
-- Safe to run twice. Undo with 0027_creators.down.sql.

create table if not exists creators (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null unique,
  artist_name   text not null check (length(btrim(artist_name)) > 0),
  bio           text not null default '',
  link          text not null default '',
  legal_name    text not null check (length(btrim(legal_name)) > 0),
  email         text,
  status        text not null default 'waiting' check (status in ('waiting', 'accepted', 'declined')),
  decision_note text not null default '',
  decided_by    text,
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists creators_status on creators (status);

alter table artworks add column if not exists creator_id    uuid references creators(id) on delete set null;
alter table artworks add column if not exists creator_stage text;
alter table artworks add column if not exists creator_note  text not null default '';
alter table artworks add column if not exists creator_wants text;
create index if not exists artworks_creator on artworks (creator_id) where creator_id is not null;

-- Older databases never ran 0005, which makes this column; add it the same way (every existing picture is a print).
alter table artworks add column if not exists kind text not null default 'print';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'artworks_creator_stage_check') then
    alter table artworks add constraint artworks_creator_stage_check
      check (creator_stage is null or creator_stage in ('review', 'more', 'listed', 'showcase', 'declined', 'withdrawn'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'artworks_creator_wants_check') then
    alter table artworks add constraint artworks_creator_wants_check check (creator_wants is null or creator_wants in ('sell', 'show'));
  end if;
  -- a piece may also be a 'showcase': shown with its artist, not sold
  alter table artworks drop constraint if exists artworks_kind_check;
  alter table artworks add constraint artworks_kind_check check (kind in ('print', 'example', 'showcase'));
end $$;

create table if not exists creator_proofs (
  id          uuid primary key default gen_random_uuid(),
  creator_id  uuid not null references creators(id) on delete cascade,
  artwork_id  uuid references artworks(id) on delete cascade,
  label       text not null default '',
  file_name   text not null default '',
  public_id   text not null,
  ext         text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists creator_proofs_creator on creator_proofs (creator_id);
create index if not exists creator_proofs_artwork on creator_proofs (artwork_id);

create table if not exists terms_acceptances (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,
  version     int  not null check (version >= 1),
  accepted_at timestamptz not null default now(),
  unique (user_id, version)
);

alter table creators          enable row level security;
alter table creator_proofs    enable row level security;
alter table terms_acceptances enable row level security;
do $$
declare t text;
begin
  foreach t in array array['creators', 'creator_proofs', 'terms_acceptances'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on %I from authenticated', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
