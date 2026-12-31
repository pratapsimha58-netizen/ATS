import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { getActor, today } from '@/lib/offers/server'
import { refuse } from '@/lib/offers/workflow'
import { ruleFor, rupeesInWords, type PayBreakup } from '@/lib/offers/pay'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import OfferActions from '@/components/offers/OfferActions'
import OfferForm from '@/components/offers/OfferForm'
import PayTable from '@/components/offers/PayTable'
import { OFFER_EVENTS, OFFER_STATUS } from '@/components/offers/status'
import { formatDate, formatDateTime } from '@/lib/utils'
import type { OfferStatus } from '@/types'

export default async function OfferPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ edit?: string }>
}) {
  const [{ id }, { edit }] = await Promise.all([params, searchParams])
  const session = await getActor()
  if (!session) redirect('/login')
  const { supabase, actor } = session

  const [{ data: offer }, { data: settings }, { data: events }, { data: levels }] = await Promise.all([
    supabase.from('offers').select('*, level:job_levels(code, titles)').eq('id', id).maybeSingle(),
    supabase.from('offer_settings').select('approver_id, backup_approver_id').maybeSingle(),
    supabase.from('offer_events').select('id, event, note, created_at, actor:users(name)').eq('offer_id', id).order('created_at', { ascending: false }),
    supabase.from('job_levels').select('id, code, titles, notice_months').order('sort_order'),
  ])
  if (!offer) notFound()

  const approvers = settings ?? { approver_id: null, backup_approver_id: null }
  const can = (a: 'save' | 'submit' | 'approve' | 'return') => refuse(a, actor, offer, approvers) === null
  const status = OFFER_STATUS[offer.status as OfferStatus]
  const isWriter = ['admin', 'recruiter'].includes(actor.role)

  if (edit && can('save')) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold text-white mb-6">Edit offer</h1>
        <OfferForm
          offerId={offer.id}
          levels={levels ?? []}
          rule={ruleFor(today())}
          cancelsApproval={offer.status !== 'draft'}
          initial={{
            candidate_name: offer.candidate_name ?? '',
            candidate_email: offer.candidate_email ?? '',
            home_address: offer.home_address ?? '',
            job_title: offer.job_title ?? '',
            city: offer.city ?? '',
            level_id: offer.level_id ?? '',
            start_date: offer.start_date ?? '',
            ctc: offer.ctc ? String(offer.ctc) : '',
            annual_bonus: Number(offer.annual_bonus) ? String(offer.annual_bonus) : '',
            performance_bonus: Number(offer.performance_bonus) ? String(offer.performance_bonus) : '',
            pf_choice: offer.pf_choice ?? '',
          }}
        />
      </div>
    )
  }

  const details: [string, string][] = [
    ['Email', offer.candidate_email],
    ['Home address', offer.home_address],
    ['Level', offer.level ? `${offer.level.code} · ${offer.level.titles}` : ''],
    ['Joining date', offer.start_date ? formatDate(offer.start_date) : ''],
    ['Notice after probation', offer.notice_months ? `${offer.notice_months} months` : ''],
  ]

  return (
    <div className="p-8 max-w-5xl">
      <Link href="/offers" className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-200 mb-6">
        <ChevronLeft size={16} /> All offers
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-white">{offer.candidate_name}</h1>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>
      <p className="text-gray-400 text-sm mt-1 mb-6">{[offer.job_title, offer.city].filter(Boolean).join(', ')} · Version {offer.version}</p>

      {offer.return_note && offer.status === 'draft' && (
        <p className="text-sm text-yellow-400 bg-yellow-500/10 px-4 py-3 rounded-lg mb-6">Changes asked for: {offer.return_note}</p>
      )}

      <div className="mb-6">
        <OfferActions
          offerId={offer.id}
          version={offer.version}
          canEdit={can('save')}
          canSubmit={can('submit')}
          submitBlocked={isWriter && offer.status === 'draft' ? refuse('submit', actor, offer, approvers) : null}
          canApprove={can('approve')}
          canReturn={can('return')}
        />
        {offer.status === 'approved' && <p className="text-sm text-gray-400 mt-3">Approved. Sending from here comes with the letter step. Until then, send it the usual way.</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <Card>
          <CardHeader><CardTitle>Pay breakup</CardTitle></CardHeader>
          <CardContent>
            {offer.pay && <PayTable pay={offer.pay as PayBreakup} />}
            {offer.ctc && <p className="text-sm text-gray-300 mt-3">CTC in words: {rupeesInWords(Number(offer.ctc))}</p>}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                {details.map(([k, val]) => (
                  <div key={k}><dt className="text-gray-400">{k}</dt><dd className="text-gray-200 break-words">{val}</dd></div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                {(events ?? []).map((e) => (
                  <li key={e.id} className="text-gray-300">
                    <span className="font-medium text-gray-100">{(e.actor as unknown as { name: string } | null)?.name ?? 'Someone'}</span> {OFFER_EVENTS[e.event] ?? e.event}
                    {e.note && <span>: {e.note}</span>}
                    <span className="block text-gray-400 text-xs">{formatDateTime(e.created_at)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
