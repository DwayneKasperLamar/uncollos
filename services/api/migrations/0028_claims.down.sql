-- Undo 0028. Claims, their proof records and reports are lost; pieces stay as they are (the owner mark goes).
drop table if exists piece_reports;
drop table if exists claim_proofs;
drop table if exists claims;
alter table artworks drop column if exists owner_verified;
notify pgrst, 'reload schema';
