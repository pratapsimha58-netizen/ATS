import type { OfferStatus } from '@/types'

export const OFFER_STATUS: Record<OfferStatus, { label: string; variant: 'muted' | 'warning' | 'success' | 'info' | 'danger' }> = {
  draft: { label: 'Draft', variant: 'muted' },
  pending_approval: { label: 'Waiting for approval', variant: 'warning' },
  approved: { label: 'Approved', variant: 'success' },
  sent: { label: 'Sent', variant: 'info' },
  accepted: { label: 'Accepted', variant: 'success' },
  declined: { label: 'Declined', variant: 'danger' },
  expired: { label: 'Expired', variant: 'muted' },
}

export const OFFER_EVENTS: Record<string, string> = {
  created: 'created the offer',
  edited: 'edited the offer',
  edited_approval_cancelled: 'edited the offer, which cancelled its approval',
  submitted: 'submitted it for approval',
  approved: 'approved the offer',
  approved_own_offer: 'approved the offer, which they also created',
  returned: 'asked for changes',
}
