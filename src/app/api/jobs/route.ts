import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()

  const { searchParams } = new URL(request.url)
  const statusFilter = searchParams.get('status')

  const query = supabase
    .from('jobs')
    .select('*, hiring_manager:users!jobs_hiring_manager_id_fkey(id,name), recruiter:users!jobs_recruiter_id_fkey(id,name)')
    .order('created_at', { ascending: false })

  if (statusFilter) query.eq('status', statusFilter)
  if (profile?.role === 'recruiter') query.eq('recruiter_id', user.id)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  // Coerce empty strings to null for UUID FK columns
  if (body.recruiter_id === '') body.recruiter_id = null
  if (body.hiring_manager_id === '') body.hiring_manager_id = null

  const { data, error } = await supabase
    .from('jobs')
    .insert({ ...body, created_by: user.id, status: 'active' })
    .select()
    .single()

  if (error) {
    console.error('[POST /api/jobs]', error)
    return NextResponse.json({ error: error.message, code: error.code, details: error.details }, { status: 500 })
  }

  await supabase.from('activity_log').insert({
    job_id: data.id,
    actor_id: user.id,
    action: 'job_created',
    payload: { title: data.title },
  })

  return NextResponse.json(data)
}
