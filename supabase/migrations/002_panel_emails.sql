-- Add per-job interview panel (email list, not ATS user profiles)
alter table jobs add column if not exists panel_emails text[] default '{}';

-- Store who was actually invited to each interview
alter table interviews add column if not exists attendee_emails text[] default '{}';
