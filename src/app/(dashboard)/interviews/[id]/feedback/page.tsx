import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import FeedbackClient from '@/components/interviews/FeedbackClient'

export default async function FeedbackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: interview } = await supabase
    .from('interviews')
    .select(`
      *,
      application:applications(
        id, stage,
        candidate:candidates(*),
        job:jobs(id, title)
      ),
      interviewers:interview_interviewers(user:users(id, name, avatar_url))
    `)
    .eq('id', id)
    .single()

  if (!interview) notFound()

  // Check if current user already submitted
  const { data: myFeedback } = await supabase
    .from('feedback')
    .select('*')
    .eq('interview_id', id)
    .eq('submitted_by', user!.id)
    .single()

  // If submitted, fetch all feedback (blinding lifted)
  let allFeedback: any[] = []
  if (myFeedback?.is_submitted) {
    const { data } = await supabase
      .from('feedback')
      .select('*, interviewer:users!feedback_submitted_by_fkey(id, name, avatar_url)')
      .eq('interview_id', id)
      .eq('is_submitted', true)
    allFeedback = data ?? []
  }

  return (
    <FeedbackClient
      interview={interview as any}
      myFeedback={myFeedback ?? null}
      allFeedback={allFeedback}
      currentUserId={user!.id}
    />
  )
}
