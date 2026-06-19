'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { CalendarClock } from 'lucide-react'

interface Interview {
  id: string
  title?: string
  scheduled_at: string
  duration_min: number
  meet_link?: string
  location?: string
  notes?: string
  status: string
}

function toLocalDatetime(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function RescheduleButton({ interview }: { interview: Interview }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    scheduled_at: toLocalDatetime(interview.scheduled_at),
    duration_min: String(interview.duration_min),
    meet_link: interview.meet_link ?? '',
    location: interview.location ?? '',
    notes: interview.notes ?? '',
  })

  const isCancelled = interview.status === 'cancelled' || interview.status === 'completed'

  async function save() {
    if (!form.scheduled_at) { setError('Date & time required'); return }
    setLoading(true)
    setError('')
    const res = await fetch(`/api/interviews/${interview.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        duration_min: Number(form.duration_min),
        meet_link: form.meet_link || null,
        location: form.location || null,
        notes: form.notes || null,
      }),
    })
    if (res.ok) {
      setOpen(false)
      router.refresh()
    } else {
      const d = await res.json()
      setError(d.error ?? 'Failed to reschedule')
    }
    setLoading(false)
  }

  async function cancel() {
    if (!confirm('Cancel this interview?')) return
    await fetch(`/api/interviews/${interview.id}`, { method: 'DELETE' })
    router.refresh()
  }

  if (isCancelled) return null

  return (
    <>
      <div className="flex gap-2">
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-1 text-xs text-[var(--accent-text)] hover:underline"
        >
          <CalendarClock size={11} /> Reschedule
        </button>
        <span className="text-gray-700">·</span>
        <button
          onClick={cancel}
          className="text-xs text-gray-600 hover:text-red-400 transition-colors"
        >
          Cancel
        </button>
      </div>

      {open && (
        <Modal open onClose={() => setOpen(false)} title="Reschedule Interview" size="sm">
          <div className="p-6 space-y-4">
            {interview.title && (
              <p className="text-sm text-gray-400 -mt-1">{interview.title}</p>
            )}
            {error && <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}

            <Input
              label="New Date & Time *"
              type="datetime-local"
              value={form.scheduled_at}
              onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
            />
            <Input
              label="Duration (min)"
              type="number"
              value={form.duration_min}
              onChange={(e) => setForm({ ...form, duration_min: e.target.value })}
            />
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Meet / Zoom Link</label>
              <input
                type="url"
                value={form.meet_link}
                onChange={(e) => setForm({ ...form, meet_link: e.target.value })}
                placeholder="https://meet.google.com/…"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Notes</label>
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={2}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none"
              />
            </div>
            <p className="text-xs text-gray-600">An updated calendar invite (.ics) will be sent to all attendees.</p>
          </div>
          <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} loading={loading}>Save & Resend Invite</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
