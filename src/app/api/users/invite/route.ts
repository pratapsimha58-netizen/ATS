import { createServiceClient } from '@/lib/supabase/server'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { email, role } = await request.json()

  // Use service client to invite user via Supabase Auth
  const serviceClient = await createServiceClient()
  const { data, error } = await serviceClient.auth.admin.inviteUserByEmail(email, {
    data: { invited_role: role },
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/callback`,
  })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Pre-create user profile with the assigned role
  // (the trigger will also fire but upsert handles the race)
  await serviceClient.from('users').upsert({
    id: data.user.id,
    email,
    name: email.split('@')[0],
    role,
    is_active: true,
  }, { onConflict: 'id' })

  return NextResponse.json({ ok: true })
}
