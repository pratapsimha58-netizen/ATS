import { NextResponse } from 'next/server'
import { getActor } from '@/lib/offers/server'
import { createAdminClient } from '@/lib/supabase/admin'

const ROLES = ['admin', 'recruiter', 'hiring_manager', 'interviewer', 'observer']

/**
 * Gives someone access. No email is sent: they sign in with Google using this address,
 * and Supabase connects that sign-in to the account made here.
 */
export async function POST(request: Request) {
  const session = await getActor()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.actor.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json().catch(() => ({})) as { email?: unknown; role?: unknown }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 422 })
  if (typeof body.role !== 'string' || !ROLES.includes(body.role)) return NextResponse.json({ error: 'Choose a role.' }, { status: 422 })

  const db = createAdminClient()
  const { data: existing } = await db.from('users').select('id, is_active').eq('email', email).maybeSingle()
  if (existing?.is_active) return NextResponse.json({ error: 'They already have access. Change their role in the list.' }, { status: 409 })

  let id = existing?.id as string | undefined
  const name = email.split('@')[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
  if (!id) {
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: name } })
    if (error) {
      console.error('[users]', error.message)
      return NextResponse.json({ error: 'They could not be added. Try again.' }, { status: 500 })
    }
    id = data.user.id
  }
  // Signing up makes a profile with no access. This turns it on.
  const { error } = await db.from('users').upsert(
    { id, email, role: body.role, is_active: true, ...(existing ? {} : { name }) }, { onConflict: 'id' },
  )
  if (error) {
    console.error('[users]', error.message)
    return NextResponse.json({ error: 'They were added, but access could not be turned on. Try again.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
