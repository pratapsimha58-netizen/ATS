import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchJob, planSync, roundReached } from '../src/lib/calendar/match.ts'

const rounds = [['interview', 'r1'], ['assignment', 'a'], ['interview', 'r2'], ['interview', 'r3']].map(([type, id]) => ({ id, type, name: id }))
const job = (id, title, location) => ({ id, title, location, rounds })
const jobs = [job('im', 'Specialist - Influencer', 'Mumbai'), job('ig', 'Specialist - Influencer', 'Gurugram'), job('sm', 'Manager - SAM', 'Chennai'),
  job('ss', 'Senior Specialist - SAM', 'Chennai'), job('sp', 'Specialist - SAM', 'Chennai'), job('pm', 'Senior Specialist - Paid Media', 'Bengaluru')]
const inv = (o) => ({ key: 'k1', email: 'a@x.com', name: 'Test Person', title: '(Influencer.in) Interview Invite - Influencer Marketing Specialist (R1 - Mumbai) - Test', start: '2026-12-01T10:00:00+05:30', held: true, files: [], ...o })
const id = (t) => matchJob(t, jobs)?.id

test('invites find their job, and unclear ones are left for a person', () => {
  assert.equal(id(inv().title), 'im')
  assert.equal(id('Sr Sp Performance Marketing-Bangalore-Test'), 'pm')
  assert.equal(id('Sr Sp SAM-Chennai-Test'), 'ss')
  assert.equal(id('SAM Role-Chennai-Test'), undefined, 'three SAM jobs in Chennai')
  assert.equal(id('Influencer Marketing role - Test'), undefined, 'no city')
  assert.equal(id('(Influencer.in) Interview Invite - Test'), undefined, 'company name is not a role')
  assert.equal(id('Influencer Marketing (Internship - Mumbai)'), undefined)
  assert.equal(id('Specialist - Paid Media - Bangalore'), undefined, 'wrong level')
})

test('the round comes from labels, held meetings and assignments', () => {
  const r = (...m) => roundReached(m.map((x, i) => inv({ key: 'k' + i, start: `2026-12-0${i + 1}T10:00:00+05:30`, ...x })), rounds)?.id
  assert.equal(r({}), 'r1')
  assert.equal(r({ held: false, title: 'x' }, { title: 'x' }), 'r1', 'a missed call that was rebooked is one round')
  assert.equal(r({ title: 'x' }, { title: 'x' }), 'r2')
  assert.equal(r({}, {}), 'r1', 'still labelled R1')
  assert.equal(r({ files: [{ name: 'Assignment - Test.pdf', url: 'u' }] }), 'r2')
  assert.equal(r({ title: 'In person Cultural Round - SEO' }), 'r3')
})

test('adds new people once, moves forward only, respects recruiters', () => {
  const app = (stage) => [{ id: 'app', email: 'a@x.com', stage, job: jobs[0] }]
  const known = [{ id: 'i1', key: 'k1', start: '2026-12-01T04:30:00Z', status: 'scheduled', applicationId: 'app' }]
  const third = inv({ key: 'k3', title: 'Influencer Specialist (R3 - Mumbai)', start: '2026-12-09T10:00:00+05:30' })

  assert.equal(planSync([inv()], [], jobs, [], []).create[0].stage, 'r1')
  assert.equal(planSync([inv()], [], jobs, [], [], ['a@x.com']).create.length, 0, 'removed people stay removed')
  assert.equal(planSync([inv({ title: 'Test discussion role' })], [], jobs, [], []).unsure.length, 1)

  const again = planSync([inv()], [], jobs, app('r1'), known)
  assert.deepEqual([again.create, again.addInterviews, again.move, again.reschedule], [[], [], [], []])
  assert.equal(planSync([inv(), third], [], jobs, app('r1'), known).move[0].to, 'r3')
  assert.equal(planSync([inv(), third], [], jobs, app('r3'), known).move.length, 0)
  for (const s of ['offer', 'hired', 'rejected']) assert.equal(planSync([inv(), third], [], jobs, app(s), known).move.length, 0, s)
  assert.equal(planSync([inv({ title: 'x (R3 - Mumbai) influencer' })], [], jobs, app('applied'), known).move.length, 0, 'an old invite never undoes a correction')
  assert.equal(planSync([inv({ start: '2026-12-02T10:00:00+05:30' })], [], jobs, app('r1'), known).reschedule.length, 1)
  assert.deepEqual(planSync([], ['k1'], jobs, app('r1'), known).cancel, ['i1'])
})
