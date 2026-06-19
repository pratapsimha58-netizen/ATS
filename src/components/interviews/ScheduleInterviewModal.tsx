'use client'

import { useState, useEffect } from 'react'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Application } from '@/types'
import { getInitials, cn } from '@/lib/utils'
import { Video, MapPin, Mail, Link as LinkIcon } from 'lucide-react'

interface Props {
  application: Application
  panelEmails: string[]   // per-job interviewer emails from jobs.panel_emails
  onClose: () => void
  onScheduled: () => void
}

function buildTitle(candidateName: string, jobTitle: string, isVirtual: boolean, location: string) {
  const mode = isVirtual ? 'Virtual' : 'In Person'
  const parts = [`${candidateName}'s Discussion`, jobTitle, mode]
  if (location) parts.push(location)
  return parts.join(' | ')
}

export default function ScheduleInterviewModal({ application, panelEmails, onClose, onScheduled }: Props) {
  const candidate = application.candidate!
  const job = application.job as { title?: string; location?: string } | undefined
  const jobTitle = job?.title ?? ''
  const jobLocation = job?.location ?? ''

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedEmails, setSelectedEmails] = useState<string[]>(panelEmails)
  const [isVirtual, setIsVirtual] = useState(true)
  const [form, setForm] = useState({
    type: 'video',
    title: buildTitle(candidate.name, jobTitle, true, jobLocation),
    scheduled_at: '',
    duration_min: '60',
    location: jobLocation,
    meet_link: '',
    notes: '',
  })

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      title: buildTitle(candidate.name, jobTitle, isVirtual, prev.location),
    }))
  }, [isVirtual, candidate.name, jobTitle])

  function onLocationChange(loc: string) {
    setForm((prev) => ({
      ...prev,
      location: loc,
      title: buildTitle(candidate.name, jobTitle, isVirtual, loc),
    }))
  }

  function toggleEmail(email: string) {
    setSelectedEmails((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    )
  }

  async function submit() {
    if (!form.scheduled_at) { setError('Schedule date & time is required'); return }
    if (isVirtual && !form.meet_link.trim()) { setError('Paste a Meet / Zoom link before scheduling a virtual interview'); return }
    if (selectedEmails.length === 0) { setError('Select at least one panel member'); return }

    setLoading(true)
    setError('')

    const res = await fetch('/api/interviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        application_id: application.id,
        attendee_emails: selectedEmails,
        type: isVirtual ? form.type : 'onsite',
        title: form.title,
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        duration_min: Number(form.duration_min),
        location: form.location || null,
        meet_link: form.meet_link || null,
        notes: form.notes || null,
      }),
    })

    if (res.ok) {
      onScheduled()
    } else {
      const data = await res.json()
      setError(data.error ?? 'Failed to schedule interview')
    }
    setLoading(false)
  }

  return (
    <Modal open onClose={onClose} title="Schedule Interview" size="md">
      <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">

        {/* Candidate info */}
        <div className="flex items-center gap-3 p-3 bg-gray-800 rounded-lg">
          <div className="w-8 h-8 rounded-full bg-indigo-700 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
            {getInitials(candidate.name)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-100">{candidate.name}</p>
            <p className="text-xs text-gray-500">{jobTitle}</p>
          </div>
          {candidate.email && (
            <span className="flex items-center gap-1 text-xs text-gray-500">
              <Mail size={11} /> {candidate.email}
            </span>
          )}
        </div>

        {error && <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}

        {/* Virtual / In-person toggle */}
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-2">Interview Mode</label>
          <div className="flex rounded-lg border border-gray-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsVirtual(true)}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors',
                isVirtual ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-gray-300 hover:bg-gray-800'
              )}
            >
              <Video size={14} /> Virtual
            </button>
            <button
              type="button"
              onClick={() => setIsVirtual(false)}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors border-l border-gray-700',
                !isVirtual ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-gray-300 hover:bg-gray-800'
              )}
            >
              <MapPin size={14} /> In Person
            </button>
          </div>
        </div>

        {/* Pre-filled title */}
        <Input
          label="Interview Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />

        <div className="grid grid-cols-2 gap-4">
          {isVirtual ? (
            <Select
              label="Interview Type"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              options={[
                { value: 'video', label: 'Video Call' },
                { value: 'phone_screen', label: 'Phone Screen' },
                { value: 'technical', label: 'Technical' },
                { value: 'hr', label: 'HR Round' },
              ]}
            />
          ) : (
            <Input
              label="Location"
              value={form.location}
              onChange={(e) => onLocationChange(e.target.value)}
              placeholder="e.g. SocialBeat Office, Gurgaon"
            />
          )}
          <Input
            label="Duration (min)"
            type="number"
            value={form.duration_min}
            onChange={(e) => setForm({ ...form, duration_min: e.target.value })}
          />
        </div>

        <Input
          label="Date & Time *"
          type="datetime-local"
          value={form.scheduled_at}
          onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
        />

        {isVirtual && (
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">
              <span className="flex items-center gap-1"><LinkIcon size={11} /> Meet / Zoom Link (optional)</span>
            </label>
            <input
              type="url"
              value={form.meet_link}
              onChange={(e) => setForm({ ...form, meet_link: e.target.value })}
              placeholder="https://meet.google.com/xxx-yyyy-zzz"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-xs text-gray-600 mt-1">Create a Meet in Google Calendar, paste the link here. It will be included in the calendar invite sent to all attendees.</p>
          </div>
        )}

        {/* Panel selection */}
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-2">
            Interview Panel *
          </label>
          {panelEmails.length === 0 ? (
            <p className="text-xs text-gray-600 px-2 py-3 border border-gray-800 rounded-lg">
              No panel emails configured for this job. Add them in Edit Job → Interview Panel.
            </p>
          ) : (
            <div className="space-y-1.5">
              {panelEmails.map((email) => (
                <button
                  key={email}
                  type="button"
                  onClick={() => toggleEmail(email)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left transition-colors',
                    selectedEmails.includes(email)
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-gray-700 hover:border-gray-600'
                  )}
                >
                  <div className="w-6 h-6 rounded-full bg-gray-700 flex items-center justify-center text-[10px] font-bold text-gray-300 flex-shrink-0">
                    {email[0].toUpperCase()}
                  </div>
                  <span className="flex-1 text-sm text-gray-300 truncate">{email}</span>
                  {selectedEmails.includes(email) && (
                    <div className="w-4 h-4 rounded-full bg-indigo-500 flex items-center justify-center flex-shrink-0">
                      <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1.5">Notes (optional)</label>
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            rows={2}
            placeholder="Prep notes, topics to cover…"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} loading={loading}>
          Schedule &amp; Send Invite
        </Button>
      </div>
    </Modal>
  )
}
