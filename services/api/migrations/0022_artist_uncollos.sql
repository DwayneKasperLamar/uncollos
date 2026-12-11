-- Every piece comes from Uncollos itself for now, so Uncollos is the artist unless a real name is set. Safe to run twice.
alter table artworks alter column creator_name set default 'Uncollos';
update artworks set creator_name = 'Uncollos' where creator_name ~ '^\s*\[.*\]\s*$' or btrim(creator_name) = '';
