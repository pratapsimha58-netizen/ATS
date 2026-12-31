import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { PipelineStage } from '@/types'

const PROFILE_REQUIRED_AFTER: PipelineStage[] = ['interview', 'assessment', 'offer', 'hired']

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (!['admin', 'recruiter'].includes(profile?.role ?? '')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { stage, rejection_reason, rejected_from_stage } = await request.json() as { stage: PipelineStage; rejection_reason?: string; rejected_from_stage?: string }

  const { data: app, error: fetchError } = await supabase
    .from('applications')
    .select('*, job:jobs(rounds)')
    .eq('id', id)
    .single()

  if (fetchError || !app) return NextResponse.json({ error: 'Application not found' }, { status: 404 })

  const updates: Record<string, unknown> = {
    stage,
    stage_updated_at: new Date().toISOString(),
    status: stage === 'rejected' ? 'rejected' : stage === 'hired' ? 'hired' : 'active',
  }
  if (stage === 'rejected') {
    if (rejection_reason) updates.rejection_reason = rejection_reason
    // Left out, the database uses the stage they were in.
    const stages = ['applied', 'offer', ...((app.job?.rounds ?? []) as { id: string }[]).map((r) => r.id)]
    if (rejected_from_stage && stages.includes(rejected_from_stage)) updates.rejected_from_stage = rejected_from_stage
  }

  const { data: updated, error } = await supabase
    .from('applications')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('activity_log').insert({
    application_id: id,
    job_id: app.job_id,
    actor_id: user.id,
    action: 'stage_changed',
    payload: { from: app.stage, to: stage, rejection_reason, ...(stage === 'rejected' ? { rejected_from: updated.rejected_from_name } : {}) },
  })

  return NextResponse.json(updated)
}
