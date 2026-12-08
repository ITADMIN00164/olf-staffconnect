-- HO Plan & Review (new): measures on every SMART Goal, and the score each measure achieved in a review.
--
-- Run this once in the Supabase SQL editor (project muonwruwhcusohzlqitn).
-- It only adds one new table and one empty column. Nothing that is saved today is changed or removed,
-- and it is safe to run twice.
--
--   hp_measures          the measures of a goal, set in the SMART Goals tab: a name and a max score,
--                        e.g. "Maths marks", max 100. A goal is one person's goal name in one academic year.
--   hp_reviews.measures  what each measure achieved in that month's review, filled in by the manager:
--                        [{ "measureId": "...", "goal": "...", "name": "...", "maxScore": 100, "achieved": 80 }, ...]
--
-- A goal's result is its measures' achieved added up, divided by their max scores added up.
-- The result times the goal's weightage gives the goal's points, and the goals are added up.
-- Activities are not part of the score any more. They stay for reference.

create table if not exists hp_measures (
  id         text primary key,
  year       text not null default '',
  dept       text not null default '',
  member     text not null default '',
  goal       text not null default '',
  name       text not null default '',
  max_score  numeric not null default 0,
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists hp_measures_owner on hp_measures (year, dept, member, goal);

alter table hp_reviews add column if not exists measures jsonb;

-- the same access as the other hp_ tables
alter table hp_measures enable row level security;
drop policy if exists open_all on hp_measures;
create policy open_all on hp_measures for all to anon, authenticated using (true) with check (true);
