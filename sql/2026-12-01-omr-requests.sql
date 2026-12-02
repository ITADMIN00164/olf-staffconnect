-- ======================================================================
-- OMR Sheet Builder (ER & Tools): requests, the approval lock, and the
-- hand-off to the OMR creator.
--
-- Run in the Supabase SQL editor for project rpnxpkwcpsbxswnowuhx (the award
-- project; pg_net is already on there). Safe to run twice. Mail starts OFF.
--
-- How it works
--   Field staff build a sheet in Staff Connect -> each save is a row in
--   omr_requests (one row per version). "Client approved" sets status =
--   'approved' -> that version is locked here (the page cannot change it any
--   more) -> a trigger calls the OMR mail script (tools/omr-mail/Code.gs)
--   with a secret -> the script files spec + PNG + SVG + spec.json in the
--   creator's Drive folder, emails the creator, and reports back through
--   omr_mail_done(). Changes after approval are a new row, version + 1.
--
-- Turning it on (details in tools/omr-mail/README.md)
--   1. Run this file. Copy the secret it shows at the end.
--   2. Set up the script in the creator's Google account; paste its /exec link:
--        update public.omr_mail_config set script_url = 'https://script.google.com/.../exec';
--   3. Test:  update public.omr_mail_config set enabled = true, test_to = 'you@openlinksfoundation.org';
--   4. Live:  update public.omr_mail_config set test_to = null;
--   Stop:     update public.omr_mail_config set enabled = false;
-- ======================================================================

create extension if not exists pg_net;

-- ----------------------------------------------------------- the requests
create table if not exists public.omr_requests (
  id           uuid primary key default gen_random_uuid(),
  district     text not null,
  sheet_name   text not null,                     -- e.g. "FLN Baseline Class 3"
  family       text not null check (family in ('fln', 'scholarship')),
  version      int  not null default 1,
  status       text not null default 'draft' check (status in ('draft', 'approved')),
  spec         jsonb not null,                    -- what the field person chose (titles, fields, answers)
  layout       jsonb,                             -- geometry in mm, set on approval (for spec.json / CorelDraw)
  logo_file    text,                              -- omr-logos/<district>.png, or null when none is on file
  svg          text,                              -- clean SVG for the creator, set on approval
  png          text,                              -- preview PNG (data URL), set on approval
  created_by   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  approved_by  text,
  approved_at  timestamptz,
  mail_at      timestamptz,                       -- when the script last reported
  mail_note    text,                              -- "Sent to ...", "Test copy sent", or why not
  unique (district, sheet_name, version)
);
create index if not exists omr_requests_created_by on public.omr_requests (created_by, updated_at desc);

-- The page uses the public key, like the award pages: the UI shows people
-- their own requests; the lock below is what the database itself enforces.
alter table public.omr_requests enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'omr_requests' and policyname = 'omr requests readable') then
    create policy "omr requests readable" on public.omr_requests for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'omr_requests' and policyname = 'omr requests insertable') then
    create policy "omr requests insertable" on public.omr_requests for insert to anon, authenticated with check (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'omr_requests' and policyname = 'omr requests updatable') then
    create policy "omr requests updatable" on public.omr_requests for update to anon, authenticated using (true) with check (true);
  end if;
end $$;
grant select, insert, update on public.omr_requests to anon, authenticated;   -- no delete

-- ----------------------------------------------------------- the lock
-- Approved versions never change. A new row may not start out approved
-- without its files, and approval stamps the time itself.
create or replace function public.omr_requests_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and old.status = 'approved' then
    if current_setting('omr.mail_report', true) = 'on' then
      return new;                                   -- omr_mail_done() writing mail_at / mail_note
    end if;
    raise exception 'This OMR sheet version is approved and locked. Start a new version to change it.';
  end if;
  if new.status = 'approved' then
    if new.svg is null or new.png is null or new.layout is null then
      raise exception 'Approval needs the preview files.';
    end if;
    new.approved_at := now();
    new.mail_note   := 'Waiting for the mail script.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists omr_requests_guard_trg on public.omr_requests;
create trigger omr_requests_guard_trg
  before insert or update on public.omr_requests
  for each row execute function public.omr_requests_guard();

-- ----------------------------------------------------------- mail settings (locked)
create table if not exists public.omr_mail_config (
  id          int primary key default 1 check (id = 1),
  enabled     boolean not null default false,
  test_to     text,                                 -- when set, every email goes here only
  script_url  text,                                 -- the creator's Apps Script web link, ending /exec
  secret      text not null
);
insert into public.omr_mail_config (id, enabled, secret)
select 1, false, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
where not exists (select 1 from public.omr_mail_config);

alter table public.omr_mail_config enable row level security;
revoke all on public.omr_mail_config from anon, authenticated;

-- ----------------------------------------------------------- the hand-off
-- Called by the trigger below, and by you to retry one:
--   select public.omr_mail_send('<id>');
create or replace function public.omr_mail_send(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  cfg public.omr_mail_config%rowtype;
begin
  select * into cfg from public.omr_mail_config where id = 1;
  if not found or not cfg.enabled then return 'off'; end if;
  if coalesce(cfg.script_url, '') = '' then return 'no script'; end if;
  perform net.http_post(
    url     := cfg.script_url,
    body    := jsonb_build_object('id', p_id, 'secret', cfg.secret, 'test_to', nullif(cfg.test_to, '')),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 10000
  );
  return 'queued';
exception when others then
  return 'error: ' || sqlerrm;
end;
$$;

-- The script reports back here; it must give the secret.
create or replace function public.omr_mail_done(p_id uuid, p_secret text, p_note text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.omr_mail_config%rowtype;
begin
  select * into cfg from public.omr_mail_config where id = 1;
  if not found or p_secret is distinct from cfg.secret then return false; end if;
  perform set_config('omr.mail_report', 'on', true);
  update public.omr_requests set mail_at = now(), mail_note = left(p_note, 300) where id = p_id;
  return true;
end;
$$;

revoke all on function public.omr_mail_send(uuid) from public, anon, authenticated;
revoke all on function public.omr_mail_done(uuid, text, text) from public;
grant execute on function public.omr_mail_done(uuid, text, text) to anon, authenticated;

create or replace function public.omr_mail_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform public.omr_mail_send(new.id);
  return new;
exception when others then
  return new;            -- the approval stands even if the hand-off fails
end;
$$;

drop trigger if exists omr_mail_after_approve on public.omr_requests;
create trigger omr_mail_after_approve
  after insert or update on public.omr_requests
  for each row
  when (new.status = 'approved' and new.mail_at is null)
  execute function public.omr_mail_trigger();

-- ----------------------------------------------------------- checks
select enabled, test_to, script_url, secret from public.omr_mail_config;     -- the secret goes into the script
select tgname from pg_trigger where tgname in ('omr_requests_guard_trg', 'omr_mail_after_approve');
