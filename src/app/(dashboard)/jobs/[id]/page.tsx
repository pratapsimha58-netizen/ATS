import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import JobPipelineClient from '@/components/jobs/JobPipelineClient'
import JobSourcingClient from '@/components/jobs/JobSourcingClient'
import JobTabShell from '@/components/jobs/JobTabShell'
import { User } from '@/types'

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('*').eq('id', user!.id).single()

  const { data: job } = await supabase
    .from('jobs')
    .select('*, hiring_manager:users!jobs_hiring_manager_id_fkey(id,name), recruiter:users!jobs_recruiter_id_fkey(id,name)')
    .eq('id', id)
    .single()

  if (!job) notFound()

  const { data: applications } = await supabase
    .from('applications')
    .select(`
      *,
      candidate:candidates(*),
      job:jobs(id, title, location),
      interviews(id, scheduled_at, status, type, duration_min, interviewer_emails, feedback(is_submitted, by:users!feedback_submitted_by_fkey(email))),
      offers(id, status)
    `)
    .eq('job_id', id)
    .order('stage_updated_at', { ascending: false })

  const { data: interviewers } = await supabase
    .from('users')
    .select('id, name, email, avatar_url, role')
    .in('role', ['interviewer', 'hiring_manager'])
    .eq('is_active', true)

  const { data: allUsers } = await supabase
    .from('users')
    .select('id, name, role')
    .in('role', ['recruiter', 'hiring_manager', 'admin'])
    .eq('is_active', true)

  return (
    <JobTabShell
      job={job}
      pipelineTab={
        <JobPipelineClient
          job={job}
          applications={applications ?? []}
          interviewers={(interviewers ?? []) as unknown as User[]}
          allUsers={(allUsers ?? []) as unknown as User[]}
          currentUser={profile}
        />
      }
      sourcingTab={<JobSourcingClient job={job} />}
    />
  )
}
