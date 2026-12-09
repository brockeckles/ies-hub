-- =============================================================================
-- IES Hub — CREW (resourcing) + PULSE (landing dashboard) schema
-- =============================================================================
-- Purpose: port the DOS resourcing core (Coda) into the Hub and give PULSE a
--   Salesforce-shaped pipeline to read.
--   CREW  = team structure, IES projects (Pursuit / Billable / Admin) with
--           stage + leads + members, weekly hours (Actual / Forecast).
--   PULSE = sf_accounts + sf_opportunities, mirroring Salesforce fields so a
--           future SF sync (service role) can fill them in place of the seed.
--
--   Hours design: DOS used a Queue + Weekly table pair because Coda could not
--   write fast and stay consistent at ~20 users. Postgres can: ONE table,
--   crew_hours, with unique(member, project, week_start, category). Writes
--   are idempotent upserts — the same duplicate-prevention guarantee the
--   DOS buttons and Create Hours processor enforced, without a sync step.
--   Week granularity, Monday week_start (CHECK), Actual vs Forecast.
--
--   Deal FK: crew_projects.deal_id / sf_opportunities.deal_id use the
--   canonical spelling (shared/deal-fk.js) → deal_deals(id).
--
-- Author:  Brock + Claude
-- Created: 2026-12-09
-- Rollback:
--   drop table if exists public.crew_hours, public.crew_project_members,
--     public.sf_opportunities, public.crew_projects, public.crew_members,
--     public.sf_accounts cascade;
-- =============================================================================

-- ── Team structure (DOS REF Team Structure TBL) ─────────────────────────────
create table if not exists public.crew_members (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  email             text unique,
  title             text,
  team              text not null check (team in ('Solutions','Engineering')),
  sols_team         text,
  division          text,
  manager_id        uuid references public.crew_members(id) on delete set null,
  employment_status text not null default 'Active' check (employment_status in ('Active','Inactive','Contractor')),
  is_leader         boolean not null default false,
  weekly_capacity   numeric not null default 40 check (weekly_capacity >= 0 and weekly_capacity <= 80),
  user_id           uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
comment on table public.crew_members is
  'CREW team structure (ported from DOS REF Team Structure TBL). manager_id is the direct manager; skip-levels are derived by walking it. user_id links a Hub login so people can edit their own hours.';

-- ── Salesforce mirror (PULSE). Seeded with dummy data until SF sync lands. ──
create table if not exists public.sf_accounts (
  id          text primary key,              -- SF Account Id
  name        text not null,
  division    text,                          -- AMAPAC division
  vertical    text,
  is_demo     boolean not null default true,
  created_at  timestamptz not null default now()
);
comment on table public.sf_accounts is
  'Salesforce Account mirror. is_demo=true rows are seeded dummy data; a future SF sync writes real rows via service role.';

-- ── IES projects (DOS Project Header TBL) ───────────────────────────────────
create table if not exists public.crew_projects (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  account_id          text references public.sf_accounts(id) on delete set null,
  attribute           text not null check (attribute in ('Pursuit','Billable','Admin')),
  ies_status          text not null default 'Active' check (ies_status in ('Active','On Hold','Won','Lost','Cancelled','Closed','Archive')),
  ies_stage           smallint check (ies_stage between 1 and 6),
  division            text,
  solutions_lead_id   uuid references public.crew_members(id) on delete set null,
  engineering_lead_id uuid references public.crew_members(id) on delete set null,
  deal_id             uuid references public.deal_deals(id) on delete set null,
  due_date            date,
  is_demo             boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on table public.crew_projects is
  'CREW project hub (DOS Project Header). attribute Pursuit/Billable/Admin; Admin projects are visible to every active member. ies_stage 1-6 = DOS_STAGES (tools/deal-manager/calc.js): Pre-Sales Engagement, Deal Qualification, Kick-Off & Solution Design, Operations Review, Executive Review, Delivery Handover. deal_id links the PURSUIT deal (canonical deal FK).';

-- Other Resources (DOS person array) — leads are on crew_projects.
create table if not exists public.crew_project_members (
  project_id uuid not null references public.crew_projects(id) on delete cascade,
  member_id  uuid not null references public.crew_members(id) on delete cascade,
  primary key (project_id, member_id)
);

-- ── Opportunities (SF Opportunity + OAR fields PULSE needs) ─────────────────
create table if not exists public.sf_opportunities (
  id                  text primary key,      -- SF Opportunity Id
  name                text not null,
  account_id          text references public.sf_accounts(id) on delete set null,
  stage               text not null,         -- SF StageName
  amount              numeric,               -- annual revenue (USD)
  contract_term_years integer,
  probability         numeric check (probability between 0 and 100),
  close_date          date,
  created_date        date,
  owner_name          text,
  division            text,
  vertical            text,
  request_type        text,                  -- OAR request type (RFP, RFI, ...)
  location            text,
  facility_type       text,
  sqft                integer,
  crew_project_id     uuid references public.crew_projects(id) on delete set null,
  deal_id             uuid references public.deal_deals(id) on delete set null,
  is_demo             boolean not null default true,
  created_at          timestamptz not null default now()
);
comment on table public.sf_opportunities is
  'Salesforce Opportunity mirror for PULSE. is_demo=true rows are seeded dummy data. crew_project_id = the IES project created from the OAR; deal_id = the PURSUIT deal (canonical deal FK).';
create index if not exists sf_opportunities_stage_idx on public.sf_opportunities (stage);
create index if not exists sf_opportunities_division_idx on public.sf_opportunities (division);

-- ── Weekly hours (DOS Hours Queue + Hours Weekly, collapsed) ────────────────
create table if not exists public.crew_hours (
  id          bigserial primary key,
  member_id   uuid not null references public.crew_members(id) on delete cascade,
  project_id  uuid not null references public.crew_projects(id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),
  category    text not null check (category in ('Actual','Forecast')),
  hours       numeric not null default 0 check (hours >= 0 and hours <= 80),
  updated_by  uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  unique (member_id, project_id, week_start, category)
);
comment on table public.crew_hours is
  'CREW weekly hours, one row per member x project x Monday week x Actual/Forecast (unique). Replaces the DOS Queue+Weekly pair: upsert on the unique key is the duplicate guard.';
create index if not exists crew_hours_week_idx on public.crew_hours (week_start);
create index if not exists crew_hours_member_week_idx on public.crew_hours (member_id, week_start);

-- updated_at touch (shared trigger fn may not exist on both envs; own one)
create or replace function public.crew_touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists crew_members_touch on public.crew_members;
create trigger crew_members_touch before update on public.crew_members
  for each row execute function public.crew_touch_updated_at();
drop trigger if exists crew_projects_touch on public.crew_projects;
create trigger crew_projects_touch before update on public.crew_projects
  for each row execute function public.crew_touch_updated_at();
drop trigger if exists crew_hours_touch on public.crew_hours;
create trigger crew_hours_touch before update on public.crew_hours
  for each row execute function public.crew_touch_updated_at();

-- ── RLS ─────────────────────────────────────────────────────────────────────
-- Read: every signed-in user (team utilization and pipeline are team-visible).
-- Write hours: your own member row (crew_members.user_id = auth.uid()) or admin.
-- Write team / projects / SF mirror: admin only (SF sync uses service role).
alter table public.crew_members         enable row level security;
alter table public.crew_projects        enable row level security;
alter table public.crew_project_members enable row level security;
alter table public.crew_hours           enable row level security;
alter table public.sf_accounts          enable row level security;
alter table public.sf_opportunities     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['crew_members','crew_projects','crew_project_members','crew_hours','sf_accounts','sf_opportunities'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
  end loop;
  foreach t in array array['crew_members','crew_projects','crew_project_members','sf_accounts','sf_opportunities'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.current_user_is_admin()) with check (public.current_user_is_admin())', t || '_admin_write', t);
  end loop;
end $$;

drop policy if exists crew_hours_write_own on public.crew_hours;
create policy crew_hours_write_own on public.crew_hours
  for all to authenticated
  using (public.current_user_is_admin()
         or exists (select 1 from public.crew_members m where m.id = crew_hours.member_id and m.user_id = auth.uid()))
  with check (public.current_user_is_admin()
         or exists (select 1 from public.crew_members m where m.id = crew_hours.member_id and m.user_id = auth.uid()));

-- ── Grants: authenticated only ──────────────────────────────────────────────
revoke all on table public.crew_members, public.crew_projects, public.crew_project_members,
  public.crew_hours, public.sf_accounts, public.sf_opportunities from public, anon;
grant select, insert, update, delete on table public.crew_members, public.crew_projects,
  public.crew_project_members, public.crew_hours, public.sf_accounts, public.sf_opportunities to authenticated;
revoke all on sequence public.crew_hours_id_seq from public, anon;
grant usage, select on sequence public.crew_hours_id_seq to authenticated;
