-- New, empty database only. Paste all of this into Supabase's SQL Editor and run it once.
-- If any part fails, nothing is changed.
-- Made by scripts/build-setup-sql.mjs. Edit the migrations, not this file.
begin;

-- ═══ 001_initial_schema.sql ═══
-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ENUM types
create type user_role as enum ('admin', 'recruiter', 'hiring_manager', 'interviewer', 'observer');
create type job_status as enum ('draft', 'active', 'paused', 'closed');
create type application_status as enum ('active', 'rejected', 'hired', 'withdrawn');
create type pipeline_stage as enum ('applied', 'screening', 'interview', 'assessment', 'offer', 'hired', 'rejected');
create type interview_type as enum ('phone_screen', 'video', 'onsite', 'technical', 'hr');
create type interview_status as enum ('scheduled', 'completed', 'cancelled', 'rescheduled');
create type feedback_verdict as enum ('strong_yes', 'yes', 'no', 'strong_no');
create type offer_status as enum ('draft', 'pending_approval', 'approved', 'sent', 'accepted', 'declined', 'expired');
create type requisition_status as enum ('draft', 'accepted', 'rejected');
create type candidate_source as enum ('linkedin', 'email', 'referral', 'manual', 'other');

-- USERS (mirrors Supabase auth.users)
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  role user_role not null default 'recruiter',
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- JOBS
create table public.jobs (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  department text,
  location text,
  employment_type text default 'full_time',
  description text,
  requirements text,
  salary_min numeric,
  salary_max numeric,
  headcount int default 1,
  status job_status not null default 'draft',
  linkedin_job_url text,
  hiring_manager_id uuid references public.users(id),
  recruiter_id uuid references public.users(id),
  pipeline_stages text[] default array['applied','screening','interview','assessment','offer','hired','rejected'],
  created_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- CANDIDATES
create table public.candidates (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  email text,
  phone text,
  linkedin_url text,
  linkedin_profile jsonb,
  resume_url text,
  source candidate_source default 'manual',
  tags text[],
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- APPLICATIONS (candidate <-> job)
create table public.applications (
  id uuid primary key default uuid_generate_v4(),
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  stage pipeline_stage not null default 'applied',
  status application_status not null default 'active',
  rejection_reason text,
  applied_at timestamptz not null default now(),
  stage_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(candidate_id, job_id)
);

-- INTERVIEWS
create table public.interviews (
  id uuid primary key default uuid_generate_v4(),
  application_id uuid not null references public.applications(id) on delete cascade,
  type interview_type not null default 'video',
  title text,
  scheduled_at timestamptz not null,
  duration_min int not null default 60,
  meet_link text,
  location text,
  notes text,
  status interview_status not null default 'scheduled',
  created_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- INTERVIEW INTERVIEWERS (junction)
create table public.interview_interviewers (
  interview_id uuid references public.interviews(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  primary key (interview_id, user_id)
);

-- FEEDBACK / SCORECARDS
create table public.feedback (
  id uuid primary key default uuid_generate_v4(),
  interview_id uuid not null references public.interviews(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  submitted_by uuid not null references public.users(id),
  scorecard jsonb,
  overall_verdict feedback_verdict,
  notes text,
  is_submitted boolean not null default false,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(interview_id, submitted_by)
);

-- OFFERS
create table public.offers (
  id uuid primary key default uuid_generate_v4(),
  application_id uuid not null references public.applications(id) on delete cascade,
  salary numeric,
  currency text default 'INR',
  start_date date,
  expiry_date date,
  status offer_status not null default 'draft',
  letter_content text,
  letter_url text,
  additional_terms text,
  created_by uuid references public.users(id),
  approved_by uuid references public.users(id),
  sent_at timestamptz,
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- REQUISITIONS (from email parsing)
create table public.requisitions (
  id uuid primary key default uuid_generate_v4(),
  raw_email_id text,
  from_email text,
  subject text,
  raw_body text,
  parsed_title text,
  parsed_department text,
  parsed_location text,
  parsed_headcount int,
  parsed_description text,
  parsed_requirements text,
  status requisition_status not null default 'draft',
  reviewed_by uuid references public.users(id),
  reviewed_at timestamptz,
  rejection_reason text,
  job_id uuid references public.jobs(id),
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ACTIVITY LOG
create table public.activity_log (
  id uuid primary key default uuid_generate_v4(),
  application_id uuid references public.applications(id) on delete cascade,
  job_id uuid references public.jobs(id),
  actor_id uuid references public.users(id),
  action text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

-- COMMUNICATIONS
create table public.communications (
  id uuid primary key default uuid_generate_v4(),
  application_id uuid references public.applications(id) on delete cascade,
  type text not null,
  subject text,
  body text,
  recipient_email text,
  status text default 'sent',
  sent_at timestamptz not null default now()
);

-- INDEXES
create index idx_applications_job_id on public.applications(job_id);
create index idx_applications_candidate_id on public.applications(candidate_id);
create index idx_applications_stage on public.applications(stage);
create index idx_interviews_application_id on public.interviews(application_id);
create index idx_feedback_interview_id on public.feedback(interview_id);
create index idx_activity_log_application_id on public.activity_log(application_id);
create index idx_jobs_recruiter_id on public.jobs(recruiter_id);
create index idx_requisitions_status on public.requisitions(status);

-- updated_at trigger function
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger users_updated_at before update on public.users for each row execute function update_updated_at();
create trigger jobs_updated_at before update on public.jobs for each row execute function update_updated_at();
create trigger candidates_updated_at before update on public.candidates for each row execute function update_updated_at();
create trigger interviews_updated_at before update on public.interviews for each row execute function update_updated_at();
create trigger feedback_updated_at before update on public.feedback for each row execute function update_updated_at();
create trigger offers_updated_at before update on public.offers for each row execute function update_updated_at();

-- Auto-create user profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.email,
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS: Enable on all tables
alter table public.users enable row level security;
alter table public.jobs enable row level security;
alter table public.candidates enable row level security;
alter table public.applications enable row level security;
alter table public.interviews enable row level security;
alter table public.interview_interviewers enable row level security;
alter table public.feedback enable row level security;
alter table public.offers enable row level security;
alter table public.requisitions enable row level security;
alter table public.activity_log enable row level security;
alter table public.communications enable row level security;

-- Helper: get current user role
create or replace function public.current_user_role()
returns user_role as $$
  select role from public.users where id = auth.uid();
$$ language sql security definer stable;

-- RLS POLICIES

-- users: everyone sees active users; only admin can manage
create policy "users_select" on public.users for select using (auth.uid() is not null);
create policy "users_update_self" on public.users for update using (auth.uid() = id);
create policy "users_admin_all" on public.users for all using (current_user_role() = 'admin');

-- jobs: admin sees all; recruiter sees assigned only; HM sees assigned
create policy "jobs_admin_all" on public.jobs for all using (current_user_role() = 'admin');
create policy "jobs_recruiter_select" on public.jobs for select using (
  current_user_role() = 'recruiter' and recruiter_id = auth.uid()
);
create policy "jobs_recruiter_update" on public.jobs for update using (
  current_user_role() = 'recruiter' and recruiter_id = auth.uid()
);
create policy "jobs_hm_select" on public.jobs for select using (
  current_user_role() = 'hiring_manager' and hiring_manager_id = auth.uid()
);
create policy "jobs_interviewer_select" on public.jobs for select using (
  current_user_role() in ('interviewer', 'observer')
);

-- applications: follow job access
create policy "applications_admin_all" on public.applications for all using (current_user_role() = 'admin');
create policy "applications_recruiter" on public.applications for all using (
  current_user_role() = 'recruiter' and
  exists (select 1 from public.jobs where id = job_id and recruiter_id = auth.uid())
);
create policy "applications_hm_select" on public.applications for select using (
  current_user_role() = 'hiring_manager' and
  exists (select 1 from public.jobs where id = job_id and hiring_manager_id = auth.uid())
);

-- candidates: recruiter and admin
create policy "candidates_admin_all" on public.candidates for all using (current_user_role() = 'admin');
create policy "candidates_recruiter_all" on public.candidates for all using (current_user_role() = 'recruiter');
create policy "candidates_hm_select" on public.candidates for select using (current_user_role() = 'hiring_manager');
create policy "candidates_interviewer_select" on public.candidates for select using (current_user_role() = 'interviewer');

-- interviews: recruiter and admin manage; interviewers see their own
create policy "interviews_admin_all" on public.interviews for all using (current_user_role() = 'admin');
create policy "interviews_recruiter_all" on public.interviews for all using (current_user_role() = 'recruiter');
create policy "interviews_hm_select" on public.interviews for select using (current_user_role() = 'hiring_manager');
create policy "interviews_interviewer_select" on public.interviews for select using (
  current_user_role() = 'interviewer' and
  exists (select 1 from public.interview_interviewers where interview_id = id and user_id = auth.uid())
);

-- feedback: blind policy — interviewers see others only after submitting
create policy "feedback_admin_all" on public.feedback for all using (current_user_role() = 'admin');
create policy "feedback_recruiter_select" on public.feedback for select using (current_user_role() in ('recruiter', 'hiring_manager'));
create policy "feedback_own_all" on public.feedback for all using (submitted_by = auth.uid());
create policy "feedback_interviewer_select_after_submit" on public.feedback for select using (
  current_user_role() = 'interviewer' and
  exists (
    select 1 from public.feedback f2
    where f2.interview_id = interview_id and f2.submitted_by = auth.uid() and f2.is_submitted = true
  )
);

-- offers: recruiter and admin
create policy "offers_admin_all" on public.offers for all using (current_user_role() = 'admin');
create policy "offers_recruiter_all" on public.offers for all using (current_user_role() = 'recruiter');
create policy "offers_hm_select" on public.offers for select using (current_user_role() = 'hiring_manager');

-- requisitions: admin only
create policy "requisitions_admin_all" on public.requisitions for all using (current_user_role() = 'admin');

-- activity_log: follow application access
create policy "activity_log_admin_all" on public.activity_log for all using (current_user_role() = 'admin');
create policy "activity_log_recruiter" on public.activity_log for select using (current_user_role() in ('recruiter', 'hiring_manager', 'interviewer'));

-- communications: admin and recruiter
create policy "communications_admin_recruiter" on public.communications for all using (current_user_role() in ('admin', 'recruiter'));

-- ═══ 002_panel_emails.sql ═══
-- Add per-job interview panel (email list, not ATS user profiles)
alter table jobs add column if not exists panel_emails text[] default '{}';

-- Store who was actually invited to each interview
alter table interviews add column if not exists attendee_emails text[] default '{}';

-- ═══ 003_rounds.sql ═══
-- Per-job interview rounds (replaces hardcoded pipeline middle stages)
alter table jobs add column if not exists rounds jsonb not null default '[]'::jsonb;

-- ═══ 004_assignments.sql ═══
-- Named assignment links per job (max 2)
alter table jobs add column if not exists assignment_links jsonb not null default '[]'::jsonb;

-- Track how many times each link was sent to each candidate
alter table applications add column if not exists assignment_sends jsonb not null default '[]'::jsonb;

-- ═══ 005_offer_module.sql ═══
-- Offer module, step 1: account security, offer access, approval and levels.
-- Run once in the Supabase SQL editor, as a whole. It is one transaction: if any part fails, nothing changes.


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

-- ═══ 006_access_fixes.sql ═══
-- Fixes to the original rules, found while preparing a new database.


-- ── 1. Custom interview rounds ───────────────────────────────────────────────
-- A round's id is saved as the candidate's stage, but the old type only allowed seven fixed words.
alter table public.applications alter column stage drop default;
alter table public.applications alter column stage type text using stage::text;
alter table public.applications alter column stage set default 'applied';

-- ── 2. Hiring managers see their own roles only ──────────────────────────────
-- These run with full access so one table's rule can check another without looping.
create or replace function public.manages_application(app uuid)
returns boolean as $$
  select exists (
    select 1 from public.applications a join public.jobs j on j.id = a.job_id
    where a.id = app and j.hiring_manager_id = auth.uid()
  );
$$ language sql security definer stable set search_path = public;

create or replace function public.manages_candidate(cand uuid)
returns boolean as $$
  select exists (
    select 1 from public.applications a join public.jobs j on j.id = a.job_id
    where a.candidate_id = cand and j.hiring_manager_id = auth.uid()
  );
$$ language sql security definer stable set search_path = public;

drop policy "candidates_hm_select" on public.candidates;
create policy "candidates_hm_select" on public.candidates for select using (
  current_user_role() = 'hiring_manager' and manages_candidate(id)
);
drop policy "interviews_hm_select" on public.interviews;
create policy "interviews_hm_select" on public.interviews for select using (
  current_user_role() = 'hiring_manager' and manages_application(application_id)
);

-- ── 3. Feedback ──────────────────────────────────────────────────────────────
-- The old rule checked the feedback table from inside its own rule, so every read and save failed.
create or replace function public.has_submitted_feedback(interview uuid)
returns boolean as $$
  select exists (
    select 1 from public.feedback f
    where f.interview_id = interview and f.submitted_by = auth.uid() and f.is_submitted
  );
$$ language sql security definer stable set search_path = public;

drop policy "feedback_recruiter_select" on public.feedback;
create policy "feedback_recruiter_select" on public.feedback for select using (current_user_role() = 'recruiter');
create policy "feedback_hm_select" on public.feedback for select using (
  current_user_role() = 'hiring_manager' and manages_application(application_id)
);
drop policy "feedback_own_all" on public.feedback;
create policy "feedback_own_all" on public.feedback for all using (
  submitted_by = auth.uid() and current_user_role() is not null
);
drop policy "feedback_interviewer_select_after_submit" on public.feedback;
create policy "feedback_interviewer_select_after_submit" on public.feedback for select using (
  current_user_role() = 'interviewer' and has_submitted_feedback(interview_id)
);

-- ── 4. Activity log ──────────────────────────────────────────────────────────
-- Only admins could add entries, so everyone else's actions went unrecorded.
create policy "activity_log_insert_own" on public.activity_log for insert with check (
  actor_id = auth.uid() and current_user_role() is not null and action not like 'offer%'
);

-- ── 5. Table access ──────────────────────────────────────────────────────────
-- Newer Supabase projects may not open new tables to the app automatically.
-- The rules above still decide which rows each person gets. Signed-out visitors get nothing.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke all on all tables in schema public from anon;

-- ═══ 007_keep_offers.sql ═══
-- A candidate with an offer cannot be deleted, so the offer record cannot vanish with them.

alter table public.offers drop constraint offers_application_id_fkey;
alter table public.offers add constraint offers_application_id_fkey
  foreign key (application_id) references public.applications(id) on delete restrict;

-- ═══ 008_team_access_and_feedback.sql ═══
-- Team access, rejection rounds and feedback. Safe to run whether or not 007 was run.

-- ── 1. Recruiters ──
-- Recruiters see and change only the jobs they are on. A job can have two recruiters.
-- Admins still see everything. Hiring managers are unchanged.


alter table public.jobs add column second_recruiter_id uuid references public.users(id);
create index idx_jobs_second_recruiter_id on public.jobs(second_recruiter_id);

-- These run with full access so one table's rule can check another without looping.
create or replace function public.recruits_job(job uuid)
returns boolean as $$
  select public.current_user_role() = 'recruiter' and exists (
    select 1 from public.jobs j where j.id = job and auth.uid() in (j.recruiter_id, j.second_recruiter_id)
  );
$$ language sql security definer stable set search_path = public;

create or replace function public.recruits_application(app uuid)
returns boolean as $$
  select exists (select 1 from public.applications a where a.id = app and public.recruits_job(a.job_id));
$$ language sql security definer stable set search_path = public;

create or replace function public.recruits_candidate(cand uuid)
returns boolean as $$
  select exists (select 1 from public.applications a where a.candidate_id = cand and public.recruits_job(a.job_id));
$$ language sql security definer stable set search_path = public;

-- A new candidate has no job for a moment, between being saved and being added to one.
create or replace function public.candidate_has_no_job(cand uuid)
returns boolean as $$
  select not exists (select 1 from public.applications a where a.candidate_id = cand);
$$ language sql security definer stable set search_path = public;

-- Jobs. A recruiter who creates one is always on it.
drop policy "jobs_recruiter_select" on public.jobs;
create policy "jobs_recruiter_select" on public.jobs for select using (
  current_user_role() = 'recruiter' and auth.uid() in (recruiter_id, second_recruiter_id)
);
drop policy "jobs_recruiter_update" on public.jobs;
create policy "jobs_recruiter_update" on public.jobs for update using (
  current_user_role() = 'recruiter' and auth.uid() in (recruiter_id, second_recruiter_id)
);
create policy "jobs_recruiter_insert" on public.jobs for insert with check (
  current_user_role() = 'recruiter' and recruiter_id = auth.uid()
);

drop policy "applications_recruiter" on public.applications;
create policy "applications_recruiter" on public.applications for all using (recruits_job(job_id));

drop policy "candidates_recruiter_all" on public.candidates;
create policy "candidates_recruiter_select" on public.candidates for select using (
  current_user_role() = 'recruiter' and (recruits_candidate(id) or candidate_has_no_job(id))
);
create policy "candidates_recruiter_insert" on public.candidates for insert with check (current_user_role() = 'recruiter');
create policy "candidates_recruiter_update" on public.candidates for update using (
  current_user_role() = 'recruiter' and (recruits_candidate(id) or candidate_has_no_job(id))
);

drop policy "interviews_recruiter_all" on public.interviews;
create policy "interviews_recruiter_all" on public.interviews for all using (recruits_application(application_id));

drop policy "feedback_recruiter_select" on public.feedback;
create policy "feedback_recruiter_select" on public.feedback for select using (recruits_application(application_id));

drop policy "offers_staff_select" on public.offers;
create policy "offers_staff_select" on public.offers for select using (
  current_user_role() = 'admin' or recruits_application(application_id)
);

drop policy "activity_log_recruiter" on public.activity_log;
create policy "activity_log_recruiter" on public.activity_log for select using (
  recruits_job(job_id) or recruits_application(application_id)
);

drop policy "communications_admin_recruiter" on public.communications;
create policy "communications_admin_recruiter" on public.communications for all using (
  current_user_role() = 'admin' or recruits_application(application_id)
);

-- ── 2. The round someone was rejected from ──
-- Recorded here, so it is right whichever screen the rejection came from.
alter table public.applications
  add column rejected_from_stage text,
  add column rejected_from_name text,
  add column rejected_at timestamptz;

create or replace function public.stage_name(job uuid, stage text)
returns text as $$
  select coalesce(
    (select r->>'name' from public.jobs j, jsonb_array_elements(j.rounds) r where j.id = job and r->>'id' = stage limit 1),
    initcap(replace(stage, '_', ' '))
  );
$$ language sql security definer stable set search_path = public;

create or replace function public.record_rejection()
returns trigger as $$
begin
  if new.stage <> 'rejected' then
    new.rejected_from_stage := null; new.rejected_from_name := null; new.rejected_at := null; new.rejection_reason := null;
  elsif tg_op = 'INSERT' then
    new.rejected_at := now();
  elsif old.stage <> 'rejected' then
    new.rejected_from_stage := coalesce(new.rejected_from_stage, old.stage);
    new.rejected_from_name := public.stage_name(new.job_id, new.rejected_from_stage);
    new.rejected_at := now();
  elsif new.rejected_from_stage is distinct from old.rejected_from_stage then
    new.rejected_from_name := public.stage_name(new.job_id, new.rejected_from_stage);
  end if;
  return new;
end;
$$ language plpgsql set search_path = public;

-- People already rejected: take the round from the activity log.
update public.applications a
set rejected_from_stage = l.payload->>'from',
    rejected_from_name = public.stage_name(a.job_id, l.payload->>'from'),
    rejected_at = l.created_at
from (
  select distinct on (application_id) application_id, payload, created_at from public.activity_log
  where action = 'stage_changed' and payload->>'to' = 'rejected' order by application_id, created_at desc
) l
where l.application_id = a.id and a.stage = 'rejected';

create trigger applications_record_rejection before insert or update on public.applications
  for each row execute function public.record_rejection();

-- ── 3. Interviews know their round and interviewers ──
alter table public.interviews
  add column round_id text,
  add column round_name text,
  add column interviewer_emails text[] not null default '{}';

-- ── 4. Feedback arrival time ──
-- Always the moment it reached the system, whatever stage the candidate is in. It never changes afterwards.
create or replace function public.stamp_feedback()
returns trigger as $$
begin
  if tg_op = 'UPDATE' and old.is_submitted then
    new.is_submitted := true;
    new.submitted_at := old.submitted_at;
  else
    new.submitted_at := case when new.is_submitted then now() end;
  end if;
  new.updated_at := now();
  return new;
end;
$$ language plpgsql set search_path = public;
create trigger feedback_stamp before insert or update on public.feedback
  for each row execute function public.stamp_feedback();

-- ── 5. Interviewers see only the interviews they are on ──
create or replace function public.is_interviewer(iv uuid)
returns boolean as $$
  select exists (
    select 1 from public.interviews i join public.users u on u.id = auth.uid() and u.is_active
    where i.id = iv and (
      lower(u.email) = any (i.interviewer_emails)
      or exists (select 1 from public.interview_interviewers x where x.interview_id = i.id and x.user_id = u.id)
    )
  );
$$ language sql security definer stable set search_path = public;
create or replace function public.interviews_application(app uuid)
returns boolean as $$
  select exists (select 1 from public.interviews i where i.application_id = app and public.is_interviewer(i.id));
$$ language sql security definer stable set search_path = public;
create or replace function public.interviews_candidate(cand uuid)
returns boolean as $$
  select exists (select 1 from public.applications a where a.candidate_id = cand and public.interviews_application(a.id));
$$ language sql security definer stable set search_path = public;
create or replace function public.interviews_job(job uuid)
returns boolean as $$
  select exists (select 1 from public.applications a where a.job_id = job and public.interviews_application(a.id));
$$ language sql security definer stable set search_path = public;

drop policy "interviews_interviewer_select" on public.interviews;
create policy "interviews_interviewer_select" on public.interviews for select using (is_interviewer(id));
create policy "applications_interviewer_select" on public.applications for select using (interviews_application(id));
drop policy "candidates_interviewer_select" on public.candidates;
create policy "candidates_interviewer_select" on public.candidates for select using (interviews_candidate(id));
drop policy "jobs_interviewer_select" on public.jobs;
create policy "jobs_interviewer_select" on public.jobs for select using (
  current_user_role() = 'observer' or (current_user_role() = 'interviewer' and interviews_job(id))
);

-- Feedback only on an interview the person can open. They see others' once theirs is in.
drop policy "feedback_own_all" on public.feedback;
create policy "feedback_own_all" on public.feedback for all
  using (submitted_by = auth.uid() and current_user_role() is not null)
  with check (
    submitted_by = auth.uid() and current_user_role() is not null
    and exists (select 1 from public.interviews i where i.id = interview_id and i.application_id = feedback.application_id)
  );
drop policy "feedback_interviewer_select_after_submit" on public.feedback;
create policy "feedback_interviewer_select_after_submit" on public.feedback for select using (
  current_user_role() in ('interviewer', 'hiring_manager') and has_submitted_feedback(interview_id)
);

-- ── 6. A candidate with an offer cannot be deleted (same as 007) ──
alter table public.offers drop constraint if exists offers_application_id_fkey;
alter table public.offers add constraint offers_application_id_fkey
  foreign key (application_id) references public.applications(id) on delete restrict;

-- ── 7. Feedback stays with the person ──
-- It is there if they come back for another role.
-- All feedback for one candidate, from every role they were considered for.
-- Open to admins, and to recruiters and hiring managers who have this candidate on one of their own jobs.
-- Matches on email too, in case the person was added twice. No offers or pay.
create or replace function public.candidate_feedback(cand uuid)
returns table (
  id uuid, interview_id uuid, application_id uuid, round_name text, given_by text, verdict feedback_verdict,
  scorecard jsonb, notes text, submitted_at timestamptz, interviewed_at timestamptz, job_title text, job_location text
) as $$
  select f.id, f.interview_id, f.application_id, i.round_name, u.name, f.overall_verdict,
         f.scorecard, f.notes, f.submitted_at, i.scheduled_at, j.title, j.location
  from public.feedback f
  join public.interviews i on i.id = f.interview_id
  join public.applications a on a.id = f.application_id
  join public.jobs j on j.id = a.job_id
  join public.users u on u.id = f.submitted_by
  where f.is_submitted
    and (
      public.current_user_role() = 'admin'
      or (public.current_user_role() = 'recruiter' and public.recruits_candidate(cand))
      or (public.current_user_role() = 'hiring_manager' and public.manages_candidate(cand))
    )
    and a.candidate_id in (
      select c.id from public.candidates c
      where c.id = cand or lower(c.email) = (select lower(x.email) from public.candidates x where x.id = cand)
    )
  order by f.submitted_at desc;
$$ language sql security definer stable set search_path = public;
revoke all on function public.candidate_feedback(uuid) from public;
grant execute on function public.candidate_feedback(uuid) to authenticated;

-- Removing someone from a job used to delete their feedback with them. Now it is refused.
alter table public.feedback drop constraint feedback_application_id_fkey;
alter table public.feedback add constraint feedback_application_id_fkey
  foreign key (application_id) references public.applications(id) on delete restrict;
alter table public.feedback drop constraint feedback_interview_id_fkey;
alter table public.feedback add constraint feedback_interview_id_fkey
  foreign key (interview_id) references public.interviews(id) on delete restrict;

commit;
