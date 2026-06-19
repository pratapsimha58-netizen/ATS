import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { sendAssignmentEmail } from '@/lib/email'

const MAX_SENDS = 2

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: appId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { link_id } = await request.json()
  if (!link_id) return NextResponse.json({ error: 'link_id required' }, { status: 400 })

  // Fetch application + candidate + job (with assignment_links, panel_emails, recruiter)
  const { data: app } = await supabase
    .from('applications')
    .select('*, candidate:candidates(name,email), job:jobs(id,title,panel_emails,assignment_links,recruiter:users!jobs_recruiter_id_fkey(id,name,email))')
    .eq('id', appId)
    .single()

  if (!app) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const candidate = app.candidate as { name: string; email?: string }
  const job = app.job as {
    id: string; title: string
    panel_emails: string[]
    assignment_links: { id: string; name: string; url: string }[]
    recruiter?: { id: string; name: string; email: string }
  }

  // Guard: max 2 sends per link
  const sends: { link_id: string; sent_at: string; sent_by: string }[] = app.assignment_sends ?? []
  const sendsForLink = sends.filter((s) => s.link_id === link_id)
  if (sendsForLink.length >= MAX_SENDS) {
    return NextResponse.json({ error: 'Assignment link already sent the maximum number of times (2)' }, { status: 422 })
  }

  const link = job.assignment_links?.find((l) => l.id === link_id)
  if (!link) return NextResponse.json({ error: 'Link not found on job' }, { status: 404 })

  if (!candidate.email) return NextResponse.json({ error: 'Candidate has no email' }, { status: 422 })

  // Recipients: candidate + panel + recruiter (deduped)
  const recipients = Array.from(new Set([
    candidate.email,
    ...(job.panel_emails ?? []),
    ...(job.recruiter?.email ? [job.recruiter.email] : []),
  ].filter(Boolean)))

  // Send email
  await sendAssignmentEmail({
    candidateName: candidate.name,
    jobTitle: job.title,
    linkName: link.name,
    linkUrl: link.url,
    recipients,
    sendNumber: sendsForLink.length + 1,
  })

  // Record the send
  const newSend = { link_id, sent_at: new Date().toISOString(), sent_by: user.id }
  const { error: updateErr } = await supabase
    .from('applications')
    .update({ assignment_sends: [...sends, newSend] })
    .eq('id', appId)

  if (updateErr) console.error('[share-assignment] Failed to record send:', updateErr.message)

  await supabase.from('activity_log').insert({
    application_id: appId,
    job_id: app.job_id,
    actor_id: user.id,
    action: 'assignment_shared',
    payload: { link_id, link_name: link.name, send_number: sendsForLink.length + 1 },
  })

  return NextResponse.json({ ok: true, sends_remaining: MAX_SENDS - sendsForLink.length - 1 })
}
