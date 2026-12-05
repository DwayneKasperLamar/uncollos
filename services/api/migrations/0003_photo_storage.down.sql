-- Undo 0003. Removes the landscape sizes and the three photo columns.
-- The two photo buckets are left in place on purpose: Supabase will not let SQL delete a bucket that holds
-- files, and deleting photos should be a deliberate act. Empty and delete them in Storage if you really want them gone.
delete from print_sizes where (ratio_w, ratio_h) in ((3, 2), (5, 4));
alter table artworks drop column if exists original_path;
alter table artworks drop column if exists width_px;
alter table artworks drop column if exists height_px;
