import { createClient } from '@/lib/supabase/server'
import { computePay, ruleFor, type PfChoice } from './pay'

/** The signed-in, active person, with a client limited to what they may see. */
export async function getActor() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase.from('users').select('id, role, is_active').eq('id', user.id).single()
  if (!profile?.is_active) return null
  return { supabase, actor: { id: profile.id as string, role: profile.role as string } }
}

export interface OfferFields {
  candidate_name: string
  candidate_email: string
  home_address: string
  job_title: string
  city: string
  level_id: string
  start_date: string
  ctc: number
  annual_bonus: number
  performance_bonus: number
  pf_choice: PfChoice | null
}

/** Today's date in India, YYYY-MM-DD. */
export function today(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/**
 * Checks what the recruiter typed and works out pay on the server.
 * Pay and notice sent by the browser are ignored.
 */
export function readOfferFields(body: Record<string, unknown>, levels: { id: string; notice_months: number }[]) {
  const errors: string[] = []
  const f = {
    candidate_name: text(body.candidate_name),
    candidate_email: text(body.candidate_email).toLowerCase(),
    home_address: text(body.home_address),
    job_title: text(body.job_title),
    city: text(body.city),
    level_id: text(body.level_id),
    start_date: text(body.start_date),
  }
  if (!/\p{L}{2,}/u.test(f.candidate_name) || /(^|\s)\.|\.$/.test(f.candidate_name)) errors.push('Enter the full name, with no stray dots.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.candidate_email)) errors.push('Enter a valid email address.')
  if (f.home_address.length < 15 || !/\b\d{6}\b/.test(f.home_address)) errors.push('Enter the complete home address, including the 6-digit PIN code.')
  if (!f.job_title) errors.push('Enter the job title.')
  if (!f.city) errors.push('Enter the city.')
  const level = levels.find((l) => l.id === f.level_id)
  if (!level) errors.push('Choose a level.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.start_date) || Number.isNaN(Date.parse(f.start_date))) errors.push('Enter the joining date.')
  else if (f.start_date < today()) errors.push('The joining date is in the past.')

  const rule = ruleFor(today())
  const pf = body.pf_choice === 'percent' || body.pf_choice === 'flat' ? body.pf_choice : null
  const result = computePay({
    ctc: body.ctc as number,
    annualBonus: body.annual_bonus as number,
    performanceBonus: body.performance_bonus as number,
    pf,
  }, rule)
  if (!result.ok) errors.push(...result.errors)

  if (errors.length || !result.ok || !level) return { ok: false as const, errors }
  return {
    ok: true as const,
    values: {
      ...f,
      notice_months: level.notice_months,
      ctc: result.pay.ctc,
      annual_bonus: result.pay.annualBonus,
      performance_bonus: result.pay.performanceBonus,
      pf_choice: result.pay.pf,
      pay: result.pay,
      pay_rule: rule.id,
    },
  }
}
