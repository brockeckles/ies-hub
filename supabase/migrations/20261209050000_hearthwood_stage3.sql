-- =============================================================================
-- IES Hub — Hearthwood demo deal moves to IES stage 3 (FICTIONAL demo data)
-- =============================================================================
-- Purpose: Brock ruling 2026-12-08 (end-to-end review). Hearthwood is priced
--   in COST (Columbus + Memphis), so it is past Deal Qualification. Move it to
--   S3 "Kick-Off & Solution Design" in PURSUIT (deal_deals.current_stage_id)
--   and CREW/PULSE (crew_projects.ies_stage), and point this week's next step
--   at the next gate (Operations Review) instead of the qualification review.
-- Data only. Re-runnable. scripts/gen-crew-pulse-seed.py carries stage=3.
-- Author:  Brock + Claude
-- Created: 2026-12-09
-- Rollback:
--   update public.deal_deals set current_stage_id = (select id from public.stages
--     where stage_number = 2 and is_active order by template_version_id desc limit 1)
--     where deal_name ilike '[DEMO] Hearthwood%';
--   update public.crew_projects set ies_stage = 2 where name = 'Hearthwood Home — Omnichannel FC';
-- =============================================================================
update public.deal_deals
   set current_stage_id = (select id from public.stages
                            where stage_number = 3 and is_active
                            order by template_version_id desc limit 1)
 where deal_name ilike '[DEMO] Hearthwood%';

update public.crew_projects
   set ies_stage = 3
 where name = 'Hearthwood Home — Omnichannel FC';

update public.crew_project_updates u
   set next_steps = 'Confirm the Dallas spoke volumes, price it, and take the three-site design to Operations Review.'
  from public.crew_projects p
 where u.project_id = p.id and p.name = 'Hearthwood Home — Omnichannel FC'
   and u.week_start = date '2026-12-07';
