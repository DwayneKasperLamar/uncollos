-- Undo 0029. Memes, packs and the record of who bought what are lost (the files stay in Cloudinary).
drop table if exists meme_owned;
drop table if exists meme_purchases;
drop table if exists meme_pack_items;
drop table if exists meme_packs;
drop table if exists memes;
notify pgrst, 'reload schema';
