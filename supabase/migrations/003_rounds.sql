-- Per-job interview rounds (replaces hardcoded pipeline middle stages)
alter table jobs add column if not exists rounds jsonb not null default '[]'::jsonb;
