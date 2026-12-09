// No-DOM render test for hub/crew/charts.js (string output only).
import * as C from './hub/crew/calc.js';
import * as K from './hub/crew/charts.js';
let passed = 0, failed = 0; const failures = [];
const t = (n, f) => { try { f(); passed++; process.stdout.write('.'); } catch (e) { failed++; failures.push(n + ': ' + e.message); process.stdout.write('F'); } };
const assert = (c, m) => { if (!c) throw new Error(m || 'assert'); };
const trend = [-2, -1, 0, 1, 2].map(o => ({ week: C.addWeeks('2026-12-07', o), offset: o, category: o <= 0 ? 'Actual' : 'Forecast', current: o === 0,
  pct: 95, projectPct: o === -2 ? 85 : 75, reportedPct: 98, reportedProjectPct: 80, hours: 760, projectHours: 600, capacity: 800, timeOff: o === -1 ? 160 : 0, timeOffPct: o === -1 ? 20 : 0, reported: o === 0 ? 12 : 20, headcount: 20 }));
t('utilChart: lines, forecast dash, band, holiday note, hit targets', () => {
  const s = K.utilChart(trend, { id: 'x' });
  assert(s.includes('ut-l--proj') && s.includes('ut-dash') && s.includes('80% project ceiling') && s.includes('ut-ceil'));
  assert(s.includes('>Holiday<') && s.includes('>This week<') && (s.match(/class="ut-hit"/g) || []).length === 5);
  assert(s.includes('ut-pt--partial'), 'partial current week marked');
  assert((s.match(/ut-pt--over/g) || []).length === 1, 'one week over the ceiling turns orange');
  assert(!/NaN|undefined/.test(s), 'no NaN/undefined');
});
t('utilChart: empty', () => assert(K.utilChart([], { id: 'y' }).includes('No hours yet')));
t('loadCell tones', () => {
  assert(K.loadCell(81).includes('t-over') && K.loadCell(79).includes('t-ok'), 'project mode: over the 80% ceiling');
  assert(K.loadCell(120, { mode: 'all' }).includes('t-over') && K.loadCell(70, { mode: 'all' }).includes('t-under') && K.loadCell(95, { mode: 'all' }).includes('t-ok'));
  assert(K.loadCell(0, { missing: true }).includes('is-missing'));
});
t('sparkline + outlook render', () => {
  assert(K.sparkline(trend).startsWith('<svg'));
  const o = K.outlook([{ group: 'Engineering', people: 4, pct: 110, projectPct: 90, openHours: 0 }]);
  assert(o.includes('Engineering') && o.includes('t-over'));
});
console.log(`\n\n${passed} passed, ${failed} failed`);
if (failed) { console.log(failures.join('\n')); process.exit(1); }
