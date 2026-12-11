-- Undo 0020.
drop table if exists store_products;
drop table if exists store_notices;
alter table store_album_sales drop column if exists paid_at;
alter table store_album_sales drop column if exists reference;
alter table stores drop column if exists lng;
alter table stores drop column if exists lat;
alter table stores drop column if exists paperwork_url;
alter table stores drop column if exists photo_url;
alter table stores drop column if exists goods;
notify pgrst, 'reload schema';
