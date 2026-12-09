// House-standard generator calibration (2026-12-08, COST v2 review).
//
// The four auto-generators are COST v2's "answer first" standards. On the
// Hearthwood Columbus fixture they produced 36 indirect staff (31% of
// headcount), $5.3M overhead (57% of a $9.2M deal) and $1.0M start-up.
// These tests pin the calibrated outputs to COST's OWN benchmark checks so
// the standards can never again fail the tool's checks on a typical deal:
// indirect 15–25% of headcount, overhead 8–15% of cost.
import * as calc from './tools/cost-model/calc.js?v=20261208-v6b';
import { HEARTHWOOD, runStandards } from './run_offline_v2_standards.mjs';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }

const m = runStandards(HEARTHWOOD);
const opHrs = calc.operatingHours(HEARTHWOOD.shifts);
const direct = HEARTHWOOD.laborLines.reduce((a, l) => a + l.annual_hours / opHrs, 0);
const indirect = m.indirectLaborLines.reduce((a, l) => a + (l.headcount || 0), 0);
const DEAL_COST = 7.4e6; // Hearthwood Columbus Y1 total cost after the 2026-12-08 returns re-size (was 9.2M)

t('indirect staff lands inside COST\'s own 15–25% band', () => {
  const share = indirect / (direct + indirect) * 100;
  assert(share >= 15 && share <= 25, `indirect share ${share.toFixed(1)}% (${indirect} HC)`);
});

t('no indirect Returns Processor when a direct returns line exists', () => {
  assert(!m.indirectLaborLines.some(l => l.role_name === 'Returns Processor'), 'double-counted returns work');
  const noDirect = runStandards({ ...HEARTHWOOD, laborLines: HEARTHWOOD.laborLines.filter(l => !/return/i.test(l.activity_name)) });
  assert(noDirect.indirectLaborLines.some(l => l.role_name === 'Returns Processor'), 'still generated when no direct line covers returns');
});

t('one operations manager at ~80 direct FTE (round, not ceil)', () => {
  const om = m.indirectLaborLines.find(l => l.role_name === 'Operations Manager');
  assert(om && om.headcount === 1, `got ${om?.headcount}`);
});

t('overhead lands inside COST\'s own 8–15% band', () => {
  const oh = calc.totalOverheadCost(m.overheadLines);
  const share = oh / DEAL_COST * 100;
  assert(share >= 8 && share <= 15, `overhead $${Math.round(oh)} = ${share.toFixed(1)}%`);
});

t('workers comp is not in overhead (it rides the labor benefit load)', () => {
  assert(!m.overheadLines.some(l => /workers comp/i.test(l.category)), 'double count');
});

t('supplies scale with orders, not units', () => {
  const sup = m.overheadLines.find(l => /supplies/i.test(l.category));
  assert(sup && sup.annual_cost === 2000000 * 0.10, `got ${sup?.annual_cost}`);
});

t('no LED lighting start-up line when a landlord TI allowance is set', () => {
  assert(!m.startupLines.some(l => /LED/i.test(l.description)), 'LED double-counted against TI');
  const noTi = runStandards({ ...HEARTHWOOD, facility: { ...HEARTHWOOD.facility, tiAllowancePsf: 0 } });
  assert(noTi.startupLines.some(l => /LED/i.test(l.description)), 'LED still generated without a TI allowance');
});

console.log('\n');
if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(f); }
console.log(`test-cm-standards-calibration: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
