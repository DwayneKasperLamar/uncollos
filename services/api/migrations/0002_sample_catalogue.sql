-- 0002: SAMPLE content, so the app has something to show while the real catalogue is being made.
-- Every figure here is a stand-in: the art is the 14 pieces drawn on the phone, the prices are the sample
-- rates the app used before the server existed, and the workshop's real rates replace them (see the bottom).
-- Safe to run twice. Undo with 0002_sample_catalogue.down.sql. Needs 0001 first.

insert into categories (name, sort_order) values
  ('Abstract', 0),
  ('Landscape', 1),
  ('Geometric', 2),
  ('Nature', 3),
  ('Minimal', 4),
  ('Pattern', 5)
on conflict (name) do nothing;

insert into print_sizes (ratio_w, ratio_h, position, width_cm, height_cm) values
  (2, 3, 0, 30, 45),
  (2, 3, 1, 40, 60),
  (2, 3, 2, 60, 90),
  (3, 4, 0, 30, 40),
  (3, 4, 1, 45, 60),
  (3, 4, 2, 60, 80),
  (1, 1, 0, 30, 30),
  (1, 1, 1, 50, 50),
  (1, 1, 2, 70, 70),
  (4, 3, 0, 40, 30),
  (4, 3, 1, 60, 45),
  (4, 3, 2, 80, 60),
  (4, 5, 0, 40, 50),
  (4, 5, 1, 60, 75),
  (4, 5, 2, 80, 100)
on conflict do nothing;

insert into frame_styles (key, label, width_cm, price_per_metre, sort_order) values
  ('slim',    'Slim',    2, 12000, 0),
  ('classic', 'Classic', 4, 18000, 1),
  ('gallery', 'Gallery', 3, 22000, 2)
on conflict (key) do nothing;

insert into frame_colours (key, label, hex, price_multiplier, sort_order) values
  ('oak',    'Oak',    '#B98A52', 1,    0),
  ('walnut', 'Walnut', '#5A3B27', 1.25, 1),
  ('black',  'Black',  '#1B1B1D', 1,    2),
  ('white',  'White',  '#ECE8E0', 1,    3)
on conflict (key) do nothing;

insert into price_settings (print_per_m2, mat_per_m2, glass_per_m2, depth3d_per_m2, mat_cm, rabbet_cm, ready_in_days)
values (30000, 12000, 15000, 20000, 4, 1, null)
on conflict (id) do nothing;

insert into artworks (title, category_id, tags, ratio_w, ratio_h, art, status, sort_order, is_sample)
select v.title, c.id, v.tags, v.rw, v.rh, v.art::jsonb, 'live', v.pos, true
from (values
  ('Harmattan Sun', 'Landscape', array['sunset', 'warm', 'hills'], 3, 4, '{"kind":"sun","palette":["#E9B872","#F4E3C1","#B5523B","#7A3B2E","#3A2A2E"],"seed":3}', 1),
  ('Terracotta Arches', 'Minimal', array['arches', 'earth tones'], 2, 3, '{"kind":"arches","palette":["#F0E8DA","#C4572F","#E0A43A","#6F8A6A","#2E3B4E"],"seed":5}', 2),
  ('Contours No. 4', 'Abstract', array['lines', 'map'], 1, 1, '{"kind":"contours","palette":["#EFE6D6","#B5523B","#2A2A30"],"seed":9}', 3),
  ('Block Party', 'Geometric', array['bauhaus', 'bold'], 3, 4, '{"kind":"blocks","palette":["#F2EBDD","#D94F30","#F2B134","#2F5D8A","#1D1D1F"],"seed":12}', 4),
  ('Low Tide', 'Landscape', array['sea', 'calm'], 4, 3, '{"kind":"waves","palette":["#F3EEE3","#BFD5D1","#7FB0AE","#3F7F86","#1F4C5A"],"seed":7}', 5),
  ('Dots in Motion', 'Pattern', array['dots', 'black'], 2, 3, '{"kind":"dots","palette":["#14181F","#F2B134","#E4572E"],"seed":2}', 6),
  ('Fern Study', 'Nature', array['plants', 'green'], 4, 5, '{"kind":"leaves","palette":["#E8EDE0","#4F7A57","#7FA578","#2F5238","#3B3A32"],"seed":14}', 7),
  ('Red Horizon', 'Minimal', array['circle', 'red'], 3, 4, '{"kind":"horizon","palette":["#EFE9DF","#C8392B","#1D1D1F","#8F8A80"],"seed":4}', 8),
  ('Two Moons', 'Abstract', array['night', 'moon'], 2, 3, '{"kind":"moons","palette":["#1D2A44","#F2E7C9","#D9A441","#F7F3E8"],"seed":6}', 9),
  ('Ankara Grid', 'Pattern', array['plaid', 'textile'], 1, 1, '{"kind":"grid","palette":["#F2E4C8","#C94F2D","#1F4E79","#E3A72F"],"seed":21}', 10),
  ('Palm Shadow', 'Nature', array['palm', 'warm'], 2, 3, '{"kind":"leaves","palette":["#F1D9B6","#2F6B4B","#1E4A35","#C5894A","#2B2A24"],"seed":8}', 11),
  ('Evening Lines', 'Landscape', array['dusk', 'purple'], 4, 3, '{"kind":"sun","palette":["#2A2F4F","#F29E5B","#7B4B6B","#4C3A66","#1F1B3A"],"seed":11}', 12),
  ('Half and Half', 'Geometric', array['shapes', 'bold'], 2, 3, '{"kind":"blocks","palette":["#EDE6D9","#1F1F22","#E4572E","#F2C14E","#3E7CB1"],"seed":30}', 13),
  ('Sunday Stripes', 'Pattern', array['waves', 'bold'], 3, 4, '{"kind":"waves","palette":["#F6EBD5","#E4572E","#F2B134","#2F6F9F","#1E2A3A"],"seed":17}', 14)
) as v(title, category, tags, rw, rh, art, pos)
join categories c on c.name = v.category
where not exists (select 1 from artworks a where a.is_sample and a.title = v.title);

-- When the workshop sends real rates, change them in place (no new migration needed), for example:
--   update price_settings set print_per_m2 = 28000, ready_in_days = 7;
--   update frame_styles set price_per_metre = 15000 where key = 'slim';
