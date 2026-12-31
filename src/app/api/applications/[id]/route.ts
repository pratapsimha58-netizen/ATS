import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const MESSAGE = 'This candidate has an offer, so they can’t be removed. Move them to Rejected instead.'
const KEEP_FEEDBACK = 'This candidate has interview feedback, so they can’t be removed. Move them to Rejected instead.'

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (!['admin', 'recruiter'].includes(profile?.role ?? '')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Deleting the candidate would delete the offer with them
  const { data: offers, error: offerError } = await supabase.from('offers').select('id').eq('application_id', id).limit(1)
  if (offerError) return NextResponse.json({ error: 'Could not check for offers. Try again.' }, { status: 500 })
  if (offers.length) {
    return NextResponse.json({ error: MESSAGE }, { status: 409 })
  }
  // The database refuses this too, including feedback this person can't see
  const { data: feedback, error: feedbackError } = await supabase.from('feedback').select('id').eq('application_id', id).limit(1)
  if (feedbackError) return NextResponse.json({ error: 'Could not check for feedback. Try again.' }, { status: 500 })
  if (feedback.length) return NextResponse.json({ error: KEEP_FEEDBACK }, { status: 409 })

  const { data: app } = await supabase.from('applications').select('job_id, candidate_id').eq('id', id).single()

  const { error } = await supabase.from('applications').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (app) {
    await supabase.from('activity_log').insert({
      job_id: app.job_id,
      actor_id: user.id,
      action: 'candidate_removed',
      payload: { application_id: id, candidate_id: app.candidate_id },
    })
  }

  return NextResponse.json({ ok: true })
}
