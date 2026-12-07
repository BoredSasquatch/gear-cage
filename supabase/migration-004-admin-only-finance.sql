-- Gear Cage update 4: costs and ownership become admin-only, and crew can request that an item be removed.
-- Run once in Supabase: SQL Editor > New query > paste everything > Run. Safe to run again.

-- 1. An admin-only table for each item's costs and owner (same id as the item).
create table if not exists public.item_finance (
  id uuid primary key references public.items(id) on delete cascade,
  purchase_cost numeric,
  replacement_cost numeric,
  cost_currency text not null default 'LKR',
  owner text default '',
  updated_at timestamptz not null default now()
);
alter table public.item_finance enable row level security;
drop policy if exists f_admin_read on public.item_finance;
create policy f_admin_read on public.item_finance for select using (public.is_admin());
drop policy if exists f_admin_add on public.item_finance;
create policy f_admin_add on public.item_finance for insert with check (public.is_admin());
drop policy if exists f_admin_change on public.item_finance;
create policy f_admin_change on public.item_finance for update using (public.is_admin());
drop policy if exists f_admin_remove on public.item_finance;
create policy f_admin_remove on public.item_finance for delete using (public.is_admin());
drop trigger if exists touch_item_finance on public.item_finance;
create trigger touch_item_finance before update on public.item_finance for each row execute function public.touch();

-- 2. New item columns: an owner slot (always emptied by the trigger below) and removal requests from crew.
alter table public.items add column if not exists owner text;
alter table public.items add column if not exists removal_requested_by uuid;
alter table public.items add column if not exists removal_requested_at timestamptz;
alter table public.items add column if not exists removal_reason text default '';

-- 3. Safety net: costs or an owner written to the shared items table are moved into item_finance (only when an admin
--    wrote them) and always cleared from items, so crew can never read them. An "Owner: ..." note is moved the same way.
create or replace function public.items_keep_finance_private() returns trigger
language plpgsql security definer set search_path = public as $$
declare own text := nullif(trim(coalesce(new.owner,'')),'');
begin
  if own is null and coalesce(new.notes,'') ~* 'owner:' then
    own := nullif(trim(substring(new.notes from '(?i)owner:\s*([^.]*)')),'');
    new.notes := trim(regexp_replace(new.notes, '(?i)owner:\s*[^.]*\.?\s*', '', 'g'));
  end if;
  if public.is_admin() and (new.purchase_cost is not null or new.replacement_cost is not null or own is not null) then
    insert into public.item_finance as f (id, purchase_cost, replacement_cost, cost_currency, owner)
    values (new.id, new.purchase_cost, new.replacement_cost, coalesce(new.cost_currency,'LKR'), coalesce(own,''))
    on conflict (id) do update set
      purchase_cost    = coalesce(excluded.purchase_cost, f.purchase_cost),
      replacement_cost = coalesce(excluded.replacement_cost, f.replacement_cost),
      cost_currency    = case when excluded.purchase_cost is not null or excluded.replacement_cost is not null then excluded.cost_currency else f.cost_currency end,
      owner            = case when excluded.owner <> '' then excluded.owner else f.owner end;
  end if;
  new.purchase_cost := null; new.replacement_cost := null; new.owner := null;
  return new;
end $$;
-- runs after the row exists (insert) so item_finance can point at it
drop trigger if exists items_finance_private on public.items;
drop trigger if exists items_finance_private_ins on public.items;
drop trigger if exists items_finance_private_upd on public.items;
create trigger items_finance_private_upd before update on public.items for each row execute function public.items_keep_finance_private();

create or replace function public.items_finance_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.purchase_cost is not null or new.replacement_cost is not null or coalesce(new.owner,'') <> '' or coalesce(new.notes,'') ~* 'owner:' then
    update public.items set purchase_cost = new.purchase_cost where id = new.id;  -- re-runs the update trigger above, which moves and clears
  end if;
  return null;
end $$;
create trigger items_finance_private_ins after insert on public.items for each row execute function public.items_finance_after_insert();

-- 4. Move what is there today: costs and "Owner: ..." notes go to item_finance and are cleared from items.
insert into public.item_finance (id, purchase_cost, replacement_cost, cost_currency, owner)
select i.id, i.purchase_cost, i.replacement_cost, coalesce(i.cost_currency,'LKR'),
       coalesce(nullif(trim(substring(i.notes from '(?i)owner:\s*([^.]*)')),''),'')
from public.items i
where i.purchase_cost is not null or i.replacement_cost is not null or coalesce(i.notes,'') ~* 'owner:'
on conflict (id) do nothing;
update public.items
set purchase_cost = null, replacement_cost = null, owner = null,
    notes = trim(regexp_replace(coalesce(notes,''), '(?i)owner:\s*[^.]*\.?\s*', '', 'g'))
where purchase_cost is not null or replacement_cost is not null or owner is not null or coalesce(notes,'') ~* 'owner:';
