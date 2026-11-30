-- HO Plan & Review (new): the SLA answer on every review line (was it done on time? Yes or No).
--
-- Run this once in the Supabase SQL editor (project muonwruwhcusohzlqitn).
-- It only adds one empty column. Nothing that is saved today is changed or removed, and it is safe to run twice.
--
--   hp_review_items.sla   'Yes' = it was on time, 'No' = it was delayed. Empty = not answered.
--
-- The SLA is shown for information only. It is not part of the score.

alter table hp_review_items add column if not exists sla text;

alter table hp_review_items drop constraint if exists hp_review_items_sla_check;
alter table hp_review_items add  constraint hp_review_items_sla_check check (sla is null or sla in ('Yes', 'No'));

-- the table already allows reads and writes (policy open_all), so nothing else is needed
