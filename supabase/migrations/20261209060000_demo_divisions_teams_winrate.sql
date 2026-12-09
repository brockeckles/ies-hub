-- =============================================================================
-- IES Hub — CREW/PULSE demo data: GXO divisions, solutions teams, win rate
-- =============================================================================
-- Purpose: Brock feedback 2026-12-09 on the FICTIONAL demo seed.
--   1. Divisions = GXO's five: Aerospace & Government; Industrial, Food &
--      Beverage; Technology; Retail; Ecommerce. Two accounts renamed so the
--      Aerospace & Government division has real-looking members
--      (Harbor Pharma → Harbor Aerospace, Pinecrest Medical → Pinecrest
--      Federal Supply); their opportunity/project names follow.
--   2. Solutions teams = Strategic / Enterprise / Direct (was East / Central /
--      West); director titles follow.
--   3. Win rate runs ~20%: 17 Closed Lost opportunities inside PULSE's
--      120-day lookback (5 won / 20 lost).
-- Data only, re-runnable. Mirrors scripts/gen-crew-pulse-seed.py (the
-- regenerated 20261209030100 seed is what a fresh environment gets).
-- Author:  Brock + Claude
-- Created: 2026-12-09
-- Rollback: names/divisions/teams — rerun with the old values; lost rows:
--   delete from public.sf_opportunities where is_demo and name like '% (lost)';
-- =============================================================================

-- 2. Solutions teams + director titles
update public.crew_members m set sols_team = t.team, title = coalesce(t.title, m.title)
from (values
  ('Dana Whitfield','Strategic','Director, Strategic Solutions'),
  ('Marcus Okafor','Enterprise','Director, Enterprise Solutions'),
  ('Elena Varga','Direct','Director, Direct Solutions'),
  ('Tessa Lindqvist','Strategic',null),('Owen Prescott','Strategic',null),('Priya Natarajan','Strategic',null),
  ('Jonah Kessler','Enterprise',null),('Lucia Ferreira','Enterprise',null),('Caleb Huang','Enterprise',null),('Amara Duval','Enterprise',null),
  ('Maya Brennan','Direct',null),('Hiro Tanaka','Direct',null),('Nadia Rahman','Direct',null)
) t(name,team,title)
where m.name = t.name and (m.email like '%@demo.ies' or m.email = 'brock.eckles@gxo.com');

-- 1a. Account renames (names only; ids unchanged), then opportunity/project names
update public.sf_accounts set name = 'Harbor Aerospace' where is_demo and name = 'Harbor Pharma';
update public.sf_accounts set name = 'Pinecrest Federal Supply' where is_demo and name = 'Pinecrest Medical';
update public.sf_opportunities set name = replace(name, 'Harbor Pharma — ', 'Harbor Aerospace — ') where is_demo and name like 'Harbor Pharma — %';
update public.sf_opportunities set name = replace(name, 'Pinecrest Medical — ', 'Pinecrest Federal Supply — ') where is_demo and name like 'Pinecrest Medical — %';
update public.crew_projects set name = replace(name, 'Harbor Pharma — ', 'Harbor Aerospace — ') where is_demo and name like 'Harbor Pharma — %';
update public.crew_projects set name = replace(name, 'Pinecrest Medical — ', 'Pinecrest Federal Supply — ') where is_demo and name like 'Pinecrest Medical — %';

-- 1b. Divisions + verticals on accounts, then opportunities/projects from their account
update public.sf_accounts a set division = t.div, vertical = t.vert
from (values
('Hearthwood Home Co.','Retail','Retail'),
('Northwind Apparel','Ecommerce','Fashion and apparel'),
('Bluepeak Outdoor','Retail','Retail'),
('Calder Beauty','Ecommerce','Beauty and cosmetics'),
('Ridgeline Tools','Industrial, Food & Beverage','Industrial and construction'),
('Sunmark Grocers','Industrial, Food & Beverage','Food and beverage'),
('Arbor Pet Supply','Ecommerce','Consumer packaged goods'),
('Vantor Electronics','Technology','Technology and consumer electronics'),
('Maple & Pine Retail','Retail','Retail'),
('Laurentide Foods','Industrial, Food & Beverage','Food and beverage'),
('Azteca Motores','Industrial, Food & Beverage','Automotive'),
('Solaz Bebidas','Industrial, Food & Beverage','Food and beverage'),
('Kinetic Fitness','Ecommerce','Footwear'),
('Harbor Aerospace','Aerospace & Government','Aerospace and defense'),
('Pinecrest Federal Supply','Aerospace & Government','Government'),
('Orbit Mobile','Technology','Technology and consumer electronics'),
('Sakura Living','Retail','Retail'),
('Coralline Swim','Ecommerce','Fashion and apparel'),
('Granite Auto Parts','Industrial, Food & Beverage','Automotive'),
('Lumen Lighting','Industrial, Food & Beverage','Industrial and construction'),
('Brightleaf Tea','Industrial, Food & Beverage','Food and beverage'),
('Fjord Outfitters','Retail','Fashion and apparel'),
('Meridian Office','Technology','Technology and consumer electronics'),
('Pacifica Toys','Ecommerce','Consumer packaged goods'),
('Stonebridge Spirits','Industrial, Food & Beverage','Food and beverage'),
('Willow Baby','Ecommerce','Consumer packaged goods')
) t(name,div,vert)
where a.is_demo and a.name = t.name;
update public.sf_opportunities o set division = a.division, vertical = a.vertical
  from public.sf_accounts a where o.account_id = a.id and o.is_demo;
update public.crew_projects p set division = a.division
  from public.sf_accounts a where p.account_id = a.id and p.is_demo;

-- 3. Closed Lost history
insert into public.sf_opportunities (id,name,account_id,stage,amount,contract_term_years,probability,close_date,created_date,owner_name,division,vertical,request_type,location,facility_type,sqft,crew_project_id,deal_id)
select t.id,t.name,(select a.id from public.sf_accounts a where a.is_demo and a.name=t.acct limit 1),t.stage,t.amount,t.term,t.prob,t.close::date,t.created::date,t.owner,t.div,t.vert,t.req,t.loc,t.fac,t.sqft,
  case when t.proj is null then null else md5('proj:'||t.proj)::uuid end, case when t.hw then (select id from public.deal_deals where deal_name ilike '%Hearthwood%' order by created_at limit 1) end
from (values
('006DEMO10B2188DD1B','Ridgeline Tools — Chicago Returns (lost)','Ridgeline Tools','Closed Lost',11000000,5,0,'2026-10-01','2026-06-26','R. Gallagher','Industrial, Food & Beverage','Industrial and construction','RFI','Chicago, IL','Returns',250000,null,false),
('006DEMOA836347F62E','Solaz Bebidas — Monterrey Returns (lost)','Solaz Bebidas','Closed Lost',3100000,5,0,'2026-09-23','2026-04-01','S. Nkemelu','Industrial, Food & Beverage','Food and beverage','Renewal','Monterrey, NL','Returns',120000,null,false),
('006DEMOAE66BC8FC28','Granite Auto Parts — Chicago MRO (lost)','Granite Auto Parts','Closed Lost',2400000,5,0,'2026-09-09','2026-03-14','J. Albright','Industrial, Food & Beverage','Automotive','RFI','Chicago, IL','MRO',350000,null,false),
('006DEMO5319643C0F8','Willow Baby — Savannah Fulfillment (lost)','Willow Baby','Closed Lost',8500000,5,0,'2026-10-13','2026-04-27','P. Sato','Ecommerce','Consumer packaged goods','Proactive','Savannah, GA','Fulfillment',250000,null,false),
('006DEMO288C48EC4D4','Vantor Electronics — Tracy Fulfillment (lost)','Vantor Electronics','Closed Lost',8500000,5,0,'2026-10-18','2026-06-30','J. Albright','Technology','Technology and consumer electronics','Proactive','Tracy, CA','Fulfillment',250000,null,false),
('006DEMOF5584A917BB','Pinecrest Federal Supply — Memphis Fulfillment (lost)','Pinecrest Federal Supply','Closed Lost',3100000,7,0,'2026-10-29','2026-08-26','R. Gallagher','Aerospace & Government','Government','Proactive','Memphis, TN','Fulfillment',350000,null,false),
('006DEMO1D99D1B39A6','Fjord Outfitters — Montreal Cross-dock (lost)','Fjord Outfitters','Closed Lost',3100000,3,0,'2026-11-06','2026-08-06','T. Varga','Retail','Fashion and apparel','RFP','Montreal, QC','Cross-dock',350000,null,false),
('006DEMO899A316F068','Calder Beauty — Charlotte Fulfillment (lost)','Calder Beauty','Closed Lost',2400000,5,0,'2026-09-29','2026-07-18','R. Gallagher','Ecommerce','Beauty and cosmetics','RFP','Charlotte, NC','Fulfillment',500000,null,false),
('006DEMO29290232CAC','Azteca Motores — Monterrey DC (lost)','Azteca Motores','Closed Lost',3100000,7,0,'2026-10-19','2026-08-16','K. Moreno','Industrial, Food & Beverage','Automotive','RFP','Monterrey, NL','DC',180000,null,false),
('006DEMOE797771B3D5','Coralline Swim — Atlanta Cross-dock (lost)','Coralline Swim','Closed Lost',3100000,7,0,'2026-11-17','2026-07-30','J. Albright','Ecommerce','Fashion and apparel','RFP','Atlanta, GA','Cross-dock',250000,null,false),
('006DEMO7143706727F','Stonebridge Spirits — Tracy DC (lost)','Stonebridge Spirits','Closed Lost',6800000,3,0,'2026-08-25','2026-03-17','P. Sato','Industrial, Food & Beverage','Food and beverage','Proactive','Tracy, CA','DC',500000,null,false),
('006DEMO3F832F79E85','Arbor Pet Supply — Charlotte Returns (lost)','Arbor Pet Supply','Closed Lost',6800000,5,0,'2026-11-28','2026-08-17','J. Albright','Ecommerce','Consumer packaged goods','RFP','Charlotte, NC','Returns',350000,null,false),
('006DEMO6ADC11075F9','Harbor Aerospace — Allentown Fulfillment (lost)','Harbor Aerospace','Closed Lost',8500000,7,0,'2026-11-26','2026-09-08','P. Sato','Aerospace & Government','Aerospace and defense','Proactive','Allentown, PA','Fulfillment',500000,null,false),
('006DEMOC8AD7EBF2D6','Brightleaf Tea — Charlotte Cross-dock (lost)','Brightleaf Tea','Closed Lost',6800000,5,0,'2026-10-23','2026-08-06','K. Moreno','Industrial, Food & Beverage','Food and beverage','RFP','Charlotte, NC','Cross-dock',120000,null,false),
('006DEMOC54B049058D','Bluepeak Outdoor — Reno Cross-dock (lost)','Bluepeak Outdoor','Closed Lost',5500000,7,0,'2026-11-22','2026-09-17','T. Varga','Retail','Retail','Proactive','Reno, NV','Cross-dock',500000,null,false),
('006DEMO5D169059364','Laurentide Foods — Montreal MRO (lost)','Laurentide Foods','Closed Lost',8500000,3,0,'2026-08-26','2026-02-25','K. Moreno','Industrial, Food & Beverage','Food and beverage','Renewal','Montreal, QC','MRO',500000,null,false),
('006DEMO5587DAC0395','Sakura Living — Sydney Fulfillment (lost)','Sakura Living','Closed Lost',3100000,5,0,'2026-11-16','2026-07-09','T. Varga','Retail','Retail','Proactive','Sydney, NSW','Fulfillment',500000,null,false)
) t(id,name,acct,stage,amount,term,prob,close,created,owner,div,vert,req,loc,fac,sqft,proj,hw) on conflict (id) do nothing;
