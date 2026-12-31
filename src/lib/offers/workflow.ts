// Who may do what to an offer, and when. No database calls, so it can be tested on its own.

export interface Actor { id: string; role: string }
export interface Approvers { approver_id: string | null; backup_approver_id: string | null }
export interface OfferState { status: string; created_by: string | null }

export type OfferAction = 'save' | 'submit' | 'approve' | 'return'

/** Returns why the action is refused, or null when it is allowed. */
export function refuse(action: OfferAction, actor: Actor, offer: OfferState, approvers: Approvers): string | null {
  const writes = actor.role === 'admin' || actor.role === 'recruiter'

  if (action === 'save') {
    if (!writes) return 'Only a recruiter or admin can edit an offer.'
    if (!['draft', 'pending_approval', 'approved'].includes(offer.status)) return 'This offer has gone out and can no longer be edited.'
    return null
  }

  if (action === 'submit') {
    if (!writes) return 'Only a recruiter or admin can submit an offer.'
    if (offer.status !== 'draft') return 'Only a draft can be submitted.'
    if (!approvers.approver_id) return 'No approver is set yet. An admin can choose one under Offer approval.'
    return null
  }

  if (offer.status !== 'pending_approval') return 'This offer is not waiting for approval.'
  const isMain = actor.id === approvers.approver_id
  const isBackup = actor.id === approvers.backup_approver_id
  if (!isMain && !isBackup) return 'You are not an offer approver.'
  // Only the main approver may approve an offer they created.
  if (action === 'approve' && isBackup && offer.created_by === actor.id) return 'The backup approver cannot approve an offer they created.'
  return null
}
