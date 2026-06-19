import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (!['admin', 'recruiter'].includes(profile?.role ?? '')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: job } = await supabase.from('jobs').select('linkedin_job_url, title, location').eq('id', id).single()
  if (!job?.linkedin_job_url) {
    return NextResponse.json({ error: 'No LinkedIn Job URL configured for this job.' }, { status: 400 })
  }

  // Start Apify actor run
  const apifyToken = process.env.APIFY_API_TOKEN
  if (!apifyToken) {
    return NextResponse.json({ error: 'APIFY_API_TOKEN is not configured in environment variables.' }, { status: 500 })
  }

  // harvestapi/linkedin-profile-search: searches LinkedIn people by job title + location
  // (LinkedIn doesn't expose applicants publicly; this is outbound candidate sourcing)
  const actorId = 'harvestapi/linkedin-profile-search'
  const actorInput: Record<string, unknown> = {
    searchQuery: job.title,
    profileScraperMode: 'Full',
    maxItems: 50,
  }
  if (job.location) actorInput.locations = [job.location]

  console.log(`[sync-linkedin] Starting Apify run. Actor: ${actorId}, query: "${job.title}"`)

  const runRes = await fetch(
    `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/runs?token=${apifyToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(actorInput),
    }
  )

  if (!runRes.ok) {
    const err = await runRes.text()
    console.error('[sync-linkedin] Apify start failed:', err)
    return NextResponse.json({ error: `Apify start failed: ${err}` }, { status: 500 })
  }

  const runBody = await runRes.json()
  console.log('[sync-linkedin] Apify run started:', runBody)
  const run = runBody.data ?? runBody

  // Poll for completion (up to 60s)
  let profiles: Record<string, unknown>[] = []
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 5000))
    const statusRes = await fetch(
      `https://api.apify.com/v2/actor-runs/${run.id}?token=${apifyToken}`
    )
    const statusBody = await statusRes.json()
    const runStatus = statusBody.data ?? statusBody
    console.log(`[sync-linkedin] Poll ${i + 1}/12 — status: ${runStatus.status}`)
    if (runStatus.status === 'SUCCEEDED') {
      const dataRes = await fetch(
        `https://api.apify.com/v2/datasets/${runStatus.defaultDatasetId}/items?token=${apifyToken}`
      )
      profiles = await dataRes.json()
      console.log(`[sync-linkedin] Scraped ${profiles.length} profiles`)
      break
    }
    if (['FAILED', 'ABORTED', 'TIMED-OUT'].includes(runStatus.status)) {
      console.error('[sync-linkedin] Apify run ended with status:', runStatus.status)
      return NextResponse.json({ error: `Apify run ${runStatus.status.toLowerCase()}. Check your LinkedIn URL and Apify actor configuration.` }, { status: 500 })
    }
  }

  // Get existing LinkedIn URLs for this job to avoid duplicates
  const { data: existing } = await supabase
    .from('applications')
    .select('candidate:candidates(linkedin_url)')
    .eq('job_id', id)

  const existingUrls = new Set(
    (existing ?? []).flatMap((a) => {
      const c = a.candidate as unknown as { linkedin_url?: string } | null
      return c?.linkedin_url ? [c.linkedin_url] : []
    })
  )

  let added = 0
  for (const p of profiles) {
    const linkedinUrl = (p.linkedinUrl ?? p.profileUrl ?? p.url) as string | undefined
    if (!linkedinUrl || existingUrls.has(linkedinUrl)) continue

    const name = ((p.name ?? p.fullName ?? p.firstName) as string | undefined) ?? 'Unknown'

    // Create candidate
    const { data: candidate, error: cErr } = await supabase
      .from('candidates')
      .insert({
        name,
        email: p.email as string | undefined,
        linkedin_url: linkedinUrl,
        linkedin_profile: p,
        source: 'linkedin',
      })
      .select()
      .single()

    if (cErr) continue

    // Create application
    const { error: appErr } = await supabase
      .from('applications')
      .insert({ candidate_id: candidate.id, job_id: id, stage: 'applied' })

    if (!appErr) added++
  }

  await supabase.from('activity_log').insert({
    job_id: id,
    actor_id: user.id,
    action: 'linkedin_sync',
    payload: { total_scraped: profiles.length, new_added: added },
  })

  return NextResponse.json({ scraped: profiles.length, added })
}
