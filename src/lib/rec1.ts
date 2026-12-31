// Asks rec1 (rec1.sbprism.com) about one candidate. rec1 holds the team's Google sign-ins;
// this app only gets the answer, never the keys.

export interface CandidateTrail {
  meetings: {
    title: string
    start: string
    end: string | null
    meetLink: string | null
    staff: string[]
    candidateResponse: string
    files: { name: string; url: string }[]
  }[]
  possibleFiles: { name: string; url: string; from: string }[]
  problems: string[]
}

export function rec1Ready(): boolean {
  return !!process.env.REC1_URL && !!process.env.REC1_LINK_KEY
}

export async function candidateTrail(email: string, name: string): Promise<CandidateTrail> {
  const res = await fetch(`${process.env.REC1_URL}/.netlify/functions/ats`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.REC1_LINK_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, name }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`rec1 answered ${res.status}`)
  return res.json()
}

/** Recent and upcoming candidate interviews across every recruiter connected to rec1. */
export async function recentInterviews(): Promise<{ meetings: import('./calendar/match').Invite[]; cancelled: string[]; problems: string[] }> {
  const res = await fetch(`${process.env.REC1_URL}/.netlify/functions/ats`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.REC1_LINK_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ list: 'interviews' }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`rec1 answered ${res.status}`)
  return res.json()
}
