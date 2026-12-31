import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getActor } from '@/lib/offers/server'

export async function PUT(request: Request) {
  const session = await getActor()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.actor.role !== 'admin') return NextResponse.json({ error: 'Only an admin can change this.' }, { status: 403 })

  const body = await request.json()
  const approver = body.approver_id || null
  const backup = body.backup_approver_id || null
  if (!approver) return NextResponse.json({ error: 'Choose an approver.' }, { status: 422 })
  if (approver === backup) return NextResponse.json({ error: 'The backup must be a different person.' }, { status: 422 })

  const db = createAdminClient()
  const ids = [approver, backup].filter(Boolean)
  const { data: people } = await db.from('users').select('id').in('id', ids).eq('is_active', true)
    .in('role', ['admin', 'recruiter', 'hiring_manager'])
  if (people?.length !== ids.length) return NextResponse.json({ error: 'Choose active team members.' }, { status: 422 })

  const { error } = await db.from('offer_settings').update({
    approver_id: approver, backup_approver_id: backup, updated_by: session.actor.id, updated_at: new Date().toISOString(),
  }).eq('id', true)
  if (error) return NextResponse.json({ error: 'The setting could not be saved.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
