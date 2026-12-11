-- Undo 0019. Copies that stores hold stay as copies; they only lose their store link.
alter table artwork_copies drop column if exists album_sale_id;
alter table artwork_copies drop column if exists store_sold_at;
alter table artwork_copies drop column if exists store_price;
alter table artwork_copies drop column if exists store_id;
drop table if exists server_logs;
drop table if exists admin_audit;
drop table if exists store_album_sales;
drop table if exists stores;
notify pgrst, 'reload schema';
