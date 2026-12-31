// Runs the real migrations in a local Postgres and checks what each kind of user can reach.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp'

const U = Object.fromEntries(['admin', 'rec', 'rec2', 'hm', 'hm2', 'int', 'gone', 'stranger'].map((k, i) => [k, `00000000-0000-0000-0000-00000000000${i + 1}`]))
const sql = (n) => fs.readFileSync(new URL(`../supabase/migrations/${n}`, import.meta.url), 'utf8')
let db, app1, app2, offer1

async function as(user, q, params) {
  await db.exec(`set role authenticated; select set_config('test.uid', '${user ? U[user] : ''}', false)`)
  try { return (await db.query(q, params)).rows }
  finally { await db.exec(`reset role; select set_config('test.uid', '', false)`) }
}
const signUp = (k, email) => db.query(`insert into auth.users (id, email) values ($1, $2)`, [U[k], email])
const roleOf = async (k) => (await db.query(`select role, is_active from public.users where id = $1`, [U[k]])).rows[0]

before(async () => {
  db = new PGlite({ extensions: { uuid_ossp } })
  await db.exec(`
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid as $$ select nullif(current_setting('test.uid', true), '')::uuid $$ language sql stable;
    grant usage on schema auth to authenticated;
  `)
  for (const f of ['001_initial_schema.sql', '002_panel_emails.sql', '003_rounds.sql', '004_assignments.sql']) await db.exec(sql(f))
  await db.exec(`grant all on all tables in schema public to authenticated; alter default privileges in schema public grant all on tables to authenticated`)
  for (const k of Object.keys(U).filter((k) => k !== 'stranger')) await signUp(k, `${k}@example.test`)
  await db.exec(`
    update public.users set role = 'admin' where id = '${U.admin}';
    update public.users set role = 'hiring_manager' where id in ('${U.hm}', '${U.hm2}');
    update public.users set role = 'interviewer' where id = '${U.int}';
    update public.users set role = 'recruiter', is_active = false where id = '${U.gone}';
  `)
  const job = async (hm) => (await db.query(`insert into public.jobs (title, hiring_manager_id, recruiter_id) values ('Role', $1, $2) returning id`, [U[hm], U.rec])).rows[0].id
  const cand = (await db.query(`insert into public.candidates (name) values ('Test Person') returning id`)).rows[0].id
  const app = async (j) => (await db.query(`insert into public.applications (candidate_id, job_id, stage) values ($1, $2, 'offer') returning id`, [cand, j])).rows[0].id
  app1 = await app(await job('hm')); app2 = await app(await job('hm2'))
  await db.query(`insert into public.activity_log (application_id, action, payload) values ($1, 'offer_created', '{"offer_id":"x","salary":570000}')`, [app1])
})

test('BEFORE the fix: a stranger became a recruiter, and could make themselves admin', async () => {
  await signUp('stranger', 'stranger@example.test')
  assert.equal((await roleOf('stranger')).role, 'recruiter')
  await as('stranger', `update public.users set role = 'admin' where id = auth.uid()`)
  assert.equal((await roleOf('stranger')).role, 'admin')
  await db.query(`delete from auth.users where id = $1`, [U.stranger])
})

test('the migration runs', async () => {
  await db.exec(sql('005_offer_module.sql'))
  const ins = (a) => db.query(`insert into public.offers (application_id, ctc, created_by) values ($1, 570000, $2) returning id`, [a, U.rec])
  offer1 = (await ins(app1)).rows[0].id
  await ins(app2)
  await db.query(`insert into public.offer_events (offer_id, event) values ($1, 'created')`, [offer1])
})

test('a new sign-in gets no access until invited', async () => {
  await signUp('stranger', 'stranger@example.test')
  assert.deepEqual(await roleOf('stranger'), { role: 'observer', is_active: false })
  for (const t of ['jobs', 'candidates', 'applications', 'offers', 'offer_events', 'activity_log', 'job_levels'])
    assert.equal((await as('stranger', `select * from public.${t}`)).length, 0, t)
  assert.equal((await as('stranger', `select * from public.users`)).length, 1, 'sees only their own row')
})

test('nobody can raise their own access, but can edit their name', async () => {
  for (const k of ['stranger', 'rec', 'hm', 'gone']) {
    await assert.rejects(as(k, `update public.users set role = 'admin' where id = auth.uid()`), /Only an admin/, k)
    await assert.rejects(as(k, `update public.users set is_active = not is_active where id = auth.uid()`), /Only an admin/, k)
  }
  await as('rec', `update public.users set name = 'New Name' where id = auth.uid()`)
  await as('admin', `update public.users set role = 'recruiter', is_active = true where id = '${U.rec2}'`)
  assert.deepEqual(await roleOf('rec2'), { role: 'recruiter', is_active: true })
})

test('deactivated people see nothing', async () => {
  for (const t of ['jobs', 'candidates', 'offers']) assert.equal((await as('gone', `select * from public.${t}`)).length, 0, t)
})

test('offers: recruiters see all, hiring managers only their roles, interviewers none', async () => {
  const n = async (k) => (await as(k, `select * from public.offers`)).length
  assert.deepEqual([await n('admin'), await n('rec'), await n('rec2'), await n('hm'), await n('hm2'), await n('int')], [2, 2, 2, 1, 1, 0])
  assert.equal((await as('rec2', `select * from public.jobs`)).length, 2)
  const e = async (k) => (await as(k, `select * from public.offer_events`)).length
  assert.deepEqual([await e('rec'), await e('hm'), await e('hm2'), await e('int')], [1, 1, 0, 0])
})

test('nobody can change an offer directly, not even an admin', async () => {
  for (const k of ['admin', 'rec', 'hm']) {
    assert.equal((await as(k, `update public.offers set status = 'approved', approved_by = auth.uid() returning id`)).length, 0, k)
    await assert.rejects(as(k, `insert into public.offers (application_id) values ($1)`, [app1]), /row-level security/, k)
    assert.equal((await as(k, `delete from public.offers returning id`)).length, 0, k)
    assert.equal((await as(k, `update public.offer_settings set approver_id = auth.uid() returning id`)).length, 0, k)
  }
})

test('a named approver can read offers', async () => {
  await db.query(`update public.offer_settings set approver_id = $1`, [U.hm])
  assert.equal((await as('hm', `select * from public.offers`)).length, 2)
  await db.query(`update public.offer_settings set approver_id = null`)
})

test('the database refuses a sent offer with no approval, and a second live offer', async () => {
  await assert.rejects(db.query(`update public.offers set status = 'sent' where id = $1`, [offer1]), /offers_need_approval/)
  await assert.rejects(db.query(`insert into public.offers (application_id) values ($1)`, [app1]), /offers_one_live/)
})

test('pay is out of the activity log, and interviewers cannot see offer entries', async () => {
  const [row] = (await db.query(`select payload from public.activity_log where action = 'offer_created'`)).rows
  assert.deepEqual(row.payload, { offer_id: 'x' })
  assert.equal((await as('int', `select * from public.activity_log`)).length, 0)
  assert.equal((await as('hm', `select * from public.activity_log`)).length, 1)
  assert.equal((await as('hm2', `select * from public.activity_log`)).length, 0)
})

test('level list gives 3 months from L4', async () => {
  const rows = await as('rec', `select code, notice_months from public.job_levels order by sort_order`)
  assert.equal(rows.length, 11)
  const i = rows.findIndex((r) => r.code === 'L4')
  rows.forEach((r, k) => assert.equal(r.notice_months, k >= i ? 3 : 2, r.code))
})
