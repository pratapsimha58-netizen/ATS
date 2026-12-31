'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { inIndia } from '@/lib/feedback'

interface Props { interviewId: string; round: string | null; job: string; at: string; waitingOn: string[]; canChase: boolean }

/** Shown under an interview that is over and still needs feedback. */
export default function FeedbackRequest({ interviewId, round, job, at, waitingOn, canChase }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Opens a ready-written email in the person's own Gmail. They press send.
  function ask() {
    const what = [job, round].filter(Boolean).join(', ')
    const params = new URLSearchParams({
      view: 'cm', fs: '1', to: waitingOn.join(','),
      su: `Interview feedback needed: ${what}`,
      body: `Hi,\n\nPlease share your feedback for the ${what} interview on ${inIndia(at)}. It takes about two minutes:\n${window.location.origin}/interviews/${interviewId}/feedback\n\nThanks`,
    })
    window.open(`https://mail.google.com/mail/?${params}`, '_blank', 'noopener')
  }

  async function didNotHappen() {
    setBusy(true); setError('')
    const res = await fetch(`/api/interviews/${interviewId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'cancelled' }),
    }).catch(() => null)
    setBusy(false)
    if (res?.ok) router.refresh()
    else setError('That could not be saved. Try again.')
  }

  const button = 'px-2 py-1 rounded-md border border-gray-700 bg-gray-800 text-gray-200 hover:bg-gray-700 disabled:opacity-50'
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-amber-400">Feedback due{waitingOn.length ? ` from ${waitingOn.join(', ')}` : ''}</span>
      {canChase && waitingOn.length > 0 && <button type="button" onClick={ask} className={button}>Ask by email</button>}
      {canChase && <button type="button" onClick={didNotHappen} disabled={busy} className={button}>Didn’t happen</button>}
      {error && <span role="alert" className="text-red-400">{error}</span>}
    </div>
  )
}
