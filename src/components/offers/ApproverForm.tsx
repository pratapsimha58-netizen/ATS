'use client'

import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'

export default function ApproverForm({ people, approver, backup }: { people: { id: string; name: string }[]; approver: string; backup: string }) {
  const [a, setA] = useState(approver)
  const [b, setB] = useState(backup)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const options = people.map((p) => ({ value: p.id, label: p.name }))

  async function save() {
    setSaving(true)
    setMessage(null)
    try {
      const res = await fetch('/api/offers/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approver_id: a, backup_approver_id: b }),
      })
      setMessage(res.ok ? { ok: true, text: 'Saved.' } : { ok: false, text: (await res.json()).error ?? 'That could not be saved.' })
    } catch {
      setMessage({ ok: false, text: 'That could not be saved. Check your connection and try again.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4">
        <Select label="Approver" value={a} onChange={(e) => setA(e.target.value)} options={[{ value: '', label: 'Choose a person' }, ...options]} />
        <Select label="Backup, for when the approver is away" value={b} onChange={(e) => setB(e.target.value)} options={[{ value: '', label: 'No backup' }, ...options]} />
        <p className="text-sm text-gray-400">The approver can approve offers they created. The backup cannot.</p>
        <div className="flex items-center gap-3">
          <Button onClick={save} loading={saving}>Save</Button>
          {message && <p role="status" className={`text-sm ${message.ok ? 'text-green-400' : 'text-red-400'}`}>{message.text}</p>}
        </div>
      </CardContent>
    </Card>
  )
}
