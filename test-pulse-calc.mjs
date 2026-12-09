// test-pulse-calc.mjs — PULSE landing dashboard engine (2026-12-09).
// Pins the pipeline math (open / weighted / TCV / win rate), stage and
// division roll-ups, close-month buckets and the deals-in-flight join to
// CREW projects (stage, leads, hours, Hub link).
//
// ?v= pin MUST match ui.js's import (feedback_test_cache_bust_match).
// Run: node test-pulse-calc.mjs

import * as P from './hub/pulse/calc.js?v=20261209-p10';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }

const TODAY = '2026-12-09';
const opps = [
  { id: '1', stage: 'Qualification', amount: 10e6, probability: 20, contract_term_years: 5, division: 'US East', close_date: '2027-01-15' },
  { id: '2', stage: 'Proposal', amount: 4e6, probability: 60, contract_term_years: 3, division: 'US Central', close_date: '2026-12-20', crew_project_id: 'p2', deal_id: 'deal-hw' },
  { id: '3', stage: 'Closed Won', amount: 6e6, probability: 100, division: 'US East', close_date: '2026-11-01' },
  { id: '4', stage: 'Closed Lost', amount: 2e6, probability: 0, division: 'US East', close_date: '2026-10-01' },
  { id: '5', stage: 'Closed Won', amount: 9e6, probability: 100, division: 'US East', close_date: '2025-01-01' },
  { id: '6', stage: 'Negotiation', amount: 1e6, probability: 80, division: 'US East', close_date: '2027-03-02', crew_project_id: 'p1' },
];

t('kpis: open / weighted / TCV / won in lookback / win rate', () => {
  const k = P.kpis(opps, TODAY);
  assert(k.openCount === 3 && k.openAmount === 15e6, 'open');
  assert(k.weightedAmount === 10e6 * .2 + 4e6 * .6 + 1e6 * .8, 'weighted ' + k.weightedAmount);
  assert(k.openTcv === 10e6 * 5 + 4e6 * 3 + 1e6 * 1, 'TCV (missing term counts as 1)');
  assert(k.wonCount === 1 && k.wonAmount === 6e6, 'old wins fall outside the lookback');
  assert(k.winRate === 50, 'won 1 / (won 1 + lost 1)');
});

t('filterByDivision + divisions ordered by open pipeline', () => {
  assert(P.filterByDivision(opps, 'all').length === 6 && P.filterByDivision(opps, 'US Central').length === 1);
  assert(P.divisions(opps).join() === 'US East,US Central');
});

t('byStage and byDivision split open pipeline by stage', () => {
  const s = P.byStage(opps, P.OPEN_STAGES);
  assert(s.find(x => x.stage === 'Proposal').weighted === 2.4e6 && s.find(x => x.stage === 'Prospecting').count === 0);
  const d = P.byDivision(opps);
  const east = d.find(x => x.division === 'US East');
  assert(east.total === 11e6 && east.stages['Qualification'] === 10e6 && east.count === 2, JSON.stringify(east));
});

t('closingByMonth buckets open deals by expected close month', () => {
  const m = P.closingByMonth(opps, TODAY, 4);
  assert(m.map(x => x.key).join() === '2026-12,2027-01,2027-02,2027-03');
  assert(m[0].amount === 4e6 && m[1].amount === 10e6 && m[3].weighted === 0.8e6);
});

t('dealsInFlight joins CREW projects, sorts by due date, flags live-in-Hub', () => {
  const projectsById = {
    p1: { id: 'p1', ies_stage: 3, due_date: '2027-01-30', solutions_lead_id: 'm1' },
    p2: { id: 'p2', ies_stage: 4, due_date: '2026-12-18', solutions_lead_id: 'm1', engineering_lead_id: 'm2' },
  };
  const membersById = { m1: { name: 'Jonah' }, m2: { name: 'Felix' } };
  const rows = P.dealsInFlight(opps, projectsById, membersById, { p2: 120 }, { p2: 40 }, TODAY);
  assert(rows.length === 2 && rows[0].opp.id === '2', 'sorted by due date');
  assert(rows[0].liveInHub && rows[0].dealId === 'deal-hw' && rows[0].hoursToDate === 120 && rows[0].hoursAhead === 40);
  assert(rows[0].daysToDue === 9 && rows[0].engineeringLead === 'Felix');
  assert(!rows[1].liveInHub && rows[1].hoursToDate === 0);
  assert(P.byIesStage(rows).join() === '0,0,1,1,0,0');
});

t('money formatting', () => {
  assert(P.money(12.6e6) === '$12.6M' && P.money(4e6) === '$4M' && P.money(850000) === '$850K' && P.money(1.2e9) === '$1.2B' && P.money(0) === '$0');
});

console.log(`\n\n${passed} passed, ${failed} failed`);
if (failed) { console.log(failures.join('\n')); process.exit(1); }
