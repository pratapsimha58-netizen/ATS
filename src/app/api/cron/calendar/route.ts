import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { rec1Ready } from '@/lib/rec1'
import { syncCalendars } from '@/lib/calendar/run'

export const maxDuration = 26

// Called every hour. The CRON_SECRET header is checked here as well as in proxy.ts.
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!rec1Ready()) return NextResponse.json({ error: 'The link to rec1 is not switched on yet.' }, { status: 503 })
  try {
    const r = await syncCalendars(createAdminClient(), null)
    return NextResponse.json({ ...r, unsure: r.unsure.length })
  } catch (e) {
    console.error('[calendar]', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'The calendars could not be checked.' }, { status: 502 })
  }
}
