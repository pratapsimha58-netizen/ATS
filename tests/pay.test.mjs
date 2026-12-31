import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computePay, ruleFor, rupees, rupeesInWords, pfIsSelectable } from '../src/lib/offers/pay.ts'

const rule = ruleFor('2026-12-31')
const calc = (ctc, annualBonus = 0, performanceBonus = 0, pf = 'percent') =>
  computePay({ ctc, annualBonus, performanceBonus, pf }, rule)

test('matches the worked examples in the HR training decks', () => {
  // ctc, annual bonus, performance bonus, PF, then basic, HRA, special allowance, gross, PF, ESI
  const cases = [
    [1e6, 3e4, 0, 'percent', 470000, 440000, 0, 910000, 60000, 0],
    [1e6, 3e4, 0, 'flat', 470000, 464000, 0, 934000, 36000, 0],
    [4.6e5, 1e4, 0, 'percent', 220000, 194925, 0, 414925, 27600, 7475],
    [5.5e5, 1e4, 0, 'flat', 265000, 242000, 0, 507000, 33000, 0],
    [3e6, 1e5, 1e5, 'flat', 800000, 1364000, 600000, 2764000, 36000, 0],
    [1.1e6, 5e4, 0, 'flat', 500000, 514000, 0, 1014000, 36000, 0],
    [5.5e5, 25e3, 0, 'flat', 250000, 242000, 0, 492000, 33000, 0],
  ]
  for (const [ctc, ab, pb, pf, ...want] of cases) {
    const r = calc(ctc, ab, pb, pf)
    assert.ok(r.ok)
    const p = r.pay
    assert.deepEqual([p.basic, p.hra, p.specialAllowance, p.gross, p.employerPf, p.employerEsi], want, `CTC ${ctc} ${pf}`)
  }
})

test('limits fall on the right side', () => {
  const p = (ctc, pf) => calc(ctc, 0, 0, pf).pay
  assert.ok(p(504000).employerEsi > 0, 'monthly wage of exactly 21,000 gets ESI')
  assert.equal(p(504001).employerEsi, 0)
  assert.equal(pfIsSelectable(600000, rule), false)
  assert.equal(p(600000, 'flat').pf, 'percent', 'flat PF is ignored where it is not allowed')
  assert.equal(pfIsSelectable(600001, rule), true)
  assert.equal(p(2400000).specialAllowance, 0)
  assert.ok(p(2400001).specialAllowance > 0)
})

test('the parts always add up to the CTC', () => {
  let n = 0
  for (let ctc = 200000; ctc <= 6000000; ctc += 4999)
    for (const ab of [0, 0.05, 0.1])
      for (const pb of [0, 0.1, 0.2])
        for (const pf of ['percent', 'flat']) {
          const r = calc(ctc, Math.round(ctc * ab), Math.round(ctc * pb), pf)
          assert.ok(r.ok, `${ctc} ${ab} ${pb} ${pf}`)
          const p = r.pay
          assert.equal(p.gross + p.annualBonus + p.performanceBonus + p.employerPf + p.employerEsi, ctc)
          assert.equal(p.basic + p.specialAllowance + p.annualBonus, p.wage)
          for (const v of Object.values(p)) if (typeof v === 'number') assert.ok(Number.isInteger(v) && v >= 0)
          n++
        }
  assert.ok(n > 20000)
})

test('bad input is refused with a reason', () => {
  for (const [ctc, ab, pb, pf] of [[0], [-5], [NaN], [5.5], ['570000'], [1e6, 6e5], [1e6, 0, 6e5], [1e6, -1], [1e6, 0, 0, null]]) {
    const r = computePay({ ctc, annualBonus: ab ?? 0, performanceBonus: pb ?? 0, pf: pf === undefined ? 'percent' : pf }, rule)
    assert.equal(r.ok, false, JSON.stringify([ctc, ab, pb, pf]))
    assert.ok(r.errors[0].length > 5)
  }
  assert.throws(() => ruleFor('2026-01-01'))
})

test('amounts in figures and words', () => {
  assert.equal(rupees(570000), '₹5,70,000')
  assert.equal(rupeesInWords(570000), 'Five lakh seventy thousand rupees')
  assert.equal(rupeesInWords(57000), 'Fifty-seven thousand rupees')
  assert.equal(rupeesInWords(12345678), 'One crore twenty-three lakh forty-five thousand six hundred seventy-eight rupees')
})
