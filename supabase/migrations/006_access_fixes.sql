-- Fixes to the original rules, found while preparing a new database.
begin;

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

commit;
