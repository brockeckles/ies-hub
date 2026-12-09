// test-cm-rate-lock-parity.mjs — approving a scenario must not move its
// numbers (2026-12-09). approve_scenario snapshots each heuristic as
// COALESCE(override, catalog default); it never sees the model's own
// project columns. Before this fix the engine preferred the snapshot for
// EVERY key, so approval swapped model values for catalog defaults (labor
// escalation 4→3, volume growth 3→0, benefit load 30→35) and tagged every
// key 'snapshot', forcing OT/absence flat and disabling escalation
// schedules. Found by the 2026-12-08 rate-lock live test (Y1 labor
// $3.49M → $3.39M on approval).
//
// Run: node test-cm-rate-lock-parity.mjs

globalThis.window = globalThis.window || { location: { hostname: '', pathname: '/', search: '' } };
const { computeAll, invalidateComputeAll } = await import('./tools/cost-model/compute-all.js?v=20261209-c7');
const scenarios = await import('./tools/cost-model/calc.scenarios.js?v=20261209-c7');
const { HEARTHWOOD, runStandards } = await import('./run_offline_v2_standards.mjs');

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }

// Catalog defaults as seeded in supabase/migrations (ref_design_heuristics).
const CATALOG = { absence_allowance_pct: 12, annual_volume_growth_pct: 0, benefit_load_pct: 35, bonus_pct: 0,
  discount_rate_pct: 10, dpo_days: 30, dso_days: 30, equipment_escalation_pct: 3, facility_escalation_pct: 3,
  labor_escalation_pct: 3, labor_payable_days: 14, overtime_pct: 5, pre_go_live_months: 0, reinvest_rate_pct: 8,
  ramp_weeks_low: 2, ramp_weeks_med: 4, ramp_weeks_high: 8, shift_2_premium_pct: 10, shift_3_premium_pct: 15,
  target_margin_pct: 12, tax_rate_pct: 25, units_per_truck: 25000, dock_sf_per_door: 700, rack_honeycomb_pct: 20 };
const snapOf = (overrides = {}) => ({ heuristics: Object.entries(CATALOG).map(([key, d]) => ({
  key, default_value: d, override: overrides[key] ?? null, effective: overrides[key] ?? d })) });

const model = runStandards(HEARTHWOOD);
const MARKET = { peak_month_overtime_pct: [0.04,0.04,0.05,0.05,0.05,0.06,0.06,0.07,0.08,0.10,0.14,0.16],
  monthly_absence_pct: [0.10,0.10,0.10,0.10,0.11,0.12,0.13,0.12,0.11,0.10,0.10,0.11], temp_cost_premium_pct: 30 };
const run = (scenario, snaps, heuristicOverrides = {}) => {
  invalidateComputeAll();
  return computeAll({ model, refData: { facilityRates: [], utilityRates: [], periods: [] }, currentScenario: scenario,
    currentScenarioSnapshots: snaps, heuristicOverrides, whatIfTransient: null, currentMarketLaborProfile: MARKET });
};
const fig = (c) => ({ labor: c.summary.laborCost, cost: c.summary.totalCost, rev: c.summary.totalRevenue,
  y1lab: c.projections?.[0]?.labor, y5lab: c.projections?.[4]?.labor, npv: c.metrics?.npv });
const same = (a, b, tag) => { for (const k of Object.keys(a)) assert(Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 0.01, `${tag}: ${k} ${a[k]} → ${b[k]}`); };

t('approving with no overrides changes no numbers (model values beat catalog defaults)', () => {
  same(fig(run(null, null)), fig(run({ status: 'approved' }, snapOf())), 'no-override approval');
});

t('the model values that differ from catalog survive approval', () => {
  const h = run({ status: 'approved' }, snapOf()).calcHeur;
  assert(h.laborEscPct === 4, 'labor escalation ' + h.laborEscPct);
  assert(h.volGrowthPct === 3, 'volume growth ' + h.volGrowthPct);
  assert(h.benefitLoadPct === 30, 'benefit load ' + h.benefitLoadPct);
  assert((h.used.overtime_pct ?? 'default') !== 'snapshot', 'OT not forced flat');
});

t('an override frozen at approval still wins, even after the live override changes', () => {
  const approved = run({ status: 'approved' }, snapOf({ labor_escalation_pct: 6 }), { labor_escalation_pct: 9 });
  assert(approved.calcHeur.laborEscPct === 6, 'frozen override ' + approved.calcHeur.laborEscPct);
  assert(approved.calcHeur.used.labor_escalation_pct === 'snapshot');
  same(fig(run(null, null, { labor_escalation_pct: 6 })), fig(approved), 'override parity');
});

t('resolveCalcHeuristics: non-overridden snapshot keys fall through to project columns', () => {
  const h = scenarios.resolveCalcHeuristics({ status: 'approved' }, snapOf(), {}, { laborEscalation: 4, overtime: 7 }, null);
  assert(h.laborEscPct === 4 && h.overtimePct === 7, `${h.laborEscPct} / ${h.overtimePct}`);
  assert(h.source === 'snapshot', 'meta still reports an approved snapshot');
});

console.log(`\n\n${passed} passed, ${failed} failed`);
if (failed) { console.log(failures.join('\n')); process.exit(1); }
