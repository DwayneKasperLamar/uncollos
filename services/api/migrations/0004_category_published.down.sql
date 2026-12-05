-- Undo 0004: every category is shown again (the column and its values are removed).
alter table categories drop column if exists is_published;
