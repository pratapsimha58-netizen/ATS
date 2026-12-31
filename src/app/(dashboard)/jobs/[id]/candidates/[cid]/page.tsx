import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Mail, Phone, ExternalLink, Briefcase, GraduationCap, Zap, FileText, MapPin, Video, MapPinned } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { PIPELINE_STAGES, VERDICT_LABELS, VERDICT_COLORS } from '@/types'
import { formatDate } from '@/lib/utils'
import { feedbackDue, feedbackFileName, inIndia, type FeedbackRecord, type InterviewLite } from '@/lib/feedback'
import FeedbackRequest from '@/components/interviews/FeedbackRequest'
import GooglePanel from '@/components/candidates/GooglePanel'
import RescheduleButton from '@/components/interviews/RescheduleButton'

interface ParsedProfile {
  headline?: string
  location?: string
  summary?: string
  skills?: string[]
  experience?: { title: string; company: string; duration: string; description?: string }[]
  education?: { school: string; degree: string; years: string }[]
}

export default async function CandidateProfilePage({
  params,
}: {
  params: Promise<{ id: string; cid: string }>
}) {
  const { id: jobId, cid: appId } = await params
  const supabase = await createClient()

  const { data: app } = await supabase
    .from('applications')
    .select('*, candidate:candidates(*), job:jobs(id,title,department,rounds), interviews(*, feedback(is_submitted, by:users!feedback_submitted_by_fkey(email)))')
    .eq('id', appId)
    .single()

  if (!app) notFound()

  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('role').eq('id', user!.id).single()
  const canOffer = app.stage === 'offer' && ['admin', 'recruiter'].includes(profile?.role ?? '')

  const c = app.candidate as {
    id: string
    name: string
    email?: string
    phone?: string
    linkedin_url?: string
    resume_url?: string
    linkedin_profile?: ParsedProfile
    notes?: string
  }

  // Every round's feedback for this person, from this role and any earlier one
  const { data: history, error: historyError } = await supabase.rpc('candidate_feedback', { cand: c.id })
  if (historyError) console.error('[feedback]', historyError.message)
  const feedback = (history ?? []) as FeedbackRecord[]
  const canChase = ['admin', 'recruiter'].includes(profile?.role ?? '')
  const interviewRows = ((app.interviews ?? []) as (Omit<InterviewLite, 'feedback'> & { feedback: { is_submitted: boolean; by: { email: string } | null }[] })[])
    .map((iv) => ({ ...iv, application: { status: app.status }, feedback: iv.feedback.map((f) => ({ is_submitted: f.is_submitted, email: f.by?.email ?? null })) }))
  const due = new Map(feedbackDue(interviewRows, new Date()).map((iv) => [iv.id, iv.waitingOn]))

  const parsed: ParsedProfile = c.linkedin_profile ?? {}
  const experience = parsed.experience ?? []
  const education = parsed.education ?? []
  const skills = parsed.skills ?? []
  const stageMeta = PIPELINE_STAGES.find((s) => s.key === app.stage)

  return (
    <div className="max-w-3xl mx-auto p-6">
      <Link
        href={`/jobs/${jobId}`}
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-300 transition-colors mb-6"
      >
        <ChevronLeft size={16} /> Back to pipeline
      </Link>

      {/* Header card */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-full bg-indigo-700 flex items-center justify-center text-xl font-bold text-white flex-shrink-0">
              {c.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{c.name}</h1>
              {parsed.headline && <p className="text-gray-400 text-sm mt-0.5">{parsed.headline}</p>}
              {(parsed.location ?? c.notes) && (
                <p className="text-gray-600 text-xs mt-1 flex items-center gap-1">
                  <MapPin size={11} /> {parsed.location ?? c.notes}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge variant="info">{stageMeta?.label ?? (app.job?.rounds as { id: string; name: string }[] | undefined)?.find((r) => r.id === app.stage)?.name ?? app.stage}</Badge>
            {app.stage === 'rejected' && (
              <span className="text-xs text-gray-400 text-right">
                From {app.rejected_from_name ?? 'a round that was not recorded'}{app.rejected_at ? `, ${inIndia(app.rejected_at)}` : ''}
                {app.rejection_reason && <span className="block text-gray-500">{app.rejection_reason}</span>}
              </span>
            )}
            <span className="text-xs text-gray-600">Applied {formatDate(app.applied_at)}</span>
            {canOffer && (
              <Link href={`/offers/new?application=${app.id}`} className="px-3 py-1.5 rounded-lg text-sm font-medium text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)]">
                Create or open offer
              </Link>
            )}
          </div>
        </div>

        {/* Contact */}
        <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t border-gray-800">
          {c.email && (
            <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-indigo-400 transition-colors">
              <Mail size={13} /> {c.email}
            </a>
          )}
          {c.phone && (
            <a href={`tel:${c.phone}`} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-indigo-400 transition-colors">
              <Phone size={13} /> {c.phone}
            </a>
          )}
          {c.linkedin_url && (
            <a href={c.linkedin_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 transition-colors">
              <ExternalLink size={13} /> LinkedIn
            </a>
          )}
          {c.resume_url && (
            <a href={c.resume_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-indigo-400 transition-colors">
              <FileText size={13} /> Resume
            </a>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <GooglePanel applicationId={app.id} />

        {(feedback.length > 0 || historyError) && (
          <Section title="Feedback" icon={<FileText size={14} />}>
            {historyError && <p className="text-sm text-red-400">Feedback could not be loaded. Reload the page.</p>}
            <ul className="space-y-3">
              {feedback.map((f) => (
                <li key={f.id} className="py-2 border-b border-gray-800 last:border-0">
                  <div className="flex items-start justify-between gap-3">
                    <a href={`/api/candidates/${c.id}/feedback/${f.id}`} className="text-sm font-medium text-gray-200 hover:text-indigo-400 break-all" title="Download">
                      {feedbackFileName(f)}
                    </a>
                    {f.verdict && <span className={`text-xs font-semibold whitespace-nowrap ${VERDICT_COLORS[f.verdict]}`}>{VERDICT_LABELS[f.verdict]}</span>}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {f.application_id !== app.id && <span className="text-amber-400">Earlier role: </span>}
                    {[f.job_title, f.job_location].filter(Boolean).join(', ')} · received {inIndia(f.submitted_at)}
                  </p>
                  {f.notes && <p className="text-xs text-gray-400 mt-1 whitespace-pre-line">{f.notes}</p>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {parsed.summary && (
          <Section title="Summary">
            <p className="text-sm text-gray-400 leading-relaxed">{parsed.summary}</p>
          </Section>
        )}

        {skills.length > 0 && (
          <Section title="Skills">
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span key={skill} className="text-xs px-2.5 py-1 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/15">
                  {skill}
                </span>
              ))}
            </div>
          </Section>
        )}

        {experience.length > 0 && (
          <Section title="Experience" icon={<Briefcase size={14} />}>
            <div className="space-y-4">
              {experience.map((exp, i) => (
                <div key={i} className="border-l-2 border-gray-800 pl-4">
                  <p className="text-sm font-medium text-gray-200">{exp.title}</p>
                  <p className="text-xs text-gray-500">{exp.company}{exp.duration ? ` · ${exp.duration}` : ''}</p>
                  {exp.description && <p className="text-xs text-gray-600 mt-1">{exp.description}</p>}
                </div>
              ))}
            </div>
          </Section>
        )}

        {education.length > 0 && (
          <Section title="Education" icon={<GraduationCap size={14} />}>
            <div className="space-y-3">
              {education.map((edu, i) => (
                <div key={i} className="border-l-2 border-gray-800 pl-4">
                  <p className="text-sm font-medium text-gray-200">{edu.school}</p>
                  <p className="text-xs text-gray-500">{edu.degree}{edu.years ? ` · ${edu.years}` : ''}</p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {Array.isArray(app.interviews) && app.interviews.length > 0 && (
          <Section title="Interviews" icon={<Zap size={14} />}>
            <div className="space-y-3">
              {(app.interviews as {
                id: string
                title?: string
                type: string
                scheduled_at: string
                duration_min: number
                status: string
                meet_link?: string
                location?: string
                notes?: string
                round_name?: string | null
              }[]).map((iv) => (
                <div key={iv.id} className="py-2 border-b border-gray-800 last:border-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-200">{iv.title ?? iv.type}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{iv.round_name ? `${iv.round_name} · ` : ''}{inIndia(iv.scheduled_at)} · {iv.duration_min} min</p>
                      {iv.meet_link && (
                        <a href={iv.meet_link} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[var(--accent-text)] hover:underline mt-1">
                          <Video size={10} /> Join Meet
                        </a>
                      )}
                      {iv.location && !iv.meet_link && (
                        <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
                          <MapPinned size={10} /> {iv.location}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge variant={iv.status === 'cancelled' ? 'danger' : iv.status === 'completed' ? 'success' : iv.status === 'rescheduled' ? 'warning' : 'muted'}>
                        {iv.status}
                      </Badge>
                      <RescheduleButton interview={iv} />
                    </div>
                  </div>
                  {due.has(iv.id) && (
                    <FeedbackRequest interviewId={iv.id} round={iv.round_name ?? null} job={app.job?.title ?? 'interview'} at={iv.scheduled_at} waitingOn={due.get(iv.id)!} canChase={canChase} />
                  )}
                  {iv.status !== 'cancelled' && (
                    <Link href={`/interviews/${iv.id}/feedback`} className="inline-block mt-1.5 text-xs text-[var(--accent-text)] hover:underline">Feedback form</Link>
                  )}
                  {iv.notes && <p className="text-xs text-gray-600 mt-1.5 italic">{iv.notes}</p>}
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>
    </div>
  )
}

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
      <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
        {icon} {title}
      </h2>
      {children}
    </div>
  )
}
