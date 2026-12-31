import { NextResponse } from 'next/server'
import { getActor } from '@/lib/offers/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { rec1Ready } from '@/lib/rec1'
import { placeCandidate, syncCalendars } from '@/lib/calendar/run'

export const maxDuration = 26

export async function POST(request: Request) {
  const session = await getActor()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['admin', 'recruiter'].includes(session.actor.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!rec1Ready()) return NextResponse.json({ error: 'The link to rec1 is not switched on yet.' }, { status: 503 })

  const body = await request.json().catch(() => ({})) as { email?: unknown; job_id?: unknown }
  try {
    if (typeof body.email === 'string' && typeof body.job_id === 'string') {
      const ok = await placeCandidate(createAdminClient(), session.actor.id, body.email.toLowerCase(), body.job_id)
      return ok ? NextResponse.json({ ok }) : NextResponse.json({ error: 'Their invite is no longer in the calendar.' }, { status: 404 })
    }
    return NextResponse.json(await syncCalendars(createAdminClient(), session.actor.id))
  } catch (e) {
    console.error('[calendar]', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'The calendars could not be checked. Try again in a minute.' }, { status: 502 })
  }
}
