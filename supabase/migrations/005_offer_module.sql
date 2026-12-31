-- Offer module, step 1: account security, offer access, approval and levels.
-- Run once in the Supabase SQL editor, as a whole. It is one transaction: if any part fails, nothing changes.
begin;

-- ── 1. Accounts ──────────────────────────────────────────────────────────────

-- A deactivated or never-approved account has no role, so every policy below refuses it.
create or replace function public.current_user_role()
returns user_role as $$
  select role from public.users where id = auth.uid() and is_active;
$$ language sql security definer stable set search_path = public;

-- Signing in no longer makes someone a recruiter. New accounts wait until an admin invites them.
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, name, email, avatar_url, role, is_active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.email,
    new.raw_user_meta_data->>'avatar_url',
    'observer',
    false
  );
  return new;
end;
$$ language plpgsql security definer set search_path = public;

-- People can edit their own profile, but not their own access.
create or replace function public.guard_user_access()
returns trigger as $$
begin
  if auth.uid() is not null
     and coalesce(public.current_user_role()::text, '') <> 'admin'
     and (new.id, new.role, new.is_active, new.email) is distinct from (old.id, old.role, old.is_active, old.email)
  then
    raise exception 'Only an admin can change a role, email or active status';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists users_guard_access on public.users;
create trigger users_guard_access before update on public.users
  for each row execute function public.guard_user_access();

drop policy if exists "users_select" on public.users;
create policy "users_select" on public.users for select using (
  id = auth.uid() or current_user_role() is not null
);

-- ── 2. Recruiters see every role ─────────────────────────────────────────────

drop policy if exists "jobs_recruiter_select" on public.jobs;
create policy "jobs_recruiter_select" on public.jobs for select using (current_user_role() = 'recruiter');

drop policy if exists "applications_recruiter" on public.applications;
create policy "applications_recruiter" on public.applications for all using (current_user_role() = 'recruiter');

-- ── 3. Job levels and notice period ──────────────────────────────────────────

create table public.job_levels (
  id uuid primary key default uuid_generate_v4(),
  sort_order int not null unique,
  code text not null,
  titles text not null,
  notice_months int not null check (notice_months between 0 and 12)
);
insert into public.job_levels (sort_order, code, titles, notice_months) values
  (10,  'L1',    'Specialist / Copy / Visualiser', 2),
  (20,  'L2',    'Senior Specialist / Senior Copy / Senior Visualiser', 2),
  (25,  'L2–L3', 'Lead / Copy Supervisor / Art Director', 2),
  (30,  'L3',    'Manager / Senior Copy Supervisor / Senior Art Director', 2),
  (40,  'L4',    'Group Head / Senior Manager / ACD', 3),
  (50,  'L5',    'Associate Director', 3),
  (60,  'L6',    'Business Director', 3),
  (70,  'L7',    'AVP / CD', 3),
  (80,  'L8',    'VP / Senior CD', 3),
  (90,  'L9',    'SVP / ECD', 3),
  (100, 'L10',   'EVP / NCD', 3);

alter table public.job_levels enable row level security;
create policy "job_levels_select" on public.job_levels for select using (current_user_role() is not null);
create policy "job_levels_admin" on public.job_levels for all using (current_user_role() = 'admin');

-- ── 4. Who approves offers ───────────────────────────────────────────────────

create table public.offer_settings (
  id boolean primary key default true check (id),
  approver_id uuid references public.users(id),
  backup_approver_id uuid references public.users(id),
  updated_by uuid references public.users(id),
  updated_at timestamptz not null default now(),
  check (approver_id is distinct from backup_approver_id or approver_id is null)
);
insert into public.offer_settings (id) values (true);

alter table public.offer_settings enable row level security;
create policy "offer_settings_select" on public.offer_settings for select using (current_user_role() is not null);
-- No write policy: the app's server saves it after checking the person is an admin.

-- ── 5. Offers ────────────────────────────────────────────────────────────────

alter table public.offers
  add column candidate_name text,
  add column candidate_email text,
  add column home_address text,
  add column job_title text,
  add column city text,
  add column level_id uuid references public.job_levels(id),
  add column notice_months int,
  add column ctc numeric,
  add column annual_bonus numeric not null default 0,
  add column performance_bonus numeric not null default 0,
  add column pf_choice text check (pf_choice in ('percent', 'flat')),
  add column pay jsonb,
  add column pay_rule text,
  add column version int not null default 1,
  add column submitted_at timestamptz,
  add column approved_at timestamptz,
  add column return_note text;

-- The database itself refuses an offer that went out without approval.
alter table public.offers add constraint offers_need_approval
  check (status not in ('approved', 'sent', 'accepted') or approved_by is not null) not valid;

-- One live offer per candidate and role.
create unique index offers_one_live on public.offers (application_id)
  where status not in ('declined', 'expired');

drop policy if exists "offers_admin_all" on public.offers;
drop policy if exists "offers_recruiter_all" on public.offers;
drop policy if exists "offers_hm_select" on public.offers;

create policy "offers_staff_select" on public.offers for select using (
  current_user_role() in ('admin', 'recruiter')
);
create policy "offers_hm_select" on public.offers for select using (
  current_user_role() = 'hiring_manager' and exists (
    select 1 from public.applications a join public.jobs j on j.id = a.job_id
    where a.id = application_id and j.hiring_manager_id = auth.uid()
  )
);
create policy "offers_approver_select" on public.offers for select using (
  current_user_role() is not null and exists (
    select 1 from public.offer_settings s where auth.uid() in (s.approver_id, s.backup_approver_id)
  )
);
-- No write policies: offers change only through the app's server, which checks every step.

create table public.offer_events (
  id uuid primary key default uuid_generate_v4(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  actor_id uuid references public.users(id),
  event text not null,
  note text,
  created_at timestamptz not null default now()
);
create index idx_offer_events_offer_id on public.offer_events(offer_id);
alter table public.offer_events enable row level security;
-- Visible to whoever can see the offer itself.
create policy "offer_events_select" on public.offer_events for select using (
  exists (select 1 from public.offers o where o.id = offer_id)
);

-- ── 6. Pay out of the activity log ───────────────────────────────────────────

update public.activity_log set payload = payload - 'salary'
  where action like 'offer%' and payload ? 'salary';

drop policy if exists "activity_log_recruiter" on public.activity_log;
create policy "activity_log_recruiter" on public.activity_log for select using (current_user_role() = 'recruiter');
create policy "activity_log_hm" on public.activity_log for select using (
  current_user_role() = 'hiring_manager' and (
    exists (select 1 from public.jobs j where j.id = activity_log.job_id and j.hiring_manager_id = auth.uid())
    or exists (
      select 1 from public.applications a join public.jobs j on j.id = a.job_id
      where a.id = activity_log.application_id and j.hiring_manager_id = auth.uid()
    )
  )
);
create policy "activity_log_interviewer" on public.activity_log for select using (
  current_user_role() = 'interviewer' and action not like 'offer%'
);

commit;
