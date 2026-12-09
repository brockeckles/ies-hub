/**
 * IES Hub v3 — Cost Model Phase 3 Scenarios + SCD + Heuristics Engine
 *
 * Pure functions only. No DOM, no Supabase, no browser globals.
 * Persistence helpers (approveScenario / cloneScenario / snapshot fetchers)
 * live in api.js.
 *
 * Concepts:
 *   - A *scenario* groups one project under a deal with a lifecycle status
 *     (draft / review / approved / archived). Approved scenarios freeze all
 *     ref_* rate-card rows + heuristic catalog values into cost_model_rate_snapshots.
 *   - *Heuristics* are internal modeling assumptions (DSO/DPO, benefit load,
 *     ramp weeks, escalation rates, etc.) that drive the math beyond the
 *     external rate cards. They live in ref_design_heuristics + per-project
 *     jsonb override.
 *
 * Acceptance criteria (from roadmap):
 *   1. An approved scenario recomputes identically 6 months later even if
 *      ref_labor_rates has drifted since approval.
 *   2. compareScenarios(a, b) returns aligned deltas on every major KPI.
 *   3. Editing an approved scenario spawns a child scenario (copy-on-write).
 *   4. Every save writes a revision row with author + change_summary.
 *
 * @module tools/cost-model/calc.scenarios
 */

// S7 (2026-07-28): calc.channels is import-free (leaf), so this edge keeps
// the calc → monthly → scenarios chain one-directional and cycle-free.
import { getBlendedSeasonality } from './calc.channels.js?v=20261208-v5w';

// Engine-parity 2026-06-11: single wage-load (burden) default. MIRRORS
// calc.js DEFAULT_WAGE_LOAD_PCT — kept literal here to avoid the
// calc.js → calc.monthly.js → calc.scenarios.js import cycle; equality is
// pinned by test-cm-engine-parity.mjs. Was 35: the monthly engine consumed
// benefitLoadPct as its per-line burden fallback, so browser Y1 labor ran
// 35%-burdened vs the legacy engine's 30%.
const DEFAULT_WAGE_LOAD_PCT = 30;

// ============================================================
// PHASE 4e — TEMP/PERM RETENTION MIX (2026-06-12)
// ============================================================
// A `permanent` direct-labor line may carry `retention_mix_pct` — the share
// of its hours staffed by retained (permanent) employees. The remainder is
// staffed by temp-agency labor priced at base × (1 + markup), with NO wage
// load (per Brock 2026-04-20: the agency markup IS the full employer load).
// Lives here (leaf module) so calc.js AND calc.monthly.js import ONE
// implementation — parity by construction, no Local duplicates.

/**
 * Permanent share of a line's hours, as a fraction 0..1.
 *  - temp_agency lines → 0 (wholly temp; mix is ignored)
 *  - contractor lines  → 1 (mix N/A — contractors aren't agency temps)
 *  - permanent lines   → retention_mix_pct/100, default 1 (100% permanent,
 *    so existing models reprice nowhere)
 * opts.tempShareDeltaPp (What-If lever) shifts the mix toward temp by N
 * percentage points (negative = more permanent), clamped to 0..100.
 *
 * 2026-07-14 (Brock ruling — perm mix is a DEAL-WIDE attribute): resolution
 * is line value (legacy pinned data; the UI no longer writes it) →
 * opts.defaultPermMixPct (the deal-wide `perm_mix_pct` heuristic, editable
 * on Labor Factors + Assumptions) → 100. Default-house models reprice
 * nowhere: no deal-wide value + no line value = 100, exactly as before.
 *
 * @param {{employment_type?:string, retention_mix_pct?:number}} line
 * @param {{tempShareDeltaPp?:number, defaultPermMixPct?:number}} [opts]
 * @returns {number} fraction 0..1
 */
export function permMixFracForLine(line, opts = {}) {
  const empType = (line && line.employment_type) || 'permanent';
  if (empType === 'temp_agency') return 0;
  if (empType === 'contractor') return 1;
  const v = Number(line && line.retention_mix_pct);
  const dw = Number(opts && opts.defaultPermMixPct);
  let mixPct = Number.isFinite(v) ? Math.max(0, Math.min(100, v))
    : (Number.isFinite(dw) ? Math.max(0, Math.min(100, dw)) : 100);
  const delta = Number(opts && opts.tempShareDeltaPp) || 0;
  if (delta !== 0 && mixPct > 0) {
    // The lever only perturbs lines that participate in the mix system —
    // a 100%-perm line with no explicit retention_mix_pct set still shifts
    // (that's the point of the what-if), but pure-temp lines (mix 0) don't.
    mixPct = Math.max(0, Math.min(100, mixPct - delta));
  }
  return mixPct / 100;
}

/**
 * Agency markup fraction for the TEMP share of a line.
 * Resolution (2026-07-14, Brock ruling — agency markup is a DEAL-WIDE
 * commercial attribute; the UI no longer writes per-line values):
 *  - line value (>0)             — legacy pinned data + position pulls
 *  - opts.dealTempMarkupPct      — EXPLICIT deal-wide value (temp_markup_pct
 *    heuristic with used-source transient/override/snapshot). Outranks the
 *    market profile: an analyst who sets the deal's markup means it.
 *  - market temp_cost_premium_pct
 *  - opts.defaultTempMarkupPct   — house default (38)
 * Pure temp_agency lines now ride the SAME chain when their line value is
 * unset (pre-2026-07-14 they priced at +0% — never the real economics;
 * prod audit found zero such lines, so nothing repriced).
 *
 * @param {{employment_type?:string, temp_agency_markup_pct?:number}} line
 * @param {{dealTempMarkupPct?:number, marketTempPremiumPct?:number, defaultTempMarkupPct?:number}} [opts]
 * @returns {number} fraction (0.38 = +38%)
 */
export function tempMarkupFracForLine(line, opts = {}) {
  const lineV = Number(line && line.temp_agency_markup_pct);
  if (Number.isFinite(lineV) && lineV > 0) return lineV / 100;
  const deal = Number(opts && opts.dealTempMarkupPct);
  if (Number.isFinite(deal) && deal > 0) return deal / 100;
  const mkt = Number(opts && opts.marketTempPremiumPct);
  if (Number.isFinite(mkt) && mkt > 0) return mkt / 100;
  const def = Number(opts && opts.defaultTempMarkupPct);
  if (Number.isFinite(def) && def > 0) return def / 100;
  // Mixed lines always land on the house default — a 0-markup temp share
  // would price temps BELOW loaded perm (base wage, no load), which is
  // never the real economics. Display paths (no calcHeur in scope) thus
  // price identically to the engines.
  return DEFAULT_TEMP_MARKUP_PCT / 100;
}

/**
 * House default agency markup (heuristics §2.3 contractual wage load).
 * Mirrored as the `temp_markup_pct` heuristic default in
 * resolveCalcHeuristics — keep the two in sync.
 */
export const DEFAULT_TEMP_MARKUP_PCT = 38;

/**
 * 2026-07-14 — the deal's EXPLICIT agency markup, or null. Same
 * force-project-flat semantics as the OT/absence chains: a heuristic that
 * resolved from What-If transient / per-deal override / approval snapshot
 * is a deliberate deal-wide value and outranks the market profile; the
 * house default does not. Feed the result to tempMarkupFracForLine's
 * opts.dealTempMarkupPct.
 * @param {Object|null} calcHeur — resolveCalcHeuristics output
 * @returns {number|null}
 */
export function dealTempMarkupPct(calcHeur) {
  const src = calcHeur && calcHeur.used && calcHeur.used.temp_markup_pct;
  if (src === 'transient' || src === 'override' || src === 'snapshot') {
    const v = Number(calcHeur.tempMarkupPct);
    return Number.isFinite(v) ? v : null;
  }
  return null;
}

/**
 * Blend perm + temp loaded hourly rates for a line.
 * permLoaded = base × (1 + wageLoadFrac) + benefitsPerHr   [× permPtoMult]
 * tempLoaded = base × (1 + tempMarkupFrac) + benefitsPerHr [no load, no PTO]
 * Invariants pinned by tests:
 *  - mix=1 → exactly the legacy permanent rate
 *  - mix=0 → exactly the Phase 4a pure-temp rate (same markup)
 * benefitsPerHr rides both shares so those invariants hold both directions
 * (it is a rare legacy field; document, don't special-case).
 *
 * @param {Object} args
 * @param {number} args.baseRate
 * @param {number} args.wageLoadFrac    resolved by the calling engine
 * @param {number} args.benefitsPerHr
 * @param {number} args.mixFrac         from permMixFracForLine
 * @param {number} args.tempMarkupFrac  from tempMarkupFracForLine
 * @param {number} [args.permPtoMult=1] PTO headcount uplift, perm share only
 * @returns {number} blended loaded hourly rate
 */
export function blendLoadedRate({ baseRate, wageLoadFrac, benefitsPerHr, mixFrac, tempMarkupFrac, permPtoMult = 1 }) {
  const b = Number(baseRate) || 0;
  const ben = Number(benefitsPerHr) || 0;
  const mix = Math.max(0, Math.min(1, Number(mixFrac) ?? 1));
  const permLoaded = (b * (1 + (Number(wageLoadFrac) || 0)) + ben) * (Number(permPtoMult) || 1);
  if (mix >= 1) return permLoaded;
  const tempLoaded = b * (1 + (Number(tempMarkupFrac) || 0)) + ben;
  return mix * permLoaded + (1 - mix) * tempLoaded;
}

// ============================================================
// TYPEDEFS
// ============================================================

/**
 * @typedef {Object} HeuristicDef
 * @property {string} key
 * @property {string} label
 * @property {string} category        financial / working_capital / labor / ramp_seasonality / ops_escalation
 * @property {'percent'|'number'|'integer'|'enum'|'currency'} data_type
 * @property {string|null} unit
 * @property {number|null} default_value
 * @property {string|null} default_enum
 * @property {string[]|null} allowed_enums
 * @property {number|null} min_value
 * @property {number|null} max_value
 * @property {number} sort_order
 */

/**
 * @typedef {Object} Scenario
 * @property {number} id
 * @property {string|null} deal_id
 * @property {number|null} project_id
 * @property {number|null} parent_scenario_id
 * @property {string} scenario_label
 * @property {string|null} scenario_description
 * @property {boolean} is_baseline
 * @property {'draft'|'review'|'approved'|'archived'} status
 * @property {string|null} approved_at
 * @property {string|null} approved_by
 */

/**
 * @typedef {Object} RateSnapshot
 * @property {number} scenario_id
 * @property {'labor'|'facility'|'utility'|'equipment'|'overhead'|'heuristics'|'pricing_assumptions'|'periods'} rate_card_type
 * @property {string} rate_card_id
 * @property {string} rate_card_version_hash
 * @property {Object} snapshot_json
 */

// ============================================================
// HEURISTICS — merge catalog + per-project overrides
// ============================================================

/**
 * Read the effective value for a single heuristic given the catalog row +
 * the project's override jsonb. Overrides win over defaults. For enum
 * heuristics the default_enum string is returned; for all other types the
 * numeric default_value is returned. Overrides are always returned as-is.
 *
 * @param {HeuristicDef} def
 * @param {Object} overrides    cost_model_projects.heuristic_overrides
 * @returns {number|string|null}
 */
export function heuristicEffective(def, overrides) {
  if (!def || !def.key) return null;
  const o = overrides || {};
  if (Object.prototype.hasOwnProperty.call(o, def.key) && o[def.key] !== null && o[def.key] !== undefined && o[def.key] !== '') {
    return o[def.key];
  }
  if (def.data_type === 'enum') return def.default_enum ?? null;
  return def.default_value ?? null;
}

/**
 * Validate an override value against its catalog definition. Returns an
 * issue string or null. Used by the Assumptions UI before writing.
 *
 * @param {HeuristicDef} def
 * @param {*} value
 * @returns {string|null}
 */
export function validateHeuristic(def, value) {
  if (!def) return 'unknown heuristic';
  if (value === null || value === undefined || value === '') return null;
  if (def.data_type === 'enum') {
    if (!Array.isArray(def.allowed_enums) || !def.allowed_enums.includes(value)) {
      return `value must be one of: ${(def.allowed_enums || []).join(', ')}`;
    }
    return null;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return 'value must be a number';
  if (def.data_type === 'integer' && !Number.isInteger(n)) return 'value must be an integer';
  if (def.min_value !== null && def.min_value !== undefined && n < def.min_value) return `value must be ≥ ${def.min_value}`;
  if (def.max_value !== null && def.max_value !== undefined && n > def.max_value) return `value must be ≤ ${def.max_value}`;
  return null;
}

/**
 * Build a flat { key: effective_value } map for calc consumption. Used by
 * the monthly engine adapter so downstream code doesn't need to know about
 * catalog vs override resolution.
 *
 * @param {HeuristicDef[]} catalog
 * @param {Object} overrides
 * @returns {Object<string, number|string>}
 */
export function resolveHeuristics(catalog, overrides) {
  const out = {};
  for (const def of catalog || []) {
    out[def.key] = heuristicEffective(def, overrides);
  }
  return out;
}

/**
 * Count how many overrides differ from their catalog default. Used by the
 * status chip ("3 overrides") and the revision diff.
 *
 * @param {HeuristicDef[]} catalog
 * @param {Object} overrides
 * @returns {number}
 */
export function countOverrideChanges(catalog, overrides) {
  const o = overrides || {};
  let n = 0;
  for (const def of catalog || []) {
    if (!Object.prototype.hasOwnProperty.call(o, def.key)) continue;
    if (o[def.key] === null || o[def.key] === undefined || o[def.key] === '') continue;
    const def_val = def.data_type === 'enum' ? def.default_enum : def.default_value;
    if (String(o[def.key]) !== String(def_val)) n += 1;
  }
  return n;
}

// ============================================================
// RATE-CARD HASHING
// ============================================================

/**
 * Deterministic rate-card hash. Client-side mirror of the Postgres
 * md5(col1 || '|' || col2 || ...) triggers, so we can show a version
 * badge in the UI without re-querying Supabase. Column order matches the
 * trigger definitions for each table.
 *
 * Returns an md5-looking string of the concatenated values. In the
 * browser we use SubtleCrypto when available; in Node tests we use
 * require('crypto'). Callers that don't care about exact md5 equality can
 * just use the returned string as an opaque identifier.
 *
 * @param {string} cardType    one of labor | facility | utility | overhead | equipment
 * @param {Object} row
 * @returns {string}           deterministic hash (32 hex chars when md5 available)
 */
export function computeRateCardHash(cardType, row) {
  const parts = selectHashColumns(cardType, row);
  const joined = parts.join('|');
  return md5Hex(joined);
}

/** Internal: pick the hash-relevant columns per table in trigger order. */
function selectHashColumns(cardType, row) {
  const r = row || {};
  const s = v => (v === null || v === undefined) ? '' : String(v);
  switch (cardType) {
    case 'labor':
      return [
        s(r.market_id),
        s(r.role_name),
        s(r.role_category),
        s(r.hourly_rate),
        s(r.burden_pct),
        s(r.benefits_per_hour),
        s(r.overtime_multiplier),
        s(r.shift_differential_pct),
        s(r.annual_hours),
        s(r.default_benefit_load_pct),
        s(r.default_bonus_pct),
        s(r.annual_escalation_pct),
        s(r.effective_date),
      ];
    case 'facility':
      return [
        s(r.market_id),
        s(r.building_type),
        s(r.lease_rate_psf_yr),
        s(r.cam_rate_psf_yr),
        s(r.tax_rate_psf_yr),
        s(r.insurance_rate_psf_yr),
        s(r.build_out_psf),
        s(r.clear_height_ft),
        s(r.dock_door_cost),
        s(r.effective_date),
      ];
    case 'utility':
      return [
        s(r.market_id),
        s(r.electricity_kwh),
        s(r.natural_gas_therm),
        s(r.water_per_kgal),
        s(r.trash_monthly),
        s(r.telecom_monthly),
        s(r.avg_monthly_per_sqft),
        s(r.effective_date),
      ];
    case 'overhead':
      return [
        s(r.category),
        s(r.description),
        s(r.monthly_cost),
        s(r.cost_type),
        s(r.per_unit),
        s(r.effective_date),
      ];
    case 'equipment':
      return [
        s(r.name),
        s(r.category),
        s(r.subcategory),
        s(r.purchase_cost),
        s(r.monthly_lease_cost),
        s(r.monthly_maintenance),
        s(r.useful_life_years),
        s(r.depreciation_method),
        s(r.annual_escalation_pct),
        s(r.effective_date),
      ];
    default:
      return [s(cardType), JSON.stringify(r)];
  }
}

/** Internal: md5 hex digest. Works in browser (SubtleCrypto) and Node. */
function md5Hex(s) {
  // Node path — use crypto if available
  try {
    if (typeof globalThis !== 'undefined' && globalThis.process && globalThis.process.versions?.node) {
      // eslint-disable-next-line
      const c = require('crypto');
      return c.createHash('md5').update(s).digest('hex');
    }
  } catch (_) { /* fall through */ }
  // Browser fallback — custom md5 (small, deterministic). Matches RFC 1321.
  return md5Fallback(s);
}

/**
 * Pure-JS md5 fallback for browsers without crypto. ~1.5kb but no deps.
 * Derived from public-domain implementation at https://github.com/blueimp/JavaScript-MD5
 * (credit: Sebastian Tschan, MIT licensed).
 */
function md5Fallback(s) {
  function toWords(str) {
    const u8 = new TextEncoder().encode(str);
    const words = new Array(((u8.length + 8) >> 6) * 16 + 16).fill(0);
    for (let i = 0; i < u8.length; i++) words[i >> 2] |= u8[i] << ((i & 3) << 3);
    words[u8.length >> 2] |= 0x80 << ((u8.length & 3) << 3);
    words[words.length - 2] = u8.length << 3;
    return words;
  }
  function add32(a, b) { return (a + b) & 0xffffffff; }
  function rol(x, n) { return (x << n) | (x >>> (32 - n)); }
  function cmn(q, a, b, x, s, t) { return add32(rol(add32(add32(a, q), add32(x, t)), s), b); }
  function ff(a, b, c, d, x, s, t) { return cmn((b & c) | ((~b) & d), a, b, x, s, t); }
  function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & (~d)), a, b, x, s, t); }
  function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
  function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | (~d)), a, b, x, s, t); }

  const x = toWords(s);
  let a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
  for (let i = 0; i < x.length; i += 16) {
    const aa = a, bb = b, cc = c, dd = d;
    a = ff(a, b, c, d, x[i],       7,  -680876936);
    d = ff(d, a, b, c, x[i + 1],  12,  -389564586);
    c = ff(c, d, a, b, x[i + 2],  17,   606105819);
    b = ff(b, c, d, a, x[i + 3],  22, -1044525330);
    a = ff(a, b, c, d, x[i + 4],   7,  -176418897);
    d = ff(d, a, b, c, x[i + 5],  12,  1200080426);
    c = ff(c, d, a, b, x[i + 6],  17, -1473231341);
    b = ff(b, c, d, a, x[i + 7],  22,   -45705983);
    a = ff(a, b, c, d, x[i + 8],   7,  1770035416);
    d = ff(d, a, b, c, x[i + 9],  12, -1958414417);
    c = ff(c, d, a, b, x[i + 10], 17,      -42063);
    b = ff(b, c, d, a, x[i + 11], 22, -1990404162);
    a = ff(a, b, c, d, x[i + 12],  7,  1804603682);
    d = ff(d, a, b, c, x[i + 13], 12,   -40341101);
    c = ff(c, d, a, b, x[i + 14], 17, -1502002290);
    b = ff(b, c, d, a, x[i + 15], 22,  1236535329);

    a = gg(a, b, c, d, x[i + 1],   5,  -165796510);
    d = gg(d, a, b, c, x[i + 6],   9, -1069501632);
    c = gg(c, d, a, b, x[i + 11], 14,   643717713);
    b = gg(b, c, d, a, x[i],      20,  -373897302);
    a = gg(a, b, c, d, x[i + 5],   5,  -701558691);
    d = gg(d, a, b, c, x[i + 10],  9,    38016083);
    c = gg(c, d, a, b, x[i + 15], 14,  -660478335);
    b = gg(b, c, d, a, x[i + 4],  20,  -405537848);
    a = gg(a, b, c, d, x[i + 9],   5,   568446438);
    d = gg(d, a, b, c, x[i + 14],  9, -1019803690);
    c = gg(c, d, a, b, x[i + 3],  14,  -187363961);
    b = gg(b, c, d, a, x[i + 8],  20,  1163531501);
    a = gg(a, b, c, d, x[i + 13],  5, -1444681467);
    d = gg(d, a, b, c, x[i + 2],   9,   -51403784);
    c = gg(c, d, a, b, x[i + 7],  14,  1735328473);
    b = gg(b, c, d, a, x[i + 12], 20, -1926607734);

    a = hh(a, b, c, d, x[i + 5],   4,     -378558);
    d = hh(d, a, b, c, x[i + 8],  11, -2022574463);
    c = hh(c, d, a, b, x[i + 11], 16,  1839030562);
    b = hh(b, c, d, a, x[i + 14], 23,   -35309556);
    a = hh(a, b, c, d, x[i + 1],   4, -1530992060);
    d = hh(d, a, b, c, x[i + 4],  11,  1272893353);
    c = hh(c, d, a, b, x[i + 7],  16,  -155497632);
    b = hh(b, c, d, a, x[i + 10], 23, -1094730640);
    a = hh(a, b, c, d, x[i + 13],  4,   681279174);
    d = hh(d, a, b, c, x[i],      11,  -358537222);
    c = hh(c, d, a, b, x[i + 3],  16,  -722521979);
    b = hh(b, c, d, a, x[i + 6],  23,    76029189);
    a = hh(a, b, c, d, x[i + 9],   4,  -640364487);
    d = hh(d, a, b, c, x[i + 12], 11,  -421815835);
    c = hh(c, d, a, b, x[i + 15], 16,   530742520);
    b = hh(b, c, d, a, x[i + 2],  23,  -995338651);

    a = ii(a, b, c, d, x[i],       6,  -198630844);
    d = ii(d, a, b, c, x[i + 7],  10,  1126891415);
    c = ii(c, d, a, b, x[i + 14], 15, -1416354905);
    b = ii(b, c, d, a, x[i + 5],  21,   -57434055);
    a = ii(a, b, c, d, x[i + 12],  6,  1700485571);
    d = ii(d, a, b, c, x[i + 3],  10, -1894986606);
    c = ii(c, d, a, b, x[i + 10], 15,    -1051523);
    b = ii(b, c, d, a, x[i + 1],  21, -2054922799);
    a = ii(a, b, c, d, x[i + 8],   6,  1873313359);
    d = ii(d, a, b, c, x[i + 15], 10,   -30611744);
    c = ii(c, d, a, b, x[i + 6],  15, -1560198380);
    b = ii(b, c, d, a, x[i + 13], 21,  1309151649);
    a = ii(a, b, c, d, x[i + 4],   6,  -145523070);
    d = ii(d, a, b, c, x[i + 11], 10, -1120210379);
    c = ii(c, d, a, b, x[i + 2],  15,   718787259);
    b = ii(b, c, d, a, x[i + 9],  21,  -343485551);

    a = add32(a, aa); b = add32(b, bb); c = add32(c, cc); d = add32(d, dd);
  }
  const hex = v => {
    let out = '';
    for (let j = 0; j < 4; j++) {
      const byte = (v >>> (j * 8)) & 0xff;
      out += ((byte >>> 4) & 0x0f).toString(16) + (byte & 0x0f).toString(16);
    }
    return out;
  };
  return hex(a) + hex(b) + hex(c) + hex(d);
}

// ============================================================
// SCENARIO RATE LOADING — frozen vs live
// ============================================================

/**
 * Decide whether to load rates from snapshots or live ref_* tables.
 * Called before calc runs. If the scenario is approved AND snapshots exist,
 * the calc engine MUST use snapshots — that's the whole point of Phase 3.
 *
 * @param {Scenario} scenario
 * @param {{ live: Object, snapshots: RateSnapshot[] }} payload
 * @returns {{ source: 'snapshot'|'live', rates: Object<string, Object[]> }}
 */
export function loadScenarioRates(scenario, payload) {
  const live = payload?.live || {};
  const snapshots = Array.isArray(payload?.snapshots) ? payload.snapshots : [];
  const hasSnaps = snapshots.length > 0;
  const isApproved = scenario && scenario.status === 'approved';
  if (isApproved && hasSnaps) {
    return { source: 'snapshot', rates: groupSnapshotsByType(snapshots) };
  }
  return { source: 'live', rates: live };
}

/** Group a flat snapshot list into { labor: [...], facility: [...], ... }. */
function groupSnapshotsByType(snapshots) {
  const out = {};
  for (const s of snapshots) {
    const bucket = bucketForRateType(s.rate_card_type);
    if (!out[bucket]) out[bucket] = [];
    // Use the frozen JSON as the "row"; preserves every column the scenario
    // saw at approval time.
    const row = { ...(s.snapshot_json || {}) };
    row._version_hash = s.rate_card_version_hash;
    row._captured_at = s.captured_at;
    out[bucket].push(row);
  }
  return out;
}

function bucketForRateType(t) {
  switch (t) {
    case 'labor': return 'labor';
    case 'facility': return 'facility';
    case 'utility': return 'utility';
    case 'overhead': return 'overhead';
    case 'equipment': return 'equipment';
    case 'heuristics': return 'heuristics';
    default: return t;
  }
}

// ============================================================
// SCENARIO COMPARISON
// ============================================================

/**
 * Row-by-row delta between two scenario output bundles. Each bundle is the
 * return value of monthlyProjectionView() from calc.monthly.js plus an
 * aggregate summary built by the UI. The compare function returns a
 * normalized structure suitable for side-by-side rendering.
 *
 * @param {Object} a  { label, summary, monthly }
 * @param {Object} b  { label, summary, monthly }
 * @returns {Object}  { kpiDelta: {...}, monthlyDelta: [{...}] }
 */
export function compareScenarios(a, b) {
  const kpiKeys = [
    'total_revenue', 'total_opex', 'ebitda', 'ebit',
    'net_income', 'capex', 'npv', 'irr', 'payback_months',
  ];
  const aSum = a?.summary || {};
  const bSum = b?.summary || {};
  const kpiDelta = {};
  for (const k of kpiKeys) {
    const av = numOr0(aSum[k]);
    const bv = numOr0(bSum[k]);
    const diff = bv - av;
    const pct = av !== 0 ? (diff / Math.abs(av)) * 100 : null;
    kpiDelta[k] = { a: av, b: bv, diff, pct_change: pct };
  }
  const aMonthly = Array.isArray(a?.monthly) ? a.monthly : [];
  const bMonthly = Array.isArray(b?.monthly) ? b.monthly : [];
  const byIdx = new Map();
  for (const row of aMonthly) byIdx.set(row.period_index, { a: row, b: null });
  for (const row of bMonthly) {
    const cur = byIdx.get(row.period_index) || { a: null, b: null };
    cur.b = row;
    byIdx.set(row.period_index, cur);
  }
  const monthlyDelta = [];
  const indices = Array.from(byIdx.keys()).sort((x, y) => x - y);
  for (const idx of indices) {
    const { a: ra, b: rb } = byIdx.get(idx);
    monthlyDelta.push({
      period_index: idx,
      period_label: rb?.period_label || ra?.period_label || '',
      revenue:    deltaCell(ra?.revenue, rb?.revenue),
      opex:       deltaCell(ra?.opex, rb?.opex),
      ebitda:     deltaCell(ra?.ebitda, rb?.ebitda),
      net_income: deltaCell(ra?.net_income, rb?.net_income),
      free_cash_flow: deltaCell(ra?.free_cash_flow, rb?.free_cash_flow),
    });
  }
  return { kpiDelta, monthlyDelta };
}

function numOr0(x) { const n = Number(x); return Number.isFinite(n) ? n : 0; }
function deltaCell(a, b) {
  const av = numOr0(a), bv = numOr0(b);
  return { a: av, b: bv, diff: bv - av, pct_change: av !== 0 ? ((bv - av) / Math.abs(av)) * 100 : null };
}

// ============================================================
// LIFECYCLE PAYLOADS
// ============================================================

/**
 * Return the payload shape the UI should POST via api.approveScenario.
 * Keeping this pure lets the tests assert shape without touching Supabase.
 *
 * @param {number} scenarioId
 * @param {string|null} userEmail
 * @returns {{ p_scenario_id: number, p_user_email: string|null }}
 */
export function buildApprovalPayload(scenarioId, userEmail) {
  if (!scenarioId || !Number.isInteger(Number(scenarioId))) {
    throw new Error('buildApprovalPayload: scenarioId must be an integer');
  }
  return {
    p_scenario_id: Number(scenarioId),
    p_user_email: userEmail || null,
  };
}

/**
 * Given a source scenario, produce the "child scenario" header. The UI will
 * call this, insert the new scenario row (with parent_scenario_id), clone
 * the project + line rows, and re-link.
 *
 * @param {Scenario} source
 * @param {string|null} newLabel
 * @returns {Object}   partial cost_model_scenarios row
 */
export function spawnChildPayload(source, newLabel) {
  if (!source || !source.id) throw new Error('spawnChildPayload: source scenario required');
  return {
    deal_id: source.deal_id || null,
    parent_scenario_id: source.id,
    scenario_label: (newLabel && String(newLabel).trim()) || `${source.scenario_label || 'Scenario'} (child)`,
    is_baseline: false,
    status: 'draft',
  };
}

/**
 * Shape a revision row. The caller supplies inputs/outputs; this just
 * normalizes and adds a monotonic revision_number from the previous count.
 *
 * @param {number} scenarioId
 * @param {number} previousRevisionNumber
 * @param {string|null} changedBy
 * @param {string} summary
 * @param {Object} inputs
 * @param {Object} outputs
 * @returns {Object}
 */
export function buildRevisionRow(scenarioId, previousRevisionNumber, changedBy, summary, inputs, outputs) {
  if (!scenarioId) throw new Error('buildRevisionRow: scenarioId required');
  const next = Number.isInteger(previousRevisionNumber) ? previousRevisionNumber + 1 : 1;
  return {
    scenario_id: Number(scenarioId),
    revision_number: next,
    changed_by: changedBy || null,
    change_summary: summary || '(unspecified)',
    inputs_json: inputs || {},
    outputs_json: outputs || {},
  };
}

// ============================================================
// EFFECTIVE RATE LOOKUP (current vs superseded)
// ============================================================

/**
 * Build the heuristic map that the monthly calc engine should consume,
 * applying the full resolution chain:
 *
 *   approved-snapshot  →  project override jsonb  →  project column
 *
 * `snapshots` is the grouped output of loadScenarioRates (already filtered
 * for heuristics), `overrides` is the project's live heuristic_overrides
 * jsonb, and `projectCols` is an object carrying the legacy flat fields
 * (taxRate, dsoDays, etc.) — the last-resort defaults.
 *
 * Returns a record with the keys the calc layer expects, using canonical
 * units matching buildYearlyProjections (percent values are raw %, not
 * fractions — 25 means 25%).
 *
 * Phase 5b: accepts an optional `transient` overlay that wins over BOTH
 * snapshot and override — used by the What-If Studio sliders to preview
 * values before the user commits them.
 *
 * @param {Scenario|null} scenario
 * @param {{ heuristics?: Object[] }|null} snapshots  Output of loadScenarioRates
 * @param {Object|null} overrides                    project.heuristic_overrides
 * @param {Object} projectCols                       fallback bag
 * @param {Object} [transient]                       Phase 5b — highest-priority overlay
 * @returns {{
 *   taxRatePct: number, dsoDays: number, dpoDays: number,
 *   laborPayableDays: number, laborEscPct: number, costEscPct: number,
 *   equipmentEscPct: number, facilityEscPct: number,
 *   volGrowthPct: number, targetMarginPct: number,
 *   preGoLiveMonths: number, absenceAllowancePct: number,
 *   benefitLoadPct: number, overtimePct: number, bonusPct: number,
 *   shift2PremiumPct: number, shift3PremiumPct: number,
 *   rampWeeksLow: number, rampWeeksMed: number, rampWeeksHigh: number,
 *   unitsPerTruck: number, dockSfPerDoor: number, rackHoneycombPct: number,
 *   source: 'snapshot'|'override'|'default', used: Object<string, string>
 * }}
 */
export function resolveCalcHeuristics(scenario, snapshots, overrides, projectCols, transient) {
  const heuristicsSnap = snapshots && Array.isArray(snapshots.heuristics) ? snapshots.heuristics : [];
  const o = overrides || {};
  const p = projectCols || {};
  const t = transient || {};
  const fromSnap = new Map();
  const snapOverridden = new Set();
  for (const row of heuristicsSnap) {
    // snapshot_json shape (from approve_scenario RPC):
    //   { key, label, category, default_value, default_enum, override, effective }
    if (!row || !row.key) continue;
    // prefer .effective (what was in force at approval); fall back to default_value
    let v = row.effective;
    if (v === undefined || v === null) v = row.default_value ?? row.default_enum;
    fromSnap.set(row.key, v);
    if (row.override !== undefined && row.override !== null && row.override !== '') snapOverridden.add(row.key);
  }
  const isApproved = scenario && scenario.status === 'approved' && fromSnap.size > 0;
  const used = {};
  function pick(key, fallback) {
    // Phase 5b: transient overlay wins even on approved scenarios (it's a
    // preview — the user hasn't committed, so no compliance concern).
    if (Object.prototype.hasOwnProperty.call(t, key) && t[key] !== null && t[key] !== undefined && t[key] !== '') {
      used[key] = 'transient'; return t[key];
    }
    // Rate-lock parity (2026-12-09): approve_scenario snapshots
    // COALESCE(heuristic_override, catalog default) and never sees the
    // model's own project columns (financial.*, laborCosting.overtimePct).
    // Taking the snapshot for a key that had NO override at approval
    // silently swapped the model's value for the catalog default, so
    // approving moved the numbers. It also tagged every key 'snapshot',
    // which forces OT/absence/temp markup flat (dropping the market
    // monthly profile) and turns off escalation schedules. The snapshot now
    // wins only for keys that were OVERRIDDEN at approval; every other key
    // resolves exactly as it does live (project column, then code default),
    // so approving changes no numbers (test-cm-rate-lock-parity.mjs).
    if (isApproved && snapOverridden.has(key)) {
      used[key] = 'snapshot'; return fromSnap.get(key);
    }
    if (Object.prototype.hasOwnProperty.call(o, key) && o[key] !== null && o[key] !== undefined && o[key] !== '') {
      used[key] = 'override'; return o[key];
    }
    used[key] = 'default';
    return fallback;
  }
  const n = (x, d = 0) => { const v = Number(x); return Number.isFinite(v) ? v : d; };
  return {
    // Financial
    taxRatePct:           n(pick('tax_rate_pct',            p.taxRate           ?? 25),   25),
    targetMarginPct:      n(pick('target_margin_pct',       p.targetMargin      ?? 12),   12),
    volGrowthPct:         n(pick('annual_volume_growth_pct', p.volumeGrowth      ?? 0),   0),
    // 2026-04-21: the What-If discount-rate slider was landing in the transient
    // overlay but resolveCalcHeuristics didn't surface it, so calcHeur.discountRatePct
    // was always undefined and computeFinancialMetrics silently fell back to its 10%
    // default. Slider appeared to "do nothing." Ditto reinvestRatePct. Now surfaced.
    discountRatePct:      n(pick('discount_rate_pct',       p.discountRate      ?? 10),   10),
    reinvestRatePct:      n(pick('reinvest_rate_pct',       p.reinvestRate      ?? 8),    8),
    // Working Capital
    dsoDays:              n(pick('dso_days',                p.dsoDays           ?? 30),   30),
    dpoDays:              n(pick('dpo_days',                p.dpoDays           ?? 30),   30),
    laborPayableDays:     n(pick('labor_payable_days',      p.laborPayableDays  ?? 14),   14),
    preGoLiveMonths:      n(pick('pre_go_live_months',      p.preGoLiveMonths   ?? 0),    0),
    // Labor
    benefitLoadPct:       n(pick('benefit_load_pct',        p.benefitLoad       ?? DEFAULT_WAGE_LOAD_PCT), DEFAULT_WAGE_LOAD_PCT),
    bonusPct:             n(pick('bonus_pct',               p.bonus             ?? 0),    0),
    overtimePct:          n(pick('overtime_pct',            p.overtime          ?? 5),    5),
    absenceAllowancePct:  n(pick('absence_allowance_pct',   p.absenceAllowance  ?? 12),   12),
    shift2PremiumPct:     n(pick('shift_2_premium_pct',     p.shift2Premium     ?? 10),   10),
    shift3PremiumPct:     n(pick('shift_3_premium_pct',     p.shift3Premium     ?? 15),   15),
    laborEscPct:          n(pick('labor_escalation_pct',    p.laborEscalation   ?? 3),    3),
    // 2026-06-12 Phase 4e: agency markup default for the temp share of
    // mixed lines (heuristics §2.3 contractual wage load — 38%) + the
    // What-If "shift N pp of perm hours to temp" lever (transient-first).
    tempMarkupPct:        n(pick('temp_markup_pct',         p.tempMarkup        ?? DEFAULT_TEMP_MARKUP_PCT), DEFAULT_TEMP_MARKUP_PCT),
    tempShareDeltaPp:     n(pick('temp_share_delta_pp',     0),                           0),
    // 2026-07-14 (Brock ruling): perm mix is deal-wide — % of direct hours
    // staffed permanent; remainder priced as temp at the agency markup.
    // Default 100 = the engines' own fallback, so default-house models
    // reprice nowhere. Editable on Labor Factors + the Assumptions register.
    permMixPct:           n(pick('perm_mix_pct',            100),                         100),
    // 2026-06-12 Phase 4f: Y1 learning-curve productivity factors by
    // complexity tier (were hardcoded LEARNING_CURVE_FACTORS in calc.js —
    // roadmap Phase 4 wanted these data-driven/analyst-editable; the
    // heuristics catalog is the hub's override-able home for that, not
    // ref_allowance_profiles, which models facility ENVIRONMENT ramp).
    learningCurveY1LowPct:  n(pick('learning_curve_y1_low_pct',  95), 95),
    learningCurveY1MedPct:  n(pick('learning_curve_y1_med_pct',  85), 85),
    learningCurveY1HighPct: n(pick('learning_curve_y1_high_pct', 75), 75),
    // 2026-06-12: UPH productivity growth (escalation.uph_yoy). IES policy
    // default 3% (assumes active MOST engineered-standards program);
    // adjustable per project via What-If slider / heuristic override.
    uphYoyPct:            n(pick('uph_yoy_pct',              p.uphYoy            ?? 3),    3),
    // Ramp + Seasonality
    rampWeeksLow:         n(pick('ramp_weeks_low',          p.rampWeeksLow      ?? 2),    2),
    rampWeeksMed:         n(pick('ramp_weeks_med',          p.rampWeeksMed      ?? 4),    4),
    rampWeeksHigh:        n(pick('ramp_weeks_high',         p.rampWeeksHigh     ?? 8),    8),
    // Ops + Escalation
    equipmentEscPct:      n(pick('equipment_escalation_pct', p.equipmentEscalation ?? 3), 3),
    facilityEscPct:       n(pick('facility_escalation_pct',  p.facilityEscalation  ?? 3), 3),
    // 2026-04-21 audit: was `pick('facility_escalation_pct', ...)` — a
    // copy-paste typo that silently tied general cost escalation to the
    // facility key. Routing through `cost_escalation_pct` (with legacy
    // fallbacks) lets a user tune general-cost escalation independent of
    // facility.
    costEscPct:           n(pick('cost_escalation_pct',      p.costEscalation ?? p.annualEscalation ?? 3), 3),
    unitsPerTruck:        n(pick('units_per_truck',          p.unitsPerTruck      ?? 25000), 25000),
    dockSfPerDoor:        n(pick('dock_sf_per_door',         p.dockSfPerDoor      ?? 700),   700),
    rackHoneycombPct:     n(pick('rack_honeycomb_pct',       p.rackHoneycomb      ?? 20),    20),
    // Meta
    source: isApproved ? 'snapshot' : (Object.keys(o).length ? 'mixed' : 'default'),
    used,
  };
}

// ============================================================
// PHASE 4b — MONTHLY LABOR PROFILES (OT + absence)
// ============================================================

/**
 * Resolve the OT% for a labor line in a specific calendar month.
 * Resolution chain:
 *   per-line monthly profile → market profile (Phase 4c) → project flat
 *
 * @param {{ monthly_overtime_profile?: number[]|null }} line
 * @param {number} monthIndex                   0-11 (0 = January)
 * @param {{ peak_month_overtime_pct?: number[]|null }|null} marketProfile
 * @param {number} fallbackPct                  project flat (e.g. 5 for 5%)
 * @returns {number}                             percent (e.g. 12 for 12%)
 */
export function monthlyOvertimePct(line, monthIndex, marketProfile, fallbackPct, forceProjectFlat) {
  const m = ((Number(monthIndex) % 12) + 12) % 12;
  const fromLine = Array.isArray(line?.monthly_overtime_profile) && line.monthly_overtime_profile.length === 12
    ? line.monthly_overtime_profile[m]
    : null;
  if (fromLine !== null && fromLine !== undefined) {
    // Per-line monthly profile always wins — that's an explicit per-line authoring decision.
    return Number(fromLine) * 100;
  }
  // 2026-04-30 PM (item 5 fix): when forceProjectFlat=true, the project-flat
  // fallbackPct came from a What-If transient or a heuristic_overrides entry —
  // both are explicit user choices. Skip the market profile so the slider /
  // override actually moves the labor cost. Without this branch the market's
  // peak_month_overtime_pct array always wins and the What-If OT slider is dead.
  if (forceProjectFlat) {
    return Number(fallbackPct) || 0;
  }
  const fromMarket = marketProfile && Array.isArray(marketProfile.peak_month_overtime_pct) && marketProfile.peak_month_overtime_pct.length === 12
    ? marketProfile.peak_month_overtime_pct[m]
    : null;
  if (fromMarket !== null && fromMarket !== undefined) {
    return Number(fromMarket) * 100;
  }
  return Number(fallbackPct) || 0;
}

/**
 * Resolve absence% for a labor line in a specific calendar month.
 * Same resolution chain as monthlyOvertimePct.
 *
 * @param {{ monthly_absence_profile?: number[]|null }} line
 * @param {number} monthIndex
 * @param {{ peak_month_absence_pct?: number[]|null }|null} marketProfile
 * @param {number} fallbackPct
 * @returns {number}
 */
export function monthlyAbsencePct(line, monthIndex, marketProfile, fallbackPct, forceProjectFlat) {
  const m = ((Number(monthIndex) % 12) + 12) % 12;
  const fromLine = Array.isArray(line?.monthly_absence_profile) && line.monthly_absence_profile.length === 12
    ? line.monthly_absence_profile[m]
    : null;
  if (fromLine !== null && fromLine !== undefined) return Number(fromLine) * 100;
  // Same explicit-override semantics as monthlyOvertimePct (item 5 sister fix).
  if (forceProjectFlat) {
    return Number(fallbackPct) || 0;
  }
  const fromMarket = marketProfile && Array.isArray(marketProfile.peak_month_absence_pct) && marketProfile.peak_month_absence_pct.length === 12
    ? marketProfile.peak_month_absence_pct[m]
    : null;
  if (fromMarket !== null && fromMarket !== undefined) return Number(fromMarket) * 100;
  return Number(fallbackPct) || 0;
}

/**
 * Effective monthly hours for a labor line, accounting for OT and absence.
 * Base hours = annual_hours / 12. Then:
 *   effective = base × (1 + OT/100) × (1 - absence/100)
 *
 * @param {{ annual_hours?: number, monthly_overtime_profile?, monthly_absence_profile? }} line
 * @param {number} monthIndex                                    0-11
 * @param {{ overtimePct: number, absenceAllowancePct: number }} calcHeur   from resolveCalcHeuristics
 * @param {Object|null} marketProfile                            optional Phase 4c lookup
 * @returns {number}
 */
export function monthlyEffectiveHours(line, monthIndex, calcHeur, marketProfile) {
  const baseAnnual = Number(line?.annual_hours) || 0;
  if (baseAnnual === 0) return 0;
  // 2026-04-30 PM (item 5): when calcHeur.overtimePct came from a What-If
  // transient or an explicit heuristic_overrides entry, force the project-flat
  // value to win over the market profile. resolveCalcHeuristics records the
  // source in calcHeur.used.<key>; values 'transient' / 'override' / 'snapshot'
  // are all deliberate overrides, 'default' is not.
  const otSrc = calcHeur?.used?.overtime_pct;
  const absSrc = calcHeur?.used?.absence_allowance_pct;
  const otForce  = otSrc  === 'transient' || otSrc  === 'override' || otSrc  === 'snapshot';
  const absForce = absSrc === 'transient' || absSrc === 'override' || absSrc === 'snapshot';
  const otPct = monthlyOvertimePct(line, monthIndex, marketProfile, calcHeur?.overtimePct ?? 0, otForce);
  const absPct = monthlyAbsencePct(line, monthIndex, marketProfile, calcHeur?.absenceAllowancePct ?? 0, absForce);
  const baseMonthly = baseAnnual / 12;
  // 2026-04-29 OT-fix: tooltip says "Each OT hour costs 1.5×" — that means
  // OT hours add a 0.5× PREMIUM, not a full 1.0× extra. Old formula treated
  // 5% OT as 5% extra hours at base rate (5% labor bump). Correct math:
  // 5% of hours at 1.5× = 5% × 0.5 premium = 2.5% labor bump. Matches the
  // annual-path semantics in calc.js `directLineAnnual` (otMult = 1 + ot * 0.5).
  return baseMonthly * (1 + (otPct / 100) * 0.5) * (1 - absPct / 100);
}

/**
 * Sum monthlyEffectiveHours across all 12 months. Useful for proving
 * that the sum-of-monthly equals annual_hours when both OT and absence
 * profiles are flat at the project default.
 *
 * @param {Object} line
 * @param {Object} calcHeur
 * @param {Object|null} marketProfile
 * @returns {number}
 */
export function annualEffectiveHoursFromMonthly(line, calcHeur, marketProfile) {
  let total = 0;
  for (let m = 0; m < 12; m++) total += monthlyEffectiveHours(line, m, calcHeur, marketProfile);
  return total;
}

/**
 * P1-2 (2026-07-02 assessment): build the ONE labor-opts bag for the ANNUAL
 * pricing path — computeSummary → totalLaborCost and computePricingSnapshot
 * → computeBucketCosts — resolved from the SAME source fields the monthly
 * expense engine reads (computeMonthlyLaborFromLines / monthlyEffectiveHours).
 *
 * Why: recommended pricing derives from the annual path while the P&L
 * expense comes from the monthly engine. The labor drivers — the market
 * temp premium (`temp_cost_premium_pct`), OT/absence, and the What-If
 * `temp_share_delta_pp` lever — existed ONLY in the monthly engine, so
 * achieved margin landed structurally off target whenever priced labor and
 * expensed labor diverged. This bag threads them into pricing so priced
 * labor matches the monthly engine's labor-cost basis.
 *
 * P1-2b house-default closure (Brock decision 2026-07-02): otPct /
 * absencePct now ALWAYS resolve — including the house defaults (OT 5% /
 * absence 12%) and snapshot-sourced values. Pre-P1-2b they were gated to
 * 'transient'/'override' sources + market-profile arrays, which left the
 * annual pricing path charging full hours while the monthly expense engine
 * booked hours × (1 + OT×0.5) × (1 − absence) on EVERY model. Brock decided
 * pricing must recover the exact basis the P&L expenses, defaults included;
 * 'snapshot' threads too (an approved model's monthly P&L already expenses
 * its frozen snapshot values — pricing on the same basis IS the parity).
 *
 * Resolution chain — mirrors monthlyEffectiveHours / monthlyOvertimePct /
 * monthlyAbsencePct exactly (annualized, flat-seasonality):
 *   1. per-line monthly profile — TODO(P1-2c per-line profiles): per-line
 *      monthly_overtime_profile / monthly_absence_profile always win in the
 *      monthly engine; this bag is line-independent so they would need a
 *      per-line annual-mean seam in directLineAnnual. Deferred.
 *   2. explicit project-flat — calcHeur.used source 'transient' (What-If) /
 *      'override' / 'snapshot' forces the flat value over the market arrays
 *      (monthlyOvertimePct's forceProjectFlat semantics, incl. snapshot).
 *   3. market profile 12-month arrays → annual mean (exactly the
 *      flat-seasonality annualization of what the monthly engine books).
 *   4. calcHeur flat value — house defaults OT 5% / absence 12% included.
 *
 * Back-compat contract (pinned by test-cm-pricing-parity.mjs): the RATE
 * side of the bag stays inert for default-house models (tempMarkupPct
 * default 38 === tempMarkupFracForLine's own fallback, tempShareDeltaPp
 * default 0, benefitLoadPct default 30 === the engine's
 * DEFAULT_WAGE_LOAD_PCT fallback). The HOURS side intentionally moves
 * default-house pricing as of P1-2b: labor basis × 1.025 × 0.88 = 0.902 —
 * the same effective-hours basis the monthly P&L has always expensed.
 *
 * Units: otPct / absencePct are 0-based FRACTIONS (the directLineAnnual /
 * indirectLineAnnual convention). Market arrays store fractions; calcHeur
 * stores percents — both normalized here.
 *
 * @param {Object}      params
 * @param {Object|null} params.calcHeur           resolveCalcHeuristics output
 * @param {Object|null} params.marketLaborProfile ref_labor_market_profiles row
 * @returns {Object} laborOpts for computeSummary / computePricingSnapshot
 */
export function resolveSummaryLaborOpts({ calcHeur, marketLaborProfile } = {}) {
  const opts = {
    // Same chain the monthly engine hands tempMarkupFracForLine:
    // line value → explicit deal-wide → market temp premium → default (38).
    dealTempMarkupPct: dealTempMarkupPct(calcHeur),
    marketTempPremiumPct: marketLaborProfile?.temp_cost_premium_pct,
    defaultTempMarkupPct: calcHeur?.tempMarkupPct,
    // What-If "shift N pp of perm hours to temp" lever (permMixFracForLine).
    tempShareDeltaPp: calcHeur?.tempShareDeltaPp,
    // 2026-07-14 — deal-wide perm mix (perm_mix_pct heuristic; default 100).
    defaultPermMixPct: calcHeur?.permMixPct,
    // Monthly engine's fallbackWageLoadFrac = (benefitLoadPct ?? 30) / 100.
    // Default-identical; only moves pricing when benefit_load_pct is
    // explicitly overridden (which the monthly expense already honors).
    benefitLoadFallback: (calcHeur?.benefitLoadPct ?? DEFAULT_WAGE_LOAD_PCT) / 100,
  };
  // Same force-project-flat semantics as monthlyEffectiveHours: 'transient'
  // (What-If) / 'override' / 'snapshot' are deliberate flat values that beat
  // the market arrays. 'default' lets the market arrays win when present.
  const force = (src) => src === 'transient' || src === 'override' || src === 'snapshot';
  const mean12 = (arr) => arr.reduce((s, v) => s + (Number(v) || 0), 0) / 12;
  const mktOt = (marketLaborProfile && Array.isArray(marketLaborProfile.peak_month_overtime_pct)
    && marketLaborProfile.peak_month_overtime_pct.length === 12)
    ? marketLaborProfile.peak_month_overtime_pct : null;
  const mktAbs = (marketLaborProfile && Array.isArray(marketLaborProfile.peak_month_absence_pct)
    && marketLaborProfile.peak_month_absence_pct.length === 12)
    ? marketLaborProfile.peak_month_absence_pct : null;
  // TODO(P1-2c per-line profiles): per-line monthly_overtime_profile /
  // monthly_absence_profile would resolve FIRST here (annual mean per line,
  // needs a per-line seam in directLineAnnual/indirectLineAnnual).
  opts.otPct = (!force(calcHeur?.used?.overtime_pct) && mktOt)
    ? mean12(mktOt)                                    // arrays store fractions
    : (Number(calcHeur?.overtimePct) || 0) / 100;      // calcHeur percent → fraction
  opts.absencePct = (!force(calcHeur?.used?.absence_allowance_pct) && mktAbs)
    ? mean12(mktAbs)
    : (Number(calcHeur?.absenceAllowancePct) || 0) / 100;
  return opts;
}

/**
 * Validate a 12-element profile array. Returns issue string or null.
 * Allows null (means "inherit"). When provided, must be exactly 12
 * non-negative numbers ≤ 2.0 (no individual month over 200% sanity check).
 *
 * @param {number[]|null|undefined} profile
 * @returns {string|null}
 */
export function validateMonthlyProfile(profile) {
  if (profile === null || profile === undefined) return null;
  if (!Array.isArray(profile)) return 'profile must be an array or null';
  if (profile.length !== 12) return `profile must have exactly 12 entries (got ${profile.length})`;
  for (let i = 0; i < 12; i++) {
    const v = Number(profile[i]);
    if (!Number.isFinite(v)) return `month ${i + 1} must be a number`;
    if (v < 0) return `month ${i + 1} cannot be negative`;
    if (v > 2.0) return `month ${i + 1} cannot exceed 2.0 (200%)`;
  }
  return null;
}

/**
 * Build a flat default profile (all-equal) — convenience for "use project
 * flat" → write [pct, pct, ..., pct] explicitly so users can edit.
 *
 * @param {number} fractionalPct  e.g. 0.05 for 5%
 * @returns {number[]}
 */
export function flatProfile(fractionalPct) {
  const v = Number(fractionalPct) || 0;
  return Array.from({ length: 12 }, () => v);
}

// ============================================================
// PHASE 4e — PERFORMANCE VARIANCE / MONTE CARLO SENSITIVITY
// ============================================================

/**
 * Box-Muller standard-normal draw. Wrapped so callers can inject a seeded
 * RNG for deterministic tests.
 *
 * @param {() => number} [rng]
 * @returns {number}   one draw from N(0, 1)
 */
export function gaussianDraw(rng) {
  const r = typeof rng === 'function' ? rng : Math.random;
  const u = 1 - r();
  const v = 1 - r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Create a linear-congruential-generator-backed RNG suitable for Monte
 * Carlo tests. The underlying params are Numerical Recipes classics.
 *
 * @param {number} seed
 * @returns {() => number}
 */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Average a 12-element monthly profile (Phase 4b) back to a single
 * annual-average fraction. Useful when the sim doesn't care about month-by-month
 * shape, only the net impact on annual labor cost.
 *
 * Falls back through the Phase 4 chain (line → market → heuristic).
 *
 * @param {Object} line
 * @param {Object} calcHeur
 * @param {Object|null} marketProfile
 * @param {'ot'|'absence'} which
 * @returns {number}    percent (e.g. 7 for 7%)
 */
function avgMonthlyProfilePct(line, calcHeur, marketProfile, which) {
  let total = 0;
  for (let m = 0; m < 12; m++) {
    total += (which === 'ot')
      ? monthlyOvertimePct(line, m, marketProfile, calcHeur?.overtimePct ?? 0)
      : monthlyAbsencePct(line, m, marketProfile, calcHeur?.absenceAllowancePct ?? 0);
  }
  return total / 12;
}

/**
 * Monte-Carlo simulate total annual labor cost given per-line
 * performance_variance_pct. Each trial draws an independent Gaussian
 * productivity shock per line; shocked hours = annual_hours / (1 + shock),
 * then the standard loaded-rate × (1+OT)(1−absence) shape applies.
 *
 * @param {Object[]} laborLines
 * @param {Object} calcHeur
 * @param {Object|null} marketProfile
 * @param {number} [nTrials=1000]
 * @param {() => number} [rng]   defaults to Math.random (non-deterministic)
 * @returns {{ mean:number, p10:number, p50:number, p90:number, stddev:number, nTrials:number, trials:number[] }}
 */
export function simulateLaborVariance(laborLines, calcHeur, marketProfile, nTrials, rng) {
  const N = Number.isInteger(nTrials) && nTrials > 0 ? nTrials : 1000;
  if (!Array.isArray(laborLines) || laborLines.length === 0) {
    return { mean: 0, p10: 0, p50: 0, p90: 0, stddev: 0, nTrials: 0, trials: [] };
  }
  const benefitLoadFallbackPct = calcHeur?.benefitLoadPct ?? DEFAULT_WAGE_LOAD_PCT;
  const trials = new Array(N);
  for (let t = 0; t < N; t++) {
    let yearTotal = 0;
    for (const line of laborLines) {
      const variancePct = Number(line.performance_variance_pct) || 0;
      const shockStd = variancePct / 100;
      const shock = shockStd > 0 ? gaussianDraw(rng) * shockStd : 0;
      // Productivity factor: positive shock = more productive → fewer hours.
      // Floor at 30% to avoid extreme blowups from long-tail draws.
      const prodFactor = Math.max(0.3, 1 + shock);
      const shockedHours = (Number(line.annual_hours) || 0) / prodFactor;
      // Loaded-rate math (matches computeMonthlyLaborFromLines).
      // 2026-06-12 Phase 4e: routed through the shared blend helpers. This
      // also fixes a divergence — temp lines with no burden_pct were getting
      // the fallback burden ON TOP of their markup here (both engines price
      // temp with zero wage load per the 2026-04-20 convention).
      const baseRate = Number(line.hourly_rate) || 0;
      const isTempLn = (line.employment_type || 'permanent') === 'temp_agency';
      const burden = isTempLn ? 0
        : (line.burden_pct != null ? Number(line.burden_pct) / 100 : benefitLoadFallbackPct / 100);
      const loadedRate = blendLoadedRate({
        baseRate,
        wageLoadFrac: burden,
        benefitsPerHr: Number(line.benefits_per_hour) || 0,
        mixFrac: permMixFracForLine(line, { tempShareDeltaPp: calcHeur?.tempShareDeltaPp, defaultPermMixPct: calcHeur?.permMixPct }),
        tempMarkupFrac: tempMarkupFracForLine(line, { dealTempMarkupPct: dealTempMarkupPct(calcHeur), marketTempPremiumPct: marketProfile?.temp_cost_premium_pct, defaultTempMarkupPct: calcHeur?.tempMarkupPct }),
      });
      // Apply avg OT / absence from profile (or fallback) to net hours.
      // P1-M (2026-07-02): OT carries the HALF premium, matching the monthly
      // engine (annualLaborHoursForLine: ×(1 + ot×0.5)) — OT hours substitute
      // straight-time hours at 1.5×, so the net cost effect is the 0.5×
      // premium on the OT share. The old full (1 + ot) ran the MC ~2.5% hot
      // vs the engine at the 5% house default.
      const avgOT = avgMonthlyProfilePct(line, calcHeur, marketProfile, 'ot');
      const avgAbs = avgMonthlyProfilePct(line, calcHeur, marketProfile, 'absence');
      const effectiveHours = shockedHours * (1 + (avgOT / 100) * 0.5) * (1 - avgAbs / 100);
      yearTotal += effectiveHours * loadedRate;
    }
    trials[t] = yearTotal;
  }
  const sorted = trials.slice().sort((a, b) => a - b);
  const mean = trials.reduce((s, v) => s + v, 0) / N;
  const pick = p => sorted[Math.max(0, Math.min(N - 1, Math.floor(p * N)))];
  const stddev = Math.sqrt(trials.reduce((s, v) => s + (v - mean) ** 2, 0) / N);
  return {
    nTrials: N,
    mean,
    p10: pick(0.10),
    p50: pick(0.50),
    p90: pick(0.90),
    stddev,
    trials: sorted, // keep for histogram/quantile plots
  };
}

/**
 * Given a list of SCD rows, return only the "current" ones — those whose
 * effective_end_date is in the future AND have no superseded_by_id. Useful
 * in the UI when the caller has already fetched ref_labor_rates (without
 * relying on the ref_*_current views).
 *
 * @param {Object[]} rows
 * @param {Date}     asOf   optional as-of date; defaults to today
 * @returns {Object[]}
 */
export function filterCurrent(rows, asOf) {
  const today = asOf instanceof Date ? asOf : new Date();
  const todayStr = today.toISOString().slice(0, 10);
  return (rows || []).filter(r => {
    if (r.superseded_by_id) return false;
    const end = r.effective_end_date || '9999-12-31';
    return String(end) > todayStr;
  });
}

// ============================================================
// PROJECTION PARAM BUILDER — single source of truth
// ============================================================

/**
 * 2026-06-10 ground-up assessment, Phase 2a. The four surfaces that build
 * yearly projections (Summary render, ensureMonthlyBundle, header KPI strip,
 * What-If preview) each hand-assembled a ~40-key param bag for
 * buildYearlyProjections. Audit findings #10 (discount-rate honored by 1 of
 * 3 NPV surfaces) and #11 (What-If missing the SG&A overlay) were both
 * instances of one site missing a key another had — the param bags WERE the
 * drift mechanism. This builder is now the only place the bag is assembled;
 * call sites pass only their genuine per-surface differences via `overrides`.
 *
 * @param {Object} ctx
 * @param {Object} ctx.model — the project model
 * @param {Object} ctx.summary — computeSummary output
 * @param {Object} ctx.calcHeur — resolveCalcHeuristics output (post applySplitMonthBilling)
 * @param {number} ctx.contractYears
 * @param {number} ctx.orders — annual order volume divisor
 * @param {Array}  ctx.pricingBuckets — enriched buckets for the surface
 * @param {Object} [ctx.refData] — for billing periods
 * @param {Object} [ctx.marketLaborProfile]
 * @param {Object} [ctx.overrides] — per-surface param overrides (spread last)
 * @returns {Object} params for buildYearlyProjections
 */
/**
 * Escalation Option B (Brock ruling 2026-07-22) — build per-category Y1–Y5
 * schedules (PERCENT arrays) from a model's pinned houseAssumptions rows.
 * Row mapping mirrors calc.houseGuidanceSeeds: labor ← hourly wage row
 * (global-wage fallback) · cost ← global capex · facility ← Facility capex
 * · equipment ← MHE capex (global-capex fallback). Null per category when
 * no row exists. Lives here (not calc.js) — the calc→monthly→scenarios
 * import chain must stay one-directional.
 * @param {{ rows?: Object[] }} pinned — model.houseAssumptions
 * @returns {{labor:number[]|null, cost:number[]|null, facility:number[]|null, equipment:number[]|null}|null}
 */
export function escalationSchedulesFromPinned(pinned) {
  const rows = pinned?.rows || [];
  if (!rows.length) return null;
  const find = (scope, metric, key) => rows.find(r =>
    r.scope === scope && r.metric === metric && (key === undefined || r.scope_key === key));
  const sched = (r) => {
    if (!r) return null;
    const ys = [r.year_1_pct, r.year_2_pct, r.year_3_pct, r.year_4_pct, r.year_5_pct]
      .map(v => Number(v) || 0);
    return ys.some(v => v !== 0) ? ys : null;
  };
  const wage  = find('labor_category', 'wage', 'hourly') || find('global', 'wage', null) || find('global', 'wage');
  const capex = find('global', 'capex', null) || find('global', 'capex');
  const fac   = find('equipment_category', 'capex', 'Facility');
  const mhe   = find('equipment_category', 'capex', 'MHE') || capex;
  return { labor: sched(wage), cost: sched(capex), facility: sched(fac), equipment: sched(mhe) };
}

export function buildProjectionParams(ctx) {
  const { model, summary, calcHeur, contractYears, orders, pricingBuckets,
          refData, marketLaborProfile, overrides = {} } = ctx;
  // Escalation Option B — schedules apply ONLY when (a) the model opted in
  // (financial.useEscalationSchedules; seeded true on NEW models, explicit
  // Adopt action on older ones) AND (b) that category's flat knob is RESTING
  // on its default source. A What-If transient, a heuristic override, or an
  // approved-scenario snapshot wins FLAT for its category (whole-schedule
  // flat-override semantics — the WSC lever precedent).
  let escSchedules = null;
  if (model?.financial?.useEscalationSchedules === true) {
    const s = escalationSchedulesFromPinned(model.houseAssumptions);
    if (s) {
      const resting = (k) => (calcHeur.used?.[k] ?? 'default') === 'default';
      escSchedules = {
        labor:     resting('labor_escalation_pct')     ? s.labor     : null,
        cost:      resting('cost_escalation_pct')      ? s.cost      : null,
        facility:  resting('facility_escalation_pct')  ? s.facility  : null,
        equipment: resting('equipment_escalation_pct') ? s.equipment : null,
      };
      if (!escSchedules.labor && !escSchedules.cost && !escSchedules.facility && !escSchedules.equipment) {
        escSchedules = null;
      }
    }
  }
  return {
    escSchedules,
    years: contractYears,
    baseLaborCost:     summary.laborCost,
    baseIndirectLaborCost: summary.indirectLaborCost != null ? summary.indirectLaborCost : null,
    baseFacilityCost:  summary.facilityCost,
    // EBITDA reclass 2026-07-04: amort no longer folded in — it rides the
    // dedicated equipmentAmort param and books to EQUIP_DEPR (D&A), so
    // EBITDA excludes it while opex/EBIT/cash stay identical.
    baseEquipmentCost: summary.equipmentCost,
    equipmentAmort:    summary.equipmentAmort || 0,
    baseOverheadCost:  summary.overheadCost,
    baseVasCost:       summary.vasCost,
    startupAmort:      summary.startupAmort,
    startupCapital:    summary.startupCapital,
    baseOrders:        orders || 1,
    marginPct:         (calcHeur.targetMarginPct || 0) / 100,
    volGrowthPct:      calcHeur.volGrowthPct      / 100,
    laborEscPct:       calcHeur.laborEscPct       / 100,
    uphYoyPct:         (calcHeur.uphYoyPct ?? 3)  / 100,
    costEscPct:        calcHeur.costEscPct        / 100,
    // 2026-12-07 (Brock ruling): rate card escalates yearly. Explicit
    // financial.priceEscalation (percent) wins; otherwise it follows the
    // resolved cost escalation so What-If cost moves carry through.
    priceEscPct: (model.financial && model.financial.priceEscalation != null && model.financial.priceEscalation !== ''
      && Number.isFinite(Number(model.financial.priceEscalation)))
      ? Number(model.financial.priceEscalation) / 100
      : (Number(calcHeur.costEscPct) || 0) / 100,
    facilityEscPct:    calcHeur.facilityEscPct    / 100,
    equipmentEscPct:   calcHeur.equipmentEscPct   / 100,
    laborLines: model.laborLines || [],
    taxRatePct: calcHeur.taxRatePct,
    useMonthlyEngine: typeof window !== 'undefined' && window.COST_MODEL_MONTHLY_ENGINE !== false,
    periods: (refData && refData.periods) || [],
    ramp: null,
    // S7 (2026-07-28): blended across outbound channels — was legacy
    // model.seasonalityProfile (channel-0-only via dual-write).
    seasonality: getBlendedSeasonality(model) || model.seasonalityProfile || null,
    preGoLiveMonths:  calcHeur.preGoLiveMonths,
    dsoDays:          calcHeur.dsoDays,
    dpoDays:          calcHeur.dpoDays,
    laborPayableDays: calcHeur.laborPayableDays,
    startupLines: model.startupLines || [],
    pricingBuckets: pricingBuckets || [],
    project_id: model.id || 0,
    // SG&A overlay rides on EVERY surface now — What-If previously omitted
    // it, so its baseline EBITDA disagreed with Summary before a single
    // slider moved (audit finding #11).
    sgaOverlayPct: Number(model.financial?.sgaOverlayPct) || 0,
    sgaAppliesTo:  model.financial?.sgaAppliesTo || 'net_revenue',
    _calcHeur: calcHeur,
    marketLaborProfile: marketLaborProfile || null,
    wageLoadByYear: null,
    _heuristicsSource: calcHeur.used,
    ...overrides,
  };
}

/**
 * Companion builder for computeFinancialMetrics opts. Fixes audit finding
 * #10's other half: Summary read fin.discountRate||10 (ignoring snapshot/
 * override heuristics) and the header KPI strip read the NONEXISTENT key
 * calcHeur.discountRate — so a discount_rate_pct heuristic moved only the
 * What-If NPV. calcHeur.discountRatePct already resolves the full chain
 * (override → snapshot → project fallback → 10) in resolveCalcHeuristics.
 *
 * @param {Object} ctx
 * @param {Object} ctx.summary
 * @param {Object} ctx.calcHeur
 * @param {Object} [ctx.overrides]
 * @returns {Object} opts for computeFinancialMetrics
 */
export function buildMetricsOpts(ctx) {
  const { summary, calcHeur, overrides = {} } = ctx;
  return {
    startupCapital:     summary.startupCapital,
    equipmentCapital:   summary.equipmentCapital,
    annualDepreciation: (summary.equipmentAmort || 0) + (summary.startupAmort || 0),
    discountRatePct:    calcHeur.discountRatePct,
    reinvestRatePct:    calcHeur.reinvestRatePct,
    taxRatePct:         calcHeur.taxRatePct,
    dsoDays:            calcHeur.dsoDays,
    dpoDays:            calcHeur.dpoDays,
    totalFtes:          summary.totalFtes,
    fixedCost:          (summary.facilityCost || 0) + (summary.overheadCost || 0) + (summary.startupAmort || 0),
    ...overrides,
  };
}

