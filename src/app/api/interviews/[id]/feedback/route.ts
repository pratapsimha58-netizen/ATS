import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()

  const { data: interview } = await supabase
    .from('interviews')
    .select('application_id, round_name')
    .eq('id', id)
    .single()

  if (!interview) return NextResponse.json({ error: 'Interview not found' }, { status: 404 })

  const { data, error } = await supabase
    .from('feedback')
    .upsert({
      interview_id: id,
      application_id: interview.application_id,
      submitted_by: user.id,
      scorecard: body.scorecard,
      overall_verdict: body.overall_verdict,
      notes: body.notes,
      is_submitted: true, // the database stamps the arrival time
    }, { onConflict: 'interview_id,submitted_by' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('activity_log').insert({
    application_id: interview.application_id,
    actor_id: user.id,
    action: 'feedback_submitted',
    payload: { interview_id: id, verdict: body.overall_verdict, round: interview.round_name },
  })

  return NextResponse.json(data)
}
