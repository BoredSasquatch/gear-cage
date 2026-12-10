-- Gear Cage update 5: faster check-in.
-- Turns on drop-off by case, the morning check, kit packing plans, the monthly audit and counted bags.
-- Run once in Supabase: SQL Editor > New query > paste everything > Run. Safe to run again.

-- Morning check: items that came back in a case nobody checked at wrap
alter table public.job_lines add column if not exists verify text;          -- pending, ok, missing or damaged
alter table public.job_lines add column if not exists verify_by uuid;
alter table public.job_lines add column if not exists verify_at timestamptz;
create index if not exists job_lines_verify_idx on public.job_lines(verify) where verify = 'pending';

-- Kit packing plan: which case each rigged part travels back in
alter table public.kits add column if not exists pack_plan jsonb not null default '{}'::jsonb;

-- Monthly audit: when each item was last seen in its place
alter table public.items add column if not exists audited_at timestamptz;
alter table public.items add column if not exists audited_by uuid;

-- Counted bags: how many identical parts are in a labelled bag or box (blank = a single item)
alter table public.items add column if not exists qty int;
