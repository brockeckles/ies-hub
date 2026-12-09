-- =============================================================================
-- IES Hub — CREW demo overlay for the 2026-12-10 walk (FICTIONAL)
-- =============================================================================
-- Purpose: make the update features demonstrable from Brock's own login.
--   1. Brock joins "Ridgeline Tools — Memphis MRO" (S5, no update this week)
--      with a few hours, so Enter hours shows one DONE card (Hearthwood) and
--      one EMPTY card, and PULSE "Your week" shows "1 project update due".
--      This week's actuals go 39.5 → 40 (the 0.5 h shortfall closes).
--   2. Hearthwood gets a deal-specific history for the three prior weeks.
-- Re-runnable. NOTE: re-running 20261209030100_crew_pulse_seed rebuilds
--   memberships/hours and drops (1); re-apply this file after it.
-- Author:  Brock + Claude
-- Created: 2026-12-09
-- Rollback:
--   delete from public.crew_project_members where project_id = (select id from public.crew_projects
--     where name = 'Ridgeline Tools — Memphis MRO')
--     and member_id = (select id from public.crew_members where email = 'brock.eckles@gxo.com');
--   (hours rows for that pair likewise; re-run the updates seed for Hearthwood history)
-- =============================================================================
with me as (select id from public.crew_members where email = 'brock.eckles@gxo.com'),
     pr as (select id from public.crew_projects where name = 'Ridgeline Tools — Memphis MRO')
insert into public.crew_project_members (project_id, member_id)
select pr.id, me.id from pr, me
on conflict do nothing;

with me as (select id from public.crew_members where email = 'brock.eckles@gxo.com'),
     pr as (select id from public.crew_projects where name = 'Ridgeline Tools — Memphis MRO'),
     h(week_start, category, hours) as (values
       (date '2026-11-23', 'Actual', 2), (date '2026-11-30', 'Actual', 2), (date '2026-12-07', 'Actual', 0.5),
       (date '2026-12-14', 'Forecast', 4), (date '2026-12-21', 'Forecast', 2), (date '2026-12-28', 'Forecast', 2), (date '2027-01-04', 'Forecast', 4))
insert into public.crew_hours (member_id, project_id, week_start, category, hours)
select me.id, pr.id, h.week_start, h.category, h.hours from me, pr, h
on conflict (member_id, project_id, week_start, category) do update set hours = excluded.hours;

with pr as (select id, solutions_lead_id, engineering_lead_id from public.crew_projects where name ilike 'Hearthwood%'),
     u(week_start, updates, next_steps, eng) as (values
       (date '2026-11-16', 'Data received from Hearthwood: 12 months of orders across DTC and B2B, item master, receipts and returns.', 'Validate the order profile and agree the design-day volume with their supply chain team.', false),
       (date '2026-11-23', 'Volume profile agreed: 2.0M orders a year, DTC 70%, 18% DTC returns.', 'Size Columbus in CUBE and build labor in COST from the agreed drivers.', true),
       (date '2026-11-30', 'CUBE sizes Columbus at 157,550 SF against a 150K SF building; within tolerance. Memphis cloned from Columbus as the second site.', 'Price both sites and run the peak-volume scenario.', false))
insert into public.crew_project_updates (project_id, week_start, updates, next_steps, no_change, author_id, is_demo)
select pr.id, u.week_start, u.updates, u.next_steps, false,
       case when u.eng then coalesce(pr.engineering_lead_id, pr.solutions_lead_id) else pr.solutions_lead_id end, true
from pr, u
on conflict (project_id, week_start) do update set updates = excluded.updates, next_steps = excluded.next_steps,
  no_change = false, author_id = excluded.author_id, is_demo = true;
