-- Kathavali: more than one Kathavali account.
-- Run this once in the Supabase SQL editor, after kathavali-setup.sql.
-- It is safe to run twice. The account you picked earlier is carried over.

create table if not exists public.kathavali_accounts (
  email      text primary key,
  name       text,
  added_by   text,
  added_at   timestamptz not null default now()
);

alter table public.kathavali_accounts enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies
                 where schemaname = 'public' and tablename = 'kathavali_accounts' and policyname = 'kathavali_accounts open') then
    create policy "kathavali_accounts open" on public.kathavali_accounts
      for all to anon, authenticated using (true) with check (true);
  end if;
end $$;

grant select, insert, update, delete on public.kathavali_accounts to anon, authenticated;

-- carry over the single account chosen before
insert into public.kathavali_accounts (email, name, added_by)
select lower(owner_email), owner_name, 'moved from the old setting'
from public.kathavali_settings
where owner_email is not null and owner_email <> ''
on conflict (email) do nothing;
