'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { computePay, pfIsSelectable, rupeesInWords, type PayRule, type PfChoice } from '@/lib/offers/pay'
import PayTable from './PayTable'

export interface Level { id: string; code: string; titles: string; notice_months: number }

export interface OfferFormValues {
  candidate_name: string
  candidate_email: string
  home_address: string
  job_title: string
  city: string
  level_id: string
  start_date: string
  ctc: string
  annual_bonus: string
  performance_bonus: string
  pf_choice: PfChoice | ''
}

interface Props {
  initial: OfferFormValues
  levels: Level[]
  rule: PayRule
  applicationId?: string // creating
  offerId?: string // editing
  cancelsApproval?: boolean
}

const digits = (s: string) => s.replace(/[^\d]/g, '')
const grouped = (s: string) => (s ? new Intl.NumberFormat('en-IN').format(Number(s)) : '')

export default function OfferForm({ initial, levels, rule, applicationId, offerId, cancelsApproval }: Props) {
  const router = useRouter()
  const [v, setV] = useState(initial)
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const change = (k: keyof OfferFormValues, value: string) => {
    setErrors([])
    setV((p) => ({ ...p, [k]: value }))
  }
  const set = (k: keyof OfferFormValues) => (e: { target: { value: string } }) => change(k, e.target.value)
  const setMoney = (k: 'ctc' | 'annual_bonus' | 'performance_bonus') => (e: { target: { value: string } }) =>
    change(k, digits(e.target.value).slice(0, 10))

  const ctc = Number(v.ctc || 0)
  const pfOpen = ctc > 0 && pfIsSelectable(ctc, rule)
  const numbers = { ctc, annualBonus: Number(v.annual_bonus || 0), performanceBonus: Number(v.performance_bonus || 0) }
  const result = ctc > 0 ? computePay({ ...numbers, pf: v.pf_choice || null }, rule) : null
  const level = levels.find((l) => l.id === v.level_id)

  async function save() {
    setSaving(true)
    setErrors([])
    try {
      const res = await fetch(offerId ? `/api/offers/${offerId}` : '/api/offers', {
        method: offerId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...v,
          ctc: numbers.ctc,
          annual_bonus: numbers.annualBonus,
          performance_bonus: numbers.performanceBonus,
          pf_choice: v.pf_choice || null,
          ...(offerId ? { action: 'save' } : { application_id: applicationId }),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrors(data.errors ?? [data.error ?? 'The offer could not be saved.'])
        return
      }
      router.push(`/offers/${data.id}`)
      router.refresh()
    } catch {
      setErrors(['The offer could not be saved. Check your connection and try again.'])
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 items-start">
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Candidate and role</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Input label="Full name" value={v.candidate_name} onChange={set('candidate_name')} />
            <Input label="Email" type="email" value={v.candidate_email} onChange={set('candidate_email')} />
            <Input label="Home address with PIN code" value={v.home_address} onChange={set('home_address')} />
            <Input label="Job title" value={v.job_title} onChange={set('job_title')} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="City" value={v.city} onChange={set('city')} />
              <Input label="Joining date" type="date" value={v.start_date} onChange={set('start_date')} />
            </div>
            <Select
              label="Level"
              value={v.level_id}
              onChange={set('level_id')}
              placeholder="Choose a level"
              options={levels.map((l) => ({ value: l.id, label: `${l.code} · ${l.titles}` }))}
            />
            {level && <p className="text-sm text-gray-400">Notice period after probation: {level.notice_months} months</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Pay per year</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Input label="CTC (₹)" inputMode="numeric" value={grouped(v.ctc)} onChange={setMoney('ctc')} />
              {ctc > 0 && <p className="text-sm text-gray-300 mt-1.5">{rupeesInWords(ctc)}</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Annual bonus (₹)" inputMode="numeric" value={grouped(v.annual_bonus)} onChange={setMoney('annual_bonus')} placeholder="0" />
              <Input label="Performance bonus (₹)" inputMode="numeric" value={grouped(v.performance_bonus)} onChange={setMoney('performance_bonus')} placeholder="0" />
            </div>
            {pfOpen ? (
              <Select
                label="Employer PF"
                value={v.pf_choice}
                onChange={set('pf_choice')}
                placeholder="Choose PF"
                options={[{ value: 'percent', label: '12% of wage' }, { value: 'flat', label: 'Flat ₹36,000 a year' }]}
              />
            ) : ctc > 0 && <p className="text-sm text-gray-400">Employer PF is fixed at 12% of wage for this CTC.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6 lg:sticky lg:top-6">
        <Card>
          <CardHeader><CardTitle>Pay breakup</CardTitle></CardHeader>
          <CardContent>
            {!result && <p className="text-sm text-gray-400">Enter the CTC to see the breakup.</p>}
            {result?.ok === false && result.errors.map((e) => <p key={e} className="text-sm text-yellow-400">{e}</p>)}
            {result?.ok && <PayTable pay={result.pay} />}
          </CardContent>
        </Card>

        {errors.length > 0 && (
          <ul role="alert" className="text-sm text-red-400 bg-red-500/10 px-4 py-3 rounded-lg space-y-1">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        {cancelsApproval && <p className="text-sm text-yellow-400">Saving cancels the current approval. The offer goes back to draft.</p>}
        <div className="flex gap-3">
          <Button onClick={save} loading={saving}>Save draft</Button>
          <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}
