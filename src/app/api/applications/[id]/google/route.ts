import { NextResponse } from 'next/server'
import { getActor } from '@/lib/offers/server'
import { candidateTrail, rec1Ready } from '@/lib/rec1'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getActor()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!['admin', 'recruiter', 'hiring_manager'].includes(session.actor.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (!rec1Ready()) return NextResponse.json({ error: 'The link to rec1 is not switched on yet.' }, { status: 503 })

  // Read with the person's own access: hiring managers only reach candidates on their roles.
  const { data: app } = await session.supabase
    .from('applications').select('candidate:candidates(name, email)').eq('id', id).maybeSingle()
  const candidate = app?.candidate as unknown as { name: string; email: string | null } | null
  if (!candidate) return NextResponse.json({ error: 'Candidate not found.' }, { status: 404 })
  if (!candidate.email) return NextResponse.json({ error: 'Add the candidate’s email first. It is used to find their interviews.' }, { status: 422 })

  try {
    return NextResponse.json(await candidateTrail(candidate.email, candidate.name))
  } catch (e) {
    console.error('[rec1]', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'rec1 did not answer. Try again in a minute.' }, { status: 502 })
  }
}
