// test-hub-page.mjs — shared hub chrome (2026-12-09 end-to-end review):
// pageHeader / kpiBand / segmented render (no DOM), count-up formatting,
// PULSE signals + closing-soon + month labels + in-design count, and CREW
// whoHasRoom. Run: node test-hub-page.mjs
import * as HP from './shared/hub-page.js?v=20261209-q1';
import * as P from './hub/pulse/calc.js?v=20261209-q5';
import * as C from './hub/crew/calc.js?v=20261209-q5';

let passed = 0, failed = 0; const failures = [];
const t = (n, f) => { try { f(); passed++; process.stdout.write('.'); } catch (e) { failed++; failures.push('✗ ' + n + '\n    ' + e.message); process.stdout.write('F'); } };
const assert = (c, m = 'assertion failed') => { if (!c) throw new Error(m); };

t('pageHeader: kicker, escaped title, live dot, right slot', () => {
  const s = HP.pageHeader({ kicker: 'Team', title: 'CREW <x>', sub: 'Hi', right: '<b>R</b>', live: true });
  assert(s.includes('hp-kicker') && s.includes('CREW &lt;x&gt;') && s.includes('hp-dot is-live') && s.includes('<b>R</b>'));
  assert(!HP.pageHeader({ title: 'X' }).includes('hp-head-r'), 'no right slot when empty');
});
t('kpiBand: ≤7 cells, count attrs, accent, link', () => {
  const items = Array.from({ length: 9 }, (_, i) => ({ label: 'L' + i, value: String(i), count: i, fmt: 'int' }));
  const s = HP.kpiBand(items);
  assert((s.match(/class="hp-kpi[ "]/g) || []).length === 7, 'capped at 7');
  assert(s.includes('repeat(7,') && s.includes('data-count="3"'));
  const s2 = HP.kpiBand([{ label: 'A', value: '1', accent: true, href: '#crew' }]);
  assert(s2.includes('is-acc') && s2.includes('<a class') && s2.includes('href="#crew"'));
  assert(HP.kpiBand([]) === '');
});
t('segmented: one active, attr wiring, counts', () => {
  const s = HP.segmented([{ key: 'a', label: 'A', count: 3 }, { key: 'b', label: 'B' }], { attr: 'data-x', active: 'b' });
  assert((s.match(/is-on/g) || []).length === 1 && s.includes('data-x="a"') && s.includes('hp-seg-n'));
});
t('fmtCount matches final formats', () => {
  assert(HP.fmtCount(359e6, 'money') === '$359M' && HP.fmtCount(1.6e9, 'money') === '$1.6B');
  assert(HP.fmtCount(63.4, 'pct') === '63%' && HP.fmtCount(1941, 'int') === '1,941');
});
t('animateIn / bindTips are no-ops without a DOM', () => { HP.animateIn(null); HP.bindTips(null); });

t('monthLabel: apostrophe year, never a day', () => {
  assert(P.closingByMonth([], '2026-12-09', 2).map(m => m.label).join('|') === "Dec '26|Jan '27");
});
const opps = [
  { id: 'a', name: 'Big — One', stage: 'Proposal', amount: 9e6, probability: 60, close_date: '2027-01-10', crew_project_id: 'p1' },
  { id: 'b', name: 'Small — Two', stage: 'Qualification', amount: 2e6, probability: 20, close_date: '2026-12-20' },
  { id: 'c', name: 'Far — Three', stage: 'Negotiation', amount: 20e6, probability: 80, close_date: '2027-06-01', crew_project_id: 'p2' },
  { id: 'd', name: 'Won', stage: 'Closed Won', amount: 5e6, close_date: '2026-11-01', crew_project_id: 'p3' },
];
t('closingSoon: open, within window, largest first', () => {
  const r = P.closingSoon(opps, '2026-12-09', { days: 90 });
  assert(r.length === 2 && r[0].opp.id === 'a' && r[1].daysToClose === 11);
});
t('countInDesign: open with an IES project only', () => assert(P.countInDesign(opps) === 2));
t('signals: due soon, capacity, updates, live — ordered, ≤4, linked', () => {
  const flight = [
    { opp: { name: 'Hearthwood Home — FC' }, daysToDue: 9, hoursAhead: 40, update: { week_start: '2026-12-07' }, liveInHub: true, dealId: 'D1' },
    { opp: { name: 'Ridgeline — MRO' }, daysToDue: 30, hoursAhead: 0, update: { week_start: '2026-11-30' }, liveInHub: false },
    { opp: { name: 'Nope — X' }, daysToDue: 60, hoursAhead: 10, update: null, liveInHub: false },
  ];
  const outlook = [{ group: 'Engineering', pct: 90, projectPct: 70, openHours: 96 }, { group: 'Solutions · Strategic', pct: 103, projectPct: 86, openHours: 0 }];
  const s = P.signals({ flight, outlook, currentWeek: '2026-12-07' });
  assert(s.map(x => x.key).join(',') === 'due,capacity,updates,live', s.map(x => x.key).join(','));
  assert(s[0].value === '1' && s[0].detail.includes('Hearthwood Home') && s[0].tone === 'alert');
  assert(s[1].title.includes('Solutions · Strategic is over-utilized') && s[1].value === '86%' && s[1].detail.includes('Engineering has 96 h available under 80%'));
  assert(s[2].value === '2' && s[2].detail.includes('1 also have no forecast'));
  assert(s[3].href === '#deals?deal=D1' && s[3].dealId === 'D1');
  assert(P.signals({}).length === 0, 'empty inputs → no signals');
  const allOver = P.signals({ flight: [], outlook: [{ group: 'Engineering', projectPct: 82, openHours: 117 }, { group: 'Solutions · Direct', projectPct: 81, openHours: 40 }] });
  assert(allOver[0].title === 'Engineering is over-utilized' && allOver[0].detail === '2 of 2 sub-teams over 80%, next 4 weeks', 'no "room" claim from an over-ceiling team');
});

t('demandVsCapacity: weighted demand vs project utilization, over flag', () => {
  const r = P.demandVsCapacity([{ weighted: 5e6, count: 2 }, { weighted: 1e6, count: 1 }], { utilNow: 84, utilForecast: 81 });
  assert(r.weighted === 6e6 && r.count === 3 && r.over && r.headline === 'Demand is outrunning design capacity');
  assert(r.detail.includes('$6M weighted across 3 deals') && r.detail.includes('84% project time, above the 80% ceiling') && r.detail.includes('81% forecast'));
  const ok = P.demandVsCapacity([{ weighted: 1e6, count: 1 }], { utilNow: 72, utilForecast: 70 });
  assert(!ok.over && !ok.detail.includes('ceiling') && ok.detail.includes('next 1 month.'));
});
t('whoHasRoom: hours available under the 80% ceiling, leaders out, ranked, pursuits counted', () => {
  const members = [
    { id: 'm1', name: 'A', team: 'Solutions', weekly_capacity: 40 },
    { id: 'm2', name: 'B', team: 'Engineering', weekly_capacity: 40 },
    { id: 'm3', name: 'Lead', team: 'Solutions', is_leader: true, weekly_capacity: 40 },
    { id: 'm4', name: 'Full', team: 'Solutions', weekly_capacity: 40 },
  ];
  const weeks = C.rollingWeeks('2026-12-09', 1, 2);
  const fw = weeks.filter(w => w.category === 'Forecast').map(w => w.week);
  const rows = [];
  // Every designer logs a 40 h week: project hours + admin.
  const add = (m, h) => fw.forEach(w => { rows.push({ member_id: m, project_id: 'p1', week_start: w, category: 'Forecast', hours: h }); if (h < 40) rows.push({ member_id: m, project_id: 'adm', week_start: w, category: 'Forecast', hours: 40 - h }); });
  add('m1', 30); add('m2', 20); add('m3', 0); add('m4', 40);
  const projects = { p1: { id: 'p1', attribute: 'Pursuit', ies_status: 'Active', solutions_lead_id: 'm1' }, adm: { id: 'adm', attribute: 'Admin', name: 'Administrative' } };
  const r = C.whoHasRoom(members, rows, weeks, projects, { memberships: [{ project_id: 'p1', member_id: 'm2' }] });
  // m4 at 100% stays in the list (closest-to-ceiling ranking), with 0 h.
  assert(r.map(x => x.member.id).join(',') === 'm2,m1,m4', r.map(x => x.member.id).join(','));
  assert(r[0].openHours === 24 && r[1].openHours === 4 && r[2].openHours === 0 && Math.round(r[0].pct) === 50 && r[0].pursuits === 1 && r[1].pursuits === 1);
  assert(C.whoHasRoom(members, rows, weeks, projects, { team: 'Engineering' }).length === 1);
  assert(C.whoHasRoom(members, rows, [], projects).length === 0);
});

console.log(`\n\n${passed} passed, ${failed} failed`);
if (failed) { console.log(failures.join('\n')); process.exit(1); }
