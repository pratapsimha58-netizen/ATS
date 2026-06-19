import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { sendOfferEmail } from '@/lib/email'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { action, ...updates } = body

  if (action === 'approve') {
    updates.status = 'approved'
    updates.approved_by = user.id
  } else if (action === 'send') {
    updates.status = 'sent'
    updates.sent_at = new Date().toISOString()
  } else if (action === 'accept') {
    updates.status = 'accepted'
    updates.signed_at = new Date().toISOString()
  } else if (action === 'decline') {
    updates.status = 'declined'
  }

  const { data: offer, error } = await supabase
    .from('offers')
    .update(updates)
    .eq('id', id)
    .select('*, application:applications(id, job_id, candidate:candidates(name, email), job:jobs(title))')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Send offer email when status becomes 'sent'
  if (action === 'send') {
    const app = offer.application as any
    const candidate = app?.candidate
    const job = app?.job
    if (candidate?.email) {
      try {
        await sendOfferEmail({
          candidateName: candidate.name,
          candidateEmail: candidate.email,
          jobTitle: job?.title ?? '',
          offerContent: offer.letter_content ?? '',
          offerId: id,
        })
      } catch (err) {
        console.error('Offer email failed:', err)
      }
    }
  }

  await supabase.from('activity_log').insert({
    application_id: offer.application?.id,
    actor_id: user.id,
    action: `offer_${action ?? 'updated'}`,
    payload: { offer_id: id, status: updates.status },
  })

  return NextResponse.json(offer)
}
