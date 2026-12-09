// test-crew-calc.mjs — CREW resourcing engine (2026-12-09, DOS port).
// Pins the DOS behaviors the Hub must keep: Monday weeks, Actual + 4 forecast
// columns, project visibility (leads, members, Admin for all), duplicate-safe
// edits, <40 h actual / 0 h forecast warnings, utilization + manager roll-up.
//
// ?v= pin MUST match ui.js's import (feedback_test_cache_bust_match).
// Run: node test-crew-calc.mjs

import * as C from './hub/crew/calc.js?v=20261209-q5';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }

const members = [
  { id: 'lead', name: 'Lead', manager_id: null, is_leader: true, team: 'Solutions', employment_status: 'Active', weekly_capacity: 40 },
  { id: 'a', name: 'Ann', manager_id: 'lead', is_leader: false, team: 'Solutions', employment_status: 'Active', weekly_capacity: 40 },
  { id: 'b', name: 'Ben', manager_id: 'lead', is_leader: false, team: 'Engineering', employment_status: 'Contractor', weekly_capacity: 40 },
  { id: 'x', name: 'Gone', manager_id: 'lead', is_leader: false, team: 'Solutions', employment_status: 'Inactive', weekly_capacity: 40 },
];
const projects = [
  { id: 'p1', name: 'Zeta pursuit', attribute: 'Pursuit', ies_status: 'Active', solutions_lead_id: 'a' },
  { id: 'p2', name: 'Alpha pursuit', attribute: 'Pursuit', ies_status: 'Active' },
  { id: 'p3', name: 'Billable study', attribute: 'Billable', ies_status: 'Active', engineering_lead_id: 'b' },
  { id: 'p4', name: 'Lost one', attribute: 'Pursuit', ies_status: 'Lost', solutions_lead_id: 'a' },
  { id: 'adm', name: 'PTO', attribute: 'Admin', ies_status: 'Active' },
];
const memberships = [{ project_id: 'p2', member_id: 'a' }, { project_id: 'p3', member_id: 'a' }];

t('mondayOf / addWeeks / planningWeeks', () => {
  assert(C.mondayOf('2026-12-09') === '2026-12-07');
  assert(C.mondayOf('2026-12-13') === '2026-12-07', 'Sunday belongs to the preceding Monday');
  assert(C.mondayOf('2026-12-07') === '2026-12-07');
  assert(C.addWeeks('2026-12-28', 1) === '2027-01-04', 'crosses year end');
  const cols = C.planningWeeks('2026-12-07');
  assert(cols.length === 5 && cols[0].category === 'Actual' && cols[4].week === '2027-01-04' && cols[4].category === 'Forecast');
});

t('rollingWeeks: 5 past actuals, current actual, 4 forecasts', () => {
  const w = C.rollingWeeks('2026-12-09', 5, 4);
  assert(w.length === 10 && w[5].current && w[5].week === '2026-12-07');
  assert(w.filter(x => x.category === 'Forecast').length === 4 && w[0].week === '2026-11-02');
});

t('visibleProjects: lead, engineering lead, member, Admin for all; closed hidden; grouped + sorted', () => {
  const g = C.visibleProjects(projects, memberships, 'a');
  assert(g.map(x => x.attribute).join() === 'Pursuit,Billable,Admin', g.map(x => x.attribute).join());
  assert(g[0].projects.map(p => p.id).join() === 'p2,p1', 'alpha-sorted, Lost hidden');
  const b = C.visibleProjects(projects, memberships, 'b');
  assert(b.map(x => x.attribute).join() === 'Billable,Admin', 'engineering lead sees the billable; everyone sees Admin');
});

t('applyEdit is an idempotent upsert on the unique key', () => {
  const e = { member_id: 'a', project_id: 'p1', week_start: '2026-12-07', category: 'Actual', hours: 8 };
  let rows = C.applyEdit([], e);
  rows = C.applyEdit(rows, { ...e, hours: 12 });
  assert(rows.length === 1 && rows[0].hours === 12, 'second edit replaces, never duplicates');
  rows = C.applyEdit(rows, { ...e, category: 'Forecast', hours: 5 });
  assert(rows.length === 2, 'forecast is a separate cell');
});

t('cleanHours: blank → 0, half-hour steps, capped at 80, negatives rejected', () => {
  assert(C.cleanHours('') === 0 && C.cleanHours('7.3') === 7.5 && C.cleanHours('99') === 80);
  assert(C.cleanHours('-1') === null && C.cleanHours('abc') === null);
});

t('planningWarnings: actual under 40 and zero-forecast weeks flagged', () => {
  const rows = [
    { member_id: 'a', project_id: 'p1', week_start: '2026-12-07', category: 'Actual', hours: 30 },
    { member_id: 'a', project_id: 'adm', week_start: '2026-12-07', category: 'Actual', hours: 4 },
    { member_id: 'a', project_id: 'p1', week_start: '2026-12-14', category: 'Forecast', hours: 20 },
  ];
  const w = C.planningWarnings(C.indexHours(rows), 'a', C.planningWeeks('2026-12-07'));
  assert(w.actualShort && w.byWeek['2026-12-07'].hours === 34);
  assert(w.forecastZero.length === 3 && !w.forecastZero.includes('2026-12-14'));
  const ok = C.planningWarnings(C.indexHours([{ ...rows[0], hours: 40 }]), 'a', [C.planningWeeks('2026-12-07')[0]]);
  assert(!ok.actualShort, '40 h is enough');
});

t('managerTree: depth-first, leaders first, inactive dropped, contractors optional', () => {
  const tree = C.managerTree(members);
  assert(tree.map(m => m.id + m.depth).join() === 'lead0,a1,b1', tree.map(m => m.id + m.depth).join());
  assert(C.managerTree(members, { includeContractors: false }).every(m => m.id !== 'b'));
});

t('utilizationMatrix + teamTrend: pct of capacity; project utilization = project ÷ time worked', () => {
  const weeks = [{ week: '2026-12-07', category: 'Actual' }];
  const rows = [
    { member_id: 'a', project_id: 'p1', week_start: '2026-12-07', category: 'Actual', hours: 36 },
    { member_id: 'a', project_id: 'adm', week_start: '2026-12-07', category: 'Actual', hours: 8 },
  ];
  const byId = Object.fromEntries(projects.map(p => [p.id, p]));
  const [row] = C.utilizationMatrix([members[1]], rows, weeks, byId);
  assert(Math.round(row.cells[0].pct) === 110 && Math.round(row.cells[0].projectPct) === 100 && row.cells[0].worked === 36 && row.cells[0].available === 32 && row.cells[0].band === 'stretched');
  const tr = C.teamTrend(members, rows, weeks, byId, { team: 'Solutions' });  // lead excluded by default
  assert(tr[0].headcount === 1 && tr[0].capacity === 40 && Math.round(tr[0].pct) === 110 && tr[0].reported === 1, JSON.stringify(tr[0]));
  const all = C.teamTrend(members, rows, weeks, byId, { team: 'Solutions', includeLeaders: true });
  assert(all[0].headcount === 2 && all[0].capacity === 80 && Math.round(all[0].pct) === 55, JSON.stringify(all[0]));
});

t('utilBand thresholds', () => {
  assert(C.utilBand(79) === 'low' && C.utilBand(80) === 'target' && C.utilBand(105) === 'target');
  assert(C.utilBand(110) === 'stretched' && C.utilBand(116) === 'over' && C.utilBand(null) === 'none');
});

t('projectActuals / projectForecast', () => {
  const rows = [
    { member_id: 'a', project_id: 'p1', week_start: '2026-11-30', category: 'Actual', hours: 10 },
    { member_id: 'b', project_id: 'p1', week_start: '2026-12-07', category: 'Actual', hours: 5 },
    { member_id: 'a', project_id: 'p1', week_start: '2026-12-14', category: 'Actual', hours: 99 },
    { member_id: 'a', project_id: 'p1', week_start: '2026-12-14', category: 'Forecast', hours: 7 },
  ];
  assert(C.projectActuals(rows, { through: '2026-12-07' }).p1 === 15);
  assert(C.projectForecast(rows, new Set(['2026-12-14'])).p1 === 7);
});

t('teamTrend: partial-week rate, time off, sub-team outlook', () => {
  const ms = [
    { id: 'a', team: 'Solutions', sols_team: 'Strategic', employment_status: 'Active', weekly_capacity: 40 },
    { id: 'b', team: 'Solutions', sols_team: 'Strategic', employment_status: 'Active', weekly_capacity: 40 },
    { id: 'c', team: 'Engineering', employment_status: 'Active', weekly_capacity: 40 },
  ];
  const ps = [{ id: 'p', attribute: 'Pursuit', name: 'X' }, { id: 'hol', attribute: 'Admin', name: 'Holiday' }];
  const byId = Object.fromEntries(ps.map(p => [p.id, p]));
  const weeks = [{ week: '2026-12-07', category: 'Actual', current: true }, { week: '2026-12-14', category: 'Forecast' }];
  const rows = [
    { member_id: 'a', project_id: 'p', week_start: '2026-12-07', category: 'Actual', hours: 32 },
    { member_id: 'a', project_id: 'hol', week_start: '2026-12-07', category: 'Actual', hours: 8 },
    { member_id: 'c', project_id: 'p', week_start: '2026-12-14', category: 'Forecast', hours: 44 },
  ];
  const [w0] = C.teamTrend(ms, rows, weeks, byId);
  assert(w0.reported === 1 && Math.round(w0.reportedPct) === 100 && Math.round(w0.reportedProjectPct) === 100 && Math.round(w0.projectPct) === 100, JSON.stringify(w0));  // holiday is not time worked
  assert(w0.timeOff === 8 && Math.round(w0.pct) === 33);
  const out = C.subTeamOutlook(ms, rows, weeks, byId);
  // No forecast hours for a/b: nothing worked, so nothing available (available is on the time-worked basis).
  assert(out.length === 2 && out[0].group === 'Solutions · Strategic' && out[0].pct === 0 && out[0].projectPct === 0 && out[0].openHours === 0, JSON.stringify(out[0]));
  assert(out[1].group === 'Engineering' && Math.round(out[1].pct) === 110 && Math.round(out[1].projectPct) === 100 && out[1].over && out[1].openHours === 0, JSON.stringify(out));
});

t('available hours: time-worked basis, leads excluded, sub-teams add up to whoHasRoom', () => {
  const ms = [
    { id: 'a', team: 'Solutions', sols_team: 'Strategic', employment_status: 'Active', weekly_capacity: 40 },
    { id: 'L', team: 'Solutions', sols_team: 'Strategic', employment_status: 'Active', weekly_capacity: 40, is_leader: true },
  ];
  const byId = { p: { id: 'p', attribute: 'Pursuit', name: 'X' }, adm: { id: 'adm', attribute: 'Admin', name: 'Administrative' } };
  const weeks = [{ week: '2026-12-14', category: 'Forecast' }];
  const rows = [
    { member_id: 'a', project_id: 'p', week_start: '2026-12-14', category: 'Forecast', hours: 30 },
    { member_id: 'a', project_id: 'adm', week_start: '2026-12-14', category: 'Forecast', hours: 10 },
    { member_id: 'L', project_id: 'adm', week_start: '2026-12-14', category: 'Forecast', hours: 40 },
  ];
  const [o] = C.subTeamOutlook(ms, rows, weeks, byId);
  const who = C.whoHasRoom(ms, rows, weeks, byId, { n: 99 }).reduce((s, r) => s + r.openHours, 0);
  assert(o.openHours === 2 && who === 2 && o.projectPct === 75 && o.people === 1, JSON.stringify({ o, who }));  // 80% × 40 − 30; lead not counted
});

t('available hours are never shown for someone over the ceiling (the 82% / 6 h bug)', () => {
  // Ivy's shape: under-forecast weeks (36 h) at 81–85% project time used to show hours of room.
  const ms = [{ id: 'i', team: 'Engineering', employment_status: 'Active', weekly_capacity: 40 }];
  const byId = { p: { id: 'p', attribute: 'Pursuit', name: 'X' }, adm: { id: 'adm', attribute: 'Admin', name: 'Administrative' } };
  const weeks = [{ week: '2026-12-14', category: 'Forecast' }, { week: '2026-12-21', category: 'Forecast' }];
  const rows = [
    { member_id: 'i', project_id: 'p', week_start: '2026-12-14', category: 'Forecast', hours: 29 },
    { member_id: 'i', project_id: 'adm', week_start: '2026-12-14', category: 'Forecast', hours: 7 },
    { member_id: 'i', project_id: 'p', week_start: '2026-12-21', category: 'Forecast', hours: 33 },
    { member_id: 'i', project_id: 'adm', week_start: '2026-12-21', category: 'Forecast', hours: 6 },
  ];
  const [r] = C.whoHasRoom(ms, rows, weeks, byId);
  assert(r.pct > 80 && r.openHours === 0, JSON.stringify({ pct: r.pct, open: r.openHours }));
  assert(C.availableHours(30, 40) === 2 && C.availableHours(33, 40) === 0 && C.availableHours(0, 0) === 0);
});

t('project ceiling: 80% of time worked, room under it', () => {
  assert(C.PROJECT_CEILING === 80 && C.projectUtil(32, 40) === 80 && C.projectUtil(5, 0) === null);
  assert(C.roomUnderCeiling(20, 40) === 12 && C.roomUnderCeiling(40, 40) === 0);
});

t('project updates: latest, status, validation, upsert', () => {
  const us = [
    { project_id: 'p', week_start: '2026-11-30', updates: 'a', next_steps: 'b' },
    { project_id: 'p', week_start: '2026-12-07', no_change: true },
    { project_id: 'q', week_start: '2026-11-23', updates: 'x' },
  ];
  const L = C.latestUpdates(us);
  assert(L.p.week_start === '2026-12-07' && L.q.week_start === '2026-11-23' && !L.r);
  assert(C.updateStatus(us, 'p', '2026-12-07') === 'done' && C.updateStatus(us, 'q', '2026-12-07') === 'missing');
  assert(C.updateError({ updates: ' ', next_steps: '' }) && !C.updateError({ no_change: true }) && !C.updateError({ next_steps: 'go' }));
  const u2 = C.applyUpdate(us, { project_id: 'q', week_start: '2026-11-23', updates: 'y' });
  assert(u2.length === 3 && C.updateFor(u2, 'q', '2026-11-23').updates === 'y');
});

console.log(`\n\n${passed} passed, ${failed} failed`);
if (failed) { console.log(failures.join('\n')); process.exit(1); }
