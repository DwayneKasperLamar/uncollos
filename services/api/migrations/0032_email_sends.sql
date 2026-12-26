-- 0032: emails sent from the Atelier to a list of addresses (outreach to event managers, shops, furniture makers, and
-- customers). One row per address, so staff can see who was already written to and nobody is sent the same email twice by mistake.
-- Safe to run twice. Undo with 0032_email_sends.down.sql.

create table if not exists email_sends (
  id          uuid primary key default gen_random_uuid(),
  email_id    uuid references marketing_emails (id) on delete set null,
  to_address  text not null,
  to_name     text not null default '',
  subject     text not null default '',
  sent_by     text not null default '',
  ok          boolean not null default false,
  sent_at     timestamptz not null default now()
);
create index if not exists email_sends_to on email_sends (lower(to_address), sent_at desc);
create index if not exists email_sends_email on email_sends (email_id, sent_at desc);
alter table email_sends enable row level security;
