-- A cover picture for each event, kept in Cloudinary (Uncollos/events). Safe to run twice.
alter table events add column if not exists image_url text;
alter table events add column if not exists image_public_id text;
