-- Undo 0009. Brings Oak and Walnut back and removes Gold, Grey and the delivery areas.
update frame_colours set active = true where key in ('oak', 'walnut');
update frame_colours set sort_order = 2 where key = 'black';
update frame_colours set sort_order = 3 where key = 'white';
delete from frame_colours where key in ('gold', 'grey');
drop table if exists shipping_areas;
