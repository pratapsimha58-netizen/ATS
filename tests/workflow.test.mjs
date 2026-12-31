import { test } from 'node:test'
import assert from 'node:assert/strict'
import { refuse } from '../src/lib/offers/workflow.ts'

const A = { approver_id: 'main', backup_approver_id: 'backup' }
const who = (id, role = 'recruiter') => ({ id, role })
const offer = (status, created_by = 'rec') => ({ status, created_by })

test('only the named approvers can approve, and only while it is waiting', () => {
  assert.equal(refuse('approve', who('main', 'admin'), offer('pending_approval'), A), null)
  assert.equal(refuse('approve', who('backup'), offer('pending_approval'), A), null)
  assert.ok(refuse('approve', who('rec'), offer('pending_approval'), A))
  assert.ok(refuse('approve', who('other', 'admin'), offer('pending_approval'), A))
  for (const s of ['draft', 'approved', 'sent', 'accepted', 'declined']) assert.ok(refuse('approve', who('main'), offer(s), A), s)
})

test('the main approver can approve their own offer, the backup cannot', () => {
  assert.equal(refuse('approve', who('main'), offer('pending_approval', 'main'), A), null)
  assert.ok(refuse('approve', who('backup'), offer('pending_approval', 'backup'), A))
})

test('submitting needs an approver', () => {
  assert.ok(refuse('submit', who('rec'), offer('draft'), { approver_id: null, backup_approver_id: null }))
  assert.equal(refuse('submit', who('rec'), offer('draft'), A), null)
  assert.ok(refuse('submit', who('rec'), offer('approved'), A))
})

test('hiring managers and interviewers cannot edit, and sent offers are locked', () => {
  for (const r of ['hiring_manager', 'interviewer', 'observer']) assert.ok(refuse('save', who('x', r), offer('draft'), A))
  assert.ok(refuse('save', who('rec'), offer('sent'), A))
  assert.equal(refuse('save', who('rec'), offer('approved'), A), null)
})
