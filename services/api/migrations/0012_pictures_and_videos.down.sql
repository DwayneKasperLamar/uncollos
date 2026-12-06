-- Undo 0012: removes the extra pictures and the videos (the files in Cloudinary stay; delete them there if wanted).
drop table if exists videos;
drop table if exists artwork_pictures;
notify pgrst, 'reload schema';
