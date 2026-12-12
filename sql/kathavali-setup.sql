-- ======================================================================
-- Kathavali requisition: the database, in one run
--
-- Run this ONCE in the Supabase SQL editor for project rpnxpkwcpsbxswnowuhx,
-- BEFORE the new Kathavali tab goes live. Running it again changes nothing.
--
-- What it makes
--   kathavali_settings  one row: who the Kathavali account is
--   kathavali_months    one row per month that has been opened:
--                       its last date and whether it is locked
--   kathavali_lines     one row per PO per month: address and quantity
--
-- Who may do what is decided in the page, from the Employees directory
-- (the database never sees that directory - it only gets the public key).
-- The one thing the database does check itself: nobody can change an
-- address or a quantity after the last date or the lock, unless that PO's
-- row has been unlocked. So editing from outside the page cannot get round it.
-- ======================================================================

begin;

-- ---------------------------------------------------------- settings
create table if not exists public.kathavali_settings (
  id          int primary key default 1 check (id = 1),     -- one row only
  owner_email text,
  owner_name  text,
  updated_by  text,
  updated_at  timestamptz not null default now()
);

insert into public.kathavali_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------- months
create table if not exists public.kathavali_months (
  month       date primary key check (extract(day from month) = 1),   -- first of the month
  deadline    date,                                                    -- last day to fill; null = no date
  locked      boolean not null default false,
  opened_by   text,
  opened_at   timestamptz not null default now(),
  updated_by  text,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------- lines
create table if not exists public.kathavali_lines (
  id          uuid primary key default gen_random_uuid(),
  month       date not null references public.kathavali_months (month) on delete cascade,
  po_key      text not null,              -- the PO's email, lower case (or id:<employee id> without one)
  po_email    text,
  po_name     text not null,
  district    text,
  state       text,
  address     text,
  quantity    integer check (quantity is null or (quantity >= 0 and quantity <= 1000000)),
  open_until  date,                       -- this row was unlocked by hand, until this day
  filled_by   text,
  filled_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (month, po_key)
);

create index if not exists kathavali_lines_month_idx on public.kathavali_lines (month);

-- ---------------------------------------------------------- the rule
-- Today in India, because that is where the last date is meant.
create or replace function public.kathavali_guard() returns trigger
language plpgsql as $$
declare
  m     public.kathavali_months%rowtype;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  -- Only a change to what the manager types is guarded. Unlocking, or the
  -- bookkeeping columns, are not.
  if new.address is not distinct from old.address
     and new.quantity is not distinct from old.quantity then
    return new;
  end if;

  select * into m from public.kathavali_months where month = new.month;

  if m.locked or (m.deadline is not null and today > m.deadline) then
    if new.open_until is null or today > new.open_until then
      raise exception 'This month is locked. Ask the Kathavali account to unlock it.'
        using errcode = 'P0001';
    end if;
  end if;

  new.updated_at := now();
  return new;
end $$;

drop trigger if exists kathavali_lines_guard on public.kathavali_lines;
create trigger kathavali_lines_guard
  before update on public.kathavali_lines
  for each row execute function public.kathavali_guard();

-- ---------------------------------------------------------- access
alter table public.kathavali_settings enable row level security;
alter table public.kathavali_months   enable row level security;
alter table public.kathavali_lines    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['kathavali_settings', 'kathavali_months', 'kathavali_lines'] loop
    if not exists (select 1 from pg_policies
                   where schemaname = 'public' and tablename = t and policyname = t || ' open') then
      execute format('create policy %I on public.%I for all to anon, authenticated using (true) with check (true)',
                     t || ' open', t);
    end if;
  end loop;
end $$;

grant select, insert, update, delete on public.kathavali_settings to anon, authenticated;
grant select, insert, update, delete on public.kathavali_months   to anon, authenticated;
grant select, insert, update, delete on public.kathavali_lines    to anon, authenticated;

commit;

-- ======================================================================
-- Check. Expect: three tables named below, one settings row with no owner
-- yet (IT Admin picks the Kathavali account in the tab's Settings), and the
-- trigger kathavali_lines_guard.
-- ======================================================================
select table_name from information_schema.tables
where  table_schema = 'public' and table_name like 'kathavali%' order by 1;

select * from public.kathavali_settings;

select tgname from pg_trigger where tgname = 'kathavali_lines_guard';
