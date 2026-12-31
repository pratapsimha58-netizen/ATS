'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/utils'
import type { CandidateTrail } from '@/lib/rec1'

const RESPONSE: Record<string, string> = {
  accepted: 'Candidate accepted', declined: 'Candidate declined', tentative: 'Candidate said maybe', needsAction: 'No reply from candidate',
}

export default function GooglePanel({ applicationId }: { applicationId: string }) {
  const [data, setData] = useState<CandidateTrail | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/applications/${applicationId}/google`)
      const body = await res.json()
      if (res.ok) setData(body)
      else setError(body.error ?? 'That could not be loaded.')
    } catch {
      setError('That could not be loaded. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  const link = 'text-blue-400 hover:underline break-words'
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-gray-200">Calendar and Drive</h2>
        <Button size="sm" variant="secondary" onClick={load} loading={loading}>{data ? 'Refresh' : 'Find interviews and files'}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-red-400 mt-3">{error}</p>}
      {data && (
        <div className="mt-4 space-y-4 text-sm">
          {!data.meetings.length && <p className="text-gray-400">No calendar invites found for this candidate.</p>}
          <ul className="space-y-3">
            {data.meetings.map((m, i) => (
              <li key={i} className="border-l-2 border-gray-800 pl-4 space-y-1">
                <p className="font-medium text-gray-200">{m.title}</p>
                <p className="text-gray-400">{formatDateTime(m.start)} · {RESPONSE[m.candidateResponse] ?? RESPONSE.needsAction}</p>
                {m.staff.length > 0 && <p className="text-gray-400 break-words">With {m.staff.join(', ')}</p>}
                {m.files.map((f) => <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className={`block ${link}`}>{f.name}</a>)}
              </li>
            ))}
          </ul>
          {data.possibleFiles.length > 0 && (
            <div>
              <p className="text-gray-300 mb-1">Files with this name in Drive. Check they belong to this person.</p>
              {data.possibleFiles.map((f) => <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className={`block ${link}`}>{f.name}</a>)}
            </div>
          )}
          {data.problems.map((p) => <p key={p} className="text-yellow-400">{p}</p>)}
        </div>
      )}
    </div>
  )
}
