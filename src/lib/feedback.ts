export interface InterviewLite {
  id: string
  scheduled_at: string
  duration_min: number
  status: string
  interviewer_emails: string[] | null
  application: { status: string } | null
  feedback: { is_submitted: boolean; email: string | null }[]
}

/**
 * Interviews that are over and still need feedback, with who is yet to send it.
 * Assignments never appear, because only interviews have an entry. Moving the candidate on does not clear it.
 * Pass an email to get only what that person owes.
 */
export function feedbackDue<T extends InterviewLite>(interviews: T[], now: Date, onlyFor?: string): (T & { waitingOn: string[] })[] {
  return interviews.flatMap((iv) => {
    const over = Date.parse(iv.scheduled_at) + iv.duration_min * 60_000 <= now.getTime()
    if (!over || iv.status === 'cancelled' || iv.application?.status !== 'active') return []
    const sent = iv.feedback.filter((f) => f.is_submitted)
    const from = new Set(sent.map((f) => f.email?.toLowerCase()))
    const asked = (iv.interviewer_emails ?? []).map((e) => e.toLowerCase())
    const waitingOn = asked.filter((e) => !from.has(e))
    if (onlyFor) return waitingOn.includes(onlyFor.toLowerCase()) ? [{ ...iv, waitingOn }] : []
    return waitingOn.length || (!asked.length && !sent.length) ? [{ ...iv, waitingOn }] : []
  })
}

/** The interview round someone is about to have, from the stage they are in. Skips assignments. */
export function roundFor(stage: string, rounds: { id: string; type: string; name: string }[]) {
  const at = rounds.findIndex((r) => r.id === stage)
  return rounds.slice(Math.max(at, 0)).find((r) => r.type === 'interview') ?? null
}

export const inIndia = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

export interface FeedbackRecord {
  id: string
  interview_id: string
  application_id: string
  round_name: string | null
  given_by: string
  verdict: 'strong_yes' | 'yes' | 'no' | 'strong_no' | null
  scorecard: Record<string, number> | null
  notes: string | null
  submitted_at: string
  interviewed_at: string
  job_title: string
  job_location: string | null
}

const part = (s: string) => s.normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'Unknown'

/** InterviewID_Round_FeedbackGiver_Feedback.txt. The ID is the first 8 characters; the full one is inside the file. */
export const feedbackFileName = (f: FeedbackRecord) =>
  `${f.interview_id.slice(0, 8)}_${part(f.round_name ?? 'Round not set')}_${part(f.given_by)}_Feedback.txt`

export function feedbackFile(f: FeedbackRecord, candidate: string): string {
  const day = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
  const verdict = f.verdict ? f.verdict.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Not given'
  const scores = Object.entries(f.scorecard ?? {}).map(([k, v]) => `  ${k}: ${v ? `${v}/5` : 'not scored'}`)
  return [
    `Candidate: ${candidate}`,
    `Role: ${[f.job_title, f.job_location].filter(Boolean).join(', ')}`,
    `Round: ${f.round_name ?? 'Not set'}`,
    `Interview ID: ${f.interview_id}`,
    `Interviewed: ${day(f.interviewed_at)} IST`,
    `Feedback from: ${f.given_by}`,
    `Feedback received: ${day(f.submitted_at)} IST`,
    '', `Recommendation: ${verdict}`,
    ...(scores.length ? ['', 'Scores:', ...scores] : []),
    '', 'Notes:', f.notes?.trim() || 'None', '',
  ].join('\r\n')
}
