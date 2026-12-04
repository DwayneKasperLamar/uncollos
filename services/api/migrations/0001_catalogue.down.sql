-- Undo 0001. Deletes the catalogue tables and everything in them.
drop table if exists artworks cascade;
drop function if exists artworks_set_search_text();
drop table if exists categories cascade;
drop table if exists print_sizes cascade;
drop table if exists frame_styles cascade;
drop table if exists frame_colours cascade;
drop table if exists price_settings cascade;
