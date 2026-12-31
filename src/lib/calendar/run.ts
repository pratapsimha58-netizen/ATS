import type { SupabaseClient } from '@supabase/supabase-js'
import { recentInterviews } from '@/lib/rec1'
import { cvFrom, nameOf, planSync, roundOf, roundReached, type Invite, type KnownApp, type RoundLite } from './match'

const MARK = 'From calendar: '
const keyIn = (notes: string | null) => notes?.split(MARK)[1]?.trim() ?? ''
type Job = { id: string; title: string; location: string | null; rounds: RoundLite[] }

function must<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(error.message)
  return data as NonNullable<T>
}

function interviewRow(applicationId: string, m: Invite, round: RoundLite | null, by: string | null) {
  const upcoming = Date.parse(m.start) > Date.now()
  const mins = m.end ? Math.round((Date.parse(m.end) - Date.parse(m.start)) / 60_000) : 30
  return {
    application_id: applicationId, type: /in\s*-?\s*person/i.test(m.title) ? 'onsite' : 'video', title: m.title,
    scheduled_at: m.start, duration_min: mins, meet_link: m.meetLink ?? null, location: m.location ?? null,
    status: upcoming ? 'scheduled' : 'completed', created_by: by,
    round_id: round?.id ?? null, round_name: round?.name ?? null, interviewer_emails: m.interviewers ?? [],
    notes: `${upcoming || m.held ? '' : 'No meeting notes found, so check it took place. '}${MARK}${m.key}`,
  }
}

async function addPerson(db: SupabaseClient, email: string, name: string, jobId: string, stage: string, meetings: Invite[], rounds: RoundLite[], by: string | null) {
  const old = must(await db.from('candidates').select('id').ilike('email', email.replace(/[%_\\]/g, '\\$&')).limit(1))
  const id = old[0]?.id ?? must(await db.from('candidates').insert({
    name, email, source: 'other', resume_url: cvFrom(meetings), notes: 'Added from calendar invites.',
  }).select('id').single()).id
  const app = must(await db.from('applications').insert({
    candidate_id: id, job_id: jobId, stage, applied_at: meetings[0].start, stage_updated_at: meetings[meetings.length - 1].start,
  }).select('id').single())
  must(await db.from('interviews').insert(meetings.map((m) => interviewRow(app.id, m, roundOf(m, meetings, rounds), by))))
}

async function load(db: SupabaseClient) {
  const [jobs, apps, interviews, people] = await Promise.all([
    db.from('jobs').select('id, title, location, rounds').eq('status', 'active').then(must) as Promise<Job[]>,
    db.from('applications').select('id, stage, candidate:candidates(email), job:jobs(id, title, location, rounds)')
      .order('stage_updated_at', { ascending: false }).limit(5000).then(must),
    db.from('interviews').select('id, title, notes, scheduled_at, status, application_id, round_id, interviewer_emails').like('notes', `%${MARK}%`)
      .order('scheduled_at', { ascending: false }).limit(5000).then(must),
    db.from('candidates').select('email, applications(id)').not('email', 'is', null).limit(5000).then(must),
  ])
  return {
    jobs: jobs.map((j) => ({ ...j, rounds: j.rounds ?? [] })),
    apps: (apps as unknown as { id: string; stage: string; candidate: { email: string | null } | null; job: Job }[])
      .filter((a) => a.candidate?.email)
      .map((a): KnownApp => ({ id: a.id, stage: a.stage, email: a.candidate!.email!.toLowerCase(), job: { ...a.job, rounds: a.job.rounds ?? [] } })),
    removed: people.filter((p) => !p.applications.length).map((p) => p.email!.toLowerCase()),
    known: interviews.map((i) => ({ id: i.id, key: keyIn(i.notes), start: i.scheduled_at, status: i.status, applicationId: i.application_id,
      title: i.title ?? '', held: !i.notes?.startsWith('No meeting notes'), roundId: i.round_id, interviewers: i.interviewer_emails })),
  }
}

export async function syncCalendars(db: SupabaseClient, by: string | null) {
  const [feed, state] = await Promise.all([recentInterviews(), load(db)])
  const plan = planSync(feed.meetings, feed.cancelled, state.jobs, state.apps, state.known, state.removed)
  const failed: string[] = []
  const attempt = async (what: string, run: () => Promise<unknown>) => {
    try { await run() } catch (e) { console.error('[calendar]', what, e); failed.push(what) }
  }
  for (const p of plan.create) await attempt(`${p.name} could not be added`, () => addPerson(db, p.email, p.name, p.jobId, p.stage, p.meetings, state.jobs.find((j) => j.id === p.jobId)?.rounds ?? [], by))
  if (plan.addInterviews.length) await attempt('Some interviews could not be added', async () =>
    must(await db.from('interviews').insert(plan.addInterviews.map((a) => interviewRow(a.applicationId, a.meeting, a.round, by)))))
  for (const r of plan.reschedule) await attempt('A new interview time could not be saved', async () =>
    must(await db.from('interviews').update({ scheduled_at: r.start, status: Date.parse(r.start) > Date.now() ? 'scheduled' : 'completed' }).eq('id', r.id)))
  for (const f of plan.fill) await attempt('Some interview details could not be updated', async () =>
    must(await db.from('interviews').update({
      ...(f.round ? { round_id: f.round.id, round_name: f.round.name } : {}), ...(f.interviewers ? { interviewer_emails: f.interviewers } : {}),
    }).eq('id', f.id).select('id')))
  if (plan.cancel.length) await attempt('Some cancelled interviews could not be marked', async () =>
    must(await db.from('interviews').update({ status: 'cancelled' }).in('id', plan.cancel)))
  for (const m of plan.move) await attempt('Someone could not be moved forward', async () => {
    // Skip if a person moved them in the meantime.
    const moved = must(await db.from('applications').update({ stage: m.to, stage_updated_at: m.at }).eq('id', m.applicationId).eq('stage', m.from).select('id, job_id'))
    if (moved[0]) must(await db.from('activity_log').insert({
      application_id: m.applicationId, job_id: moved[0].job_id, actor_id: by, action: 'stage_changed', payload: { from: m.from, to: m.to, source: 'calendar' },
    }))
  })
  return {
    added: plan.create.length, interviews: plan.addInterviews.length, moved: plan.move.length,
    rescheduled: plan.reschedule.length, cancelled: plan.cancel.length, unsure: plan.unsure, problems: [...feed.problems, ...failed],
  }
}

/** A person chose the job for someone the rules could not place. */
export async function placeCandidate(db: SupabaseClient, by: string, email: string, jobId: string) {
  const feed = await recentInterviews()
  const meetings = feed.meetings.filter((m) => m.email === email).sort((a, b) => a.start.localeCompare(b.start))
  if (!meetings.length) return false
  const job = must(await db.from('jobs').select('rounds').eq('id', jobId).single())
  await addPerson(db, email, nameOf(meetings[meetings.length - 1]), jobId, roundReached(meetings, job.rounds ?? [])?.id ?? 'applied', meetings, job.rounds ?? [], by)
  return true
}
