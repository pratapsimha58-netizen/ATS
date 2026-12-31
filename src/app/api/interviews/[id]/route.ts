import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { sendInterviewInvite } from '@/lib/email'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { scheduled_at, duration_min, meet_link, location, notes } = body

  // Fetch existing interview + attendees + candidate + job
  const { data: existing } = await supabase
    .from('interviews')
    .select('*, application:applications(id, job_id, candidate:candidates(name,email), job:jobs(id,title))')
    .eq('id', id)
    .single()

  if (!existing) return NextResponse.json({ error: 'Interview not found' }, { status: 404 })

  // It never took place. No email goes out, and it stops asking for feedback.
  if (body.status === 'cancelled') {
    const { data: done, error } = await supabase.from('interviews').update({ status: 'cancelled' }).eq('id', id).select('id')
    if (error || !done?.length) return NextResponse.json({ error: 'Could not be saved' }, { status: error ? 500 : 403 })
    return NextResponse.json({ ok: true })
  }

  const updates: Record<string, unknown> = { status: 'rescheduled' }
  if (scheduled_at)  updates.scheduled_at  = scheduled_at
  if (duration_min)  updates.duration_min  = Number(duration_min)
  if (meet_link !== undefined) updates.meet_link = meet_link || null
  if (location  !== undefined) updates.location  = location  || null
  if (notes     !== undefined) updates.notes      = notes     || null

  const { data: interview, error } = await supabase
    .from('interviews')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Log
  await supabase.from('activity_log').insert({
    application_id: existing.application_id,
    job_id: existing.application?.job_id,
    actor_id: user.id,
    action: 'interview_rescheduled',
    payload: { interview_id: id, new_scheduled_at: scheduled_at },
  })

  // Re-send updated .ics to all original attendees
  const attendeeEmails: string[] = existing.attendee_emails ?? []
  if (attendeeEmails.length > 0) {
    const app = existing.application as { candidate?: { name: string; email?: string }; job?: { title: string } }
    try {
      await sendInterviewInvite({
        interview: { ...interview, title: interview.title ?? undefined, meet_link: interview.meet_link ?? undefined, location: interview.location ?? undefined, notes: interview.notes ?? undefined },
        candidate: app?.candidate ?? { name: 'Candidate' },
        job: app?.job ?? { title: 'Interview' },
        attendeeEmails,
      })
    } catch (err) {
      console.error('[email] Reschedule invite failed:', err)
    }
  }

  return NextResponse.json(interview)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { error } = await supabase
    .from('interviews')
    .update({ status: 'cancelled' })
    .eq('id', id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
