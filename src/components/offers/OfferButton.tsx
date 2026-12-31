import Link from 'next/link'
import { FileText } from 'lucide-react'
import type { OfferStatus } from '@/types'
import { OFFER_STATUS } from './status'

interface Props {
  applicationId: string
  offers?: { id: string; status: OfferStatus }[]
  canCreate: boolean
}

/** Creates the offer, or opens the one already in progress. */
export default function OfferButton({ applicationId, offers, canCreate }: Props) {
  const live = offers?.find((o) => o.status !== 'declined' && o.status !== 'expired')
  const base = 'inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md whitespace-nowrap transition-colors'

  if (live) {
    return (
      <Link href={`/offers/${live.id}`} className={`${base} text-gray-200 bg-gray-800 hover:bg-gray-700`}>
        <FileText size={12} /> Open offer · {OFFER_STATUS[live.status].label}
      </Link>
    )
  }
  if (!canCreate) return null
  return (
    <Link href={`/offers/new?application=${applicationId}`} className={`${base} text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)]`}>
      <FileText size={12} /> Create offer
    </Link>
  )
}
