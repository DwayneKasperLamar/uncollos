-- 0028: claims on a piece, proof, reports, and a "owner verified" mark.
--   claims        someone says a piece in the shop is theirs. review -> more / accepted / declined (staff). Once accepted, staff talk to the
--                 claimant and record what was agreed (outcome + terms text); then the claim is 'agreed'. Two live claims on one piece are
--                 'disputed'. No amount or percentage is stored anywhere: what is agreed is written in agreed_terms by a super admin.
--   claim_proofs  the documents the claimant sent. Stored privately; only staff open them.
--   piece_reports "Report this piece" from the app (a rights complaint, nudity, anything else). Staff hide the piece or dismiss.
--   artworks      gains owner_verified: true once a claim on it was accepted.
-- Safe to run twice. Undo with 0028_claims.down.sql.

alter table artworks add column if not exists owner_verified boolean not null default false;

create table if not exists claims (
  id            uuid primary key default gen_random_uuid(),
  artwork_id    uuid not null references artworks(id) on delete cascade,
  user_id       uuid not null,
  legal_name    text not null check (length(btrim(legal_name)) > 0),
  credit_name   text not null default '',
  phone         text not null default '',
  email         text,
  statement     text not null default '',
  status        text not null default 'review' check (status in ('review', 'more', 'accepted', 'agreed', 'declined', 'disputed')),
  outcome       text check (outcome is null or outcome in ('credit', 'show', 'withdraw', 'royalty', 'mix')),
  agreed_terms  text not null default '',
  note          text not null default '',
  decided_by    text,
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists claims_artwork on claims (artwork_id);
create index if not exists claims_user on claims (user_id);
create index if not exists claims_status on claims (status);
-- one live claim per person per piece (a declined one may be made again)
create unique index if not exists claims_one_live on claims (artwork_id, user_id) where status <> 'declined';

create table if not exists claim_proofs (
  id          uuid primary key default gen_random_uuid(),
  claim_id    uuid not null references claims(id) on delete cascade,
  file_name   text not null default '',
  public_id   text not null,
  ext         text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists claim_proofs_claim on claim_proofs (claim_id);

create table if not exists piece_reports (
  id          uuid primary key default gen_random_uuid(),
  artwork_id  uuid not null references artworks(id) on delete cascade,
  user_id     uuid not null,
  reason      text not null check (reason in ('mine', 'rights', 'nudity', 'other')),
  details     text not null default '',
  status      text not null default 'open' check (status in ('open', 'done')),
  handled_by  text,
  handled_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists piece_reports_status on piece_reports (status);
create unique index if not exists piece_reports_one_open on piece_reports (artwork_id, user_id) where status = 'open';

alter table claims        enable row level security;
alter table claim_proofs  enable row level security;
alter table piece_reports enable row level security;
do $$
declare t text;
begin
  foreach t in array array['claims', 'claim_proofs', 'piece_reports'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on %I from authenticated', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
