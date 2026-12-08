/**
 * IES Hub v3 — Cost Model Phase 1 Monthly Calc Engine
 *
 * Pure functions only. No DOM, no Supabase, no browser globals.
 * Persistence helpers (persistMonthlyFacts / fetchMonthlyProjections) live
 * in api.js — see that file for I/O hooks.
 *
 * Acceptance criteria (from /sessions/.../mnt/cm/Phase 1 Design.docx):
 *   1. Sum of monthly revenue × 12 reconciles to annual revenue ± 0.5%
 *   2. Cumulative_cash_flow first becomes positive within ± 1 month of the
 *      annual-calc payback
 *   3. Pre-go-live months have zero revenue, zero labor, positive opex
 *   4. delta_ar ≈ DSO/30 × period-1 revenue in month 0; delta_ar trends to
 *      ~0 in steady state
 *   5. Tax = max(0, ebit × tax_rate_pct/100) — uses project rate, not
 *      hardcoded 25%
 *
 * Phase 4d: when laborLines + calcHeur are supplied, per-period labor cost
 * is summed from per-line monthlyEffectiveHours × fully-loaded rate,
 * honoring Phase 4b per-line monthly OT/absence profiles and Phase 4c
 * market-profile fallbacks. When laborLines is empty the engine falls back
 * to the Phase 1 aggregate-times-seasonalShare shape for backward compat.
 *
 * @module tools/cost-model/calc.monthly
 */

import { monthlyEffectiveHours, permMixFracForLine, tempMarkupFracForLine, blendLoadedRate, dealTempMarkupPct } from './calc.scenarios.js?v=20261208-v5t';

// ============================================================
// LABOR BUILD-UP HELPERS (inlined from calc.js to avoid cache-bust
// import cycle). Keep parity with wageLoadFracForLine and
// shiftDifferentialMult exported from calc.js — any change must be
// applied to both places. Covered by test-labor-buildup.mjs.
// Per Brock 2026-04-20 (Labor Build-Up Logic doc): wage load is the
// SINGLE consolidated employer-side load (was double-dipping via
// burden + benefits).
// ============================================================

/**
 * @param {{burden_pct?:number, employment_type?:string}} line
 * @param {number} year — 1-based
 * @param {{wageLoadByYear?:number[], defaultWageLoadFrac?:number}} opts
 * @returns {number} fraction
 */
function wageLoadFracForLineLocal(line, year, opts) {
  if ((line.employment_type || 'permanent') === 'temp_agency') return 0;
  if (line.burden_pct != null) {
    const v = Number(line.burden_pct);
    if (Number.isFinite(v) && v >= 0) return v / 100;
  }
  const schedule = opts?.wageLoadByYear;
  const fallback = opts?.defaultWageLoadFrac ?? 0.30;
  if (!Array.isArray(schedule) || schedule.length === 0) return fallback;
  const y = Math.max(1, Number(year) || 1);
  const idx = Math.min(y - 1, schedule.length - 1);
  const v = Number(schedule[idx]);
  return (Number.isFinite(v) && v >= 0) ? v : fallback;
}

/**
 * @param {{shift_2_hours_share?:number, shift_3_hours_share?:number, shift_num?:number}} line
 * @param {{shift2Premium?:number, shift3Premium?:number}} opts
 * @returns {number}
 */
function shiftDifferentialMultLocal(line, opts) {
  const o = opts || {};
  const s2prem = Math.max(0, Number(o.shift2Premium) || 0);
  const s3prem = Math.max(0, Number(o.shift3Premium) || 0);
  // Prefer fraction shares when present
  const hasShares = line.shift_2_hours_share != null || line.shift_3_hours_share != null;
  if (hasShares) {
    const s2 = Math.max(0, Math.min(1, Number(line.shift_2_hours_share) || 0));
    const s3 = Math.max(0, Math.min(1, Number(line.shift_3_hours_share) || 0));
    return 1 + s2 * s2prem + s3 * s3prem;
  }
  // Legacy: integer shift_num (1/2/3) treats the whole line as 100% on that shift
  const n = Number(line.shift_num) || 1;
  if (n === 2) return 1 + s2prem;
  if (n === 3) return 1 + s3prem;
  return 1;
}

// ============================================================
// TYPEDEFS
// ============================================================

/**
 * @typedef {Object} Period
 * @property {number} id
 * @property {'month'|'quarter'|'year'} period_type
 * @property {number} period_index             0 = go-live month; negative = pre-go-live
 * @property {number} calendar_year
 * @property {number} calendar_month           1-12
 * @property {number} customer_fy_index        1-based
 * @property {number} customer_fm_index        1-12
 * @property {string} label                    'M-3', 'M1', 'Y1Q2', etc.
 * @property {boolean} is_pre_go_live
 */

/**
 * @typedef {Object} RevenueLineRef
 * @property {string} code
 * @property {string} display_name
 * @property {'fixed'|'variable'|'pass_through'|'deferred'|'as_incurred'|'one_time'} category
 * @property {number} sort_order
 * @property {boolean} is_active
 */

/**
 * @typedef {Object} ExpenseLineRef
 * @property {string} code
 * @property {string} display_name
 * @property {'cogs'|'opex'|'sga'|'one_time'|'depreciation'|'interest'|'tax'} category
 * @property {number} sort_order
 * @property {boolean} is_active
 */

/**
 * @typedef {Object} RampProfile
 * @property {'low'|'medium'|'high'|'custom'} type
 * @property {number} wk1_factor    productivity factor at end of week 1 (0-1)
 * @property {number} wk2_factor
 * @property {number} wk4_factor
 * @property {number} wk8_factor
 * @property {number} wk12_factor
 */

/**
 * @typedef {Object} SeasonalityProfile
 * @property {number[]} monthly_shares    12 values summing to 1.0
 */

// ============================================================
// PERIOD AXIS
// ============================================================

/**
 * Resolve the slice of ref_periods rows that a given project needs, keyed
 * to the project's go-live date and customer fiscal year start.
 *
 * @param {Period[]} dbPeriods            Raw rows from ref_periods
 * @param {Date}     goLiveDate
 * @param {number}   preGoLiveMonths      ≥ 0
 * @param {number}   contractTermYears
 * @param {number}   customerFyStartMonth 1-12
 * @returns {Period[]} sorted by period_index
 */
export function resolveProjectPeriods(dbPeriods, goLiveDate, preGoLiveMonths, contractTermYears, customerFyStartMonth) {
  const minIdx = -Math.max(0, preGoLiveMonths | 0);
  const maxIdx = (contractTermYears * 12) - 1;
  const goLive = goLiveDate instanceof Date ? goLiveDate : new Date(goLiveDate);

  const filtered = dbPeriods
    .filter(p => p.period_type === 'month' && p.period_index >= minIdx && p.period_index <= maxIdx)
    .map(p => {
      // Recompute calendar_year/month from the project's go-live date.
      const d = new Date(goLive.getFullYear(), goLive.getMonth() + p.period_index, 1);
      const calMonth = d.getMonth() + 1;
      const calYear  = d.getFullYear();

      // Customer FY indexing — Phase 1 simplification: count contract years
      // from go-live (FY1 = first 12 months operational). FY-start-month is
      // a display-layer concern; full alignment happens when reports need it.
      const customerFyIndex = Math.max(1, Math.floor(p.period_index / 12) + 1);
      const customerFmIndex = (((p.period_index % 12) + 12) % 12) + 1;

      return {
        ...p,
        calendar_year:     calYear,
        calendar_month:    calMonth,
        customer_fy_index: customerFyIndex,
        customer_fm_index: customerFmIndex,
        is_pre_go_live:    p.period_index < 0,
      };
    });

  return filtered.sort((a, b) => a.period_index - b.period_index);
}

/**
 * @param {Period[]} periods
 * @param {number}   periodIndex
 * @returns {number|null}
 */
export function periodIdForIndex(periods, periodIndex) {
  const p = periods.find(x => x.period_index === periodIndex);
  return p ? p.id : null;
}

// ============================================================
// RAMP + SEASONALITY HELPERS
// ============================================================

/** Internal: piecewise-linear interpolate between two points. */
function lerp(x, x0, y0, x1, y1) {
  if (x1 === x0) return y0;
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}

/**
 * Productivity factor (0-1) at a given week of ramp. Linear interpolation
 * between the 5 anchor points (wk1 / wk2 / wk4 / wk8 / wk12). Returns 1.0
 * for weekNumber ≥ 12.
 *
 * @param {RampProfile} ramp
 * @param {number}      weekNumber  1-based, can be fractional
 * @returns {number}
 */
export function rampFactorAtWeek(ramp, weekNumber) {
  const w = weekNumber;
  if (w <= 1)  return ramp.wk1_factor;
  if (w >= 12) return 1.0;
  if (w <= 2)  return lerp(w, 1,  ramp.wk1_factor, 2,  ramp.wk2_factor);
  if (w <= 4)  return lerp(w, 2,  ramp.wk2_factor, 4,  ramp.wk4_factor);
  if (w <= 8)  return lerp(w, 4,  ramp.wk4_factor, 8,  ramp.wk8_factor);
  return            lerp(w, 8,  ramp.wk8_factor, 12, ramp.wk12_factor);
}

/**
 * Average productivity factor across one month of ramp. Samples
 * rampFactorAtWeek at 4 evenly-spaced points across the month and averages.
 *
 * @param {RampProfile} ramp
 * @param {number}      monthSinceGoLive   1 = first operational month
 * @returns {number}
 */
export function rampFactorForMonth(ramp, monthSinceGoLive) {
  if (monthSinceGoLive >= 3) return 1.0; // by month 3 we're past wk12 anchor
  const weeksInMonth = 52 / 12;
  const startWeek = (monthSinceGoLive - 1) * weeksInMonth + 1;
  let sum = 0;
  const samples = 4;
  for (let i = 0; i < samples; i++) {
    sum += rampFactorAtWeek(ramp, startWeek + (i + 0.5) * (weeksInMonth / samples));
  }
  return sum / samples;
}

/**
 * Seasonalize an annual volume to a single month.
 *
 * @param {number}              annualVolume
 * @param {SeasonalityProfile}  profile
 * @param {number}              calendarMonth   1-12
 * @returns {number}
 */
export function seasonalizedVolume(annualVolume, profile, calendarMonth) {
  const share = profile?.monthly_shares?.[calendarMonth - 1];
  return annualVolume * (typeof share === 'number' ? share : (1 / 12));
}

/**
 * @param {SeasonalityProfile} profile
 * @param {number}             [tolerance=0.001]
 * @returns {{ valid: boolean, sum: number, issue?: string }}
 */
export function validateSeasonality(profile, tolerance = 0.001) {
  if (!profile?.monthly_shares || !Array.isArray(profile.monthly_shares)) {
    return { valid: false, sum: 0, issue: 'monthly_shares must be an array' };
  }
  if (profile.monthly_shares.length !== 12) {
    return { valid: false, sum: 0, issue: `expected 12 monthly shares, got ${profile.monthly_shares.length}` };
  }
  const sum = profile.monthly_shares.reduce((s, v) => s + (Number(v) || 0), 0);
  const valid = Math.abs(sum - 1) <= tolerance;
  return valid ? { valid, sum } : { valid, sum, issue: `monthly_shares sum = ${sum.toFixed(4)}, expected 1.0` };
}

// ============================================================
// Phase 4d — PER-LINE MONTHLY LABOR COST
// ============================================================

/**
 * Sum per-line monthly labor cost for a specific period.
 * Each line contributes:
 *   monthlyEffectiveHours(line, monthIdx, calcHeur, market)
 *     × (seasonalShare × 12)   // expand fraction → multiplier; 1/12 = flat
 *     × rampLaborMult × volMult × escLaborMult
 *     × loadedRate
 * where loadedRate = effectiveBase × (1 + burden%) + benefits_per_hour
 * and effectiveBase applies Phase 4a temp_agency_markup_pct.
 *
 * Pure function — no I/O. Safe to call in a hot loop.
 *
 * @param {Object[]} laborLines
 * @param {Object} ctx — { calcHeur, marketLaborProfile, calendarMonth,
 *                         seasonalShare, escLaborMult, volMult, rampLaborMult }
 * @returns {number}
 */
export function computeMonthlyLaborFromLines(laborLines, ctx) {
  if (!Array.isArray(laborLines) || laborLines.length === 0) return 0;
  const {
    calcHeur, marketLaborProfile, calendarMonth,
    seasonalShare, escLaborMult, volMult, rampLaborMult,
    // Phase A Labor Build-Up Logic additions (Brock 2026-04-20):
    yearIdx = 0,                      // 0-based (year 1 = idx 0)
    wageLoadByYear = null,            // optional 5-year schedule (fractions)
    shift2Premium = 0,
    shift3Premium = 0,
    ptoPct = 0,                       // permanent-only headcount uplift
  } = ctx || {};
  const monthIdx = (((calendarMonth || 1) - 1) % 12 + 12) % 12;
  const seasonalMult = (Number(seasonalShare) || (1/12)) * 12; // flat season → 1.0
  // Per Brock 2026-04-20: wage-load is SINGLE number (was burden+benefits
  // which double-dipped). `calcHeur.benefitLoadPct` used to be a fallback
  // for that double-dip; it's now a pure fallback for the consolidated
  // wage load. Expect live numbers to drop — the 15% benefits-on-top was
  // the duplicate bucket.
  const fallbackWageLoadFrac = (calcHeur?.benefitLoadPct ?? 30) / 100;
  const year = Math.max(1, (Number(yearIdx) || 0) + 1);
  // PTO multiplier applied once per aggregate (scales like headcount uplift).
  const p = Math.max(0, Math.min(0.5, Number(ptoPct) || 0));
  const ptoHcUplift = (p > 0) ? (1 / (1 - p)) : 1;
  let total = 0;
  for (const line of laborLines) {
    const hours = monthlyEffectiveHours(line, monthIdx, calcHeur, marketLaborProfile);
    const baseRate = Number(line.hourly_rate) || 0;
    // Consolidated wage load (zero for temp lines — already loaded).
    const wageLoadFrac = wageLoadFracForLineLocal(line, year, {
      wageLoadByYear,
      defaultWageLoadFrac: fallbackWageLoadFrac,
    });
    // Phase 4e (2026-06-12): perm/temp retention blend via the shared
    // calc.scenarios helpers (one implementation, both engines).
    //   perm share → wage load + PTO uplift; temp share → agency markup,
    //   no load, no PTO (Phase 4a convention). mix=1 and mix=0 reproduce
    //   the prior permanent / pure-temp math exactly — pinned by tests.
    const loadedRate = blendLoadedRate({
      baseRate,
      wageLoadFrac,
      benefitsPerHr: Number(line.benefits_per_hour) || 0,
      mixFrac: permMixFracForLine(line, { tempShareDeltaPp: calcHeur?.tempShareDeltaPp, defaultPermMixPct: calcHeur?.permMixPct }),
      tempMarkupFrac: tempMarkupFracForLine(line, {
        dealTempMarkupPct: dealTempMarkupPct(calcHeur),
        marketTempPremiumPct: marketLaborProfile?.temp_cost_premium_pct,
        defaultTempMarkupPct: calcHeur?.tempMarkupPct,
      }),
      permPtoMult: ptoHcUplift,
    });
    // Shift differential (dead code in legacy engine — now wired).
    const shiftMult = shiftDifferentialMultLocal(line, { shift2Premium, shift3Premium });
    // Phase 3 (2026-12-08): a line linked to a volume driver works to its
    // driver's channel curve (line._season); others keep the deal curve.
    const lineSeasonMult = Array.isArray(line._season) && line._season.length === 12
      ? (Number(line._season[monthIdx]) || 0) * 12 : seasonalMult;
    total += hours * loadedRate * shiftMult * lineSeasonMult;
  }
  return total
              * (Number(rampLaborMult) || 1)
              * (Number(volMult)       || 1)
              * (Number(escLaborMult)  || 1);
}

// ============================================================
// MAIN MONTHLY ENGINE
// ============================================================

/**
 * Build the full monthly projection bundle for a project.
 * See module docstring for the high-level algorithm.
 *
 * @param {Object} params  See BuildMonthlyParams in module-level JSDoc
 * @returns {{ periods: Period[], revenue: Object[], expense: Object[], cashflow: Object[] }}
 */
export function buildMonthlyProjections(params) {
  const {
    project_id,
    contract_term_years,
    pre_go_live_months = 0,
    base_labor_cost = 0,
    // 2026-12-07 (demo-prep audit): indirect labor (leads, supervisors,
    // managers, clerks — model.indirectLaborLines) for the per-line labor
    // path. Phase 4d built monthly labor from DIRECT lines only, so when
    // laborLines were supplied the whole indirect cost silently dropped out
    // of the P&L while pricing still recovered it (Hearthwood: $2.44M/yr,
    // Y1 gross margin read 29.4% against a 12% target). Booked as
    // LABOR_SALARY: escalated with labor_esc_pct only — no seasonality,
    // volume growth, crew ramp, learning curve or UPH-productivity divisor
    // (span-of-control staff are in seat at go-live and are not
    // throughput-driven). null = caller did not supply it (legacy shape).
    base_indirect_labor_cost = null,
    // 2026-12-07 (Brock ruling): annual price escalator on the rate card.
    // Bucket revenue in contract year k (0-based) × (1 + price_esc_pct)^k.
    // Fraction. 0 = flat rates (legacy behavior; every pre-ruling caller).
    // Without it, costs escalated every year against a frozen rate card and
    // margin eroded (Hearthwood Columbus Y2 10.6% → Y5 5.4%).
    price_esc_pct = 0,
    base_facility_cost = 0,
    base_equipment_cost = 0,
    // EBITDA reclass 2026-07-04: capital-equipment amortization now arrives
    // separately (was folded into base_equipment_cost since 2026-06-10) and
    // books to EQUIP_DEPR (D&A). Same escalation multiplier as equipment so
    // opex/EBIT stay byte-identical to the folded treatment.
    equipment_amort_annual = 0,
    base_overhead_cost = 0,
    base_vas_cost = 0,
    startup_amort = 0,
    startup_capital = 0,
    base_orders = 0,
    margin_pct = 0,
    vol_growth_pct = 0,
    labor_esc_pct = 0,
    uph_yoy_pct = 0,
    cost_esc_pct = 0,
    // 2026-04-21 audit: facility + equipment escalation were folded into
    // cost_esc_pct. What-If Facility Escalation slider was silently dead.
    // Optional params fall back to cost_esc_pct so existing flows are
    // unchanged; the adapter passes both separately.
    facility_esc_pct = null,
    equipment_esc_pct = null,
    tax_rate_pct = 25,
    dso_days = 30,
    dpo_days = 30,
    labor_payable_days = 14,
    ramp,
    seasonality,
    periods = [],
    startupLines = [],
    pricingBuckets = [],
    // M2 (2026-04-21): SG&A overlay — ratio-based corporate allocation
    sga_overlay_pct = 0,
    sga_applies_to = 'net_revenue',
    // Phase 4d additions (optional — falls back to aggregate when not supplied)
    laborLines = [],
    calcHeur = null,
    marketLaborProfile = null,
    // Phase 2e follow-up (2026-04-22): 12-element per-calendar-month equipment
    // expense series (index 0 = January). When provided, replaces the flat
    // base_equipment_cost / 12 spread — used by rented_mhe lines with
    // seasonal_months to concentrate cost in peak months. Sum should equal
    // base_equipment_cost (pre-escalation).
    equipment_monthly_series = null,
    // Phase A Labor Build-Up Logic additions (Brock 2026-04-20) — all optional.
    // When absent, calc falls back to the flat benefitLoadPct path.
    wageLoadByYear = null,    // 5-element array of fractions
    shift2Premium = 0,        // fraction, e.g. 0.10 for 10%
    shift3Premium = 0,
    ptoPct = 0,               // fraction, perm headcount uplift
    // Engine-parity 2026-06-11: Y1 learning-curve factor from
    // adaptYearlyToMonthlyParams (computeYr1LearningFactor). 1.0 = none.
    yr1_learning_factor = 1.0,
  } = params;

  // Slice the passed-in periods to only the contract window
  // [-pre_go_live_months .. contract_term_years*12 - 1]. The caller may
  // have passed a full ref_periods dump.
  const minIdx = -Math.max(0, pre_go_live_months | 0);
  const maxIdx = (contract_term_years * 12) - 1;
  const scopedPeriods = (periods || [])
    .filter(p => p.period_type !== 'quarter' && p.period_type !== 'year')
    .filter(p => p.period_index >= minIdx && p.period_index <= maxIdx)
    .sort((a, b) => a.period_index - b.period_index);

  // Validate seasonality (warn-level per D11, but we do renormalize silently
  // here to keep the engine resilient).
  let sProfile = seasonality;
  const sCheck = validateSeasonality(sProfile);
  if (!sCheck.valid && sProfile?.monthly_shares?.length === 12 && sCheck.sum > 0) {
    sProfile = { monthly_shares: sProfile.monthly_shares.map(v => v / sCheck.sum) };
  } else if (!sCheck.valid) {
    sProfile = { monthly_shares: Array(12).fill(1 / 12) };
  }

  // Total startup expenses (prof_serv + it_integ + onboarding etc.)
  const totalStartupExp = (startupLines || []).reduce((s, l) => s + (Number(l.one_time_cost) || 0), 0);
  const preLiveCount = Math.max(0, pre_go_live_months | 0);
  const preLiveMonthlyExp = preLiveCount > 0 ? (totalStartupExp / preLiveCount) : 0;

  // Annual depreciation amortized monthly (D9 simplification — Phase 2
  // replaces with per-asset schedules).
  const monthlyDepreciation = startup_amort / 12;

  /** @type {Object[]} */ const revenueRows  = [];
  /** @type {Object[]} */ const expenseRows  = [];
  /** @type {Object[]} */ const cashflowRows = [];

  // ---- PASS 1: per-period revenue + expense rows ----
  for (const p of scopedPeriods) {
    if (p.is_pre_go_live) {
      // Pre-go-live: only implementation expenses flow.
      // Allocate evenly across pre_go_live_months (D9 option A).
      if (preLiveMonthlyExp > 0) {
        // Split into prof_serv + it_integ + onboarding evenly, keyed to startupLines
        const totalCost = startupLines.reduce((s, l) => s + (Number(l.one_time_cost) || 0), 0);
        if (totalCost > 0) {
          for (const line of startupLines) {
            const pctOfStartup = (Number(line.one_time_cost) || 0) / totalCost;
            const monthlyAmt = preLiveMonthlyExp * pctOfStartup;
            const code = mapStartupLineToExpenseCode(line);
            expenseRows.push({
              project_id,
              period_id: p.id,
              expense_line_code: code,
              pricing_bucket_id: null,
              amount: monthlyAmt,
              source_line_table: 'cost_model_projects',
              source_line_id: null,
              notes: `pre-go-live allocation (${(pctOfStartup * 100).toFixed(1)}% of total)`,
            });
          }
        }
      }
      continue; // no revenue, no labor, no capex pre-go-live
    }

    // Operational month (period_index >= 0)
    const monthSinceGoLive = p.period_index + 1; // 1-based
    const yearIdx = Math.floor(p.period_index / 12); // 0-based
    const rampMult = rampFactorForMonth(ramp, monthSinceGoLive);
    // Ramp applied to labor COST as a "crew size" multiplier: at go-live we
    // run a smaller crew (lower cost); as the operation ramps we hire to
    // full complement. Labor cost m0 ~ base × 0.55; m12+ = base × 1.0.
    // This makes opex GROW over ramp months (matching the design intent).
    const rampLaborMult = rampMult;
    const seasonalShare = sProfile.monthly_shares[p.calendar_month - 1] ?? (1 / 12);
    // 2026-06-12: UPH productivity divisor mirrors buildYearlyProjections'
    // laborMult exactly (engine parity) — folded into escLaborMult so every
    // labor consumer (per-line + aggregate) stays consistent.
    const escLaborMult = Math.pow(1 + labor_esc_pct, yearIdx) / Math.pow(1 + Math.max(0, uph_yoy_pct), yearIdx);
    const escCostMult  = Math.pow(1 + cost_esc_pct,  yearIdx);
    const escFacilityMult  = Math.pow(1 + (facility_esc_pct  != null ? facility_esc_pct  : cost_esc_pct), yearIdx);
    const escEquipmentMult = Math.pow(1 + (equipment_esc_pct != null ? equipment_esc_pct : cost_esc_pct), yearIdx);
    const volMult      = Math.pow(1 + vol_growth_pct, yearIdx);
    // Engine-parity 2026-06-11: Y1 learning curve (complexity-tier weighted,
    // same factor as legacy buildYearlyProjections). Distinct from the crew
    // ramp: ramp = smaller crew at go-live (cost DOWN, months 1-3 only);
    // learning = lower year-1 productivity (cost UP, all 12 Y1 months).
    const learningMult = (yearIdx === 0 && Number(yr1_learning_factor) > 0)
      ? (1 / Number(yr1_learning_factor)) : 1.0;

    // ---- Revenue rows ----
    // Phase 1 simplification: if pricingBuckets are populated, route through
    // them; else fall back to the legacy margin-driven proxy split across
    // categories. The fallback keeps existing projects from rendering as $0
    // monthly revenue during the parallel-run window.
    if (pricingBuckets && pricingBuckets.length > 0) {
      for (const bucket of pricingBuckets) {
        const bucketRev = computeBucketRevenueForMonth(bucket, {
          base_orders, vol_growth_pct, yearIdx, seasonalShare, contract_term_years,
        }) * Math.pow(1 + (Number(price_esc_pct) || 0), yearIdx);
        if (bucketRev > 0) {
          revenueRows.push({
            project_id,
            period_id: p.id,
            revenue_line_code: mapBucketToRevenueLine(bucket),
            pricing_bucket_id: bucket.id,
            amount: bucketRev,
            volume_driver: bucket.volumeDriver || null,
            volume_units: bucket.volumeDriver ? base_orders * volMult * seasonalShare : null,
            rate_applied: bucket.rate || null,
            notes: null,
          });
        }
      }
    } else {
      // Margin-driven fallback (matches existing buildYearlyProjections path)
      // Engine-parity 2026-06-11: proxy now mirrors the expense rows —
      // learning curve on Y1 labor, dedicated facility/equipment escalation,
      // and the magic `0.3` overhead volume-elasticity hybrid removed (it
      // was excised from BOTH engines' expense paths on 2026-04-21; this
      // fallback was the straggler, inflating fallback revenue vs cost).
      const monthlyCost = (
        base_labor_cost     * escLaborMult * volMult * rampLaborMult * learningMult
        + base_facility_cost * escFacilityMult
        + base_equipment_cost * escEquipmentMult
        + equipment_amort_annual * escEquipmentMult
        + base_overhead_cost  * escCostMult
        + base_vas_cost       * volMult
        + startup_amort
      ) / 12 * seasonalShare * 12; // unwind /12 vs *12 to keep it explicit
      // Reference-aligned gross-up form: Revenue = Cost / (1 − margin).
      // Fires only when no pricingBuckets supplied (legacy fallback).
      // Matches calc.js `grossUp()` and `computeBucketRates` — single formula
      // across the model now.
      const _mFrac = Math.min(0.999, Math.max(0, Number(margin_pct) || 0));
      const monthlyRev = monthlyCost / (1 - _mFrac);
      revenueRows.push({
        project_id,
        period_id: p.id,
        revenue_line_code: 'OTHER_REV',
        pricing_bucket_id: null,
        amount: monthlyRev,
        notes: 'margin-driven fallback (no pricing buckets defined)',
      });
    }

    // ---- Expense rows: split by category ----
    // Labor (hourly bucket; salary not split out here — Phase 4 does that)
    // Phase 4d: when laborLines are supplied, build monthly labor from
    // per-line monthlyEffectiveHours × fully-loaded rate. This surfaces
    // peak-month OT and summer-absence effects the aggregate path hides.
    let monthlyLabor;
    if (laborLines && laborLines.length > 0) {
      monthlyLabor = computeMonthlyLaborFromLines(
        laborLines,
        { calcHeur, marketLaborProfile, calendarMonth: p.calendar_month,
          seasonalShare, escLaborMult, volMult, rampLaborMult,
          yearIdx, wageLoadByYear, shift2Premium, shift3Premium, ptoPct }
      ) * learningMult;
    } else {
      monthlyLabor = base_labor_cost * escLaborMult * volMult * rampLaborMult * learningMult / 12 * seasonalShare * 12;
    }
    if (monthlyLabor > 0) {
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'LABOR_HOURLY',
        pricing_bucket_id: null, amount: monthlyLabor,
        source_line_table: 'cost_model_labor', source_line_id: null,
      });
    }
    // Indirect labor — only on the per-line path (the aggregate fallback's
    // base_labor_cost already carries it).
    if (laborLines && laborLines.length > 0 && Number(base_indirect_labor_cost) > 0) {
      const monthlyIndirect = Number(base_indirect_labor_cost)
        * Math.pow(1 + labor_esc_pct, yearIdx) / 12;
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'LABOR_SALARY',
        pricing_bucket_id: null, amount: monthlyIndirect,
        source_line_table: 'cost_model_indirect_labor', source_line_id: null,
      });
    }
    // Facility — flat across the year, uses dedicated facility escalation
    const monthlyFacility = base_facility_cost * escFacilityMult / 12;
    if (monthlyFacility > 0) {
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'FACILITY',
        pricing_bucket_id: null, amount: monthlyFacility,
        source_line_table: 'cost_model_overhead', source_line_id: null,
      });
    }
    // Equipment (leased) — uses dedicated equipment escalation
    //
    // Phase 2e follow-up (2026-04-22): when equipment_monthly_series is
    // provided (12 values, index 0 = Jan), use the calendar-month slot so
    // rented_mhe lines with seasonal_months land in their actual months.
    // Falls back to base_equipment_cost / 12 smoothing when absent.
    let monthlyEquip;
    if (Array.isArray(equipment_monthly_series) && equipment_monthly_series.length === 12) {
      const cm = p.calendar_month; // 1-12
      const slot = (cm >= 1 && cm <= 12) ? equipment_monthly_series[cm - 1] : base_equipment_cost / 12;
      monthlyEquip = slot * escEquipmentMult;
    } else {
      monthlyEquip = base_equipment_cost * escEquipmentMult / 12;
    }
    if (monthlyEquip > 0) {
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'LEASED_EQUIP',
        pricing_bucket_id: null, amount: monthlyEquip,
        source_line_table: 'cost_model_equipment', source_line_id: null,
      });
    }
    // Equipment depreciation (EBITDA reclass 2026-07-04) — capital amort
    // split out of LEASED_EQUIP into D&A. Flat /12 within the year (matching
    // the old series spread of equipLineAmort) and escalated with the same
    // equipment multiplier the folded-in treatment used.
    const monthlyEquipDepr = equipment_amort_annual * escEquipmentMult / 12;
    if (monthlyEquipDepr > 0) {
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'EQUIP_DEPR',
        pricing_bucket_id: null, amount: monthlyEquipDepr,
        source_line_table: 'derived', source_line_id: null,
      });
    }
    // Overhead — 2026-04-21 audit: aligned with the yearly engine by
    // removing the `Math.pow(1 + vol_growth_pct * 0.3, yearIdx)` volume-
    // elasticity multiplier (magic 0.3 constant). Previously overhead
    // compounded ~6%/yr on a 10% vol-growth deal; now pure cost escalation
    // like the yearly path. Surface as an explicit heuristic if wanted.
    const monthlyOh = base_overhead_cost * escCostMult / 12;
    if (monthlyOh > 0) {
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'OVERHEAD',
        pricing_bucket_id: null, amount: monthlyOh,
        source_line_table: 'cost_model_overhead', source_line_id: null,
      });
    }
    // VAS — varies with volume + seasonality
    const monthlyVas = base_vas_cost * volMult * seasonalShare;
    if (monthlyVas > 0) {
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'PASS_THROUGH_EXP',
        pricing_bucket_id: null, amount: monthlyVas,
        source_line_table: 'cost_model_vas', source_line_id: null,
      });
    }
    // Depreciation — flat monthly amortization of startup_amort
    if (monthlyDepreciation > 0) {
      expenseRows.push({
        project_id, period_id: p.id, expense_line_code: 'DEPRECIATION',
        pricing_bucket_id: null, amount: monthlyDepreciation,
        source_line_table: 'derived', source_line_id: null,
      });
    }
  }

  // ---- PASS 2: cashflow rows (need t-1 for delta_*) ----
  // Build period_index → aggregated revenue/opex/labor maps first.
  //
  // ACCOUNTING STRUCTURE (Brock 2026-04-20 PM — finance-team-ready audit):
  //   Revenue
  //   − COGS            (direct service delivery: labor, facility, equipment, VAS pass-through)
  //   = Gross Profit
  //   − SG&A            (management/admin overhead)
  //   = EBITDA
  //   − D&A             (startup amortization + equipment amortization)
  //   = EBIT
  //   − Taxes           (EBIT × tax_rate, floor 0)
  //   = Net Income
  //
  // Prior to this pass, grossProfit was computed as `revenue − (opex − dep)`,
  // which is actually EBITDA. That made GP ≡ EBITDA in the P&L — a headline
  // inconsistency to any reviewer. Splitting COGS vs SG&A gives the standard
  // stack where GP ≥ EBITDA ≥ EBIT.
  // Pre-go-live implementation expenses (IT_INTEG_EXP / PROF_SERV_EXP /
  // ONBOARD_EXP) are one-time transaction costs. GAAP-defensible treatment
  // is to book them to G&A as incurred → they flow through SG&A so
  //    ebit = ebitda − dep
  // holds across both pre-live and operational months. Steady-state
  // Summary/P&L is only period_index ≥ 0 so this doesn't touch Y1-Y5.
  // Brock 2026-04-30 NIGHT — OVERHEAD moved to COGS_CODES per 3PL site-level
  // convention (utilities/supplies/sanitation are direct cost of providing
  // the warehousing service, not corporate SG&A). Mirrors the yearly engine.
  const COGS_CODES = new Set(['LABOR_HOURLY', 'LABOR_SALARY', 'FACILITY', 'LEASED_EQUIP', 'PASS_THROUGH_EXP', 'OVERHEAD']);
  const SGA_CODES  = new Set(['IT_INTEG_EXP', 'PROF_SERV_EXP', 'ONBOARD_EXP']);
  // EQUIP_DEPR added 2026-07-04 (EBITDA reclass): both codes are D&A for
  // the P&L stack (EBIT = EBITDA − dep). The cash add-back below deliberately
  // uses ONLY the startup DEPRECIATION portion — equipment cash is modeled as
  // amortized outflow (R5 convention, see calc.js totalInvestment), so adding
  // EQUIP_DEPR back to OCF would fabricate cash. FCF/NPV/payback unchanged.
  const DEP_CODES  = new Set(['DEPRECIATION', 'EQUIP_DEPR']);

  const revByPeriod   = aggregateByPeriod(revenueRows, periods);
  const expByPeriod   = aggregateByPeriod(expenseRows, periods);
  const cogsByPeriod  = aggregateByPeriod(expenseRows.filter(e => COGS_CODES.has(e.expense_line_code)), periods);
  const sgaByPeriod   = aggregateByPeriod(expenseRows.filter(e => SGA_CODES.has(e.expense_line_code)), periods);
  const laborByPeriod = aggregateByPeriod(
    expenseRows.filter(e => e.expense_line_code === 'LABOR_HOURLY' || e.expense_line_code === 'LABOR_SALARY'),
    periods,
  );
  const depByPeriod   = aggregateByPeriod(expenseRows.filter(e => DEP_CODES.has(e.expense_line_code)), periods);
  const depStartupByPeriod = aggregateByPeriod(expenseRows.filter(e => e.expense_line_code === 'DEPRECIATION'), periods);

  let prevRev = 0, prevOpex = 0, prevLabor = 0, cumFcf = 0;
  for (const p of scopedPeriods) {
    const revenue = revByPeriod.get(p.period_index) || 0;
    const opex    = expByPeriod.get(p.period_index) || 0;
    const cogs    = cogsByPeriod.get(p.period_index) || 0;
    const sgaCategory = sgaByPeriod.get(p.period_index) || 0;
    const labor   = laborByPeriod.get(p.period_index) || 0;
    const dep     = depByPeriod.get(p.period_index) || 0;
    const depStartup = depStartupByPeriod.get(p.period_index) || 0;

    // M2 (2026-04-21): SG&A overlay — ratio-based corporate allocation
    // on top of category-based SGA. Default 0 means no behavior change.
    const _sgaOvFrac = Math.min(0.50, Math.max(0, Number(sga_overlay_pct) || 0));
    const _revBase = sga_applies_to === 'gross_revenue' ? revenue
      : Math.max(0, revenue - (revenueRows
          .filter(r => r.period_id === p.id && r.revenue_line_code === 'PASS_THROUGH_REV')
          .reduce((s, r) => s + r.amount, 0)));
    const sgaOverlay = _sgaOvFrac > 0 ? _revBase * _sgaOvFrac : 0;
    const sga = sgaCategory + sgaOverlay;

    // Standard P&L stack. Note: pre-go-live one-time expenses (IT_INTEG_EXP,
    // PROF_SERV_EXP, ONBOARD_EXP) are already excluded from scopedPeriods by
    // period_index ≥ 0 — they don't flow into steady-state COGS or SG&A.
    const grossProfit = revenue - cogs;
    const ebitda      = grossProfit - sga;        // = revenue − cogs − sga
    const ebit        = ebitda - dep;             // = revenue − opex − overlay
    const taxes       = Math.max(0, ebit * (tax_rate_pct / 100));
    const netIncome   = ebit - taxes;

    const capex   = (p.period_index === 0) ? (startup_capital || 0) : 0;
    let deltaAr, deltaAp, deltaLaborAccrual, wcChange, ocf;
    if (p.is_pre_go_live) {
      // Pre-live implementation work is paid as-incurred; don't accrue
      // working capital offsets that would mask the cash burn. FCF = net
      // income for the period (which is negative since opex > 0, rev = 0).
      deltaAr = 0; deltaAp = 0; deltaLaborAccrual = 0; wcChange = 0;
      ocf = netIncome;
    } else {
      deltaAr = (revenue - prevRev) * (dso_days / 30);
      deltaAp = (opex - prevOpex) * (dpo_days / 30);
      deltaLaborAccrual = (labor - prevLabor) * (labor_payable_days / 30);
      wcChange = deltaAr - deltaAp - deltaLaborAccrual;
      // Cash add-back = startup depreciation ONLY (see DEP_CODES note).
      ocf = netIncome + depStartup - wcChange;
    }
    const fcf = ocf - capex;
    cumFcf += fcf;

    cashflowRows.push({
      project_id,
      period_id: p.id,
      revenue,
      opex,
      cogs,
      sga,
      // M2 (2026-04-21): expose category + overlay separately for P&L UI
      sga_category: sgaCategory,
      sga_overlay: sgaOverlay,
      gross_profit: grossProfit,
      ebitda,
      ebit,
      depreciation: dep,
      amortization: 0,
      taxes,
      net_income: netIncome,
      capex,
      delta_ar: deltaAr,
      delta_ap: deltaAp,
      delta_labor_accrual: deltaLaborAccrual,
      working_capital_change: wcChange,
      operating_cash_flow: ocf,
      free_cash_flow: fcf,
      cumulative_cash_flow: cumFcf,
    });

    prevRev = revenue; prevOpex = opex; prevLabor = labor;
  }

  // Return the SCOPED period slice (not the original input), so callers
  // can inspect the actual project window without filtering again.
  return { periods: scopedPeriods, revenue: revenueRows, expense: expenseRows, cashflow: cashflowRows };
}

// Aggregate row.amount into a Map<period_index, total> by joining via period_id.
function aggregateByPeriod(rows, periods) {
  const idToIndex = new Map(periods.map(p => [p.id, p.period_index]));
  const m = new Map();
  for (const r of rows) {
    const idx = idToIndex.get(r.period_id);
    if (idx === undefined) continue;
    m.set(idx, (m.get(idx) || 0) + (Number(r.amount) || 0));
  }
  return m;
}

// ============================================================
// HELPER: compute a pricing bucket's monthly revenue
// ============================================================

function computeBucketRevenueForMonth(bucket, ctx) {
  const { base_orders, vol_growth_pct, yearIdx, seasonalShare } = ctx;
  const volMult = Math.pow(1 + vol_growth_pct, yearIdx);
  if (bucket.type === 'fixed') {
    // Monthly fixed fee: assume bucket.rate is the monthly amount.
    return Number(bucket.rate) || 0;
  }
  // Variable: rate × volume × seasonality
  const annualVol = Number(bucket.annualVolume) || base_orders;
  const monthlyVol = annualVol * volMult * seasonalShare;
  return monthlyVol * (Number(bucket.rate) || 0);
}

function mapBucketToRevenueLine(bucket) {
  const id = (bucket.id || '').toLowerCase();
  if (id.includes('storage')) return 'STORAGE';
  if (id.includes('mgmt') || id.includes('management')) return 'FIXED';
  if (id.includes('handling')) return 'HANDLING';
  if (id.includes('labor')) return 'LABOR';
  if (id.includes('vas')) return 'OTHER_REV';
  if (id.includes('lease')) return 'OP_LEASE';
  if (bucket.type === 'fixed') return 'FIXED';
  return 'HANDLING';
}

function mapStartupLineToExpenseCode(line) {
  const desc = (line.description || '').toLowerCase();
  if (desc.includes('it') || desc.includes('integration')) return 'IT_INTEG_EXP';
  if (desc.includes('onboard'))                            return 'ONBOARD_EXP';
  if (desc.includes('prof') || desc.includes('service'))   return 'PROF_SERV_EXP';
  return 'PROF_SERV_EXP';
}

// ============================================================
// COMPUTE REVENUE / EXPENSE ROWS — exposed for unit tests
// ============================================================

export function computeRevenueRows(period, ctx, params) {
  // Convenience wrapper around the inline logic above for direct testing
  if (period.is_pre_go_live) return [];
  const rows = [];
  const { pricingBuckets = [] } = params;
  const seasonalShare = ctx.seasonalShare ?? (1 / 12);
  for (const bucket of pricingBuckets) {
    const amt = computeBucketRevenueForMonth(bucket, {
      base_orders: params.base_orders, vol_growth_pct: params.vol_growth_pct,
      yearIdx: ctx.yearIdx, seasonalShare,
    });
    if (amt > 0) {
      rows.push({
        project_id: params.project_id, period_id: period.id,
        revenue_line_code: mapBucketToRevenueLine(bucket),
        pricing_bucket_id: bucket.id, amount: amt,
      });
    }
  }
  return rows;
}

export function computeExpenseRows(period, ctx, params) {
  // Convenience wrapper — most callers use buildMonthlyProjections directly
  return [];
}

// ============================================================
// YEARLY WRAPPER
// ============================================================

/**
 * Aggregate a monthly bundle into the legacy YearlyProjection[] format.
 * Lets the existing buildYearlyProjections become a thin adapter.
 *
 * @param {{ periods: Period[], revenue: Object[], expense: Object[], cashflow: Object[] }} bundle
 * @param {number} contractTermYears
 * @returns {Object[]} YearlyProjection[]
 */
export function groupMonthlyToYearly(bundle, contractTermYears, opts = {}) {
  const idToPeriod = new Map(bundle.periods.map(p => [p.id, p]));
  // Per-category rollup for the Multi-Year P&L Summary table. Keep these
  // code sets in sync with the expense_line_code values emitted in
  // buildMonthlyProjections above. The sum of the 7 categories reconciles
  // to cashflow.opex for every in-window period, so sumByCategory totals
  // equal sum('opex') (Year-1+ window excludes pre-go-live PROF_SERV_EXP/
  // IT_INTEG_EXP/ONBOARD_EXP by period_index >= 0, matching the legacy
  // yearly path which doesn't model pre-live months).
  //
  // startup in the yearly P&L = annual depreciation of startup capital —
  // DEPRECIATION flows monthly over the whole contract, so per-year sum
  // reproduces the legacy `startupAmort` value.
  const CATEGORY_CODES = {
    labor:     new Set(['LABOR_HOURLY', 'LABOR_SALARY']),
    facility:  new Set(['FACILITY']),
    equipment: new Set(['LEASED_EQUIP']),
    overhead:  new Set(['OVERHEAD']),
    vas:       new Set(['PASS_THROUGH_EXP']),
    startup:   new Set(['DEPRECIATION']),
    // 2026-07-04 EBITDA reclass — capital-equipment amort, D&A not COGS.
    equipmentDepr: new Set(['EQUIP_DEPR']),
  };
  // COGS / SG&A classification — mirror the sets in buildMonthlyProjections
  // so per-category rollups feed a proper GP/EBITDA/EBIT stack even if an
  // older cashflow row is fed in without cogs/sga fields.
  const COGS_CATS = new Set(['labor', 'facility', 'equipment', 'vas']);
  const SGA_CATS  = new Set(['overhead']);
  const out = [];
  let cumFcfRun = 0;
  for (let yr = 1; yr <= contractTermYears; yr++) {
    const inYear = (period_id) => {
      const p = idToPeriod.get(period_id);
      return !!p && p.period_index >= (yr - 1) * 12 && p.period_index < yr * 12;
    };
    const yrCfRows  = bundle.cashflow.filter(cf => inYear(cf.period_id));
    const yrExpRows = bundle.expense.filter(e => inYear(e.period_id));
    const sum = (key) => yrCfRows.reduce((s, r) => s + (r[key] || 0), 0);
    const sumByCategory = (codes) => yrExpRows.reduce(
      (s, r) => codes.has(r.expense_line_code) ? s + (Number(r.amount) || 0) : s,
      0,
    );
    // Orders per year = baseOrders × (1 + volGrowthPct)^(yr-1). Mirrors the
    // legacy yearly path (buildYearlyProjections) so the Multi-Year P&L
    // Orders row and top-of-summary Cost/Order tile tie out. Bug pre-2026-04-20:
    // hardcoded to 0 with a Phase 2 TODO.
    const baseOrdersY = Number(opts.baseOrders) || 0;
    const volGrowth   = Number(opts.volGrowthPct) || 0;
    const yearOrders  = baseOrdersY * Math.pow(1 + volGrowth, yr - 1);

    const yrLabor     = sumByCategory(CATEGORY_CODES.labor);
    const yrFacility  = sumByCategory(CATEGORY_CODES.facility);
    const yrEquipment = sumByCategory(CATEGORY_CODES.equipment);
    const yrOverhead  = sumByCategory(CATEGORY_CODES.overhead);
    const yrVas       = sumByCategory(CATEGORY_CODES.vas);
    const yrStartup   = sumByCategory(CATEGORY_CODES.startup);
    const yrEquipDepr = sumByCategory(CATEGORY_CODES.equipmentDepr);

    const yrRevenue  = sum('revenue');
    const yrTotalCost = sum('opex');
    const yrDep       = sum('depreciation');
    // Prefer summed fields when present; re-derive from categories when the
    // cashflow rows predate the cogs/sga split. The cost_model_cashflow_monthly
    // table doesn't carry cogs/sga columns, so the fallback fires on every
    // read of persisted data — keep this aligned with the fresh-compute scope
    // (Brock 2026-04-30 NIGHT: overhead is in COGS per 3PL convention).
    const yrCogsRaw = sum('cogs');
    const yrSgaRaw  = sum('sga');
    const yrCogs    = yrCogsRaw > 0 ? yrCogsRaw : (yrLabor + yrFacility + yrEquipment + yrVas + yrOverhead);
    const yrSga     = yrSgaRaw  > 0 ? yrSgaRaw  : 0;
    const yrGp      = yrRevenue - yrCogs;
    const yrEbitda  = yrGp - yrSga;
    const yrEbit    = yrEbitda - yrDep;

    const yrFcf = sum('free_cash_flow');
    cumFcfRun += yrFcf;

    out.push({
      year: yr,
      orders: yearOrders,
      labor:     yrLabor,
      facility:  yrFacility,
      equipment: yrEquipment,
      overhead:  yrOverhead,
      vas:       yrVas,
      startup:   yrStartup,
      equipmentDepr: yrEquipDepr,
      // COGS / SG&A subtotals (new — let the Summary P&L show the standard
      // accounting stack: Revenue → GP → EBITDA → EBIT → NI).
      cogs: yrCogs,
      sga:  yrSga,
      totalCost:   yrTotalCost,
      revenue:     yrRevenue,
      grossProfit: yrGp,
      ebitda:      yrEbitda,
      ebit:        yrEbit,
      depreciation: yrDep,
      taxes:       sum('taxes'),
      netIncome:   sum('net_income'),
      capex:       sum('capex'),
      workingCapitalChange: sum('working_capital_change'),
      operatingCashFlow:    sum('operating_cash_flow'),
      freeCashFlow: yrFcf,
      cumFcf: cumFcfRun,
    });
  }
  return out;
}

// ============================================================
// MONTHLY PROJECTION VIEW (for Timeline UI)
// ============================================================

/**
 * Build the UI-facing MonthlyProjection[] by joining cashflow + period meta
 * and pivoting revenue/expense by line code into maps.
 *
 * @param {{ periods: Period[], revenue: Object[], expense: Object[], cashflow: Object[] }} bundle
 * @returns {Object[]}
 */
export function monthlyProjectionView(bundle) {
  const idToPeriod = new Map(bundle.periods.map(p => [p.id, p]));
  const view = [];
  // Pre-build per-period pivots
  const revPivot = new Map();
  for (const r of bundle.revenue) {
    if (!revPivot.has(r.period_id)) revPivot.set(r.period_id, {});
    const m = revPivot.get(r.period_id);
    m[r.revenue_line_code] = (m[r.revenue_line_code] || 0) + (r.amount || 0);
  }
  const expPivot = new Map();
  for (const e of bundle.expense) {
    if (!expPivot.has(e.period_id)) expPivot.set(e.period_id, {});
    const m = expPivot.get(e.period_id);
    m[e.expense_line_code] = (m[e.expense_line_code] || 0) + (e.amount || 0);
  }
  for (const cf of bundle.cashflow) {
    const p = idToPeriod.get(cf.period_id);
    if (!p) continue;
    view.push({
      period_index: p.period_index,
      calendar_year: p.calendar_year,
      calendar_month: p.calendar_month,
      customer_fy_index: p.customer_fy_index,
      period_label: p.label,
      is_pre_go_live: p.is_pre_go_live,
      revenue: cf.revenue,
      opex: cf.opex,
      gross_profit: cf.gross_profit,
      ebitda: cf.ebitda,
      net_income: cf.net_income,
      capex: cf.capex,
      free_cash_flow: cf.free_cash_flow,
      cumulative_cash_flow: cf.cumulative_cash_flow,
      revenue_by_line: revPivot.get(cf.period_id) || {},
      expense_by_line: expPivot.get(cf.period_id) || {},
    });
  }
  return view.sort((a, b) => a.period_index - b.period_index);
}

// ============================================================
// MONTHLY DIRECT LABOR VIEW (Brock 2026-04-20 — peak/avg/min staffing)
// ============================================================

/**
 * Build a per-period monthly view of direct labor FTE + downstream MHE/IT
 * equipment counts + indirect-staffing implications. Lets the user see
 * seasonal peaks, decide long-term vs short-term MHE lease mix, and
 * understand how indirect headcount scales with direct peaks.
 *
 * FTE per line per month formula:
 *   monthlyHours = line.annual_hours / 12
 *                × seasonalShare(calendarMonth) × 12   // unwind share to multiplier
 *                × rampMult                            // by month-since-go-live
 *                × volMult                             // by contract year
 *                × (1 + OT%) × (1 − absence%)          // OT/absence profiles
 *   fte = monthlyHours / (annualOpHours / 12)
 *
 * MHE/IT count per type at a given FTE level:
 *   count = ceil(sumFtesOnType / shiftsPerDay)
 *
 * (Shift structure: if 10 FTEs are on forklifts across 2 shifts, only
 * 5 are on-floor at any given time → 5 forklifts. Same for IT devices.)
 *
 * @param {Object} params
 * @param {Array} params.laborLines           — direct labor lines
 * @param {Period[]} params.periods           — scoped period axis
 * @param {number} params.annualOpHours       — from calc.operatingHours()
 * @param {number} params.shiftsPerDay        — from model.shifts.shiftsPerDay
 * @param {Object} [params.calcHeur]          — for overtimePct, absencePct
 * @param {Object|null} [params.marketLaborProfile] — Phase 4c monthly OT/abs
 * @param {Object} [params.ramp]              — RampProfile
 * @param {Object} [params.seasonality]       — SeasonalityProfile
 * @param {number} [params.volGrowthPct=0]
 * @param {Object} [params.indirectGenerator] — fn(state) → indirect lines,
 *                                              used for peak/avg HC implication
 * @param {Object} [params.state]             — for indirect generator input
 * @returns {{ months: Array, summary: Object }}
 */
export function computeMonthlyLaborView(params) {
  const {
    laborLines = [],
    periods = [],
    annualOpHours = 2080,
    shiftsPerDay = 1,
    calcHeur = {},
    marketLaborProfile = null,
    ramp = null,
    seasonality = null,
    volGrowthPct = 0,
    indirectGenerator = null,
    state = null,
  } = params;

  // Normalize seasonality — same treatment as buildMonthlyProjections
  let sProfile = seasonality;
  const sCheck = validateSeasonality(sProfile);
  if (!sCheck.valid && sProfile?.monthly_shares?.length === 12 && sCheck.sum > 0) {
    sProfile = { monthly_shares: sProfile.monthly_shares.map(v => v / sCheck.sum) };
  } else if (!sCheck.valid) {
    sProfile = { monthly_shares: Array(12).fill(1 / 12) };
  }

  const opHoursPerMonth = annualOpHours > 0 ? annualOpHours / 12 : 0;
  const shifts = Math.max(1, Math.floor(shiftsPerDay) || 1);

  // Only live months (period_index >= 0). Pre-go-live doesn't staff up.
  const live = (periods || []).filter(p => p.is_pre_go_live === false && p.period_type !== 'quarter' && p.period_type !== 'year');

  /** @type {Array<{period_index:number, calendar_year:number, calendar_month:number, label:string, total_fte:number, by_line:Object, by_mhe:Object, by_it:Object}>} */
  const months = [];

  for (const p of live) {
    const monthSinceGoLive = p.period_index + 1;
    const yearIdx = Math.floor(p.period_index / 12);
    // rampFactorForMonth crashes when ramp is null and monthSinceGoLive < 3
    // (it expects a RampProfile with wk1/2/4/8/12 anchors). If the caller
    // hasn't set a ramp, treat every month as fully ramped (1.0).
    const rampMult = ramp ? rampFactorForMonth(ramp, monthSinceGoLive) : 1.0;
    const seasonalShare = sProfile.monthly_shares[p.calendar_month - 1] ?? (1 / 12);
    const seasonalMult = seasonalShare * 12; // flat = 1.0
    const volMult = Math.pow(1 + (volGrowthPct || 0) / 100, yearIdx);

    const byLine = {};
    const byMhe = {};
    const byIt = {};
    let totalFte = 0;

    for (let i = 0; i < laborLines.length; i++) {
      const line = laborLines[i];
      const lineId = line.id != null ? String(line.id) : `idx_${i}`;
      // Effective hours for the calendar month — honors OT/absence profiles
      // AND the project-default calcHeur.overtimePct / absenceAllowancePct.
      const calMonth = (((p.calendar_month || 1) - 1) % 12 + 12) % 12;
      const lineSeasonMult = Array.isArray(line._season) && line._season.length === 12
        ? (Number(line._season[calMonth]) || 0) * 12 : seasonalMult;
      const hours = monthlyEffectiveHours(line, calMonth, calcHeur, marketLaborProfile)
                  * lineSeasonMult * rampMult * volMult;
      const fte = opHoursPerMonth > 0 ? (hours / opHoursPerMonth) : 0;

      byLine[lineId] = { fte, hours, activity: line.activity_name || '' };
      totalFte += fte;

      // Aggregate by MHE type + IT device — legacy `equipment_type` field is
      // a compat fallback for projects that pre-date the split.
      const mheType = line.mhe_type || line.equipment_type || '';
      if (mheType && mheType !== 'manual') {
        byMhe[mheType] = (byMhe[mheType] || 0) + fte;
      }
      const itDevice = line.it_device || '';
      if (itDevice) {
        byIt[itDevice] = (byIt[itDevice] || 0) + fte;
      }
    }

    months.push({
      period_index: p.period_index,
      calendar_year: p.calendar_year,
      calendar_month: p.calendar_month,
      label: p.label,
      total_fte: totalFte,
      by_line: byLine,
      by_mhe: byMhe,
      by_it: byIt,
    });
  }

  // ── SUMMARY: peak / avg / min across all contract months ──
  const safeFindPeakMonth = (keyFn) => {
    let best = null;
    for (const m of months) {
      const v = keyFn(m);
      if (best == null || v > best.v) best = { month: m, v };
    }
    return best;
  };
  const safeFindMinMonth = (keyFn) => {
    let best = null;
    for (const m of months) {
      const v = keyFn(m);
      if (best == null || v < best.v) best = { month: m, v };
    }
    return best;
  };

  const peakDirect = safeFindPeakMonth(m => m.total_fte) || { month: null, v: 0 };
  const minDirect = safeFindMinMonth(m => m.total_fte) || { month: null, v: 0 };
  const avgDirect = months.length ? months.reduce((s, m) => s + m.total_fte, 0) / months.length : 0;

  // ── Per-type roll-up for MHE and IT ──
  // For each equipment type, compute peak-month FTE (across all months),
  // avg-month FTE, min-month FTE, and the implied count at each level.
  const buildTypeSummary = (monthKey) => {
    /** @type {Object<string, {peakFte:number, avgFte:number, minFte:number, peakMonthLabel:string, minMonthLabel:string, peakCount:number, baselineCount:number, seasonalCount:number}>} */
    const out = {};
    // Collect all types that appear in any month
    const allTypes = new Set();
    for (const m of months) for (const t of Object.keys(m[monthKey] || {})) allTypes.add(t);
    for (const type of allTypes) {
      let peakFte = 0, peakLbl = '', minFte = Infinity, minLbl = '', sum = 0, count = 0;
      for (const m of months) {
        const v = (m[monthKey] && m[monthKey][type]) || 0;
        if (v > peakFte) { peakFte = v; peakLbl = m.label; }
        if (v < minFte)  { minFte  = v; minLbl  = m.label; }
        sum += v; count += 1;
      }
      if (!Number.isFinite(minFte)) minFte = 0;
      const avgFte = count > 0 ? sum / count : 0;
      const peakCount = Math.ceil(peakFte / shifts);
      const baselineCount = Math.ceil(minFte / shifts);  // min = what you need year-round
      out[type] = {
        peakFte, avgFte, minFte,
        peakMonthLabel: peakLbl, minMonthLabel: minLbl,
        peakCount, baselineCount,
        seasonalCount: Math.max(0, peakCount - baselineCount),  // short-term lease candidates
        avgCount: Math.ceil(avgFte / shifts),
      };
    }
    return out;
  };
  const byMheSummary = buildTypeSummary('by_mhe');
  const byItSummary  = buildTypeSummary('by_it');

  // ── Indirect staffing implication ──
  // Run autoGenerateIndirectLabor twice: once with peak direct FTE, once
  // with avg. Delta = seasonal indirect flex that might be rebalanced
  // via temps during peak.
  let indirectSummary = null;
  if (typeof indirectGenerator === 'function' && state) {
    try {
      const peakState = { ...state,
        laborLines: laborLines.map((l, i) => ({ ...l, annual_hours: (peakDirect.month?.by_line?.[l.id != null ? String(l.id) : `idx_${i}`]?.fte || 0) * annualOpHours })),
      };
      const avgState = { ...state,
        laborLines: laborLines.map((l, i) => {
          const lineId = l.id != null ? String(l.id) : `idx_${i}`;
          const avgFteThisLine = months.length
            ? months.reduce((s, m) => s + ((m.by_line?.[lineId]?.fte) || 0), 0) / months.length
            : 0;
          return { ...l, annual_hours: avgFteThisLine * annualOpHours };
        }),
      };
      const peakIndirect = indirectGenerator(peakState);
      const avgIndirect = indirectGenerator(avgState);
      const peakHc = peakIndirect.reduce((s, r) => s + (r.headcount || 0), 0);
      const avgHc = avgIndirect.reduce((s, r) => s + (r.headcount || 0), 0);
      // Merge by role name so we can show per-role peak vs avg
      const roleMap = {};
      for (const r of peakIndirect) roleMap[r.role_name] = { role: r.role_name, peakHc: r.headcount, avgHc: 0 };
      for (const r of avgIndirect) {
        if (!roleMap[r.role_name]) roleMap[r.role_name] = { role: r.role_name, peakHc: 0, avgHc: r.headcount };
        else roleMap[r.role_name].avgHc = r.headcount;
      }
      indirectSummary = {
        peakHc, avgHc,
        seasonalHc: Math.max(0, peakHc - avgHc),
        byRole: Object.values(roleMap).map(r => ({ ...r, seasonalHc: Math.max(0, r.peakHc - r.avgHc) })),
      };
    } catch (err) {
      console.warn('[CM] Monthly labor view: indirect generator failed', err);
    }
  }

  return {
    months,
    summary: {
      direct: {
        peakFte: peakDirect.v,
        peakMonthLabel: peakDirect.month?.label || '',
        avgFte: avgDirect,
        minFte: minDirect.v,
        minMonthLabel: minDirect.month?.label || '',
        shiftsPerDay: shifts,
      },
      byMhe: byMheSummary,
      byIt: byItSummary,
      indirect: indirectSummary,
    },
  };
}
