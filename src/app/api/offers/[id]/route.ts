import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getActor, readOfferFields } from '@/lib/offers/server'
import { refuse, type OfferAction } from '@/lib/offers/workflow'

const ACTIONS: OfferAction[] = ['save', 'submit', 'approve', 'return']

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getActor()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { supabase, actor } = session

  const body = await request.json()
  const action = body.action as OfferAction
  if (!ACTIONS.includes(action)) {
    // Sending waits for the finished letter and the candidate page.
    return NextResponse.json({ error: 'That step is not available yet.' }, { status: 400 })
  }

  const [{ data: offer }, { data: settings }] = await Promise.all([
    supabase.from('offers').select('id, status, created_by, version, updated_at').eq('id', id).maybeSingle(),
    supabase.from('offer_settings').select('approver_id, backup_approver_id').maybeSingle(),
  ])
  if (!offer) return NextResponse.json({ error: 'Offer not found.' }, { status: 404 })

  const reason = refuse(action, actor, offer, settings ?? { approver_id: null, backup_approver_id: null })
  if (reason) return NextResponse.json({ error: reason }, { status: 403 })

  // The approver must be approving the version they were looking at.
  if (action === 'approve' && body.version !== offer.version) {
    return NextResponse.json({ error: 'This offer changed after you opened it. Reload and check it again.' }, { status: 409 })
  }

  const now = new Date().toISOString()
  let updates: Record<string, unknown>
  let event: string
  let note: string | null = null

  if (action === 'save') {
    const { data: levels } = await supabase.from('job_levels').select('id, notice_months')
    const fields = readOfferFields(body, levels ?? [])
    if (!fields.ok) return NextResponse.json({ errors: fields.errors }, { status: 422 })
    // Any edit cancels an approval or a pending request.
    updates = {
      ...fields.values, status: 'draft', version: offer.version + 1,
      approved_by: null, approved_at: null, submitted_at: null,
    }
    event = offer.status === 'draft' ? 'edited' : 'edited_approval_cancelled'
  } else if (action === 'submit') {
    updates = { status: 'pending_approval', submitted_at: now, return_note: null }
    event = 'submitted'
  } else if (action === 'approve') {
    updates = { status: 'approved', approved_by: actor.id, approved_at: now }
    event = offer.created_by === actor.id ? 'approved_own_offer' : 'approved'
  } else {
    note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : ''
    if (!note) return NextResponse.json({ error: 'Say what needs to change.' }, { status: 422 })
    updates = { status: 'draft', submitted_at: null, return_note: note }
    event = 'returned'
  }

  const db = createAdminClient()
  // Only applies if nobody else has changed the offer in the meantime.
  const { data: saved, error } = await db
    .from('offers')
    .update(updates)
    .eq('id', id)
    .eq('status', offer.status)
    .eq('version', offer.version)
    .select('id, status')
    .maybeSingle()
  if (error) {
    console.error('[PATCH /api/offers]', error.message)
    return NextResponse.json({ error: 'The offer could not be saved.' }, { status: 500 })
  }
  if (!saved) return NextResponse.json({ error: 'Someone else just changed this offer. Reload and try again.' }, { status: 409 })

  await db.from('offer_events').insert({ offer_id: id, actor_id: actor.id, event, note })
  return NextResponse.json(saved)
}
