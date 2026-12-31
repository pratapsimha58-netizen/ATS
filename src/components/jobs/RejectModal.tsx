'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'

interface Props {
  name: string
  stage: string
  stages: { value: string; label: string }[]
  onClose: () => void
  onReject: (from: string, reason: string) => void
}

export default function RejectModal({ name, stage, stages, onClose, onReject }: Props) {
  const [from, setFrom] = useState(stages.some((s) => s.value === stage) ? stage : stages[0].value)
  const [reason, setReason] = useState('')
  return (
    <Modal open onClose={onClose} title={`Reject ${name}`} size="sm">
      <div className="p-6 space-y-4">
        <Select label="Rejected from" value={from} onChange={(e) => setFrom(e.target.value)} options={stages} />
        <label className="block text-sm font-medium text-gray-300">
          Reason (optional)
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500}
            className="mt-1.5 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </label>
      </div>
      <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={() => onReject(from, reason.trim())}>Reject</Button>
      </div>
    </Modal>
  )
}
