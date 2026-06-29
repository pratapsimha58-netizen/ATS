import { createClient, createServiceClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-api-key',
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}

export async function GET(request: Request) {
  const apiKey = request.headers.get('x-api-key')
  const validKey = process.env.EXTENSION_API_KEY
  const isExtension = apiKey && validKey && apiKey === validKey

  const supabase = isExtension ? await createServiceClient() : await createClient()

  if (!isExtension) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: CORS })
  }

  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user
    ? await supabase.from('users').select('role').eq('id', user.id).single()
    : { data: null }

  const { searchParams } = new URL(request.url)
  const statusFilter = searchParams.get('status')

  const query = supabase
    .from('jobs')
    .select('id, title, department, status, location')
    .order('created_at', { ascending: false })

  if (statusFilter) query.eq('status', statusFilter)
  if (profile?.role === 'recruiter' && user) query.eq('recruiter_id', user.id)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: CORS })

  return NextResponse.json(data, { headers: CORS })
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
