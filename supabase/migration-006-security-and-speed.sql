-- Gear Cage update 6: security and speed tidy-up, from Supabase's own security and performance checks (10 Dec 2026).
-- Run once in Supabase: SQL Editor > New query > paste everything > Run. Safe to run again. It changes no data.

-- 1. Helper functions always look in the right place (Supabase warning: "function search path mutable")
alter function public.touch() set search_path = public;
alter function public.is_member() set search_path = public;
alter function public.is_admin() set search_path = public;

-- 2. Internal functions can't be called directly over the internet.
--    Triggers still run them; the access rules still use the role checks for signed-in people.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.items_finance_after_insert() from public, anon, authenticated;
revoke execute on function public.items_keep_finance_private() from public, anon, authenticated;
revoke execute on function public.my_role() from public, anon;
revoke execute on function public.is_member() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_member() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- 3. Access rules: work out who's asking once per request instead of once per row,
--    and merge rules that overlapped. Studio settings are now readable only by approved crew.
drop policy if exists p_read on public.profiles;
create policy p_read on public.profiles for select using (public.is_member() or id = (select auth.uid()));
drop policy if exists p_self on public.profiles;
drop policy if exists p_admin on public.profiles;
drop policy if exists p_update on public.profiles;
create policy p_update on public.profiles for update
  using (public.is_admin() or id = (select auth.uid()))
  with check (public.is_admin() or (id = (select auth.uid()) and role = public.my_role()));

drop policy if exists s_read on public.settings;
create policy s_read on public.settings for select using (public.is_member());

drop policy if exists e_ins on public.events;
create policy e_ins on public.events for insert with check (public.is_member() and by = (select auth.uid()));

drop policy if exists m_del_planned on public.job_lines;
drop policy if exists m_del on public.job_lines;
create policy m_del on public.job_lines for delete
  using (public.is_admin() or (public.is_member() and state in ('planned','pulled','left')));

-- 4. Indexes on the links between tables, so look-ups stay fast as jobs pile up
create index if not exists job_lines_item_idx on public.job_lines(item_id);
create index if not exists job_lines_kit_idx on public.job_lines(kit_id);
create index if not exists job_lines_packed_case_idx on public.job_lines(packed_case_id);
create index if not exists items_home_case_idx on public.items(home_case_id);
create index if not exists items_in_case_idx on public.items(in_case_id);
create index if not exists jobs_responsible_idx on public.jobs(responsible_id);
create index if not exists jobs_created_by_idx on public.jobs(created_by);
create index if not exists maintenance_item_idx on public.maintenance(item_id);
create index if not exists maintenance_job_idx on public.maintenance(job_id);
create index if not exists events_job_idx on public.events(job_id);
create index if not exists events_case_idx on public.events(case_id);
