import { redirect } from 'next/navigation'
import { getActor } from '@/lib/offers/server'
import ApproverForm from '@/components/offers/ApproverForm'

export default async function OfferSettingsPage() {
  const session = await getActor()
  if (!session) redirect('/login')
  if (session.actor.role !== 'admin') redirect('/dashboard')
  const [{ data: settings }, { data: people }] = await Promise.all([
    session.supabase.from('offer_settings').select('approver_id, backup_approver_id').maybeSingle(),
    session.supabase.from('users').select('id, name').eq('is_active', true).in('role', ['admin', 'recruiter', 'hiring_manager']).order('name'),
  ])
  return (
    <div className="p-8 max-w-xl">
      <h1 className="text-2xl font-bold text-white">Offer approval</h1>
      <p className="text-gray-400 text-sm mt-1 mb-6">Every offer needs approval from one of these people. An approver can see all offers, including pay.</p>
      <ApproverForm people={people ?? []} approver={settings?.approver_id ?? ''} backup={settings?.backup_approver_id ?? ''} />
    </div>
  )
}
