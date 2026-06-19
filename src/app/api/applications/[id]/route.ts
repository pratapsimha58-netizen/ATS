import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (!['admin', 'recruiter'].includes(profile?.role ?? '')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: app } = await supabase.from('applications').select('job_id, candidate_id').eq('id', id).single()

  const { error } = await supabase.from('applications').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (app) {
    await supabase.from('activity_log').insert({
      job_id: app.job_id,
      actor_id: user.id,
      action: 'candidate_removed',
      payload: { application_id: id, candidate_id: app.candidate_id },
    })
  }

  return NextResponse.json({ ok: true })
}
