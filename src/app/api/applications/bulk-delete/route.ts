import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const MESSAGE = 'At least one of these candidates has an offer, so nobody was removed. Move them to Rejected instead.'
const KEEP_FEEDBACK = 'At least one of these candidates has interview feedback, so nobody was removed. Move them to Rejected instead.'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (!['admin', 'recruiter'].includes(profile?.role ?? '')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { ids } = await request.json() as { ids: string[] }
  if (!ids?.length) return NextResponse.json({ error: 'No IDs provided' }, { status: 400 })

  // Deleting the candidate would delete the offer with them
  const { data: offers, error: offerError } = await supabase.from('offers').select('id').in('application_id', ids).limit(1)
  if (offerError) return NextResponse.json({ error: 'Could not check for offers. Try again.' }, { status: 500 })
  if (offers.length) {
    return NextResponse.json({ error: MESSAGE }, { status: 409 })
  }
  // The database refuses this too, including feedback this person can't see
  const { data: feedback, error: feedbackError } = await supabase.from('feedback').select('id').in('application_id', ids).limit(1)
  if (feedbackError) return NextResponse.json({ error: 'Could not check for feedback. Try again.' }, { status: 500 })
  if (feedback.length) return NextResponse.json({ error: KEEP_FEEDBACK }, { status: 409 })

  const { error } = await supabase.from('applications').delete().in('id', ids)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ deleted: ids.length })
}
