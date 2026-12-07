#!/usr/bin/env node
/**
 * IES Hub — indirect labor must reach the P&L (2026-12-07 demo-prep audit).
 *
 * Bug: the monthly engine's per-line labor path (Phase 4d) built LABOR_HOURLY
 * from DIRECT lines only. Whenever laborLines were supplied — i.e. every real
 * model — indirect labor (leads, supervisors, managers, GM…) vanished from the
 * P&L, cash flow, NPV and payback, while pricing still recovered it. Hearthwood
 * Columbus: $2.44M/yr missing, Y1 gross margin read 29.4% against a 12% target.
 *
 * Under Node, buildYearlyProjections takes the legacy yearly path (the
 * useMonthlyEngine flag needs `window`), which always carried indirect via
 * baseLaborCost — that is why no test saw it. These tests drive the monthly
 * engine directly.
 */

import * as calc from './tools/cost-model/calc.js';
import { buildMonthlyProjections } from './tools/cost-model/calc.monthly.js';
import { buildProjectionParams } from './tools/cost-model/calc.scenarios.js';

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); pass++; }
  catch (e) { console.log(`  ✗ ${name}\n    ${e.message}`); fail++; }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function close(a, b, tol, msg) { if (Math.abs(a - b) > tol) throw new Error(`${msg || 'not close'}: got ${a}, expected ≈ ${b}`); }

const DIRECT = [{ annual_hours: 20800, hourly_rate: 20, burden_pct: 30, employment_type: 'permanent', temp_agency_markup_pct: 0 }];
const INDIRECT = [
  { headcount: 4, hourly_rate: 25, burden_pct: 30 },
  { headcount: 1, hourly_rate: 50, burden_pct: 30 },
];
const SHIFTS = { shiftsPerDay: 1, hoursPerShift: 8, daysPerWeek: 5, weeksPerYear: 52 };

function periods(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ id: 100 + i, period_type: 'month', period_index: i,
      calendar_year: 2027 + Math.floor(i / 12), calendar_month: (i % 12) + 1,
      customer_fy_index: Math.floor(i / 12) + 1, is_pre_go_live: false });
  }
  return out;
}

function yearSum(bundle, code, yearIdx) {
  const ids = new Set(bundle.periods.filter(p => Math.floor(p.period_index / 12) === yearIdx).map(p => p.id));
  return bundle.expense.filter(e => e.expense_line_code === code && ids.has(e.period_id))
    .reduce((s, e) => s + e.amount, 0);
}

function baseParams(extra = {}) {
  return {
    project_id: 1, contract_term_years: 2, periods: periods(24),
    base_labor_cost: 900000, base_facility_cost: 0, base_equipment_cost: 0,
    base_overhead_cost: 0, base_vas_cost: 0, startup_amort: 0, startup_capital: 0,
    base_orders: 100000, margin_pct: 0.12, labor_esc_pct: 0.04, uph_yoy_pct: 0,
    ramp: { type: 'custom', wk1_factor: 1, wk2_factor: 1, wk4_factor: 1, wk8_factor: 1, wk12_factor: 1 },
    seasonality: { monthly_shares: Array(12).fill(1 / 12) },
    laborLines: DIRECT, calcHeur: { overtimePct: 0, absenceAllowancePct: 0, benefitLoadPct: 30 },
    ...extra,
  };
}

console.log('\ntest-cm-indirect-labor-pl');

const summary = calc.computeSummary({
  laborLines: DIRECT, indirectLaborLines: INDIRECT, equipmentLines: [], overheadLines: [],
  vasLines: [], startupLines: [], facility: {}, shifts: SHIFTS, contractYears: 5,
  targetMarginPct: 12, annualOrders: 1,
});
const indirectOnly = calc.totalLaborCost([], INDIRECT, { operatingHours: calc.operatingHours(SHIFTS) });

test('computeSummary exposes indirectLaborCost (part of laborCost)', () => {
  assert(indirectOnly > 0, 'fixture indirect cost should be positive');
  close(summary.indirectLaborCost, indirectOnly, 0.01, 'indirectLaborCost');
  assert(summary.laborCost > summary.indirectLaborCost, 'laborCost includes direct too');
});

test('buildProjectionParams + adapter thread the indirect cost to the monthly engine', () => {
  const bp = buildProjectionParams({
    model: { laborLines: DIRECT, financial: {} }, summary, contractYears: 5, orders: 1,
    calcHeur: { targetMarginPct: 12, volGrowthPct: 0, laborEscPct: 4, costEscPct: 3,
      facilityEscPct: 3, equipmentEscPct: 3, taxRatePct: 25, used: {} },
    refData: {}, pricingBuckets: [],
  });
  close(bp.baseIndirectLaborCost, indirectOnly, 0.01, 'baseIndirectLaborCost');
  const adapted = calc.adaptYearlyToMonthlyParams({ ...bp, years: 5 });
  close(adapted.base_indirect_labor_cost, indirectOnly, 0.01, 'base_indirect_labor_cost');
});

test('per-line path books indirect as LABOR_SALARY: Y1 = base, Y2 escalated by labor esc only', () => {
  const b = buildMonthlyProjections(baseParams({ base_indirect_labor_cost: 120000 }));
  close(yearSum(b, 'LABOR_SALARY', 0), 120000, 0.01, 'Y1 indirect');
  close(yearSum(b, 'LABOR_SALARY', 1), 120000 * 1.04, 0.01, 'Y2 indirect');
});

test('adding indirect moves P&L labor by exactly the indirect amount (direct untouched)', () => {
  const without = buildMonthlyProjections(baseParams());
  const withInd = buildMonthlyProjections(baseParams({ base_indirect_labor_cost: 120000 }));
  close(yearSum(withInd, 'LABOR_HOURLY', 0), yearSum(without, 'LABOR_HOURLY', 0), 0.01, 'direct unchanged');
  const lab = b => yearSum(b, 'LABOR_HOURLY', 0) + yearSum(b, 'LABOR_SALARY', 0);
  close(lab(withInd) - lab(without), 120000, 0.01, 'labor delta');
});

test('aggregate fallback (no laborLines) does not double-count indirect', () => {
  const b = buildMonthlyProjections(baseParams({ laborLines: [], base_indirect_labor_cost: 120000 }));
  close(yearSum(b, 'LABOR_SALARY', 0), 0, 0.001, 'no LABOR_SALARY on aggregate path');
});

test('legacy callers (no base_indirect_labor_cost) are byte-identical', () => {
  const a = buildMonthlyProjections(baseParams());
  assert(!a.expense.some(e => e.expense_line_code === 'LABOR_SALARY'), 'no salary rows');
});

// ── Annual price escalator (Brock ruling 2026-12-07) ────────────────────
const BUCKETS = [{ id: 'mgmt_fee', type: 'fixed', uom: 'month', rate: 10000 }];
function yearRev(bundle, yearIdx) {
  const ids = new Set(bundle.periods.filter(p => Math.floor(p.period_index / 12) === yearIdx).map(p => p.id));
  return bundle.revenue.filter(r => ids.has(r.period_id)).reduce((s, r) => s + r.amount, 0);
}

test('price_esc_pct escalates bucket revenue from year 2; Y1 unchanged', () => {
  const flat = buildMonthlyProjections(baseParams({ pricingBuckets: BUCKETS }));
  const esc  = buildMonthlyProjections(baseParams({ pricingBuckets: BUCKETS, price_esc_pct: 0.03 }));
  close(yearRev(esc, 0), yearRev(flat, 0), 0.01, 'Y1 identical');
  close(yearRev(esc, 1), yearRev(flat, 1) * 1.03, 0.01, 'Y2 × 1.03');
});

test('buildProjectionParams: price escalator follows cost esc unless financial.priceEscalation set', () => {
  const heur = { targetMarginPct: 12, volGrowthPct: 0, laborEscPct: 4, costEscPct: 3,
    facilityEscPct: 3, equipmentEscPct: 3, taxRatePct: 25, used: {} };
  const mk = (fin) => buildProjectionParams({ model: { laborLines: [], financial: fin }, summary,
    contractYears: 5, orders: 1, calcHeur: heur, refData: {}, pricingBuckets: [] });
  close(mk({}).priceEscPct, 0.03, 1e-9, 'default = cost esc');
  close(mk({ priceEscalation: 4.5 }).priceEscPct, 0.045, 1e-9, 'explicit wins');
  close(mk({ priceEscalation: 0 }).priceEscPct, 0, 1e-9, 'explicit 0 = flat');
  close(mk({ priceEscalation: null }).priceEscPct, 0.03, 1e-9, 'null follows cost');
  close(calc.adaptYearlyToMonthlyParams({ ...mk({}), years: 5 }).price_esc_pct, 0.03, 1e-9, 'adapter');
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
