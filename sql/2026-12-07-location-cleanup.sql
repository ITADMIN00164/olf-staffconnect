-- Location clean-up before the Employees page becomes the source of State / District / Block  (7-Dec-2026)
-- Run in the Supabase SQL editor (project "Field Team Review System", ref xljnhbexevetzgaaehqc).
--
-- Why: the Employees page is being corrected to match Field Review (see
-- Employees_vs_Field_Review_Location_Check.xlsx). Three things in Field Review itself are fixed
-- first so both sides end up with the same names:
--   1. Six districts have no division (the ones added most recently).
--   2. Three assignments still hold the old plain Thane block names ("Ambernath", "Bhiwandi",
--      "Kalyan", "Murbad", "Shahapur"). The block list now calls them 272115-AMBERNATH,
--      272101-BHIWANDI, 272105-KALYAN, 272109-MURBAD, 272112-SHAHAPUR (district Thane-ZP).
--      Holders on 7-Dec: OLF-23-010 Vishvajit G Pawar (COO), OLF-25-136 Shrikant S Sawant (DM),
--      OLF-26-177 Manik D Gaikwad (PM).
--   3. District "Bid" becomes "Beed" (decided 7-Dec, same spelling as Award Management, see
--      2026-11-16-beed-bid-merge.sql). Renamed in the district list and in every table Field Review
--      matches on district name. Counts on 7-Dec:
--        districts 1, assignments 5 (Amol S Rathod, Chetan S Dange, Vishvajit G Pawar,
--        Sagar T Gaikwad, Liladhar G Rothe), academic_targets 30, academic_exam_done 1 (its
--        exam_key starts "bid|" too), district_targets 6, g1_g2_g3_target_sheet 5, qy_targets 2.
--      NOT renamed: vinoba_data (240), staffconnect_data (59 Bid + 159 Beed already mixed),
--      visitandactivity_data (58). Those hold the source files as uploaded and Field Review matches
--      them by block or by person, never by district name, so their spelling does not matter.
--      Block names such as 272703-BEED and 272712-URC BEED are not district names and stay.
--
-- From now on, target / academic-plan files must say "Beed". The targets upload already flags a
-- district that is not in Locations.

-- ─────────────────────────────────────────────────────────────
-- STEP 1 — LOOK FIRST (read-only)
-- ─────────────────────────────────────────────────────────────
-- 1a. Expect 6 districts
select d.id, d.name, s.name as state, d.division
  from public.districts d join public.states s on s.id = d.state_id
 where d.division is null or trim(d.division) = ''
 order by s.name, d.name;

-- 1b. Expect 3 assignments
select id, emp_id, name, designation,
       array(select b from unnest(assigned_blocks) b
              where b in ('Ambernath','Bhiwandi','Kalyan','Murbad','Shahapur')) as old_names
  from public.assignments
 where assigned_blocks::text[] && array['Ambernath','Bhiwandi','Kalyan','Murbad','Shahapur']::text[]
 order by emp_id;

-- 1c. Bid / Beed counts in the tables step 3 renames (Beed should be 0 everywhere)
select 'districts' as tbl, count(*) filter (where name = 'Bid') as bid, count(*) filter (where name = 'Beed') as beed from public.districts
union all select 'assignments',           count(*) filter (where 'Bid' = any(assigned_districts::text[])), count(*) filter (where 'Beed' = any(assigned_districts::text[])) from public.assignments
union all select 'academic_targets',      count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.academic_targets
union all select 'academic_exam_done',    count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.academic_exam_done
union all select 'district_targets',      count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.district_targets
union all select 'g1_g2_g3_target_sheet', count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.g1_g2_g3_target_sheet
union all select 'qy_targets',            count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.qy_targets;


-- ─────────────────────────────────────────────────────────────
-- STEP 2 — FIX
-- ─────────────────────────────────────────────────────────────
begin;

-- 2a. Divisions (only fills blanks; a division already set is never overwritten)
update public.districts d
   set division = v.division
  from (values ('Akola',    'Amravati'),
               ('Gondiya',  'Nagpur'),
               ('Khagaria', 'Munger'),
               ('Sakti',    'Bilaspur'),
               ('Korba',    'Bilaspur'),
               ('Surguja',  'Surguja')) as v(name, division)
 where d.name = v.name
   and (d.division is null or trim(d.division) = '');

-- 2b. Old Thane block names. Keep the current version of each affected assignment in history
--     first, the same way the Assignments edit window does.
insert into public.assignments_history
       (assignment_id, emp_id, name, email, designation, assigned_districts, assigned_blocks,
        effective_to, changed_by, change_reason)
select id, emp_id, name, email, designation, assigned_districts, assigned_blocks,
       current_date, 'itadmin@openlinksfoundation.org', 'old Thane block names replaced (location clean-up 7-Dec-2026)'
  from public.assignments
 where assigned_blocks::text[] && array['Ambernath','Bhiwandi','Kalyan','Murbad','Shahapur']::text[];

update public.assignments
   set assigned_blocks =
         array_replace(array_replace(array_replace(array_replace(array_replace(assigned_blocks,
           'Ambernath', '272115-AMBERNATH'),
           'Bhiwandi',  '272101-BHIWANDI'),
           'Kalyan',    '272105-KALYAN'),
           'Murbad',    '272109-MURBAD'),
           'Shahapur',  '272112-SHAHAPUR'),
       updated_at = now()
 where assigned_blocks::text[] && array['Ambernath','Bhiwandi','Kalyan','Murbad','Shahapur']::text[];

-- 2c. Bid -> Beed. A rename, not a change of who covers what, so no history rows are written.
update public.districts set name = 'Beed' where name = 'Bid';

update public.assignments
   set assigned_districts = array_replace(assigned_districts, 'Bid', 'Beed'), updated_at = now()
 where 'Bid' = any(assigned_districts::text[]);

update public.academic_targets      set district = 'Beed' where district = 'Bid';
update public.district_targets      set district = 'Beed' where district = 'Bid';
update public.g1_g2_g3_target_sheet set district = 'Beed' where district = 'Bid';
update public.qy_targets            set district = 'Beed' where district = 'Bid';

-- Completed exams are found by exam_key = "<district>|<program>|<test cycle>" in lower case,
-- so the key moves with the name or the tick would be lost.
update public.academic_exam_done
   set district = 'Beed',
       exam_key = 'beed' || substr(exam_key, 4)
 where district = 'Bid' and exam_key like 'bid|%';

-- 2d. Checks: the first two should return no rows; the third should show bid = 0 everywhere
select name from public.districts where division is null or trim(division) = '';
select emp_id, name from public.assignments
 where assigned_blocks::text[] && array['Ambernath','Bhiwandi','Kalyan','Murbad','Shahapur']::text[];
select 'districts' as tbl, count(*) filter (where name = 'Bid') as bid, count(*) filter (where name = 'Beed') as beed from public.districts
union all select 'assignments',           count(*) filter (where 'Bid' = any(assigned_districts::text[])), count(*) filter (where 'Beed' = any(assigned_districts::text[])) from public.assignments
union all select 'academic_targets',      count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.academic_targets
union all select 'academic_exam_done',    count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.academic_exam_done
union all select 'district_targets',      count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.district_targets
union all select 'g1_g2_g3_target_sheet', count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.g1_g2_g3_target_sheet
union all select 'qy_targets',            count(*) filter (where district = 'Bid'), count(*) filter (where district = 'Beed') from public.qy_targets;

-- 2e. Every block held by an assignment exists in the block list (should return no rows)
select a.emp_id, a.name, b as block_not_in_list
  from public.assignments a, unnest(a.assigned_blocks) b
 where not exists (select 1 from public.blocks x where x.name = b);

commit;
-- If anything looks wrong before COMMIT, run:  rollback;
-- If step 2c stops on a unique-constraint error, a table already has the same row under both
-- spellings: run "rollback;" and tell Claude which table it named.
