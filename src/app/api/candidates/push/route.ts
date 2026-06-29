import { createClient, createServiceClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-api-key',
}

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: CORS })
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}

export async function POST(request: Request) {
  // Auth: API key (extension) OR session cookie (browser)
  const apiKey = request.headers.get('x-api-key')
  const validKey = process.env.EXTENSION_API_KEY

  let actorId: string | null = null
  const supabase = apiKey && validKey && apiKey === validKey
    ? await createServiceClient()
    : await createClient()

  if (apiKey && validKey && apiKey === validKey) {
    actorId = 'extension'
  } else {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return json({ error: 'Unauthorized' }, 401)
    actorId = user.id
  }

  const body = await request.json()
  const { name, headline, linkedin_url, job_id, stage, note, email, phone } = body

  if (!name || !job_id) return json({ error: 'name and job_id are required' }, 400)

  // Verify job exists
  const { data: job } = await supabase.from('jobs').select('id, title').eq('id', job_id).single()
  if (!job) return json({ error: 'Job not found' }, 404)

  // Find or create candidate
  let candidateId: string
  if (linkedin_url) {
    const { data: existing } = await supabase
      .from('candidates').select('id').eq('linkedin_url', linkedin_url).single()

    if (existing) {
      candidateId = existing.id
      // Patch any contact fields that were missing on the original push
      const patch: Record<string, string> = {}
      if (email) patch.email = email
      if (phone) patch.phone = phone
      if (Object.keys(patch).length) {
        await supabase.from('candidates').update(patch).eq('id', candidateId)
      }
    } else {
      const { data: created, error } = await supabase
        .from('candidates')
        .insert({ name, linkedin_url, email: email || null, phone: phone || null, source: 'linkedin', tags: headline ? [headline] : [], notes: note || null })
        .select('id').single()
      if (error) return json({ error: error.message }, 500)
      candidateId = created.id
    }
  } else {
    const { data: created, error } = await supabase
      .from('candidates')
      .insert({ name, email: email || null, phone: phone || null, source: 'linkedin', notes: note || null })
      .select('id').single()
    if (error) return json({ error: error.message }, 500)
    candidateId = created.id
  }

  // Check if already in this pipeline
  const { data: existingApp } = await supabase
    .from('applications').select('id').eq('candidate_id', candidateId).eq('job_id', job_id).single()
  if (existingApp) {
    return json({ error: 'Candidate already exists in this job pipeline', application_id: existingApp.id }, 409)
  }

  // Create application
  const { data: app, error: appErr } = await supabase
    .from('applications')
    .insert({ candidate_id: candidateId, job_id, stage: stage ?? 'applied', status: 'active', applied_at: new Date().toISOString(), stage_updated_at: new Date().toISOString() })
    .select('id').single()
  if (appErr) return json({ error: appErr.message }, 500)

  await supabase.from('activity_log').insert({
    application_id: app.id, job_id,
    actor_id: actorId === 'extension' ? null : actorId,
    action: 'candidate_pushed_from_linkedin',
    payload: { name, linkedin_url, source },
  })

  return json({ ok: true, application_id: app.id, candidate_id: candidateId })
}
