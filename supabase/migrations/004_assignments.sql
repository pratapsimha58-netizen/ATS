-- Named assignment links per job (max 2)
alter table jobs add column if not exists assignment_links jsonb not null default '[]'::jsonb;

-- Track how many times each link was sent to each candidate
alter table applications add column if not exists assignment_sends jsonb not null default '[]'::jsonb;
