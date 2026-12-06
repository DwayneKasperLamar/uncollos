-- 0013: delivery inside Port Harcourt and Rivers State now costs N1,500, matching what Silkroad (our delivery partner) charges.
-- Only changes the starting figure from 0009 (N1,000). If the fee was already changed in the Atelier (Shipping), it is left alone.
-- Safe to run twice. Undo with 0013_portharcourt_fee_matches_silkroad.down.sql.

update shipping_areas set fee = 1500
 where name = 'Port Harcourt and Rivers State' and fee = 1000;
