'use client'

import { useState, useEffect, useCallback } from 'react'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Job, Application, User, PipelineStage, PIPELINE_STAGES, Round } from '@/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn, getInitials, formatDate, timeAgo } from '@/lib/utils'
import { Plus, ExternalLink, Calendar, MessageSquare, ChevronLeft, Trash2, Settings, ClipboardList } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AddCandidateModal from '@/components/candidates/AddCandidateModal'
import ScheduleInterviewModal from '@/components/interviews/ScheduleInterviewModal'
import EditJobModal from '@/components/jobs/EditJobModal'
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
  // Sync when server re-fetches (e.g. after router.refresh() from Sourcing tab upload)
  useEffect(() => { setApps(applications) }, [applications])
  const [showAddCandidate, setShowAddCandidate] = useState(false)
  const [showEditJob, setShowEditJob] = useState(false)
  const [scheduleFor, setScheduleFor] = useState<Application | null>(null)
  const [shareAssignmentFor, setShareAssignmentFor] = useState<Application | null>(null)
  const [movingId, setMovingId] = useState<string | null>(null)

  const canEditPipeline = currentUser.role === 'admin' || currentUser.role === 'recruiter'

  // Build columns: fixed bookends + custom rounds in the middle
  const FIXED_START: PipelineStage[] = ['applied']
  const FIXED_END: PipelineStage[] = ['offer', 'hired', 'rejected']
  const rounds: Round[] = job.rounds ?? []

  // Each column is either a fixed stage key or a round id
  const allColumnKeys: string[] = [
    ...FIXED_START,
    ...rounds.map((r) => r.id),
    ...FIXED_END,
  ]

  // Label + color for any column key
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
      // orphaned stage (round deleted) — put in applied
      else groups['applied']?.push(app)
    })
    return groups
  }

  async function onDragEnd(result: DropResult) {
    if (!result.destination || !canEditPipeline) return
    const { draggableId, destination } = result
    const newStage = destination.droppableId as PipelineStage
    const app = apps.find((a) => a.id === draggableId)
    if (!app || app.stage === newStage) return

    setMovingId(draggableId)
    setApps((prev) => prev.map((a) => a.id === draggableId ? { ...a, stage: newStage } : a))

    const res = await fetch(`/api/applications/${draggableId}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: newStage }),
    })

    if (!res.ok) {
      setApps((prev) => prev.map((a) => a.id === draggableId ? { ...a, stage: app.stage } : a))
    }
    setMovingId(null)
  }

  async function deleteApplication(appId: string) {
    setApps((prev) => prev.filter((a) => a.id !== appId))
    await fetch(`/api/applications/${appId}`, { method: 'DELETE' })
  }

  async function clearStage(stage: string) {
    const stageApps = apps.filter((a) => a.stage === stage)
    if (!stageApps.length) return
    const label = stageMap[stage]?.label ?? stage
    if (!confirm(`Remove all ${stageApps.length} candidate${stageApps.length !== 1 ? 's' : ''} from ${label}?`)) return
    const ids = stageApps.map((a) => a.id)
    setApps((prev) => prev.filter((a) => !ids.includes(a.id)))
    await fetch(`/api/applications/bulk-delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    })
  }

  function onCandidateAdded(newApp: Application) {
    setApps((prev) => [newApp, ...prev])
    setShowAddCandidate(false)
  }

  const groups = groupByStage()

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

        {job.linkedin_job_url && (
          <a
            href={job.linkedin_job_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
          >
            <ExternalLink size={11} /> LinkedIn Job Posting
          </a>
        )}
      </div>

      {/* Kanban */}
      <div className="flex-1 overflow-x-auto p-6">
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-3 h-full min-w-max items-start">
            {allColumnKeys.map((stage) => {
              const stageMeta = stageMap[stage]
              const stageApps = groups[stage] ?? []
              const roundForStage = rounds.find((r) => r.id === stage)
              const isAssignmentCol = roundForStage?.type === 'assignment'
              return (
                <div key={stage} className="flex flex-col w-64 flex-shrink-0 group/col rounded-2xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.03)', boxShadow: '0 0 0 1px rgba(255,255,255,0.06), 0 4px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.07)' }}>
                  {/* Column header */}
                  <div className="flex items-center justify-between px-3 pt-3 pb-2" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <div className="flex items-center gap-2">
                      <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-md border', stageMeta?.color)}>
                        {stageMeta?.label ?? stage}
                      </span>
                      <span className="text-xs text-gray-600 font-medium tabular-nums">{stageApps.length}</span>
                    </div>
                    {canEditPipeline && stageApps.length > 0 && (
                      <button
                        onClick={() => clearStage(stage as string)}
                        className="opacity-0 group-hover/col:opacity-100 text-[10px] text-gray-600 hover:text-red-400 transition-all px-1.5 py-0.5 rounded hover:bg-red-500/10"
                        title={`Clear all from ${stageMeta?.label ?? stage}`}
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <Droppable droppableId={stage} isDropDisabled={!canEditPipeline}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={cn(
                          'flex-1 p-2 min-h-[480px] transition-all duration-150 space-y-2',
                          snapshot.isDraggingOver ? 'bg-[var(--accent-muted)]' : 'bg-transparent'
                        )}
                      >
                        {stageApps.map((app, index) => (
                          <Draggable
                            key={app.id}
                            draggableId={app.id}
                            index={index}
                            isDragDisabled={!canEditPipeline || movingId === app.id}
                          >
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                              >
                                <CandidateCard
                                  app={app}
                                  isDragging={snapshot.isDragging}
                                  isMoving={movingId === app.id}
                                  onSchedule={() => setScheduleFor(app)}
                                  onDelete={() => deleteApplication(app.id)}
                                  canEdit={canEditPipeline}
                                  isAssignmentRound={isAssignmentCol}
                                  onShareAssignment={() => setShareAssignmentFor(app)}
                                />
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              )
            })}
          </div>
        </DragDropContext>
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
            // Optimistically advance the card from 'applied' → first round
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

function CandidateCard({
  app, isDragging, isMoving, onSchedule, onDelete, canEdit, isAssignmentRound, onShareAssignment,
}: {
  app: Application
  isDragging: boolean
  isMoving: boolean
  onSchedule: () => void
  onDelete: () => void
  canEdit: boolean
  isAssignmentRound?: boolean
  onShareAssignment?: () => void
}) {
  const candidate = app.candidate!

  return (
    <div
      className={cn('rounded-xl p-3 transition-all duration-150 group', isMoving && 'opacity-40')}
      style={isDragging ? {
        background: 'rgba(255,255,255,0.08)',
        boxShadow: '0 0 0 1px rgba(255,255,255,0.15), 0 16px 40px rgba(0,0,0,0.5)',
        transform: 'rotate(1.5deg) scale(1.02)',
      } : {
        background: 'rgba(255,255,255,0.04)',
        boxShadow: '0 0 0 1px rgba(255,255,255,0.06), 0 2px 8px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.05)',
      }}
    >
      <div className="flex items-start gap-2.5 mb-2">
        <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0" style={{ backgroundColor: 'var(--accent)' }}>
          {getInitials(candidate.name)}
        </div>
        <div className="flex-1 min-w-0">
          <Link
            href={`/jobs/${app.job_id}/candidates/${app.id}`}
            className="text-sm font-medium text-gray-100 hover:text-indigo-400 transition-colors truncate block"
            onClick={(e) => e.stopPropagation()}
          >
            {candidate.name}
          </Link>
          {candidate.linkedin_url && (
            <a
              href={candidate.linkedin_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-0.5"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink size={10} /> LinkedIn
            </a>
          )}
        </div>
      </div>

      {isAssignmentRound && canEdit && (
        <div className="mb-2">
          <button
            onClick={onShareAssignment}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-medium px-2 py-1.5 rounded-lg text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 hover:border-purple-500/40 transition-all"
          >
            <ClipboardList size={11} />
            Share Assignment
          </button>
        </div>
      )}
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-600">{timeAgo(app.applied_at)}</span>
        {canEdit && (
          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {!isAssignmentRound && (
            <button
              onClick={onSchedule}
              className="p-1 rounded hover:bg-gray-700 text-gray-500 hover:text-gray-300 transition-colors"
              title="Schedule interview"
            >
              <Calendar size={12} />
            </button>
            )}
            <Link
              href={`/jobs/${app.job_id}/candidates/${app.id}`}
              className="p-1 rounded hover:bg-gray-700 text-gray-500 hover:text-gray-300 transition-colors"
              title="View profile"
              onClick={(e) => e.stopPropagation()}
            >
              <MessageSquare size={12} />
            </Link>
            <button
              onClick={(e) => {
                e.stopPropagation()
                if (confirm(`Remove ${candidate.name} from this job?`)) onDelete()
              }}
              className="p-1 rounded hover:bg-red-900/40 text-gray-500 hover:text-red-400 transition-colors"
              title="Remove from pipeline"
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
