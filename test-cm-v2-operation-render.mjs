// test-cm-v2-operation-render.mjs — the COST v2 Operation page renders
// without a DOM (2026-12-09: moved out of ui.js into v2-operation.js, a pure
// render module — same pattern as v2-volumes.js). Smoke-renders the
// Hearthwood standards fixture and pins: support-role sizing words, equipment
// mapped to flow areas and scaled to the summary total, the drawer for both
// line kinds, and the toggles that read ui.js state through ctx.
//
// ?v= pins MUST match ui.js's import (feedback_test_cache_bust_match).
// Run: node test-cm-v2-operation-render.mjs

import * as V from './tools/cost-model/v2-operation.js?v=20261209-c6';
import * as calc from './tools/cost-model/calc.js?v=20261209-c5';
import * as stationOp from './tools/cost-model/station-operation.js?v=20261209-c3';
import { HEARTHWOOD, runStandards } from './run_offline_v2_standards.mjs';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }

const model = { ...runStandards(HEARTHWOOD), pricingBuckets: [{ id: 'mgmt', name: 'Management Fee' }] };
const lines = model.laborLines, indirects = model.indirectLaborLines;
const opHrs = calc.operatingHours(model.shifts), lc = model.laborCosting;
const REG = [
  { key: 'inbound', label: 'Inbound', displayMode: 'main', sortOrder: 0 },
  { key: 'storage', label: 'Storage', displayMode: 'main', sortOrder: 1 },
  { key: 'outbound', label: 'Outbound', displayMode: 'main', sortOrder: 2 },
  { key: 'returnsVas', label: 'Returns / VAS', displayMode: 'wide', sortOrder: 3 },
];
const AREA = ['inbound', 'storage', 'storage', 'outbound', 'outbound', 'outbound', 'outbound', 'returnsVas'];
const entries = lines.map((l, i) => ({ idx: i, areaKey: AREA[i], isIndirect: false, name: l.activity_name,
  hasStandard: false, uph: Number(l.base_uph) || 0, volume: Number(l.volume) || 0, fte: calc.fte(l, opHrs), cost: 10000 * (i + 1) }));
const agg = stationOp.aggregateAreas(entries, REG);
const summary = { equipmentCost: 500000, overheadCost: 250000 };
const ctx = (over = {}) => ({ model, opDrawer: null, driversOn: true, v2Pref: true, summary: () => summary,
  driverLinkPanel: () => '<!--LINK-->', driverStyles: () => '', driverEditor: (i) => '<!--ED' + i + '-->',
  laborDetailPane: () => '<!--PANE-->', ...over });
const face = (over) => V.renderOperationFace(ctx(over), { lines, indirects, opHrs, lc, entries, agg });

t('face renders factors, actions, flow band, both tables and the driver panel', () => {
  const html = face();
  for (const k of ['cmop-factors', 'Edit workforce', 'data-action="add-labor"', 'MOST-backed', 'Direct labor', '<!--LINK-->', 'Steady-state staffing'])
    assert(html.includes(k), 'missing ' + k);
  assert(!html.includes('<aside class="cmop-drawer"'), 'no drawer when nothing selected');
});

t('drivers toggle label follows ctx.driversOn', () => {
  assert(face({ driversOn: true }).includes('Turn off volume drivers'));
  assert(face({ driversOn: false }).includes('Turn on volume drivers'));
});

t('a broken summary thunk still renders (canvas extras dropped, not thrown)', () => {
  const html = face({ summary: () => { throw new Error('boom'); } });
  assert(html.includes('cmop-factors'));
});

t('support-role sizing words come from the generator heuristic', () => {
  assert(V.indirectBasis({ _heuristic: { code: 'indirect.team_lead.span', value: 15 } }) === '1 per 15 direct FTE');
  assert(V.indirectBasis({ _heuristic: { code: 'indirect.customer_service.per_500k_orders', value: 500000 } }) === '1 per 500K orders');
  assert(V.indirectBasis({ _heuristic: { code: 'indirect.maintenance.per_100k_sqft', value: 1500000 } }) === '1 per 1.5M SF');
  assert(V.indirectBasis({ role_name: 'Receiving / Shipping Clerk' }) === '1 per shift');
  assert(V.indirectBasis({ _heuristic: { label: 'GM (site > 100K SF)' } }) === 'GM');
  assert(V.indirectBasis({}) === 'set by designer');
  assert(indirects.every(l => typeof V.indirectBasis(l) === 'string'), 'every Hearthwood role has a basis');
});

t('equipment maps to flow areas by name and scales to the summary total', () => {
  assert(V.equipmentArea({ equipment_name: 'Reach Truck' }) === 'storage');
  assert(V.equipmentArea({ equipment_name: 'Dock Leveler' }) === 'inbound');
  assert(V.equipmentArea({ equipment_name: 'Returns bench' }) === 'returnsVas');
  assert(V.equipmentArea({ equipment_name: 'Order Picker' }) === 'outbound');
  assert(V.equipmentArea({ equipment_name: 'Security cameras' }) === 'site');
  const eq = V.equipmentByArea(model.equipmentLines, summary.equipmentCost);
  const tot = Object.values(eq).reduce((a, e) => a + e.cost, 0);
  assert(model.equipmentLines.length > 0, 'fixture has equipment');
  assert(Math.abs(tot - summary.equipmentCost) < 0.01, 'areas sum to the summary equipment cost, got ' + tot);
  const ex = V.canvasExtras(model, summary);
  assert(ex.site.overhead === 250000, 'site overhead from summary');
});

t('direct drawer delegates to ui-owned editor + detail pane', () => {
  const html = face({ opDrawer: { kind: 'direct', idx: 3 } });
  assert(html.includes('cmop-split--open') && html.includes('<!--ED3-->') && html.includes('<!--PANE-->'));
  assert(html.includes(lines[3].activity_name), 'line name in header');
});

t('indirect drawer binds role fields; v2Pref switches sizing note vs classic hint', () => {
  const v2 = V.renderDrawer(ctx({ opDrawer: { kind: 'indirect', idx: 0 } }), lines, indirects, opHrs, lc);
  assert(v2.includes('data-array="indirectLaborLines" data-idx="0" data-field="headcount"'), 'headcount bound');
  assert(v2.includes('Management Fee') && v2.includes('Sized by:') && v2.includes('data-action="delete-indirect"'));
  const classic = V.renderDrawer(ctx({ opDrawer: { kind: 'indirect', idx: 0 }, v2Pref: false }), lines, indirects, opHrs, lc);
  assert(classic.includes('Table view → Indirect') && !classic.includes('Sized by:'));
});

t('role names are escaped', () => {
  const m2 = { ...model, indirectLaborLines: [{ role_name: '<img src=x onerror=1>', headcount: 1 }] };
  const html = V.renderDrawer(ctx({ model: m2, opDrawer: { kind: 'indirect', idx: 0 } }), lines, m2.indirectLaborLines, opHrs, lc);
  assert(!html.includes('<img src=x'), 'unescaped role name');
});

console.log(`\n\n${passed} passed, ${failed} failed`);
if (failed) { console.log(failures.join('\n')); process.exit(1); }
