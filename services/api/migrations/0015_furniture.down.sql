-- Undo 0015. Removes every furniture piece (their pictures stay in Cloudinary).
drop table if exists furniture_pictures;
drop table if exists furniture;
notify pgrst, 'reload schema';
