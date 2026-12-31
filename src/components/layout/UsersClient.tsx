'use client'

import { useState } from 'react'
import { User, UserRole } from '@/types'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { getInitials, formatDate } from '@/lib/utils'
import { UserPlus, MoreVertical } from 'lucide-react'
import { useRouter } from 'next/navigation'

const ROLE_COLORS: Record<UserRole, 'info' | 'success' | 'warning' | 'muted' | 'default'> = {
  admin: 'info',
  recruiter: 'success',
  hiring_manager: 'warning',
  interviewer: 'muted',
  observer: 'default',
}

interface Props {
  users: User[]
  currentUserId: string
}

export default function UsersClient({ users: initial, currentUserId }: Props) {
  const router = useRouter()
  const [users, setUsers] = useState(initial)
  const [seen, setSeen] = useState(initial)
  if (seen !== initial) { setSeen(initial); setUsers(initial) } // show someone just added
  const [showInvite, setShowInvite] = useState(false)
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'recruiter' as UserRole })
  const [inviting, setInviting] = useState(false)
  const [error, setError] = useState('')

  async function inviteUser() {
    if (!inviteForm.email) { setError('Email is required'); return }
    setInviting(true)
    setError('')

    const res = await fetch('/api/users/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inviteForm),
    })

    if (res.ok) {
      setShowInvite(false)
      setInviteForm({ email: '', role: 'recruiter' })
      router.refresh()
    } else {
      const data = await res.json()
      setError(data.error ?? 'They could not be added.')
    }
    setInviting(false)
  }

  async function updateRole(userId: string, role: UserRole) {
    await fetch(`/api/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    })
    setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, role } : u))
  }

  async function toggleActive(userId: string, isActive: boolean) {
    await fetch(`/api/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !isActive }),
    })
    setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, is_active: !isActive } : u))
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Team</h1>
          <p className="text-gray-400 text-sm mt-0.5">{users.length} members</p>
        </div>
        <Button onClick={() => setShowInvite(true)}>
          <UserPlus size={16} /> Add Member
        </Button>
      </div>

      <Card>
        <div className="divide-y divide-gray-800">
          {users.map((u) => (
            <div key={u.id} className="flex items-center gap-4 px-6 py-4">
              <div className="w-9 h-9 rounded-full bg-indigo-700 flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
                {u.avatar_url
                  ? <img src={u.avatar_url} alt={u.name} className="w-9 h-9 rounded-full object-cover" />
                  : getInitials(u.name)
                }
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-gray-100">{u.name}</p>
                  {u.id === currentUserId && <span className="text-xs text-gray-600">(you)</span>}
                  {!u.is_active && <Badge variant="danger">Inactive</Badge>}
                </div>
                <p className="text-xs text-gray-500">{u.email}</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={ROLE_COLORS[u.role]}>{u.role.replace('_', ' ')}</Badge>
                {u.id !== currentUserId && (
                  <div className="flex items-center gap-2">
                    <select
                      value={u.role}
                      onChange={(e) => updateRole(u.id, e.target.value as UserRole)}
                      className="bg-gray-800 border border-gray-700 rounded-md px-2 py-1 text-xs text-gray-300 focus:outline-none"
                    >
                      <option value="admin">Admin</option>
                      <option value="recruiter">Recruiter</option>
                      <option value="hiring_manager">Hiring Manager</option>
                      <option value="interviewer">Interviewer</option>
                      <option value="observer">Observer</option>
                    </select>
                    <button
                      onClick={() => toggleActive(u.id, u.is_active)}
                      className={`text-xs px-2 py-1 rounded-md border transition-colors ${
                        u.is_active
                          ? 'border-gray-700 text-gray-500 hover:border-red-700 hover:text-red-400'
                          : 'border-green-700 text-green-400 hover:bg-green-700/10'
                      }`}
                    >
                      {u.is_active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal open={showInvite} onClose={() => setShowInvite(false)} title="Add Team Member" size="sm">
        <div className="p-6 space-y-4">
          {error && <p className="text-sm text-red-400 bg-red-500/10 px-3 py-2 rounded-lg">{error}</p>}
          <Input
            label="Email Address"
            type="email"
            value={inviteForm.email}
            onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
            placeholder="name@socialbeat.in"
            autoFocus
          />
          <Select
            label="Role"
            value={inviteForm.role}
            onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as UserRole })}
            options={[
              { value: 'admin', label: 'Admin' },
              { value: 'recruiter', label: 'Recruiter' },
              { value: 'hiring_manager', label: 'Hiring Manager' },
              { value: 'interviewer', label: 'Interviewer' },
              { value: 'observer', label: 'Observer' },
            ]}
          />
          <p className="text-xs text-gray-500">
            No email is sent. Ask them to open this site and sign in with Google using this address.
            Recruiters and hiring managers see only the jobs they are set on.
          </p>
        </div>
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
          <Button variant="secondary" onClick={() => setShowInvite(false)}>Cancel</Button>
          <Button onClick={inviteUser} loading={inviting}>Give access</Button>
        </div>
      </Modal>
    </div>
  )
}
