#!/usr/bin/env python3
"""Generate the CREW + PULSE demo seed migration (deterministic).

Writes supabase/migrations/20261209030100_crew_pulse_seed.sql. Every row is
is_demo=true and uses FICTIONAL people and companies, except:
  - "Brock Eckles" is linked to his Hub login (by email) so he can enter his
    own hours live; his seeded hours are still demo data.
  - The Hearthwood opportunity/project link to the real [DEMO] Hearthwood
    deal in deal_deals (matched by name, per environment).
Re-runnable: ON CONFLICT DO NOTHING on every insert, UUIDs are uuid5(name).

Anchor week: Monday 2026-12-07. Actuals: 2026-10-12 .. 2026-12-07 (current
week partially filled). Forecasts: 2026-12-14 .. 2027-01-04.

Usage: python3 scripts/gen-crew-pulse-seed.py
"""
import datetime as dt
import random
import uuid
from pathlib import Path

NS = uuid.UUID('6f1c1d1e-0c0a-4e7e-9a55-1e5c0de0c0de')
import hashlib
U = lambda kind, key: str(uuid.UUID(hashlib.md5(f'{kind}:{key}'.encode()).hexdigest()))
rnd = random.Random(20261209)
q = lambda s: "null" if s is None else "'" + str(s).replace("'", "''") + "'"

ANCHOR = dt.date(2026, 12, 7)
ACTUAL_WEEKS = [ANCHOR - dt.timedelta(weeks=k) for k in range(8, -1, -1)]   # 9 weeks incl. current
FORECAST_WEEKS = [ANCHOR + dt.timedelta(weeks=k) for k in range(1, 5)]
DIVISIONS = ['US East', 'US Central', 'US West', 'Canada', 'Mexico', 'APAC']

# ── Team ────────────────────────────────────────────────────────────────────
# (name, title, team, sols_team, division, manager, leader)
TEAM = [
    ('Brock Eckles', 'Lead, Solutions Design', 'Solutions', None, None, None, True),
    ('Dana Whitfield', 'Director, Strategic Solutions', 'Solutions', 'Strategic', 'US East', 'Brock Eckles', True),
    ('Marcus Okafor', 'Director, Enterprise Solutions', 'Solutions', 'Enterprise', 'US Central', 'Brock Eckles', True),
    ('Elena Varga', 'Director, Direct Solutions', 'Solutions', 'Direct', 'US West', 'Brock Eckles', True),
    ('Ravi Menon', 'Manager, Design Engineering', 'Engineering', None, None, 'Brock Eckles', True),
    ('Tessa Lindqvist', 'Sr Solutions Designer', 'Solutions', 'Strategic', 'US East', 'Dana Whitfield', False),
    ('Owen Prescott', 'Solutions Designer', 'Solutions', 'Strategic', 'Canada', 'Dana Whitfield', False),
    ('Priya Natarajan', 'Solutions Designer', 'Solutions', 'Strategic', 'US East', 'Dana Whitfield', False),
    ('Jonah Kessler', 'Sr Solutions Designer', 'Solutions', 'Enterprise', 'US Central', 'Marcus Okafor', False),
    ('Lucia Ferreira', 'Solutions Designer', 'Solutions', 'Enterprise', 'Mexico', 'Marcus Okafor', False),
    ('Caleb Huang', 'Solutions Designer', 'Solutions', 'Enterprise', 'US Central', 'Marcus Okafor', False),
    ('Maya Brennan', 'Sr Solutions Designer', 'Solutions', 'Direct', 'US West', 'Elena Varga', False),
    ('Hiro Tanaka', 'Solutions Designer', 'Solutions', 'Direct', 'APAC', 'Elena Varga', False),
    ('Nadia Rahman', 'Solutions Designer', 'Solutions', 'Direct', 'US West', 'Elena Varga', False),
    ('Sam Delacroix', 'Sr Design Engineer', 'Engineering', 'Network & Modeling', None, 'Ravi Menon', False),
    ('Grace Obi', 'Design Engineer', 'Engineering', 'Network & Modeling', None, 'Ravi Menon', False),
    ('Felix Andersen', 'Sr Design Engineer', 'Engineering', 'Facility Design', None, 'Ravi Menon', False),
    ('Ivy Castellano', 'Design Engineer', 'Engineering', 'Facility Design', None, 'Ravi Menon', False),
    ('Theo Marsh', 'Design Engineer (Contract)', 'Engineering', 'Facility Design', None, 'Ravi Menon', False),
    ('Amara Duval', 'Analyst, Solutions', 'Solutions', 'Enterprise', 'US Central', 'Marcus Okafor', False),
]
email = lambda n: 'brock.eckles@gxo.com' if n == 'Brock Eckles' else n.lower().replace(' ', '.') + '@demo.ies'
mid = lambda n: U('member', n)

# ── Accounts (fictional) ────────────────────────────────────────────────────
ACCOUNTS = [
    ('Hearthwood Home Co.', 'US Central', 'Home & Furniture'),
    ('Northwind Apparel', 'US East', 'Apparel'), ('Bluepeak Outdoor', 'US West', 'Sporting Goods'),
    ('Calder Beauty', 'US East', 'Health & Beauty'), ('Ridgeline Tools', 'US Central', 'Industrial'),
    ('Sunmark Grocers', 'US Central', 'Food & Beverage'), ('Arbor Pet Supply', 'US East', 'Consumer Goods'),
    ('Vantor Electronics', 'US West', 'Technology'), ('Maple & Pine Retail', 'Canada', 'Retail'),
    ('Laurentide Foods', 'Canada', 'Food & Beverage'), ('Azteca Motores', 'Mexico', 'Automotive'),
    ('Solaz Bebidas', 'Mexico', 'Food & Beverage'), ('Kinetic Fitness', 'US West', 'Sporting Goods'),
    ('Harbor Aerospace', 'US East', 'Aerospace'), ('Pinecrest Federal Supply', 'US Central', 'Government'),
    ('Orbit Mobile', 'APAC', 'Technology'), ('Sakura Living', 'APAC', 'Home & Furniture'),
    ('Coralline Swim', 'US East', 'Apparel'), ('Granite Auto Parts', 'US Central', 'Automotive'),
    ('Lumen Lighting', 'US West', 'Industrial'), ('Brightleaf Tea', 'US East', 'Food & Beverage'),
    ('Fjord Outfitters', 'Canada', 'Sporting Goods'), ('Meridian Office', 'US Central', 'Consumer Goods'),
    ('Pacifica Toys', 'APAC', 'Consumer Goods'), ('Stonebridge Spirits', 'US West', 'Food & Beverage'),
    ('Willow Baby', 'US East', 'Consumer Goods'),
]
aid = lambda name: '001DEMO' + U('acct', name).replace('-', '')[:11].upper()

# ── Opportunities ───────────────────────────────────────────────────────────
STAGES = [('Prospecting', 10), ('Qualification', 20), ('Solution Design', 40),
          ('Proposal', 60), ('Negotiation', 80), ('Closed Won', 100), ('Closed Lost', 0)]
IES_STAGE_FOR = {'Prospecting': None, 'Qualification': 1, 'Solution Design': 3,
                 'Proposal': 5, 'Negotiation': 5, 'Closed Won': 6, 'Closed Lost': None}
FACILITY = ['Fulfillment', 'DC', 'Returns', 'Cross-dock', 'MRO']
REQ = ['RFP', 'RFP', 'RFI', 'Proactive', 'Renewal']
CITIES = {'US East': ['Allentown, PA', 'Atlanta, GA', 'Charlotte, NC', 'Savannah, GA'],
          'US Central': ['Columbus, OH', 'Indianapolis, IN', 'Memphis, TN', 'Dallas, TX', 'Chicago, IL'],
          'US West': ['Inland Empire, CA', 'Phoenix, AZ', 'Reno, NV', 'Tracy, CA'],
          'Canada': ['Toronto, ON', 'Montreal, QC', 'Calgary, AB'],
          'Mexico': ['Monterrey, NL', 'Guadalajara, JA', 'Mexico City, CDMX'],
          'APAC': ['Singapore', 'Sydney, NSW', 'Osaka']}
# stage distribution for ~46 opps (funnel)
STAGE_PLAN = (['Prospecting'] * 7 + ['Qualification'] * 9 + ['Solution Design'] * 9 +
              ['Proposal'] * 8 + ['Negotiation'] * 5 + ['Closed Won'] * 5 + ['Closed Lost'] * 3)
OWNERS = ['J. Albright', 'K. Moreno', 'P. Sato', 'R. Gallagher', 'S. Nkemelu', 'T. Varga']
SOLS_BY_DIV = {
    'US East': ['Tessa Lindqvist', 'Priya Natarajan', 'Dana Whitfield'], 'Canada': ['Owen Prescott', 'Dana Whitfield'],
    'US Central': ['Jonah Kessler', 'Caleb Huang', 'Amara Duval', 'Marcus Okafor'], 'Mexico': ['Lucia Ferreira'],
    'US West': ['Maya Brennan', 'Nadia Rahman', 'Elena Varga'], 'APAC': ['Hiro Tanaka'],
}
ENG = ['Sam Delacroix', 'Grace Obi', 'Felix Andersen', 'Ivy Castellano', 'Theo Marsh']

opps, projects, members_on = [], [], {}
acct_cycle = [a for a in ACCOUNTS if a[0] != 'Hearthwood Home Co.']
for i, stage in enumerate(STAGE_PLAN):
    acct = acct_cycle[i % len(acct_cycle)]
    div = acct[1]
    site = rnd.choice(CITIES[div])
    fac = rnd.choice(FACILITY)
    amount = rnd.choice([1.8, 2.4, 3.1, 4.2, 5.5, 6.8, 8.5, 11.0, 14.5, 19.0, 26.0]) * 1e6
    if stage.startswith('Closed'):
        close = ANCHOR - dt.timedelta(days=rnd.randint(5, 90))
        created = close - dt.timedelta(days=rnd.randint(60, 200))
    else:
        close = ANCHOR + dt.timedelta(days=rnd.randint(10, 210))
        created = ANCHOR - dt.timedelta(days=rnd.randint(20, 240))
    name = f"{acct[0]} — {site.split(',')[0]} {fac}"
    oid = '006DEMO' + U('opp', name).replace('-', '')[:11].upper()
    prob = dict(STAGES)[stage]
    ies = IES_STAGE_FOR[stage]
    pid = None
    if ies is not None:
        sols = rnd.choice(SOLS_BY_DIV[div])
        eng = rnd.choice(ENG)
        status = {'Closed Won': 'Won'}.get(stage, 'Active')
        if stage == 'Solution Design' and rnd.random() < 0.5: ies = 2
        if stage == 'Solution Design' and rnd.random() < 0.4: ies = 4
        pid = U('proj', name)
        due = max(ANCHOR + dt.timedelta(days=rnd.randint(3, 20)), close - dt.timedelta(days=rnd.randint(10, 40))) if stage != 'Closed Won' else None
        projects.append(dict(id=pid, name=name, acct=aid(acct[0]), attribute='Pursuit', status=status,
                             stage=ies, div=div, sols=sols, eng=eng, due=due, deal=None))
        extra = rnd.sample([m for m in SOLS_BY_DIV[div] + ENG if m not in (sols, eng)], k=min(1, len(SOLS_BY_DIV[div]) + 3))
        members_on[pid] = [sols, eng] + extra
    opps.append(dict(id=oid, name=name, acct=aid(acct[0]), stage=stage, amount=amount,
                     term=rnd.choice([3, 3, 5, 5, 5, 7]), prob=prob, close=close, created=created,
                     owner=rnd.choice(OWNERS), div=div, vert=acct[2], req=rnd.choice(REQ), loc=site,
                     fac=fac, sqft=rnd.choice([120, 180, 250, 350, 500, 750, 1000]) * 1000, pid=pid))

# Closed Lost history (Brock, 2026-12-09: win rate runs ~20%). Separate RNG
# so the rows above stay byte-identical; closes inside PULSE's 120-day lookback.
rnd_lost = random.Random(20261210)
for i in range(17):
    acct = acct_cycle[(i * 7 + 3) % len(acct_cycle)]
    div = acct[1]
    site = rnd_lost.choice(CITIES[div]); fac = rnd_lost.choice(FACILITY)
    name = f"{acct[0]} — {site.split(',')[0]} {fac} (lost)"
    close = ANCHOR - dt.timedelta(days=rnd_lost.randint(6, 110))
    opps.append(dict(id='006DEMO' + U('opp', name).replace('-', '')[:11].upper(), name=name, acct=aid(acct[0]),
                     stage='Closed Lost', amount=rnd_lost.choice([1.8, 2.4, 3.1, 4.2, 5.5, 6.8, 8.5, 11.0]) * 1e6,
                     term=rnd_lost.choice([3, 5, 5, 7]), prob=0, close=close, created=close - dt.timedelta(days=rnd_lost.randint(60, 200)),
                     owner=rnd_lost.choice(OWNERS), div=div, vert=acct[2], req=rnd_lost.choice(REQ), loc=site,
                     fac=fac, sqft=rnd_lost.choice([120, 180, 250, 350, 500]) * 1000, pid=None))

# Hearthwood — the live demo deal
HW_OPP = '006DEMOHEARTHWD01'
HW_PROJ = U('proj', 'Hearthwood Home — Omnichannel FC')
DEAL_SUBQ = "(select id from public.deal_deals where deal_name ilike '%Hearthwood%' order by created_at limit 1)"
projects.append(dict(id=HW_PROJ, name='Hearthwood Home — Omnichannel FC', acct=aid('Hearthwood Home Co.'),
                     attribute='Pursuit', status='Active', stage=3, div='US Central', sols='Jonah Kessler',
                     eng='Felix Andersen', due=dt.date(2026, 12, 18), deal=DEAL_SUBQ))
members_on[HW_PROJ] = ['Jonah Kessler', 'Felix Andersen', 'Sam Delacroix', 'Brock Eckles']
opps.append(dict(id=HW_OPP, name='Hearthwood Home — Omnichannel FC (Columbus, Memphis, Dallas)',
                 acct=aid('Hearthwood Home Co.'), stage='Solution Design', amount=12.6e6, term=5, prob=40,
                 close=dt.date(2027, 2, 26), created=dt.date(2026, 7, 20), owner='K. Moreno', div='US Central',
                 vert='Home & Furniture', req='RFP', loc='Columbus, OH', fac='Fulfillment', sqft=150000,
                 pid=HW_PROJ, deal=DEAL_SUBQ))

# Billable engineering projects
BILLABLE = [('Sunmark Grocers — Network Study', 'Sam Delacroix', 'Grace Obi'),
            ('Vantor Electronics — Slotting Re-design', 'Ivy Castellano', 'Felix Andersen'),
            ('Laurentide Foods — Cold Chain Capacity Plan', 'Grace Obi', 'Theo Marsh'),
            ('Granite Auto Parts — Automation Business Case', 'Felix Andersen', 'Ivy Castellano')]
for nm, a, b in BILLABLE:
    pid = U('proj', nm)
    acct = next(x for x in ACCOUNTS if x[0].startswith(nm.split(' — ')[0]))
    projects.append(dict(id=pid, name=nm, acct=aid(acct[0]), attribute='Billable', status='Active', stage=None,
                         div=acct[1], sols=None, eng=a, due=ANCHOR + dt.timedelta(days=rnd.randint(14, 70)), deal=None))
    members_on[pid] = [a, b]

ADMIN = ['Administrative', 'Initiative', 'Strategic Account Management', 'Training', 'Holiday', 'PTO', 'Travel']
for nm in ADMIN:
    projects.append(dict(id=U('proj', 'admin:' + nm), name=nm, acct=None, attribute='Admin', status='Active',
                         stage=None, div=None, sols=None, eng=None, due=None, deal=None))

# ── Divisions = GXO's industry divisions (Brock, 2026-12-09) ──────────────
# Division = one of GXO's five divisions: Aerospace & Government; Industrial,
# Food & Beverage; Technology; Retail; Ecommerce. Vertical = the gxo.com/
# industries name. The account's region above still drives location and lead
# assignment only.
IFB, ECOM, AG = 'Industrial, Food & Beverage', 'Ecommerce', 'Aerospace & Government'
VERT = {
 'Hearthwood Home Co.': ('Retail', 'Retail'), 'Bluepeak Outdoor': ('Retail', 'Retail'),
 'Maple & Pine Retail': ('Retail', 'Retail'), 'Sakura Living': ('Retail', 'Retail'),
 'Fjord Outfitters': ('Fashion and apparel', 'Retail'),
 'Northwind Apparel': ('Fashion and apparel', ECOM), 'Kinetic Fitness': ('Footwear', ECOM),
 'Coralline Swim': ('Fashion and apparel', ECOM), 'Calder Beauty': ('Beauty and cosmetics', ECOM),
 'Arbor Pet Supply': ('Consumer packaged goods', ECOM), 'Pacifica Toys': ('Consumer packaged goods', ECOM),
 'Willow Baby': ('Consumer packaged goods', ECOM),
 'Vantor Electronics': ('Technology and consumer electronics', 'Technology'),
 'Orbit Mobile': ('Technology and consumer electronics', 'Technology'),
 'Meridian Office': ('Technology and consumer electronics', 'Technology'),
 'Ridgeline Tools': ('Industrial and construction', IFB), 'Azteca Motores': ('Automotive', IFB),
 'Granite Auto Parts': ('Automotive', IFB), 'Lumen Lighting': ('Industrial and construction', IFB),
 'Sunmark Grocers': ('Food and beverage', IFB), 'Laurentide Foods': ('Food and beverage', IFB),
 'Solaz Bebidas': ('Food and beverage', IFB), 'Brightleaf Tea': ('Food and beverage', IFB),
 'Stonebridge Spirits': ('Food and beverage', IFB),
 'Harbor Aerospace': ('Aerospace and defense', AG), 'Pinecrest Federal Supply': ('Government', AG),
}
_an = {aid(a[0]): a[0] for a in ACCOUNTS}
ACCOUNTS = [(n, VERT[n][1], VERT[n][0]) for n, _d, _v in ACCOUNTS]
for o in opps:
    v, d = VERT[_an[o['acct']]]; o['vert'], o['div'] = v, d
for p in projects:
    if p['acct']: p['div'] = VERT[_an[p['acct']]][1]

# ── SQL (compact: ids derived in SQL from md5(name); hours generated in SQL) ──
def v(*xs):
    out = []
    for x in xs:
        if x is None: out.append('null')
        elif isinstance(x, bool): out.append('true' if x else 'false')
        elif isinstance(x, (int, float)): out.append(str(int(x)))
        elif isinstance(x, dt.date): out.append(q(x.isoformat()))
        else: out.append(q(x))
    return '(' + ','.join(out) + ')'

MID = "md5('member:'||{})::uuid"
PID = "md5('proj:'||{})::uuid"
AID = "('001DEMO'||upper(left(md5('acct:'||{}),11)))"
acct_name = {aid(a[0]): a[0] for a in ACCOUNTS}

L = ["""-- =============================================================================
-- IES Hub — CREW + PULSE demo seed (data only, re-runnable)
-- =============================================================================
-- Generated by scripts/gen-crew-pulse-seed.py — edit the generator, not this.
-- FICTIONAL team, accounts and pipeline; every row is_demo = true. Ids are
-- md5(name) so re-runs are idempotent. Brock's member row links to his login
-- by email; Hearthwood links to the real [DEMO] Hearthwood deal by name.
-- Hours are generated deterministically in SQL (hashtext), anchor week Monday
-- 2026-12-07: actuals 2026-10-12..2026-12-07, forecasts 2026-12-14..2027-01-04.
-- Rollback: delete from public.sf_opportunities where is_demo;
--   delete from public.crew_projects where is_demo; delete from public.sf_accounts where is_demo;
--   delete from public.crew_members where email like '%@demo.ies' or email = 'brock.eckles@gxo.com';
-- =============================================================================
"""]
L.append("insert into public.crew_members (id,name,email,title,team,sols_team,division,employment_status,is_leader,user_id)\n"
         "select " + MID.format('t.name') + ",t.name,t.email,t.title,t.team,t.sols,t.div,t.status,t.leader,\n"
         "  (select u.id from auth.users u where lower(u.email)=t.email limit 1)\nfrom (values\n" +
         ",\n".join(v(n, email(n), ti, te, so, di, 'Contractor' if 'Contract' in ti else 'Active', le) for n, ti, te, so, di, mg, le in TEAM) +
         "\n) t(name,email,title,team,sols,div,status,leader)\non conflict (id) do nothing;")
L.append("update public.crew_members m set manager_id=" + MID.format('t.mgr') + " from (values\n" +
         ",\n".join(v(n, mg) for n, ti, te, so, di, mg, le in TEAM if mg) +
         "\n) t(name,mgr) where m.id=" + MID.format('t.name') + " and m.manager_id is null;")
L.append("insert into public.sf_accounts (id,name,division,vertical)\nselect " + AID.format('t.name') + ",t.name,t.div,t.vert from (values\n" +
         ",\n".join(v(*a) for a in ACCOUNTS) + "\n) t(name,div,vert) on conflict (id) do nothing;")
L.append("insert into public.crew_projects (id,name,account_id,attribute,ies_status,ies_stage,division,solutions_lead_id,engineering_lead_id,deal_id,due_date)\n"
         "select " + PID.format('t.name') + ",t.name,case when t.acct is null then null else " + AID.format('t.acct') + " end,t.attr,t.status,t.stage::smallint,t.div,\n"
         "  case when t.sols is null then null else " + MID.format('t.sols') + " end, case when t.eng is null then null else " + MID.format('t.eng') + " end,\n"
         "  case when t.hw then " + DEAL_SUBQ + " end, t.due::date\nfrom (values\n" +
         ",\n".join(v(p['name'], acct_name.get(p['acct']), p['attribute'], p['status'], p['stage'], p['div'], p['sols'], p['eng'], bool(p['deal']), p['due']) for p in projects) +
         "\n) t(name,acct,attr,status,stage,div,sols,eng,hw,due) on conflict (id) do nothing;")
pname = {p['id']: p['name'] for p in projects}
L.append("insert into public.crew_project_members (project_id,member_id)\nselect " + PID.format('t.p') + "," + MID.format('t.m') + " from (values\n" +
         ",\n".join(v(pname[pid], n) for pid, ns in members_on.items() for n in dict.fromkeys(ns)) +
         "\n) t(p,m) on conflict do nothing;")
L.append("-- Admin projects are visible to every member (DOS 'Other Resources' rule)\n"
         "insert into public.crew_project_members (project_id,member_id)\nselect p.id, m.id from public.crew_projects p cross join public.crew_members m\n"
         "where p.attribute='Admin' and p.is_demo and (m.email like '%@demo.ies' or m.email='brock.eckles@gxo.com') on conflict do nothing;")
L.append("insert into public.sf_opportunities (id,name,account_id,stage,amount,contract_term_years,probability,close_date,created_date,owner_name,division,vertical,request_type,location,facility_type,sqft,crew_project_id,deal_id)\n"
         "select t.id,t.name," + AID.format('t.acct') + ",t.stage,t.amount,t.term,t.prob,t.close::date,t.created::date,t.owner,t.div,t.vert,t.req,t.loc,t.fac,t.sqft,\n"
         "  case when t.proj is null then null else " + PID.format('t.proj') + " end, case when t.hw then " + DEAL_SUBQ + " end\nfrom (values\n" +
         ",\n".join(v(o['id'], o['name'], acct_name[o['acct']], o['stage'], o['amount'], o['term'], o['prob'], o['close'], o['created'], o['owner'], o['div'], o['vert'], o['req'], o['loc'], o['fac'], o['sqft'], pname.get(o['pid']), bool(o.get('deal'))) for o in opps) +
         "\n) t(id,name,acct,stage,amount,term,prob,close,created,owner,div,vert,req,loc,fac,sqft,proj,hw) on conflict (id) do nothing;")
L.append("""-- Hours: deterministic pseudo-random (hashtext) so both environments match.
-- Each member-week totals ~40 h of capacity (base 0.92-1.08; leaders 0.95-1.05,
-- with a mild Q4 ramp). Admin, training, holiday and PTO are carved OUT of that
-- week; project hours fill the rest. Forecast project hours run 85-100% of plan.
with wk as (select d::date as wk, row_number() over (order by d) - 1 as idx
       from generate_series(date '2026-10-12', date '2027-01-04', interval '7 day') d),
m as (select id, name, is_leader,
        case when is_leader then 0.95 + 0.10*((abs(hashtext(name||':u')) % 1000)/1000.0)
             else 0.92 + 0.16*((abs(hashtext(name||':u')) % 1000)/1000.0) end as base
      from public.crew_members where email like '%@demo.ies' or email='brock.eckles@gxo.com'),
mw as (select m.*, w.wk, w.idx,
         case when w.wk <= date '2026-12-07' then 'Actual' else 'Forecast' end as cat
       from m cross join wk w
       where not (w.wk = date '2026-12-07' and (abs(hashtext(m.name||':skip')) % 100) < 30)),
adm as (
  select t.id as member_id, md5('proj:Administrative')::uuid as project_id, t.wk, t.cat, (2 + (abs(hashtext(t.name||t.wk::text||':a')) % 3))::numeric as hours from mw t
  union all select t.id, md5('proj:Strategic Account Management')::uuid, t.wk, t.cat, 6 + (abs(hashtext(t.name||t.wk::text||':s')) % 7) from mw t where t.is_leader
  union all select t.id, md5('proj:Holiday')::uuid, t.wk, t.cat, case when t.wk = date '2026-11-23' then 16 when t.wk = date '2026-12-21' then 16 else 8 end
    from mw t where t.wk in (date '2026-11-23', date '2026-12-21', date '2026-12-28')
  union all select t.id, md5('proj:PTO')::uuid, t.wk, t.cat, 16 from mw t where t.wk = date '2026-12-28' and (abs(hashtext(t.name||':pto')) % 2) = 0
  union all select t.id, md5('proj:Training')::uuid, t.wk, t.cat, 4 from mw t where (abs(hashtext(t.name||t.wk::text||':t')) % 100) < 15),
admsum as (select member_id, wk, sum(hours) as a from adm group by 1, 2),
tot as (select mw.*, greatest(0, 40*mw.base*(1+0.05*mw.idx/12.0) - coalesce(s.a, 0))
          *(case when mw.cat='Forecast' then 0.85+0.15*((abs(hashtext(mw.name||mw.wk::text||':f')) % 1000)/1000.0) else 1 end) as total
        from mw left join admsum s on s.member_id = mw.id and s.wk = mw.wk),
pw as (select t.id as member_id, p.id as project_id, t.wk, t.cat, t.total,
         (0.6 + 0.8*((abs(hashtext(t.name||p.name||t.wk::text)) % 1000)/1000.0))
           * (case when p.name like 'Hearthwood%' and t.name='Jonah Kessler' then 2.5 else 1 end) as w
       from tot t join public.crew_project_members pm on pm.member_id = t.id
       join public.crew_projects p on p.id = pm.project_id
       where p.is_demo and p.attribute <> 'Admin' and p.ies_status in ('Active','Won')),
proj as (select member_id, project_id, wk, cat,
           round(total * w / sum(w) over (partition by member_id, wk) * 2) / 2 as hours from pw)
insert into public.crew_hours (member_id, project_id, week_start, category, hours)
select member_id, project_id, wk, cat, least(80, hours) from proj where hours > 0
union all select member_id, project_id, wk, cat, hours from adm
on conflict (member_id, project_id, week_start, category) do nothing;""")

out = Path(__file__).resolve().parent.parent / 'supabase/migrations/20261209030100_crew_pulse_seed.sql'
out.write_text("\n\n".join(L) + "\n")
print(f"wrote {out.name}: {len(TEAM)} members, {len(ACCOUNTS)} accounts, {len(projects)} projects, "
      f"{len(opps)} opportunities, {len(out.read_bytes())} bytes")
