import { createClient } from '@/lib/supabase/server'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Plus, Search } from 'lucide-react'
import Link from 'next/link'
import { formatDate } from '@/lib/utils'
import JobsClient from '@/components/jobs/JobsClient'

export default async function JobsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('role').eq('id', user!.id).single()
  if (!profile) return null

  const query = supabase
    .from('jobs')
    .select(`
      *,
      hiring_manager:users!jobs_hiring_manager_id_fkey(id, name, avatar_url),
      recruiter:users!jobs_recruiter_id_fkey(id, name, avatar_url),
      application_count:applications(count)
    `)
    .order('created_at', { ascending: false })

  if (profile.role === 'recruiter') query.eq('recruiter_id', user!.id)

  const { data: jobs } = await query

  const recruiters = profile.role === 'admin'
    ? (await supabase.from('users').select('id, name').eq('role', 'recruiter').eq('is_active', true)).data
    : []

  const hiringManagers = profile.role === 'admin'
    ? (await supabase.from('users').select('id, name').eq('role', 'hiring_manager').eq('is_active', true)).data
    : []

  return (
    <JobsClient
      jobs={jobs ?? []}
      role={profile.role}
      recruiters={recruiters ?? []}
      hiringManagers={hiringManagers ?? []}
    />
  )
}
