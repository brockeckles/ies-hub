-- =============================================================================
-- IES Hub — demo weekly updates for CREW projects (FICTIONAL, is_demo = true)
-- =============================================================================
-- Purpose: give PULSE "Deals in design" and CREW project history something to
--   show. Deterministic (hashtext) and re-runnable: deletes is_demo rows first.
--   Weeks 2026-11-23, 11-30, 12-07; about a third of projects have no update
--   yet for the current week so the "update missing" flag shows.
-- Author:  Brock + Claude
-- Created: 2026-12-09
-- Rollback: delete from public.crew_project_updates where is_demo;
-- =============================================================================
delete from public.crew_project_updates where is_demo;

with t(stage, k, upd, nxt) as (values
  (1, 0, 'Intro call held with the customer''s supply chain lead; scope is a single DC with e-commerce and store replenishment.', 'Get the data request out and confirm the OAR due date.'),
  (1, 1, 'Opportunity assigned; reviewed the RFI and the customer''s site footprint.', 'Book the discovery session and name the engineering lead.'),
  (2, 0, 'Data received: 12 months of orders, item master and receipts. Volumes look about 15% above the RFI figures.', 'Validate the order profile with the customer and agree the design-day volume.'),
  (2, 1, 'Qualification review done; deal fits our sweet spot on size and channel mix.', 'Finish the data validation and send clarifying questions.'),
  (3, 0, 'Kick-off held. Volume profile and SKU families agreed; first CUBE sizing run puts the building at 140-160K SF.', 'Build labor in COST from the agreed drivers and draft the equipment list.'),
  (3, 1, 'Solution concept drafted: manual each pick with put walls for e-commerce, case pick for stores.', 'Run the automation alternative and compare cost per order.'),
  (3, 2, 'Site visit completed; dock count and clear height confirmed against the CUBE layout.', 'Lock the layout and start the start-up cost estimate.'),
  (4, 0, 'Operations review held; ops asked for a second-shift option and more returns capacity.', 'Add the second-shift scenario and re-run labor.'),
  (4, 1, 'Ops signed off on staffing and the go-live ramp; minor changes to supervisor spans.', 'Prepare the executive review deck and pricing.'),
  (5, 0, 'Executive review: pricing approved at target margin with a 3% escalator.', 'Issue the proposal and binder to the customer.'),
  (5, 1, 'Executive review raised a question on start-up cost; revised and re-approved.', 'Submit the bid of record and schedule the customer readout.'),
  (6, 0, 'Deal awarded; handover pack in progress with the operations launch team.', 'Run the handover meeting and transfer the cost model to launch.')
),
wk(w, n) as (values (date '2026-11-23', 0), (date '2026-11-30', 1), (date '2026-12-07', 2)),
p as (
  select id, name, coalesce(ies_stage, 1) as stage, solutions_lead_id, engineering_lead_id
  from public.crew_projects
  where attribute = 'Pursuit' and ies_status = 'Active'
),
rows as (
  select p.id as project_id, wk.w, wk.n, p.stage, p.name,
         coalesce(case when wk.n = 1 and abs(hashtext(p.name)) % 3 = 0 then p.engineering_lead_id end, p.solutions_lead_id, p.engineering_lead_id) as author_id,
         abs(hashtext(p.name || wk.w::text)) as hv
  from p cross join wk
  where not (wk.n = 2 and abs(hashtext(p.name)) % 3 = 0)          -- ~1/3 missing this week
)
insert into public.crew_project_updates (project_id, week_start, updates, next_steps, no_change, author_id, is_demo)
select r.project_id, r.w,
       case when r.n = 1 and r.hv % 5 = 0 then null else coalesce(
         (select upd from t where t.stage = r.stage order by k offset (r.hv % greatest(1, (select count(*) from t t2 where t2.stage = r.stage))) limit 1),
         'Work continuing on the design.') end,
       case when r.n = 1 and r.hv % 5 = 0 then null else coalesce(
         (select nxt from t where t.stage = r.stage order by k offset (r.hv % greatest(1, (select count(*) from t t2 where t2.stage = r.stage))) limit 1),
         'Continue the design.') end,
       (r.n = 1 and r.hv % 5 = 0),
       r.author_id, true
from rows r
on conflict (project_id, week_start) do nothing;

-- Hearthwood: a hand-written current-week update for the demo walk.
insert into public.crew_project_updates (project_id, week_start, updates, next_steps, no_change, author_id, is_demo)
select p.id, date '2026-12-07',
       'Columbus and Memphis priced; Columbus 5-yr margin 15.3% against the 12% target. Volumes now drive labor live, so the peak scenario re-sized to 78 FTE without rework.',
       'Confirm the Dallas spoke volumes, price it, and take the two-site design to the qualification gate review.',
       false, p.solutions_lead_id, true
from public.crew_projects p where p.name ilike '%Hearthwood%'
on conflict (project_id, week_start) do update set updates = excluded.updates, next_steps = excluded.next_steps,
  no_change = false, author_id = excluded.author_id, is_demo = true;
