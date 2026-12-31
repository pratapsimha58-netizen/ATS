'use client'

import { useState, useEffect } from 'react'
import { Job, Application, User, PipelineStage, PIPELINE_STAGES, Round } from '@/types'
import { Button } from '@/components/ui/button'
import { cn, getInitials, timeAgo } from '@/lib/utils'
import { Plus, ExternalLink, Calendar, MessageSquare, Trash2, Settings, ChevronLeft, ClipboardList, ChevronRight, ChevronDown } from 'lucide-react'
import { feedbackDue, type InterviewLite } from '@/lib/feedback'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AddCandidateModal from '@/components/candidates/AddCandidateModal'
import ScheduleInterviewModal from '@/components/interviews/ScheduleInterviewModal'
import RejectModal from '@/components/jobs/RejectModal'
import EditJobModal from '@/components/jobs/EditJobModal'
import OfferButton from '@/components/offers/OfferButton'
import ShareAssignmentModal from '@/components/assignments/ShareAssignmentModal'

interface Props {
  job: Job
  applications: Application[]
  interviewers: User[]
  allUsers: User[]
  currentUser: User
}

export default function JobPipelineClient({ job, applications, interviewers, allUsers, currentUser }: Props) {
  const router = useRouter()
  const [apps, setApps] = useState<Application[]>(applications)
  useEffect(() => { setApps(applications) }, [applications])

  const [showAddCandidate, setShowAddCandidate] = useState(false)
  const [showEditJob, setShowEditJob] = useState(false)
  const [scheduleFor, setScheduleFor] = useState<Application | null>(null)
  const [rejecting, setRejecting] = useState<Application | null>(null)
  const [shareAssignmentFor, setShareAssignmentFor] = useState<Application | null>(null)
  const [activeStage, setActiveStage] = useState<string>(() => {
    // Open on the first stage that has someone in it.
    const keys = ['applied', ...(job.rounds ?? []).map((r) => r.id), 'offer', 'hired', 'rejected']
    return keys.find((k) => applications.some((a) => a.stage === k)) ?? 'applied'
  })

  const canEditPipeline = currentUser.role === 'admin' || currentUser.role === 'recruiter'

  const FIXED_START: PipelineStage[] = ['applied']
  const FIXED_END: PipelineStage[] = ['offer', 'hired', 'rejected']
  const rounds: Round[] = job.rounds ?? []

  const allColumnKeys: string[] = [
    ...FIXED_START,
    ...rounds.map((r) => r.id),
    ...FIXED_END,
  ]

  const fixedMeta = Object.fromEntries(PIPELINE_STAGES.map((s) => [s.key, s]))
  const roundMeta = Object.fromEntries(
    rounds.map((r) => [
      r.id,
      {
        key: r.id,
        label: r.name,
        color: r.type === 'interview'
          ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
          : 'bg-purple-500/20 text-purple-400 border-purple-500/30',
      },
    ])
  )
  const stageMap: Record<string, { key: string; label: string; color: string }> = {
    ...fixedMeta,
    ...roundMeta,
  }

  function groupByStage() {
    const groups: Record<string, Application[]> = {}
    allColumnKeys.forEach((k) => (groups[k] = []))
    apps.forEach((app) => {
      if (groups[app.stage]) groups[app.stage].push(app)
      else groups['applied']?.push(app)
    })
    return groups
  }

  async function moveStage(appId: string, newStage: string, rejection?: { rejected_from_stage: string; rejection_reason: string }) {
    const app = apps.find((a) => a.id === appId)
    if (!app || app.stage === newStage) return
    if (newStage === 'rejected' && !rejection) return setRejecting(app)
    setApps((prev) => prev.map((a) => a.id === appId ? { ...a, stage: newStage as PipelineStage } : a))
    // Follow the candidate, so the Create offer button is right there
    if (newStage === 'offer') setActiveStage('offer')
    const res = await fetch(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: newStage, ...rejection }),
    })
    if (res.ok) {
      const saved = await res.json()
      setApps((prev) => prev.map((a) => a.id === appId ? { ...a, rejected_from_name: saved.rejected_from_name, rejection_reason: saved.rejection_reason } : a))
    } else {
      setApps((prev) => prev.map((a) => a.id === appId ? { ...a, stage: app.stage } : a))
      if (newStage === 'offer') setActiveStage(activeStage)
    }
  }

  async function deleteApplication(appId: string) {
    const before = apps
    setApps((prev) => prev.filter((a) => a.id !== appId))
    const res = await fetch(`/api/applications/${appId}`, { method: 'DELETE' }).catch(() => null)
    if (!res?.ok) {
      setApps(before)
      const data = await res?.json().catch(() => null)
      alert(data?.error ?? 'The candidate could not be removed. Try again.')
    }
  }

  function onCandidateAdded(newApp: Application) {
    setApps((prev) => [newApp, ...prev])
    setShowAddCandidate(false)
  }

  const groups = groupByStage()
  const activeApps = groups[activeStage] ?? []
  const activeRound = rounds.find((r) => r.id === activeStage)
  const isAssignmentCol = activeRound?.type === 'assignment'

  // Next stage key for "Move forward" action
  const activeIdx = allColumnKeys.indexOf(activeStage)
  const nextStageKey = activeIdx < allColumnKeys.length - 1 ? allColumnKeys[activeIdx + 1] : null
  const nextStageLabel = nextStageKey ? (stageMap[nextStageKey]?.label ?? nextStageKey) : null

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex-shrink-0 px-6 py-4 border-b border-gray-800 bg-gray-900">
        <div className="flex items-center gap-3 mb-3">
          <Link href="/jobs" className="text-gray-500 hover:text-gray-300 transition-colors">
            <ChevronLeft size={18} />
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-white truncate">{job.title}</h1>
            <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-500">
              {job.department && <span>{job.department}</span>}
              {job.location && <span>· {job.location}</span>}
              <span>· {apps.length} candidate{apps.length !== 1 ? 's' : ''}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {currentUser.role === 'admin' && (
              <Button variant="secondary" size="sm" onClick={() => setShowEditJob(true)}>
                <Settings size={13} /> Edit Job
              </Button>
            )}
            {canEditPipeline && (
              <Button size="sm" onClick={() => setShowAddCandidate(true)}>
                <Plus size={13} /> Add Candidate
              </Button>
            )}
          </div>
        </div>

        {/* Stage tabs */}
        <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-hide">
          {allColumnKeys.map((key) => {
            const meta = stageMap[key]
            const count = groups[key]?.length ?? 0
            const isActive = activeStage === key
            return (
              <button
                key={key}
                onClick={() => setActiveStage(key)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all',
                  isActive
                    ? 'bg-gray-700 text-white'
                    : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
                )}
              >
                <span>{meta?.label ?? key}</span>
                {count > 0 && (
                  <span className={cn(
                    'text-[10px] font-semibold px-1.5 py-0.5 rounded-full min-w-[18px] text-center',
                    isActive ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400'
                  )}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {rejecting && (
        <RejectModal
          name={rejecting.candidate?.name ?? 'candidate'}
          stage={rejecting.stage}
          stages={allColumnKeys.filter((k) => !['hired', 'rejected'].includes(k)).map((k) => ({ value: k, label: stageMap[k]?.label ?? k }))}
          onClose={() => setRejecting(null)}
          onReject={(rejected_from_stage, rejection_reason) => { setRejecting(null); moveStage(rejecting.id, 'rejected', { rejected_from_stage, rejection_reason }) }}
        />
      )}

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {activeApps.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-600 text-sm">
            <span className="text-2xl mb-2">—</span>
            No candidates in {stageMap[activeStage]?.label ?? activeStage}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 bg-gray-900/50">
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide w-8">#</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Name</th>
                {activeStage === 'offer' && (
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Offer</th>
                )}
                {activeStage === 'rejected' && (
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Rejected from</th>
                )}
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Email</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Phone</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Last interview</th>
                <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody>
              {activeApps.map((app, idx) => {
                const candidate = app.candidate!
                return (
                  <tr
                    key={app.id}
                    className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors group"
                  >
                    <td className="px-5 py-3 text-xs text-gray-600 tabular-nums">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0" style={{ backgroundColor: 'var(--accent)' }}>
                          {getInitials(candidate.name)}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/jobs/${app.job_id}/candidates/${app.id}`}
                            className="font-medium text-gray-100 hover:text-indigo-400 transition-colors block truncate"
                          >
                            {candidate.name}
                          </Link>
                          {candidate.linkedin_url && (
                            <a
                              href={candidate.linkedin_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-blue-500 hover:text-blue-400 flex items-center gap-0.5"
                            >
                              <ExternalLink size={9} /> LinkedIn
                            </a>
                          )}
                        </div>
                      </div>
                    </td>
                    {activeStage === 'offer' && (
                      <td className="px-4 py-3">
                        <OfferButton applicationId={app.id} offers={app.offers} canCreate={canEditPipeline} />
                      </td>
                    )}
                    {activeStage === 'rejected' && (
                      <td className="px-4 py-3 text-xs text-gray-300">
                        {app.rejected_from_name ?? 'Not recorded'}
                        {app.rejection_reason && <span className="block text-gray-500">{app.rejection_reason}</span>}
                      </td>
                    )}
                    <td className="px-4 py-3 text-gray-400 text-xs">
                      {candidate.email || <span className="text-gray-700">—</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">
                      {candidate.phone || <span className="text-gray-700">—</span>}
                    </td>
                    <LastInterview app={app} />
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {isAssignmentCol && canEditPipeline && (
                          <button
                            onClick={() => setShareAssignmentFor(app)}
                            className="flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 transition-all"
                            title="Share assignment"
                          >
                            <ClipboardList size={11} /> Send
                          </button>
                        )}
                        {!isAssignmentCol && canEditPipeline && (
                          <button
                            onClick={() => setScheduleFor(app)}
                            className="p-1.5 rounded-md hover:bg-gray-700 text-gray-500 hover:text-gray-300 transition-colors"
                            title="Schedule interview"
                          >
                            <Calendar size={13} />
                          </button>
                        )}
                        {nextStageKey && canEditPipeline && (
                          <button
                            onClick={() => moveStage(app.id, nextStageKey)}
                            className="flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md text-green-300 bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 transition-all"
                            title={`Move to ${nextStageLabel}`}
                          >
                            {nextStageLabel} <ChevronRight size={11} />
                          </button>
                        )}
                        {canEditPipeline && (
                          <select
                            value=""
                            onChange={(e) => moveStage(app.id, e.target.value)}
                            aria-label={`Move ${candidate.name} to another stage`}
                            className="bg-gray-800 border border-gray-700 rounded-md px-2 py-1 text-[11px] text-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="" disabled>Move to…</option>
                            {allColumnKeys.filter((k) => k !== activeStage).map((k) => (
                              <option key={k} value={k}>{stageMap[k]?.label ?? k}</option>
                            ))}
                          </select>
                        )}
                        <Link
                          href={`/jobs/${app.job_id}/candidates/${app.id}`}
                          className="p-1.5 rounded-md hover:bg-gray-700 text-gray-500 hover:text-gray-300 transition-colors"
                          title="View profile"
                        >
                          <MessageSquare size={13} />
                        </Link>
                        {canEditPipeline && (
                          <span title={app.offers?.length ? 'Has an offer, so can’t be removed. Move to Rejected instead.' : 'Remove from pipeline'}>
                          <button
                            onClick={() => {
                              if (confirm(`Remove ${candidate.name} from this job?`)) deleteApplication(app.id)
                            }}
                            disabled={!!app.offers?.length}
                            className="p-1.5 rounded-md hover:bg-red-900/40 text-gray-500 hover:text-red-400 transition-colors disabled:opacity-30 disabled:pointer-events-none"
                            aria-label="Remove from pipeline"
                          >
                            <Trash2 size={13} />
                          </button>
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {showAddCandidate && (
        <AddCandidateModal
          jobId={job.id}
          onClose={() => setShowAddCandidate(false)}
          onAdded={onCandidateAdded}
        />
      )}

      {scheduleFor && (
        <ScheduleInterviewModal
          application={scheduleFor}
          panelEmails={job.panel_emails ?? []}
          onClose={() => setScheduleFor(null)}
          onScheduled={() => {
            if (scheduleFor.stage === 'applied') {
              const firstRound = rounds[0]
              const nextStage = firstRound ? firstRound.id : 'screening'
              setApps((prev) =>
                prev.map((a) => a.id === scheduleFor.id ? { ...a, stage: nextStage as PipelineStage } : a)
              )
            }
            setScheduleFor(null)
            router.refresh()
          }}
        />
      )}

      {showEditJob && (
        <EditJobModal
          job={job}
          allUsers={allUsers}
          onClose={() => setShowEditJob(false)}
          onSaved={() => { setShowEditJob(false); router.refresh() }}
        />
      )}

      {shareAssignmentFor && (
        <ShareAssignmentModal
          applicationId={shareAssignmentFor.id}
          candidateName={shareAssignmentFor.candidate?.name ?? 'Candidate'}
          assignmentLinks={job.assignment_links ?? []}
          assignmentSends={shareAssignmentFor.assignment_sends ?? []}
          onClose={() => setShareAssignmentFor(null)}
          onSent={(newSends) => {
            setApps((prev) =>
              prev.map((a) =>
                a.id === shareAssignmentFor.id ? { ...a, assignment_sends: newSends } : a
              )
            )
            setShareAssignmentFor(null)
          }}
        />
      )}
    </div>
  )
}

type PipelineInterview = Omit<InterviewLite, 'feedback' | 'application'> & { feedback?: { is_submitted: boolean; by: { email: string } | null }[] }

function LastInterview({ app }: { app: Application }) {
  const [now] = useState(() => new Date())
  const interviews = (app.interviews ?? []) as unknown as PipelineInterview[]
  const latest = interviews.filter((i) => i.status !== 'cancelled').map((i) => i.scheduled_at).sort((a, b) => Date.parse(a) - Date.parse(b)).pop()
  const due = feedbackDue(interviews.map((i) => ({
    ...i, application: { status: app.status }, feedback: (i.feedback ?? []).map((f) => ({ is_submitted: f.is_submitted, email: f.by?.email ?? null })),
  })), now).length
  return (
    <td className="px-4 py-3 text-xs text-gray-400">
      {latest ? <span title={timeAgo(latest)}>{new Date(latest).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}</span> : <span className="text-gray-700">None yet</span>}
      {due > 0 && <Link href={`/jobs/${app.job_id}/candidates/${app.id}`} className="block text-amber-400 hover:underline">Feedback due{due > 1 ? ` (${due})` : ''}</Link>}
    </td>
  )
}
