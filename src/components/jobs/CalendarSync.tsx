'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarSearch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'

interface Unsure { email: string; name: string; title: string; start: string }
interface Result { added: number; interviews: number; moved: number; rescheduled: number; cancelled: number; unsure: Unsure[]; waiting?: number; problems: string[] }
interface Props { jobs: { id: string; title: string; location?: string | null }[] }

const send = async (body: object) => {
  const res = await fetch('/api/calendar-sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
  const data = await res?.json().catch(() => null)
  return res?.ok ? { data } : { error: data?.error ?? 'The calendars could not be checked. Try again.' }
}

export function CalendarSync({ jobs }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [placing, setPlacing] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)

  async function check() {
    setBusy(true); setError(''); setResult(null)
    const r = await send({})
    setBusy(false); setOpen(true)
    if (r.error) setError(r.error)
    else { setResult(r.data); router.refresh() }
  }

  async function place(email: string, job_id: string) {
    setPlacing(email); setError('')
    const r = await send({ email, job_id })
    setPlacing('')
    if (r.error) return setError(r.error)
    setResult((p) => p && { ...p, added: p.added + 1, unsure: p.unsure.filter((u) => u.email !== email) })
    router.refresh()
  }

  return (
    <>
      <Button variant="secondary" onClick={check} loading={busy}><CalendarSearch size={15} /> Check calendars</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Calendar check">
        <div className="p-6 space-y-4 text-sm text-gray-300">
          {error && <p role="alert" className="text-red-400">{error}</p>}
          {result && (
            <>
              <p>
                Across all jobs: {result.added} new candidate{result.added === 1 ? '' : 's'}, {result.interviews} new interview{result.interviews === 1 ? '' : 's'}, {result.moved} moved forward
                {result.rescheduled > 0 && `, ${result.rescheduled} rescheduled`}{result.cancelled > 0 && `, ${result.cancelled} cancelled`}.
              </p>
              {result.problems.map((p) => <p key={p} className="text-amber-400">{p}</p>)}
              {!!result.waiting && <p className="text-gray-400">{result.waiting} {result.waiting === 1 ? 'person needs' : 'people need'} an admin to choose their job.</p>}
              {result.unsure.length > 0 && (
                <div>
                  <h3 className="font-medium text-white mb-2">Which job are these for?</h3>
                  <ul className="space-y-3 max-h-80 overflow-auto">
                    {result.unsure.map((u) => (
                      <li key={u.email} className="border border-gray-800 rounded-lg p-3">
                        <p className="text-gray-100">{u.name}</p>
                        <p className="text-xs text-gray-500 mb-2">{u.title} · {new Date(u.start).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
                        <select value="" disabled={!!placing} onChange={(e) => place(u.email, e.target.value)} aria-label={`Job for ${u.name}`}
                          className="w-full bg-gray-800 border border-gray-700 rounded-md px-2 py-1.5 text-xs text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                          <option value="" disabled>{placing === u.email ? 'Adding…' : 'Choose a job…'}</option>
                          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}{j.location ? ` · ${j.location}` : ''}</option>)}
                        </select>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </>
  )
}
