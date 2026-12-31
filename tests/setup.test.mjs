// Starts from an empty database, runs setup.sql as a new Supabase project would, and tries the main jobs.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp'
import { buildSetup } from '../scripts/build-setup-sql.mjs'

const setup = fs.readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const U = Object.fromEntries(['admin', 'rec', 'hm', 'hm2', 'int', 'int2', 'stranger', 'rec2'].map((k, i) => [k, `00000000-0000-0000-0000-00000000000${i + 1}`]))
let db, app1, app2, iv1, iv2

async function as(user, q, params) {
  await db.exec(`set role authenticated; select set_config('test.uid', '${U[user]}', false)`)
  try { return (await db.query(q, params)).rows }
  finally { await db.exec(`reset role; select set_config('test.uid', '', false)`) }
}
const one = async (q, p) => (await db.query(q, p)).rows[0].id

before(async () => {
  db = new PGlite({ extensions: { uuid_ossp } })
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid as $$ select nullif(current_setting('test.uid', true), '')::uuid $$ language sql stable;
    grant usage on schema auth to authenticated;
    alter default privileges in schema public grant all on tables to anon; -- as older projects do
  `)
  await db.exec(setup)
})

test('setup.sql is up to date with the migrations', () => assert.equal(setup, buildSetup()))

test('running it twice fails safely', async () => {
  await assert.rejects(db.exec(setup), /already exists/)
  await db.exec('rollback')
  assert.equal((await db.query(`select count(*)::int n from public.job_levels`)).rows[0].n, 11)
})

test('first admin: sign in once, then get promoted; everyone after is added from the Team page', async () => {
  for (const k of Object.keys(U)) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [U[k], `${k}@example.test`])
  assert.equal((await as('admin', `select * from public.jobs`)).length, 0)
  await db.exec(`update public.users set role = 'admin', is_active = true where email = 'admin@example.test'`)
  const roles = { rec: 'recruiter', hm: 'hiring_manager', hm2: 'hiring_manager', int: 'interviewer', int2: 'interviewer', rec2: 'recruiter' }
  for (const [k, role] of Object.entries(roles))
    assert.equal((await as('admin', `update public.users set role = '${role}', is_active = true where id = '${U[k]}' returning id`)).length, 1)
})

test('custom interview rounds can be used as a stage', async () => {
  const round = crypto.randomUUID()
  const job = (hm) => one(`insert into public.jobs (title, hiring_manager_id, recruiter_id) values ('Role', $1, $2) returning id`, [U[hm], U.rec])
  const add = async (j) => one(`insert into public.applications (job_id, candidate_id) values ($1, $2) returning id`, [j, await one(`insert into public.candidates (name) values ('Test') returning id`)])
  app1 = await add(await job('hm')); app2 = await add(await job('hm2'))
  const [r] = await as('rec', `update public.applications set stage = $1 where id = $2 returning stage`, [round, app1])
  assert.equal(r.stage, round)
  const iv = (a) => as('rec', `insert into public.interviews (application_id, scheduled_at) values ($1, now()) returning id`, [a])
  iv1 = (await iv(app1))[0].id; iv2 = (await iv(app2))[0].id
})

test('feedback saves, and interviewers see others only after sending theirs for that interview', async () => {
  const save = (k, iv, app) => as(k, `insert into public.feedback (interview_id, application_id, submitted_by, is_submitted) values ($1, $2, $3, true)
    on conflict (interview_id, submitted_by) do update set is_submitted = true returning id`, [iv, app, U[k]])
  const n = async (k) => (await as(k, `select * from public.feedback`)).length
  await assert.rejects(save('int', iv1, app1), /row-level security/, 'not on that interview')
  await db.query(`update public.interviews set interviewer_emails = '{int@example.test,int2@example.test}' where id = $1`, [iv1])
  await db.query(`update public.interviews set interviewer_emails = '{int2@example.test}' where id = $1`, [iv2])
  for (const t of ['interviews', 'applications', 'candidates', 'jobs']) assert.equal((await as('int', `select * from public.${t}`)).length, 1, t)
  await save('int', iv1, app1)
  assert.equal(await n('int2'), 0)
  await save('int2', iv2, app2)
  assert.equal(await n('int2'), 1, 'feedback on one interview does not open another')
  await save('int2', iv1, app1)
  assert.equal(await n('int2'), 3)
  assert.deepEqual([await n('rec'), await n('admin'), await n('hm'), await n('hm2'), await n('stranger')], [3, 3, 2, 1, 0])
  await assert.rejects(save('stranger', iv1, app1), /row-level security/)
  await assert.rejects(as('int', `insert into public.feedback (interview_id, application_id, submitted_by) values ($1, $2, $3)`, [iv2, app2, U.rec]), /row-level security/)
})

test('hiring managers see only their own roles, everywhere', async () => {
  for (const t of ['jobs', 'applications', 'candidates', 'interviews']) {
    assert.equal((await as('hm', `select * from public.${t}`)).length, 1, t)
    assert.equal((await as('rec', `select * from public.${t}`)).length, 2, t)
  }
})

test('recruiters see and change only the jobs they are on', async () => {
  const TABLES = ['jobs', 'applications', 'candidates', 'interviews', 'feedback', 'offers', 'communications', 'activity_log']
  await db.query(`insert into public.communications (application_id, type) values ($1, 'email')`, [app1])
  await db.query(`insert into public.activity_log (application_id, action) values ($1, 'stage_changed')`, [app1])
  for (const t of TABLES) assert.equal((await as('rec2', `select * from public.${t}`)).length, 0, t)
  assert.equal((await as('rec2', `update public.applications set stage = 'hired' returning id`)).length, 0)
  assert.equal((await as('rec2', `update public.candidates set name = 'x' returning id`)).length, 0)
  assert.equal((await as('rec2', `delete from public.candidates returning id`)).length, 0)
  const [{ job_id }] = (await db.query(`select job_id from public.applications where id = $1`, [app1])).rows
  await assert.rejects(as('rec2', `insert into public.applications (job_id, candidate_id) select $1, candidate_id from public.applications`, [job_id]).then((r) => { if (!r.length) throw new Error('nothing to add') }))

  // As the second recruiter on one job, they see that job only.
  await as('admin', `update public.jobs set second_recruiter_id = '${U.rec2}' where id = '${job_id}'`)
  for (const t of ['jobs', 'applications', 'candidates', 'interviews']) assert.equal((await as('rec2', `select * from public.${t}`)).length, 1, t)
  assert.equal((await as('rec', `select * from public.jobs`)).length, 2, 'the first recruiter keeps access')

  // They can add a job and a candidate of their own, but not a job for someone else.
  const [mine] = await as('rec2', `insert into public.jobs (title, recruiter_id) values ('Mine', auth.uid()) returning id`)
  await assert.rejects(as('rec2', `insert into public.jobs (title, recruiter_id) values ('Theirs', '${U.rec}')`), /row-level security/)
  const [c] = await as('rec2', `insert into public.candidates (name) values ('New') returning id`)
  const [a] = await as('rec2', `insert into public.applications (job_id, candidate_id) values ($1, $2) returning id`, [mine.id, c.id])
  assert.equal((await as('rec', `select * from public.candidates where id = $1`, [c.id])).length, 0)
  assert.ok(a.id)
  await db.query(`delete from public.jobs where id = $1`, [mine.id]); await db.query(`delete from public.candidates where id = $1`, [c.id])
  await as('admin', `update public.jobs set second_recruiter_id = null`)
})

test('a rejection keeps the round it came from, even if the round is renamed later', async () => {
  const [{ job_id }] = (await db.query(`select job_id from public.applications where id = $1`, [app1])).rows
  await db.query(`update public.jobs set rounds = '[{"id":"r1","name":"Round 1","type":"interview"},{"id":"r2","name":"Round 2","type":"interview"}]' where id = $1`, [job_id])
  const move = async (set) => (await as('rec', `update public.applications set ${set} where id = '${app1}' returning *`))[0]
  await move("stage = 'r2'")
  let a = await move("stage = 'rejected', rejection_reason = 'Pay'")
  assert.deepEqual([a.rejected_from_stage, a.rejected_from_name, a.rejection_reason], ['r2', 'Round 2', 'Pay'])
  assert.ok(a.rejected_at)
  await db.query(`update public.jobs set rounds = '[]' where id = $1`, [job_id])
  a = await move("stage_updated_at = now()")
  assert.equal(a.rejected_from_name, 'Round 2')
  a = await move("stage = 'r1'")
  assert.deepEqual([a.rejected_from_stage, a.rejected_from_name, a.rejected_at, a.rejection_reason], [null, null, null, null], 'back in the pipeline')
  a = await move("stage = 'rejected', rejected_from_stage = 'offer'")
  assert.equal(a.rejected_from_name, 'Offer', 'a person can correct the round')
  await move("stage = 'applied'")
})

test('feedback is dated when it arrives, not when anyone says, and never re-dated', async () => {
  const at = async () => (await db.query(`select submitted_at from public.feedback where interview_id = $1 and submitted_by = $2`, [iv1, U.hm])).rows[0].submitted_at
  await as('rec', `update public.applications set stage = 'r2' where id = $1`, [app1]) // already moved on
  await as('hm', `insert into public.feedback (interview_id, application_id, submitted_by, is_submitted, submitted_at) values ($1, $2, $3, true, '2020-01-01')`, [iv1, app1, U.hm])
  const first = await at()
  assert.ok(Math.abs(Date.now() - first.getTime()) < 60_000)
  await as('hm', `update public.feedback set notes = 'more', submitted_at = '2030-01-01' where interview_id = $1 and submitted_by = $2`, [iv1, U.hm])
  assert.equal((await at()).getTime(), first.getTime())
  await as('rec', `update public.applications set stage = 'applied' where id = $1`, [app1])
})

test('feedback follows the person to a new role, for the people handling them there', async () => {
  const see = async (k, c) => (await as(k, 'select * from public.candidate_feedback($1)', [c])).length
  const cand = (await db.query('select candidate_id c from public.applications where id = $1', [app1])).rows[0].c
  const total = (await db.query('select count(*)::int n from public.feedback where application_id = $1', [app1])).rows[0].n
  assert.ok(total > 0)
  assert.deepEqual([await see('admin', cand), await see('rec', cand), await see('hm', cand)], [total, total, total])
  assert.deepEqual([await see('rec2', cand), await see('hm2', cand), await see('int', cand), await see('stranger', cand)], [0, 0, 0, 0])

  // The same person comes back for another recruiter's job, added again under the same email.
  await db.query("update public.candidates set email = 'Same@example.com' where id = $1", [cand])
  const [job] = await as('rec2', "insert into public.jobs (title, recruiter_id) values ('New role', auth.uid()) returning id")
  const [again] = await as('rec2', "insert into public.candidates (name, email) values ('Test', 'same@example.com') returning id")
  await as('rec2', 'insert into public.applications (job_id, candidate_id) values ($1, $2)', [job.id, again.id])
  assert.equal(await see('rec2', again.id), total)
  assert.equal((await as('rec2', 'select * from public.offers')).length, 0, 'but not the old role or its offer')
  assert.equal((await as('rec2', 'select * from public.applications')).length, 1)

  // People with no email are never treated as the same person.
  const [blank] = await as('rec2', "insert into public.candidates (name) values ('No email') returning id")
  await as('rec2', 'insert into public.applications (job_id, candidate_id) values ($1, $2)', [job.id, blank.id])
  await db.query('update public.candidates set email = null where id = $1', [cand])
  assert.equal(await see('rec2', blank.id), 0)
  await db.query('delete from public.jobs where id = $1', [job.id]); await db.query('delete from public.candidates where id = any($1)', [[again.id, blank.id]])
})

test('removing someone cannot delete their feedback', async () => {
  await assert.rejects(as('rec', 'delete from public.applications where id = $1', [app1]), /feedback_application_id_fkey/)
  await assert.rejects(as('admin', 'delete from public.interviews where id = $1', [iv1]), /feedback_interview_id_fkey/)
})

test('people can log their own actions, not fake others’ or offer entries', async () => {
  const log = (k, actor, action) => as(k, `insert into public.activity_log (application_id, actor_id, action) values ($1, $2, $3)`, [app1, U[actor], action])
  await log('rec', 'rec', 'stage_changed')
  await assert.rejects(log('rec', 'admin', 'stage_changed'), /row-level security/)
  await assert.rejects(log('rec', 'rec', 'offer_approved'), /row-level security/)
  await assert.rejects(log('stranger', 'stranger', 'stage_changed'), /row-level security/)
})

test('a candidate with an offer cannot be deleted, even by an admin; others can', async () => {
  await db.query(`insert into public.offers (application_id, created_by) values ($1, $2)`, [app1, U.rec])
  await db.query(`delete from public.feedback where application_id = $1`, [app1])
  await assert.rejects(as('admin', `delete from public.applications where id = $1`, [app1]), /offers_application_id_fkey/)
  await assert.rejects(as('admin', `delete from public.candidates where id = (select candidate_id from public.applications where id = $1)`, [app1]), /offers_application_id_fkey/)
  await db.query(`delete from public.feedback where application_id = $1`, [app2])
  assert.equal((await as('rec', `delete from public.applications where id = $1 returning id`, [app2])).length, 1)
})

test('signed-out visitors cannot read anything', async () => {
  const { rows } = await db.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('anon', oid, 'select')`)
  assert.deepEqual(rows, [])
  const { rows: open } = await db.query(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`)
  assert.deepEqual(open, [])
})
