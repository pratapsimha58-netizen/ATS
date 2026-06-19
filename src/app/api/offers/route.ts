import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()

  const { data, error } = await supabase
    .from('offers')
    .insert({ ...body, created_by: user.id, status: 'draft' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('activity_log').insert({
    application_id: body.application_id,
    actor_id: user.id,
    action: 'offer_created',
    payload: { offer_id: data.id, salary: body.salary },
  })

  return NextResponse.json(data)
}
