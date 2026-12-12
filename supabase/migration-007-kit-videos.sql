-- Gear Cage update 7: a link to a short assembly video on each kit (OneDrive, SharePoint or Google Drive).
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.
alter table public.kits add column if not exists video_url text;
