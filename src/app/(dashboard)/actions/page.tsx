import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import ActionsClient from '@/components/jobs/ActionsClient'

export default async function ActionsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('role').eq('id', user!.id).single()

  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  const { data: requisitions } = await supabase
    .from('requisitions')
    .select('*')
    .eq('status', 'draft')
    .order('received_at', { ascending: false })

  const recruiters = (await supabase.from('users').select('id, name').eq('role', 'recruiter').eq('is_active', true)).data ?? []
  const hiringManagers = (await supabase.from('users').select('id, name').eq('role', 'hiring_manager').eq('is_active', true)).data ?? []

  return <ActionsClient requisitions={requisitions ?? []} recruiters={recruiters} hiringManagers={hiringManagers} />
}
