-- Undo 0013: put the Port Harcourt starting fee back to N1,000 (only if it is still N1,500).
update shipping_areas set fee = 1000
 where name = 'Port Harcourt and Rivers State' and fee = 1500;
