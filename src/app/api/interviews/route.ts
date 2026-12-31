import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { sendInterviewInvite } from '@/lib/email'
import { roundFor } from '@/lib/feedback'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()

  let query = supabase
    .from('interviews')
    .select(`
      *,
      application:applications(
        *,
        candidate:candidates(*),
        job:jobs(id,title)
      ),
      interviewers:interview_interviewers(user:users(id,name,email,avatar_url))
    `)
    .gte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(50)

  if (profile?.role === 'interviewer') {
    const { data: myInterviews } = await supabase
      .from('interview_interviewers')
      .select('interview_id')
      .eq('user_id', user.id)
    const ids = (myInterviews ?? []).map((i) => i.interview_id)
    if (ids.length === 0) return NextResponse.json([])
    query = query.in('id', ids) as typeof query
  }

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { attendee_emails, application_id, ...interviewData } = body

  // Fetch application with candidate + job (including rounds for auto-advance)
  const { data: app } = await supabase
    .from('applications')
    .select('*, candidate:candidates(name,email), job:jobs(id,title,rounds)')
    .eq('id', application_id)
    .single()

  if (!app) return NextResponse.json({ error: 'Application not found' }, { status: 404 })

  const candidate = app.candidate as { name: string; email?: string }
  const job = app.job as { id: string; title: string; rounds?: { id: string; type: string; name: string }[] }
  const round = (job.rounds ?? []).find((r) => r.id === interviewData.round_id && r.type === 'interview') ?? roundFor(app.stage, job.rounds ?? [])

  // Build full attendee list: candidate + selected panel emails (dedup)
  const panelEmails: string[] = Array.isArray(attendee_emails) ? attendee_emails : []
  const allEmails = Array.from(new Set([
    ...(candidate.email ? [candidate.email] : []),
    ...panelEmails,
  ]))

  // Create interview record
  const { data: interview, error } = await supabase
    .from('interviews')
    .insert({
      ...interviewData,
      application_id,
      created_by: user.id,
      attendee_emails: allEmails,
      interviewer_emails: panelEmails.map((e) => e.toLowerCase()),
      round_id: round?.id ?? null,
      round_name: round?.name ?? null,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Auto-advance: if candidate is in 'applied', move to first round (or 'screening')
  if (app.stage === 'applied') {
    const firstRound = job.rounds?.[0]
    const nextStage = firstRound ? firstRound.id : 'screening'
    const { error: stageErr } = await supabase
      .from('applications')
      .update({ stage: nextStage, stage_updated_at: new Date().toISOString() })
      .eq('id', application_id)
    if (stageErr) console.error('[auto-advance] Stage update failed:', stageErr.message, stageErr)
  }

  // Log activity
  await supabase.from('activity_log').insert({
    application_id,
    job_id: app.job_id,
    actor_id: user.id,
    action: 'interview_scheduled',
    payload: { interview_id: interview.id, scheduled_at: interview.scheduled_at, type: interview.type },
  })

  // Send .ics calendar invite via Resend
  try {
    await sendInterviewInvite({
      interview,
      candidate,
      job,
      attendeeEmails: allEmails,
    })
  } catch (err) {
    console.error('[email] Interview invite failed:', err)
  }

  return NextResponse.json(interview)
}
