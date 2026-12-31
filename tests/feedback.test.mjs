import { test } from 'node:test'
import assert from 'node:assert/strict'
import { feedbackDue, feedbackFile, feedbackFileName, roundFor } from '../src/lib/feedback.ts'
import { planSync } from '../src/lib/calendar/match.ts'

const now = new Date('2026-12-31T12:00:00Z')
const iv = (o) => ({ id: 'i', scheduled_at: '2026-12-30T10:00:00Z', duration_min: 30, status: 'completed', interviewer_emails: ['A@x.in', 'b@x.in'], application: { status: 'active' }, feedback: [], ...o })
const due = (o, me) => feedbackDue([iv(o)], now, me).map((r) => r.waitingOn)

test('asks each interviewer until theirs is in', () => {
  assert.deepEqual(due({}), [['a@x.in', 'b@x.in']])
  assert.deepEqual(due({ feedback: [{ is_submitted: true, email: 'a@x.in' }] }), [['b@x.in']])
  assert.deepEqual(due({ feedback: [{ is_submitted: false, email: 'a@x.in' }] }).length, 1)
  assert.deepEqual(due({}, 'a@x.in').length, 1)
  assert.deepEqual(due({ feedback: [{ is_submitted: true, email: 'a@x.in' }] }, 'a@x.in'), [])
  assert.deepEqual(due({}, 'someone@x.in'), [])
  assert.deepEqual(due({ interviewer_emails: [] }), [[]], 'nobody recorded, still shown to recruiters')
})
test('not before it ends, nor when cancelled or rejected', () => {
  assert.deepEqual(due({ scheduled_at: '2026-12-31T11:45:00Z' }), [])
  assert.deepEqual(due({ status: 'cancelled' }), [])
  assert.deepEqual(due({ application: { status: 'rejected' } }), [])
})
const rounds = [['interview', 'r1'], ['assignment', 'as'], ['interview', 'r2'], ['interview', 'r3']].map(([type, id]) => ({ id, type, name: id }))
test('an interview set from the assignment stage is for the next interview round', () => {
  assert.deepEqual(['applied', 'r1', 'as', 'r2', 'r3'].map((s) => roundFor(s, rounds).id), ['r1', 'r1', 'r2', 'r2', 'r3'])
})
test('calendar interviews get their round and interviewers, counting older ones', () => {
  const job = { id: 'j', title: 'Specialist - Influencer', location: 'Mumbai', rounds }
  const m = (key, start, o) => ({ key, title: 'Influencer Specialist Mumbai', email: 'c@x.com', name: '', start, held: true, files: [], interviewers: ['a@x.in'], ...o })
  const app = [{ id: 'app', email: 'c@x.com', stage: 'r1', job }]
  const old = { id: 'i0', key: 'k0', start: '2026-10-01T10:00:00Z', status: 'completed', applicationId: 'app', title: '', held: true, roundId: 'r1' }
  const p = planSync([m('k1', '2026-12-10T10:00:00Z')], [], [job], app, [old])
  assert.equal(p.addInterviews[0].round.id, 'r2')
  assert.equal(p.move[0].to, 'r2')
  const known = { id: 'i1', key: 'k1', start: '2026-12-10T10:00:00Z', status: 'completed', applicationId: 'app', title: '', held: true, roundId: null, interviewers: [] }
  const q = planSync([m('k1', '2026-12-10T10:00:00Z')], [], [job], app, [known])
  assert.deepEqual([q.fill[0].round.id, q.fill[0].interviewers, q.move.length], ['r1', ['a@x.in'], 0])
  assert.equal(planSync([m('k1', '2026-12-10T10:00:00Z')], [], [job], app, [{ ...known, roundId: 'r1', interviewers: ['a@x.in'] }]).fill.length, 0)
})

test('the file is named InterviewID_Round_Giver_Feedback.txt and says everything needed later', () => {
  const f = { id: 'f', interview_id: '3f2a9c10-1111-2222-3333-444444444444', application_id: 'a', round_name: 'Round 3 (in person)', given_by: 'Test Manager', verdict: 'strong_yes',
    scorecard: { Communication: 4, Leadership: 0 }, notes: 'Clear thinker', submitted_at: '2026-12-31T06:30:00Z', interviewed_at: '2026-12-20T06:30:00Z', job_title: 'Copywriter', job_location: 'Chennai' }
  assert.equal(feedbackFileName(f), '3f2a9c10_Round-3-in-person_Test-Manager_Feedback.txt')
  assert.equal(feedbackFileName({ ...f, round_name: null, given_by: '../"x' }), '3f2a9c10_Round-not-set_x_Feedback.txt')
  const text = feedbackFile(f, 'Test Person')
  for (const t of ['Role: Copywriter, Chennai', f.interview_id, 'Strong Yes', 'Communication: 4/5', 'Leadership: not scored', 'Clear thinker', '31 Dec 2026']) assert.ok(text.includes(t), t)
})
