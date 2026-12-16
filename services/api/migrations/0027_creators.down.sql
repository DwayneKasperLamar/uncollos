-- Undo 0027. Creators, their proof records and the Terms acceptances are lost. A piece a creator made stays a piece
-- (it only loses its link to the creator); a 'showcase' piece becomes a print again.
drop table if exists terms_acceptances;
drop table if exists creator_proofs;
update artworks set kind = 'print' where kind = 'showcase';
alter table artworks drop constraint if exists artworks_kind_check;
alter table artworks add constraint artworks_kind_check check (kind in ('print', 'example'));
alter table artworks drop constraint if exists artworks_creator_wants_check;
alter table artworks drop constraint if exists artworks_creator_stage_check;
drop index if exists artworks_creator;
alter table artworks drop column if exists creator_wants;
alter table artworks drop column if exists creator_note;
alter table artworks drop column if exists creator_stage;
alter table artworks drop column if exists creator_id;
drop table if exists creators;
notify pgrst, 'reload schema';
