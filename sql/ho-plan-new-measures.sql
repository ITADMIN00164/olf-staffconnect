-- HO Plan & Review (new): a target for every activity, and a quality rating for every review line.
--
-- Run this once in the Supabase SQL editor (project muonwruwhcusohzlqitn).
-- It only adds two empty columns. Nothing that is saved today is changed or removed, and it is safe to run twice.
--
--   hp_goals.target         the number an activity is measured against, e.g. 10 (reports). Empty = the activity has no number.
--   hp_review_items.quality the manager's rating of how well it was done: A, B, C or D. Empty = not rated yet.
--
-- The score of one activity is:  max score  x  (actual / target, at most 1)  x  quality (A = 1, B = 0.6, C = 0.2, D = 0).
-- Reviews marked the old way (a typed manager score, no quality) keep their marks.

alter table hp_goals        add column if not exists target  numeric;
alter table hp_review_items add column if not exists quality text;

alter table hp_review_items drop constraint if exists hp_review_items_quality_check;
alter table hp_review_items add  constraint hp_review_items_quality_check check (quality is null or quality in ('A', 'B', 'C', 'D'));

-- the tables already allow reads and writes (policy open_all), so nothing else is needed
