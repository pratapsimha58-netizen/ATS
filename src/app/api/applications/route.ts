import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { candidate, job_id } = body

  // Upsert candidate
  let candidateId: string
  if (candidate.id) {
    candidateId = candidate.id
  } else {
    const { data: newCandidate, error: cErr } = await supabase
      .from('candidates')
      .insert({
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        linkedin_url: candidate.linkedin_url,
        linkedin_profile: candidate.linkedin_profile,
        resume_url: candidate.resume_url,
        source: candidate.source ?? 'manual',
        tags: candidate.tags,
      })
      .select()
      .single()

    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 })
    candidateId = newCandidate.id
  }

  // Create application
  const { data: application, error: appErr } = await supabase
    .from('applications')
    .insert({ candidate_id: candidateId, job_id, stage: 'applied' })
    .select('*, candidate:candidates(*)')
    .single()

  if (appErr) {
    if (appErr.code === '23505') {
      return NextResponse.json({ error: 'Candidate already applied to this job' }, { status: 409 })
    }
    return NextResponse.json({ error: appErr.message }, { status: 500 })
  }

  await supabase.from('activity_log').insert({
    application_id: application.id,
    job_id,
    actor_id: user.id,
    action: 'candidate_added',
    payload: { name: candidate.name, source: candidate.source ?? 'manual' },
  })

  return NextResponse.json(application)
}
