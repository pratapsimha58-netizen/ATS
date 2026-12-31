import { notFound, redirect } from 'next/navigation'
import { getActor, today } from '@/lib/offers/server'
import { ruleFor } from '@/lib/offers/pay'
import OfferForm from '@/components/offers/OfferForm'

export default async function NewOfferPage({ searchParams }: { searchParams: Promise<{ application?: string }> }) {
  const { application } = await searchParams
  const session = await getActor()
  if (!session) redirect('/login')
  if (!['admin', 'recruiter'].includes(session.actor.role) || !application) notFound()

  const [{ data: app }, { data: levels }, { data: live }] = await Promise.all([
    session.supabase.from('applications').select('id, candidate:candidates(name, email), job:jobs(title, location)').eq('id', application).maybeSingle(),
    session.supabase.from('job_levels').select('id, code, titles, notice_months').order('sort_order'),
    session.supabase.from('offers').select('id').eq('application_id', application).not('status', 'in', '(declined,expired)').maybeSingle(),
  ])
  if (!app) notFound()
  if (live) redirect(`/offers/${live.id}`)

  const candidate = app.candidate as unknown as { name: string; email: string | null } | null
  const job = app.job as unknown as { title: string; location: string | null } | null

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-white mb-6">New offer</h1>
      <OfferForm
        applicationId={app.id}
        levels={levels ?? []}
        rule={ruleFor(today())}
        initial={{
          candidate_name: candidate?.name ?? '',
          candidate_email: candidate?.email ?? '',
          home_address: '',
          job_title: job?.title ?? '',
          city: job?.location ?? '',
          level_id: '',
          start_date: '',
          ctc: '',
          annual_bonus: '',
          performance_bonus: '',
          pf_choice: '',
        }}
      />
    </div>
  )
}
