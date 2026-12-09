-- =============================================================================
-- IES Hub — Hearthwood demo account: division Retail -> Ecommerce
-- =============================================================================
-- Purpose: Brock ruling 2026-12-09 (demo-eve review). Hearthwood is a DTC-heavy
--   ambient e-commerce DC in COST (industry = Ecommerce) but sat under Retail
--   on PULSE. One division everywhere: Ecommerce. Fictional demo data only.
-- Data only, re-runnable. Mirrors scripts/gen-crew-pulse-seed.py (VERT).
-- Author:  Brock + Claude
-- Created: 2026-12-09
-- Rollback: rerun with 'Retail','Retail'.
-- =============================================================================
update public.sf_accounts set division = 'Ecommerce', vertical = 'Ecommerce'
 where is_demo and name = 'Hearthwood Home Co.';
update public.sf_opportunities o set division = a.division, vertical = a.vertical
  from public.sf_accounts a
 where o.account_id = a.id and a.is_demo and a.name = 'Hearthwood Home Co.';
update public.crew_projects p set division = a.division
  from public.sf_accounts a
 where p.account_id = a.id and a.is_demo and a.name = 'Hearthwood Home Co.';
