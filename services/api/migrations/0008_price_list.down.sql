-- Undo 0008: removes the price list tables (and every price in them). The artworks themselves are not touched.
drop table if exists frame_colour_prices;
drop table if exists frame_style_prices;
drop table if exists size_prices;
drop table if exists size_options;
