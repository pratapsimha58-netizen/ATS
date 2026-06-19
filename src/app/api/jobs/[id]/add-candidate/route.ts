import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (!['admin', 'recruiter'].includes(profile?.role ?? '')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json()
  const { name, linkedin_url, headline, location, linkedin_profile, stage = 'applied' } = body

  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 })

  // Check if candidate with this LinkedIn URL already exists
  let candidateId: string

  if (linkedin_url) {
    const { data: existing } = await supabase
      .from('candidates')
      .select('id')
      .eq('linkedin_url', linkedin_url)
      .single()

    if (existing) {
      candidateId = existing.id
      // Update profile data if we have richer info now
      await supabase.from('candidates').update({
        name,
        linkedin_profile: linkedin_profile ?? undefined,
        updated_at: new Date().toISOString(),
      }).eq('id', candidateId)
    } else {
      const { data: candidate, error } = await supabase
        .from('candidates')
        .insert({
          name,
          linkedin_url,
          linkedin_profile: linkedin_profile ?? null,
          source: 'linkedin',
          notes: [headline, location].filter(Boolean).join(' · ') || null,
        })
        .select()
        .single()

      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      candidateId = candidate.id
    }
  } else {
    const { data: candidate, error } = await supabase
      .from('candidates')
      .insert({ name, source: 'manual' })
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    candidateId = candidate.id
  }

  // Check if application for this job already exists
  const { data: existingApp } = await supabase
    .from('applications')
    .select('id')
    .eq('candidate_id', candidateId)
    .eq('job_id', id)
    .single()

  if (existingApp) {
    return NextResponse.json({ error: 'Candidate already in this job pipeline.' }, { status: 409 })
  }

  const { data: application, error: appError } = await supabase
    .from('applications')
    .insert({ candidate_id: candidateId, job_id: id, stage })
    .select('*, candidate:candidates(*)')
    .single()

  if (appError) return NextResponse.json({ error: appError.message }, { status: 500 })

  await supabase.from('activity_log').insert({
    job_id: id,
    actor_id: user.id,
    action: 'candidate_sourced',
    payload: { candidate_id: candidateId, name, source: 'linkedin_sourcing', stage },
  })

  return NextResponse.json(application)
}
