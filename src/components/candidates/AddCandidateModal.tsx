'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Application } from '@/types'

interface Props {
  jobId: string
  onClose: () => void
  onAdded: (app: Application) => void
}

export default function AddCandidateModal({ jobId, onClose, onAdded }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '', email: '', phone: '', linkedin_url: '', resume_url: '',
  })

  async function submit() {
    if (!form.name.trim()) { setError('Name is required'); return }
    setLoading(true)
    setError('')

    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidate: { ...form, source: 'manual' }, job_id: jobId }),
    })

    if (res.ok) {
      const app = await res.json()
      onAdded(app)
    } else {
      const data = await res.json()
      setError(data.error ?? 'Failed to add candidate')
    }
    setLoading(false)
  }

  return (
    <Modal open onClose={onClose} title="Add Candidate" size="md">
      <div className="p-6 space-y-4">
        {error && <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}
        <Input label="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jane Smith" autoFocus />
        <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jane@example.com" />
        <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" />
        <Input label="LinkedIn URL" value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} placeholder="https://linkedin.com/in/..." />
        <Input label="Resume URL" value={form.resume_url} onChange={(e) => setForm({ ...form, resume_url: e.target.value })} placeholder="https://..." />
      </div>
      <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} loading={loading}>Add Candidate</Button>
      </div>
    </Modal>
  )
}
