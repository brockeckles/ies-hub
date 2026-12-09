-- =============================================================================
-- IES Hub — CREW weekly project updates (port of DOS "Deal Updates TBL")
-- =============================================================================
-- Purpose: the weekly status line per project — what happened, next steps,
--   or "no updates this week". DOS kept many rows per project with a computed
--   "Latest" flag; here it is ONE row per (project, week), upserted, so the
--   latest is simply max(week_start) and a teammate can edit the same week's
--   update instead of adding a duplicate.
--
--   Write: anyone on the project (solutions/engineering lead or in
--   crew_project_members) via their own crew_members row, or an admin.
--   author_id = whoever saved last. Read: authenticated.
--   Not deal-linked directly (rides crew_projects.deal_id), so no deal-fk entry.
--
-- Author:  Brock + Claude
-- Created: 2026-12-09
-- Rollback:
--   drop table if exists public.crew_project_updates cascade;
--   drop function if exists public.crew_on_project(uuid);
-- =============================================================================

create table if not exists public.crew_project_updates (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.crew_projects(id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),
  updates     text,
  next_steps  text,
  no_change   boolean not null default false,
  author_id   uuid references public.crew_members(id) on delete set null,
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, week_start),
  check (no_change or coalesce(btrim(updates), '') <> '' or coalesce(btrim(next_steps), '') <> '')
);
create index if not exists crew_project_updates_week_idx on public.crew_project_updates (week_start);
comment on table public.crew_project_updates is
  'CREW weekly project update (DOS Deal Updates TBL). One row per (project, Monday week_start), upserted; latest = max(week_start). no_change = DOS "No Updates This Week".';

drop trigger if exists crew_project_updates_touch on public.crew_project_updates;
create trigger crew_project_updates_touch before update on public.crew_project_updates
  for each row execute function public.crew_touch_updated_at();

-- True when the signed-in user's crew member row is on the project.
create or replace function public.crew_on_project(p_project uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.crew_members m
    join public.crew_projects p on p.id = p_project
    where m.user_id = auth.uid()
      and (m.id in (p.solutions_lead_id, p.engineering_lead_id)
           or exists (select 1 from public.crew_project_members pm where pm.project_id = p.id and pm.member_id = m.id)));
$$;
revoke all on function public.crew_on_project(uuid) from public, anon;
grant execute on function public.crew_on_project(uuid) to authenticated;

alter table public.crew_project_updates enable row level security;
drop policy if exists crew_project_updates_read on public.crew_project_updates;
create policy crew_project_updates_read on public.crew_project_updates
  for select to authenticated using (true);
drop policy if exists crew_project_updates_write on public.crew_project_updates;
create policy crew_project_updates_write on public.crew_project_updates
  for all to authenticated
  using (public.current_user_is_admin() or public.crew_on_project(project_id))
  with check (public.current_user_is_admin()
    or (public.crew_on_project(project_id)
        and exists (select 1 from public.crew_members m where m.id = author_id and m.user_id = auth.uid())));

revoke all on table public.crew_project_updates from public, anon;
grant select, insert, update, delete on table public.crew_project_updates to authenticated;
