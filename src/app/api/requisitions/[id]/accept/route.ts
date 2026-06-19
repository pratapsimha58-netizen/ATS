import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { data: req } = await supabase.from('requisitions').select('*').eq('id', id).single()
  if (!req) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const body = await request.json()

  // Create the job from requisition data + any overrides
  const { data: job, error: jobErr } = await supabase
    .from('jobs')
    .insert({
      title: body.parsed_title ?? req.parsed_title ?? 'Untitled',
      department: body.parsed_department ?? req.parsed_department,
      location: body.parsed_location ?? req.parsed_location,
      headcount: body.parsed_headcount ?? req.parsed_headcount ?? 1,
      description: body.parsed_description ?? req.parsed_description,
      requirements: body.parsed_requirements ?? req.parsed_requirements,
      recruiter_id: body.recruiter_id || null,
      hiring_manager_id: body.hiring_manager_id || null,
      status: 'active',
      created_by: user.id,
    })
    .select()
    .single()

  if (jobErr) return NextResponse.json({ error: jobErr.message }, { status: 500 })

  // Update requisition status
  await supabase.from('requisitions').update({
    status: 'accepted',
    job_id: job.id,
    reviewed_by: user.id,
    reviewed_at: new Date().toISOString(),
  }).eq('id', id)

  await supabase.from('activity_log').insert({
    job_id: job.id,
    actor_id: user.id,
    action: 'requisition_accepted',
    payload: { requisition_id: id, from_email: req.from_email },
  })

  return NextResponse.json(job)
}
