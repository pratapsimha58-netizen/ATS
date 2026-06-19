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
  const { urls } = body as { urls: string[] }

  if (!urls?.length) return NextResponse.json({ error: 'No LinkedIn URLs provided.' }, { status: 400 })

  const apifyToken = process.env.APIFY_API_TOKEN
  if (!apifyToken) {
    return NextResponse.json({ error: 'APIFY_API_TOKEN is not configured.' }, { status: 500 })
  }

  // harvestapi/linkedin-profile-scraper: scrapes full profile data from LinkedIn profile URLs
  const actorId = 'harvestapi/linkedin-profile-scraper'
  console.log(`[source-profiles] Starting Apify run for ${urls.length} URLs`)

  const runRes = await fetch(
    `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/runs?token=${apifyToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileUrls: urls.map((url) => ({ url })),
        profileScraperMode: 'Full',
      }),
    }
  )

  if (!runRes.ok) {
    const err = await runRes.text()
    console.error('[source-profiles] Apify start failed:', err)
    return NextResponse.json({ error: `Apify start failed: ${err}` }, { status: 500 })
  }

  const runBody = await runRes.json()
  const run = runBody.data ?? runBody

  // Poll up to 90s (18 × 5s)
  let profiles: Record<string, unknown>[] = []
  for (let i = 0; i < 18; i++) {
    await new Promise((r) => setTimeout(r, 5000))
    const statusRes = await fetch(`https://api.apify.com/v2/actor-runs/${run.id}?token=${apifyToken}`)
    const statusBody = await statusRes.json()
    const runStatus = statusBody.data ?? statusBody
    console.log(`[source-profiles] Poll ${i + 1}/18 — status: ${runStatus.status}`)
    if (runStatus.status === 'SUCCEEDED') {
      const dataRes = await fetch(
        `https://api.apify.com/v2/datasets/${runStatus.defaultDatasetId}/items?token=${apifyToken}`
      )
      profiles = await dataRes.json()
      break
    }
    if (['FAILED', 'ABORTED', 'TIMED-OUT'].includes(runStatus.status)) {
      return NextResponse.json({ error: `Apify run ${runStatus.status.toLowerCase()}.` }, { status: 500 })
    }
  }

  // Normalize profiles to a consistent shape
  const normalized = profiles.map((p) => ({
    linkedinUrl: (p.profileUrl ?? p.linkedinUrl ?? p.url) as string,
    name: ((p.fullName ?? p.name ?? `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim()) as string) || 'Unknown',
    headline: (p.headline ?? p.title ?? '') as string,
    location: (p.location ?? p.geoLocation ?? '') as string,
    photoUrl: (p.profilePicture ?? p.photoUrl ?? p.profilePhoto ?? '') as string,
    summary: (p.summary ?? p.about ?? '') as string,
    connections: (p.connectionsCount ?? p.connections ?? 0) as number,
    openToWork: (p.openToWork ?? false) as boolean,
    experience: ((p.experience ?? p.positions ?? []) as Record<string, unknown>[]).map((e) => ({
      title: (e.title ?? e.jobTitle ?? '') as string,
      company: (e.companyName ?? e.company ?? '') as string,
      duration: (e.duration ?? e.dateRange ?? '') as string,
    })),
    education: ((p.education ?? p.schools ?? []) as Record<string, unknown>[]).map((e) => ({
      school: (e.schoolName ?? e.school ?? '') as string,
      degree: (e.degreeName ?? e.fieldOfStudy ?? '') as string,
      years: (e.dateRange ?? e.duration ?? '') as string,
    })),
    skills: ((p.skills ?? []) as Record<string, unknown>[]).slice(0, 8).map((s) =>
      typeof s === 'string' ? s : (s.name ?? '') as string
    ),
    raw: p,
  }))

  return NextResponse.json({ profiles: normalized, count: normalized.length })
}
