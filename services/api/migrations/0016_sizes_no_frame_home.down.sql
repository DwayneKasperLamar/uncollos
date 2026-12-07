-- Undo 0016. The sizes offered on every piece, "no frame" prices, plain art addresses and Home blocks are lost;
-- the older per-shape price lists are used again. Files already in Cloudinary are not removed.
drop table if exists home_blocks;
drop table if exists size_settings;

alter table artworks drop column if exists plain_url;
alter table artworks drop column if exists plain_public_id;
alter table artworks drop column if exists plain_original_path;
alter table artworks drop column if exists plain_width_px;
alter table artworks drop column if exists plain_height_px;

delete from size_prices where plain;
delete from size_options where ratio_w is null;  -- their prices go with them
drop index if exists size_prices_start_list;
drop index if exists size_prices_cat_list;
drop index if exists size_prices_art_list;
alter table size_prices drop constraint if exists size_prices_plain_has_no_frame;
alter table size_prices drop column if exists plain;
create unique index if not exists size_prices_start on size_prices (size_id, framed) where category_id is null and artwork_id is null;
create unique index if not exists size_prices_cat   on size_prices (size_id, framed, category_id) where category_id is not null;
create unique index if not exists size_prices_art   on size_prices (size_id, framed, artwork_id) where artwork_id is not null;

drop index if exists size_options_all_inches;
drop index if exists size_options_all_default;
alter table size_options alter column ratio_w set not null;
alter table size_options alter column ratio_h set not null;

notify pgrst, 'reload schema';
