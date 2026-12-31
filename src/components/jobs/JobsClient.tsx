'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Job, UserRole } from '@/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { formatDate, getInitials } from '@/lib/utils'
import { Plus, Briefcase, MapPin, Users, ExternalLink } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { CalendarSync } from './CalendarSync'

interface Props {
  jobs: (Job & { application_count?: { count: number }[] })[]
  role: UserRole
  recruiters: { id: string; name: string }[]
  hiringManagers: { id: string; name: string }[]
}

const STATUS_COLORS: Record<string, 'success' | 'warning' | 'muted' | 'danger' | 'info'> = {
  active: 'success',
  paused: 'warning',
  draft: 'muted',
  closed: 'danger',
}

export default function JobsClient({ jobs, role, recruiters, hiringManagers }: Props) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({
    title: '', department: '', location: '', employment_type: 'full_time',
    description: '', requirements: '', salary_min: '', salary_max: '',
    headcount: '1', linkedin_job_url: '', hiring_manager_id: '', recruiter_id: '',
  })

  const filtered = jobs.filter((j) => {
    const matchSearch = j.title.toLowerCase().includes(search.toLowerCase()) ||
      j.department?.toLowerCase().includes(search.toLowerCase())
    const matchStatus = !statusFilter || j.status === statusFilter
    return matchSearch && matchStatus
  })

  async function createJob() {
    setCreating(true)
    const res = await fetch('/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        salary_min: form.salary_min ? Number(form.salary_min) : null,
        salary_max: form.salary_max ? Number(form.salary_max) : null,
        headcount: Number(form.headcount),
        recruiter_id: form.recruiter_id || null,
        hiring_manager_id: form.hiring_manager_id || null,
      }),
    })
    if (res.ok) {
      const job = await res.json()
      setShowCreate(false)
      router.push(`/jobs/${job.id}`)
    }
    setCreating(false)
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Jobs</h1>
          <p className="text-gray-400 text-sm mt-0.5">{filtered.length} opening{filtered.length !== 1 ? 's' : ''}</p>
        </div>
        {(role === 'admin' || role === 'recruiter') && (
          <div className="flex gap-2">
            <CalendarSync jobs={jobs.filter((j) => j.status === 'active')} />
            <Button onClick={() => setShowCreate(true)}>
              <Plus size={16} /> New Job
            </Button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-6">
        <div className="relative flex-1 max-w-xs">
          <input
            type="text"
            placeholder="Search jobs…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 pl-9 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <svg className="absolute left-3 top-2.5 w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="draft">Draft</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {/* Jobs Grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <Briefcase size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No jobs found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((job) => {
            const count = job.application_count?.[0]?.count ?? 0
            return (
              <Link key={job.id} href={`/jobs/${job.id}`}>
                <Card className="hover:border-gray-700 transition-all hover:shadow-lg cursor-pointer h-full">
                  <div className="p-5">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1 min-w-0 mr-2">
                        <h3 className="font-semibold text-gray-100 truncate">{job.title}</h3>
                        {job.department && (
                          <p className="text-xs text-gray-500 mt-0.5">{job.department}</p>
                        )}
                      </div>
                      <Badge variant={STATUS_COLORS[job.status] ?? 'muted'}>
                        {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-gray-500 mb-4">
                      {job.location && (
                        <span className="flex items-center gap-1">
                          <MapPin size={12} /> {job.location}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Users size={12} /> {count} candidate{count !== 1 ? 's' : ''}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-gray-800">
                      <div className="text-xs text-gray-600">
                        {formatDate(job.created_at)}
                      </div>
                      {job.recruiter && (
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 rounded-full bg-indigo-700 flex items-center justify-center text-[10px] font-bold text-white">
                            {getInitials((job.recruiter as any).name)}
                          </div>
                          <span className="text-xs text-gray-500">{(job.recruiter as any).name}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}

      {/* Create Job Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Job Opening" size="lg">
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Input label="Job Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Senior Frontend Engineer" />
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
            <Input label="Headcount" type="number" min="1" value={form.headcount} onChange={(e) => setForm({ ...form, headcount: e.target.value })} />
            <Input label="Min Salary (₹)" type="number" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: e.target.value })} placeholder="e.g. 1200000" />
            <Input label="Max Salary (₹)" type="number" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: e.target.value })} placeholder="e.g. 1800000" />
          </div>

          <div className="col-span-2">
            <Input label="LinkedIn Job URL" value={form.linkedin_job_url} onChange={(e) => setForm({ ...form, linkedin_job_url: e.target.value })} placeholder="https://linkedin.com/jobs/view/..." />
          </div>

          {role === 'admin' && (
            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Assign Recruiter"
                value={form.recruiter_id}
                onChange={(e) => setForm({ ...form, recruiter_id: e.target.value })}
                placeholder="Select recruiter"
                options={recruiters.map((r) => ({ value: r.id, label: r.name }))}
              />
              <Select
                label="Hiring Manager"
                value={form.hiring_manager_id}
                onChange={(e) => setForm({ ...form, hiring_manager_id: e.target.value })}
                placeholder="Select HM"
                options={hiringManagers.map((r) => ({ value: r.id, label: r.name }))}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Job Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={4}
              placeholder="Role overview, responsibilities…"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Requirements</label>
            <textarea
              value={form.requirements}
              onChange={(e) => setForm({ ...form, requirements: e.target.value })}
              rows={3}
              placeholder="Skills, experience, qualifications…"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-800">
          <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
          <Button onClick={createJob} loading={creating} disabled={!form.title}>Create Job</Button>
        </div>
      </Modal>
    </div>
  )
}
