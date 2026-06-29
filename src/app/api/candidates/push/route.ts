import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { name, headline, location, linkedin_url, photo_url, job_id, stage, note, source } = body

  if (!name || !job_id) {
    return NextResponse.json({ error: 'name and job_id are required' }, { status: 400 })
  }

  // Verify job exists
  const { data: job } = await supabase.from('jobs').select('id, title').eq('id', job_id).single()
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  // Upsert candidate by linkedin_url (or create new)
  let candidateId: string

  if (linkedin_url) {
    const { data: existing } = await supabase
      .from('candidates')
      .select('id')
      .eq('linkedin_url', linkedin_url)
      .single()

    if (existing) {
      candidateId = existing.id
    } else {
      const { data: created, error } = await supabase
        .from('candidates')
        .insert({
          name,
          linkedin_url,
          source: source ?? 'linkedin',
          tags: headline ? [headline] : [],
          notes: note || null,
        })
        .select('id')
        .single()
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      candidateId = created.id
    }
  } else {
    const { data: created, error } = await supabase
      .from('candidates')
      .insert({
        name,
        source: source ?? 'linkedin',
        notes: note || null,
      })
      .select('id')
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    candidateId = created.id
  }

  // Check if already applied to this job
  const { data: existingApp } = await supabase
    .from('applications')
    .select('id')
    .eq('candidate_id', candidateId)
    .eq('job_id', job_id)
    .single()

  if (existingApp) {
    return NextResponse.json(
      { error: 'Candidate already exists in this job pipeline', application_id: existingApp.id },
      { status: 409 }
    )
  }

  // Create application
  const { data: app, error: appErr } = await supabase
    .from('applications')
    .insert({
      candidate_id: candidateId,
      job_id,
      stage: stage ?? 'applied',
      status: 'active',
      applied_at: new Date().toISOString(),
      stage_updated_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (appErr) return NextResponse.json({ error: appErr.message }, { status: 500 })

  // Log activity
  await supabase.from('activity_log').insert({
    application_id: app.id,
    job_id,
    actor_id: user.id,
    action: 'candidate_pushed_from_linkedin',
    payload: { name, linkedin_url, source },
  })

  return NextResponse.json({ ok: true, application_id: app.id, candidate_id: candidateId })
}
