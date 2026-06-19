'use client'

import { useState } from 'react'
import { Requisition } from '@/types'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { timeAgo, formatDate } from '@/lib/utils'
import { CheckCircle, XCircle, Edit, Mail, Inbox } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface Props {
  requisitions: Requisition[]
  recruiters: { id: string; name: string }[]
  hiringManagers: { id: string; name: string }[]
}

export default function ActionsClient({ requisitions: initial, recruiters, hiringManagers }: Props) {
  const router = useRouter()
  const [reqs, setReqs] = useState(initial)
  const [editing, setEditing] = useState<Requisition | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [loading, setLoading] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<Partial<Requisition> & { recruiter_id?: string; hiring_manager_id?: string }>({})

  function openEdit(req: Requisition) {
    setEditForm({
      parsed_title: req.parsed_title ?? '',
      parsed_department: req.parsed_department ?? '',
      parsed_location: req.parsed_location ?? '',
      parsed_headcount: req.parsed_headcount ?? 1,
      parsed_description: req.parsed_description ?? '',
      parsed_requirements: req.parsed_requirements ?? '',
      recruiter_id: '',
      hiring_manager_id: '',
    })
    setEditing(req)
  }

  async function acceptRequisition(req: Requisition, overrides?: typeof editForm) {
    setLoading(req.id)
    const body = overrides ?? {}
    const res = await fetch(`/api/requisitions/${req.id}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) {
      setReqs((prev) => prev.filter((r) => r.id !== req.id))
      setEditing(null)
    }
    setLoading(null)
  }

  async function rejectRequisition(id: string) {
    setLoading(id)
    await fetch(`/api/requisitions/${id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: rejectReason }),
    })
    setReqs((prev) => prev.filter((r) => r.id !== id))
    setRejecting(null)
    setRejectReason('')
    setLoading(null)
  }

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Actions</h1>
        <p className="text-gray-400 text-sm mt-0.5">
          {reqs.length} pending requisition{reqs.length !== 1 ? 's' : ''} from email
        </p>
      </div>

      {reqs.length === 0 ? (
        <div className="text-center py-20 text-gray-600">
          <Inbox size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">All caught up! No pending requisitions.</p>
          <p className="text-xs mt-1 text-gray-700">New emails are checked daily at midnight IST.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reqs.map((req) => (
            <Card key={req.id} className="overflow-hidden">
              <div className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-gray-100">
                        {req.parsed_title ?? 'Untitled Requisition'}
                      </h3>
                      <Badge variant="warning">Draft</Badge>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-500 mb-3">
                      <span className="flex items-center gap-1"><Mail size={11} /> {req.from_email}</span>
                      <span>·</span>
                      <span>{timeAgo(req.received_at)}</span>
                      {req.parsed_department && <><span>·</span><span>{req.parsed_department}</span></>}
                      {req.parsed_location && <><span>·</span><span>{req.parsed_location}</span></>}
                      {req.parsed_headcount && <><span>·</span><span>{req.parsed_headcount} opening{req.parsed_headcount !== 1 ? 's' : ''}</span></>}
                    </div>

                    {req.raw_body && (
                      <details className="mb-3">
                        <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-400">View original email</summary>
                        <pre className="mt-2 text-xs text-gray-500 whitespace-pre-wrap bg-gray-800 rounded p-3 max-h-40 overflow-y-auto font-sans">
                          {req.raw_body}
                        </pre>
                      </details>
                    )}

                    {req.parsed_description && (
                      <p className="text-sm text-gray-400 line-clamp-2">{req.parsed_description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEdit(req)}
                    >
                      <Edit size={13} /> Edit & Accept
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => acceptRequisition(req)}
                      loading={loading === req.id}
                    >
                      <CheckCircle size={13} /> Accept
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => setRejecting(req.id)}
                    >
                      <XCircle size={13} /> Reject
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Edit & Accept Modal */}
      {editing && (
        <Modal open onClose={() => setEditing(null)} title="Edit Requisition" size="lg">
          <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Input label="Job Title *" value={editForm.parsed_title ?? ''} onChange={(e) => setEditForm({ ...editForm, parsed_title: e.target.value })} />
              </div>
              <Input label="Department" value={editForm.parsed_department ?? ''} onChange={(e) => setEditForm({ ...editForm, parsed_department: e.target.value })} />
              <Input label="Location" value={editForm.parsed_location ?? ''} onChange={(e) => setEditForm({ ...editForm, parsed_location: e.target.value })} />
              <Input label="Headcount" type="number" value={String(editForm.parsed_headcount ?? 1)} onChange={(e) => setEditForm({ ...editForm, parsed_headcount: Number(e.target.value) })} />
              <Select
                label="Assign Recruiter"
                value={editForm.recruiter_id ?? ''}
                onChange={(e) => setEditForm({ ...editForm, recruiter_id: e.target.value })}
                placeholder="Select recruiter"
                options={recruiters.map((r) => ({ value: r.id, label: r.name }))}
              />
              <Select
                label="Hiring Manager"
                value={editForm.hiring_manager_id ?? ''}
                onChange={(e) => setEditForm({ ...editForm, hiring_manager_id: e.target.value })}
                placeholder="Select HM"
                options={hiringManagers.map((r) => ({ value: r.id, label: r.name }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Description</label>
              <textarea
                value={editForm.parsed_description ?? ''}
                onChange={(e) => setEditForm({ ...editForm, parsed_description: e.target.value })}
                rows={4}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Requirements</label>
              <textarea
                value={editForm.parsed_requirements ?? ''}
                onChange={(e) => setEditForm({ ...editForm, parsed_requirements: e.target.value })}
                rows={3}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={() => acceptRequisition(editing, editForm)} loading={loading === editing.id}>
              Accept & Create Job
            </Button>
          </div>
        </Modal>
      )}

      {/* Reject Confirm */}
      {rejecting && (
        <Modal open onClose={() => setRejecting(null)} title="Reject Requisition" size="sm">
          <div className="p-6 space-y-3">
            <p className="text-sm text-gray-400">Optionally add a reason (visible in audit log).</p>
            <Input
              placeholder="Reason (optional)"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
            <Button variant="secondary" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => rejectRequisition(rejecting)} loading={loading === rejecting}>
              Reject
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
