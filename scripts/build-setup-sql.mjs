// Joins every migration into supabase/setup.sql, for starting a brand new database in one paste.
// Run after adding a migration: node scripts/build-setup-sql.mjs
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = new URL('../supabase/migrations/', import.meta.url)

export function buildSetup() {
  const parts = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => {
    const sql = fs.readFileSync(new URL(f, dir), 'utf8').replace(/\r\n/g, '\n').replace(/^(begin|commit);$/gm, '')
    return `-- ═══ ${f} ═══\n${sql.trim()}\n`
  })
  return `-- New, empty database only. Paste all of this into Supabase's SQL Editor and run it once.
-- If any part fails, nothing is changed.
-- Made by scripts/build-setup-sql.mjs. Edit the migrations, not this file.
begin;

${parts.join('\n')}
commit;
`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(new URL('../supabase/setup.sql', import.meta.url), buildSetup())
}
