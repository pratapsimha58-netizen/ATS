'use client'

import { useState } from 'react'
import { Job, JobStatus, User, Round, RoundType, AssignmentLink } from '@/types'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Plus, X, ArrowUp, ArrowDown, ClipboardList, Video } from 'lucide-react'
import { cn } from '@/lib/utils'

const MAX_PANEL = 10

interface Props {
  job: Job
  allUsers: User[]
  onClose: () => void
  onSaved: () => void
}

function newRound(type: RoundType, name: string): Round {
  return { id: crypto.randomUUID(), type, name }
}

const ROUND_TYPE_OPTS: { value: RoundType; label: string; icon: React.ReactNode }[] = [
  { value: 'interview',   label: 'Interview',   icon: <Video size={12} /> },
  { value: 'assignment',  label: 'Assignment',  icon: <ClipboardList size={12} /> },
]

export default function EditJobModal({ job, allUsers, onClose, onSaved }: Props) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // ── Panel emails ───────────────────────────────────────────────
  const [panelEmails, setPanelEmails] = useState<string[]>(job.panel_emails ?? [])
  const [emailInput, setEmailInput] = useState('')
  const [emailError, setEmailError] = useState('')

  function addEmail() {
    const email = emailInput.trim().toLowerCase()
    setEmailError('')
    if (!email) return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setEmailError('Invalid email address'); return }
    if (panelEmails.includes(email)) { setEmailError('Already added'); return }
    if (panelEmails.length >= MAX_PANEL) { setEmailError(`Maximum ${MAX_PANEL} interviewers`); return }
    setPanelEmails((prev) => [...prev, email])
    setEmailInput('')
  }

  // ── Assignment links (max 2) ───────────────────────────────────
  const blankLink = (): AssignmentLink => ({ id: crypto.randomUUID(), name: '', url: '' })
  const [assignmentLinks, setAssignmentLinks] = useState<AssignmentLink[]>(
    job.assignment_links?.length ? job.assignment_links : [blankLink()]
  )
  function updateLink(id: string, patch: Partial<AssignmentLink>) {
    setAssignmentLinks((prev) => prev.map((l) => l.id === id ? { ...l, ...patch } : l))
  }

  // ── Rounds ─────────────────────────────────────────────────────
  const [rounds, setRounds] = useState<Round[]>(job.rounds ?? [])

  function addRound() {
    setRounds((prev) => [...prev, newRound('interview', 'Interview Round')])
  }

  function removeRound(id: string) {
    setRounds((prev) => prev.filter((r) => r.id !== id))
  }

  function updateRound(id: string, patch: Partial<Round>) {
    setRounds((prev) => prev.map((r) => r.id === id ? { ...r, ...patch } : r))
  }

  function moveRound(id: string, dir: -1 | 1) {
    setRounds((prev) => {
      const idx = prev.findIndex((r) => r.id === id)
      if (idx < 0) return prev
      const next = idx + dir
      if (next < 0 || next >= prev.length) return prev
      const arr = [...prev]
      ;[arr[idx], arr[next]] = [arr[next], arr[idx]]
      return arr
    })
  }

  // ── Form fields ────────────────────────────────────────────────
  const recruiters = allUsers.filter((u) => ['recruiter', 'admin'].includes(u.role))
  const hiringManagers = allUsers.filter((u) => ['hiring_manager', 'admin'].includes(u.role))

  const [form, setForm] = useState({
    title: job.title ?? '',
    department: job.department ?? '',
    location: job.location ?? '',
    employment_type: job.employment_type ?? 'full_time',
    headcount: String(job.headcount ?? 1),
    salary_min: String(job.salary_min ?? ''),
    salary_max: String(job.salary_max ?? ''),
    linkedin_job_url: job.linkedin_job_url ?? '',
    status: (job.status ?? 'active') as JobStatus,
    hiring_manager_id: (job.hiring_manager as unknown as { id: string } | null)?.id ?? (job.hiring_manager_id ?? ''),
    recruiter_id: (job.recruiter as unknown as { id: string } | null)?.id ?? (job.recruiter_id ?? ''),
    second_recruiter_id: job.second_recruiter_id ?? '',
    description: job.description ?? '',
    requirements: job.requirements ?? '',
  })

  async function save() {
    if (!form.title.trim()) { setError('Job title is required'); return }
    setSaving(true)
    setError('')
    const res = await fetch(`/api/jobs/${job.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        headcount: Number(form.headcount),
        salary_min: form.salary_min ? Number(form.salary_min) : null,
        salary_max: form.salary_max ? Number(form.salary_max) : null,
        hiring_manager_id: form.hiring_manager_id || null,
        recruiter_id: form.recruiter_id || null,
        second_recruiter_id: form.second_recruiter_id || null,
        panel_emails: panelEmails,
        rounds,
        assignment_links: assignmentLinks.filter((l) => l.name.trim() && l.url.trim()),
      }),
    })
    if (res.ok) {
      onSaved()
    } else {
      const d = await res.json()
      setError(d.error ?? 'Failed to save')
    }
    setSaving(false)
  }

  return (
    <Modal open onClose={onClose} title="Edit Job" size="lg">
      <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
        {error && <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}

        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <Input label="Job Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <Input label="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="e.g. Engineering" />
          <Input label="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Remote / Bangalore" />
          <Select
            label="Employment Type"
            value={form.employment_type}
            onChange={(e) => setForm({ ...form, employment_type: e.target.value })}
            options={[
              { value: 'full_time', label: 'Full Time' },
              { value: 'part_time', label: 'Part Time' },
              { value: 'contract', label: 'Contract' },
              { value: 'internship', label: 'Internship' },
            ]}
          />
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as JobStatus })}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'paused', label: 'Paused' },
              { value: 'draft', label: 'Draft' },
              { value: 'closed', label: 'Closed' },
            ]}
          />
          <Input label="Headcount" type="number" min="1" value={form.headcount} onChange={(e) => setForm({ ...form, headcount: e.target.value })} />
          <Input label="Min Salary (₹)" type="number" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: e.target.value })} placeholder="e.g. 1200000" />
          <Input label="Max Salary (₹)" type="number" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: e.target.value })} placeholder="e.g. 1800000" />
        </div>

        {/* People */}
        <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-800">
          <Select
            label="Hiring Manager"
            value={form.hiring_manager_id}
            onChange={(e) => setForm({ ...form, hiring_manager_id: e.target.value })}
            placeholder="Select hiring manager"
            options={hiringManagers.map((u) => ({ value: u.id, label: u.name }))}
          />
          <Select
            label="Recruiter"
            value={form.recruiter_id}
            onChange={(e) => setForm({ ...form, recruiter_id: e.target.value })}
            placeholder="Select recruiter"
            options={recruiters.map((u) => ({ value: u.id, label: u.name }))}
          />
          <Select
            label="Second Recruiter (optional)"
            value={form.second_recruiter_id}
            onChange={(e) => setForm({ ...form, second_recruiter_id: e.target.value })}
            placeholder="None"
            options={recruiters.filter((u) => u.id !== form.recruiter_id).map((u) => ({ value: u.id, label: u.name }))}
          />
        </div>

        <Input label="LinkedIn Job URL" value={form.linkedin_job_url} onChange={(e) => setForm({ ...form, linkedin_job_url: e.target.value })} placeholder="https://linkedin.com/jobs/view/..." />

        {/* ── Interview Rounds ─────────────────────────────── */}
        <div className="pt-2 border-t border-gray-800">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-gray-300">Interview Rounds</p>
              <p className="text-[11px] text-gray-600 mt-0.5">These become the Kanban columns between Applied and Offer.</p>
            </div>
            <button
              type="button"
              onClick={addRound}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-lg text-xs text-white transition-colors"
            >
              <Plus size={12} /> Add Round
            </button>
          </div>

          {rounds.length === 0 && (
            <div className="text-center py-6 border border-dashed border-gray-800 rounded-lg">
              <p className="text-xs text-gray-600">No rounds yet — using default pipeline stages.</p>
              <button type="button" onClick={addRound} className="mt-2 text-xs text-[var(--accent-text)] hover:underline">
                + Add your first round
              </button>
            </div>
          )}

          <div className="space-y-2">
            {rounds.map((round, idx) => (
              <div key={round.id} className="flex items-center gap-2 p-2 bg-gray-800 rounded-lg border border-gray-700">
                {/* Type toggle */}
                <div className="flex rounded-md overflow-hidden border border-gray-700 flex-shrink-0">
                  {ROUND_TYPE_OPTS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateRound(round.id, { type: opt.value })}
                      className={cn(
                        'flex items-center gap-1 px-2 py-1 text-[11px] font-medium transition-colors',
                        round.type === opt.value
                          ? 'bg-[var(--accent)] text-white'
                          : 'text-gray-500 hover:text-gray-300 bg-gray-900'
                      )}
                    >
                      {opt.icon} {opt.label}
                    </button>
                  ))}
                </div>

                {/* Name */}
                <input
                  type="text"
                  value={round.name}
                  onChange={(e) => updateRound(round.id, { name: e.target.value })}
                  placeholder="Round name…"
                  className="flex-1 bg-gray-900 border border-gray-700 rounded-md px-2.5 py-1 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />

                {/* Reorder */}
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => moveRound(round.id, -1)}
                    disabled={idx === 0}
                    className="p-0.5 text-gray-600 hover:text-gray-300 disabled:opacity-20 transition-colors"
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveRound(round.id, 1)}
                    disabled={idx === rounds.length - 1}
                    className="p-0.5 text-gray-600 hover:text-gray-300 disabled:opacity-20 transition-colors"
                  >
                    <ArrowDown size={11} />
                  </button>
                </div>

                {/* Remove */}
                <button
                  type="button"
                  onClick={() => removeRound(round.id)}
                  className="p-1 text-gray-600 hover:text-red-400 transition-colors"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Assignment Links */}
        <div className="pt-2 border-t border-gray-800">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-gray-300">Assignment Links</p>
              <p className="text-[11px] text-gray-600 mt-0.5">Up to 2 Drive/Notion links — recruiter picks one when sending to candidate.</p>
            </div>
            {assignmentLinks.length < 2 && (
              <button
                type="button"
                onClick={() => setAssignmentLinks((prev) => [...prev, blankLink()])}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-lg text-xs text-white transition-colors"
              >
                <Plus size={12} /> Add Link
              </button>
            )}
          </div>
          <div className="space-y-2">
            {assignmentLinks.map((link, idx) => (
              <div key={link.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={link.name}
                  onChange={(e) => updateLink(link.id, { name: e.target.value })}
                  placeholder={`Link ${idx + 1} name (e.g. Case Study)`}
                  className="w-32 flex-shrink-0 bg-gray-800 border border-gray-700 rounded-lg px-2.5 py-1.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
                <input
                  type="url"
                  value={link.url}
                  onChange={(e) => updateLink(link.id, { url: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-2.5 py-1.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
                {assignmentLinks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAssignmentLinks((prev) => prev.filter((l) => l.id !== link.id))}
                    className="p-1 text-gray-600 hover:text-red-400 transition-colors"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Interview Panel */}
        <div className="pt-2 border-t border-gray-800">
          <label className="block text-xs font-medium text-gray-400 mb-1">
            Interview Panel Emails
            <span className="ml-2 text-gray-600 font-normal">({panelEmails.length}/{MAX_PANEL})</span>
          </label>
          <div className="flex gap-2 mt-1.5">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => { setEmailInput(e.target.value); setEmailError('') }}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addEmail())}
              placeholder="interviewer@company.com"
              className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="button"
              onClick={addEmail}
              disabled={panelEmails.length >= MAX_PANEL}
              className="flex items-center gap-1 px-3 py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 rounded-lg text-sm text-white transition-colors"
            >
              <Plus size={14} /> Add
            </button>
          </div>
          {emailError && <p className="text-xs text-red-400 mt-1">{emailError}</p>}
          {panelEmails.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {panelEmails.map((email) => (
                <span key={email} className="flex items-center gap-1.5 px-2.5 py-1 bg-gray-800 border border-gray-700 rounded-full text-xs text-gray-300">
                  {email}
                  <button type="button" onClick={() => setPanelEmails((p) => p.filter((e) => e !== email))} className="text-gray-500 hover:text-red-400 transition-colors">
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1.5">Job Description</label>
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none" />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1.5">Requirements</label>
          <textarea value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} rows={3} className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none" />
        </div>
      </div>

      <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={save} loading={saving}>Save Changes</Button>
      </div>
    </Modal>
  )
}
