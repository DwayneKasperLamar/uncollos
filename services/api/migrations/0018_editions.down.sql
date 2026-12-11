-- Undo 0018. Forgets every copy sold (the orders themselves stay) and removes the edition columns.
drop table if exists artwork_copies;
alter table artworks   drop column if exists sold_out;
alter table artworks   drop column if exists copies_sold;
alter table artworks   drop column if exists edition_size;
alter table categories drop column if exists edition_default;
notify pgrst, 'reload schema';
