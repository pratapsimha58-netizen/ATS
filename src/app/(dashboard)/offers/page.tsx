import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getActor } from '@/lib/offers/server'
import { rupees } from '@/lib/offers/pay'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import OfferButton from '@/components/offers/OfferButton'
import { OFFER_STATUS } from '@/components/offers/status'
import { formatDate } from '@/lib/utils'
import type { OfferStatus } from '@/types'

export default async function OffersPage() {
  const session = await getActor()
  if (!session) redirect('/login')
  const canCreate = ['admin', 'recruiter'].includes(session.actor.role)
  const [{ data: offers, error }, { data: inOffer }] = await Promise.all([
    session.supabase
      .from('offers')
      .select('id, application_id, candidate_name, job_title, city, ctc, start_date, status')
      .order('updated_at', { ascending: false }),
    session.supabase
      .from('applications')
      .select('id, candidate:candidates(name), job:jobs(title, location)')
      .eq('stage', 'offer')
      .eq('status', 'active')
      .order('stage_updated_at'),
  ])
  const hasLive = new Set(offers?.filter((o) => !['declined', 'expired'].includes(o.status)).map((o) => o.application_id))
  const waiting = canCreate && !error
    ? ((inOffer ?? []) as unknown as { id: string; candidate: { name: string } | null; job: { title: string; location: string | null } | null }[])
        .filter((a) => !hasLive.has(a.id))
    : []

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-white">Offers</h1>
      <p className="text-gray-400 text-sm mt-0.5 mb-6">Move a candidate to the Offer stage and they appear here, ready for an offer.</p>
      {waiting.length > 0 && (
        <Card className="mb-6">
          <h2 className="px-6 py-4 border-b border-gray-800 text-base font-semibold text-gray-100">Ready for an offer</h2>
          <ul className="divide-y divide-gray-800">
            {waiting.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm">
                <span>
                  <span className="text-white font-medium">{a.candidate?.name}</span>
                  <span className="text-gray-400"> · {[a.job?.title, a.job?.location].filter(Boolean).join(', ')}</span>
                </span>
                <OfferButton applicationId={a.id} canCreate />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="overflow-x-auto">
        {error && <p className="px-6 py-8 text-sm text-red-400">Offers could not be loaded. Reload the page to try again.</p>}
        {!error && !offers?.length && <p className="px-6 py-8 text-sm text-gray-400">No offers yet.</p>}
        {!!offers?.length && (
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="text-gray-400 border-b border-gray-800 text-left">
                <th className="font-medium px-6 py-3">Candidate</th>
                <th className="font-medium px-6 py-3">Role</th>
                <th className="font-medium px-6 py-3 text-right">CTC</th>
                <th className="font-medium px-6 py-3">Joining</th>
                <th className="font-medium px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {offers.map((o) => (
                <tr key={o.id} className="hover:bg-gray-800/50">
                  <td className="px-6 py-3"><Link href={`/offers/${o.id}`} className="text-white font-medium hover:underline">{o.candidate_name ?? 'Unnamed'}</Link></td>
                  <td className="px-6 py-3 text-gray-300">{[o.job_title, o.city].filter(Boolean).join(', ')}</td>
                  <td className="px-6 py-3 text-gray-300 text-right tabular-nums">{o.ctc ? rupees(Number(o.ctc)) : ''}</td>
                  <td className="px-6 py-3 text-gray-300">{o.start_date ? formatDate(o.start_date) : ''}</td>
                  <td className="px-6 py-3"><Badge variant={OFFER_STATUS[o.status as OfferStatus].variant}>{OFFER_STATUS[o.status as OfferStatus].label}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
