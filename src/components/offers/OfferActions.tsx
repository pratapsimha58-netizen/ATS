'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface Props {
  offerId: string
  version: number
  canEdit: boolean
  canSubmit: boolean
  submitBlocked: string | null
  canApprove: boolean
  canReturn: boolean
}

export default function OfferActions({ offerId, version, canEdit, canSubmit, submitBlocked, canApprove, canReturn }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [returning, setReturning] = useState(false)
  const [note, setNote] = useState('')

  async function act(action: string) {
    setBusy(action)
    setError('')
    try {
      const res = await fetch(`/api/offers/${offerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, version, note }),
      })
      if (!res.ok) {
        setError((await res.json()).error ?? 'That did not work.')
        return
      }
      setReturning(false)
      setNote('')
      router.refresh()
    } catch {
      setError('That did not work. Check your connection and try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {canApprove && <Button onClick={() => act('approve')} loading={busy === 'approve'}>Approve offer</Button>}
        {canReturn && !returning && <Button variant="secondary" onClick={() => setReturning(true)}>Ask for changes</Button>}
        {canSubmit && <Button onClick={() => act('submit')} loading={busy === 'submit'}>Submit for approval</Button>}
        {canEdit && (
          <Link href={`/offers/${offerId}?edit=1`} className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium bg-gray-800 hover:bg-gray-700 text-gray-200">
            Edit offer
          </Link>
        )}
      </div>
      {submitBlocked && <p className="text-sm text-yellow-400">{submitBlocked}</p>}
      {returning && (
        <div className="space-y-3 max-w-md">
          <Input label="What needs to change?" value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          <div className="flex gap-3">
            <Button onClick={() => act('return')} loading={busy === 'return'} disabled={!note.trim()}>Send back</Button>
            <Button variant="secondary" onClick={() => setReturning(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}
    </div>
  )
}
