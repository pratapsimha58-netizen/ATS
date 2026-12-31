// Turns interview invites into pipeline facts: which job, and which round.
// Anything unclear returns null so a person decides. Nothing here guesses a rejection or an offer.

export interface Meeting {
  key: string
  title: string
  start: string
  end?: string | null
  meetLink?: string | null
  location?: string | null
  held: boolean // meeting notes exist, so it happened
  files: { name: string; url: string }[]
}
export interface JobLite { id: string; title: string; location?: string | null }
export interface RoundLite { id: string; type: string; name: string }

const FAMILIES: [string, RegExp][] = [
  ['intern', /\bintern(ship)?\b/i],
  ['programmatic', /programm?atic/i],
  ['marketplace', /market\s?place|e-?commerce/i],
  ['seo', /\bseo\b/i],
  ['video', /video editor/i],
  ['copy', /copy\s?writer/i],
  ['design', /designer|visuali[sz]er/i],
  ['acd', /\bacd\b|associate creative director/i],
  ['martech', /martech/i],
  ['influencer', /influencer(?!\.in)/i],
  ['media', /paid media|performance marketing|\bmedia\b/i],
  ['sam', /\bsam\b|account manage|strategic[ -]+account|client servicing/i],
  ['bd', /\bbd\b|business development|growth/i],
]
const CITIES: [string, RegExp][] = [
  ['Mumbai', /mumbai|bombay/i], ['Gurugram', /gurugram|gurgaon|\bggn\b/i],
  ['Bengaluru', /bangalore|bengaluru|\bblr\b/i], ['Chennai', /chennai/i],
]
const LEVELS: [string, RegExp][] = [
  ['lead', /\bavp\b|\bad\b|group head|associate director|director|\bhead\b/i],
  ['manager', /manager/i],
  ['senior', /\bsr\b|\bsn\b|senior/i],
  ['specialist', /specialist|speacilist|\bsp\b/i],
]
const all = (list: [string, RegExp][], text: string) => list.filter(([, re]) => re.test(text)).map(([k]) => k)
// "Senior Specialist" is senior, not both.
const levels = (text: string) => { const l = all(LEVELS, text); return l.includes('senior') ? l.filter((x) => x !== 'specialist') : l }
// "(Influencer.in)" is the company the invite is from, not the role.
const clean = (t: string) => t.replace(/\(\s*(influencer\.in|social beat)\s*\)/gi, ' ')

export function matchJob<T extends JobLite>(title: string, jobs: T[]): T | null {
  const t = clean(title)
  const family = all(FAMILIES, t)[0]
  if (!family) return null
  const city = all(CITIES, t)[0]
  let found = jobs.filter((j) => all(FAMILIES, j.title)[0] === family)
  if (city) found = found.filter((j) => all(CITIES, j.location ?? '')[0] === city)
  else if (new Set(found.map((j) => j.location)).size > 1) return null
  const level = levels(t)[0]
  if (level) {
    const same = found.filter((j) => levels(j.title).includes(level))
    if (same.length) found = same
    // A senior role and a specialist role are not the same opening.
    else if (found.some((j) => levels(j.title).length)) return null
  }
  return found.length === 1 ? found[0] : null
}

const isAssignment = (name: string) => /assign|assess?ment|proposal|audit report|marketing strate/i.test(name)

/** The furthest interview round the invites prove, or null when there are none. */
export function roundReached(meetings: Meeting[], rounds: RoundLite[]): RoundLite | null {
  const interviews = rounds.filter((r) => r.type === 'interview')
  if (!meetings.length || !interviews.length) return null
  const sorted = [...meetings].sort((a, b) => a.start.localeCompare(b.start))
  const last = sorted[sorted.length - 1]
  // A meeting with no notes may have been missed and rebooked, so only the latest one counts without proof.
  const days = new Set(sorted.filter((m) => m.held || m === last).map((m) => m.start.slice(0, 10))).size
  const label = Math.max(...sorted.map((m) =>
    /\bR3\b|cultur|in\s*-?\s*person/i.test(m.title) ? 3 : /\bR2\b|second interview/i.test(m.title) ? 2 : /\bR1\b/i.test(m.title) ? 1 : 0))
  let n = label === 1 && /\bR1\b/i.test(last.title) ? 1 : Math.max(label, days)
  if (sorted.some((m) => m.files.some((f) => isAssignment(f.name)))) n = Math.max(n, 2)
  return interviews[Math.min(n, interviews.length) - 1]
}

/** Which round one meeting was, given everything up to it. */
export const roundOf = (m: Meeting, all: Meeting[], rounds: RoundLite[]) =>
  roundReached(all.filter((x) => x.key === m.key || Date.parse(x.start) < Date.parse(m.start)), rounds)

export function cvFrom(meetings: Meeting[]): string | null {
  const files = [...meetings].sort((a, b) => b.start.localeCompare(a.start)).flatMap((m) => m.files)
  return (files.find((f) => /resume|\bcv\b|_cv/i.test(f.name)) ?? files.find((f) => !isAssignment(f.name)))?.url ?? null
}

export interface Invite extends Meeting { email: string; name: string; interviewers?: string[] }
export interface KnownApp { id: string; email: string; stage: string; job: JobLite & { rounds: RoundLite[] } }
export interface KnownInterview { id: string; key: string; start: string; status: string; applicationId: string; title?: string; held?: boolean; roundId?: string | null; interviewers?: string[] }
type FullJob = JobLite & { rounds: RoundLite[] }

/** Works out what the invites change. Only ever moves people forward, and never touches offers, hires or rejections. */
export function planSync(invites: Invite[], cancelled: string[], jobs: FullJob[], apps: KnownApp[], known: KnownInterview[], removed: string[] = []) {
  const byKey = new Map(known.map((k) => [k.key, k]))
  const people = new Map<string, Invite[]>()
  for (const i of invites) people.set(i.email, [...(people.get(i.email) ?? []), i])

  const plan = {
    create: [] as { email: string; name: string; jobId: string; stage: string; meetings: Invite[] }[],
    addInterviews: [] as { applicationId: string; meeting: Invite; round: RoundLite | null }[],
    reschedule: [] as { id: string; start: string }[],
    cancel: known.filter((k) => k.status === 'scheduled' && cancelled.includes(k.key)).map((k) => k.id),
    move: [] as { applicationId: string; from: string; to: string; at: string }[],
    fill: [] as { id: string; round?: RoundLite; interviewers?: string[] }[],
    unsure: [] as { email: string; name: string; title: string; start: string }[],
  }
  for (const [email, list] of people) {
    const meetings = list.sort((a, b) => a.start.localeCompare(b.start))
    const last = meetings[meetings.length - 1]
    const mine = apps.filter((a) => a.email === email)
    if (!mine.length) {
      const job = matchJob(last.title, jobs)
      // Someone a recruiter removed is never added back without a person choosing.
      if (job && !removed.includes(email)) plan.create.push({ email, name: nameOf(last), jobId: job.id, stage: roundReached(meetings, job.rounds)?.id ?? 'applied', meetings })
      else plan.unsure.push({ email, name: nameOf(last), title: last.title, start: last.start })
      continue
    }
    const match = matchJob(last.title, jobs)
    const app = mine.find((a) => a.job.id === match?.id) ?? mine[0]
    // Earlier interviews that are outside the calendar window still count towards the round.
    const keys = new Set(meetings.map((m) => m.key))
    const all: Meeting[] = [
      ...known.filter((k) => k.applicationId === app.id && !keys.has(k.key) && k.status !== 'cancelled')
        .map((k) => ({ key: k.key, title: k.title ?? '', start: k.start, held: !!k.held, files: [] })),
      ...meetings,
    ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    for (const m of meetings) {
      const k = byKey.get(m.key)
      const round = roundOf(m, all, app.job.rounds)
      if (k) {
        const interviewers = m.interviewers && m.interviewers.join() !== (k.interviewers ?? []).join() ? m.interviewers : undefined
        const missing = !k.roundId && round ? round : undefined
        if (interviewers || missing) plan.fill.push({ id: k.id, round: missing, interviewers })
      }
      if (!k) plan.addInterviews.push({ applicationId: app.id, meeting: m, round })
      else if (Date.parse(k.start) !== Date.parse(m.start)) plan.reschedule.push({ id: k.id, start: m.start })
    }
    const order = ['applied', ...app.job.rounds.map((r) => r.id)]
    const to = roundReached(all, app.job.rounds)
    const isNew = meetings.some((m) => !byKey.has(m.key))
    // Only a new invite moves someone, so a recruiter's own correction is not undone.
    if (isNew && to && order.includes(app.stage) && order.indexOf(to.id) > order.indexOf(app.stage))
      plan.move.push({ applicationId: app.id, from: app.stage, to: to.id, at: last.start })
  }
  return plan
}

export function nameOf(i: { name: string; email: string }): string {
  const raw = i.name.trim() || i.email.split('@')[0].replace(/\+.*/, '').replace(/[._\d]+/g, ' ').trim() || i.email
  return raw.split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}
