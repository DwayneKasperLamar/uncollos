-- Undo 0011: drops the three columns (the stored pixel sizes are lost).
alter table artworks drop column if exists original_path;
alter table artworks drop column if exists width_px;
alter table artworks drop column if exists height_px;
notify pgrst, 'reload schema';
