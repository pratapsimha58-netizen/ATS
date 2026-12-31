// Pay structure for full-time offers. All amounts are whole rupees per year.
// Rules and worked examples: offer-module.md, "Pay structure".

export type PfChoice = 'percent' | 'flat'

export interface PayRule {
  id: string
  from: string // first offer date (YYYY-MM-DD) this rule applies to
  wageShare: number
  specialAllowanceShare: number
  specialAllowanceAboveCtc: number
  pfRate: number
  pfFlatYearly: number
  pfChoiceAboveMonthlyWage: number
  esiRate: number
  esiUpToMonthlyWage: number // inclusive
}

// To change a rate, add a rule with a later date. Never edit one that offers already use.
export const PAY_RULES: PayRule[] = [
  {
    id: '2026-09-17',
    from: '2026-09-17',
    wageShare: 0.5,
    specialAllowanceShare: 0.2,
    specialAllowanceAboveCtc: 2_400_000,
    pfRate: 0.12,
    pfFlatYearly: 36_000,
    pfChoiceAboveMonthlyWage: 25_000,
    esiRate: 0.0325,
    esiUpToMonthlyWage: 21_000,
  },
]

export function ruleFor(date: string): PayRule {
  const match = PAY_RULES.filter((r) => r.from <= date).sort((a, b) => b.from.localeCompare(a.from))[0]
  if (!match) throw new Error(`No pay rule covers ${date}`)
  return match
}

export interface PayInput {
  ctc: number
  annualBonus: number
  performanceBonus: number
  pf: PfChoice | null
}

export interface PayBreakup {
  ctc: number
  wage: number
  basic: number
  hra: number
  specialAllowance: number
  gross: number
  annualBonus: number
  performanceBonus: number
  employerPf: number
  employerEsi: number
  pf: PfChoice
}

export type PayResult = { ok: true; pay: PayBreakup } | { ok: false; errors: string[] }

/** Whether the recruiter picks between 12% and flat PF, or 12% is fixed. */
export function pfIsSelectable(ctc: number, rule: PayRule): boolean {
  return (ctc * rule.wageShare) / 12 > rule.pfChoiceAboveMonthlyWage
}

export function computePay(input: PayInput, rule: PayRule): PayResult {
  const { ctc, annualBonus, performanceBonus } = input
  const errors: string[] = []

  if (!Number.isInteger(ctc) || ctc <= 0) errors.push('Enter the yearly CTC in whole rupees.')
  if (!Number.isInteger(annualBonus) || annualBonus < 0) errors.push('Annual bonus must be zero or more, in whole rupees.')
  if (!Number.isInteger(performanceBonus) || performanceBonus < 0) errors.push('Performance bonus must be zero or more, in whole rupees.')
  if (errors.length) return { ok: false, errors }

  const selectable = pfIsSelectable(ctc, rule)
  if (selectable && !input.pf) return { ok: false, errors: ['Choose 12% or flat PF.'] }
  const pf: PfChoice = selectable ? input.pf! : 'percent'

  const exactWage = ctc * rule.wageShare
  const wage = Math.round(exactWage)
  const specialAllowance = ctc > rule.specialAllowanceAboveCtc ? Math.round(ctc * rule.specialAllowanceShare) : 0
  const basic = wage - annualBonus - specialAllowance
  const employerPf = pf === 'flat' ? rule.pfFlatYearly : Math.round(exactWage * rule.pfRate)
  const employerEsi = exactWage / 12 <= rule.esiUpToMonthlyWage ? Math.round(exactWage * rule.esiRate) : 0
  // HRA takes whatever is left, so the parts always add up to the CTC exactly.
  const hra = ctc - basic - specialAllowance - annualBonus - performanceBonus - employerPf - employerEsi

  if (basic < 0) errors.push('Annual bonus is too high: it leaves no basic pay.')
  if (hra < 0) errors.push('Performance bonus is too high: it leaves no HRA.')
  if (errors.length) return { ok: false, errors }

  return {
    ok: true,
    pay: {
      ctc, wage, basic, hra, specialAllowance,
      gross: basic + hra + specialAllowance,
      annualBonus, performanceBonus, employerPf, employerEsi, pf,
    },
  }
}

/** ₹5,70,000 */
export function rupees(n: number): string {
  return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function under100(n: number): string {
  return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
}

/** Rupees in words with lakh and crore, so a missing zero is easy to spot. */
export function rupeesInWords(n: number): string {
  if (!Number.isInteger(n) || n < 0) return ''
  if (n === 0) return 'Zero rupees'
  const parts: string[] = []
  const crore = Math.floor(n / 1e7)
  if (crore) parts.push(`${crore < 100 ? under100(crore) : crore} crore`)
  const lakh = Math.floor((n % 1e7) / 1e5)
  if (lakh) parts.push(`${under100(lakh)} lakh`)
  const thousand = Math.floor((n % 1e5) / 1e3)
  if (thousand) parts.push(`${under100(thousand)} thousand`)
  const hundred = Math.floor((n % 1e3) / 100)
  if (hundred) parts.push(`${ONES[hundred]} hundred`)
  if (n % 100) parts.push(under100(n % 100))
  const text = parts.join(' ')
  return text[0].toUpperCase() + text.slice(1) + ' rupees'
}
