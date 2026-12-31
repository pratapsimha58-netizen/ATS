import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getActor, readOfferFields } from '@/lib/offers/server'

export async function POST(request: Request) {
  const session = await getActor()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { supabase, actor } = session
  if (!['admin', 'recruiter'].includes(actor.role)) {
    return NextResponse.json({ error: 'Only a recruiter or admin can create an offer.' }, { status: 403 })
  }

  const body = await request.json()
  // Read with the person's own access, so they can only use applications they can see.
  const { data: app } = await supabase
    .from('applications')
    .select('id, stage, status')
    .eq('id', body.application_id)
    .maybeSingle()
  if (!app) return NextResponse.json({ error: 'Application not found.' }, { status: 404 })
  if (app.stage !== 'offer' || app.status !== 'active') {
    return NextResponse.json({ error: 'Move the candidate to the Offer stage first.' }, { status: 409 })
  }

  const { data: levels } = await supabase.from('job_levels').select('id, notice_months')
  const fields = readOfferFields(body, levels ?? [])
  if (!fields.ok) return NextResponse.json({ errors: fields.errors }, { status: 422 })

  const db = createAdminClient()
  const { data: offer, error } = await db
    .from('offers')
    .insert({ ...fields.values, application_id: app.id, created_by: actor.id, status: 'draft' })
    .select('id')
    .single()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'This candidate already has an offer for this role.' }, { status: 409 })
    console.error('[POST /api/offers]', error.message)
    return NextResponse.json({ error: 'The offer could not be saved.' }, { status: 500 })
  }

  await db.from('offer_events').insert({ offer_id: offer.id, actor_id: actor.id, event: 'created' })
  return NextResponse.json(offer)
}
