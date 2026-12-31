-- Team access, rejection rounds and feedback. Safe to run whether or not 007 was run.

-- ── 1. Recruiters ──
-- Recruiters see and change only the jobs they are on. A job can have two recruiters.
-- Admins still see everything. Hiring managers are unchanged.
begin;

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
