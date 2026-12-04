-- Undo 0002: removes the sample art, the sample categories nothing else uses, and the sample rates.
delete from artworks where is_sample;
delete from categories c where not exists (select 1 from artworks a where a.category_id = c.id);
delete from print_sizes;
delete from frame_styles;
delete from frame_colours;
delete from price_settings;
