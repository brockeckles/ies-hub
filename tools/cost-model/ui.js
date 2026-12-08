/**
 * IES Hub v3 — Cost Model Builder UI
 * Builder-pattern layout: 220px sidebar nav + fluid content area.
 * Each section renders from state via template literals + innerHTML.
 *
 * @module tools/cost-model/ui
 */

import { bus } from '../../shared/event-bus.js?v=20260418-sK';
import { downloadXLSX } from '../../shared/export.js?v=20260702-p1m1';
import { showToast } from '../../shared/toast.js?v=20260705-u1a';
import { showConfirm, showPrompt } from '../../shared/confirm-modal.js?v=20260705-u1a';
import { markDirty as guardMarkDirty, markClean as guardMarkClean } from '../../shared/unsaved-guard.js?v=20260703-p34';
import ofpStyles from './operational-flow-styles.js?v=20260714-a2';
import { auth } from '../../shared/auth.js?v=20260705-u1a';
import * as calc from './calc.js?v=20261208-g21';
import * as api from './api.js?v=20260728-s7d';
import * as scenarios from './calc.scenarios.js?v=20261207-g4';
import { renderHeuristicsPanel } from './render-heuristics-panel.js?v=20260705-u3d';
import { renderSensitivityCard } from './render-sensitivity-card.js?v=20260705-u3d';
import { renderImplementation } from './render-implementation.js?v=20260705-u3d';
import * as monthlyCalc from './calc.monthly.js?v=20261207-g4';
import * as channelCalc from './calc.channels.js?v=20260728-s7d';
import * as planningRatios from '../../shared/planning-ratios.js?v=20260421-wX';
import * as shiftPlannerCalc from './shift-planner.js?v=20260728-s7d';
import * as shiftPlannerUi from './shift-planner-ui.js?v=20260728-s7d';
// 2026-04-28 — internal phase stepper for Implementation Timeline section.
import { renderPhaseStepper, bindPhaseStepper } from '../../shared/tool-frame.js?v=20260427-eve2-fu1';
import { openToolInSlideOver } from '../../shared/tool-slideover.js?v=20260705-u1a';
// M8b (2026-07-22) — renderToolChrome/refreshToolChrome/refreshToolChromeActions
// dropped with the classic chrome; the D shell renders its own frame and only
// the shared KPI strip, crumb, and delegation binder remain in use.
import { refreshKpiStrip, bindToolChromeEvents, applyToolCrumb } from '../../shared/tool-chrome.js?v=20261207-g8';
import { consumeFocusHint as consumeCmDrillbackHint } from '../../shared/cm-drillback.js?v=20260430-am-p5fix12';
import { escapeHtml, escapeAttr } from '../../shared/escape.js?v=20260702-sec2';
import * as dealContext from '../../shared/deal-context.js?v=20260722-s1a';
// C3 (2026-07-22): shared saved-scenarios landing — CM's cold-start first
// screen, same as WSC/MOST/COG/NetOpt/Fleet. Pin matches all other importers.
import { renderScenarioLanding } from '../../shared/scenario-landing.js?v=20261207-g8';
import * as tierSvc from '../../shared/tier.js?v=20260704-ux2a';
import { icon } from '../../shared/icons.js?v=20260710-r2';
import { computeAll } from './compute-all.js?v=20261208-g21';
import * as shellD from './shell-d.js?v=20261208-g32';
// S7c — shared value-provenance grammar (manual/derived/override/linked).
// Pilot surface: Volumes page. Rules live in the module header.
import * as prov from '../../shared/provenance.js?v=20260728-s7c';
import * as stationOp from './station-operation.js?v=20261208-g24';
import * as stationEco from './station-economics.js?v=20260713-m5d';
import * as stationPrice from './station-price.js?v=20261208-g33';
import * as reviewDoc from './review-doc.js?v=20261208-g19';
import {
  OFP_MHE_OPTIONS as _OFP_MHE_OPTIONS,
  OFP_IT_OPTIONS as _OFP_IT_OPTIONS,
  OFP_MHE_ICONS as _OFP_MHE_ICONS,
  OFP_IT_ICONS as _OFP_IT_ICONS,
  OFP_UOMS as _OFP_UOMS,
  ofpMheIconKey as _ofpMheIconKey,
  ofpItIconKey as _ofpItIconKey,
  ofpEquipLabel as _ofpEquipLabel,
  ofpEquipBadge as _ofpEquipBadge,
  ofpUomIn as _ofpUomIn,
  ofpUomOut as _ofpUomOut,
} from './ofp-helpers.js?v=20260702-sec2';
import {
  cmState,
  setModel,
  setRefData,
  setUserHasInteracted,
  setWhatIfTransient,
  setCurrentScenario,
  setCurrentScenarioSnapshots,
  setHeuristicOverrides,
  setCurrentMarketLaborProfile,
  // 2026-06-11 dirty-state extraction — state lives in state.js; ui.js
  // keeps the _markCmDirty wrapper for the chrome-refresh side effect.
  markDirty as _stateMarkDirty,
  resetDirty as _stateResetDirty,
  getIsDirty,
  setSavedMeta,
  getLastSavedAt,
  getLastSavedBy,
  formatSavedWhen,
} from './state.js?v=20260611-dirty1';
import {
  ofpEnsureAreaRegistry as _ofpEnsureAreaRegistry,
  ofpRegistry as _ofpRegistry,
  ofpAreaMeta as _ofpAreaMeta,
  ofpEnsureFlowRegistry as _ofpEnsureFlowRegistry,
  ofpFlowRegistry as _ofpFlowRegistry,
  ofpFlowMeta as _ofpFlowMeta,
  ofpFlowLabel as _ofpFlowLabel,
  ofpRegisterFlow as _ofpRegisterFlow,
  ofpNormalizeAreaSortOrder as _ofpNormalizeAreaSortOrder,
  ofpNormalizeFlowSortOrder as _ofpNormalizeFlowSortOrder,
  ofpNormalizeSubAreaSortOrder as _ofpNormalizeSubAreaSortOrder,
  ofpReorderArea as _ofpReorderArea,
  ofpReorderFlow as _ofpReorderFlow,
  ofpMoveSubAreaUp as _ofpMoveSubAreaUp,
  ofpMoveSubAreaDown as _ofpMoveSubAreaDown,
  ofpMoveAreaUp as _ofpMoveAreaUp,
  ofpMoveAreaDown as _ofpMoveAreaDown,
  ofpMoveFlowUp as _ofpMoveFlowUp,
  ofpMoveFlowDown as _ofpMoveFlowDown,
  ofpAllFlowTags as _ofpAllFlowTags,
  ofpClassifyAreaFromLine as _classifyAreaFromLine,
  ofpClassifySubAreaFromLine as _classifySubAreaFromLine,
  ofpFlowColor as _flowColor,
} from './operational-flow-registry.js?v=20260611-dirty1';
import {
  renderFlowGroupsForEntries as _renderFlowGroupsForEntries,
  renderOfpSubArea as _renderOfpSubArea,
  renderOfpArea as _renderOfpArea,
  renderOfpNode as _renderOfpNode,
  renderOperationalFlow,
  renderManageAreasModal as _renderManageAreasModal,
  renderManageFlowsModal as _renderManageFlowsModal,
} from './operational-flow-render.js?v=20261208-g24';
import { _heurProjectFallbacks, applySplitMonthBilling } from './heuristics-helpers.js?v=20260511-port16';
import { formatUomSingular } from '../../shared/format.js?v=20260511-port16';
import { computeHeaderKpis } from './header-kpis.js?v=20261208-g21';
import { computeWhatIfPreview } from './what-if-preview.js?v=20261208-g21';
// shift-archetypes module removed 2026-04-22 EVE along with the throughput-
// matrix archetype picker. Grid now seeds Even by default. File retained on
// disk but no longer imported; can be deleted in a future cleanup.

// ============================================================
// Non-blocking modal helpers (replace confirm/prompt/alert).
// Native dialogs freeze under the Claude-in-Chrome extension and are
// generally poor UX in SPAs; these return Promises the caller can await.
// ============================================================

/**
 * Show a non-blocking confirm modal. Resolves to true/false.
 * @param {string} message  prompt text (supports \n line breaks)
 * @param {{ okLabel?: string, cancelLabel?: string, danger?: boolean }} [opts]
 * @returns {Promise<boolean>}
 */

/**
 * Show a non-blocking prompt modal. Resolves to the string value or null
 * if cancelled.
 * @param {string} message
 * @param {string} [defaultValue]
 * @returns {Promise<string|null>}
 */

// ============================================================
// STATE — tool-local reactive state
// ============================================================

/** @type {import('./types.js?v=20260612-mix1').CostModelData} */
let model = createEmptyModel();

/**
 * Seasonality profile presets (Brock 2026-04-22 PM). Each is a 12-element
 * array of monthly shares summing to 1.000. Used by the Seasonality Profile
 * card in Volumes & Profile. User-hand-edited shares flip preset to 'custom'.
 */
const SEASONALITY_PRESETS = {
  // Mirrors DEFAULT_FLAT_SEASONALITY in calc.js — 11 × 0.0833 + 1 × 0.0837 ≈ 1.000
  flat:              [0.0833, 0.0833, 0.0833, 0.0833, 0.0833, 0.0833, 0.0833, 0.0833, 0.0833, 0.0833, 0.0833, 0.0837],
  // Home-goods / big-box e-com: ~35% of volume lands in Q4, summer ramp Aug-Sep
  ecom_holiday_peak: [0.070, 0.068, 0.072, 0.070, 0.072, 0.070, 0.080, 0.080, 0.084, 0.100, 0.120, 0.114],
  // Cold-chain food: concentrated Thanksgiving + Christmas spikes; shoulders otherwise flat
  cold_chain_food:   [0.076, 0.076, 0.080, 0.080, 0.080, 0.080, 0.080, 0.080, 0.080, 0.080, 0.110, 0.098],
  // Apparel: two peaks — spring (Mar-Apr) + fall (Sep-Nov), quieter summer
  apparel_2peak:     [0.072, 0.066, 0.094, 0.098, 0.080, 0.072, 0.070, 0.080, 0.094, 0.092, 0.104, 0.078],
};
const SEASONALITY_PRESET_LABELS = {
  flat: 'Flat',
  ecom_holiday_peak: 'E-com Holiday Peak',
  cold_chain_food: 'Cold Chain Food',
  apparel_2peak: 'Apparel 2-Peak',
  custom: 'Custom',
};
/** Debounce timer for the seasonality per-month input re-render. */
let _seasonalityRerenderTimer = null;

/** Phase 2.2: which derived-volume row is currently in override-edit mode. Null = none. */
let _volEditingOverrideKey = null;

/** Phase 2.3: which channel tab is currently active. Null until first render initializes from channels[0].key. */
let _activeChannelKey = null;

/** @type {Object} */
let refData = {};

/** @type {string} */
let activeSection = 'setup';
// 2026-04-28 — internal phase for renderImplementation. 'plan' | 'ramp' | 'forecast'.
// Stays at module level so the choice persists across renderSection() re-renders.
let activeImplPhase = 'plan';

/** @type {HTMLElement|null} */
let rootEl = null;

/**
 * Flip isDirty true and refresh the save chip ONLY on the clean→dirty
 * transition. Mirrors the WSC `_markDirty` pattern (2026-05-13 fix):
 * actions-rail refresh — not full `refreshToolChrome` — so input focus
 * is preserved mid-keystroke. No-op on repeat sets (idempotent).
 *
 * Safety guards:
 *  - skip refresh if `rootEl` isn't mounted yet (early load path)
 *  - skip refresh if `viewMode !== 'editor'` (landing/list view has no chrome)
 *  - try/catch around the rail refresh so a transient render error never
 *    blocks the underlying state mutation.
 */
/** P3-3 (2026-07-03): every dirty-clear routes through here so the hub-level
 *  unsaved-guard stays in sync — all pre-existing resetDirty() call sites in
 *  this file now resolve to this wrapper (it shadows the state.js import). */
function resetDirty() { _stateResetDirty(); guardMarkClean('cost-model'); }

// ── M3 — Concept D shell (opt-in, tier-service-pattern flag) ─────────────
// Classic chrome stays the default. The D shell only applies to the
// Engineering-tier editor; the Quick tier keeps its 6-step spine chrome.
let _dScenarioFamily = [];            // scenario tabs data (fetched on load)
const _dLastVisited = {};             // stationKey -> last section visited

// M4 — compare-vs-baseline (rail inline deltas). The baseline Y1 bag is
// computed ONCE per family baseline (saved scenarios don't change while you
// edit a sibling) via computeWhatIfPreview on the fetched baseline project —
// a pure preview compute that never touches computeAll's single-slot memo.
let _dCompareOn = false;
/** @type {null | { pid:number, data:Object|null, loading:boolean }} */
let _dBaselineCmp = null;
let _railWiDebounce = null;           // rail quick what-if commit debounce

function _useDShell() {
  // M8b (2026-07-22, Brock GO): classic + std spine deleted — the D shell
  // is the only editor chrome. Kept as a function: call sites still gate
  // "am I in the editor" (getShellPref now always returns 'd').
  return viewMode === 'editor';
}

/** Assemble the opts bag shell-d.js renders from (chrome opts + summaries). */
function _buildDShellOpts() {
  const chrome = _buildCmChromeOpts();
  const pd = model?.projectDetails || {};
  let subs = {}, completeness = { complete: 0, total: SECTIONS.length };
  try {
    const c = computeAll(_computeCtx());
    // m7b walk find — market rows key on market_id (not id) and label via
    // marketLabel (name/state, not .city); the old lookup silently fell
    // back to the raw UUID (latent since M3, exposed by the Review doc).
    const marketName = marketLabel((refData?.markets || []).find(m => (m.market_id || m.id) === pd.market)) || '';
    const fmtM = (v) => Number.isFinite(v) && v > 0 ? (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.round(v / 1e3) + 'K') : null;
    subs = {
      deal: [pd.clientName, marketName, (pd.contractTerm || 5) + ' yr'].filter(Boolean).join(' - '),
      volume: (fmtM(c.orders) ? fmtM(c.orders) + ' ' + (c.outboundUomLabel || 'unit').toLowerCase() + 's/yr' : 'no volumes yet'),
      operation: (() => {
        // M5 — count non-empty flow areas (mirrors the face's binning).
        try {
          const keys = new Set((model?.laborLines || []).map(l => _classifyAreaFromLine(l)));
          if ((model?.indirectLaborLines || []).length) keys.add('support');
          const n = keys.size;
          return (n ? n + ' area' + (n === 1 ? '' : 's') + ' - ' : '')
            + (c.summary.totalFtes || 0).toFixed(0) + ' FTE';
        } catch (_) {
          return (model?.laborLines || []).length + ' labor lines - ' + (c.summary.totalFtes || 0).toFixed(0) + ' FTE';
        }
      })(),
      economics: (fmtM(c.summary.totalCost) ? '$' + fmtM(c.summary.totalCost) + '/yr steady-state cost' : 'no costs yet'),
      price: (model?.pricingBuckets || []).length + ' buckets - ' + (Number(model?.financial?.targetMargin) || 0) + '% target',
    };
  } catch (_) { /* chrome must render even if the seam throws */ }
  try {
    // 2026-12-08: count input sections only — derived views ('na': Summary,
    // Timeline, Scenarios, What-If, Assumptions, Linked) have nothing to
    // complete, so including them capped a fully built model near 67%.
    let done = 0, total = 0;
    for (const s of SECTIONS) {
      const st = _sectionCompleteness(s.key);
      if (st === 'na') continue;
      total++;
      if (st === 'complete') done++;
    }
    completeness = { complete: done, total };
  } catch (_) {}
  return {
    chrome,
    modelName: (pd.name || model?.name || '').trim(),
    scenarioLabel: (_chromeScenarioRow?.scenario_label || (_chromeScenarioRow?.is_baseline ? 'Baseline' : '')).toString().trim(),
    isBaseline: !!_chromeScenarioRow?.is_baseline,
    scenarioStatus: _chromeScenarioRow?.status || null,
    stationSubs: subs,
    lastVisited: _dLastVisited,
    scenarioFamily: _dScenarioFamily,
    activeProjectId: model?.id || null,
    completeness,
    compareOn: _dCompareOn,
    // M6 — the CM tier preference doubles as the D-shell depth:
    // quick ⇒ Essentials, engineering ⇒ Engineering. One preference backs
    // classic's Quick/Engineering button AND the D sub-nav depth pill.
    depth: tierSvc.getTier('cm') === 'quick' ? 'essentials' : 'engineering',
  };
}

/** Live P&L rail values from the memoized seam (Y1 projection row). */
function _dRailData() {
  try {
    const c = computeAll(_computeCtx());
    const p1 = c.projections[0] || {};
    const rev = (p1.revenue != null) ? p1.revenue : (c.summary.totalRevenue || 0);
    const totalCost = (p1.totalCost != null) ? p1.totalCost : (c.summary.totalCost || 0);
    const gp = (p1.grossProfit != null) ? p1.grossProfit : (rev - totalCost);
    return {
      ready: (c.orders > 0) && totalCost > 0,
      revenue: rev,
      labor: p1.labor ?? c.summary.laborCost,
      facility: p1.facility ?? c.summary.facilityCost,
      equipment: p1.equipment ?? c.summary.equipmentCost,
      overhead: p1.overhead ?? c.summary.overheadCost,
      vas: p1.vas ?? c.summary.vasCost,
      startup: p1.startup ?? c.summary.startupAmort,
      totalCost,
      costPerUnit: (p1.orders > 0) ? totalCost / p1.orders : (c.summary.costPerOrder || NaN),
      uomLabel: c.outboundUomLabel || 'unit',
      gmPct: rev > 0 ? (gp / rev) * 100 : NaN,
      // 2026-12-07: contract-term margin (Σ gross profit / Σ revenue) — the
      // basis the margin target is set on; Y1 carries learning + ramp.
      termGmPct: (() => {
        const ps = c.projections || [];
        const R = ps.reduce((a, y) => a + (Number(y.revenue) || 0), 0);
        const G = ps.reduce((a, y) => a + (Number(y.grossProfit ?? ((y.revenue || 0) - (y.totalCost || 0))) || 0), 0);
        return R > 0 ? (G / R) * 100 : NaN;
      })(),
      termYears: (c.projections || []).length,
      targetPct: Number(c.calcHeur?.targetMarginPct),
      // M4 — inline compare deltas when the toggle is on and the baseline
      // bag has resolved (null while loading → rows just show no delta).
      compare: (_dCompareOn && _dBaselineCmp && _dBaselineCmp.data) ? _dBaselineCmp.data : null,
    };
  } catch (_) { return { ready: false }; }
}

/**
 * M4 — fetch + compute the family ★ baseline's Y1 P&L for compare mode.
 * Mirrors the compute-relevant slice of loadModelByCmId's hydration (see
 * there for the full story); legacy rows fall back to
 * reconstructModelFromFlatRow. Pure preview compute — computeWhatIfPreview
 * with an empty overlay — so the current model's computeAll memo is
 * untouched and nothing is written anywhere.
 */
async function _computeBaselineY1(famRow) {
  const pid = famRow.project_id;
  const full = await api.getModel(pid);
  if (!full) throw new Error('baseline project not found');
  let bm;
  if (full.project_data) {
    bm = { ...createEmptyModel(), ...full.project_data, id: full.id };
    if (!bm.projectDetails) bm.projectDetails = createEmptyModel().projectDetails;
    const pd = bm.projectDetails;
    if (!pd.market && full.market_id) pd.market = full.market_id;
    if (!pd.contractTerm && full.contract_term_years) pd.contractTerm = full.contract_term_years;
    if (pd.taxRate == null && full.tax_rate_pct != null) pd.taxRate = Number(full.tax_rate_pct);
    if (!bm.financial) bm.financial = createEmptyModel().financial;
    const fin = bm.financial;
    if (fin.gaMargin == null || Number(fin.gaMargin) === 0) {
      fin.gaMargin = full.ga_margin_pct != null
        ? Number(full.ga_margin_pct)
        : Number((Number(fin.targetMargin || 12) * 0.375).toFixed(2));
    }
    if (fin.mgmtFeeMargin == null || Number(fin.mgmtFeeMargin) === 0) {
      fin.mgmtFeeMargin = full.mgmt_fee_margin_pct != null
        ? Number(full.mgmt_fee_margin_pct)
        : Number((Number(fin.targetMargin || 12) * 0.625).toFixed(2));
    }
    fin.targetMargin = Number((Number(fin.gaMargin || 0) + Number(fin.mgmtFeeMargin || 0)).toFixed(2));
    if (fin.sgaOverlayPct == null && full.sga_overlay_pct != null) fin.sgaOverlayPct = Number(full.sga_overlay_pct);
    if (fin.sgaAppliesTo == null && full.sga_applies_to != null) fin.sgaAppliesTo = full.sga_applies_to;
  } else {
    bm = reconstructModelFromFlatRow(full);
  }
  (bm.laborLines || []).forEach(l => {
    if ((l.annual_hours || 0) === 0 && (l.volume || 0) > 0 && (l.base_uph || 0) > 0) recomputeLineHours(l);
  });
  migrateLaborLinesToPositions(bm);
  api.backfillEquipmentLineTypes(bm);
  api.backfillChannelsFromLegacy(bm);
  // Baseline pricing context — its scenario row + frozen snapshots (pricing
  // is CM-authoritative through the scenario snapshot bag).
  let bScen = null, bSnaps = null;
  try {
    bScen = await api.getScenarioByProject(pid);
    if (bScen?.id) bSnaps = await api.fetchSnapshots(bScen.id);
  } catch (_) { /* defensive — preview still runs on catalog defaults */ }
  // Market labor profile is market-scoped: reuse the loaded one only when
  // the baseline sits in the same market as the open scenario.
  const sameMarket = (bm.projectDetails?.market || null) === (model?.projectDetails?.market || null);
  const preview = computeWhatIfPreview({}, {
    model: bm, refData, whatIfTransient: {},
    heuristicOverrides: full.heuristic_overrides || {},
    currentScenario: bScen, currentScenarioSnapshots: bSnaps,
    currentMarketLaborProfile: sameMarket ? currentMarketLaborProfile : null,
    scenarios,
  });
  if (!preview) throw new Error('baseline compute failed');
  const p1 = (preview.projections || [])[0] || {};
  const rev = p1.revenue || 0;
  const tc = p1.totalCost || 0;
  const gp = (p1.grossProfit != null) ? p1.grossProfit : (rev - tc);
  return {
    label: famRow.scenario_label || 'Baseline',
    revenue: rev,
    labor: p1.labor, facility: p1.facility, equipment: p1.equipment,
    overhead: p1.overhead, vas: p1.vas, startup: p1.startup,
    totalCost: tc,
    gmPct: rev > 0 ? (gp / rev) * 100 : NaN,
  };
}

/** M4 — compare toggle click (delegated via data-cmd-cmp). */
async function _toggleDCompare() {
  _dCompareOn = !_dCompareOn;
  try { _refreshTopChrome(); } catch (_) {}
  if (_dCompareOn) {
    const base = (_dScenarioFamily || []).find(r => r.is_baseline);
    if (!base || base.project_id === model?.id) { _dCompareOn = false; return; }
    if (!_dBaselineCmp || _dBaselineCmp.pid !== base.project_id || (!_dBaselineCmp.data && !_dBaselineCmp.loading)) {
      _dBaselineCmp = { pid: base.project_id, data: null, loading: true, profile: currentMarketLaborProfile };
      try {
        _dBaselineCmp.data = await _computeBaselineY1(base);
      } catch (err) {
        console.warn('[CM] baseline compare failed:', err);
        showToast('Could not compute the baseline scenario for comparison.', 'error');
        _dCompareOn = false;
        _dBaselineCmp = null;
        try { _refreshTopChrome(); } catch (_) {}
      } finally {
        if (_dBaselineCmp) _dBaselineCmp.loading = false;
      }
    }
  }
  _refreshDRail();
}

function _refreshDRail() {
  if (!rootEl || !_useDShell()) return;
  // M4d — the baseline compare bag was computed against a specific market-
  // labor-profile identity. If the lazy profile loader has resolved since
  // (it fires on Summary/Timeline open), recompute the baseline on the same
  // basis — otherwise the rail would report the profile effect as a
  // scenario difference.
  if (_dCompareOn && _dBaselineCmp && _dBaselineCmp.data && !_dBaselineCmp.loading
      && _dBaselineCmp.profile !== currentMarketLaborProfile) {
    const base = (_dScenarioFamily || []).find(r => r.is_baseline);
    if (base) {
      _dBaselineCmp = { pid: base.project_id, data: null, loading: true, profile: currentMarketLaborProfile };
      _computeBaselineY1(base)
        .then(d => {
          if (_dBaselineCmp && _dBaselineCmp.loading) {
            _dBaselineCmp.data = d;
            _dBaselineCmp.loading = false;
            _refreshDRail();
          }
        })
        .catch(err => {
          console.warn('[CM] baseline compare re-basis failed:', err);
          _dBaselineCmp = null;
          _dCompareOn = false;
          try { _refreshTopChrome(); } catch (_) {}
        });
    }
  }
  shellD.updateDRail(rootEl, _dRailData());
}

function _markCmDirty() {
  if (!_stateMarkDirty()) return; // already dirty — idempotent (state.js owns the flag)
  guardMarkDirty('cost-model');
  if (rootEl && viewMode === 'editor') {
    try {
      if (_useDShell()) { shellD.refreshShellD(rootEl, _buildDShellOpts()); }
    } catch (_) {}
  }
}



/**
 * CM-PROV-1 — Cell-level formula inspector context.
 * Stashed by renderSummary() each time it runs so the provenance panel can
 * rebuild its content without re-running buildYearlyProjections. Holds the
 * inputs needed to explain any P&L cell (escalation rates, base costs,
 * orders, calc heuristics).
 * @type {null | {
 *   projections: any[],
 *   summary: any,
 *   calcHeur: any,
 *   marginFrac: number,
 *   contractYears: number,
 *   baseOrders: number,
 *   computedAt: string,
 *   channelLineage?: Array<Object>,
 * }}
 */
let _lastProvenanceContext = null;
/** @type {{rowKey:string, year:number}|null} Tracks which cell the panel is currently explaining. */
let _activeProvCell = null;

/** @type {boolean} Track whether user has interacted — suppresses validation on fresh model */
let userHasInteracted = false;

/** @type {'landing' | 'editor'} Landing page (saved models) vs editor (builder). */
let viewMode = 'landing';

/** @type {Array<{id:number,name:string,client_name:string,market_id:string|null,updated_at:string}>} */
let savedModels = [];

/** @type {Array<{id:string,deal_name:string,client_name:string|null}>} */
let savedDeals = [];

// ============================================================
// DEMO FALLBACK DATA — used when Supabase ref tables unavailable
// ============================================================

const DEMO_MARKETS_FALLBACK = [
  { market_id: 'mem', name: 'Memphis, TN' },
  { market_id: 'ind', name: 'Indianapolis, IN' },
  { market_id: 'chi', name: 'Chicago, IL' },
  { market_id: 'dal', name: 'Dallas-Fort Worth, TX' },
  { market_id: 'atl', name: 'Atlanta, GA' },
  { market_id: 'lax', name: 'Los Angeles, CA' },
  { market_id: 'njy', name: 'Northern NJ / NYC Metro' },
  { market_id: 'col', name: 'Columbus, OH' },
  { market_id: 'leh', name: 'Lehigh Valley, PA' },
  { market_id: 'sav', name: 'Savannah, GA' },
  { market_id: 'lou', name: 'Louisville, KY' },
  { market_id: 'pho', name: 'Phoenix, AZ' },
  { market_id: 'cin', name: 'Cincinnati, OH' },
  { market_id: 'rvs', name: 'Riverside / Inland Empire, CA' },
  { market_id: 'nas', name: 'Nashville, TN' },
  { market_id: 'hou', name: 'Houston, TX' },
  { market_id: 'kci', name: 'Kansas City, MO' },
  { market_id: 'rno', name: 'Reno, NV' },
  { market_id: 'cha', name: 'Charlotte, NC' },
  { market_id: 'sea', name: 'Seattle-Tacoma, WA' },
];

// ============================================================
// STANDARD POSITION CATALOG (Brock 2026-04-21 pm)
// Role-based seed populated on new projects + on "Replace with
// Standard Roles" action. Sourced from Cost Model Planning
// Heuristics doc §2.1 (span-driven indirect) + §2.2 (volume-driven
// indirect) + synthesized BY-WMS direct roles.
// ============================================================

/** Standard role catalog — 12 direct (4 generic + 8-role ladder) + 29
 *  indirect = 41 positions. */
const STANDARD_POSITIONS = [
  // ── DIRECT (4) ── Brock 2026-04-21 pm: key delineator is whether the
  // associate operates MHE (forklift / reach truck / order picker / etc).
  // Permanent non-MHE = Material Handler; temp non-MHE = Temp Material
  // Handler. Permanent MHE = Equipment Operator; temp MHE = Equipment Operator
  // (Temp) — 4th catalog entry added 2026-04-21 PM for clean reporting.
  { name: 'Equipment Operator',        category: 'direct', is_salaried: false, hourly_wage: 22.00, notes: 'Permanent associate operating MHE (forklift / reach truck / order picker / yard jockey / etc.).' },
  { name: 'Equipment Operator (Temp)', category: 'direct', is_salaried: false, hourly_wage: 22.00, temp_markup_pct: 38, employment_type: 'temp_agency', notes: 'Temp-agency MHE operator. 38% markup on base wage per heuristics §2.3. Catalog entry is distinct from the permanent Equipment Operator for roster reporting clarity.' },
  { name: 'Material Handler',          category: 'direct', is_salaried: false, hourly_wage: 18.00, notes: 'Permanent warehouse associate — non-MHE (receive / pick / pack / load / VAS / QC / cycle count).' },
  { name: 'Temp Material Handler',     category: 'direct', is_salaried: false, hourly_wage: 18.00, temp_markup_pct: 38, employment_type: 'temp_agency', notes: 'Temp-agency warehouse associate — non-MHE. 38% markup on base wage per heuristics §2.3 (contractual wage load).' },

  // ── DIRECT — 8-role wage ladder (Brock ruling 2026-07-22). NEW models
  // seed differentiated roles so lines land linked and divergence-free from
  // day one (the 07-22 prod migration lesson: the coarse 2-rate catalog
  // couldn't express a realistic wage ladder). Rates follow the Wayfair
  // precedent ladder relative to the $18 MH / $22 EO bases — market wage
  // lookup still adjusts per model. CATALOG_VERSION deliberately NOT bumped:
  // existing models (incl. the four enriched by the 07-22 migration) keep
  // their catalogs; the ladder reaches them only via the explicit
  // "Replace with Standard Roles" action.
  { name: 'Receiver',          category: 'direct', is_salaried: false, hourly_wage: 19.50, notes: 'Receive & unload, dock check-in — non-MHE. Ladder: MH base +$1.50.' },
  { name: 'Picker',            category: 'direct', is_salaried: false, hourly_wage: 18.75, notes: 'Each/case picking — non-MHE. Ladder: MH base +$0.75.' },
  { name: 'Packer',            category: 'direct', is_salaried: false, hourly_wage: 18.50, notes: 'Pack, label, cartonize — non-MHE. Ladder: MH base +$0.50.' },
  { name: 'VAS Kitter',        category: 'direct', is_salaried: false, hourly_wage: 19.00, notes: 'Value-added services / kitting — non-MHE. Ladder: MH base +$1.00.' },
  { name: 'Inventory Control', category: 'direct', is_salaried: false, hourly_wage: 22.50, notes: 'Cycle counts, audits, inventory integrity — senior non-MHE. Ladder top.' },
  { name: 'Replenishment',     category: 'direct', is_salaried: false, hourly_wage: 20.00, notes: 'Replen to forward pick — MHE. Ladder: EO base −$2.00 (short-haul).' },
  { name: 'Shipper/Loader',    category: 'direct', is_salaried: false, hourly_wage: 20.25, notes: 'Stage & load outbound trailers — MHE. Ladder: EO base −$1.75.' },
  { name: 'Putaway Driver',    category: 'direct', is_salaried: false, hourly_wage: 21.50, notes: 'Putaway to reserve — MHE (reach truck). Ladder: EO base −$0.50.' },

  // ── INDIRECT — hourly leads + front-line support (heuristics §2.1) ──
  { name: 'Team Lead',                           category: 'indirect', is_salaried: false, hourly_wage: 22.00, notes: '1 : 15 direct FTE — front-line coordination' },
  { name: 'Line Lead',                           category: 'indirect', is_salaried: false, hourly_wage: 23.00, notes: '1 : 25 direct FTE — process-area lead' },
  { name: 'Inventory Team Lead',                 category: 'indirect', is_salaried: false, hourly_wage: 23.00, notes: '1 : 25 inventory FTE' },
  { name: 'Shipping/Receiving Team Lead',        category: 'indirect', is_salaried: false, hourly_wage: 23.00, notes: '1 : 25 dock FTE' },
  { name: 'QA Coordinator',                      category: 'indirect', is_salaried: false, hourly_wage: 24.00, notes: '1 : 25 direct FTE — process-support' },
  { name: 'CSR',                                 category: 'indirect', is_salaried: false, hourly_wage: 22.00, notes: '1 : 50 direct FTE — customer service rep' },
  { name: 'Senior CSR',                          category: 'indirect', is_salaried: false, hourly_wage: 28.00, notes: '1 : 50 direct FTE — escalation / account CSR' },
  { name: 'Security Guard',                      category: 'indirect', is_salaried: false, hourly_wage: 20.00, notes: '1 : 50 direct FTE — site security' },
  { name: 'Yard Spotter',                        category: 'indirect', is_salaried: false, hourly_wage: 22.00, notes: '≥25 daily trailer moves triggers the role (§2.2)' },

  // ── INDIRECT — salaried supervisors, managers, directors ────────────
  { name: 'Operations Supervisor',               category: 'indirect', is_salaried: true,  annual_salary: 65000, notes: '1 : 25 direct FTE — first-line salaried sup.' },
  { name: 'Inventory Control Supervisor',        category: 'indirect', is_salaried: true,  annual_salary: 70000, notes: '1 : 50 inventory FTE' },
  { name: 'Inventory Manager',                   category: 'indirect', is_salaried: true,  annual_salary: 85000, notes: '1 : 50 inventory FTE' },
  { name: 'QA Supervisor',                       category: 'indirect', is_salaried: true,  annual_salary: 75000, notes: '1 : 50 direct FTE' },
  { name: 'Safety Coordinator',                  category: 'indirect', is_salaried: true,  annual_salary: 72000, notes: '1 : 50 direct FTE' },
  { name: 'Operations Manager',                  category: 'indirect', is_salaried: true,  annual_salary: 95000, notes: '1 : 75 direct FTE — mid-level ops mgmt' },
  { name: 'Admin Ops Manager',                   category: 'indirect', is_salaried: true,  annual_salary: 85000, notes: '1 : 200 direct FTE' },
  { name: 'Asst Ops Manager',                    category: 'indirect', is_salaried: true,  annual_salary: 75000, notes: '1 : 200 direct FTE' },
  { name: 'Industrial Engineer',                 category: 'indirect', is_salaried: true,  annual_salary: 82000, notes: '1 : 200 direct FTE' },
  { name: 'HR-Admin',                            category: 'indirect', is_salaried: true,  annual_salary: 58000, notes: '1 : 200 direct FTE' },
  { name: 'Maintenance Engineer/Manager',        category: 'indirect', is_salaried: true,  annual_salary: 88000, notes: '1 : 200 direct FTE' },
  { name: 'QA Manager',                          category: 'indirect', is_salaried: true,  annual_salary: 90000, notes: '1 : 200 direct FTE' },
  { name: 'Safety Manager',                      category: 'indirect', is_salaried: true,  annual_salary: 90000, notes: '1 : 200 direct FTE' },
  { name: 'Senior Ops Manager',                  category: 'indirect', is_salaried: true,  annual_salary: 120000, notes: '1 : 200 direct FTE' },
  { name: 'Software Super User',                 category: 'indirect', is_salaried: true,  annual_salary: 65000, notes: '1 : 200 direct FTE' },
  { name: 'Operations Director',                 category: 'indirect', is_salaried: true,  annual_salary: 160000, notes: '1 : 400 direct FTE — multi-site or very large single-site' },

  // ── INDIRECT — volume-driven (heuristics §2.2) ──────────────────────
  { name: 'Retail Compliance Specialist',        category: 'indirect', is_salaried: true,  annual_salary: 62000, notes: '1 : 8-10 retail customers — routing guide + dock compliance' },
  { name: 'Wave Tasker',                         category: 'indirect', is_salaried: true,  annual_salary: 52000, notes: '1 per 2-shift 8K-order/day op' },
  { name: 'WMS/LMS Field Support',               category: 'indirect', is_salaried: true,  annual_salary: 70000, notes: '1 per 150 operators' },
  { name: 'Transportation Routing',              category: 'indirect', is_salaried: true,  annual_salary: 58000, notes: '≥100 distinct carrier areas triggers' },
];

/** Bumps when STANDARD_POSITIONS changes enough to warrant re-seeding every
 *  existing project on next load. `shifts._catalogVersion` on each model
 *  gates whether auto-migration runs (see migrateLaborLinesToPositions).
 *  v2: removed legacy activity-named fallback loop.
 *  v3 (Brock 2026-04-21 pm): collapsed direct roles from 15 → 3 (Equipment
 *  Operator, Material Handler, Temp Material Handler) per Brock's direction
 *  that the key delineator is MHE vs non-MHE. Forces re-seed on every
 *  project so catalog aligns with the simpler taxonomy.
 *  v4 (2026-04-21 later pm): added Equipment Operator (Temp) as a 4th direct
 *  role — distinct catalog entry for temp MHE operators, mirroring the
 *  Material Handler / Temp Material Handler split so roster reports can
 *  differentiate cleanly.
 *  2026-07-22 (Brock ruling — ladder seed): 8-role direct ladder added
 *  WITHOUT a version bump, ON PURPOSE. A bump would force-reseed every
 *  existing project on next load and wipe the 07-22 per-model wage-ladder
 *  migration (models 12/116/132/133). New models pick the ladder up via the
 *  undefined-version seed path; existing models only via the explicit
 *  Replace-with-Standard-Roles action. */
const CATALOG_VERSION = 4;

/** Keyword rules mapping a free-text activity/role name onto a standard role
 *  by category. First match wins. Regex-anchored so partial tokens (pick/load)
 *  don't over-match on multi-word position names. Used by the one-time
 *  auto-migration to preserve labor-line ↔ position linkage after catalog
 *  wipe. */
const ROLE_HINT_RULES = [
  // ── Direct — 8-role ladder (2026-07-22), tested BEFORE the generic
  // MHE/MH catch-alls so new models' lines auto-link to the differentiated
  // roles. Order inside the ladder: most specific phrases first.
  [/\binventory\s*control|\bcycle\s*count|\baudit/i,                       'direct', 'Inventory Control'],
  [/\bput[\s-]?away/i,                                                     'direct', 'Putaway Driver'],
  [/\breplen/i,                                                            'direct', 'Replenishment'],
  [/\bstage\s*&?\s*load|\bload\s+(?:outbound|inbound)?\s*(?:trailer|truck)|\bship(?:per)?[\s\/]*load/i, 'direct', 'Shipper/Loader'],
  [/\breceiv|\bunload|\bdock\s*check/i,                                    'direct', 'Receiver'],
  [/value[\s-]?added|\bvas\b|\bkit/i,                                      'direct', 'VAS Kitter'],
  [/\bpack\b|\bpack\s|\blabel|cartoniz/i,                                  'direct', 'Packer'],
  // Pallet picks are MHE work — let them fall through to Equipment Operator.
  [/^(?!.*\bpallet\b).*\bpick/i,                                           'direct', 'Picker'],

  // Direct (Brock 2026-04-21 pm): the distinction is MHE vs non-MHE.
  // Anything mentioning forklift / reach truck / order picker / yard jockey /
  // MHE / lift → Equipment Operator. Everything else → Material Handler.
  // Temp-agency override happens downstream in the migration — a matched MHE
  // line with employment_type=temp_agency resolves to Equipment Operator (Temp)
  // instead. A matched non-MHE temp line resolves to Temp Material Handler.
  //
  // 2026-04-21 PM expansion: added "load trailer", "load outbound/inbound",
  // "replen to reserve/forward" and pallet-move phrases so Wayfair-shaped
  // lines auto-match correctly. These activities inherently require MHE
  // (you can't load a trailer or replen to reserve by hand).
  [/\breach[\s-]?truck|\bvna\b|turret|\bforklift|\bsit[\s-]?down|counterbalance|\border[\s-]?picker|\bcherry[\s-]?picker|\byard\s*jockey|\bjockey|trailer\s+(?:move|load|unload)|(?:load|unload)\s+(?:outbound|inbound)?\s*(?:trailer|truck)|\breplen\w*\s*(?:to|->)\s*(?:reserve|forward|pick|rack)|\bput[\s-]?away\s*(?:to|->)?\s*(?:reserve|rack|pallet)|\bmhe\b|\blift\s*(?:truck|operator)|pallet\s*(?:move|movement)|\breserve\s+replen|\bfull\s*pallet\s*(?:pick|pull)/i,
    'direct', 'Equipment Operator'],
  // Catch-all for any other direct activity — Material Handler is the generic
  // non-MHE warehouse associate (Brock's delineator).
  [/\breceiv|\bput[\s-]?away|\breplen|\bpick|\bpack|\blabel|\bload|outbound|\bship|value[\s-]?added|\bvas\b|\bkit|assembly|\bcycle|\bcount|\baudit|\bqc\b|quality|\bmaterial\s*handler|generic|\bunload|\bstock|\btransfer/i,
    'direct', 'Material Handler'],

  // Indirect — hourly leads + front-line (test BEFORE mid/senior mgr to avoid
  // "team lead" matching "manager" first)
  [/\bteam\s*lead/i,                                      'indirect', 'Team Lead'],
  [/\bline\s*lead/i,                                      'indirect', 'Line Lead'],
  [/\binventory\s*team\s*lead/i,                          'indirect', 'Inventory Team Lead'],
  [/\bship(?:ping)?[\s\/]*receiv(?:ing)?\s*team\s*lead/i, 'indirect', 'Shipping/Receiving Team Lead'],
  [/\bqa\s*coord|quality\s*coord/i,                       'indirect', 'QA Coordinator'],
  [/\bsr\.?\s*csr|\bsenior\s*csr/i,                       'indirect', 'Senior CSR'],
  [/\bcsr\b|customer\s*service/i,                         'indirect', 'CSR'],
  [/\bsecurity\s*guard|\bguard\b/i,                       'indirect', 'Security Guard'],

  // Indirect — salaried supervisors + managers
  [/\binventory\s*control\s*sup|inv\.?\s*ctrl/i,          'indirect', 'Inventory Control Supervisor'],
  [/\binventory\s*mgr|inventory\s*manager/i,              'indirect', 'Inventory Manager'],
  [/\bqa\s*sup|quality\s*sup/i,                           'indirect', 'QA Supervisor'],
  [/\bqa\s*mgr|quality\s*manager/i,                       'indirect', 'QA Manager'],
  [/\bops?\s*sup|operations?\s*sup|supervis|\bcoach/i,    'indirect', 'Operations Supervisor'],
  [/\badmin\s*ops|ops\s*admin/i,                          'indirect', 'Admin Ops Manager'],
  [/\basst\s*ops|assistant\s*ops/i,                       'indirect', 'Asst Ops Manager'],
  [/\bindustrial\s*eng|\bie\b/i,                          'indirect', 'Industrial Engineer'],
  [/\bhr\b|human\s*resources/i,                           'indirect', 'HR-Admin'],
  [/\bmaint/i,                                            'indirect', 'Maintenance Engineer/Manager'],
  [/\bsafety\s*coord/i,                                   'indirect', 'Safety Coordinator'],
  [/\bsafety\s*mgr|safety\s*manager/i,                    'indirect', 'Safety Manager'],
  [/\bsenior\s*ops|sr\.?\s*ops/i,                         'indirect', 'Senior Ops Manager'],
  [/\bsoftware\s*super|super\s*user/i,                    'indirect', 'Software Super User'],
  [/operations?\s*director|\bops?\s*director/i,           'indirect', 'Operations Director'],
  [/operations?\s*manager|\bops?\s*manager|\bmanager/i,   'indirect', 'Operations Manager'],

  // Indirect — volume-driven
  [/retail\s*compliance/i,                                'indirect', 'Retail Compliance Specialist'],
  [/wave\s*task/i,                                        'indirect', 'Wave Tasker'],
  [/wms|lms|field\s*support/i,                            'indirect', 'WMS/LMS Field Support'],
  [/transportation|routing/i,                             'indirect', 'Transportation Routing'],
  [/yard\s*spotter/i,                                     'indirect', 'Yard Spotter'],
];

/** Return the STANDARD_POSITIONS entry best matching a free-text name by
 *  keyword rule. Filters by category so a "Supervisor" direct line doesn't
 *  accidentally match an indirect position. Null if no rule matches. */
function findStandardRoleByHint(name, category) {
  const needle = String(name || '');
  if (!needle.trim()) return null;
  for (const [re, cat, roleName] of ROLE_HINT_RULES) {
    if (cat !== category) continue;
    if (re.test(needle)) {
      const hit = STANDARD_POSITIONS.find(p => p.name === roleName);
      if (hit) return hit;
    }
  }
  return null;
}

/** Normalize STANDARD_POSITIONS into the on-model shape (with id + defaults).
 *  Respects optional `employment_type` + `temp_markup_pct` on the source
 *  entry (Temp Material Handler defaults to temp_agency + 38% markup). */
function materializeStandardPositions() {
  const makeId = () => (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'pos_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  return STANDARD_POSITIONS.map(p => ({
    id: makeId(),
    name: p.name,
    category: p.category,
    employment_type: p.employment_type || 'permanent',
    hourly_wage: p.is_salaried ? 0 : (Number(p.hourly_wage) || 0),
    annual_salary: p.is_salaried ? (Number(p.annual_salary) || 0) : 0,
    is_salaried: !!p.is_salaried,
    temp_markup_pct: Number(p.temp_markup_pct) || 0,
    bonus_pct: null,
    // Per-position Benefit Load override (blank = inherit global total)
    benefit_load_pct: null,
    notes: p.notes || '',
  }));
}

// ============================================================
// SECTIONS — 13 nav sections
// ============================================================

const SECTIONS = [
  // Scope — who, what, where
  { key: 'setup',          label: 'Setup',              icon: 'settings',      group: 'scope' },
  { key: 'volumes',        label: 'Volumes & Profile',  icon: 'bar-chart',     group: 'scope' },
  // Structure — framework to build inside (physical + commercial)
  { key: 'facility',       label: 'Facility',           icon: 'home',          group: 'structure' },
  { key: 'shifts',         label: 'Labor Factors',      icon: 'clock',         group: 'structure' },
  { key: 'pricingBuckets', label: 'Pricing Buckets',    icon: 'layers',        group: 'structure' },
  { key: 'financial',      label: 'Financial',          icon: 'trending-up',   group: 'structure' },
  // Cost — the build itself
  // 2026-07-14 (Brock): flow leads — define the flow, then staff it.
  { key: 'flow',           label: 'Operational Flow',   icon: 'git-merge',     group: 'cost' },
  { key: 'labor',          label: 'Flow & Labor',       icon: 'users',         group: 'cost' },
  { key: 'shiftPlanning',  label: 'Shift Planning',     icon: 'grid',          group: 'cost' },
  { key: 'equipment',      label: 'Equipment',          icon: 'truck',         group: 'cost' },
  { key: 'overhead',       label: 'Overhead',           icon: 'layers',        group: 'cost' },
  { key: 'vas',            label: 'VAS',                icon: 'star',          group: 'cost' },
  { key: 'startup',        label: 'Start-Up',           icon: 'zap',           group: 'cost' },
  { key: 'implementation', label: 'Implementation',     icon: 'flag',          group: 'cost' },
  // Output — what the model produces
  { key: 'summary',        label: 'Summary',            icon: 'pie-chart',     group: 'output' },
  { key: 'pricing',        label: 'Pricing',            icon: 'tag',           group: 'output' },
  { key: 'timeline',       label: 'Cashflow & P&L',           icon: 'calendar',      group: 'output' },
  { key: 'scenarios',      label: 'Scenarios',          icon: 'git-branch',    group: 'output' },
  // Analysis — iterate + governance
  { key: 'whatif',         label: 'What-If Studio',     icon: 'trending-up',   group: 'analysis' },
  { key: 'assumptions',    label: 'Assumptions',        icon: 'sliders',       group: 'analysis' },
  { key: 'linked',         label: 'Linked Designs',     icon: 'link',          group: 'analysis' },
];

/**
 * v2 UI — five-phase grouping. Follows the actual build flow: scope the
 * deal → stand up the framework (facility/shifts/buckets/financial) → build
 * the cost lines INTO those buckets → see the output → analyze + iterate.
 * When flag off, sidebar renders as the flat SECTIONS list (21 Engineering keys).
 */
const SECTION_GROUPS = [
  { key: 'scope',      label: 'Scope',       description: 'Who, what, where' },
  { key: 'structure',  label: 'Structure',   description: 'Framework: facility, shifts, pricing buckets, financial' },
  { key: 'cost',       label: 'Solution',    description: 'The build: labor, equipment, overhead, VAS, startup' },
  { key: 'output',     label: 'Output',      description: 'Summary, pricing rates, cashflow & P&L, scenarios' },
  { key: 'analysis',   label: 'Analysis',    description: 'What-If, assumptions, links' },
];

// ============================================================
// M8b (2026-07-22, Brock GO) — the UX-2 Standard-mode std-* spine is
// DELETED. Quick depth lives in the D shell's Essentials pill (shared/tier.js
// still owns the preference). Only this stale-key migration survives:
// persisted uiPrefs / lastVisited / deep links from pre-M8b sessions can
// still carry std-* keys — coerce them to the Engineering section each
// std step curated so old models open on a real canvas.
// ============================================================
const STD_MIGRATE = {
  'std-basics': 'setup', 'std-volume': 'volumes', 'std-building': 'facility',
  'std-labor': 'labor', 'std-money': 'financial', 'std-results': 'summary',
};

// v0.3-chrome — sidebar drawer toggle (default closed)
let _cmSidebarOpen = false;

// Phase 3 module-local state
let heuristicsCatalog = [];
let heuristicOverrides = {};
let dealScenarios = [];
let currentScenario = null;
// _chromeScenarioRow — purely for the top-bar title (model name + scenario label).
// Kept separate from currentScenario so eager loading does not trigger snapshot
// mode in resolveCalcHeuristics for approved scenarios.
let _chromeScenarioRow = null;
let currentScenarioSnapshots = null;   // grouped { labor:[], facility:[], ..., heuristics:[] }
let currentRevisions = [];
let _lastCalcHeuristics = null;        // set by Summary calc; read by Timeline/Summary banners
let _lastProjections = null;           // yearly projections array from the most recent Summary/Timeline run — enables the M3 banner to show Y1 ramped margin alongside reference-basis
// Position-catalog notes redesign (Brock 2026-04-26): notes used to be a sliver
// inline <input> at the end of each row. Now they live in a per-row collapsible
// sub-row holding a real <textarea>. Track which rows are expanded via id Set
// so state survives section re-renders within the same view session.
const _expandedPositionIds = new Set();
/** 2026-12-08 — position catalog: show roles no line uses (collapsed by default). */
let _posShowUnused = false;
/** Positions added this session stay visible even before a line uses them. */
const _posRecentIds = new Set();
// Phase 4c — cached market labor profile (set when project's market is known)
let currentMarketLaborProfile = null;
// Re-entry guards — prevent infinite render loops when the lazy loader fires
// a post-load renderSection() that then re-triggers bindSectionEvents →
// which sees the same "not loaded yet" state and schedules ANOTHER load.
let _scenariosLoadInFlight = false;
let _scenariosLoadedOnce = false;
let _heuristicsLoadInFlight = false;
// Phase 5b — What-If Studio transient overlay (preview-only; not persisted
// until user hits Apply). Highest-priority layer in resolveCalcHeuristics.
let whatIfTransient = {};

// state-layer-lite seed (S21) — mirror the initial values of the 8
// ui-owned bindings into cmState so other modules (renderers + future
// extractions) can read them via getX() / cmState.X.
setModel(model);
setRefData(refData);
setUserHasInteracted(userHasInteracted);
setWhatIfTransient(whatIfTransient);
setCurrentScenario(currentScenario);
setCurrentScenarioSnapshots(currentScenarioSnapshots);
setHeuristicOverrides(heuristicOverrides);
setCurrentMarketLaborProfile(currentMarketLaborProfile);
let _whatIfDebounce = null;
// Phase 6 — Planning Ratios catalog (ref_planning_ratios + ref_heuristic_categories).
// Separate from heuristicsCatalog above; this is the richer 142-rule engineering
// defaults catalog with applicability filters + SCD.
let planningRatiosCatalog = [];
let planningRatioCategories = [];
let planningRatioOverrides = {};
let _planningRatiosLoadInFlight = false;
/** UI-only: which category card is expanded. Null = all collapsed. */
let _planningRatioOpenCategory = null;

// v2 UI redesign (2026-04-19). M5 (2026-07-13, Brock decision): Labor is
// V2-ONLY — renderLaborV1 + the COST_MODEL_V2_UI escape hatch are retired
// (pre-delete audit in project_decision_labor_v2_only_2026_07_13: V2 covers
// every V1 field + seasonality editor; V1 was unreachable without the flag).
/** Groups the user has collapsed in the grouped sidebar. */
let _collapsedNavGroups = new Set();
/** Which Direct Labor line is currently selected in the master-detail view. */
let _selectedLaborIdx = 0;

/**
 * M5-Operation (2026-07-13) — which flow area is open on the D-shell
 * Operation face. null = derive (follow the selected line's area, else the
 * biggest direct area). Reset alongside _selectedLaborIdx in BOTH reset
 * sites (mount + the pre-renderCurrentView load block — see
 * feedback_state_reset_before_render).
 */
let _opSelectedArea = null;

/**
 * 2026-12-08 — merged Flow & Labor page. _opView: 'map' (flow canvas) |
 * 'table' (all lines by area). _opDrawer: the line open in the side editor,
 * { kind: 'direct'|'indirect', idx } or null. Reset with _opSelectedArea.
 */
let _opView = 'map';
let _opDrawer = null;

/**
 * Indirect Labor seasonal-uplift sub-totals — computed inline via an IIFE
 * inside the tbody render and read by the <tfoot> template literal a few
 * rows later. Kept module-scope so the two spots don't have to re-run the
 * reduce. Cleared on each renderLabor call.
 */
let _indirectBreakdownCache = null;

/**
 * Snapshot of the Pricing Schedule's enriched buckets at the moment the
 * section last rendered. Feeds the override-audit listener so audit rows
 * include the recommended rate the user actually saw on screen — not
 * whatever the model happens to compute later. Cleared on each renderPricing.
 * @type {{ enriched: Array, bucketCosts: Record<string,number>, ts: number } | null}
 */
let _pricingAuditSnapshot = null;

/**
 * Monthly Labor View year scope — 0 = "All years", 1..N = that specific
 * contract year. Default Y1 because the intra-year seasonality pattern
 * is the primary signal; the full contract view conflates seasonality
 * with volume growth.
 */
let _mlvViewYear = 1;

// ============================================================
// LIFECYCLE
// ============================================================

/**
 * Mount the Cost Model Builder.
 * @param {HTMLElement} el
 */
export async function mount(el) {
  rootEl = el;
  activeSection = 'setup';
  model = setModel(createEmptyModel());
  userHasInteracted = setUserHasInteracted(false);
  viewMode = 'landing';
  // Reset Phase 3/4 module state so a prior session's cache doesn't bleed in
  currentScenario = setCurrentScenario(null);
  _chromeScenarioRow = null;
  currentScenarioSnapshots = setCurrentScenarioSnapshots(null);
  currentRevisions = [];
  dealScenarios = [];
  _scenariosLoadedOnce = false;
  _scenariosLoadInFlight = false;
  _heuristicsLoadInFlight = false;
  // M4 — compare mode + baseline cache are per-project
  _dCompareOn = false;
  _dBaselineCmp = null;
  heuristicOverrides = setHeuristicOverrides({});
  currentMarketLaborProfile = setCurrentMarketLaborProfile(null);
  // Phase 6 — planning ratios reset (catalog is shared across projects, don't
  // clear it; but overrides + open-category are per-project/session)
  planningRatioOverrides = {};
  _planningRatioOpenCategory = null;
  _planningRatiosLoadInFlight = false;
  // v2 UI — reset transient selection state
  _selectedLaborIdx = 0;
  _opSelectedArea = null;
  _collapsedNavGroups = new Set();

  // Load reference data + saved models + saved deals + ref_periods in parallel
  try {
    const [rd, models, deals, periods] = await Promise.all([
      api.loadAllRefData().catch(() => ({})),
      api.listModels().catch(() => []),
      api.listDeals().catch(() => []),
      api.fetchRefPeriods().catch(() => []),
    ]);
    refData = setRefData({ ...rd, periods });
    savedModels = models;
    savedDeals  = deals;
  } catch (err) {
    console.warn('[CM] Initial load failed:', err);
  }

  // Listen for cross-tool push events
  bus.on('most:push-to-cm', handleMostPush);
  bus.on('wsc:push-to-cm', handleWscPush);
  bus.on('netopt:push-to-cm', handleNetOptPush);

  // If WSC pushed data before we mounted, consume the sessionStorage handoff.
  // This skips the landing page and takes the user straight into the editor
  // with the WSC facility dimensions applied — the expected behavior of the
  // "Use in Cost Model →" button.
  try {
    const pending = sessionStorage.getItem('wsc_pending_push');
    if (pending) {
      const payload = JSON.parse(pending);
      // Only consume if recent (within 60s) — stale entries shouldn't hijack future opens
      if (payload && payload.at && (Date.now() - payload.at) < 60000) {
        sessionStorage.removeItem('wsc_pending_push');
        // UX-1 P4-1 (2026-07-03): push becomes an UPDATE. If the active deal
        // context resolves to a single target model (one model on the deal,
        // or exactly one Baseline), load it and merge the WSC payload into it
        // instead of spawning an unsaved orphan draft. Fallback: fresh model
        // prestamped with the deal so Save still links it.
        const _wscTarget = _resolveDealTargetModel();
        if (_wscTarget) {
          await loadModelByCmId(_wscTarget.id);
        }
        handleWscPush(payload);
        if (_wscTarget) {
          showToast(`Merged Warehouse Sizing output into "${_wscTarget.name || 'deal model'}" — review and Save.`, 'success');
        } else {
          const _ctx = dealContext.getActive();
          if (_ctx && model?.projectDetails && !model.projectDetails.dealId) model.projectDetails.dealId = _ctx.id;
          // C1/S1 (2026-07-22): fresh fallback draft also inherits the site
          // binding (same shape as the pending-new relay). Seeds new models
          // only — the _wscTarget UPDATE branch above never rebinds.
          if (_ctx && _ctx.siteId && model?.projectDetails && !model.projectDetails.siteId) model.projectDetails.siteId = _ctx.siteId;
        }
      } else {
        // Stale — discard
        sessionStorage.removeItem('wsc_pending_push');
      }
    }
  } catch (e) {
    console.warn('[CM] Failed to consume WSC push handoff:', e);
  }

  // Brock 2026-04-20 — MOST→CM sessionStorage handoff (mirror of WSC above).
  // Without this, clicking "Push to Cost Model →" on MOST silently dropped
  // the payload because CM wasn't mounted yet to hear the bus emit.
  try {
    const pending = sessionStorage.getItem('most_pending_push');
    if (pending) {
      const payload = JSON.parse(pending);
      if (payload && payload.at && (Date.now() - payload.at) < 60000) {
        sessionStorage.removeItem('most_pending_push');
        // UX-1 P4-1 (2026-07-03): same deal-target update semantics as the
        // WSC handoff above — single resolvable deal model gets the labor
        // lines merged in; otherwise fresh model prestamped with the deal.
        const _mostTarget = _resolveDealTargetModel();
        if (_mostTarget) {
          await loadModelByCmId(_mostTarget.id);
        } else if (viewMode !== 'editor') {
          model = setModel(createEmptyModel());
          resetDirty();
          userHasInteracted = setUserHasInteracted(false);
          viewMode = 'editor';
        }
        handleMostPush(payload);
        if (_mostTarget) {
          showToast(`Merged MOST labor lines into "${_mostTarget.name || 'deal model'}" — review and Save.`, 'success');
        } else {
          const _ctx = dealContext.getActive();
          if (_ctx && model?.projectDetails && !model.projectDetails.dealId) model.projectDetails.dealId = _ctx.id;
          // C1/S1 (2026-07-22): fresh fallback draft also inherits the site
          // binding (same shape as the pending-new relay). Seeds new models
          // only — the _mostTarget UPDATE branch above never rebinds.
          if (_ctx && _ctx.siteId && model?.projectDetails && !model.projectDetails.siteId) model.projectDetails.siteId = _ctx.siteId;
        }
      } else {
        sessionStorage.removeItem('most_pending_push');
      }
    }
  } catch (e) {
    console.warn('[CM] Failed to consume MOST push handoff:', e);
  }

  // Brock 2026-04-25 — NetOpt->CM sessionStorage handoff (mirror MOST/WSC).
  try {
    const pending = sessionStorage.getItem('netopt_pending_cm_push');
    if (pending) {
      const payload = JSON.parse(pending);
      if (payload && payload.at && (Date.now() - payload.at) < 60000) {
        sessionStorage.removeItem('netopt_pending_cm_push');
        if (viewMode !== 'editor') {
          model = setModel(createEmptyModel());
          resetDirty();
          userHasInteracted = setUserHasInteracted(false);
          viewMode = 'editor';
        }
        handleNetOptPush(payload);
      } else {
        sessionStorage.removeItem('netopt_pending_cm_push');
      }
    }
  } catch (e) {
    console.warn('[CM] Failed to consume NetOpt push handoff:', e);
  }

  // 2026-04-27 — Deal Management → CM handoff. When the user clicks an
  // "Open <scenario> →" button on a real deal, we stash the model id in
  // sessionStorage and navigate here. Open it directly into the editor so
  // the user doesn't have to click again on the landing.
  try {
    const pendingOpen = sessionStorage.getItem('cm_pending_open');
    if (pendingOpen) {
      const payload = JSON.parse(pendingOpen);
      if (payload && payload.at && (Date.now() - payload.at) < 60000 && payload.id) {
        sessionStorage.removeItem('cm_pending_open');
        const full = await api.getModel(Number(payload.id));
        if (full) {
          if (full.project_data) {
            model = setModel({ ...createEmptyModel(), ...full.project_data, id: full.id });
          } else {
            // Legacy fallback — minimal hydrate so editor has something to render.
            model = setModel(createEmptyModel());
            model.id = full.id;
            model.projectDetails = model.projectDetails || {};
            if (full.name) model.projectDetails.name = full.name;
            if (full.client_name) model.projectDetails.clientName = full.client_name;
            if (full.market_id) model.projectDetails.market = full.market_id;
            if (full.deal_deals_id) model.projectDetails.dealId = full.deal_deals_id;
          }
          setSavedMeta(full.updated_at || full.created_at || null, null);
          resetDirty();
          userHasInteracted = setUserHasInteracted(false);
          viewMode = 'editor';
          activeSection = 'setup';
          // 2026-04-30 (F1) — Phase 5.4 cross-tool drillback consumes the
          // focus hint here too. mount()'s direct hydrate path bypasses
          // loadModelByCmId, so without this the chip click would never
          // activate the channel + Volumes section even though the
          // pending-open hand-off worked.
          try {
            const dHint = consumeCmDrillbackHint();
            if (dHint && String(dHint.cmId) === String(model.id) && dHint.channelKey) {
              const ch = (model.channels || []).find(c => c.key === dHint.channelKey);
              if (ch) {
                _activeChannelKey = ch.key;
                activeSection = 'volumes';
              }
            }
          } catch (err) { console.warn('[CM] drillback hint consume (mount) failed:', err); }
        }
      } else {
        sessionStorage.removeItem('cm_pending_open');
      }
    }
  } catch (e) {
    console.warn('[CM] Failed to consume Deal-Management open handoff:', e);
  }

  // 2026-04-27 — Deal Management → CM "create new for deal" handoff.
  // Pre-stamps the new (empty) model with the deal id so saving links it.
  try {
    const pendingNew = sessionStorage.getItem('cm_pending_new_for_deal');
    if (pendingNew) {
      const payload = JSON.parse(pendingNew);
      if (payload && payload.at && (Date.now() - payload.at) < 60000 && payload.dealId) {
        sessionStorage.removeItem('cm_pending_new_for_deal');
        if (viewMode !== 'editor') {
          model = setModel(createEmptyModel());
          resetDirty();
          userHasInteracted = setUserHasInteracted(false);
          viewMode = 'editor';
          activeSection = 'setup';
        }
        if (model && model.projectDetails) {
          model.projectDetails.dealId = payload.dealId;
          // S1 (2026-07-22): "New scenario" launched from a Site page
          // pre-stamps the site so the save lands attached, not Unassigned.
          if (payload.siteId) model.projectDetails.siteId = payload.siteId;
          _markCmDirty();
        }
      } else {
        sessionStorage.removeItem('cm_pending_new_for_deal');
      }
    }
  } catch (e) {
    console.warn('[CM] Failed to consume Deal-Management create handoff:', e);
  }

  // A-rail (2026-07-22 s2): the Deal-Management pending-open handoff above
  // hydrates the model DIRECTLY (bypasses loadModelByCmId), so it needs the
  // same eager profile load before first paint. Empty-model mounts have no
  // market → instant no-op.
  await ensureMarketLaborProfileLoaded();

  // C3 (2026-07-22): COLD-START GATE — if no entry path above flipped us into
  // the editor (no cm_pending_open deep link, no cm_pending_new_for_deal, no
  // WSC/MOST/NetOpt push relay, no drillback consume), viewMode is still
  // 'landing' and CM opens on the shared scenario landing like every other
  // revamped tool. Every targeted entry path sets viewMode='editor' before
  // this line (directly or via loadModelByCmId/handle*Push) and is therefore
  // byte-identical to pre-C3 behavior. In-session returns to the landing
  // (Load button → handleLoad) still render the classic renderLanding grid.
  if (viewMode === 'landing') {
    await renderCmScenarioLanding();
    return;
  }
  renderCurrentView();

}

/**
 * C3 (2026-07-22): shared scenario-landing as CM's cold-start first screen
 * (audit: "CM is the only revamped tool not on scenario-landing"). Called
 * ONLY from mount()'s cold-start gate above. Uses existing CM api fns only:
 * listModels / duplicateModel / deleteModel, loadModelByCmId for open and
 * openCmTemplatePicker for new — no new mutation paths.
 */
async function renderCmScenarioLanding() {
  if (!rootEl) return;
  applyToolCrumb(''); // same as renderLanding — no model crumb on the landing
  await renderScenarioLanding(rootEl, {
    toolName: 'Cost Model',
    toolCode: 'COST',
    toolKey: 'cm',
    accent: '#ff3a00', // CM's existing accent (see renderLanding hover color)
    list: () => api.listModels(),
    getId: (r) => r.id,
    getName: (r) => r.name || 'Untitled Model',
    getUpdated: (r) => r.updated_at || r.created_at,
    // A cost model has no parent CM; deal linkage rides deal_deals_id.
    getParent: (r) => ({ cmId: null, dealId: r.deal_deals_id || null }),
    getSubtitle: (r) => [r.scenario_label, r.client_name].filter(Boolean).join(' · '),
    onOpen: (row) => loadModelByCmId(row.id),
    onNew: () => openCmTemplatePicker(),
    onCopy: async (row) => {
      await api.duplicateModel(row.id);
      try { savedModels = await api.listModels(); } catch (_) {}
    },
    onDelete: async (row) => {
      await api.deleteModel(row.id);
      savedModels = savedModels.filter(m => m.id !== row.id);
    },
  });
}

/**
 * UX-1 P4-1 (2026-07-03): resolve the deal-context's target model for
 * push-becomes-update semantics. Returns a savedModels row when the active
 * deal has exactly one model, or exactly one Baseline among several.
 * Null = no context / ambiguous → caller falls back to a fresh draft.
 */
function _resolveDealTargetModel() {
  try {
    const ctx = dealContext.getActive();
    if (!ctx) return null;
    const mine = (savedModels || []).filter(m => String(m.deal_deals_id || '') === ctx.id);
    if (mine.length === 1) return mine[0];
    const base = mine.filter(m => /^baseline$/i.test(String(m.scenario_label || '')));
    if (base.length === 1) return base[0];
    return null;
  } catch { return null; }
}

/** Render whichever view (landing vs editor) is active. Re-wires its events. */
/** M8b (2026-07-22) — was _applyTierOpenRemap. The std-* spine is gone;
 *  the only remap left is stale-key MIGRATION: persisted std keys from
 *  pre-M8b sessions coerce to their Engineering counterpart. Must still run
 *  BEFORE renderShell(): the chrome is built from activeSection (2026-07-04
 *  live-walk lesson). */
function _migrateStaleStdKey() {
  if (viewMode !== 'editor') return;
  if (STD_MIGRATE[activeSection]) activeSection = STD_MIGRATE[activeSection];
}

function renderCurrentView() {
  if (!rootEl) return;
  if (viewMode === 'landing') {
    rootEl.innerHTML = renderLanding();
    wireLandingEvents();
  } else {
    _migrateStaleStdKey();
    if (activeSection === 'flow' && _useDShell()) { activeSection = 'labor'; _opView = 'map'; }
    // M3 — Concept D shell (opt-in). Same section renderers, same
    // data-tc-* delegation contract, different chrome around them.
    // M8b — the D shell is the only editor chrome (classic renderShell()
    // deleted with the flag).
    rootEl.innerHTML = shellD.renderShellD(_buildDShellOpts()) + _cmExtraStyles();
    wireEditorEvents();
  }
}

/**
 * Load a saved cost-model project by id, hydrate state, and switch to the
 * editor view. Extracted from the landing-card click handler so the same
 * load path can be reused (e.g. "switch scenario" from Linked Designs).
 *
 * @param {number} id  cost_model_projects.id
 */
async function loadModelByCmId(id) {
  if (!id) return;
  try {
    const full = await api.getModel(id);
    if (!full) { showToast('Model not found — it may have been deleted.', 'error'); return; }
    if (full.project_data) {
      model = setModel({ ...createEmptyModel(), ...full.project_data, id: full.id });
      setSavedMeta(full.updated_at || full.created_at || null, null);
      if (!model.projectDetails) model.projectDetails = createEmptyModel().projectDetails;
      const pdHydrate = model.projectDetails;
      if (!pdHydrate.environment && full.environment_type) pdHydrate.environment = String(full.environment_type).toLowerCase();
      // R12: split-environment hydration. Prefer new flat columns; fall back
      // to inferring from legacy environment_type when the project predates
      // the split (created before 2026-04-30 migration).
      if (!pdHydrate.storageEnvironment && full.storage_environment) {
        pdHydrate.storageEnvironment = String(full.storage_environment).toLowerCase();
      }
      if (!pdHydrate.vertical && full.industry_vertical) {
        pdHydrate.vertical = String(full.industry_vertical).toLowerCase();
      }
      if (!pdHydrate.storageEnvironment || !pdHydrate.vertical) {
        const legacy = String(full.environment_type || pdHydrate.environment || '').toLowerCase().trim();
        const STORAGE_SET = new Set(['ambient','refrigerated','freezer','temperature_controlled','cold','chilled','frozen','temp controlled','temp_controlled','temperature controlled']);
        const VERTICAL_SET = new Set(['ecommerce','e-commerce','retail','food & beverage','food and beverage','food_beverage','industrial','pharmaceutical','pharma','automotive','consumer goods','consumer_goods','other']);
        const STORAGE_NORM = {'cold':'refrigerated','chilled':'refrigerated','frozen':'freezer','temp controlled':'temperature_controlled','temp_controlled':'temperature_controlled','temperature controlled':'temperature_controlled'};
        const VERTICAL_NORM = {'e-commerce':'ecommerce','food & beverage':'food_beverage','food and beverage':'food_beverage','pharma':'pharmaceutical','consumer goods':'consumer_goods'};
        if (!pdHydrate.storageEnvironment && legacy && STORAGE_SET.has(legacy)) pdHydrate.storageEnvironment = STORAGE_NORM[legacy] || legacy;
        if (!pdHydrate.vertical && legacy && VERTICAL_SET.has(legacy)) pdHydrate.vertical = VERTICAL_NORM[legacy] || legacy;
      }
      if (!pdHydrate.market && full.market_id) pdHydrate.market = full.market_id;
      if (!pdHydrate.clientName && full.client_name) pdHydrate.clientName = full.client_name;
      if (!pdHydrate.contractTerm && full.contract_term_years) pdHydrate.contractTerm = full.contract_term_years;
      if (!pdHydrate.dealId && full.deal_deals_id) pdHydrate.dealId = full.deal_deals_id;
      // S1 (2026-07-22): hydrate the site binding so save round-trips keep it.
      if (!pdHydrate.siteId && full.site_id) pdHydrate.siteId = full.site_id;
      if (!pdHydrate.name && full.name) pdHydrate.name = full.name;
      if (!model.financial) model.financial = createEmptyModel().financial;
      const fin = model.financial;
      const gaMissing  = fin.gaMargin == null || Number(fin.gaMargin) === 0;
      const mgmtMissing = fin.mgmtFeeMargin == null || Number(fin.mgmtFeeMargin) === 0;
      if (gaMissing) {
        fin.gaMargin = full.ga_margin_pct != null
          ? Number(full.ga_margin_pct)
          : Number((Number(fin.targetMargin || 12) * 0.375).toFixed(2));
      }
      if (mgmtMissing) {
        fin.mgmtFeeMargin = full.mgmt_fee_margin_pct != null
          ? Number(full.mgmt_fee_margin_pct)
          : Number((Number(fin.targetMargin || 12) * 0.625).toFixed(2));
      }
      fin.targetMargin = Number((Number(fin.gaMargin || 0) + Number(fin.mgmtFeeMargin || 0)).toFixed(2));
      if (fin.sgaOverlayPct == null && full.sga_overlay_pct != null) fin.sgaOverlayPct = Number(full.sga_overlay_pct);
      if (fin.sgaAppliesTo == null && full.sga_applies_to != null) fin.sgaAppliesTo = full.sga_applies_to;
      if (!model.projectDetails.contractType && full.contract_type) model.projectDetails.contractType = full.contract_type;
      if (model.projectDetails.taxRate == null && full.tax_rate_pct != null) model.projectDetails.taxRate = Number(full.tax_rate_pct);
      try { window.__cmLoadedModel = model; } catch (_) {}
    } else {
      model = setModel(reconstructModelFromFlatRow(full));
      setSavedMeta(full.updated_at || full.created_at || null, null);
      showToast('Legacy model loaded from summary fields. Save to upgrade to the new format.', 'info');
    }
    (model.laborLines || []).forEach(l => {
      if ((l.annual_hours || 0) === 0 && (l.volume || 0) > 0 && (l.base_uph || 0) > 0) {
        recomputeLineHours(l);
      }
    });
    migrateLaborLinesToPositions(model);
    api.backfillEquipmentLineTypes(model);
    api.backfillChannelsFromLegacy(model);
    api.normalizeChannelActivities(model); // S7 — inbound/transfer → outbound (engine semantics unchanged)
    api.migrateLaborVolumeSources(model);  // S7d — volume_source_idx → channel-key refs (numbers untouched)
    resetDirty();
    userHasInteracted = setUserHasInteracted(false);
    activeSection = 'setup';
    viewMode = 'editor';
    currentScenario = setCurrentScenario(null);
    currentScenarioSnapshots = setCurrentScenarioSnapshots(null);
    currentRevisions = [];
    dealScenarios = [];
    _scenariosLoadedOnce = false;
    _scenariosLoadInFlight = false;
    heuristicOverrides = setHeuristicOverrides({});
    currentMarketLaborProfile = setCurrentMarketLaborProfile(null);
    planningRatioOverrides = {};
    _planningRatioOpenCategory = null;
    _selectedLaborIdx = 0;
    _opSelectedArea = null; // M5 — Operation-face area selection is per-project
    _opDrawer = null;
    linkedDesigns = null;
    _linkedDesignsLoadInFlight = false;
    // Reset scenario family cache so the new project's family loads
    scenarioFamily = null;
    _scenarioFamilyLoadInFlight = false;
    _chromeScenarioRow = null;
    // M4 — compare mode + inspector selection are per-project. MUST clear
    // BEFORE renderCurrentView below: bindSectionEvents re-renders the rail
    // inspector during that pass, and a surviving _activeProvCell made it
    // keep explaining the PREVIOUS project's numbers (M4b walk find; the
    // first fix sat after renderCurrentView and changed nothing visible).
    _dCompareOn = false;
    _dBaselineCmp = null;
    _activeProvCell = null;
    // A-rail (2026-07-22 s2, Brock ruling: Option A — eager load). The market
    // labor profile keys computeAll's memo fingerprint but used to load ONLY
    // on Summary/Timeline open (sole call site), so every computeAll surface
    // (header KPI strip, D-shell P&L rail) painted a profile-less transient
    // until then (Hearthwood: $7.86M/29.2% → $8.00M/29.3%). Await BEFORE the
    // first render so the rail's first paint is the canonical profile-loaded
    // number. Markets without a profile row resolve null → byte-identical.
    // Fetch failure is swallowed inside ensureMarketLaborProfileLoaded
    // (profile stays null; render proceeds).
    await ensureMarketLaborProfileLoaded();
    renderCurrentView();
    refreshSaveStateChip();

    // Phase 5.4 — consume cross-tool drillback hint. When WSC/NetOpt/OFP
    // dispatched the user here with a channelKey hint, activate that
    // channel tab + jump to the Volumes & Profile section.
    try {
      const hint = consumeCmDrillbackHint();
      if (hint && String(hint.cmId) === String(id) && hint.channelKey) {
        const ch = (model.channels || []).find(c => c.key === hint.channelKey);
        if (ch) {
          _activeChannelKey = ch.key;
          activeSection = 'volumes';
          renderCurrentView();
          showToast(`Drilled back to channel "${ch.name || ch.key}" from the linked tool.`, 'info');
        }
      }
    } catch (err) { console.warn('[CM] drillback hint consume failed:', err); }

    // Eagerly fetch the scenario row so the chrome title shows the scenario
    // label (Baseline / Pessimistic / Optimistic) from the moment the model opens.
    api.getScenarioByProject(id).then(row => {
      _chromeScenarioRow = row || null;
      if (rootEl && viewMode === 'editor') {
        try { _refreshTopChrome(); } catch (_) {}
      }
    }).catch(() => {});
    // M3 — D-shell scenario tab row: fetch the family only when the flag is
    // on (2-4 light selects; classic chrome never needs them). (M4 per-
    // project resets live in the pre-render reset block above — they must
    // run before renderCurrentView.)
    _dScenarioFamily = [];
    // M8b — the D shell is the only chrome; always fetch the family.
    api.listScenarioFamilyForProject(id).then(rows => {
      _dScenarioFamily = Array.isArray(rows) ? rows : [];
      if (rootEl && viewMode === 'editor') {
        try { _refreshTopChrome(); } catch (_) {}
      }
    }).catch(() => {});
  } catch (err) {
    console.error('[CM] Load failed:', err);
    showToast('Load failed: ' + err.message, 'error');
  }
}

/** UX-2 / D6 — create a fresh model from a starter template and enter the
 *  editor. Shared by the template-picker cards. */
function _createNewModelFromTemplate(templateKey) {
  model = setModel(applyStarterTemplate(createEmptyModel(), templateKey));
  // UX-1 D2 (2026-07-03): if a deal context is active (set by the deal
  // workspace), prestamp the new model so Save links it — replaces the
  // cm_pending_new_for_deal 60s relay as the durable path.
  {
    const _ctx = dealContext.getActive();
    if (_ctx && model?.projectDetails) {
      model.projectDetails.dealId = _ctx.id;
      // C1/S1 (2026-07-22): site binding — mirror the cm_pending_new_for_deal
      // relay's shape so a template model born on a Site page saves attached,
      // not Unassigned. New models only; updates never rebind.
      if (_ctx.siteId) model.projectDetails.siteId = _ctx.siteId;
    }
  }
  resetDirty();
  userHasInteracted = setUserHasInteracted(false);
  activeSection = 'setup';
  viewMode = 'editor';
  renderCurrentView();
}

/** UX-2 / D6 — starter-template picker overlay (Blank / eComm DC /
 *  B2B Retail / Cold Chain). Body-level with data-hub-overlay so the P3-4
 *  unmount sweep tears it down; Escape + backdrop close. */
function openCmTemplatePicker() {
  document.querySelectorAll('body > [data-hub-overlay="cm-tpl-picker"]').forEach(n => n.remove());
  const ov = document.createElement('div');
  ov.setAttribute('data-hub-overlay', 'cm-tpl-picker');
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.55);z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;';
  ov.innerHTML = `
    <div style="background:#fff;border-radius:12px;max-width:720px;width:100%;padding:22px 24px;box-shadow:0 24px 64px rgba(0,0,0,0.35);" role="dialog" aria-label="Choose a starting point">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <div style="font-size:16px;font-weight:800;color:var(--ies-navy);">Start a new cost model</div>
        <button data-tpl-close style="border:none;background:none;font-size:18px;cursor:pointer;color:var(--ies-gray-400);">✕</button>
      </div>
      <div style="font-size:12px;color:var(--ies-gray-500);margin-bottom:14px;">Templates pre-fill volumes, building and assets with catalog defaults — every number stays editable and nothing is saved until you hit Save.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px;">
        ${Object.entries(CM_STARTER_TEMPLATES).map(([k, t]) => `
          <button data-cm-template="${k}" style="text-align:left;border:1px solid var(--ies-gray-200);border-radius:10px;padding:14px;background:#fff;cursor:pointer;transition:border-color .12s, box-shadow .12s;"
                  onmouseover="this.style.borderColor='var(--ies-blue)';this.style.boxShadow='0 2px 10px rgba(0,71,171,0.12)';"
                  onmouseout="this.style.borderColor='var(--ies-gray-200)';this.style.boxShadow='none';">
            <div style="font-size:14px;font-weight:700;color:var(--ies-navy);margin-bottom:4px;">${t.label}${k === 'blank' ? '' : ' <span style="font-size:9px;font-weight:700;padding:2px 6px;border-radius:6px;background:var(--c-warn-bg);color:var(--c-warn-ink);letter-spacing:0.04em;">DEFAULTS</span>'}</div>
            <div style="font-size:12px;color:var(--ies-gray-500);line-height:1.45;">${t.description}</div>
          </button>
        `).join('')}
      </div>
    </div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', (e) => {
    if (e.target === ov) { close(); return; }
    const closeBtn = /** @type {HTMLElement} */ (e.target).closest('[data-tpl-close]');
    if (closeBtn) { close(); return; }
    const card = /** @type {HTMLElement} */ (e.target).closest('[data-cm-template]');
    if (card) {
      const key = card.getAttribute('data-cm-template');
      close();
      _createNewModelFromTemplate(key);
    }
  });
  document.addEventListener('keydown', onKey);
  ov.__hubOverlayTeardown = close;
  document.body.appendChild(ov);
}

function wireLandingEvents() {
  if (!rootEl) return;
  // UX-1 D2: drop the deal binding from the landing chip.
  rootEl.querySelector('[data-dc-clear]')?.addEventListener('click', () => {
    dealContext.clearActive();
    renderCurrentView();
  });
  // UX-2 / D6 (decision #3): Create New opens the starter-template picker
  // instead of silently seeding the demo eComm DC.
  rootEl.querySelector('#cm-create-new')?.addEventListener('click', () => {
    openCmTemplatePicker();
  });

  // Delete button on landing card — confirms, removes row from Supabase, re-renders.
  rootEl.querySelectorAll('[data-cm-delete]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation(); // don't trigger the card-open handler
      const id = Number(btn.getAttribute('data-cm-delete'));
      const name = btn.getAttribute('data-cm-name') || `Model #${id}`;
      if (!id) return;
      if (!(await showConfirm(`Delete "${name}"? This cannot be undone.`, { okLabel: 'Delete', danger: true }))) return;
      try {
        await api.deleteModel(id);
        savedModels = savedModels.filter(m => m.id !== id);
        renderCurrentView();
      } catch (err) {
        console.error('[CM] Delete failed:', err);
        showToast('Delete failed: ' + err.message, 'error');
      }
    });
  });

  // Duplicate button on landing card — clones row in Supabase, re-renders.
  rootEl.querySelectorAll('[data-cm-duplicate]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation(); // don't trigger the card-open handler
      const id = Number(btn.getAttribute('data-cm-duplicate'));
      const name = btn.getAttribute('data-cm-name') || `Model #${id}`;
      if (!id) return;
      try {
        await api.duplicateModel(id);
        savedModels = await api.listModels();
        renderCurrentView();
        showToast(`Duplicated "${name}".`, 'success');
      } catch (err) {
        console.error('[CM] Duplicate failed:', err);
        showToast('Duplicate failed: ' + err.message, 'error');
      }
    });
  });

  rootEl.querySelectorAll('[data-cm-card]').forEach(card => {
    card.addEventListener('click', async () => {
      const id = Number(card.getAttribute('data-cm-card'));
      await loadModelByCmId(id);
    });
  });

  // CM-LND-1 (2026-04-25): persist deal-group collapse state to localStorage
  // so users don't have to re-collapse on every navigation back to the landing.
  rootEl.querySelectorAll('details[data-cm-deal-group]').forEach(det => {
    det.addEventListener('toggle', () => {
      const key = det.getAttribute('data-cm-deal-group');
      let collapsed = {};
      try { collapsed = JSON.parse(localStorage.getItem('cm-deal-group-collapsed') || '{}'); } catch {}
      if (det.open) delete collapsed[key]; else collapsed[key] = true;
      try { localStorage.setItem('cm-deal-group-collapsed', JSON.stringify(collapsed)); } catch {}
    });
  });

  // CM-LND-2 (2026-04-26): drag-to-reassign — drop a card on a different
  // deal group's summary header to move it. Same-group drops are no-ops.
  // Persists via api.reassignModelToDeal (partial update — no project_data
  // round-trip). Confirms before persisting; toasts on result.
  let _cmDragInfo = null;
  rootEl.querySelectorAll('.cm-landing-card').forEach(card => {
    card.addEventListener('dragstart', (e) => {
      const id = Number(card.getAttribute('data-cm-card'));
      const name = card.getAttribute('data-cm-name') || `Model #${id}`;
      const fromKey = card.closest('details[data-cm-deal-group]')?.getAttribute('data-cm-deal-group') || '__unassigned__';
      _cmDragInfo = { id, name, fromKey };
      card.classList.add('cm-landing-card--dragging');
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(id));
      } catch (_) {}
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('cm-landing-card--dragging');
      _cmDragInfo = null;
      rootEl.querySelectorAll('.cm-landing-group--dragover').forEach(el => el.classList.remove('cm-landing-group--dragover'));
    });
  });

  rootEl.querySelectorAll('details[data-cm-deal-group]').forEach(det => {
    const summary = det.querySelector('summary');
    if (!summary) return;
    const myKey = det.getAttribute('data-cm-deal-group');
    summary.addEventListener('dragover', (e) => {
      if (!_cmDragInfo) return;
      if (_cmDragInfo.fromKey === myKey) return; // self-drop is a no-op
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      summary.classList.add('cm-landing-group--dragover');
    });
    summary.addEventListener('dragleave', () => {
      summary.classList.remove('cm-landing-group--dragover');
    });
    summary.addEventListener('drop', async (e) => {
      e.preventDefault();
      summary.classList.remove('cm-landing-group--dragover');
      if (!_cmDragInfo) return;
      if (myKey === _cmDragInfo.fromKey) return;
      const targetDealId = myKey === '__unassigned__' ? null : myKey;
      const targetLabel = summary.querySelector('span')?.textContent?.trim() || (myKey === '__unassigned__' ? 'Unassigned' : myKey);
      const sourceName = _cmDragInfo.name;
      const movedId = _cmDragInfo.id;
      _cmDragInfo = null;
      const ok = await showConfirm(`Move "${sourceName}" to "${targetLabel}"?`, { okLabel: 'Move' });
      if (!ok) return;
      try {
        await api.reassignModelToDeal(movedId, targetDealId);
        savedModels = await api.listModels();
        renderCurrentView();
        showToast(`Moved "${sourceName}" to "${targetLabel}".`, 'success');
      } catch (err) {
        console.error('[CM-LND-2] Reassign failed:', err);
        showToast('Move failed: ' + (err && err.message ? err.message : err), 'error');
      }
    });
  });
}

/**
 * Build a minimal v3 model object from a row that has only the flat cost_model_projects
 * columns (no project_data jsonb). Covers rows created before the v3 persistence backfill.
 * @param {any} row
 * @returns {object}
 */
function reconstructModelFromFlatRow(row) {
  const empty = createEmptyModel();
  // Volume columns → volumeLines
  const volumeMap = [
    { name: 'Pallets Received',   uom: 'pallets', key: 'vol_pallets_received',   isOut: false },
    { name: 'Put-Away (Pallets)', uom: 'pallets', key: 'vol_pallets_putaway',    isOut: false },
    { name: 'Pallets Shipped',    uom: 'pallets', key: 'vol_pallets_shipped',    isOut: true  },
    { name: 'Cases Picked',       uom: 'cases',   key: 'vol_cases_picked',       isOut: false },
    { name: 'Eaches Picked',      uom: 'eaches',  key: 'vol_eaches_picked',      isOut: false },
    { name: 'Orders Packed',      uom: 'orders',  key: 'vol_orders_packed',      isOut: false },
    { name: 'Replenishments',     uom: 'moves',   key: 'vol_replenishments',     isOut: false },
    { name: 'Returns Processed',  uom: 'orders',  key: 'vol_returns_processed',  isOut: false },
    { name: 'VAS Units',          uom: 'eaches',  key: 'vol_vas_units',          isOut: false },
  ];
  const volumeLines = volumeMap
    .filter(v => Number(row[v.key] || 0) > 0)
    .map(v => ({ name: v.name, volume: Number(row[v.key]), uom: v.uom, isOutboundPrimary: v.isOut }));
  // If no volumes, keep starter volumes so the form isn't empty
  return {
    ...empty,
    id: row.id,
    projectDetails: {
      name: row.name || '',
      clientName: row.client_name || '',
      market: row.market_id || '',
      // R12 — split environment
      storageEnvironment: row.storage_environment || _legacyEnvToStorage(row.environment_type) || '',
      vertical: row.industry_vertical || _legacyEnvToVertical(row.environment_type) || '',
      environment: row.environment_type || '',
      facilityLocation: '',
      contractTerm: row.contract_term_years || 5,
      dealId: row.deal_deals_id || null,
    },
    volumeLines: volumeLines.length ? volumeLines : empty.volumeLines,
    facility: { ...empty.facility, totalSqft: Number(row.facility_sqft || empty.facility.totalSqft) },
    shifts: {
      shiftsPerDay: row.shifts_per_day || empty.shifts.shiftsPerDay,
      hoursPerShift: Number(row.hours_per_shift || empty.shifts.hoursPerShift),
      daysPerWeek: row.days_per_week || empty.shifts.daysPerWeek,
      weeksPerYear: row.operating_weeks_per_year || empty.shifts.weeksPerYear,
    },
    financial: {
      ...empty.financial,
      // M1 (2026-04-21): G&A + Mgmt Fee are the source of truth; targetMargin
      // is the derived sum. Fall back to target_margin_pct with 37.5/62.5 split
      // for rows that haven't been migrated yet.
      // W1 (2026-07-13, Brock ruling): fallback total standardized on the
      // empty-model default 12 (the 16 was a pre-M1 fossil), and targetMargin
      // is ALWAYS the derived ga+mgmt sum — header and components can no
      // longer disagree on column-less legacy rows.
      ...(() => {
        const ga   = Number(row.ga_margin_pct       ?? (Number(row.target_margin_pct || 12) * 0.375).toFixed(2));
        const mgmt = Number(row.mgmt_fee_margin_pct ?? (Number(row.target_margin_pct || 12) * 0.625).toFixed(2));
        return { gaMargin: ga, mgmtFeeMargin: mgmt, targetMargin: Number((ga + mgmt).toFixed(2)) };
      })(),
      annualEscalation: Number(row.labor_escalation_pct || empty.financial.annualEscalation),
      volumeGrowth: Number(row.annual_volume_growth_pct || empty.financial.volumeGrowth),
    },
    pricingBuckets: Array.isArray(row.pricing_buckets) && row.pricing_buckets.length
      ? row.pricing_buckets
      : empty.pricingBuckets,
  };
}

function wireEditorEvents() {
  if (!rootEl) return;
  // Reset bound-flag so re-renders (renderShell on sidebar toggle, save, load,
  // group-toggle) get re-bound. The primitive's idempotency tag is per-rootEl.
  rootEl.__tcBound = false;

  bindToolChromeEvents(rootEl, {
    onPhase: (targetPhase) => {
      const activeSec = SECTIONS.find(s => s.key === activeSection);
      if (!targetPhase || (activeSec && activeSec.group === targetPhase)) return;
      const sectionsInPhase = SECTIONS.filter(s => s.group === targetPhase);
      const first = sectionsInPhase[0];
      if (first) navigateSection(first.key);
    },
    onSection: (key) => {
      // Sidebar drawer items (renderGroupedNav) AND Row 2 section pills both
      // emit data-tc-section, so they share this handler.
      if (key) navigateSection(key);
    },
    onSidebar: (kind) => {
      _cmSidebarOpen = (kind === 'toggle') ? !_cmSidebarOpen : false;
      renderCurrentView();
    },
    onBack: async () => {
      // 2026-07-04 dirty-guard gap: chrome ← Back is an in-tool view swap
      // (no hashchange), so the router's confirmLeaveIfDirty never fires —
      // a dirty draft was silently discarded. Mirror COG's onBack pattern:
      // confirm, then treat leaving as an explicit discard.
      if (getIsDirty() && !(await showConfirm('You have unsaved changes. Leave anyway?'))) return;
      resetDirty(); // state + guardMarkClean('cost-model') — explicit discard
      // Refresh saved-models list when returning to landing.
      try { savedModels = await api.listModels(); } catch (_) {}
      viewMode = 'landing';
      renderCurrentView();
    },
    onAction: (id) => {
      if (id === 'cm-new')    return handleNew();
      if (id === 'cm-save')   return handleSave();
      if (id === 'cm-load')   return handleLoad();
      if (id === 'cm-export') return handleExportExcel();
    },
  });

  // M3 — D-shell extras. Viewport fit runs every re-shell; the scenario-tab
  // delegation binds ONCE on rootEl (listener-stacking class) and gates on
  // _useDShell() at event time.
  if (_useDShell()) {
    const app = rootEl.querySelector('#cmd-app');
    if (app) {
      const top = Math.max(0, Math.round(app.getBoundingClientRect().top));
      app.style.height = 'calc(100vh - ' + top + 'px)';
    }
  }
  if (!rootEl.__cmdScenBound) {
    rootEl.__cmdScenBound = true;
    rootEl.addEventListener('click', async (e) => {
      if (!_useDShell()) return;
      // M7 — Review / Client-safe mode pills open the print-grade document
      // (concept-C face, WSC N6 popup pattern — print popups are blessed).
      const modeBtn = e.target.closest('[data-cmd-mode]');
      if (modeBtn) { _openReviewDoc(modeBtn.dataset.cmdMode === 'clientsafe'); return; }
      // M6 — depth pill (Essentials|Engineering). Writes the SAME tier
      // preference classic's Quick button uses; union rule in
      // sectionsForDepth means the active section never disappears, so a
      // chrome refresh (no section re-render) is enough.
      const depthBtn = e.target.closest('[data-cmd-depth]');
      if (depthBtn) {
        const toEss = depthBtn.dataset.cmdDepth === 'essentials';
        tierSvc.setTier('cm', toEss ? 'quick' : 'engineering');
        shellD.refreshShellD(rootEl, _buildDShellOpts());
        return;
      }
      // S7 (2026-07-28) — rail + spine collapse toggles. Pure class flips on
      // #cmd-app (pref persisted); no re-render, so section state, focus and
      // rail values all survive the toggle.
      const railTgl = e.target.closest('[data-cmd-railtoggle]');
      if (railTgl) {
        const appEl = rootEl.querySelector('#cmd-app');
        const min = shellD.setRailCollapsed(!shellD.getRailCollapsed());
        if (appEl) appEl.classList.toggle('cmd-app--railmin', min);
        return;
      }
      const spineTgl = e.target.closest('[data-cmd-spinetoggle]');
      if (spineTgl) {
        const appEl = rootEl.querySelector('#cmd-app');
        const min = shellD.setSpineCollapsed(!shellD.getSpineCollapsed());
        if (appEl) appEl.classList.toggle('cmd-app--spinemin', min);
        return;
      }
      // M4 — compare-vs-baseline toggle rides the same delegation.
      const cmpBtn = e.target.closest('[data-cmd-cmp]');
      if (cmpBtn) { await _toggleDCompare(); return; }
      const tab = e.target.closest('[data-cmd-scen]');
      if (!tab) return;
      const pid = Number(tab.dataset.cmdScen);
      if (!pid || pid === model?.id) return;
      if (getIsDirty() && !(await showConfirm('You have unsaved changes. Switch scenario anyway?'))) return;
      resetDirty();
      await loadModelByCmId(pid);
      // Re-fetch the family so tab active-state + statuses follow the switch.
      try {
        const rows = await api.listScenarioFamilyForProject(pid);
        _dScenarioFamily = Array.isArray(rows) ? rows : [];
        _refreshTopChrome();
      } catch (_) {}
    });
  }

  // Group toggles (collapsible nav groups in sidebar drawer) — CM-specific,
  // not in primitive's delegation surface.
  rootEl.querySelectorAll('[data-nav-group-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.dataset.navGroupToggle;
      if (_collapsedNavGroups.has(key)) _collapsedNavGroups.delete(key);
      else _collapsedNavGroups.add(key);
      renderCurrentView();
    });
  });

  // CM-PROV-1 + Phase 5.2 — root-level click delegation for the cell
  // inspector. P&L cells are gated to the Summary section since they only
  // exist there; KPI tiles in the chrome strip are clickable from any
  // section so the panel surface follows the user.
  // Per feedback_event_delegation_pattern.md: bind at the stable root so
  // the listener survives every renderShell()/renderCurrentView() pass.
  // M3 fix — bind ONCE per rootEl (within-mount stacking class): every
  // renderCurrentView() re-ran wireEditorEvents and stacked a duplicate
  // provenance listener, so an EVEN count made open+close cancel out and
  // cell clicks silently no-op after any tier/shell re-shell. Handler reads
  // module state (activeSection) via closure — first binding stays correct.
  if (!rootEl.__cmProvBound) {
  rootEl.__cmProvBound = true;
  rootEl.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-cm-cell]');
    if (!cell) return;
    const rowKey = cell.dataset.cmCell;
    const year = parseInt(cell.dataset.cmYear, 10);
    if (!rowKey || !Number.isFinite(year)) return;
    const isKpi = typeof rowKey === 'string' && rowKey.startsWith('kpi:');
    const isGen = typeof rowKey === 'string' && rowKey.startsWith('gen:');
    const isDRail = !!cell.closest('#cmd-rail'); // M3 — live P&L rail rows
    // M5-Economics / M5-Price — face-strip cards inspect their rail cell
    // while data-tc-section (same click) navigates. Strips are D-shell-only.
    const isEcoStrip = !!cell.closest('[data-eco-strip], [data-price-strip]');
    if (!isKpi && !isGen && !isDRail && !isEcoStrip) {
      // P&L cells must be inside the Summary section content.
      if (activeSection !== 'summary') return;
      if (!cell.closest('#cm-section-content')) return;
    }
    if (_activeProvCell && _activeProvCell.rowKey === rowKey && _activeProvCell.year === year) {
      closeProvenancePanel();
    } else {
      openProvenancePanel(rowKey, year);
    }
  });
  } // __cmProvBound

  // Section content
  renderSection();
  updateValidation();

  // CM-NAV-1 (Brock 2026-04-26) — keyboard shortcuts. Mount-scoped: registers
  // a single document-level handler that no-ops when CM is unmounted.
  _initKeyboardShortcuts();

  // CM-INSP-1 (Brock 2026-04-26) — hover progressive disclosure on KPI tiles.
  // Idempotent + uses document-level delegation so it survives renderSection
  // re-builds without per-render re-binding.
  _initDisclose();
}

/**
 * Cleanup on unmount.
 */
export function unmount() {
  _teardownKeyboardShortcuts();
  _hideDisclose();
  bus.clear('most:push-to-cm');
  bus.clear('netopt:push-to-cm');
  bus.clear('wsc:push-to-cm');
  rootEl = null;
}

// ============================================================
// CM-NAV-1 — Keyboard Shortcuts (Brock 2026-04-26)
// ============================================================
//
// Lightweight global shortcuts scoped to the active CM mount. Skips when the
// user is typing in an input/textarea/select/contenteditable so we never
// hijack data entry. Pressing `?` opens an inline cheatsheet overlay.
//
// Shortcuts:
//   ?            — Show keyboard shortcut help
//   [   /   ]    — Previous / next CM section (sidebar order)
//   Cmd/Ctrl+S   — Save current model (preventDefault on browser default)
//   Cmd/Ctrl+K   — Jump-to-section quick search (focuses sidebar; future)
//   g s          — Go to Summary
//   g p          — Go to Pricing
//   g c          — Go to Cashflow & P&L
//   g w          — Go to What-If Studio
//   g f          — Go to Facility
//   g l          — Go to Labor
//   Esc          — Close help overlay (modal Esc handlers still own their scope)
//
// `g`-prefix chords clear themselves after 1.5 s. Help overlay is built on
// demand — no DOM cost when not invoked.

let _kbdGActive = false;
let _kbdGTimer = null;
let _kbdHandler = null;

function _isTypingInField(target) {
  if (!target || !(target instanceof Element)) return false;
  if (target.matches('input, textarea, select, [contenteditable="true"]')) return true;
  // Some hub-input wrappers use contenteditable on inner spans
  if (target.closest('[contenteditable="true"]')) return true;
  return false;
}

function _kbdResetGPrefix() {
  _kbdGActive = false;
  if (_kbdGTimer) { clearTimeout(_kbdGTimer); _kbdGTimer = null; }
}

function _initKeyboardShortcuts() {
  if (_kbdHandler) return; // idempotent
  _kbdHandler = (e) => {
    // Only when CM is actually mounted to a live DOM node
    if (!rootEl || !rootEl.isConnected) return;
    // Don't hijack typing
    if (_isTypingInField(e.target)) {
      // Allow Cmd/Ctrl+S to fall through even when in fields (save shortcut
      // is universally expected). All others bail.
      if (!((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'S'))) return;
    }

    // Cmd/Ctrl+S → save (intercept browser default)
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      _kbdResetGPrefix();
      try { handleSave(); } catch (err) { console.warn('[CM] kbd save failed:', err); }
      return;
    }

    // Esc → close help overlay if open (other modals own their own Esc)
    if (e.key === 'Escape') {
      const help = document.getElementById('cm-kbd-help-overlay');
      if (help) { help.remove(); e.preventDefault(); return; }
      _kbdResetGPrefix();
      return;
    }

    // ? → help
    if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      _showKeyboardHelpOverlay();
      _kbdResetGPrefix();
      return;
    }

    // [ / ] → prev / next section
    if ((e.key === '[' || e.key === ']') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      _kbdResetGPrefix();
      const idx = SECTIONS.findIndex(s => s.key === activeSection);
      if (idx < 0) return;
      const nextIdx = e.key === ']' ? Math.min(idx + 1, SECTIONS.length - 1) : Math.max(idx - 1, 0);
      const target = SECTIONS[nextIdx];
      if (target && target.key !== activeSection) {
        navigateSection(target.key);
        _flashShortcutToast(target.label);
      }
      return;
    }

    // g + letter chord
    if (_kbdGActive) {
      const chord = e.key.toLowerCase();
      const map = {
        s: 'summary',
        p: 'pricing',
        c: 'timeline',  // 'c' for Cashflow & P&L (the renamed page)
        w: 'whatif',
        f: 'facility',
        l: 'labor',
      };
      if (map[chord]) {
        e.preventDefault();
        _kbdResetGPrefix();
        navigateSection(map[chord]);
        const sec = SECTIONS.find(x => x.key === map[chord]);
        if (sec) _flashShortcutToast(sec.label);
        return;
      }
      // Unknown chord — drop the prefix
      _kbdResetGPrefix();
      return;
    }
    if (e.key === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      _kbdGActive = true;
      _flashShortcutToast('g…', { mini: true });
      _kbdGTimer = setTimeout(_kbdResetGPrefix, 1500);
      return;
    }
  };
  document.addEventListener('keydown', _kbdHandler);
}

function _teardownKeyboardShortcuts() {
  if (_kbdHandler) {
    document.removeEventListener('keydown', _kbdHandler);
    _kbdHandler = null;
  }
  _kbdResetGPrefix();
}

/**
 * Tiny non-blocking toast in the bottom-right that confirms a shortcut
 * landed (e.g. "→ Summary" or "g…"). Auto-fades after 800 ms (mini) /
 * 1200 ms (full).
 */
function _flashShortcutToast(label, opts = {}) {
  const mini = !!opts.mini;
  const id = 'cm-kbd-flash';
  document.getElementById(id)?.remove();
  const el = document.createElement('div');
  el.id = id;
  el.style.cssText = `
    position: fixed; bottom: 24px; right: 24px; z-index: 99999;
    background: rgba(15, 23, 42, 0.92); color: #fff;
    padding: 8px 14px; border-radius: 6px;
    font-size: 13px; font-weight: 500; font-family: inherit;
    box-shadow: 0 6px 24px rgba(0,0,0,0.18);
    pointer-events: none; opacity: 0; transform: translateY(4px);
    transition: opacity 0.12s ease, transform 0.12s ease;
  `;
  el.textContent = mini ? label : '→ ' + label;
  el.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(el);
  // Force a tick before transitioning in
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
  });
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(4px)';
    setTimeout(() => el.remove(), 200);
  }, mini ? 700 : 1100);
}

/**
 * Render the cheatsheet overlay. Built on demand. Click outside or Esc closes.
 */
function _showKeyboardHelpOverlay() {
  document.getElementById('cm-kbd-help-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'cm-kbd-help-overlay';
  overlay.style.cssText = `
    position: fixed; inset: 0; background: rgba(15,23,42,0.45);
    display: flex; align-items: center; justify-content: center;
    z-index: 99998; padding: 20px;
  `;
  const panel = document.createElement('div');
  panel.style.cssText = `
    background: #fff; border-radius: 10px;
    width: 100%; max-width: 540px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.22);
    font-family: inherit;
  `;
  const kbd = (k) => `<kbd style="display:inline-block;padding:2px 7px;border:1px solid #cbd5e1;border-bottom-width:2px;border-radius:4px;background:#f8fafc;color:#0f172a;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;font-weight:600;">${k}</kbd>`;
  const row = (keys, desc) => `
    <div style="display:flex;align-items:center;gap:14px;padding:7px 0;border-bottom:1px dashed #e5e7eb;">
      <div style="flex:0 0 168px;display:flex;flex-wrap:wrap;gap:4px;align-items:center;">${keys}</div>
      <div style="flex:1;font-size:13px;color:#334155;">${desc}</div>
    </div>
  `;
  panel.innerHTML = `
    <div style="padding:18px 22px 12px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;">
      <div>
        <div style="font-size:15px;font-weight:700;color:#0f172a;">Keyboard Shortcuts</div>
        <div style="font-size:12px;color:#64748b;margin-top:2px;">Cost Model — press <kbd style="font-size:10px;padding:1px 5px;border:1px solid #cbd5e1;border-radius:3px;font-family:ui-monospace,Menlo,monospace;">?</kbd> any time to reopen</div>
      </div>
      <button id="cm-kbd-help-close" style="border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:#64748b;padding:4px 8px;">×</button>
    </div>
    <div style="padding:8px 22px 18px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;margin:8px 0 4px;">Navigation</div>
      ${row(`${kbd('[')} ${kbd(']')}`, 'Previous / next section')}
      ${row(`${kbd('g')} ${kbd('s')}`, 'Go to <strong>Summary</strong>')}
      ${row(`${kbd('g')} ${kbd('p')}`, 'Go to <strong>Pricing</strong>')}
      ${row(`${kbd('g')} ${kbd('c')}`, 'Go to <strong>Cashflow &amp; P&amp;L</strong>')}
      ${row(`${kbd('g')} ${kbd('w')}`, 'Go to <strong>What-If Studio</strong>')}
      ${row(`${kbd('g')} ${kbd('f')}`, 'Go to <strong>Facility</strong>')}
      ${row(`${kbd('g')} ${kbd('l')}`, 'Go to <strong>Labor</strong>')}
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;margin:14px 0 4px;">Actions</div>
      ${row(`${kbd('⌘ / Ctrl')} ${kbd('S')}`, 'Save current model')}
      ${row(`${kbd('?')}`, 'Show this cheatsheet')}
      ${row(`${kbd('Esc')}`, 'Close cheatsheet / dismiss overlay')}
      <div style="margin-top:14px;padding:10px 12px;background:#f8fafc;border-radius:6px;font-size:11.5px;color:#475569;line-height:1.5;">
        Shortcuts are disabled while typing in inputs (except <kbd style="font-size:10px;padding:1px 5px;border:1px solid #cbd5e1;border-radius:3px;font-family:ui-monospace,Menlo,monospace;">⌘S</kbd>). The <kbd style="font-size:10px;padding:1px 5px;border:1px solid #cbd5e1;border-radius:3px;font-family:ui-monospace,Menlo,monospace;">g</kbd>-prefix waits 1.5 s for a follow-up letter.
      </div>
    </div>
  `;
  overlay.appendChild(panel);
  overlay.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(overlay);
  panel.querySelector('#cm-kbd-help-close')?.addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
}

// ============================================================
// CM-INSP-1 — Hover Progressive Disclosure (Brock 2026-04-26)
// ============================================================
//
// Sister of CM-PROV-1 (click-based P&L cell inspector). Adds a styled hover
// popover to the most prominent "result" affordances on Summary and the
// Cashflow & P&L page so users can see the underlying breakdown without
// committing to a click. Surface area is kept small on purpose: just the 5
// Summary KPI tiles and 4 Cashflow & P&L KPI tiles. Both surfaces use the
// same `data-cm-disclose="<key>"` attribute and the same hover handler.
//
// Why hover (vs. always-visible): KPI tiles are the demo's headline numbers
// — keeping the breakdown one mouse-distance away preserves the at-a-glance
// scan but lets a curious viewer say "where did $4.2M come from?" without
// breaking flow.

let _discloseShowTimer = null;
let _discloseHideTimer = null;
let _discloseEl = null;
let _discloseInited = false;

function _initDisclose() {
  if (_discloseInited) return;
  _discloseInited = true;
  // Delegate at document level so the handler survives renderSection()
  // re-builds. Filters by the [data-cm-disclose] attribute on enter target.
  document.addEventListener('mouseover', (e) => {
    if (!rootEl || !rootEl.isConnected) return;
    const tile = e.target instanceof Element ? e.target.closest('[data-cm-disclose]') : null;
    if (!tile) return;
    if (!rootEl.contains(tile)) return; // only CM-owned tiles
    if (_discloseHideTimer) { clearTimeout(_discloseHideTimer); _discloseHideTimer = null; }
    // Tiny delay so a fast pass-through doesn't pop the panel
    if (_discloseShowTimer) clearTimeout(_discloseShowTimer);
    _discloseShowTimer = setTimeout(() => _showDisclose(tile), 180);
  });
  document.addEventListener('mouseout', (e) => {
    const tile = e.target instanceof Element ? e.target.closest('[data-cm-disclose]') : null;
    if (!tile) return;
    if (_discloseShowTimer) { clearTimeout(_discloseShowTimer); _discloseShowTimer = null; }
    // Grace period so user can move into the popover (in case we add
    // interactive content later); for now just hide cleanly.
    if (_discloseHideTimer) clearTimeout(_discloseHideTimer);
    _discloseHideTimer = setTimeout(_hideDisclose, 100);
  });
  // Hide on scroll/resize — popover position would otherwise drift
  window.addEventListener('scroll', _hideDisclose, true);
  window.addEventListener('resize', _hideDisclose);
}

function _hideDisclose() {
  if (_discloseEl) { _discloseEl.remove(); _discloseEl = null; }
  if (_discloseShowTimer) { clearTimeout(_discloseShowTimer); _discloseShowTimer = null; }
  if (_discloseHideTimer) { clearTimeout(_discloseHideTimer); _discloseHideTimer = null; }
}

function _showDisclose(tile) {
  const key = tile.dataset.cmDisclose;
  const html = _buildDiscloseHTML(key);
  if (!html) { _hideDisclose(); return; }
  _hideDisclose(); // belt-and-suspenders cleanup
  const pop = document.createElement('div');
  pop.id = 'cm-disclose-popover';
  pop.className = 'cm-disclose-popover';
  pop.innerHTML = html;
  pop.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(pop);
  _discloseEl = pop;
  // Position above the tile, centered horizontally, with a small arrow.
  const tr = tile.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  const margin = 10;
  let left = tr.left + tr.width / 2 - pr.width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - pr.width - margin));
  let top = tr.top - pr.height - 12;
  let placement = 'above';
  if (top < margin) {
    // Not enough room above — flip below the tile
    top = tr.bottom + 12;
    placement = 'below';
  }
  pop.style.left = `${Math.round(left + window.scrollX)}px`;
  pop.style.top = `${Math.round(top + window.scrollY)}px`;
  pop.dataset.placement = placement;
  // Arrow: position the ::after via inline custom property so it points at
  // the tile's horizontal center even when the popover is clamped to viewport.
  const arrowX = tr.left + tr.width / 2 - left;
  pop.style.setProperty('--cm-disclose-arrow-x', `${Math.round(arrowX)}px`);
  // Fade in
  requestAnimationFrame(() => pop.classList.add('cm-disclose-popover--visible'));
}

const _fmt$ = (n) => {
  if (!Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + n.toFixed(0);
};
const _fmtN = (n) => Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '—';

function _discloseRow(label, value, hint) {
  return `
    <div class="cm-disclose-row">
      <div class="cm-disclose-row__label">${label}${hint ? `<span class="cm-disclose-row__hint">${hint}</span>` : ''}</div>
      <div class="cm-disclose-row__value">${value}</div>
    </div>`;
}
function _discloseHeader(title, formula) {
  return `
    <div class="cm-disclose-head">
      <div class="cm-disclose-title">${title}</div>
      ${formula ? `<div class="cm-disclose-formula">${formula}</div>` : ''}
    </div>`;
}
function _discloseFooter(text) {
  return `<div class="cm-disclose-foot">${text}</div>`;
}

/**
 * Build the popover HTML for a given data-cm-disclose key. Returns null
 * when there's no current calc context (e.g. user is viewing an empty model).
 */
function _buildDiscloseHTML(key) {
  const ctx = _lastProvenanceContext;
  // Summary tiles
  if (key && key.startsWith('summary-')) {
    if (!ctx) return null;
    const p1 = ctx.projections?.[0] || {};
    const s = ctx.summary || {};
    if (key === 'summary-y1-cost') {
      const total = p1.totalCost || 0;
      return _discloseHeader('Y1 Total Cost', 'Σ(direct labor + indirect labor + facility + equipment + overhead + VAS) + Σ(start-up amortization)') +
        _discloseRow('Labor', _fmt$(p1.labor), 'direct + indirect') +
        _discloseRow('Facility', _fmt$(p1.facility)) +
        _discloseRow('Equipment', _fmt$(p1.equipment)) +
        _discloseRow('Overhead', _fmt$(p1.overhead)) +
        _discloseRow('VAS', _fmt$(p1.vas)) +
        _discloseRow('Start-Up amort.', _fmt$(p1.startupAmort || s.startupAmort)) +
        `<div class="cm-disclose-total">${_discloseRow('Total', _fmt$(total))}</div>` +
        _discloseFooter('Year-1 figure reflects the ramp curve from go-live. Click any cost row in the P&L below for the full formula.');
    }
    if (key === 'summary-y1-revenue') {
      const margin = ctx.marginFrac || 0;
      return _discloseHeader('Y1 Revenue', `cost ÷ (1 − margin)`) +
        _discloseRow('Y1 Cost', _fmt$(p1.totalCost)) +
        _discloseRow('Target Margin', `${(margin * 100).toFixed(1)}%`) +
        _discloseRow('Divisor (1 − margin)', `${(1 - margin).toFixed(3)}`) +
        `<div class="cm-disclose-total">${_discloseRow('Revenue', _fmt$(p1.revenue))}</div>` +
        _discloseFooter('Cost-plus build-up. Override per-bucket pricing in <strong>Pricing Buckets</strong> to deviate from the global target margin.');
    }
    if (key === 'summary-y1-cost-per-order') {
      const orders = p1.orders || ctx.baseOrders || 0;
      const cpo = orders > 0 ? p1.totalCost / orders : 0;
      // W2 (2026-07-13): the basis is the channel aggregate when channels
      // exist; the starred line only anchors channel-less models.
      const _cpoMulti = Array.isArray(ctx.channelLineage)
        && ctx.channelLineage.filter(c => !c.isHidden && !c.isReverse).length > 0;
      return _discloseHeader('Cost / Unit (Y1)', 'Y1 Total Cost ÷ Y1 Outbound Volume') +
        _discloseRow('Y1 Total Cost', _fmt$(p1.totalCost)) +
        _discloseRow('Y1 Outbound Volume', _fmtN(orders),
          _cpoMulti ? 'Σ outbound channels on Volumes & Profile' : 'starred line on Volumes & Profile') +
        `<div class="cm-disclose-total">${_discloseRow('Per Unit', '$' + cpo.toFixed(2))}</div>` +
        _discloseFooter(_cpoMulti
          ? 'Anchored to the channel-aware outbound total (Σ non-reverse channels, expressed in orders).'
          : 'Anchored to the outbound-primary volume line (the line with the ★ on Volumes & Profile). Change the star to re-base.');
    }
    if (key === 'summary-ftes') {
      return _discloseHeader('Total FTEs', 'Σ direct laborLines.fte + Σ indirectLaborLines.fte') +
        _discloseRow('Direct FTEs', (s.directFtes || 0).toFixed(1)) +
        _discloseRow('Indirect FTEs', (s.indirectFtes || 0).toFixed(1)) +
        `<div class="cm-disclose-total">${_discloseRow('Total', (s.totalFtes || 0).toFixed(1))}</div>` +
        _discloseFooter('FTE = annual_hours ÷ operating-hours. Operating-hours come from <strong>Labor Factors → Shift Structure</strong>.');
    }
    if (key === 'summary-capital') {
      return _discloseHeader('Total Capital', 'Equipment up-front + Start-Up up-front') +
        _discloseRow('Equipment Capital', _fmt$(s.equipmentCapital), 'purchased MHE / racking / IT') +
        _discloseRow('Start-Up Capital', _fmt$(s.startupCapital), 'one-time, not amortized into opex') +
        `<div class="cm-disclose-total">${_discloseRow('Total', _fmt$((s.equipmentCapital || 0) + (s.startupCapital || 0)))}</div>` +
        _discloseFooter('Hits Year-0 cash flow. Drives the −Investment leg of NPV / Payback below.');
    }
    return null;
  }
  // Cashflow & P&L tiles — read from the monthly bundle
  if (key && key.startsWith('cf-')) {
    const bundle = _lastMonthlyBundle;
    const cf = bundle?.cashflow;
    if (!cf || !cf.length) return null;
    const periods = bundle.periods || [];
    const byId = new Map(periods.map(p => [p.id, p]));
    const live = cf
      .map(r => ({ ...r, _p: byId.get(r.period_id) }))
      .filter(r => r._p && !r._p.is_pre_go_live);
    const totalRev = cf.reduce((sum, r) => sum + (r.revenue || 0), 0);
    const totalOpex = cf.reduce((sum, r) => sum + (r.opex || 0), 0);
    const lastCum = cf.length ? cf[cf.length - 1].cumulative_cash_flow || 0 : 0;
    if (key === 'cf-total-revenue') {
      // Show top 3 contributing months + tail
      const sorted = [...cf].sort((a, b) => (b.revenue || 0) - (a.revenue || 0)).slice(0, 3);
      const rows = sorted.map(r => _discloseRow(byId.get(r.period_id)?.label || '—', _fmt$(r.revenue || 0))).join('');
      const otherCount = cf.length - sorted.length;
      const otherTotal = totalRev - sorted.reduce((s, r) => s + (r.revenue || 0), 0);
      return _discloseHeader('Total Revenue', 'Σ monthly revenue across the contract') +
        rows +
        (otherCount > 0 ? _discloseRow(`+ ${otherCount} other months`, _fmt$(otherTotal)) : '') +
        `<div class="cm-disclose-total">${_discloseRow('Total', _fmt$(totalRev))}</div>` +
        _discloseFooter('Driven by the Pricing Schedule × monthly volume × seasonality share.');
    }
    if (key === 'cf-total-opex') {
      const sorted = [...cf].sort((a, b) => (b.opex || 0) - (a.opex || 0)).slice(0, 3);
      const rows = sorted.map(r => _discloseRow(byId.get(r.period_id)?.label || '—', _fmt$(r.opex || 0))).join('');
      const otherCount = cf.length - sorted.length;
      const otherTotal = totalOpex - sorted.reduce((s, r) => s + (r.opex || 0), 0);
      return _discloseHeader('Total Opex', 'Σ monthly opex across the contract') +
        rows +
        (otherCount > 0 ? _discloseRow(`+ ${otherCount} other months`, _fmt$(otherTotal)) : '') +
        `<div class="cm-disclose-total">${_discloseRow('Total', _fmt$(totalOpex))}</div>` +
        _discloseFooter('Labor + facility + equipment + overhead + VAS, with monthly seasonality and ramp applied.');
    }
    if (key === 'cf-cum-fcf') {
      const investment = (live[0]?.cum_fcf ?? lastCum) - lastCum; // rough: not great
      // Better: pull from y0 marker if present
      const y0Investment = (cf[0] && cf[0].cumulative_cash_flow != null) ? -cf[0].cumulative_cash_flow : null;
      return _discloseHeader('Cumulative FCF', 'starts at −Total Investment (Y0); each month adds (operating cash flow − capex)') +
        (y0Investment != null ? _discloseRow('Y0 Investment', _fmt$(-y0Investment), 'equipment + start-up capital') : '') +
        _discloseRow('Σ Operating CF', _fmt$(cf.reduce((s, r) => s + (r.operating_cash_flow || 0), 0))) +
        _discloseRow('Σ CapEx', _fmt$(cf.reduce((s, r) => s + (r.capex || 0), 0)), 'replacement / refresh') +
        `<div class="cm-disclose-total">${_discloseRow('Ending Cum FCF', _fmt$(lastCum))}</div>` +
        _discloseFooter('Crosses zero at <strong>Payback Month</strong>. Heavy capex in late years can dip cum FCF temporarily.');
    }
    if (key === 'cf-payback') {
      const payback = cf.find(r => (r.cumulative_cash_flow || 0) >= 0 && !(byId.get(r.period_id)?.is_pre_go_live));
      const total = cf.length;
      const idx = payback ? cf.indexOf(payback) : -1;
      return _discloseHeader('Payback Month', 'first month Cumulative FCF ≥ 0') +
        _discloseRow('Month label', payback ? (byId.get(payback.period_id)?.label || '—') : 'Not reached') +
        _discloseRow('Month index', idx >= 0 ? `${idx + 1} of ${total}` : '—') +
        _discloseRow('Cum FCF at payback', payback ? _fmt$(payback.cumulative_cash_flow || 0) : '—') +
        _discloseFooter('Earlier payback = quicker recovery of up-front capital. Industry rule of thumb: payback ≤ 24 months for "good" 3PL deals.');
    }
    return null;
  }
  return null;
}

// ============================================================
// SHELL RENDERING
// ============================================================

/**
 * CM-SAVE-1 + EVE8 — Tri-state save chip (Draft / Modified / Saved).
 *  - Draft: no model.id yet (never saved this session)
 *  - Modified: has model.id AND isDirty (loaded model with unsaved edits)
 *  - Saved: has model.id AND !isDirty (everything persisted)
 * Below the chip, a smaller line shows the last-saved audit timestamp.
 * Safe to call when the chip isn't mounted (no-op).
 */
function refreshSaveStateChip() {
  if (!rootEl) return;
  _refreshTopChrome(); // M3 — D-aware (classic path = refreshToolChrome)
  // EVE8 — Save/Load/New flows toggle this; KPI strip should follow so it
  // re-renders on the new model's data the moment a load completes.
  refreshHeaderKpis();
}

// ============================================================
// EVE8 — Sticky KPI strip
// ============================================================
// 5-metric strip pinned to the top of the content scroll container so the
// headline numbers (Cost/Unit · Y1 Revenue · Y1 Margin · Total FTEs · NPV)
// stay visible while the user moves between sections. Mirrors NetOpt's
// gradient-navy KPI bar pattern (see hub.css `.hub-kpi-bar`).


let _kpiRefreshTimer = null;
/**
 * Render the sticky KPI strip from current model state. Pass `{ debounce: true }`
 * from per-keystroke input handlers; the trailing call coalesces 200ms of edits.
 */
function refreshHeaderKpis(opts) {
  if (opts && opts.debounce) {
    if (_kpiRefreshTimer) clearTimeout(_kpiRefreshTimer);
    _kpiRefreshTimer = setTimeout(() => { _kpiRefreshTimer = null; refreshHeaderKpis(); }, 200);
    return;
  }
  if (!rootEl) return;
  const kpis = computeHeaderKpis({ model, refData, userHasInteracted, whatIfTransient, currentScenario, currentScenarioSnapshots, heuristicOverrides, currentMarketLaborProfile, scenarios });
  // S18d — header-kpis is now pure; merge its kpiCtx into _lastProvenanceContext
  // here under ui.js's control. Matches the pre-extraction behavior: seed when
  // no summary-source provenance exists; graft kpi extras onto summary-source
  // ctx if it does.
  if (kpis.ready && kpis.kpiCtx) {
    if (!_lastProvenanceContext || _lastProvenanceContext._source !== 'summary') {
      _lastProvenanceContext = { ...kpis.kpiCtx, _source: 'kpi' };
    } else {
      _lastProvenanceContext.kpi = kpis.kpiCtx.kpi;
    }
  }
  refreshKpiStrip(rootEl, kpis.items || []);
  // M3 — the D shell's live P&L rail refreshes on the same cadence as the
  // classic KPI strip (every section render + debounced input commits).
  // computeAll is content-memoized, so this is a cache hit in the common case.
  try { _refreshDRail(); } catch (_) {}
}

// ============================================================
// CM-PROV-1 — Cell-level Formula Inspector
// ============================================================
// Click any P&L cell → side panel slides in from the right with the formula
// that produced the cell, the named inputs feeding it (with values), and the
// timestamp the projection was computed. Pattern lifted from Hebbia /
// Macabacus / OAK provenance UX. Highest-leverage CM UX investment per the
// 2026-04-26 market audit.

/**
 * Format helpers — kept tight & local so the panel HTML is readable.
 */
function _fmtMoney(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  try { return calc.formatCurrency(v, { compact: true }); }
  catch (_) { return '$' + Math.round(v).toLocaleString(); }
}
function _fmtPct(v, digits = 1) {
  if (v == null || !Number.isFinite(v)) return '—';
  return (v * 100).toFixed(digits) + '%';
}
function _fmtNum(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  return Math.round(v).toLocaleString();
}

/**
 * Phase 5.2 — Format the headline value of a provenance record per its
 * `valueFormat` hint. Defaults to currency for back-compat with the P&L
 * cells that lack the field.
 *
 *   valueFormat: 'currency' | 'pct' | 'fte' | 'years' | 'rate' | 'unitCost'
 */
function _fmtProvValue(prov) {
  if (!prov) return '—';
  const v = prov.value;
  switch (prov.valueFormat) {
    case 'pct':       return _fmtPct(v, 2);
    case 'fte':       return (v == null || !Number.isFinite(v)) ? '—' : v.toFixed(1) + ' FTE';
    case 'years':     return (v == null || !Number.isFinite(v)) ? '—' : v.toFixed(0) + ' yr';
    case 'unitCost':  return (v == null || !Number.isFinite(v)) ? '—'
                              : (v < 10 ? '$' + v.toFixed(2) : '$' + Math.round(v).toLocaleString());
    // 2026-04-30 (F5) — count is for unit-quantity headlines (orders, returns,
    // pallets, cases, units). Renders as a localized integer with no $ prefix.
    case 'count':     return (v == null || !Number.isFinite(v)) ? '—' : Math.round(v).toLocaleString();
    case 'currency':
    default:          return _fmtMoney(v);
  }
}

/**
 * Phase 5.1 — Build the per-channel breakdown rows for a volume-driven cell.
 *
 * `mode` controls which figure goes in the per-channel row's value cell:
 *   - 'orders'  → channel.primaryAsOrders
 *   - 'units'   → channel.primaryAsUnits
 *   - 'pallets' → channel.primaryAsPallets
 *   - 'returns' → channel.derived.returns
 *
 * Returns a flat list of input rows in the same shape getCellProvenance
 * already emits (label/value/source). Filters reverse + hidden out by
 * default since they double-count or aren't real demand. Pass
 * `{ includeReverse: true }` for cells that legitimately fold reverse in.
 *
 * Returns an empty array on single-channel models — the inspector falls
 * through to the existing aggregate input row in that case to keep the
 * panel uncluttered.
 */
function _buildChannelBreakdownInputs(lineage, mode = 'units', opts = {}) {
  if (!Array.isArray(lineage) || lineage.length < 2) return [];
  const includeReverse = !!opts.includeReverse;
  const fmtV = (ch) => {
    if (mode === 'orders')  return _fmtNum(ch.primaryAsOrders);
    if (mode === 'pallets') return _fmtNum(ch.primaryAsPallets);
    if (mode === 'returns') return _fmtNum(ch.derived?.returns || 0);
    return _fmtNum(ch.primaryAsUnits);
  };
  const rows = lineage
    .filter(ch => !ch.isHidden)
    .filter(ch => includeReverse || !ch.isReverse)
    .map(ch => {
      const pct = ch.contributionPctOfOutboundUnits || 0;
      const primaryStr = `${_fmtNum(ch.primary.value)} ${ch.primary.uom}`;
      const sourceParts = [
        `${primaryStr} primary`,
        ch.isReverse ? 'reverse-logistics' : `${pct.toFixed(1)}% of outbound`,
      ];
      return {
        label: `↳ ${ch.name || ch.key}`,
        value: fmtV(ch),
        source: sourceParts.join(' · '),
        _channelKey: ch.key,
      };
    });
  return rows;
}

/**
 * Phase 5.1 — Channel-assumption rows for cells whose Phase 3 migration
 * meant the calc consumer reads per-channel structural assumptions
 * (returnsPercent, inboundOutboundRatio, peakSurgeFactor). Returns rows
 * the inspector can append after the aggregate inputs so the designer
 * sees "Returns Processor was sized off DTC=8% / B2B=2%" not just
 * "Returns Processor".
 */
function _buildChannelAssumptionInputs(lineage, key) {
  if (!Array.isArray(lineage) || lineage.length < 2) return [];
  const labelMap = {
    returnsPercent:        'Returns %',
    inboundOutboundRatio:  'Inbound:Outbound',
    peakSurgeFactor:       'Peak surge ×',
  };
  const fmtMap = {
    returnsPercent:        v => `${(Number(v) || 0).toFixed(1)}%`,
    inboundOutboundRatio:  v => `${(Number(v) || 1).toFixed(2)}×`,
    peakSurgeFactor:       v => `${(Number(v) || 1).toFixed(2)}×`,
  };
  const label = labelMap[key] || key;
  const fmt = fmtMap[key] || (v => String(v));
  return lineage
    .filter(ch => !ch.isHidden && !ch.isReverse)
    .map(ch => ({
      label: `↳ ${ch.name || ch.key} · ${label}`,
      value: fmt(ch.assumptions?.[key]),
      source: 'Volumes & Profile → Structural Assumptions',
      _channelKey: ch.key,
    }));
}

/**
 * Build the provenance record for a single P&L cell.
 *
 * @param {string} rowKey  — one of: orders, revenue, labor, facility, equipment, vas,
 *                          cogs, grossProfit, sga, ebitda, depreciation, ebit,
 *                          taxes, netIncome, capex, workingCapitalChange,
 *                          freeCashFlow, cumFcf
 * @param {number} year    — 1-based year index
 * @returns {null | { label, formula, value, inputs:Array<{label,value,source}>, notes?:string }}
 */
function getCellProvenance(rowKey, year) {
  const ctx = _lastProvenanceContext;
  if (!ctx) return null;
  const idx = year - 1;
  const p = ctx.projections[idx];
  // Phase 5.2 — kpi:contract is the only row that doesn't need projections
  // (it only renders contractYears). Other kpi:* rows + every P&L row
  // require a populated projection; bail early on those if `p` is missing.
  // Phase 5.3 — gen:* (auto-gen line lineage) read model-state directly,
  // not projections, so they bypass the guard.
  const isKpiKey = typeof rowKey === 'string' && rowKey.startsWith('kpi:');
  const isGenKey = typeof rowKey === 'string' && rowKey.startsWith('gen:');
  // M5-Operation/-Price — dl:<idx> (labor line), oparea:<key> (flow area)
  // and pb:<id> (pricing bucket) read model/seam state directly, like
  // gen:*, so they bypass the projections guard.
  const isOpKey = typeof rowKey === 'string' && (rowKey.startsWith('dl:') || rowKey.startsWith('oparea:') || rowKey.startsWith('pb:'));
  if (!p && !(isKpiKey && (rowKey === 'kpi:contract' || rowKey === 'kpi:ebitdaMargin' || rowKey === 'kpi:ebitMargin')) && !isGenKey && !isOpKey) return null;
  const ch = ctx.calcHeur || {};
  const s = ctx.summary || {};
  const mFrac = ctx.marginFrac;
  // Phase 5.1 — per-channel lineage. Empty/single-channel models get []
  // and the per-cell breakdown rows below short-circuit to nothing.
  const lineage = Array.isArray(ctx.channelLineage) ? ctx.channelLineage : [];
  const isMultiChannel = lineage.filter(c => !c.isHidden && !c.isReverse).length > 1;

  // S13: escalation helpers live in calc.js (escalationFactor / cumulativeEscalation).
  const volMult       = calc.escalationFactor(ch.volGrowthPct || 0,                              year);
  const laborMult     = calc.escalationFactor(ch.laborEscPct   || 0,                              year);
  const facilityMult  = calc.escalationFactor((ch.facilityEscPct  ?? ch.costEscPct) || 0,         year);
  const equipmentMult = calc.escalationFactor((ch.equipmentEscPct ?? ch.costEscPct) || 0,         year);
  const costMult      = calc.escalationFactor(ch.costEscPct    || 0,                              year);

  switch (rowKey) {
    case 'orders': {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      const baseLabel = isMultiChannel
        ? 'Total Orders (Y1, all outbound channels)'
        : 'Base Orders (Y1)';
      const baseSource = isMultiChannel
        ? 'Volumes & Profile → Σ channels[].primary expressed in orders'
        : 'Volumes & Profile → starred outbound line';
      return {
        label: `Orders (Year ${year})`,
        formula: 'orders = baseOrders × (1 + volGrowth)^(year − 1)',
        value: p.orders,
        valueFormat: 'count',
        inputs: [
          { label: baseLabel, value: _fmtNum(ctx.baseOrders), source: baseSource },
          ...channelRows,
          { label: 'Volume Growth', value: ((ch.volGrowthPct || 0).toFixed(1) + '%/yr'), source: 'Heuristics' },
          { label: 'Cumulative growth', value: _fmtPct(calc.cumulativeEscalation(ch.volGrowthPct || 0, year)), source: `Compounded over ${year - 1} year(s)` },
        ],
        notes: isMultiChannel ? 'Orders aggregate across all non-reverse channels. Each channel\'s own primary volume converts into orders via its UOM conversions; per-channel rows above show those contributions.' : undefined,
      };
    }

    case 'labor': {
      const channelOrderRows = _buildChannelBreakdownInputs(lineage, 'orders');
      const returnsAssumptionRows = _buildChannelAssumptionInputs(lineage, 'returnsPercent');
      return {
        label: `Labor Cost (Year ${year})`,
        formula: 'labor = baseLaborCost × (1 + laborEsc)^(yr−1) × (1 + volGrowth)^(yr−1)' + (year === 1 ? ' × (1 / yr1LearningFactor)' : ''),
        value: p.labor,
        inputs: [
          { label: 'Base Labor Cost', value: _fmtMoney(s.laborCost), source: 'Sum of laborLines + indirectLaborLines' },
          ...(channelOrderRows.length ? [{ label: 'Volume drivers (auto-gen labor)', value: '', source: 'Indirect labor sized off cross-channel volumes (Phase 3)' }] : []),
          ...channelOrderRows,
          ...(returnsAssumptionRows.length ? [{ label: 'Returns Processor — sized off per-channel returns %', value: '', source: 'Volumes & Profile → Structural Assumptions (per channel)' }] : []),
          ...returnsAssumptionRows,
          { label: 'Labor Escalation', value: ((ch.laborEscPct || 0).toFixed(1) + '%/yr'), source: 'Heuristics' },
          { label: 'Volume Growth', value: ((ch.volGrowthPct || 0).toFixed(1) + '%/yr'), source: 'Heuristics' },
          { label: 'Combined multiplier', value: (laborMult * volMult).toFixed(3) + '×', source: `Y${year} of ${ctx.contractYears}` },
        ],
        notes: year === 1
          ? 'Year 1 reflects the volume ramp (production builds from go-live to full operations). Steady-state cost shape from Y2 onward.'
          : 'Steady-state labor cost: full productivity at ramped volume, then escalates by laborEsc + volGrowth.',
      };
    }

    case 'facility':
      return {
        label: `Facility Cost (Year ${year})`,
        formula: 'facility = baseFacilityCost × (1 + facilityEsc)^(yr − 1)',
        value: p.facility,
        inputs: [
          { label: 'Base Facility Cost', value: _fmtMoney(s.facilityCost), source: 'Facility rent + utilities + TI amort + property tax' },
          { label: 'Facility Escalation', value: (((ch.facilityEscPct ?? ch.costEscPct) || 0).toFixed(1) + '%/yr'), source: ch.facilityEscPct != null ? 'Heuristics → Facility Esc' : 'Heuristics → Cost Esc (default)' },
          { label: 'Cumulative escalation', value: _fmtPct(calc.cumulativeEscalation((ch.facilityEscPct ?? ch.costEscPct) || 0, year)), source: `Compounded over ${year - 1} year(s)` },
        ],
        notes: 'No volume escalator — facility cost is structurally fixed. Add square footage or change market rate to move the base.',
      };

    case 'equipment':
      return {
        label: `Equipment Cost (Year ${year})`,
        formula: 'equipment = baseEquipmentCost × (1 + equipmentEsc)^(yr − 1)',
        value: p.equipment,
        inputs: [
          { label: 'Base Equipment Cost', value: _fmtMoney(s.equipmentCost), source: 'Sum of equipmentLines (own + rent + IT + 3-way) — lease/rent/service only' },
          { label: 'Equipment Capital Amort', value: _fmtMoney(s.equipmentAmort || 0), source: 'Reclassed to D&A 2026-07-04 — no longer in this COGS row; see the D&A row below' },
          { label: 'Equipment Escalation', value: (((ch.equipmentEscPct ?? ch.costEscPct) || 0).toFixed(1) + '%/yr'), source: ch.equipmentEscPct != null ? 'Heuristics → Equipment Esc' : 'Heuristics → Cost Esc (default)' },
          { label: 'Cumulative escalation', value: _fmtPct(calc.cumulativeEscalation((ch.equipmentEscPct ?? ch.costEscPct) || 0, year)), source: `Compounded over ${year - 1} year(s)` },
        ],
      };

    case 'vas': {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'units');
      return {
        label: `VAS (Pass-through) — Year ${year}`,
        formula: 'vas = baseVasCost × (1 + volGrowth)^(yr − 1)',
        value: p.vas,
        inputs: [
          { label: 'Base VAS Cost', value: _fmtMoney(s.vasCost), source: 'Sum of vasLines' },
          ...(channelRows.length ? [{ label: 'Volume drivers (units)', value: '', source: 'VAS scales with cross-channel physical units' }] : []),
          ...channelRows,
          { label: 'Volume Growth', value: ((ch.volGrowthPct || 0).toFixed(1) + '%/yr'), source: 'Heuristics' },
          { label: 'Cumulative growth', value: _fmtPct(calc.cumulativeEscalation(ch.volGrowthPct || 0, year)), source: `Compounded over ${year - 1} year(s)` },
        ],
        notes: 'VAS scales with volume, not cost-of-living. No escalation rate applied.',
      };
    }

    // M5-Economics walk find (m5f): the rail has carried a 'startup' row
    // since M3 and the eco strip now inspects it, but the switch never had
    // a case — the inspector answered "No provenance available".
    case 'startup': {
      const lines = model?.startupLines || [];
      const capital = lines.filter(l => l.billing_type !== 'as_incurred');
      const asIncurred = lines.length - capital.length;
      const oneTime = capital.reduce((sum, l) => sum + (Number(l.one_time_cost) || 0), 0);
      const yrs = Math.max(1, ctx.contractYears || 5);
      return {
        label: `Start-up Amortization (Year ${year})`,
        formula: 'startupAmort = Σ one_time_cost (capitalized lines) ÷ contract years\nas-incurred lines pass through at zero margin — not amortized',
        value: p.startup ?? s.startupAmort,
        inputs: [
          { label: 'Capitalized one-time cost', value: _fmtMoney(oneTime), source: capital.length + ' line(s) — Start-Up section' },
          { label: 'Contract term', value: yrs + ' yr', source: 'Setup → Contract Term' },
          ...(asIncurred > 0 ? [{ label: 'As-incurred lines', value: String(asIncurred), source: 'Billed as incurred — pass-through, excluded from amort' }] : []),
        ],
        notes: 'Flat across the contract — amortization does not escalate.',
      };
    }

    case 'overhead':
    case 'sga': {
      // M5-Economics walk find (m5e): after the EBITDA reclass p.sga can be
      // a legitimate 0 while p.overhead carries the cost — `p.sga ?? p.overhead`
      // masked the overhead row behind that 0 (rail + strip cells showed
      // $0.00). Resolve by the rowKey the user actually clicked.
      const v = rowKey === 'sga' ? (p.sga ?? p.overhead) : (p.overhead ?? p.sga);
      const inputs = [
        { label: 'Base Overhead Cost', value: _fmtMoney(s.overheadCost), source: 'Sum of overheadLines (annualized)' },
        { label: 'Cost Escalation', value: ((ch.costEscPct || 0).toFixed(1) + '%/yr'), source: 'Heuristics' },
        { label: 'Cumulative escalation', value: _fmtPct(calc.cumulativeEscalation(ch.costEscPct || 0, year)), source: `Compounded over ${year - 1} year(s)` },
      ];
      if (p.sgaOverlay && p.sgaOverlay > 0) {
        inputs.push({ label: 'SG&A Overlay', value: _fmtMoney(p.sgaOverlay), source: 'Financial → SG&A Overlay %' });
      }
      return {
        label: `Overhead / SG&A (Year ${year})`,
        formula: (p.sgaOverlay && p.sgaOverlay > 0)
          ? 'sga = sgaCategory + (revenue × sgaOverlayPct)\nsgaCategory = baseOverhead × (1 + costEsc)^(yr − 1)'
          : 'overhead = baseOverheadCost × (1 + costEsc)^(yr − 1)',
        value: v,
        inputs,
        notes: 'No volume scalar (audit 2026-04-21 removed an undocumented 30% volume-elasticity term).',
      };
    }

    case 'revenue': {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      return {
        label: `Revenue (Year ${year})`,
        formula: 'revenue = totalCost ÷ (1 − targetMargin)\nbreakout: each category grossed up at the same margin',
        value: p.revenue,
        inputs: [
          { label: 'Total Cost (Y' + year + ')', value: _fmtMoney(p.totalCost), source: 'Labor + Facility + Equipment + Overhead + VAS + Startup' },
          { label: 'Target Margin', value: _fmtPct(mFrac, 2), source: 'Financial → Target Margin %' },
          { label: 'Implied Cost / Revenue', value: _fmtPct(p.revenue > 0 ? (p.totalCost / p.revenue) : 0), source: 'Year ' + year + ' P&L' },
          { label: 'Labor revenue', value: _fmtMoney(p.laborRevenue), source: 'labor ÷ (1 − margin)' },
          { label: 'Facility revenue', value: _fmtMoney(p.facilityRevenue), source: 'facility ÷ (1 − margin)' },
          { label: 'Equipment revenue', value: _fmtMoney(p.equipmentRevenue), source: 'equipment ÷ (1 − margin)' },
          { label: 'Overhead revenue', value: _fmtMoney(p.overheadRevenue), source: 'overhead ÷ (1 − margin)' },
          { label: 'VAS revenue', value: _fmtMoney(p.vasRevenue), source: 'vas ÷ (1 − margin)' },
          ...(channelRows.length ? [{ label: 'Volume mix driving rates × volume', value: '', source: 'Bucket rates × per-channel volume share' }] : []),
          ...channelRows,
        ],
        notes: 'Reference cost-plus pricing per Part I §3.2. Each category grossed up at the same margin, then summed.',
      };
    }

    case 'cogs':
      return {
        label: `COGS (Year ${year})`,
        formula: 'cogs = labor + facility + equipment + vas + overhead',
        value: p.cogs ?? (p.labor + p.facility + p.equipment + p.vas + (p.overhead || 0)),
        inputs: [
          { label: 'Labor', value: _fmtMoney(p.labor), source: 'Year ' + year + ' Labor row' },
          { label: 'Facility', value: _fmtMoney(p.facility), source: 'Year ' + year + ' Facility row' },
          { label: 'Equipment', value: _fmtMoney(p.equipment), source: 'Year ' + year + ' Equipment row' },
          { label: 'VAS', value: _fmtMoney(p.vas), source: 'Year ' + year + ' VAS row' },
        ],
        notes: 'Site-level direct costs. Excludes Overhead (SG&A), D&A, taxes.',
      };

    case 'grossProfit':
      return {
        label: `Gross Profit (Year ${year})`,
        formula: 'grossProfit = revenue − cogs',
        value: p.grossProfit,
        inputs: [
          { label: 'Revenue', value: _fmtMoney(p.revenue), source: 'Year ' + year + ' Revenue row' },
          { label: 'COGS', value: _fmtMoney(p.cogs ?? (p.labor + p.facility + p.equipment + p.vas + (p.overhead || 0))), source: 'Year ' + year + ' Total COGS row' },
          { label: 'GP %', value: _fmtPct(p.revenue > 0 ? p.grossProfit / p.revenue : 0), source: '' },
        ],
      };

    case 'ebitda':
      return {
        label: `EBITDA (Year ${year})`,
        formula: 'ebitda = grossProfit − sga',
        value: p.ebitda,
        inputs: [
          { label: 'Gross Profit', value: _fmtMoney(p.grossProfit), source: 'Year ' + year + ' GP row' },
          { label: 'SG&A', value: _fmtMoney(p.sga ?? p.overhead), source: 'Year ' + year + ' Overhead row' },
          { label: 'EBITDA %', value: _fmtPct(p.revenue > 0 ? p.ebitda / p.revenue : 0), source: '' },
        ],
      };

    case 'depreciation':
      return {
        label: `D&A (Year ${year})`,
        formula: 'depreciation = startupAmort + equipmentAmort × (1 + equipEsc)^(yr − 1)',
        value: p.depreciation ?? p.startup,
        inputs: [
          { label: 'Startup Amort.', value: _fmtMoney(s.startupAmort), source: 'Sum of startupLines ÷ contract term' },
          { label: 'Equipment Depr.', value: _fmtMoney(p.equipmentDepr || 0), source: 'Capital acquisition ÷ amort years — reclassed from COGS into D&A (2026-07-04)' },
          { label: 'Contract Term', value: ctx.contractYears + ' yr', source: 'Project Details' },
        ],
        notes: 'Equipment capital amortization sits in D&A since the 2026-07-04 reclass — EBITDA excludes it, EBIT is unchanged. TI remains folded into Facility cost via amortization.',
      };

    case 'ebit':
      return {
        label: `EBIT (Year ${year})`,
        formula: 'ebit = ebitda − depreciation',
        value: p.ebit,
        inputs: [
          { label: 'EBITDA', value: _fmtMoney(p.ebitda), source: 'Year ' + year + ' EBITDA row' },
          { label: 'D&A', value: _fmtMoney(p.depreciation ?? p.startup), source: 'Year ' + year + ' D&A row' },
        ],
      };

    case 'taxes':
      return {
        label: `Taxes (Year ${year})`,
        formula: 'taxes = max(0, ebit × taxRate)',
        value: p.taxes || 0,
        inputs: [
          { label: 'EBIT', value: _fmtMoney(p.ebit), source: 'Year ' + year + ' EBIT row' },
          { label: 'Tax Rate', value: ((ch.taxRatePct || 25).toFixed(1) + '%'), source: 'Heuristics → Tax Rate' },
        ],
        notes: 'Loss years zero out — no NOL carryforward modeled.',
      };

    case 'netIncome':
      return {
        label: `Net Income (Year ${year})`,
        formula: 'netIncome = ebit − taxes',
        value: p.netIncome,
        inputs: [
          { label: 'EBIT', value: _fmtMoney(p.ebit), source: 'Year ' + year + ' EBIT row' },
          { label: 'Taxes', value: _fmtMoney(p.taxes || 0), source: 'Year ' + year + ' Taxes row' },
          { label: 'NI %', value: _fmtPct(p.revenue > 0 ? p.netIncome / p.revenue : 0), source: '' },
        ],
      };

    case 'capex':
      return {
        label: `CapEx (Year ${year})`,
        formula: year === 1 ? 'capex_y1 = startupCapital  (Y2+ = 0)' : 'capex = 0  (no recurring CapEx in this model)',
        value: p.capex,
        inputs: [
          { label: 'Startup Capital', value: _fmtMoney(s.startupCapital), source: 'Sum of startupLines marked is_capital' },
          { label: 'Year', value: 'Y' + year + ' of ' + ctx.contractYears, source: '' },
        ],
        notes: year === 1 ? 'All startup capital hits Y0/Y1 cash flow.' : 'No replacement-CapEx modeled — assumes assets last the contract.',
      };

    case 'workingCapitalChange': {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      return {
        label: `Δ Working Capital (Year ${year})`,
        formula: year === 1 ? 'ΔWC_Y1 = revenue × 8%' : 'ΔWC = revenue × volGrowth × 8%',
        value: p.workingCapitalChange,
        inputs: [
          { label: 'Revenue', value: _fmtMoney(p.revenue), source: 'Year ' + year + ' Revenue row' },
          ...(channelRows.length ? [{ label: 'Revenue volume drivers (orders)', value: '', source: 'WC scales with revenue, which is volume-weighted across channels' }] : []),
          ...channelRows,
          { label: 'Volume Growth', value: ((ch.volGrowthPct || 0).toFixed(1) + '%/yr'), source: 'Heuristics' },
          { label: 'WC Proxy', value: '8% of revenue', source: 'Legacy yearly engine constant' },
        ],
        notes: 'Yearly engine uses an 8% revenue proxy. The monthly engine (when enabled) uses a defensible DSO/DPO/labor-accrual model instead.',
      };
    }

    case 'freeCashFlow':
      return {
        label: `Free Cash Flow (Year ${year})`,
        formula: 'fcf = (ni + d&a − ΔWC) − capex',
        value: p.freeCashFlow,
        inputs: [
          { label: 'Net Income', value: _fmtMoney(p.netIncome), source: 'Year ' + year + ' NI row' },
          { label: 'D&A', value: _fmtMoney(p.depreciation ?? p.startup), source: 'Add-back (non-cash)' },
          { label: 'Δ Working Capital', value: _fmtMoney(p.workingCapitalChange), source: 'Year ' + year + ' ΔWC row (subtracted)' },
          { label: 'CapEx', value: _fmtMoney(p.capex), source: 'Year ' + year + ' CapEx row (subtracted)' },
          { label: 'Operating CF', value: _fmtMoney(p.operatingCashFlow), source: 'NI + D&A − ΔWC' },
        ],
      };

    case 'cumFcf':
      return {
        label: `Cumulative FCF (Year ${year})`,
        formula: 'cumFcf = Σ freeCashFlow from Y1 to Y' + year,
        value: p.cumFcf,
        inputs: [
          { label: 'This Year FCF', value: _fmtMoney(p.freeCashFlow), source: 'Year ' + year + ' FCF row' },
          { label: 'Prior Cum FCF', value: _fmtMoney(p.cumFcf - p.freeCashFlow), source: year > 1 ? `Year ${year - 1} Cum FCF` : 'Year 0 baseline (0)' },
        ],
        notes: 'Crossover from negative to positive marks the Payback point used in the Summary KPIs.',
      };

    // ────────────────────────────────────────────────────────────
    // Phase 5.2 — KPI tile rows. Reached when a sticky-header KPI
    // chip is clicked. These mirror the formulas inside computeHeaderKpis
    // and read kpi extras stashed on _lastProvenanceContext by
    // computeHeaderKpis (or the richer Summary ctx if the user is
    // already on the Summary page).
    // ────────────────────────────────────────────────────────────

    case 'kpi:costPerUnit': {
      const k = ctx.kpi || {};
      const channelRows = _buildChannelBreakdownInputs(lineage, 'units');
      const totalCost = (s.laborCost || 0) + (s.facilityCost || 0) + (s.equipmentCost || 0)
                       + (s.equipmentAmort || 0)
                       + (s.overheadCost || 0) + (s.vasCost || 0) + (s.startupAmort || 0);
      const annualVolume = ctx.baseOrders || 1;
      return {
        label: `Cost / ${k.outboundUomLabel || 'Unit'}`,
        valueFormat: 'unitCost',
        formula: `costPerUnit = totalAnnualCost ÷ annual${k.outboundUomLabel || 'Unit'} volume`,
        value: k.costPerUnit || s.costPerOrder || 0,
        inputs: [
          { label: 'Total Annual Cost', value: _fmtMoney(totalCost), source: 'Σ Labor + Facility + Equipment + Overhead + VAS + Startup amort.' },
          { label: 'Labor', value: _fmtMoney(s.laborCost || 0), source: 'Sum of laborLines + indirectLaborLines' },
          { label: 'Facility', value: _fmtMoney(s.facilityCost || 0), source: 'Rent + utilities + TI amort + property tax' },
          { label: 'Equipment', value: _fmtMoney((s.equipmentCost || 0) + (s.equipmentAmort || 0)), source: 'Sum of equipmentLines (own + rent + IT) + capital amort' },
          { label: 'Overhead', value: _fmtMoney(s.overheadCost || 0), source: 'Sum of overheadLines (annualized)' },
          { label: 'VAS (pass-through)', value: _fmtMoney(s.vasCost || 0), source: 'Sum of vasLines' },
          { label: 'Startup amort.', value: _fmtMoney(s.startupAmort || 0), source: 'Sum of startupLines ÷ contract term' },
          { label: `Annual ${k.outboundUomLabel || 'Unit'} volume`, value: _fmtNum(annualVolume), source: 'Volumes & Profile → primary outbound' },
          ...(channelRows.length ? [{ label: 'Volume drivers (units)', value: '', source: 'Per-channel contribution to the divisor' }] : []),
          ...channelRows,
        ],
        notes: 'Single-number headline rate. Move any cost category or channel volume to see this figure shift.',
      };
    }

    case 'kpi:y1Revenue': {
      const k = ctx.kpi || {};
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      return {
        label: 'Y1 Revenue',
        valueFormat: 'currency',
        formula: 'y1Revenue = totalCost(Y1) ÷ (1 − targetMargin)',
        value: k.y1Revenue || (p && p.revenue) || 0,
        inputs: [
          { label: 'Total Cost (Y1)', value: _fmtMoney(p ? p.totalCost : 0), source: 'Y1 P&L row' },
          { label: 'Target Margin', value: _fmtPct(mFrac, 2), source: 'Financial → Target Margin %' },
          { label: 'Implied Cost / Revenue', value: _fmtPct(p && p.revenue > 0 ? (p.totalCost / p.revenue) : 0), source: 'Y1 P&L' },
          ...(channelRows.length ? [{ label: 'Volume mix driving rates × volume', value: '', source: 'Bucket rates × per-channel volume share' }] : []),
          ...channelRows,
        ],
        notes: 'Reference cost-plus pricing. Y1 reflects the ramp curve — later years are typically higher revenue at the same margin.',
      };
    }

    case 'kpi:y1Margin': {
      const k = ctx.kpi || {};
      return {
        label: 'GP Margin (Y1)',
        valueFormat: 'pct',
        formula: 'y1Margin = grossProfit(Y1) ÷ revenue(Y1)',
        value: (k.y1Margin || 0) / 100,
        inputs: [
          { label: 'Y1 Revenue', value: _fmtMoney(p ? p.revenue : 0), source: 'Y1 P&L Revenue row' },
          { label: 'Y1 Gross Profit', value: _fmtMoney(p ? p.grossProfit : 0), source: 'Y1 P&L GP row' },
          { label: 'Y1 COGS', value: _fmtMoney(p ? (p.cogs ?? (p.labor + p.facility + p.equipment + p.vas + (p.overhead || 0))) : 0), source: 'Labor + Facility + Equipment + VAS + Overhead' },
          { label: 'Target Margin', value: _fmtPct(mFrac, 2), source: 'Financial → Target Margin %' },
          { label: 'Implied vs. target', value: _fmtPct(((k.y1Margin || 0) / 100) - mFrac, 2), source: 'Y1 actual − target' },
        ],
        notes: 'Y1 margin can differ from target while the ramp builds. Y2+ usually compresses to within 0.5 pts of target.',
      };
    }

    case 'kpi:totalFtes': {
      const k = ctx.kpi || {};
      const channelOrderRows = _buildChannelBreakdownInputs(lineage, 'orders');
      const returnsAssumptionRows = _buildChannelAssumptionInputs(lineage, 'returnsPercent');
      return {
        label: 'Total FTEs',
        valueFormat: 'fte',
        formula: 'totalFtes = directFtes + indirectFtes',
        value: k.totalFtes || s.totalFtes || 0,
        inputs: [
          { label: 'Direct FTEs', value: (s.directFtes || 0).toFixed(1), source: 'laborLines × headcount' },
          { label: 'Indirect FTEs', value: (s.indirectFtes || 0).toFixed(1), source: 'indirectLaborLines (CS, Returns, Mgmt, Trainer, etc.)' },
          { label: 'Operating hours', value: _fmtNum(calc.operatingHours(model.shifts || {})), source: 'Settings → Shifts (shifts × hours × days × weeks)' },
          ...(channelOrderRows.length ? [{ label: 'Volume drivers (orders)', value: '', source: 'Indirect labor sized off cross-channel volumes (Phase 3)' }] : []),
          ...channelOrderRows,
          ...(returnsAssumptionRows.length ? [{ label: 'Returns Processor — sized off per-channel returns %', value: '', source: 'Volumes & Profile → Structural Assumptions' }] : []),
          ...returnsAssumptionRows,
        ],
        notes: 'Steady-state operating headcount sized off direct + indirect labor lines.',
      };
    }

    case 'kpi:npv': {
      const k = ctx.kpi || {};
      return {
        label: `NPV (${ctx.contractYears}yr)`,
        valueFormat: 'currency',
        formula: `npv = Σ FCF(t) ÷ (1 + discountRate)^t  for t = 1..${ctx.contractYears}\nFCF = (NI + D&A − ΔWC) − CapEx`,
        value: k.npv || 0,
        inputs: [
          { label: 'Discount Rate', value: ((k.discountRate || 10).toFixed(1) + '%'), source: 'Financial → Discount Rate' },
          { label: 'Contract Term', value: ctx.contractYears + ' yr', source: 'Project Details → Contract Term' },
          { label: 'Y1 Revenue', value: _fmtMoney(k.y1Revenue || (p ? p.revenue : 0)), source: 'Year 1 P&L' },
          { label: 'Y1 Net Income', value: _fmtMoney(p ? p.netIncome : 0), source: 'Year 1 P&L' },
          { label: 'Startup CapEx (Y1)', value: _fmtMoney(s.startupCapital || 0), source: 'Sum of startupLines marked is_capital' },
          { label: 'Tax Rate', value: ((ch.taxRatePct || 25).toFixed(1) + '%'), source: 'Heuristics → Tax Rate' },
          ...(k.payback != null ? [{ label: 'Payback', value: (k.payback < 0 ? 'never' : k.payback.toFixed(2) + ' yr'), source: 'cum-FCF crossover from negative to positive' }] : []),
        ],
        notes: 'Multi-year discounted cash flow. Click any P&L row in the Summary table for the year-by-year FCF buildup.',
      };
    }

    case 'kpi:contract': {
      const yrs = ctx.contractYears || 0;
      return {
        label: 'Contract Term',
        valueFormat: 'years',
        formula: 'contractTerm = Project Details → Contract Term',
        value: yrs,
        inputs: [
          { label: 'Years', value: yrs.toFixed(0), source: 'Project Details → Contract Term' },
          { label: 'Months', value: Math.round(yrs * 12).toLocaleString(), source: 'years × 12' },
          { label: 'P&L horizon', value: yrs + ' years', source: 'Drives the multi-year escalation path' },
          { label: 'NPV window', value: yrs + ' years', source: 'Sets the FCF discount horizon' },
          { label: 'Startup amortization', value: yrs + ' years', source: 'Capital costs amortized over contract' },
        ],
        notes: 'Contract term sets the horizon for every multi-year calculation. Changing it mid-build re-amortizes startup capital and resets NPV.',
      };
    }

    case 'kpi:ebitdaMargin': {
      const k = ctx.kpi || {};
      // Aggregate EBITDA across the contract horizon for the headline.
      const projs = ctx.projections || [];
      const totalRev = projs.reduce((acc, pp) => acc + (pp.revenue || 0), 0);
      const totalEbitda = projs.reduce((acc, pp) => acc + (pp.ebitda || 0), 0);
      const aggPct = totalRev > 0 ? (totalEbitda / totalRev) * 100 : 0;
      const y1Pct = (p && p.revenue > 0) ? ((p.ebitda || 0) / p.revenue) * 100 : 0;
      return {
        label: 'EBITDA Margin (contract)',
        valueFormat: 'pct',
        formula: 'ebitdaMargin = Σ EBITDA(t) ÷ Σ Revenue(t)\nEBITDA = Gross Profit − SG&A',
        value: aggPct / 100,
        inputs: [
          { label: 'Y1 Revenue', value: _fmtMoney(p ? p.revenue : 0), source: 'Year 1 P&L' },
          { label: 'Y1 EBITDA', value: _fmtMoney(p ? p.ebitda : 0), source: 'Year 1 P&L' },
          { label: 'Y1 EBITDA Margin', value: _fmtPct(y1Pct / 100, 2), source: 'Y1 EBITDA ÷ Y1 Revenue' },
          { label: 'Σ Revenue (contract)', value: _fmtMoney(totalRev), source: ctx.contractYears + '-yr aggregate' },
          { label: 'Σ EBITDA (contract)', value: _fmtMoney(totalEbitda), source: ctx.contractYears + '-yr aggregate' },
          { label: 'Aggregate EBITDA Margin', value: _fmtPct(aggPct / 100, 2), source: 'Σ EBITDA ÷ Σ Revenue (contract horizon)' },
        ],
        notes: 'Contract-life aggregate. Y1 reads higher in ramping deals because escalation has not yet pushed cost up; later years pull the aggregate down. Click the EBITDA cell on any year for the per-year breakdown.',
      };
    }

    case 'kpi:ebitMargin': {
      const k = ctx.kpi || {};
      const projs = ctx.projections || [];
      const totalRev = projs.reduce((acc, pp) => acc + (pp.revenue || 0), 0);
      const totalEbit = projs.reduce((acc, pp) => acc + (pp.ebit || 0), 0);
      const aggPct = totalRev > 0 ? (totalEbit / totalRev) * 100 : 0;
      const y1Pct = (p && p.revenue > 0) ? ((p.ebit || 0) / p.revenue) * 100 : 0;
      return {
        label: 'EBIT Margin (contract)',
        valueFormat: 'pct',
        formula: 'ebitMargin = Σ EBIT(t) ÷ Σ Revenue(t)\nEBIT = EBITDA − D&A',
        value: aggPct / 100,
        inputs: [
          { label: 'Y1 Revenue', value: _fmtMoney(p ? p.revenue : 0), source: 'Year 1 P&L' },
          { label: 'Y1 EBIT', value: _fmtMoney(p ? p.ebit : 0), source: 'Year 1 P&L' },
          { label: 'Y1 EBIT Margin', value: _fmtPct(y1Pct / 100, 2), source: 'Y1 EBIT ÷ Y1 Revenue' },
          { label: 'Σ Revenue (contract)', value: _fmtMoney(totalRev), source: ctx.contractYears + '-yr aggregate' },
          { label: 'Σ EBIT (contract)', value: _fmtMoney(totalEbit), source: ctx.contractYears + '-yr aggregate' },
          { label: 'Aggregate EBIT Margin', value: _fmtPct(aggPct / 100, 2), source: 'Σ EBIT ÷ Σ Revenue (contract horizon)' },
        ],
        notes: 'Contract-life aggregate. EBIT differs from EBITDA only by D&A (startup amortization + equipment depreciation). Click the EBIT cell on any year for the per-year breakdown.',
      };
    }
  }

  // ────────────────────────────────────────────────────────────
  // Phase 5.3 — gen:<category>:<code> auto-gen line lineage
  // ────────────────────────────────────────────────────────────
  if (rowKey && rowKey.startsWith('gen:')) {
    const parts = rowKey.split(':');
    const category = parts[1] || '';
    const code = parts.slice(2).join(':');
    return _getAutoGenProvenance(category, code, lineage, isMultiChannel);
  }

  // M5-Price — pb:<bucketId>: bucket-level rate/revenue provenance (the
  // revenue atoms under CM-authoritative pricing; new cells, rail-hosted).
  // Reads the memoized seam directly — same computeAll the strip used.
  if (rowKey && rowKey.startsWith('pb:')) {
    const bucketId = rowKey.slice(3);
    let c;
    try { c = computeAll(_computeCtx()); } catch (_) { return null; }
    const b = (c.pricingSnapshot?.buckets || []).find(x => String(x.id) === bucketId);
    if (!b) return null;
    const assigned = Number(c.pricingSnapshot?.bucketCosts?.[b.id]) || 0;
    const vol = Number(b.annualVolume) || 0;
    const rev = (Number(b.rate) || 0) * vol;
    const isOverride = b._rateSource === 'override' || b.overrideRate != null;
    const unit = b.uom === 'month' ? 'mo' : (b.uom || 'unit');
    const inputs = [
      { label: 'Assigned cost (Y1)', value: _fmtMoney(assigned), source: 'Σ lines routed to this bucket' },
      { label: 'Target margin gross-up', value: _fmtPct(ctx.marginFrac, 2), source: 'Financial → Target Margin' },
      { label: 'Annual volume', value: _fmtNum(vol) + ' ' + unit, source: b.type === 'fixed' ? '12 billing months' : 'Volumes tab (UOM-matched)' },
      { label: isOverride ? 'Override rate' : 'Recommended rate', value: '$' + (Number(b.rate) || 0).toFixed(2) + '/' + unit,
        source: isOverride
          ? 'Explicit override' + (b.overrideReason ? ' — ' + b.overrideReason : '') + ' (recommended $' + (Number(b.recommendedRate) || 0).toFixed(2) + ')'
          : 'assignedCost grossed up ÷ annual volume' },
    ];
    return {
      label: `${b.name || 'Bucket'} — rate card`,
      formula: 'recommendedRate = (assignedCost ÷ (1 − margin)) ÷ annualVolume\nrevenue = effectiveRate × annualVolume',
      value: rev,
      valueFormat: 'currency',
      inputs,
      notes: currentScenarioSnapshots
        ? 'This scenario carries a frozen rate-card snapshot — approved billing reads the snapshot, not the live derivation shown here.'
        : 'Live derivation. Approving a scenario freezes this rate card into a snapshot.',
    };
  }

  // M5-Operation — labor-line drill-in (dl:<idx>): the concept-d line
  // inspector. Reads live model state, not projections (year-agnostic).
  if (rowKey && rowKey.startsWith('dl:')) {
    const i = parseInt(rowKey.slice(3), 10);
    const l = (model?.laborLines || [])[i];
    if (!l) return null;
    const opHrs = calc.operatingHours(model.shifts || {});
    const lc = model.laborCosting || {};
    const fte = calc.fte(l, opHrs);
    const cost = calc.directLineAnnualSimple(l, lc);
    const effUph = effectiveUphForLine(l);
    const tpl = l.most_template_id
      ? (refData.mostTemplates || []).find(t => String(t.id) === String(l.most_template_id))
      : null;
    return {
      label: `${l.activity_name || 'Labor line ' + (i + 1)} — direct labor`,
      formula: 'annual_hours = volume ÷ base_uph\nFTE = annual_hours ÷ hours-per-FTE\ncost = annual_hours × rate × (1 + burden)',
      value: cost,
      valueFormat: 'currency',
      inputs: [
        { label: 'Annual volume', value: _fmtNum(l.volume || 0), source: l.volume_source ? 'Channel figure (copied — see drift chip on the Labor row)' : 'Custom (manual entry)' },
        { label: 'Base UPH', value: _fmtNum(l.base_uph || 0), source: tpl ? `MOST standard: ${tpl.code || tpl.name}` : 'Manual estimate — no MOST standard' },
        { label: 'Effective UPH', value: effUph.toLocaleString(undefined, { maximumFractionDigits: 1 }), source: 'base_uph × direct utilization × productivity (Labor Build-Up §2.1)' },
        { label: 'Annual hours', value: _fmtNum(l.annual_hours || 0), source: 'volume ÷ base UPH' },
        { label: 'Hourly rate', value: '$' + (l.hourly_rate || 0).toFixed(2), source: (l.employment_type === 'temp_agency' ? 'Temp agency (+markup)' : 'Permanent') },
        { label: 'FTEs', value: fte.toFixed(2), source: 'annual hours ÷ operating hours per FTE' },
      ],
      notes: tpl
        ? 'MOST-engineered line — UPH traces to an engineered standard. Edit UPH inline to override (the pill stays, the detail pane flags the override).'
        : 'Manual estimate — consider backing this line with a MOST standard so the UPH survives scrutiny.',
    };
  }

  // M5-Operation — flow-area rollup (oparea:<key>).
  if (rowKey && rowKey.startsWith('oparea:')) {
    const key = rowKey.slice(7);
    const meta = _ofpAreaMeta(key);
    const opHrs = calc.operatingHours(model.shifts || {});
    const lc = model.laborCosting || {};
    const direct = (model?.laborLines || [])
      .map((l, i) => ({ l, i }))
      .filter(x => _classifyAreaFromLine(x.l) === key);
    const isSupport = key === 'support';
    const indirects = isSupport ? (model?.indirectLaborLines || []) : [];
    const dCost = direct.reduce((s, x) => s + calc.directLineAnnualSimple(x.l, lc), 0);
    const iCost = indirects.reduce((s, l) => s + calc.indirectLineAnnualBreakdown(l, opHrs, lc).total, 0);
    const dFte = direct.reduce((s, x) => s + calc.fte(x.l, opHrs), 0);
    const most = direct.filter(x => x.l.most_template_id).length;
    const inputs = direct.slice(0, 12).map(x => ({
      label: `↳ ${x.l.activity_name || 'Line ' + (x.i + 1)}`,
      value: _fmtMoney(calc.directLineAnnualSimple(x.l, lc)),
      source: x.l.most_template_id ? 'MOST-backed' : 'manual estimate',
    }));
    if (indirects.length) {
      inputs.push({ label: 'Indirect / management', value: _fmtMoney(iCost), source: indirects.length + ' role(s)' });
    }
    return {
      label: `${meta.label} — flow area`,
      formula: 'area cost = Σ line costs (lines bin by activity-name keywords;\nflowLane override wins — set it in Operational Flow → line menu)',
      value: dCost + iCost,
      valueFormat: 'currency',
      inputs: [
        { label: 'Direct lines', value: String(direct.length), source: most + ' MOST-backed · ' + (direct.length - most) + ' manual' },
        { label: 'Direct FTE', value: dFte.toFixed(1), source: 'Σ line FTEs' },
        ...inputs,
      ],
      notes: 'Click a row in the lines table to drill into a single line.',
    };
  }

  return null;
}

/**
 * Phase 5.3 — Build a provenance record for an auto-generated line
 * (Indirect Labor / Overhead / Startup). Looks up the line on the model
 * by `_heuristic.code` matching the code argument; surfaces formula,
 * driver, computed value, and per-channel breakdown for the channel-aware
 * heuristics (Returns Processor, Supplies & Consumables, Quality &
 * Inspection, Selective Pallet Racking).
 */
function _getAutoGenProvenance(category, code, lineage, isMultiChannel) {
  const arrayMap = {
    'indirect-labor': model.indirectLaborLines || [],
    'overhead':       model.overheadLines       || [],
    'startup':        model.startupLines        || [],
    'equipment':      model.equipmentLines      || [],
  };
  const arr = arrayMap[category];
  if (!arr) return null;
  const line = arr.find(l => l && l._heuristic && l._heuristic.code === code);
  if (!line) {
    return {
      label: `Auto-generated line: ${code}`,
      formula: '(line not found on the current model — may have been edited or deleted)',
      value: 0,
      inputs: [],
      notes: 'The generator stamped this code but the row is no longer present. Re-run Auto-Generate to restore it.',
    };
  }
  const h = line._heuristic;
  const isChannelAware = h.source === 'channels';

  // Compute the headline value the inspector should display
  let headline = 0;
  let valueFormat = 'currency';
  let label = '';
  let formula = h.formula || '';
  let inputs = [];

  if (category === 'indirect-labor') {
    headline = (line.headcount || 0);
    valueFormat = 'fte';
    label = `${line.role_name || code} — ${line.headcount} FTE`;
    inputs.push({ label: 'Heuristic', value: h.label || code, source: 'calc.js → autoGenerateIndirectLabor' });
    if (h.value != null) inputs.push({ label: 'Value used', value: String(h.value), source: h.source });
    if (h.legacy_value != null && String(h.legacy_value) !== String(h.value)) {
      inputs.push({ label: 'Legacy default', value: String(h.legacy_value), source: 'pre-Phase-3 / pre-catalog' });
    }
    if (h.source_citation) {
      inputs.push({ label: 'Catalog citation', value: h.source_citation, source: h.source_date || '' });
    }
    inputs.push({ label: 'Headcount', value: line.headcount + ' FTE', source: 'Generated' });
    inputs.push({ label: 'Hourly rate', value: '$' + (line.hourly_rate || 0).toFixed(2), source: 'Generator default rate' });
    inputs.push({ label: 'Burden %', value: (line.burden_pct || 30) + '%', source: 'Generator default' });

    // Channel-aware roles get per-channel breakdown
    if (code === 'indirect.customer_service.per_500k_orders') {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      if (channelRows.length) {
        inputs.push({ label: 'Volume drivers (orders)', value: '', source: 'CS Reps sized off cross-channel orders (Phase 3)' });
        inputs.push(...channelRows);
      }
      formula = formula || 'CS Reps = ⌈totalAnnualOrders ÷ 500,000⌉';
    } else if (code === 'indirect.returns_processor.per_100k_returns') {
      const returnsRows = _buildChannelBreakdownInputs(lineage, 'returns');
      const assumptionRows = _buildChannelAssumptionInputs(lineage, 'returnsPercent');
      if (returnsRows.length) {
        inputs.push({ label: 'Returns volume by channel', value: '', source: 'Per-channel primary × returns% (Phase 3)' });
        inputs.push(...returnsRows);
      }
      if (assumptionRows.length) {
        inputs.push({ label: 'Returns % per channel', value: '', source: 'Volumes & Profile → Structural Assumptions' });
        inputs.push(...assumptionRows);
      }
      formula = formula || 'Returns Processors = ⌈totalReturns ÷ 100,000⌉ where totalReturns = Σ channel.primaryUnits × channel.returnsPercent';
    }
  } else if (category === 'overhead') {
    headline = (line.cost_type === 'monthly' ? (line.monthly_cost || 0) * 12 : (line.annual_cost || 0));
    valueFormat = 'currency';
    label = `${line.category || code} — ${line.description || ''}`;
    inputs.push({ label: 'Heuristic', value: h.label || code, source: 'calc.js → autoGenerateOverhead' });
    if (h.value != null) inputs.push({ label: 'Rate', value: String(h.value), source: 'Generator default' });
    if (h.driver) inputs.push({ label: 'Driver', value: h.driver, source: 'What scales this line' });
    inputs.push({ label: 'Annual cost', value: '$' + headline.toLocaleString(), source: 'Computed at auto-gen time' });

    // Channel-aware overhead — Supplies & Consumables, Quality & Inspection
    if (code === 'overhead.per_units_shipped.supplies') {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'units');
      if (channelRows.length) {
        inputs.push({ label: 'Volume drivers (units)', value: '', source: 'Cross-channel physical units (Phase 3)' });
        inputs.push(...channelRows);
      }
    } else if (code === 'overhead.per_orders.quality') {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      if (channelRows.length) {
        inputs.push({ label: 'Volume drivers (orders)', value: '', source: 'Cross-channel orders (Phase 3)' });
        inputs.push(...channelRows);
      }
    }
  } else if (category === 'startup') {
    headline = (line.one_time_cost || 0);
    valueFormat = 'currency';
    label = `${line.description || code} — one-time`;
    inputs.push({ label: 'Heuristic', value: h.label || code, source: 'calc.js → autoGenerateStartup' });
    if (h.value != null) inputs.push({ label: 'Rate / unit', value: String(h.value), source: 'Generator default' });
    if (h.driver) inputs.push({ label: 'Driver', value: h.driver, source: 'What scales this line' });
    inputs.push({ label: 'One-time cost', value: '$' + headline.toLocaleString(), source: 'Computed at auto-gen time' });

    // Channel-aware startup — Selective Pallet Racking sized off inbound pallets
    if (code === 'startup.racking.per_position') {
      const channelInbound = (lineage || []).filter(c => !c.isHidden && !c.isReverse).map(ch => ({
        label: `↳ ${ch.name || ch.key}`,
        value: _fmtNum((ch.derived?.inbound || 0) / Math.max(1, (ch.primary?.uom === 'pallets' ? 1 : (ch.primaryAsPallets > 0 ? (ch.primaryAsUnits / ch.primaryAsPallets) : 1)))),
        source: `${_fmtNum(ch.primary?.value || 0)} ${ch.primary?.uom || 'units'} primary · ${(ch.contributionPctOfOutboundUnits || 0).toFixed(1)}% of outbound`,
      }));
      if (isMultiChannel && channelInbound.length) {
        inputs.push({ label: 'Inbound pallets by channel', value: '', source: 'Per-channel inbound, in pallets (Phase 3)' });
        inputs.push(...channelInbound);
      }
    }
  } else if (category === 'equipment') {
    // Phase 5.3b — Equipment auto-gen lineage. Lines split into MHE
    // (owned + rental siblings, MLV peak/steady-driven), IT (peak HC),
    // Racking (channel-aware inbound pallets), Charging (count of MHE
    // lines), Security (driven by tier), Conveyor (automation gate +
    // channel-aware orders).
    headline = (line.quantity || 0);
    valueFormat = 'currency'; // override below for qty-headline
    label = `${line.equipment_name || code} — qty ${line.quantity || 0}`;
    inputs.push({ label: 'Heuristic', value: h.label || code, source: 'calc.js → autoGenerateEquipment' });
    if (h.formula) inputs.push({ label: 'Formula', value: h.formula, source: 'calc.js' });
    if (h.driver)  inputs.push({ label: 'Driver', value: h.driver, source: 'What scales this line' });
    inputs.push({ label: 'Quantity', value: String(line.quantity || 0), source: 'Computed at auto-gen time' });
    inputs.push({ label: 'Acquisition type', value: line.acquisition_type || '—', source: 'lease / capital / ti — financing path' });
    if (line.line_type) inputs.push({ label: 'Line type', value: line.line_type, source: 'Phase 2 peak-capacity classification' });
    if (line.monthly_cost > 0) inputs.push({ label: 'Monthly cost', value: '$' + line.monthly_cost.toLocaleString(), source: 'Lease + maint per unit' });
    if (line.acquisition_cost > 0) inputs.push({ label: 'Acquisition cost', value: '$' + line.acquisition_cost.toLocaleString(), source: 'Capital outlay per unit' });
    if (Array.isArray(line.seasonal_months) && line.seasonal_months.length) {
      const monthLabels = line.seasonal_months.map(n => ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][n-1]).join(', ');
      inputs.push({ label: 'Seasonal months', value: monthLabels, source: 'Monthly labor view — peak vs steady state' });
    }
    // Channel-aware: MHE owned + rental, Racking, Conveyor — show channel
    // volume drivers since their qty derives from cross-channel volumes
    // (via labor headcount → MLV → MHE for MHE; via inbound pallets for
    // Racking; via orders for Conveyor).
    if (code.startsWith('equipment.mhe.') || code === 'equipment.racking.selective_pallet') {
      const channelRows = _buildChannelBreakdownInputs(lineage, code === 'equipment.racking.selective_pallet' ? 'pallets' : 'orders');
      if (isMultiChannel && channelRows.length) {
        inputs.push({ label: code === 'equipment.racking.selective_pallet' ? 'Pallet drivers by channel' : 'Volume drivers (orders → labor → MHE)', value: '', source: code === 'equipment.racking.selective_pallet' ? 'Per-channel inbound (pallets)' : 'Per-channel orders feed labor headcount; labor drives MHE qty' });
        inputs.push(...channelRows);
      }
    } else if (code === 'equipment.conveyor.belt') {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      if (isMultiChannel && channelRows.length) {
        inputs.push({ label: 'Volume drivers (orders)', value: '', source: 'Conveyor LF derived from cross-channel orders' });
        inputs.push(...channelRows);
      }
    } else if (code === 'equipment.it.rf_handheld') {
      const channelRows = _buildChannelBreakdownInputs(lineage, 'orders');
      if (isMultiChannel && channelRows.length) {
        inputs.push({ label: 'Volume drivers (orders → labor → RF)', value: '', source: 'Per-channel orders feed peak labor → RF qty' });
        inputs.push(...channelRows);
      }
    }
  }

  return {
    label,
    valueFormat,
    formula,
    value: headline,
    inputs,
    notes: isChannelAware
      ? 'This auto-gen heuristic is channel-aware (Phase 3 of volumes-as-nucleus): the driver figure is summed across non-reverse channels, honoring per-channel UOM conversions and structural assumptions.'
      : 'Static heuristic — driven by a single facility/headcount input. Re-run Auto-Generate after any input change.',
  };
}

/** Render the panel HTML. Returns the inner content (panel container is in renderShell). */
function renderProvenancePanelInner() {
  if (!_activeProvCell) {
    return `<div style="padding:32px 16px;text-align:center;color:var(--ies-gray-500);font-size:13px;line-height:1.5;">
      <div style="font-size:14px;font-weight:600;color:var(--ies-gray-700);margin-bottom:8px;">Cell-level formula inspector</div>
      <div>Click any value in the P&L table to see the formula that produced it, the inputs feeding it, and how to change it.</div>
    </div>`;
  }
  const prov = getCellProvenance(_activeProvCell.rowKey, _activeProvCell.year);
  if (!prov) {
    return `<div style="padding:24px;color:var(--ies-gray-500);font-size:13px;">No provenance available for this cell.</div>`;
  }
  const computedAt = _lastProvenanceContext?.computedAt;
  const computedAtStr = computedAt ? new Date(computedAt).toLocaleString() : '—';

  return `
    <div style="padding:14px 16px;border-bottom:1px solid var(--ies-gray-200);">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-500);font-weight:700;">Cell Inspector</div>
        <button id="cm-prov-close" class="hub-btn hub-btn-sm hub-btn-secondary" style="padding:2px 8px;font-size:11px;line-height:1.4;">Close ✕</button>
      </div>
      <div style="font-size:15px;font-weight:700;color:var(--ies-navy, #1c1c1c);margin-top:4px;">${prov.label}</div>
      <div style="font-size:22px;font-weight:700;color:var(--ies-blue,#0047AB);margin-top:6px;">${_fmtProvValue(prov)}</div>
    </div>

    <div style="padding:14px 16px;border-bottom:1px solid var(--ies-gray-200);background:var(--ies-gray-50,#f9fafb);">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-500);font-weight:700;margin-bottom:6px;">Formula</div>
      <pre style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;background:#fff;border:1px solid var(--ies-gray-200);border-radius:4px;padding:8px 10px;white-space:pre-wrap;word-break:break-word;color:var(--ies-gray-800,#1f2937);margin:0;">${prov.formula.replace(/</g, '&lt;')}</pre>
    </div>

    <div style="padding:14px 16px;${prov.notes ? 'border-bottom:1px solid var(--ies-gray-200);' : ''}">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-500);font-weight:700;margin-bottom:8px;">Inputs feeding this cell</div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${prov.inputs.map(inp => {
          // Phase 5.1 — sub-rows whose label starts with "↳" render indented
          // and muted, so per-channel breakdowns nest visually under their
          // aggregate parent. Section-header rows (value === '') drop the
          // value column entirely and render as a small caps lead-in.
          const isSubRow      = typeof inp.label === 'string' && inp.label.trimStart().startsWith('↳');
          const isSectionLead = (inp.value == null || inp.value === '') && !isSubRow;
          if (isSectionLead) {
            return `
              <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-500);font-weight:700;margin-top:6px;border-top:1px dashed var(--ies-gray-200);padding-top:8px;">
                ${inp.label}
                ${inp.source ? `<div style="font-size:10.5px;text-transform:none;letter-spacing:0;color:var(--ies-gray-500);font-weight:500;margin-top:1px;">${inp.source}</div>` : ''}
              </div>
            `;
          }
          // CM-PROV-OVERFLOW-FIX (2026-04-30 NIGHT) — long auto-gen
          // labels (e.g., "Reach Truck — owned, sized to steady-state
          // max-shift HC") were overlapping with the calc.js source
          // line below them on Equipment-branch inspector rows. Added
          // overflow-wrap:anywhere so unbreakable strings wrap inside
          // the flex column instead of bleeding into the value column.
          const labelStyle = isSubRow
            ? 'font-weight:600;color:var(--ies-gray-700,#374151);padding-left:10px;overflow-wrap:break-word;'
            : 'font-weight:600;color:var(--ies-gray-800,#1f2937);overflow-wrap:break-word;';
          const valueStyle = isSubRow
            ? 'font-weight:600;color:var(--ies-blue,#0047AB);font-variant-numeric:tabular-nums;font-size:12px;flex:0 1 auto;max-width:55%;text-align:right;overflow-wrap:break-word;'
            : 'font-weight:700;color:var(--ies-navy, #1c1c1c);font-variant-numeric:tabular-nums;flex:0 1 auto;max-width:55%;text-align:right;overflow-wrap:break-word;';
          return `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;font-size:12.5px;line-height:1.4;">
              <div style="flex:1;min-width:0;">
                <div style="${labelStyle}">${inp.label}</div>
                ${inp.source ? `<div style="font-size:11px;color:var(--ies-gray-500);overflow-wrap:break-word;${isSubRow ? 'padding-left:10px;' : ''}">${inp.source}</div>` : ''}
              </div>
              <div style="${valueStyle}">${inp.value}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    ${prov.notes ? `<div style="padding:12px 16px;background:#fff7ed;border-bottom:1px solid var(--ies-gray-200);font-size:11.5px;line-height:1.5;color:var(--ies-gray-700,#374151);"><strong style="color:#9a3412;">Note:</strong> ${prov.notes}</div>` : ''}

    <div style="padding:10px 16px;font-size:10.5px;color:var(--ies-gray-500);line-height:1.4;">
      Computed ${computedAtStr}<br>
      ${_activeProvCell.rowKey.startsWith('dl:') || _activeProvCell.rowKey.startsWith('oparea:')
        ? `Operation face · row key <code style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10.5px;background:var(--ies-gray-100);padding:1px 4px;border-radius:3px;">${_activeProvCell.rowKey}</code>`
        : _activeProvCell.rowKey.startsWith('kpi:')
        ? `KPI tile · row key <code style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10.5px;background:var(--ies-gray-100);padding:1px 4px;border-radius:3px;">${_activeProvCell.rowKey}</code>`
        : (_activeProvCell.rowKey.startsWith('gen:')
            ? `Auto-gen line · row key <code style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10.5px;background:var(--ies-gray-100);padding:1px 4px;border-radius:3px;">${_activeProvCell.rowKey}</code>`
            : `Year ${_activeProvCell.year} of ${_lastProvenanceContext?.contractYears || '—'} · row key <code style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10.5px;background:var(--ies-gray-100);padding:1px 4px;border-radius:3px;">${_activeProvCell.rowKey}</code>`)}
    </div>
  `;
}

/** Open the panel for a specific cell. */
function openProvenancePanel(rowKey, year) {
  _activeProvCell = { rowKey, year };
  refreshProvenancePanel();
}

/** Close the panel. */
function closeProvenancePanel() {
  _activeProvCell = null;
  refreshProvenancePanel();
}

/** Re-render panel contents. Safe to call when no panel exists in the DOM.
 *  M4 — under the D shell the inspector lives IN the rail (Concept D:
 *  follow-your-selection zone under the P&L): the same CM-PROV-1 content
 *  renders into #cmd-izbody with a per-object quick what-if section below
 *  it, and the classic slide-over stays parked off-screen. */
function refreshProvenancePanel() {
  const izBody = _useDShell() ? rootEl?.querySelector('#cmd-izbody') : null;
  const panel = rootEl?.querySelector('#cm-provenance-panel');
  const inner = rootEl?.querySelector('#cm-provenance-panel-inner');
  if (izBody) {
    // 2026-12-07: empty selection renders the compact rail hint (shell-d's
    // .cmd-izhint) so the rail CSS can hand the height to the P&L zone.
    izBody.innerHTML = _activeProvCell
      ? renderProvenancePanelInner() + _railWhatIfHtml()
      : '<p class="cmd-izhint">Click any P&amp;L line for how it was built and quick what-if levers.</p>';
    if (panel) { panel.dataset.cmOpen = 'false'; panel.style.transform = 'translateX(110%)'; }
    _wireRailWhatIf(izBody);
  } else {
    if (!panel || !inner) return;
    inner.innerHTML = renderProvenancePanelInner();
    panel.dataset.cmOpen = _activeProvCell ? 'true' : 'false';
    panel.style.transform = _activeProvCell ? 'translateX(0)' : 'translateX(110%)';
  }
  // Highlight the active cell
  rootEl.querySelectorAll('[data-cm-cell].is-active').forEach(el => el.classList.remove('is-active'));
  if (_activeProvCell) {
    const sel = `[data-cm-cell="${_activeProvCell.rowKey}"][data-cm-year="${_activeProvCell.year}"]`;
    rootEl.querySelector(sel)?.classList.add('is-active');
  }
  // Wire close button (rebuilt every time inner is rebuilt; lives in izBody
  // under the D shell, in the slide-over otherwise — either way there is
  // exactly one #cm-prov-close in the DOM).
  rootEl.querySelector('#cm-prov-close')?.addEventListener('click', closeProvenancePanel);
}

/**
 * M4 — per-object quick what-if for the rail inspector. Maps the selected
 * cell to its relevant What-If Studio levers (shellD.WHATIF_BY_CELL) and
 * renders them with current effective values + isolated Δ NI impact chips
 * for levers that are live in the transient overlay.
 */
function _railWhatIfHtml() {
  if (!_activeProvCell) return '';
  // M5 — dl:/oparea: cells inherit the labor levers (whatIfKeysForCell).
  const keys = shellD.whatIfKeysForCell(_activeProvCell.rowKey);
  const sliders = keys.map(k => WHATIF_SLIDERS.find(s => s.key === k)).filter(Boolean);
  if (!sliders.length) return '';
  const previewOpts = { model, refData, whatIfTransient, heuristicOverrides, currentScenario, currentScenarioSnapshots, currentMarketLaborProfile, scenarios };
  let baseNI = null;
  try { baseNI = computeWhatIfPreview({}, previewOpts)?.totalNI ?? null; } catch (_) {}
  const fmtNI = (n) => Math.abs(n) >= 1e6 ? '$' + (Math.abs(n) / 1e6).toFixed(2) + 'M'
    : Math.abs(n) >= 1e3 ? '$' + Math.round(Math.abs(n) / 1e3) + 'K' : '$' + Math.round(Math.abs(n));
  const rows = sliders.map(s => {
    let impact = null;
    // Isolated impact only for levers the user has actually moved (live) —
    // one preview compute per live lever, not per lever.
    if (baseNI != null && whatIfSource(s.key) === 'transient') {
      try {
        const p = computeWhatIfPreview({ [s.key]: whatIfTransient[s.key] }, previewOpts);
        const dNI = (p?.totalNI ?? baseNI) - baseNI;
        if (Math.abs(dNI) >= 1000) {
          impact = { good: dNI >= 0, text: (dNI >= 0 ? '+' : '−') + fmtNI(dNI) + ' NI' };
        }
      } catch (_) {}
    }
    return { key: s.key, label: s.label, min: s.min, max: s.max, step: s.step,
      unit: s.unit, value: whatIfCurrentValue(s.key), src: whatIfSource(s.key), impact };
  });
  const anyLive = Object.keys(whatIfTransient).some(k => whatIfTransient[k] !== '' && whatIfTransient[k] !== undefined);
  return shellD.railWhatIfSection(rows, { anyLive });
}

/** M4 — wire the rail quick what-if inputs. Zone innerHTML is rebuilt on
 *  every refresh so these bindings never stack (fresh nodes each time). */
function _wireRailWhatIf(izBody) {
  const apply = (key, raw) => {
    const v = raw === '' ? '' : Number(raw);
    whatIfTransient = setWhatIfTransient({ ...whatIfTransient, [key]: v });
    // Mirror the paired input immediately for responsiveness…
    const slider = izBody.querySelector(`[data-cmd-izs="${key}"]`);
    const number = izBody.querySelector(`[data-cmd-izn="${key}"]`);
    if (slider && String(slider.value) !== String(raw)) slider.value = raw;
    if (number && String(number.value) !== String(raw)) number.value = raw;
    // …then debounce the recompute fan-out (rail + provenance context +
    // inspector re-render; Studio section too if it's open behind us).
    if (_railWiDebounce) clearTimeout(_railWiDebounce);
    _railWiDebounce = setTimeout(() => {
      _railWiDebounce = null;
      refreshHeaderKpis();            // refreshes prov context + rides _refreshDRail
      refreshProvenancePanel();       // re-render inspector values + impact chips
      if (activeSection === 'whatif') renderSection();
    }, 140);
  };
  izBody.querySelectorAll('[data-cmd-izs]').forEach(inp => {
    inp.addEventListener('change', () => apply(inp.dataset.cmdIzs, inp.value));
    inp.addEventListener('input', () => {
      const number = izBody.querySelector(`[data-cmd-izn="${inp.dataset.cmdIzs}"]`);
      if (number) number.value = inp.value;
    });
  });
  izBody.querySelectorAll('[data-cmd-izn]').forEach(inp => {
    inp.addEventListener('change', () => apply(inp.dataset.cmdIzn, inp.value));
  });
  izBody.querySelector('[data-cmd-izreset]')?.addEventListener('click', () => {
    whatIfTransient = setWhatIfTransient({});
    refreshHeaderKpis();
    refreshProvenancePanel();
    if (activeSection === 'whatif') renderSection();
  });
}

// M8b (2026-07-22, Brock GO) — classic renderShell() deleted; the D shell is
// the only editor chrome. _buildCmChromeOpts survives: _buildDShellOpts
// passes it as opts.chrome into every shell-d renderer.

/** Build the opts object the shell renderers need from CM state. */
function _buildCmChromeOpts() {
  // M8b (2026-07-22): std-* spine deleted — chrome always lists the
  // Engineering sections; quick depth is the D shell's Essentials pill.
  const groups = SECTION_GROUPS;
  const _secList = SECTIONS;
  const activeSec = _secList.find(s => s.key === activeSection) || _secList[0];
  const activeGroupKey = activeSec.group;

  const hasId = !!model?.id;
  const draft = !hasId;
  const modified = hasId && getIsDirty();
  const stateName = draft ? 'draft' : (modified ? 'modified' : 'saved');
  const stateTitle = getLastSavedAt()
    ? `Last saved ${new Date(getLastSavedAt()).toLocaleString()}`
    : (draft ? 'Brand-new model — Save to capture an audit timestamp' : 'Save to capture the latest changes');

  const actions = [
    // M8b — the classic Quick/Engineering (cm-tier) button is gone with the
    // std spine; the depth preference lives in the D shell's Essentials pill.
    { id: 'cm-new',    label: 'New',    title: 'New model' },
    { id: 'cm-save',   label: 'Save',   title: 'Save', primary: true },
    { id: 'cm-load',   label: 'Load',   title: 'Load' },
    { id: 'cm-export', label: 'Export', title: 'Export to .xlsx' },
    // M8b — the cm-shell Classic/New layout toggle is gone with classic.
  ];

  // R1 (2026-07-06): model identity — name + scenario/status chips — now
  // renders in the SHELL BREADCRUMB via tool-chrome `crumb` (was row2Prefix
  // on the dark chrome; row 2 was wrapping on Solution\'s 8 pills). Colors
  // tuned for the light top bar.
  const _modelName = (model?.projectDetails?.name || model?.name || '').trim();
  const _scenarioLabel = (_chromeScenarioRow?.scenario_label
    || model?.scenario_label
    || (_chromeScenarioRow?.is_baseline ? 'Baseline' : '')).toString().trim();
  const _isBaseline = !!(_chromeScenarioRow?.is_baseline)
    || /^baseline$/i.test(_scenarioLabel);
  const _scStatus = _chromeScenarioRow?.status || null;
  // Status badge — bright tints + white text for legibility on dark chrome.
  const _statusBg = _scStatus === 'approved' ? 'var(--c-success-bg)'
                  : _scStatus === 'rejected' ? 'var(--c-danger-bg)' : null;
  const _statusFg = _scStatus === 'approved' ? 'var(--c-success-ink)'
                  : _scStatus === 'rejected' ? 'var(--c-danger-ink)' : null;
  // Scenario pill — baseline gets a brighter blue tint, child gets a translucent
  // white tint. Both use near-white text on the dark chrome.
  const _pillCss = _isBaseline
    ? 'color:var(--c-info-ink);background:var(--c-info-soft);border:1px solid var(--c-info-border);'
    : 'color:var(--ies-gray-600);background:var(--ies-gray-100);border:1px solid var(--ies-gray-200);';
  const _pillLabel = _isBaseline ? '\u2605 Baseline' : (_scenarioLabel || 'Scenario');
  const _safeName = _modelName.replace(/"/g, '&quot;');
  // UX-2 / D6 — starter-template provenance chip. Shown while the model is
  // still an unsaved draft so seeded numbers read as defaults, not facts.
  const _starterKey = (!model?.id && model?.projectDetails?.starterTemplate) ? model.projectDetails.starterTemplate : null;
  const _starterChip = (_starterKey && CM_STARTER_TEMPLATES[_starterKey] && _starterKey !== 'blank')
    ? '<span style="display:inline-block;font-size:9px;font-weight:700;padding:3px 8px;border-radius:8px;letter-spacing:0.04em;text-transform:uppercase;background:var(--c-warn-bg);color:var(--c-warn-ink);white-space:nowrap;" title="Seeded from the ' + CM_STARTER_TEMPLATES[_starterKey].label + ' starter template — every value is a catalog default until you edit or save it.">' + CM_STARTER_TEMPLATES[_starterKey].label + ' defaults</span>'
    : '';
  const _modelTitleHtml = (_modelName || _scenarioLabel || _starterChip) ? (
    '<div class="cm-model-title" style="display:inline-flex;align-items:center;gap:8px;min-width:0;">' +
      (_modelName
        ? '<span style="font-size:13px;font-weight:600;color:var(--c-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:280px;" title="' + _safeName + '">' + _modelName + '</span>'
        : '') +
      (_scenarioLabel || _isBaseline
        ? '<span style="display:inline-block;font-size:10px;font-weight:700;padding:3px 8px;border-radius:8px;letter-spacing:0.04em;text-transform:uppercase;white-space:nowrap;' + _pillCss + '" title="Scenario">' + _pillLabel + '</span>'
        : '') +
      (_statusBg ? '<span style="font-size:9px;font-weight:700;padding:2px 6px;border-radius:6px;letter-spacing:0.04em;text-transform:uppercase;background:' + _statusBg + ';color:' + _statusFg + ';white-space:nowrap;">' + _scStatus + '</span>' : '') +
      _starterChip +
    '</div>'
  ) : '';

  return {
    toolKey: 'cm',
    groups,
    sections: _secList,
    activePhase: activeGroupKey,
    activeSection,
    sectionCompleteness: (k) => _sectionCompleteness(k),
    saveState: { state: stateName, title: stateTitle, when: formatSavedWhen() },
    actions,
    crumb: _modelTitleHtml,
    showSidebar: _cmSidebarOpen,
    sidebarHeader: 'All Sections',
    sidebarBody: renderGroupedNav() + '<div id="cm-validation" style="padding: 8px 16px; border-top: 1px solid var(--ies-gray-200); font-size: 11px;"></div>',
    bodyHtml: '<div class="hub-builder-form" id="cm-section-content"></div>',
    backTitle: 'Back to all models',
    fileInputs: '',
  };
}

/** CM-specific styles that the shared primitive doesn't cover —
 *  section-content header + provenance-cell hover + form rows. Also
 *  appends the provenance panel (fixed position, slides in from right). */
function _cmExtraStyles() {
  return `
    <aside id="cm-provenance-panel"
           data-cm-open="false"
           style="position:fixed; top:48px; right:0; width:380px; max-width:92vw; height:calc(100vh - 48px);
                  background:#fff; border-left:1px solid var(--ies-gray-200,#e5e7eb);
                  box-shadow:-6px 0 16px rgba(15,27,46,0.08);
                  transform:translateX(110%); transition:transform 220ms ease;
                  z-index:1100; overflow-y:auto;">
      <div id="cm-provenance-panel-inner"></div>
    </aside>
    <style>
      .cm-section-header { padding: 0 0 12px; border-bottom: 1px solid var(--ies-gray-200); margin-bottom: 16px; }
      .cm-section-header h2,
      .cm-section-header .cm-section-title { font-size: 18px; font-weight: 700; color: var(--ies-navy); margin: 0; }
      .cm-section-header .cm-section-desc,
      .cm-section-header__intro .cm-section-desc { font-size: 12px; color: var(--ies-gray-600); margin-top: 2px; }

      /* U3-CM (2026-07-05, u3d): classes minted from repeated inline styles — values byte-identical */
      .cm-empty { text-align: center; color: var(--ies-gray-400); padding: 24px; }
      .cm-sub-row { padding-left: 16px; color: var(--ies-gray-600); }
      .cm-rule-dashed { border-top: 1px dashed var(--ies-gray-200); }
      .cm-card-flush { padding: 0; overflow: hidden; }

      [data-cm-cell] { cursor: pointer; transition: background-color 0.12s ease, outline 0.12s ease; }
      [data-cm-cell]:hover { background-color: rgba(0,71,171,0.06); }
      [data-cm-cell].is-active { outline: 2px solid var(--ies-blue,#0047AB); outline-offset: -2px; background-color: rgba(0,71,171,0.08); }

      /* CM-specific sidebar nav-item styling — matches primitive's
         tc-nav-item but kept under cm-nav-item for backwards compat
         with renderGroupedNav's HTML output. */
      .cm-nav-item {
        display: flex; align-items: center; gap: 8px;
        padding: 8px 16px;
        cursor: pointer;
        font-size: 13px; font-weight: 600;
        color: var(--ies-gray-600);
        transition: all 0.15s ease;
        border-left: 3px solid transparent;
      }
      .cm-nav-item:hover { background: var(--ies-gray-50); color: var(--ies-navy); }
      .cm-nav-item.active { background: rgba(0,71,171,0.06); color: var(--ies-blue); border-left-color: var(--ies-blue); }
      .cm-nav-check {
        width: 16px; height: 16px;
        border-radius: 50%;
        border: 2px solid var(--ies-gray-300);
        flex-shrink: 0;
      }
      .cm-nav-check.complete {
        background: var(--ies-green);
        border-color: var(--ies-green);
        position: relative;
      }
      .cm-nav-check.complete::after {
        content: '';
        position: absolute;
        left: 4px; top: 1px;
        width: 4px; height: 8px;
        border: solid #fff;
        border-width: 0 2px 2px 0;
        transform: rotate(45deg);
      }

      .cm-form-group { margin-bottom: 20px; }
      .cm-form-label {
        display: block;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--ies-gray-500);
        margin-bottom: 6px;
      }
      .cm-form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
      }
      .cm-form-row-3 {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        gap: 16px;
      }
    </style>
  `;
}

// ============================================================
// SECTION NAVIGATION
// ============================================================

// M8b (2026-07-22) — the classic tier-toggle handler + the std/engineering
// boundary branch went with the std-* spine; tier depth is set via the D
// shell's Essentials pill only.
function navigateSection(key) {
  // 2026-12-08: Operational Flow merged into Flow & Labor (Map view).
  if (key === 'flow' && _useDShell()) { key = 'labor'; _opView = 'map'; }
  activeSection = key;

  // M3 — remember where the user was inside each station so spine clicks
  // return there instead of the station's first section.
  try {
    const st = shellD.stationForSection(key);
    if (st) _dLastVisited[st.key] = key;
  } catch (_) {}

  // Update legacy sidebar-drawer highlighting (when sidebar is open)
  rootEl?.querySelectorAll('.cm-nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.section === key);
  });

  // v0.3-chrome — Refresh the top-ribbon: phase tabs (so completion
  // counts roll up correctly + the active phase highlights) and the
  // section pills row (changes whenever the active phase changes, plus
  // active-pill highlight always). innerHTML replacement requires
  // rebinding the click handlers on the new buttons.
  _refreshTopChrome();

  renderSection();
}

/**
 * v0.3-chrome — Surgically refresh the top ribbon's phase-tab row and
 * section-pill row to match the current activeSection. Used by
 * navigateSection() so clicks on tabs/pills produce immediate visual
 * feedback (active highlight + pills row swap) without re-rendering
 * the whole shell. Re-binds click handlers on the freshly-rendered
 * nav buttons.
 */
function _refreshTopChrome() {
  if (!rootEl || !_useDShell()) return;
  shellD.refreshShellD(rootEl, _buildDShellOpts());
}

// ============================================================
// SECTION RENDERING — delegates to section-specific renderers
// ============================================================

/**
 * M7 — open the Review / Client-safe document in a print popup (WSC N6
 * pattern: window.open + document.write, printFontCss inlined by the pure
 * builder). Read-only by construction: everything comes from the memoized
 * seam + in-memory model; nothing writes, nothing mutates.
 */
function _openReviewDoc(clientSafe) {
  try {
    const c = computeAll(_computeCtx());
    const pd = model?.projectDetails || {};
    const fr = (refData?.facilityRates || []).find(r => r.market_id === pd.market) || null;
    // m7b — canonical market lookup (market_id + marketLabel); NEVER leak
    // the raw UUID into a document surface.
    const marketCity = marketLabel((refData?.markets || []).find(mk => (mk.market_id || mk.id) === pd.market)) || '';
    const rm = reviewDoc.buildReviewModel({
      c, model,
      extras: {
        facilityRateRow: fr,
        marketLaborProfile: currentMarketLaborProfile,
        heuristicOverrides,
        scenarioLabel: _chromeScenarioRow?.scenario_label || (_chromeScenarioRow?.is_baseline ? 'Baseline' : ''),
        scenarioStatus: _chromeScenarioRow?.status || 'draft',
        marketCity,
      },
    });
    const win = window.open('', '_blank');
    if (!win) { console.warn('[CM] review doc popup blocked'); return; }
    win.document.write(reviewDoc.renderReviewHtml(rm, { clientSafe }));
    win.document.close();
  } catch (e) { console.warn('[CM] review doc failed', e); }
}

/** M5-Economics — the four cost-block sections that get the stack strip. */
const ECO_STRIP_SECTIONS = ['facility', 'financial', 'overhead', 'startup'];

/**
 * M5-Economics — assemble the strip's values bag from the memoized seam
 * and hand it to the pure renderer. Chrome must survive a throwing seam
 * (mirrors _buildDShellOpts), hence the try.
 */
function _ecoStripHtml() {
  try {
    const c = computeAll(_computeCtx());
    const p1 = c.projections[0] || {};
    // m5f — startup lines carry one_time_cost (not cost); as-incurred lines
    // are pass-through, so the card total shows the CAPITALIZED basis that
    // actually drives the amort (mirrors calc.totalStartupCapital).
    const startupTotal = (model.startupLines || []).reduce((s, l) =>
      s + (l.billing_type === 'as_incurred' ? 0 : (Number(l.one_time_cost) || 0)), 0);
    return stationEco.renderEcoStrip({
      active: activeSection,
      facility: { cost: p1.facility ?? c.summary.facilityCost, sqft: Number(model.facility?.totalSqft) },
      overhead: { cost: p1.overhead ?? c.summary.overheadCost, lines: (model.overheadLines || []).length },
      startup: { amort: p1.startup ?? c.summary.startupAmort, items: (model.startupLines || []).length, total: startupTotal },
      financial: {
        marginPct: Number(c.calcHeur?.targetMarginPct),
        volGrowthPct: Number(c.calcHeur?.volGrowthPct),
        costEscPct: Number(c.calcHeur?.costEscPct),
        years: Number(c.contractYears),
      },
    }) + stationEco.ecoStyles();
  } catch (_) { return ''; }
}

/** M5-Price — the Price sections that get the rate-card strip. */
const PRICE_STRIP_SECTIONS = ['pricingBuckets', 'pricing', 'scenarios'];

/**
 * M5-Price — rate-card strip bag from the memoized seam. Enriched buckets
 * come from pricingSnapshot (effective/recommended/override rates); the
 * frame card reuses the rail's Y1 revenue basis.
 */
function _priceStripHtml() {
  try {
    const c = computeAll(_computeCtx());
    const p1 = c.projections[0] || {};
    const rev = (p1.revenue != null) ? p1.revenue : (c.summary.totalRevenue || 0);
    const totalCost = (p1.totalCost != null) ? p1.totalCost : (c.summary.totalCost || 0);
    return stationPrice.renderPriceStrip({
      buckets: c.pricingSnapshot?.buckets || [],
      revenue: rev,
      // 2026-12-08: same Y1 gross-profit basis as the P&L rail (was
      // revenue − totalCost = EBIT basis, so the strip read 6.8% beside a
      // rail reading 7.6% for the same "GM").
      gmPct: rev > 0 ? (((p1.grossProfit != null) ? p1.grossProfit : (rev - totalCost)) / rev) * 100 : NaN,
      targetPct: Number(c.calcHeur?.targetMarginPct),
    }) + stationPrice.priceStyles();
  } catch (_) { return ''; }
}

function renderSection() {
  const container = rootEl?.querySelector('#cm-section-content');
  if (!container) return;

  const renderers = {
    setup: renderSetup,
    volumes: renderVolumes,
    // M5-Economics cleanup — Order Profile merged into Volumes 2026-04-21;
    // the nav key aliases straight there (legacy drillback hints only).
    orderProfile: renderVolumes,
    facility: renderFacility,
    shifts: renderShifts,
    shiftPlanning: renderShiftPlanning,
    pricingBuckets: renderPricingBuckets,
    labor: renderLabor,
    flow: renderOperationalFlow,
    equipment: renderEquipment,
    overhead: renderOverhead,
    vas: renderVas,
    financial: renderFinancial,
    startup: renderStartup,
    implementation: () => renderImplementation({ model, calc, createEmptyModel, escapeAttr, escapeHtml, renderImplPhaseStepperContent, renderImplRampPanel, activeImplPhase }),
    pricing: renderPricing,
    summary: renderSummary,
    timeline: renderTimeline,
    assumptions: renderAssumptions,
    scenarios: renderScenarios,
    whatif: renderWhatIfStudio,
    linked: renderLinkedDesigns,
    // M8b (2026-07-22) — std-* entries deleted with the Standard spine;
    // stale std keys migrate in _migrateStaleStdKey before render.
  };

  // 2026-07-03 — defensive: unknown section keys (e.g. stale handoff hints)
  // must not silently blank the canvas. Fall back to the first section.
  if (!renderers[activeSection]) {
    console.warn(`[CM] Unknown section key "${activeSection}" — falling back to setup`);
    activeSection = 'setup';
  }
  const render = renderers[activeSection];
  if (render) {
    // M5-Economics (2026-07-13) — under the D shell the four cost-block
    // editors get the cost-stack strip on top (concept-D card grammar;
    // navigation + inspector-follow ride the EXISTING rootEl delegations
    // via data-tc-section + data-cm-cell on each card — no new wiring).
    const eco = _useDShell() && ECO_STRIP_SECTIONS.includes(activeSection)
      ? _ecoStripHtml() : '';
    // M5-Price — same pattern for the Price station's three sections.
    const price = _useDShell() && PRICE_STRIP_SECTIONS.includes(activeSection)
      ? _priceStripHtml() : '';
    container.innerHTML = eco + price + render();
    bindSectionEvents(activeSection, container);
    // Keep sidebar completion dots in lockstep with the section content —
    // add/delete row actions call renderSection() after mutating model, so
    // refreshing here covers the non-input mutation paths too.
    refreshNavCompletion();
    // EVE8 — KPI strip refreshes on every section render so values stay
    // in lockstep with whatever the user is currently editing.
    refreshHeaderKpis();
  }
}

// ============================================================
// SECTION 1: SETUP
// ============================================================

/** Build a display label for a market row ("Chicago Metro, IL"). */
function marketLabel(m) {
  if (!m) return '';
  const name = m.name || m.market_name || m.abbr || (m.market_id || m.id);
  const state = m.state || '';
  return state ? `${name}, ${state}` : name;
}

/** Return "City, State" for the selected market id, or '' if no match. */
function deriveLocationString(marketId, markets) {
  if (!marketId || !Array.isArray(markets)) return '';
  const m = markets.find(x => (x.market_id || x.id) === marketId);
  return m ? marketLabel(m) : '';
}

// ============================================================
// v2 UI — Grouped sidebar nav renderer
// ============================================================

/**
 * Bucket the 18 nav sections into the 6 logical phases declared in
 * SECTION_GROUPS. Returns map keyed by group code → array of sections.
 */
function _sectionsByGroup() {
  const map = new Map();
  for (const g of SECTION_GROUPS) map.set(g.key, []);
  for (const s of SECTIONS) {
    if (!map.has(s.group)) map.set(s.group, []);
    map.get(s.group).push(s);
  }
  return map;
}

/**
 * Cheap per-section completion check. Returns 'complete' | 'partial' | 'empty'.
 * Today this is used to color a small dot next to each section and to roll
 * up into the group-header chip. Heuristic — not rigorous.
 */
function _sectionCompleteness(sectionKey) {
  const m = model || {};
  switch (sectionKey) {
    case 'setup': {
      const pd = m.projectDetails || {};
      // R12 — Setup is complete when name + clientName + market + contractTerm
      // are filled AND both axes of the split environment are picked
      // (storageEnvironment + vertical). Legacy `environment` field still
      // counts as a fallback when neither new field is populated, so models
      // saved before the 2026-04-30 split don't suddenly read as 'partial'.
      const baseFields = ['name', 'clientName', 'market', 'contractTerm'];
      const baseFilled = baseFields.filter(k => pd[k] !== null && pd[k] !== undefined && pd[k] !== '').length;
      const hasStorage = !!(pd.storageEnvironment || (pd.environment && ['ambient','refrigerated','freezer','temperature_controlled','cold','chilled','frozen'].includes(String(pd.environment).toLowerCase().trim())));
      const hasVertical = !!(pd.vertical || (pd.environment && ['ecommerce','e-commerce','retail','food & beverage','food_beverage','industrial','pharmaceutical','pharma','automotive','consumer goods','consumer_goods','other'].includes(String(pd.environment).toLowerCase().trim())));
      const envFilled = (hasStorage ? 1 : 0) + (hasVertical ? 1 : 0);
      if (baseFilled === 4 && envFilled === 2) return 'complete';
      if (baseFilled === 0 && envFilled === 0) return 'empty';
      return 'partial';
    }
    case 'volumes': {
      // Combined Volumes + Order Profile (Brock 2026-04-21 pm)
      // 2026-12-08: channels[] is the sole volumes store since S7d; the
      // legacy volumeLines/orderProfile read only on pre-S7 saves.
      const chs = Array.isArray(m.channels) ? m.channels : [];
      if (chs.length > 0) {
        const anyVol = chs.some(c => (Number(c?.primary?.value) || 0) > 0);
        return anyVol ? 'complete' : 'partial';
      }
      const lines = m.volumeLines || [];
      const op = m.orderProfile || {};
      const hasVolumes = lines.length > 0;
      const hasStar = lines.some(v => v.isOutboundPrimary);
      const hasProfile = Boolean(op.linesPerOrder) && Boolean(op.unitsPerLine);
      if (!hasVolumes && !op.linesPerOrder && !op.unitsPerLine) return 'empty';
      return (hasVolumes && hasStar && hasProfile) ? 'complete' : 'partial';
    }
    case 'orderProfile':
      // Legacy route — nav entry removed but status queries may still hit it.
      return 'na';
    case 'facility':
      return (m.facility && m.facility.totalSqft > 0) ? 'complete' : 'empty';
    case 'shifts':
      return (m.shifts && m.shifts.shiftsPerDay > 0) ? 'complete' : 'empty';
    case 'shiftPlanning': {
      const a = m.shiftAllocation;
      if (!a || !a.matrix) return 'empty';
      const anyNonZero = Object.values(a.matrix || {}).some(row =>
        Array.isArray(row) && row.some(v => Number(v) > 0));
      if (!anyNonZero) return 'empty';
      return 'complete';
    }
    case 'labor':
      return (m.laborLines && m.laborLines.length > 0) ? 'complete' : 'empty';
    case 'implementation': {
      // 2026-12-08: had no rule (fell to default 'empty' forever).
      const ph = m.implementationTimeline?.phases;
      return (Array.isArray(ph) && ph.length > 0) ? 'complete' : 'empty';
    }
    case 'flow':
      // OFP is auto-derived from labor lines — completeness mirrors labor.
      return (m.laborLines && m.laborLines.length > 0) ? 'complete' : 'empty';
    case 'equipment':
      return (m.equipmentLines && m.equipmentLines.length > 0) ? 'complete' : 'empty';
    case 'overhead':
      return (m.overheadLines && m.overheadLines.length > 0) ? 'complete' : 'empty';
    case 'vas':
      return (m.vasLines && m.vasLines.length > 0) ? 'complete' : 'empty';
    case 'startup': {
      // Start-Up / Capital: count any line with a nonzero cost. Blank rows
      // (auto-seeded placeholders with $0) don't count as "complete".
      const lines = m.startupLines || [];
      const hasReal = lines.some(l => (Number(l.one_time_cost) || 0) > 0 || (Number(l.amount) || 0) > 0);
      return hasReal ? 'complete' : (lines.length > 0 ? 'partial' : 'empty');
    }
    case 'financial':
      // NB: model writes `targetMargin` (see data-field="financial.targetMargin"
      // at line ~2106). Prior check read `targetMarginPct` — never true.
      return (m.financial && (m.financial.targetMargin || 0) > 0) ? 'complete' : 'empty';
    case 'pricingBuckets':
      return (m.pricingBuckets && m.pricingBuckets.length > 0) ? 'complete' : 'empty';
    case 'pricing':
      return (m.pricingBuckets && m.pricingBuckets.length > 0) ? 'complete' : 'empty';
    // Output / analysis sections are derived views — they have no "input"
    // to be complete. Return 'na' so the sidebar shows them as available,
    // not stuck empty. renderGroupedNav treats 'na' like 'complete' for
    // rollup purposes so the group counts aren't dragged down by views.
    case 'summary':
    case 'timeline':
    case 'scenarios':
    case 'whatif':
    case 'assumptions':
    case 'linked':
      return 'na';
    default:
      return 'empty';
  }
}

/**
 * Lightweight sidebar refresh — recomputes per-section completeness + group
 * rollups and mutates the existing DOM instead of re-rendering the whole nav.
 * Called from the field-change handler so that filling in a form flips the
 * check dot / group count immediately, without triggering a full section
 * re-render (which would blow away the user's focus and cursor position).
 */
function refreshNavCompletion() {
  // EVE8 — KPI strip lives in the same edit-cadence; debounce so per-
  // keystroke recalcs coalesce within 200ms.
  refreshHeaderKpis({ debounce: true });
  if (!rootEl) return;
  const grouped = _sectionsByGroup();
  for (const g of SECTION_GROUPS) {
    const sections = grouped.get(g.key) || [];
    if (!sections.length) continue;
    let completeCount = 0;
    let inputSectionCount = 0;
    // 2026-04-21 live-walkthrough fix: OUTPUT group has 4 sections (Summary/
    // Pricing/Timeline/Scenarios) but only one has status != 'na' (pricing).
    // Previous logic showed "1/1" which read as a bug — user expects 4/4 when
    // everything is rendered. Fix: count derived-view sections as complete,
    // use the total section count as the denominator so the chip reflects
    // what the user sees in the list.
    let totalComplete = 0;
    for (const s of sections) {
      const status = _sectionCompleteness(s.key);
      if (status !== 'na') inputSectionCount += 1;
      if (status === 'complete') completeCount += 1;
      if (status === 'complete' || status === 'na') totalComplete += 1;
      // Per-section check dot — 'na' renders as complete (derived views).
      const check = rootEl.querySelector(`#cm-check-${s.key}`);
      if (check) check.classList.toggle('complete', status === 'complete' || status === 'na');
    }
    // Group-level rollup dot + count
    const groupEl = rootEl.querySelector(`[data-nav-group="${g.key}"]`);
    if (!groupEl) continue;
    const groupDot = inputSectionCount === 0                   ? 'complete'
                   : completeCount === inputSectionCount       ? 'complete'
                   : completeCount > 0                         ? 'partial'
                   : 'empty';
    const dot = groupEl.querySelector('.hub-completion-dot');
    if (dot) {
      dot.classList.remove('hub-completion-dot--complete', 'hub-completion-dot--partial', 'hub-completion-dot--empty');
      dot.classList.add(`hub-completion-dot--${groupDot}`);
    }
    const count = groupEl.querySelector('.hub-nav-group__count');
    if (count) {
      // Denominator = total sections in the group (input + derived).
      // Numerator  = sections that are complete OR 'na' (derived views
      // always count as rendered so they don't drag the count down).
      count.textContent = `${totalComplete}/${sections.length}`;
    }
  }
}

function renderGroupedNav() {
  const grouped = _sectionsByGroup();
  return SECTION_GROUPS.map(g => {
    const sections = grouped.get(g.key) || [];
    if (!sections.length) return '';
    const collapsed = _collapsedNavGroups.has(g.key);
    // 2026-04-21 audit: previously dropped derived views ('na') from the
    // denominator so OUTPUT (1 input + 3 derived) read "1/1" — misleading
    // when the user counts 4 items in the list. Now show total/total with
    // derived views counting as complete so the chip matches what's visible.
    const inputSections = sections.filter(s => _sectionCompleteness(s.key) !== 'na');
    const completeCount = inputSections.filter(s => _sectionCompleteness(s.key) === 'complete').length;
    const hasInputs = inputSections.length > 0;
    const totalComplete = sections.filter(s => {
      const st = _sectionCompleteness(s.key);
      return st === 'complete' || st === 'na';
    }).length;
    const groupDot = !hasInputs                           ? 'complete'
                    : completeCount === inputSections.length ? 'complete'
                    : completeCount > 0                   ? 'partial'
                    : 'empty';
    const countLabel = `${totalComplete}/${sections.length}`;
    return `
      <div class="hub-nav-group${collapsed ? ' is-collapsed' : ''}" data-nav-group="${g.key}">
        <button type="button" class="hub-nav-group__header" data-nav-group-toggle="${g.key}" title="${g.description}">
          <span class="hub-nav-group__badge hub-nav-group__badge--${groupDot}">${SECTION_GROUPS.findIndex(x => x.key === g.key) + 1}</span>
          <span class="hub-nav-group__label">${g.label}</span>
          ${countLabel ? `<span class="hub-nav-group__count">${countLabel}</span>` : ''}
          <span class="hub-nav-group__caret">▾</span>
        </button>
        <div class="hub-nav-group__items">
          ${sections.map(s => {
            const done = _sectionCompleteness(s.key);
            // 'na' renders as complete (green dot) — these are derived views
            const renderAsComplete = done === 'complete' || done === 'na';
            return `
              <div class="cm-nav-item${s.key === activeSection ? ' active' : ''}" data-tc-section="${s.key}">
                <span class="cm-nav-check${renderAsComplete ? ' complete' : ''}" id="cm-check-${s.key}"></span>
                <span class="cm-nav-label">${s.label}</span>
              </div>`;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

/**
 * Deal at a glance (2026-12-08, CEO demo) — the first thing the Deal station
 * shows: one plain-English sentence plus five headline tiles, each a link to
 * the station that owns the number. Read-only; every figure comes from the
 * same computeAll() bag the rail and Summary use, so nothing here can drift.
 */
function renderDealGlance() {
  let c;
  try { c = computeAll(_computeCtx()); } catch (_) { return ''; }
  if (!c || !c.summary || !(Number(c.summary.totalCost) > 0)) return '';
  const pd = model.projectDetails || {};
  const p1 = (c.projections && c.projections[0]) || {};
  const m = c.metrics || {};
  const term = Number(pd.contractTerm) || 5;
  const mkt = marketLabel((refData?.markets || []).find(x => (x.market_id || x.id) === pd.market)) || '';
  const sf = Number(model.linkedWscFacts?.totalSf) || Number(model.facility?.totalSqft) || 0;
  const cubeBacked = Number(model.linkedWscFacts?.totalSf) > 0;
  const orders = Number(p1.orders || c.orders) || 0;
  const uom = String(c.outboundUomLabel || 'order').toLowerCase();
  const fte = Number(c.summary.totalFtes) || 0;
  const rev = Number(p1.revenue) || 0;
  const tcv = Number(m.contractValue) || 0;
  const tgt = Number(model.financial?.targetMargin);
  const gm5 = Number(m.grossMarginPct);
  const big = (v) => v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : String(Math.round(v));
  const env = String(pd.storageEnvironment || '').toLowerCase();
  const vert = ({ ecommerce: 'e-commerce', retail: 'retail', cpg: 'CPG', industrial: 'industrial', healthcare: 'healthcare', automotive: 'automotive', 'food & beverage': 'food & beverage' })[String(pd.vertical || '').toLowerCase()] || String(pd.vertical || '').toLowerCase();
  const what = [sf ? big(sf) + ' SF' : '', env, vert].filter(Boolean).join(' ');
  const story = `A ${escapeHtml(what || 'distribution')} operation${mkt ? ' in ' + escapeHtml(mkt) : ''}, shipping ${big(orders)} ${escapeHtml(uom)}s a year with ${fte.toFixed(0)} people on a ${term}-year contract.`;
  const tile = (sec, label, value, sub) => `
      <button type="button" class="cm-glance__tile" data-tc-section="${sec}" title="Open ${escapeAttr(label)}">
        <span class="cm-glance__lb">${label}</span>
        <span class="cm-glance__v">${value}</span>
        <span class="cm-glance__s">${sub}</span>
      </button>`;
  return `
    <div class="cm-glance">
      <div class="cm-glance__top">
        <div class="cm-glance__head">
          <div class="cm-glance__kicker">Deal at a glance</div>
          <div class="cm-glance__title">${escapeHtml(pd.clientName || pd.name || 'This deal')}${mkt ? ` <span>· ${escapeHtml(mkt)}</span>` : ''}</div>
          <div class="cm-glance__story">${story}</div>
        </div>
        ${Number.isFinite(tgt) && tgt > 0 ? `<div class="cm-glance__badge"><span>Priced at</span><b>${tgt.toFixed(1)}%</b><span>target margin${Number.isFinite(gm5) ? ' · 5-yr GM ' + gm5.toFixed(1) + '%' : ''}</span></div>` : ''}
      </div>
      <div class="cm-glance__tiles">
        ${tile('volumes', 'Annual volume', big(orders), escapeHtml(uom) + 's / year')}
        ${tile('facility', 'Facility', sf ? big(sf) + ' SF' : '—', cubeBacked ? 'sized in CUBE' : 'estimate')}
        ${tile('labor', 'Headcount', fte.toFixed(0) + ' FTE', 'direct + indirect')}
        ${tile('summary', 'Year 1 revenue', calc.formatCurrency(rev, { compact: true }), 'cost ' + calc.formatCurrency(Number(p1.totalCost) || 0, { compact: true }))}
        ${tile('summary', 'Contract value', calc.formatCurrency(tcv, { compact: true }), term + '-year total revenue')}
      </div>
    </div>`;
}

function renderSetup() {
  const pd = model.projectDetails;
  const markets = (refData.markets && refData.markets.length > 0) ? refData.markets : DEMO_MARKETS_FALLBACK;

  return `
    ${renderDealGlance()}
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Project Setup</div>
        <div class="cm-section-desc">Define the project basics — client, market, storage environment, industry vertical, and contract term.</div>
      </div>
    </div>

    <div class="hub-card">
    <div class="cm-narrow-form u-m0">
      <div class="hub-field hub-field--full">
        <label class="hub-field__label">Project Name</label>
        <input class="hub-input" id="cm-name" value="${escapeAttr(pd.name || '')}" placeholder="e.g., Acme Ecommerce Fulfillment" data-field="projectDetails.name" />
      </div>

      <div class="hub-field">
        <label class="hub-field__label">Client Name</label>
        <input class="hub-input" id="cm-client" value="${escapeAttr(pd.clientName || '')}" placeholder="Client name" data-field="projectDetails.clientName" />
      </div>
      <div class="hub-field">
        <label class="hub-field__label">Market</label>
        <select class="hub-input" id="cm-market" data-field="projectDetails.market">
          <option value="">Select market...</option>
          ${markets.map(m => {
            const id = m.market_id || m.id;
            const label = marketLabel(m);
            return `<option value="${id}"${id === pd.market ? ' selected' : ''}>${label}</option>`;
          }).join('')}
        </select>
        <div class="hub-field__hint">Drives city / state and facility rate lookup.</div>
      </div>

      <div class="hub-field">
        <label class="hub-field__label">Storage Environment</label>
        <select class="hub-input" id="cm-env-storage" data-field="projectDetails.storageEnvironment">
          <option value="">Select storage...</option>
          ${(() => {
            const options = [
              { label: 'Ambient', value: 'ambient' },
              { label: 'Refrigerated', value: 'refrigerated' },
              { label: 'Freezer', value: 'freezer' },
              { label: 'Temperature Controlled', value: 'temperature_controlled' },
            ];
            // R12 — fall back to legacy `environment` field if it happens to
            // hold a storage value (e.g. saved as 'ambient' before the split).
            const cur = String(pd.storageEnvironment || _legacyEnvToStorage(pd.environment) || '').toLowerCase().trim();
            return options.map(o =>
              `<option value="${o.value}"${cur === o.value.toLowerCase() ? ' selected' : ''}>${o.label}</option>`
            ).join('');
          })()}
        </select>
        <div class="hub-field__hint">Climate / facility classification.</div>
      </div>

      <div class="hub-field">
        <label class="hub-field__label">Industry Vertical</label>
        <select class="hub-input" id="cm-env-vertical" data-field="projectDetails.vertical">
          <option value="">Select vertical...</option>
          ${(() => {
            const options = [
              { label: 'Ecommerce', value: 'ecommerce' },
              { label: 'Retail', value: 'retail' },
              { label: 'Food & Beverage', value: 'food_beverage' },
              { label: 'Industrial', value: 'industrial' },
              { label: 'Pharmaceutical', value: 'pharmaceutical' },
              { label: 'Automotive', value: 'automotive' },
              { label: 'Consumer Goods', value: 'consumer_goods' },
              { label: 'Other', value: 'other' },
            ];
            // R12 — fall back to legacy `environment` field if it holds a
            // vertical value (e.g. saved as 'retail' before the split).
            const cur = String(pd.vertical || _legacyEnvToVertical(pd.environment) || '').toLowerCase().trim();
            return options.map(o =>
              `<option value="${o.value}"${cur === o.value.toLowerCase() ? ' selected' : ''}>${o.label}</option>`
            ).join('');
          })()}
        </select>
        <div class="hub-field__hint">Customer-side industry — drives planning-ratios.</div>
      </div>
      <div class="hub-field">
        <label class="hub-field__label">City, State</label>
        <input class="hub-input" id="cm-location-display" value="${deriveLocationString(pd.market, markets) || pd.facilityLocation || ''}" placeholder="—" readonly style="background:var(--ies-gray-50);color:var(--ies-gray-500);" />
        <div class="hub-field__hint">Derived from selected market.</div>
      </div>

      <div class="hub-field">
        <label class="hub-field__label">Contract Term (Years)</label>
        <input class="hub-input" type="number" id="cm-term" value="${pd.contractTerm || 5}" min="1" max="20" step="1" data-field="projectDetails.contractTerm" data-type="number" data-field-commit="change" />
      </div>
      <div class="hub-field">
        <label class="hub-field__label">Link to Deal</label>
        <select class="hub-input" id="cm-deal" data-field="projectDetails.dealId">
          <option value="">— No linked deal —</option>
          ${savedDeals.map(d => {
            const label = d.deal_name + (d.client_name ? ` (${d.client_name})` : '');
            return `<option value="${d.id}"${d.id === pd.dealId ? ' selected' : ''}>${label}</option>`;
          }).join('')}
        </select>
        <div class="hub-field__hint">Optional. Links this cost model to a Deal Manager opportunity.</div>
      </div>
    </div>
    </div>

    <!-- CM-SET-2 — Reference Data Status (HIDDEN 2026-04-26 EVE7 — admin/devops surface,
         not a user-oriented feature. Targets are partly aspirational and Labor/Equipment/MOST
         counts don't reconcile against the seeder. Re-enable + revise targets in CM-REF-1 if
         we ever want this back. To restore: flip the false-gated wrapper around this card from false to true. -->
    ${false ? `
    <div class="hub-card" style="margin-top:24px;padding:16px;border-left:3px solid var(--ies-blue);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-400);">Reference Data Status</div>
          <div style="font-size:12px;color:var(--ies-gray-500);margin-top:2px;">Counts of master data loaded from Supabase. The model can run on fallback defaults when these are empty, but seeded references unlock per-market facility / utility / labor rates and the equipment / overhead catalogs.</div>
        </div>
        <button class="hub-btn hub-btn-secondary hub-btn-sm" data-cm-action="seed-default-refdata"
                title="Push the built-in industry defaults to Supabase: 20 markets, ~80 labor rate rows, 33 equipment catalog rows, 20 facility rate rows, 6 overhead categories. Existing rows are NOT overwritten — this only fills gaps. Idempotent.">${icon('bolt')} Seed Defaults</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:12px;font-size:12px;">
        ${(() => {
          const cats = [
            ['Markets', refData.markets?.length || 0, 20],
            ['Labor rates', refData.laborRates?.length || 0, 60],
            ['Equipment catalog', refData.equipment?.length || 0, 33],
            ['Facility rates', refData.facilityRates?.length || 0, 20],
            ['Utility rates', refData.utilityRates?.length || 0, 20],
            ['Overhead rates', refData.overheadRates?.length || 0, 6],
            ['MOST templates', refData.mostTemplates?.length || 0, 30],
            ['Allowance profiles', refData.allowanceProfiles?.length || 0, 8],
          ];
          return cats.map(([label, count, target]) => {
            const pct = Math.min(100, Math.round((count / target) * 100));
            const ok = count >= target * 0.8;
            const empty = count === 0;
            const color = empty ? '#dc2626' : ok ? '#10b981' : '#d97706';
            return `
              <div style="border:1px solid var(--ies-gray-200);border-radius:6px;padding:8px 10px;">
                <div style="font-weight:700;color:${color};">${count}<span style="color:var(--ies-gray-400);font-weight:500;font-size:11px;"> / ${target} target</span></div>
                <div class="u-muted">${label}</div>
                <div style="height:3px;background:var(--ies-gray-100);border-radius:2px;margin-top:4px;overflow:hidden;">
                  <div style="height:100%;width:${pct}%;background:${color};"></div>
                </div>
              </div>
            `;
          }).join('');
        })()}
      </div>
    </div>
    ` : ''}

    ${renderHouseGuidanceChip()}
  `;
}

/**
 * House guidance chip (2026-07-13, Brock UX callout) — the COMPACT Setup
 * presence of corporate guidance. The full table moved to the Assumptions
 * section (its governance home, next to the heuristics register); Setup
 * keeps only the pin status + drift alarm, because that's all a deal's
 * front page needs: "was this deal priced against current corporate
 * guidance, and if not, do I care?"
 */
function renderHouseGuidanceChip() {
  const live = refData?.pricingAssumptions || [];
  const pinned = model.houseAssumptions;
  if (!pinned && live.length === 0) return '';

  if (!pinned) {
    return `
    <div class="cm-card" style="margin-top:16px;padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <span style="font-weight:700;color:var(--ies-blue);font-size:12.5px;">${icon('bank')} House guidance</span>
      <span style="font-size:12px;color:var(--ies-gray-500);">Corporate inflation guidance will be <b>pinned to this deal on first save</b> — later corporate updates never reprice it.</span>
    </div>`;
  }

  const drift = calc.houseAssumptionsDrift(pinned, live);
  return `
    <div class="cm-card" style="margin-top:16px;padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <span style="font-weight:700;color:var(--ies-blue);font-size:12.5px;white-space:nowrap;">${icon('bank')} House guidance</span>
      <span style="font-size:12px;color:var(--ies-gray-600);">pinned <b>${escapeHtml(pinned.pinnedAt || '')}</b></span>
      ${drift.anyDrift
        ? `<span style="font-size:12px;color:var(--c-warn-strong);font-weight:700;">⚠ corporate guidance has changed since this deal was pinned</span>
           <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="adopt-house-guidance" title="Re-pin this deal to today's corporate guidance. Your escalation inputs are not changed.">Adopt current</button>`
        : `<span style="font-size:12px;color:#10b981;font-weight:700;">✓ matches current corporate guidance</span>`}
      <button class="hub-btn hub-btn-secondary hub-btn-sm" data-tc-section="assumptions" style="margin-left:auto;" title="Full guidance table — Assumptions section">View guidance table →</button>
    </div>`;
}

/**
 * House Assumptions table (2026-06-12; relocated + clarity pass 2026-07-13
 * per Brock) — the corporate pricing_assumptions guidance PINNED to this
 * project, now living in the Assumptions section beside the heuristics
 * register. Pinned at model creation (new models also seed their two
 * escalation defaults from it) or first save (legacy models). Later
 * guidance changes show as drift; pinned values stay intact unless the
 * analyst explicitly adopts.
 */
function renderHouseAssumptionsCard() {
  const live = refData?.pricingAssumptions || [];
  const pinned = model.houseAssumptions;
  if (!pinned && live.length === 0) return '';

  if (!pinned) {
    return `
    <div class="cm-card" style="margin-top:20px;padding:14px 16px;">
      <div style="font-weight:700;color:var(--ies-blue);font-size:13px;">${icon('bank')} House assumptions — corporate inflation guidance</div>
      <div style="font-size:12px;color:var(--ies-gray-500);margin-top:6px;">
        Current corporate guidance will be <b>pinned to this deal on first save</b> —
        after that, later guidance changes never alter this deal's assumptions.
      </div>
    </div>`;
  }

  // ── Row clarity (Brock 2026-07-13): raw scope/metric pairs read as data-
  // base rows. Humanize each combination, group Labor vs Capital, and badge
  // the ONLY four rows the model actually consumes (Y1 escalation seeds —
  // same predicates as calc.houseGuidanceSeeds; W3 added Facility + MHE).
  const rowLabel = (r) => {
    const key = `${r.scope}|${r.scope_key || ''}|${r.metric}`;
    const KNOWN = {
      'labor_category|hourly|wage': 'Hourly wages',
      'labor_category|salary|wage': 'Salaried wages',
      'labor_category|hourly|benefits': 'Benefits load — hourly',
      'labor_category|salary|benefits': 'Benefits load — salaried',
      'global||wage': 'All wages (global)',
      'global||capex': 'All capital equipment (global)',
      'equipment_category|Racking|capex': 'Racking & storage media',
      'equipment_category|Conveyor|capex': 'Conveyor & sortation',
      'equipment_category|Systems|capex': 'Systems & IT hardware',
      'equipment_category|Facility|capex': 'Facility construction',
      'equipment_category|MHE|capex': 'Mobile equipment (MHE)',
    };
    return KNOWN[key] || [r.scope, r.scope_key, r.metric].filter(Boolean).join(' · ');
  };
  const isLaborRow = (r) => r.scope === 'labor_category' || r.metric === 'wage' || r.metric === 'benefits';
  const seedBadge = (r) => {
    if (r.scope === 'labor_category' && r.metric === 'wage' && r.scope_key === 'hourly') {
      return `<span class="cm-house-seed" title="This row's Y1 value seeded this deal's Labor Escalation default at creation. The other rows are reference only — they don't feed the engine.">→ seeds Labor Escalation</span>`;
    }
    if (r.scope === 'global' && r.metric === 'capex') {
      return `<span class="cm-house-seed" title="This row's Y1 value seeded this deal's Cost Escalation default at creation.">→ seeds Cost Escalation</span>`;
    }
    // W3 (2026-07-13, Brock ruling): per-category guidance now seeds the
    // engine's facility/equipment escalation seams on new models.
    if (r.scope === 'equipment_category' && r.metric === 'capex' && r.scope_key === 'Facility') {
      return `<span class="cm-house-seed" title="This row's Y1 value seeded this deal's Facility Escalation default at creation (engine seam facilityEscPct).">→ seeds Facility Escalation</span>`;
    }
    if (r.scope === 'equipment_category' && r.metric === 'capex' && r.scope_key === 'MHE') {
      return `<span class="cm-house-seed" title="This row's Y1 value seeded this deal's Equipment Escalation default at creation (MHE stands in for the equipment fleet — the engine has one equipment escalation; remaining rows are reference only).">→ seeds Equipment Escalation</span>`;
    }
    return '';
  };
  // Signed percentages read as CHANGES at a glance; bare "3.00" reads as a
  // mystery number. −1.0% deflation now looks like what it is.
  const fmtPct = (v) => !Number.isFinite(v) ? '—'
    : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%';

  const drift = calc.houseAssumptionsDrift(pinned, live);
  // 2026-07-14 (Brock feature): the pinned table is editable PER-DEAL. Edits
  // land on model.houseAssumptions only — never the corporate
  // pricing_assumptions table. Wiring lives in the assumptions section
  // handler ([data-house-input]); badged rows' Yr-1 edits sync the matching
  // engine escalation input (the badge says "seeds X", so editing moves X).
  const renderRow = (r) => {
    const rowKey = `${r.scope}|${r.scope_key || ''}|${r.metric}`;
    const cells = [1, 2, 3, 4, 5].map(i => {
      const v = Number(r[`year_${i}_pct`]);
      const cv = r.current ? Number(r.current[`year_${i}_pct`]) : NaN;
      const cellChanged = r.changed && Number.isFinite(cv) && cv !== v;
      return `<td class="hub-num"${cellChanged ? ` title="current corporate guidance: ${fmtPct(cv)}"` : ''}>`
        + `<input type="number" step="0.1" class="cm-house-input${cellChanged ? ' cm-house-input--drift' : ''}"`
        + ` data-house-input data-house-row="${escapeAttr(rowKey)}" data-house-year="${i}"`
        + ` value="${Number.isFinite(v) ? v : ''}" aria-label="Year ${i} %" />`
        + `</td>`;
    }).join('');
    return `
      <tr${r.changed ? ' style="background:rgba(217,119,6,0.05);"' : ''}>
        <td><span style="font-weight:600;">${escapeHtml(rowLabel(r))}</span>${seedBadge(r)}</td>
        ${cells}
        <td style="font-size:11px;color:var(--ies-gray-500);white-space:normal;">${escapeHtml(r.notes || '')}</td>
      </tr>`;
  };
  const groupHeader = (label) => `
      <tr><td colspan="7" style="padding:10px 8px 4px;font-size:10px;font-weight:700;letter-spacing:.07em;color:var(--ies-gray-400);border-bottom:none;">${label}</td></tr>`;
  const laborRows = drift.rows.filter(isLaborRow);
  const capitalRows = drift.rows.filter(r => !isLaborRow(r));
  const body =
    (laborRows.length ? groupHeader('LABOR — WAGES &amp; BENEFITS') + laborRows.map(renderRow).join('') : '')
    + (capitalRows.length ? groupHeader('CAPITAL — EQUIPMENT &amp; CONSTRUCTION') + capitalRows.map(renderRow).join('') : '');

  return `
    <div class="cm-card" style="margin-top:20px;padding:14px 16px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
        <div style="max-width:720px;">
          <div style="font-weight:700;color:var(--ies-blue);font-size:13px;">${icon('bank')} House assumptions — corporate inflation guidance</div>
          <div style="font-size:12px;color:var(--ies-gray-600);margin-top:4px;line-height:1.5;">
            How much corporate expects wages, benefits, and capital costs to rise <b>each contract year</b>
            (year-over-year %). Pinned to this deal <b>${escapeHtml(pinned.pinnedAt || '')}</b>, so later corporate
            updates never silently reprice it.
            Values are <b>editable per-deal</b> — edits stay on this deal and never touch the corporate table.
            ${drift.anyDrift
              ? '<span style="color:var(--c-warn-strong);font-weight:700;">⚠ This deal\'s pinned guidance differs from current corporate guidance (corporate update or deal-specific edit) — differing cells are highlighted; hover for the corporate value.</span>'
              : '<span style="color:#10b981;font-weight:700;">✓ Matches current corporate guidance.</span>'}
            ${model.financial?.useEscalationSchedules === true
              ? '<span class="cm-house-seed" style="background:#ecfdf5;color:#047857;" title="Projections compound this table\'s Y1–Y5 rates per category (year k rate applies moving into year k+1; contracts past Yr 5 reuse the Yr-5 rate). A What-If escalation slider or a heuristic override switches that category back to a flat rate for the preview.">Y1–Y5 SCHEDULE ACTIVE</span>'
              : '<span class="cm-house-seed" style="background:var(--ies-gray-100);color:var(--ies-gray-500);" title="Projections compound the four flat escalation knobs; the Y2–Y5 columns here are reference only until you adopt the schedule.">FLAT Y1 ONLY — Y2–Y5 reference</span>'}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end;flex:none;">
          ${drift.anyDrift ? `<button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="adopt-house-guidance" title="Re-pin this deal to today's corporate guidance — overwrites any deal-specific edits in this table. Your escalation inputs are not changed.">Adopt current guidance</button>` : ''}
          <button class="hub-btn hub-btn-sm ${model.financial?.useEscalationSchedules === true ? 'hub-btn--ghost' : 'hub-btn-primary'}" data-action="toggle-esc-schedule"
                  title="${model.financial?.useEscalationSchedules === true
                    ? 'Switch projections back to the four flat Y1 escalation knobs (this table becomes reference only).'
                    : 'Make projections compound this table\'s Y1–Y5 rates per category instead of the flat Y1 knobs. Reprices out-years only; Year 1 is unchanged by construction.'}">
            ${model.financial?.useEscalationSchedules === true ? 'Use flat rates' : 'Adopt Y1–Y5 schedule'}</button>
        </div>
      </div>
      <div class="cm-table-scroll" style="margin-top:10px;">
        <table class="hub-datatable hub-datatable--dense" style="width:100%;font-size:12px;">
          <thead>
            <tr>
              <th class="u-left" rowspan="2" style="vertical-align:bottom;">Cost category</th>
              <th colspan="5" style="text-align:center;border-bottom:none;padding-bottom:0;font-size:10px;color:var(--ies-gray-400);">EXPECTED YEAR-OVER-YEAR INCREASE</th>
              <th class="u-left" rowspan="2" style="vertical-align:bottom;">Corporate rationale</th>
            </tr>
            <tr>
              <th class="hub-num">Yr 1</th><th class="hub-num">Yr 2</th><th class="hub-num">Yr 3</th><th class="hub-num">Yr 4</th><th class="hub-num">Yr 5</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      <div style="font-size:11px;color:var(--ies-gray-400);margin-top:8px;line-height:1.5;">
        Only the four badged rows feed the model. Editing a badged row's <b>Yr-1</b> value also updates the
        matching escalation input (Labor / Cost / Facility / Equipment — the same knobs as Financial + What-If).
        Every other row/year is deal-level reference for out-year pricing reviews.
      </div>
      <style>.cm-house-seed{display:inline-block;margin-left:8px;font-size:9.5px;font-weight:700;letter-spacing:.03em;background:var(--c-info-soft,#eff6ff);color:var(--c-info-ink,#1d4ed8);border-radius:99px;padding:1.5px 8px;white-space:nowrap;}
      .cm-house-input{width:60px;text-align:right;font-size:12px;padding:2px 6px;border:1px solid var(--ies-gray-200);border-radius:6px;background:transparent;}
      .cm-house-input:focus{border-color:var(--ies-blue);outline:none;background:#fff;}
      .cm-house-input--drift{color:var(--c-warn-strong);font-weight:700;border-color:var(--c-warn-strong);}</style>
    </div>`;
}

// ============================================================
// SECTION 2: VOLUMES
// ============================================================

// Brock 2026-04-21 pm: Volumes + Order Profile combined into a single
// "Volumes & Profile" page (both describe demand — how much + what shape).
function renderVolumes() {
  // ─── Phase 2.3 (volumes-as-nucleus, 2026-04-29) ───
  // Multi-channel aware. Tab strip when channels.length > 1; nucleus cards
  // edit the active channel. Aggregate KPI strip across all (non-reverse)
  // outbound channels. Derived Volumes table is per-channel (matches the
  // edited card stack). Override path lands per-channel.
  if (!Array.isArray(model.channels) || model.channels.length === 0) {
    api.backfillChannelsFromLegacy(model);
  }
  const channels = model.channels;

  // Phase 2.5 — Reverse-logistics auto-derive.
  // Channels with primary.activity === 'returns' and autoDerived !== false
  // recompute primary.value as Σ outbound × returns% on each render.
  channels.forEach(rc => {
    if (!rc || !rc.primary) return;
    if (rc.primary.activity !== 'returns') return;
    if (rc.primary.autoDerived === false) return;
    rc.primary.autoDerived = true; // ensure flag is set when activity === 'returns'
    const totalReturnsUnits = channelCalc.getTotalReturns(model, 'units');
    const targetUom = rc.primary.uom || 'units';
    rc.primary.value = Math.round(channelCalc.convertUom(totalReturnsUnits, 'units', targetUom, rc.conversions) || 0);
  });

  // Resolve active channel — fallback to channels[0] if state stale
  if (!_activeChannelKey || !channels.find(c => c.key === _activeChannelKey)) {
    _activeChannelKey = channels[0].key;
  }
  const activeIdx = channels.findIndex(c => c.key === _activeChannelKey);
  const ch = channels[activeIdx];
  const isMultiChannel = channels.length > 1;

  const conv = ch.conversions || {};
  const ass = ch.assumptions || {};
  const primary = ch.primary || { value: 0, uom: 'units', activity: 'outbound', source: 'manual' };
  const opDays = (model.facility && Number(model.facility.opDaysPerYear)) || 250;

  const fmtN = (n) => {
    n = Number(n) || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return Math.round(n).toLocaleString();
  };
  const fmtFull = (n) => Math.round(Number(n) || 0).toLocaleString();

  // KPI strip: aggregate across all outbound channels (excludes reverse)
  const kpiUnits  = isMultiChannel ? channelCalc.getAnnualVolume(model, 'units')  : channelCalc.getChannelPrimaryIn(ch, 'units');
  const kpiCases  = isMultiChannel ? channelCalc.getAnnualVolume(model, 'cases')  : channelCalc.getChannelDerived(model, ch, 'cases').value;
  const kpiPallets = isMultiChannel ? channelCalc.getAnnualVolume(model, 'pallets') : channelCalc.getChannelDerived(model, ch, 'pallets').value;
  const kpiOrders = isMultiChannel ? channelCalc.getAnnualVolume(model, 'orders') : channelCalc.getChannelDerived(model, ch, 'orders').value;
  const kpiDaily  = (kpiUnits > 0 && opDays > 0) ? kpiUnits / opDays : 0;

  // Derived volumes via Phase 1 accessors (active channel only)
  const dCases   = channelCalc.getChannelDerived(model, ch, 'cases');
  const dPallets = channelCalc.getChannelDerived(model, ch, 'pallets');
  const dOrders  = channelCalc.getChannelDerived(model, ch, 'orders');
  const dLines   = channelCalc.getChannelDerived(model, ch, 'lines');
  const dDaily   = channelCalc.getChannelDerived(model, ch, 'dailyAvg');
  const dPeak    = channelCalc.getChannelDerived(model, ch, 'peakDay');
  const dReturns = channelCalc.getChannelDerived(model, ch, 'returns');
  const dInbound = channelCalc.getChannelDerived(model, ch, 'inbound');
  const annualUnits = channelCalc.getChannelPrimaryIn(ch, 'units');

  const derivedRows = [
    { key: 'cases',    label: 'Annual cases',    formula: `${fmtFull(annualUnits)} ÷ ${conv.unitsPerCase || 12} units/case`, d: dCases },
    { key: 'pallets',  label: 'Annual pallets',  formula: `${fmtFull(channelCalc.getChannelPrimaryIn(ch, 'cases'))} ÷ ${conv.casesPerPallet || 40} cases/pallet`, d: dPallets },
    { key: 'orders',   label: 'Annual orders',   formula: `${fmtFull(annualUnits)} ÷ (${conv.linesPerOrder || 2} × ${conv.unitsPerLine || 5}) units/order`, d: dOrders },
    { key: 'lines',    label: 'Annual lines',    formula: `${fmtFull(channelCalc.getChannelPrimaryIn(ch, 'orders'))} × ${conv.linesPerOrder || 2} lines/order`, d: dLines },
    { key: 'dailyAvg', label: 'Daily average (units)', formula: `${fmtFull(annualUnits)} ÷ ${opDays} working days`, d: dDaily },
    { key: 'peakDay',  label: 'Peak day (units)',      formula: `${fmtFull(dDaily.value)} × ${(ass.peakSurgeFactor || 1.5)}× surge`, d: dPeak },
    { key: 'returns',  label: 'Annual returns (units)', formula: `${fmtFull(annualUnits)} × ${(ass.returnsPercent || 0)}% returns rate`, d: dReturns },
    { key: 'inbound',  label: 'Annual inbound (units)', formula: `${fmtFull(annualUnits)} × ${(ass.inboundOutboundRatio || 1)} IB:OB ratio`, d: dInbound },
  ];

  const sourceBadge = primary.source === 'wsc'    ? 'WSC'
                    : primary.source === 'netopt' ? 'NetOpt'
                    : 'Manual entry';

  // Channel tab strip (multi-channel only) + mix bar
  const channelMix = isMultiChannel ? channelCalc.getChannelMix(model) : null;

  // Phase 2.4 — Mix mode + visual mix bar
  const mix = model.channelMix || (model.channelMix = { mode: 'byVolume' });
  const isByMix = isMultiChannel && mix.mode === 'byMix';
  let mixBarHtml = '';
  if (isMultiChannel) {
    const segs = (channelMix || []).filter(m => m.pct > 0);
    const grandUnits = segs.reduce((s, m) => s + (m.annualUnits || 0), 0);
    mixBarHtml = `
      <div class="cm-vol-mix-card mb-3">
        <div class="cm-vol-mix-card__head">
          <div class="cm-vol-mix-card__total">
            <span class="hub-field__label u-m0">Total annual volume</span>
            <span class="cm-vol-mix-card__total-val">${fmtN(grandUnits)} units</span>
          </div>
          <div class="cm-vol-mix-card__modes" role="tablist" aria-label="Mix mode">
            <button class="cm-vol-mix-card__mode${!isByMix ? ' cm-vol-mix-card__mode--active' : ''}"
                    data-cm-action="vol-mix-mode" data-mode="byVolume"
                    title="Per-channel primaries are inputs; mix % is computed">By volume</button>
            <button class="cm-vol-mix-card__mode${isByMix ? ' cm-vol-mix-card__mode--active' : ''}"
                    data-cm-action="vol-mix-mode" data-mode="byMix"
                    title="Total + per-channel mix % are inputs; primaries auto-derive">By mix</button>
          </div>
        </div>
        <div class="cm-vol-mix-bar">
          ${(channelMix || []).filter(m => {
            const c2 = channels.find(c => c.key === m.channelKey);
            return !c2 || c2.archetypeId !== 'reverse';
          }).map(m => {
            const ch2 = channels.find(c => c.key === m.channelKey);
            const isActive = m.channelKey === _activeChannelKey;
            const color = (ch2 && ch2.color) || '#888';
            return `<div class="cm-vol-mix-bar__seg${isActive ? ' cm-vol-mix-bar__seg--active' : ''}" style="background:${color};width:${m.pct}%;" title="${ch2?.name || m.channelKey}: ${m.pct.toFixed(1)}%"></div>`;
          }).join('')}
        </div>
        ${(() => {
          // 2026-04-30 — surface reverse-channel volume as a separate
          // indicator below the mix bar. Reverse is intentionally excluded
          // from the mix bar (its units are returns from outbound channels,
          // so including them would double-count). But the channel tab
          // strip below DOES show Reverse, creating a visual gap where
          // viewers expect a 3rd segment. This pill closes the gap.
          // 2026-04-30 (G8c) — getChannelMix() returns OUTBOUND channels only
          // (Reverse is filtered upstream by getOutboundChannels). Read the
          // Reverse channel directly from the full channels[] list, then
          // size its volume by hand from primary value × UOM conversion.
          const revCh = (channels || []).find(c =>
            !c.isHidden && (c.archetypeId === 'reverse' || (c.primary && c.primary.activity === 'returns')));
          if (!revCh) return '';
          // Pull units count for the pill via the same accessor lineage uses.
          let revUnits = 0;
          try {
            revUnits = channelCalc.getChannelPrimaryIn(revCh, 'units') || 0;
          } catch (_) {
            revUnits = Number(revCh.primary?.value) || 0;
          }
          const color = revCh.color || '#dc2626';
          return `
            <div class="cm-vol-mix-card__reverse-pill" title="Reverse logistics auto-derives from outbound channels' returns. Not shown in the mix bar to avoid double-counting (these are the same units flowing back from outbound).">
              <span class="cm-vol-mix-card__reverse-dot" style="background:${color};"></span>
              <span class="cm-vol-mix-card__reverse-label">Reverse: ${fmtN(revUnits)} units</span>
              <span class="cm-vol-mix-card__reverse-meta">auto-derived from outbound × returns%</span>
            </div>
          `;
        })()}
        ${isByMix ? `
          <div class="cm-vol-mix-allocs">
            <div class="cm-vol-mix-allocs__total">
              <label class="hub-field__label u-m0">Total volume</label>
              <input class="hub-input" type="number" value="${Number(mix.totalVolume) || grandUnits}" min="0" step="1000"
                     data-cm-action="vol-mix-total-edit" style="max-width:160px;text-align:right;font-variant-numeric:tabular-nums;font-weight:600;" />
              <select class="hub-input" data-cm-action="vol-mix-uom-edit" style="max-width:90px;">
                ${['units', 'cases', 'pallets', 'orders', 'lines'].map(u =>
                  `<option value="${u}"${(mix.totalUom || 'units') === u ? ' selected' : ''}>${u}</option>`
                ).join('')}
              </select>
            </div>
            <div class="cm-vol-mix-allocs__rows">
              ${channels.filter(c => c.primary?.activity !== 'returns').map(c2 => {
                const allocs = Array.isArray(mix.allocations) ? mix.allocations : [];
                const allocPct = (allocs.find(a => a.channelKey === c2.key) || {}).pct;
                const fallbackPct = (channelMix || []).find(m => m.channelKey === c2.key)?.pct || 0;
                return `
                  <div class="cm-vol-mix-allocs__row">
                    ${c2.color ? `<span class="cm-vol-tab__dot" style="background:${c2.color};"></span>` : '<span style="width:8px;"></span>'}
                    <span class="cm-vol-mix-allocs__name">${c2.name}</span>
                    <input class="hub-input cm-vol-num" type="number"
                           value="${Number.isFinite(allocPct) ? allocPct : fallbackPct.toFixed(1)}"
                           min="0" max="100" step="0.1"
                           data-cm-action="vol-mix-pct-edit" data-key="${c2.key}"
                           style="max-width:80px;" />
                    <span class="cm-vol-row__suffix">%</span>
                  </div>`;
              }).join('')}
            </div>
            ${(() => {
              // S7 (2026-07-28) — sum-to-100% guard. Allocations totaling 90%
              // silently produced primaries summing to 90% of the entered
              // total. Surface the drift + offer one-click proportional fix.
              const chk = channelCalc.checkMixAllocations(model);
              if (chk.valid) return `<div class="cm-vol-mix-allocs__sum cm-vol-mix-allocs__sum--good">Σ ${chk.sum.toFixed(1)}% ✓</div>`;
              return `
                <div class="cm-vol-mix-allocs__sum cm-vol-mix-allocs__sum--bad">
                  <span>Σ ${chk.sum.toFixed(1)}% — allocations must total 100% (${chk.driftPp > 0 ? '+' : ''}${chk.driftPp.toFixed(1)}pp). Channel volumes currently sum to ${chk.sum.toFixed(1)}% of the total you entered.</span>
                  <button class="hub-btn hub-btn-secondary hub-btn-sm" data-cm-action="vol-mix-normalize" title="Proportionally rescale every allocation so they total exactly 100%">Normalize to 100%</button>
                </div>`;
            })()}
          </div>` : ''
        }
      </div>`;
  }

  // Phase 5 close-out (2026-04-29): Add/Manage buttons must render even on
  // single-channel models, otherwise users have no entry point to the
  // multi-channel feature (chicken-and-egg — pre-fix, the Add button only
  // appeared after a 2nd channel already existed). Tab pills still hide
  // on single-channel to keep the page clean; just the action buttons
  // surface as a small toolbar.
  const channelTabsHtml = !isMultiChannel ? '' : channels.map(c => {
    const isActive = c.key === _activeChannelKey;
    const isReverse = (c.archetypeId === 'reverse') || (c.primary && c.primary.activity === 'returns');
    const mix = channelMix.find(m => m.channelKey === c.key);
    const pctLabel = mix ? `${Math.round(mix.pct)}%` : '';
    return `
      <button class="cm-vol-tab${isActive ? ' cm-vol-tab--active' : ''}${isReverse ? ' cm-vol-tab--reverse' : ''}"
              data-action="vol-channel-tab" data-key="${c.key}"
              title="${escapeAttr(c.name)}${c.archetypeId ? ` (${escapeAttr(c.archetypeId)})` : ''}">
        ${c.color ? `<span class="cm-vol-tab__dot" style="background:${c.color};"></span>` : ''}
        <span>${escapeHtml(c.name || '(unnamed)')}</span>
        ${pctLabel && !isReverse ? `<span class="cm-vol-tab__pct">${pctLabel}</span>` : ''}
      </button>`;
  }).join('');

  const tabStripHtml = `
    <div class="cm-vol-channels mb-3">
      <div class="cm-vol-tabs">
        ${channelTabsHtml}
        <button class="cm-vol-tab cm-vol-tab--add" data-action="vol-channel-add-open" title="${isMultiChannel ? 'Add another channel from the catalog (DTC, B2B, EDI, Marketplace, Reverse, etc.)' : 'Add a second channel — turns this single-channel deal into a multi-channel deal with per-channel volumes, assumptions, and seasonality. Pick from DTC, B2B, EDI, Marketplace, Cold chain, Hazmat, or Reverse.'}">
          + Add channel
        </button>
        <button class="cm-vol-tab cm-vol-tab--manage" data-action="vol-channel-manage-open" title="Rename, reorder, hide, or delete channels">
          Manage
        </button>
      </div>
      ${!isMultiChannel ? `<div style="font-size:11px;color:var(--ies-gray-500);margin-top:6px;line-height:1.4;">Single-channel deal — click <strong>+ Add channel</strong> to split into DTC + B2B + EDI + Reverse + ... and tune per-channel volumes, structural assumptions, and seasonality.</div>` : ''}
    </div>`;

  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Volumes &amp; Profile</div>
        <div class="cm-section-desc">The nucleus of the model. Every downstream cost ties back to the primary volume below × conversion factors × structural assumptions.</div>
      </div>
    </div>

    ${mixBarHtml}

    ${tabStripHtml}

    <!-- KPI strip — aggregate when multi-channel, single-channel when not -->
    <div class="hub-kpi-bar mb-4">
      <div class="hub-kpi-item" title="${isMultiChannel ? 'Sum of primary volumes across outbound channels, in units' : 'Annual primary outbound, in units'}">
        <div class="hub-kpi-label">${isMultiChannel ? 'Total Annual Units' : 'Annual Units'}</div>
        <div class="hub-kpi-value">${fmtN(kpiUnits)}</div>
      </div>
      <div class="hub-kpi-item">
        <div class="hub-kpi-label">${isMultiChannel ? 'Total Cases' : 'Annual Cases'}</div>
        <div class="hub-kpi-value">${fmtN(kpiCases)}</div>
      </div>
      <div class="hub-kpi-item">
        <div class="hub-kpi-label">${isMultiChannel ? 'Total Pallets' : 'Annual Pallets'}</div>
        <div class="hub-kpi-value">${fmtN(kpiPallets)}</div>
      </div>
      <div class="hub-kpi-item">
        <div class="hub-kpi-label">${isMultiChannel ? 'Total Orders' : 'Annual Orders'}</div>
        <div class="hub-kpi-value">${fmtN(kpiOrders)}</div>
      </div>
      <div class="hub-kpi-item" title="Total annual units ÷ working days per year (${opDays})">
        <div class="hub-kpi-label">Daily Avg <span style="color:var(--ies-gray-400);font-weight:500;">(units/day)</span></div>
        <div class="hub-kpi-value">${fmtN(kpiDaily)}</div>
      </div>
    </div>

    <!-- Primary Volume — the nucleus card (active channel) -->
    <div class="hub-card cm-vol-nucleus mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:12px;gap:12px;flex-wrap:wrap;">
        <div class="u-row">
          <div class="text-subtitle u-m0">Primary Volume${isMultiChannel ? ` — <span style="color:var(--ies-blue);">${escapeHtml(ch.name)}</span>` : ''}</div>
          <span class="cm-vol-pill cm-vol-pill--info">driver</span>
        </div>
        <span class="hub-field__hint" style="flex:1;min-width:240px;text-align:right;">All other UOMs derive from this value &times; the conversion factors below.</span>
      </div>
      <div class="cm-narrow-form" style="grid-template-columns: 2fr 1fr 1fr;">
        <div class="hub-field">
          <label class="hub-field__label">Annual volume</label>
          <input class="hub-input${(isByMix && primary.activity !== 'returns') || (primary.activity === 'returns' && primary.autoDerived !== false) ? ' ' + prov.provInputClass('derived') : ''}" type="number" value="${primary.value || 0}" min="0" step="1000"
                 data-field="channels.${activeIdx}.primary.value" data-type="number" data-field-commit="change"
                 ${isByMix && primary.activity !== 'returns'
                   ? 'readonly title="ƒ Derived from Total volume × this channel\'s mix %. Switch to By volume mode above to edit directly."'
                   : (primary.activity === 'returns' && primary.autoDerived !== false)
                     ? 'readonly title="ƒ Derived from Σ outbound channels × returns rate. Click Override below to pin an authoritative value."'
                     : ''
                 } />
        </div>
        <div class="hub-field">
          <label class="hub-field__label">UOM</label>
          <select class="hub-input" data-field="channels.${activeIdx}.primary.uom">
            ${['units', 'cases', 'pallets', 'orders', 'lines'].map(u =>
              `<option value="${u}"${primary.uom === u ? ' selected' : ''}>${u}</option>`
            ).join('')}
          </select>
        </div>
        <div class="hub-field">
          <label class="hub-field__label">Activity</label>
          <select class="hub-input" data-field="channels.${activeIdx}.primary.activity"
                  title="S7 (2026-07-28): trimmed to the two activities the engine distinguishes. Inbound flow derives from the IB:OB ratio below; a Reverse channel carries Returns.">
            ${[['outbound', 'Outbound'], ['returns', 'Returns']].map(([v, l]) =>
              `<option value="${v}"${primary.activity === v ? ' selected' : ''}>${l}</option>`
            ).join('')}
          </select>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12px;color:var(--ies-gray-600);flex-wrap:wrap;">
        ${(primary.source === 'wsc' || primary.source === 'netopt')
          ? prov.provPill('linked', sourceBadge, `Pulled from ${sourceBadge} — open the tool to re-derive`)
          : `<span class="cm-vol-pill cm-vol-pill--mute">Source: ${sourceBadge}</span>`}
        ${primary.activity === 'returns' && primary.autoDerived !== false
          ? `${prov.provPill('derived', 'ƒ Σ outbound × returns%', 'System-derived — recomputes whenever outbound volumes or returns rates change')}
             <button class="hub-btn hub-btn-secondary hub-btn-sm" data-cm-action="vol-reverse-override" data-channel-key="${ch.key}"
                     title="Pin an authoritative value, breaking the auto-derive link">Override →</button>`
          : (primary.activity === 'returns' && primary.autoDerived === false)
            ? `${prov.provPill('override', 'pinned — manual entry', 'This value no longer tracks Σ outbound × returns%')}
               <button class="hub-btn hub-btn-secondary hub-btn-sm" data-cm-action="vol-reverse-reset" data-channel-key="${ch.key}"
                       title="Resume auto-derive from Σ outbound × returns%">↺ derived</button>`
            : ''}
      </div>
    </div>

    <!-- 2-up: Conversion Factors | Structural Assumptions -->
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;" class="mb-4 cm-vol-2up">
      <div class="hub-card">
        <div class="text-subtitle" style="margin:0 0 12px;">UOM Conversion Factors</div>
        <div class="cm-vol-row"><span>Units per case</span>
          <input class="hub-input cm-vol-num" type="number" value="${conv.unitsPerCase || ''}" placeholder="12" step="0.1"
                 data-field="channels.${activeIdx}.conversions.unitsPerCase" data-type="number" data-field-commit="change" /></div>
        <div class="cm-vol-row"><span>Cases per pallet</span>
          <input class="hub-input cm-vol-num" type="number" value="${conv.casesPerPallet || ''}" placeholder="40" step="0.1"
                 data-field="channels.${activeIdx}.conversions.casesPerPallet" data-type="number" data-field-commit="change" /></div>
        <div class="cm-vol-row"><span>Lines per order</span>
          <input class="hub-input cm-vol-num" type="number" value="${conv.linesPerOrder || ''}" placeholder="2" step="0.1"
                 data-field="channels.${activeIdx}.conversions.linesPerOrder" data-type="number" data-field-commit="change" /></div>
        <div class="cm-vol-row"><span>Units per line</span>
          <input class="hub-input cm-vol-num" type="number" value="${conv.unitsPerLine || ''}" placeholder="5" step="0.1"
                 data-field="channels.${activeIdx}.conversions.unitsPerLine" data-type="number" data-field-commit="change" /></div>
        <div class="cm-vol-row" style="gap:6px;"><span>Weight per unit</span>
          <input class="hub-input cm-vol-num" type="number" value="${conv.weightPerUnit || ''}" placeholder="1.0" step="0.01"
                 data-field="channels.${activeIdx}.conversions.weightPerUnit" data-type="number" data-field-commit="change" style="max-width:90px;" />
          <select class="hub-input" data-field="channels.${activeIdx}.conversions.weightUnit" style="max-width:80px;">
            <option value="lbs"${conv.weightUnit === 'lbs' || !conv.weightUnit ? ' selected' : ''}>lbs</option>
            <option value="kg"${conv.weightUnit === 'kg' ? ' selected' : ''}>kg</option>
          </select>
        </div>
        <div class="cm-vol-formula">1 pallet = ${conv.casesPerPallet || 40} cases &times; ${conv.unitsPerCase || 12} units = ${fmtFull((conv.casesPerPallet || 40) * (conv.unitsPerCase || 12))} units</div>
      </div>

      <div class="hub-card">
        <div class="text-subtitle" style="margin:0 0 12px;">Structural Assumptions</div>
        <div class="cm-vol-row" style="gap:6px;"><span>Returns rate</span>
          <input class="hub-input cm-vol-num" type="number" value="${ass.returnsPercent || 0}" placeholder="5" step="0.1" min="0" max="100"
                 data-field="channels.${activeIdx}.assumptions.returnsPercent" data-type="number" data-field-commit="change" style="max-width:80px;" />
          <span class="cm-vol-row__suffix">%</span></div>
        <div class="cm-vol-row" style="gap:6px;"><span>Inbound : outbound ratio</span>
          <input class="hub-input cm-vol-num" type="number" value="${ass.inboundOutboundRatio || 1}" placeholder="1.0" step="0.01" min="0"
                 data-field="channels.${activeIdx}.assumptions.inboundOutboundRatio" data-type="number" data-field-commit="change" style="max-width:80px;" />
          <span class="cm-vol-row__suffix">&times;</span></div>
        <div class="cm-vol-row" style="gap:6px;"><span>Working days / year</span>
          <input class="hub-input cm-vol-num" type="number" value="${opDays}" placeholder="250" step="1" min="1" max="366"
                 data-field="facility.opDaysPerYear" data-type="number" data-field-commit="change" style="max-width:80px;" />
          <span class="cm-vol-row__suffix">days</span></div>
        <div class="cm-vol-row" style="gap:6px;"><span>Peak surge factor</span>
          <input class="hub-input cm-vol-num" type="number" value="${ass.peakSurgeFactor || 1.5}" placeholder="1.5" step="0.1" min="1"
                 data-field="channels.${activeIdx}.assumptions.peakSurgeFactor" data-type="number" data-field-commit="change" style="max-width:80px;" />
          <span class="cm-vol-row__suffix">&times; daily avg</span></div>
        <div class="cm-vol-formula">Returns volume = ${fmtFull(annualUnits)} &times; ${(ass.returnsPercent || 0)}% = ${fmtFull(dReturns.value)} units/yr</div>
      </div>
    </div>

    ${renderSeasonalityProfileCard(activeIdx)}

    <!-- Derived Volumes table — read-only traceability surface -->
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:12px;gap:12px;flex-wrap:wrap;">
        <div class="text-subtitle u-m0">Derived Volumes${isMultiChannel ? ` — <span style="color:var(--ies-blue);">${escapeHtml(ch.name)}</span>` : ''}</div>
        <span class="hub-field__hint">Read-only — every calc consumer reads from here. Override per-row when RFP figures don’t reconcile.</span>
      </div>
      <table class="cm-vol-derived-table">
        <thead>
          <tr>
            <th class="u-left">Figure</th>
            <th style="text-align:right;width:140px;">Value</th>
            <th style="width:160px;text-align:right;">Override</th>
          </tr>
        </thead>
        <tbody>
          ${derivedRows.map(r => {
            // S7c — provenance grammar (shared/provenance.js). Derived rows
            // stay calm (ƒ glyph only); overridden rows go amber and show
            // BOTH numbers — pinned prominent, current-derived as the ghost,
            // so upstream drift stays visible without any extra machinery.
            const isEditing = _volEditingOverrideKey === r.key;
            const inputDefault = r.d.isOverride ? r.d.value : r.d.derivedValue;
            const isOv = r.d.isOverride && !isEditing;
            return `
            <tr${isOv ? ' class="cm-vol-derived-row--override hub-prov-row--override"' : ''}${isEditing ? ' class="cm-vol-derived-row--editing"' : ''}>
              <td>
                <div>${isOv ? '' : prov.fxGlyph(`Derived: ${r.formula}. Override to pin your own value.`)}${r.label}${isOv ? ` ${prov.provPill('override', `override ${r.d.variancePct >= 0 ? '+' : ''}${r.d.variancePct.toFixed(1)}%`, 'Pinned value vs what the system currently derives — this delta moves if upstream inputs change')}` : ''}</div>
                <div class="cm-vol-formula">${r.formula}</div>
              </td>
              <td style="text-align:right;font-variant-numeric:tabular-nums;font-weight:600;">
                ${isEditing
                  ? `<input class="hub-input cm-vol-override-input" type="number" value="${Math.round(inputDefault)}" min="0" step="1" data-vol-override-key="${r.key}" autofocus title="Pin authoritative value (derived: ${fmtFull(r.d.derivedValue)})" style="width:130px;text-align:right;font-variant-numeric:tabular-nums;font-weight:600;" />`
                  : isOv
                    ? `<span class="hub-val--override">${fmtFull(r.d.value)}</span>${prov.ghostDerived(fmtFull(r.d.derivedValue))}`
                    : fmtFull(r.d.value)
                }
              </td>
              <td class="u-right">
                ${isEditing ? `
                  <div style="display:inline-flex;gap:4px;">
                    <button class="hub-btn hub-btn-primary hub-btn-sm" data-action="vol-override-save" data-key="${r.key}" title="Pin this value">Save</button>
                    <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-override-cancel" data-key="${r.key}" title="Discard and revert to derived">Cancel</button>
                  </div>` : r.d.isOverride ? `
                  <div style="display:inline-flex;gap:4px;">
                    <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-override-start" data-key="${r.key}" title="Edit pinned value">Edit</button>
                    <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-override-remove" data-key="${r.key}" title="Remove the pin and return to the derived value (${fmtFull(r.d.derivedValue)})">↺ derived</button>
                  </div>` : `
                  <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-override-start" data-key="${r.key}" title="Pin an authoritative value (e.g. when RFP figure differs from derived)">+ override</button>
                `}
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>

    <!-- Source / integration footer -->
    <div class="cm-vol-source-bar">
      <span>${(primary.source === 'wsc' || primary.source === 'netopt')
        ? prov.provPill('linked', sourceBadge, `Primary volume pulled from ${sourceBadge}`)
        : `<span class="cm-vol-pill cm-vol-pill--mute">Source</span> ${sourceBadge}`}</span>
      <span class="u-muted">Pull from <button type="button" data-action="cm-launch-wsc" class="cm-link-arrow">WSC →</button> or <button type="button" data-action="cm-launch-netopt" class="cm-link-arrow">NetOpt →</button></span>
    </div>

    ${prov.provenanceStyles()}
    <style>
      .cm-vol-nucleus { border: 1.5px solid var(--ies-blue); }
      .cm-vol-pill { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
      .cm-vol-pill--info { background: rgba(0,71,171,0.10); color: var(--ies-blue); border: 1px solid rgba(0,71,171,0.25); }
      .cm-vol-pill--mute { background: var(--ies-gray-100, #f1f3f5); color: var(--ies-gray-600); border: 1px solid var(--ies-gray-200); }
      .cm-vol-pill--warn { background: rgba(217,119,6,0.10); color: #b25e07; border: 1px solid rgba(217,119,6,0.30); text-transform: none; }
      .cm-vol-row { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px dashed var(--ies-gray-200); font-size: 13px; }
      .cm-vol-row:last-of-type { border-bottom: none; }
      .cm-vol-row > span:first-child { flex: 1; color: var(--ies-navy); }
      .cm-vol-row__suffix { color: var(--ies-gray-500); font-size: 12px; }
      .cm-vol-num { max-width: 100px; text-align: right; font-variant-numeric: tabular-nums; }
      .cm-vol-formula { font-size: 11.5px; color: var(--ies-gray-400, #a8a29e); margin-top: 6px; font-variant-numeric: tabular-nums; }
      .cm-vol-derived-table .cm-vol-formula { margin-top: 2px; }
      .cm-vol-derived-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .cm-vol-derived-table thead th { padding: 8px 0; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: var(--ies-gray-500); border-bottom: 1px solid var(--ies-gray-200); }
      .cm-vol-derived-table tbody td { padding: 10px 4px; border-bottom: 1px dashed var(--ies-gray-200); vertical-align: top; }
      .cm-vol-derived-table tbody tr:last-child td { border-bottom: none; }
      .cm-vol-derived-row--override { background: rgba(217,119,6,0.04); }
      .cm-vol-derived-row--editing { background: rgba(0,71,171,0.04); }
      .cm-vol-override-input { border-color: var(--ies-blue) !important; }
      .cm-vol-source-bar { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: var(--ies-gray-50, #fafbfc); border: 1px solid var(--ies-gray-200); border-radius: 10px; font-size: 12px; }

      /* Mix bar + mode toggle (Phase 2.4) */
      .cm-vol-mix-card { background: white; border: 1px solid var(--ies-gray-200); border-radius: 10px; padding: 12px 14px; }
      .cm-vol-mix-card__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; flex-wrap: wrap; }
      .cm-vol-mix-card__total { display: inline-flex; align-items: baseline; gap: 8px; }
      .cm-vol-mix-card__total-val { font-size: 14px; font-weight: 600; color: var(--ies-navy); font-variant-numeric: tabular-nums; }
      .cm-vol-mix-card__modes { display: inline-flex; border: 1px solid var(--ies-gray-200); border-radius: 6px; overflow: hidden; }
      .cm-vol-mix-card__mode { padding: 6px 12px; font-size: 12px; font-weight: 600; color: var(--ies-gray-600); background: white; border: none; cursor: pointer; }
      .cm-vol-mix-card__mode + .cm-vol-mix-card__mode { border-left: 1px solid var(--ies-gray-200); }
      .cm-vol-mix-card__mode:hover { background: var(--ies-gray-50, #fafbfc); }
      .cm-vol-mix-card__mode--active { background: var(--ies-blue); color: white; }
      .cm-vol-mix-card__mode--active:hover { background: var(--ies-blue); }
      .cm-vol-mix-bar { display: flex; height: 14px; border-radius: 4px; overflow: hidden; border: 1px solid var(--ies-gray-200); background: var(--ies-gray-50, #fafbfc); }
      .cm-vol-mix-bar__seg { transition: width 200ms; }
      .cm-vol-mix-bar__seg--active { box-shadow: inset 0 0 0 2px rgba(0,0,0,0.20); }
      .cm-vol-mix-card__reverse-pill {
        display: inline-flex; align-items: center; gap: 8px;
        margin-top: 8px; padding: 4px 10px;
        background: var(--ies-gray-50, #fafbfc);
        border: 1px dashed var(--ies-gray-300, #d1d5db);
        border-radius: 12px;
        font-size: 11px; color: var(--ies-gray-600, #4b5563);
        cursor: help;
      }
      .cm-vol-mix-card__reverse-dot {
        width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
      }
      .cm-vol-mix-card__reverse-label { font-weight: 600; color: var(--ies-gray-700, #374151); }
      .cm-vol-mix-card__reverse-meta { font-style: italic; opacity: 0.85; }
      .cm-vol-mix-allocs { margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--ies-gray-200); }
      .cm-vol-mix-allocs__total { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
      .cm-vol-mix-allocs__rows { display: grid; gap: 6px; }
      .cm-vol-mix-allocs__row { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
      .cm-vol-mix-allocs__name { flex: 1; font-size: 13px; color: var(--ies-navy); }
      .cm-vol-mix-allocs__sum { margin-top: 8px; font-size: 12px; color: var(--ies-gray-500); }
      .cm-vol-mix-allocs__sum--good { color: var(--c-success, #15803d); font-weight: 600; }
      .cm-vol-mix-allocs__sum--bad { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; color: var(--c-warn-strong, #b45309); font-weight: 600; }

      /* Channel tab strip (Phase 2.3) */
      .cm-vol-channels { border-bottom: 1px solid var(--ies-gray-200); padding-bottom: 0; }
      .cm-vol-tabs { display: flex; gap: 4px; flex-wrap: wrap; align-items: stretch; }
      .cm-vol-tab { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; font-size: 13px; font-weight: 500; color: var(--ies-gray-600); background: transparent; border: 1px solid transparent; border-bottom: none; border-radius: 6px 6px 0 0; cursor: pointer; margin-bottom: -1px; }
      .cm-vol-tab:hover { color: var(--ies-navy); background: var(--ies-gray-50, #fafbfc); }
      .cm-vol-tab--active { color: var(--ies-blue); background: white; border-color: var(--ies-gray-200); border-bottom-color: white; font-weight: 600; }
      .cm-vol-tab--reverse { color: #a32d2d; }
      .cm-vol-tab--reverse.cm-vol-tab--active { color: #a32d2d; }
      .cm-vol-tab__dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
      .cm-vol-tab__pct { display: inline-block; padding: 1px 6px; border-radius: 999px; background: var(--ies-gray-100, #f1f3f5); color: var(--ies-gray-600); font-size: 10px; font-weight: 700; }
      .cm-vol-tab--add { color: var(--ies-blue); border-style: dashed; border-color: rgba(0,71,171,0.30); }
      .cm-vol-tab--manage { margin-left: auto; color: var(--ies-gray-500); border-style: dashed; border-color: var(--ies-gray-200); }

      /* Stack to 1-up on narrow viewports */
      @media (max-width: 900px) {
        .cm-vol-2up { grid-template-columns: 1fr !important; }
      }

      /* Seasonality card styling reused from prior renderVolumes impl */
      .cm-season-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 4px; margin-top: 12px; }
      .cm-season-cell { display: flex; flex-direction: column; align-items: stretch; gap: 2px; }
      .cm-season-cell label { font-size: 10px; font-weight: 700; color: var(--ies-gray-500); text-align: center; text-transform: uppercase; }
      .cm-season-cell input { text-align: center; font-variant-numeric: tabular-nums; padding: 4px 2px; }
      .cm-season-cell--peak input { background: rgba(217,119,6,0.10); border-color: var(--ies-orange, #ff3a00); font-weight: 700; }
      .cm-season-summary { display: flex; align-items: center; gap: 18px; margin-top: 10px; font-size: 12px; color: var(--ies-gray-600); }
      .cm-season-summary__sum--bad { color: var(--c-danger); font-weight: 700; }
      .cm-season-summary__sum--good { color: var(--c-success); font-weight: 700; }
    </style>
  `;
}

function renderSeasonalityProfileCard(activeIdx = 0) {
  // Phase 2.3 (volumes-as-nucleus): read from channels[activeIdx].seasonality.
  // Falls back to legacy model.seasonalityProfile if channel state missing
  // (defensive — should not happen post-migration).
  const ch = (Array.isArray(model.channels) && model.channels[activeIdx]) || null;
  const sp = (ch && ch.seasonality) || model.seasonalityProfile || {};
  const shares = Array.isArray(sp.monthly_shares) && sp.monthly_shares.length === 12
    ? sp.monthly_shares.slice()
    : new Array(12).fill(1 / 12);
  const presetName = sp.preset || (Array.isArray(sp.monthly_shares) ? 'custom' : 'flat');
  const sumPct = shares.reduce((a, b) => a + (Number(b) || 0), 0) * 100;
  const sumValid = Math.abs(sumPct - 100) < 0.5;
  const peakMonth = shares.indexOf(Math.max(...shares));
  const avg = shares.reduce((a, b) => a + b, 0) / 12;
  const peakOverAvg = avg > 0 ? (shares[peakMonth] / avg) : 1;
  const MONTH_ABBR = ['J','F','M','A','M','J','J','A','S','O','N','D'];
  const MONTH_FULL = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6px;gap:12px;flex-wrap:wrap;">
        <div class="text-subtitle u-m0">Seasonality Profile</div>
        <span class="hub-field__hint" style="flex:1;min-width:200px;">Monthly volume shares drive peak-vs-baseline staffing, seasonal equipment flex and peak equipment rentals. Shares must sum to 100%.</span>
      </div>
      <div style="display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap;">
        <div class="hub-field" style="min-width:220px;">
          <label class="hub-field__label">Preset</label>
          <select class="hub-input" data-field="channels.${activeIdx}.seasonality.preset" data-cm-action="seasonality-preset-change">
            <option value="flat"${presetName === 'flat' ? ' selected' : ''}>Flat (1/12 per month)</option>
            <option value="ecom_holiday_peak"${presetName === 'ecom_holiday_peak' ? ' selected' : ''}>E-com Holiday Peak (Q4 heavy)</option>
            <option value="cold_chain_food"${presetName === 'cold_chain_food' ? ' selected' : ''}>Cold Chain Food (Thanksgiving/Christmas)</option>
            <option value="apparel_2peak"${presetName === 'apparel_2peak' ? ' selected' : ''}>Apparel 2-Peak (spring + fall)</option>
            <option value="custom"${presetName === 'custom' ? ' selected' : ''}>Custom (hand-edited)</option>
          </select>
        </div>
        <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="seasonality-reset" title="Reset to Flat (1/12 per month)">↺ Reset to Flat</button>
      </div>
      <div class="cm-season-grid">
        ${shares.map((v, i) => `
          <div class="cm-season-cell${i === peakMonth && shares[peakMonth] > 1/12 ? ' cm-season-cell--peak' : ''}" title="${MONTH_FULL[i]}">
            <label>${MONTH_ABBR[i]}</label>
            <input class="hub-input hub-num" type="number" min="0" max="100" step="0.1"
              value="${(Number(v) * 100).toFixed(1)}"
              data-cm-action="seasonality-month" data-idx="${i}" data-channel-idx="${activeIdx}"
              title="${MONTH_FULL[i]} share of annual volume" />
          </div>
        `).join('')}
      </div>
      <div class="cm-season-summary">
        <span>Σ <span class="${sumValid ? 'cm-season-summary__sum--good' : 'cm-season-summary__sum--bad'}">${sumPct.toFixed(1)}%</span>${sumValid ? ' ✓' : ' — must equal 100%'}</span>
        <span>Peak: <strong>${MONTH_FULL[peakMonth]}</strong> (${(shares[peakMonth] * 100).toFixed(1)}%)</span>
        <span>Peak / avg: <strong>${(peakOverAvg * 100).toFixed(0)}%</strong></span>
      </div>
      ${(Array.isArray(model.channels) && model.channels.length > 1) ? `
      <div style="font-size:11px;color:var(--ies-gray-500);margin-top:8px;line-height:1.4;" title="S7 (2026-07-28) — per-channel curves now reach the monthly engine as a volume-weighted blend.">
        Multi-channel deal — the monthly engine phases volume by the <strong>volume-weighted blend</strong> of every outbound channel's curve (this card edits <strong>${escapeHtml((ch && ch.name) || 'the active channel')}</strong> only).
      </div>` : ''}
    </div>
  `;
}

// ============================================================
// SECTION 4: FACILITY
// ============================================================

function renderFacility() {
  const f = model.facility || {};

  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Facility</div>
        <div class="cm-section-desc">Warehouse dimensions and infrastructure. Facility cost is calculated from market rates.</div>
      </div>
      <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="launch-wsc">Size with Calculator →</button>
    </div>

    <div class="hub-card">
    <div class="cm-narrow-form" style="grid-template-columns: repeat(3, minmax(0, 1fr));margin:0;">
      <div class="hub-field">
        <label class="hub-field__label">Total Square Footage</label>
        <input class="hub-input" type="number" value="${f.totalSqft || ''}" placeholder="e.g., 150000" step="1000" data-field="facility.totalSqft" data-type="number" data-field-commit="change" />
        ${(() => {
          // R14 (2026-04-29) — surface a volume-driven suggestion any time
          // current sqft diverges >5% from the heuristic. Click-to-apply
          // button writes back through the standard data-field path.
          // G3 (2026-04-30) — when the raw heuristic exceeds the sanity cap
          // (5M sqft), show a warning chip alongside instead of a clean
          // "Replace with NK" affordance — the volume profile is almost
          // certainly misconfigured.
          // 2026-12-08: a linked CUBE design replaces the rough estimate.
          const _cubeSf = Number(model.linkedWscFacts?.totalSf) || 0;
          if (_cubeSf > 0) {
            const _cur = Number(f.totalSqft) || 0;
            const _dev = _cur > 0 ? (_cur - _cubeSf) / _cubeSf : 0;
            const _name = model.linkedWscFacts?.scenarioName ? ` · ${escapeHtml(model.linkedWscFacts.scenarioName)}` : '';
            return `<div class="hub-field__hint u-cap u-muted u-mt-1">${Math.abs(_dev) <= 0.10 ? '✓' : 'ⓘ'} Sized in CUBE: ${Math.round(_cubeSf).toLocaleString()} sqft${_cur > 0 ? ` (current ${(_dev >= 0 ? '+' : '') + (_dev * 100).toFixed(0)}%)` : ''}${_name}</div>`;
          }
          const detail = calc.suggestFacilitySqftDetail
            ? calc.suggestFacilitySqftDetail(model)
            : { sqft: calc.suggestFacilitySqft(model), capped: false, sane: true, raw: 0 };
          const sug = detail.sqft;
          if (!(sug > 0)) return '';
          const cur = Number(f.totalSqft) || 0;
          const dev = cur > 0 ? Math.abs(sug - cur) / cur : Infinity;
          if (!detail.sane) {
            // Raw suggestion is absurd (>5M sqft). Volume drivers are wrong.
            return `<div class="hub-field__hint" style="font-size:11px;color:var(--ies-red,#c0392b);margin-top:4px;display:flex;align-items:center;gap:8px;">
              <span title="Raw heuristic = ${detail.raw.toLocaleString()} sqft, capped at ${sug.toLocaleString()}. Likely cause: a channel UOM (units/case, lines/order, units/line) is wildly inflated. Review Volumes & Profile per channel.">⚠ Volume profile produces an unrealistic facility size (raw heuristic ${(detail.raw/1_000_000).toFixed(1)}M sqft). Cap shown; check channel UOMs.</span>
            </div>`;
          }
          if (cur > 0 && dev <= 0.05) {
            return `<div class="hub-field__hint u-cap u-muted u-mt-1">✓ Within 5% of suggested ${sug.toLocaleString()} sqft (${(model.facility?.daysOnHand || 30)}-day DOH)</div>`;
          }
          // CM-FAC-DIVERGE-WARN (2026-04-30 PM s7) — surface an amber
          // chip when suggested differs from current by >100% (i.e., 2x
          // either direction). Demo-time signal: "your channel UOMs may
          // be off, OR your facility plan diverges substantially from
          // the volume-driven sizing — review before defending the deck."
          const verb = cur === 0 ? 'Use' : 'Replace with';
          const heavyDiverge = cur > 0 && dev > 1.0; // >100% off in either direction
          if (heavyDiverge) {
            const ratio = (sug / cur);
            const ratioStr = ratio > 1
              ? `${ratio.toFixed(1)}x larger than current`
              : `${(1 / ratio).toFixed(1)}x smaller than current`;
            return `<div class="hub-field__hint" style="font-size:11px;color:var(--ies-orange, #ff3a00);margin-top:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span title="Volume-driven heuristic: 30-day DOH × pallets/yr × 40 sqft/pallet ÷ 0.55 utilization. Wide divergence usually means a channel UOM (units/case, lines/order, units/line) is off — check Volumes & Profile.">⚠ Suggested ${sug.toLocaleString()} sqft is ${ratioStr}. Review channel UOMs or confirm facility plan.</span>
              <button type="button" class="hub-btn hub-btn-secondary hub-btn-sm" data-action="apply-suggested-sqft" data-value="${sug}" title="Set Total Sqft to the suggestion">${verb} ${(sug / 1000).toFixed(0)}K</button>
            </div>`;
          }
          return `<div class="hub-field__hint" style="font-size:11px;color:var(--ies-gray-500);margin-top:4px;display:flex;align-items:center;gap:8px;">
            <span><i style="color:var(--ies-blue);">Suggested:</i> ${sug.toLocaleString()} sqft (${(model.facility?.daysOnHand || 30)}-day DOH)</span>
            <button type="button" class="hub-btn hub-btn-secondary hub-btn-sm" data-action="apply-suggested-sqft" data-value="${sug}" title="Set Total Sqft to the suggestion">${verb} ${(sug / 1000).toFixed(0)}K</button>
          </div>`;
        })()}
      </div>
      <div class="hub-field">
        <label class="hub-field__label">Clear Height (ft)</label>
        <input class="hub-input" type="number" value="${f.clearHeight || ''}" placeholder="e.g., 32" step="1" data-field="facility.clearHeight" data-type="number" data-field-commit="change" />
      </div>
      <div class="hub-field">
        <label class="hub-field__label">Dock Doors</label>
        <input class="hub-input" type="number" value="${f.dockDoors || ''}" placeholder="e.g., 24" step="1" data-field="facility.dockDoors" data-type="number" data-field-commit="change" />
      </div>
    </div>
    </div>

    <!-- Design policy inputs — drive the Equipment auto-generator per
         Asset Defaults Guidance (2026-04-20). Automation level gates
         conveyor; security tier gates CCTV / access control / guard shack;
         fenced perimeter adds physical fencing as capital. TI Phase A
         (2026-06-11): landlord TI allowance splits TI funding — only the
         provider share amortizes into facility rent. -->
    <div class="hub-card mt-4">
      <div class="text-subtitle mb-3">Design Policy</div>
      <div class="cm-narrow-form" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
        <div class="hub-field">
          <label class="hub-field__label" title="Drives conveyor auto-add. None = manual. Low = minor aids (accordion conveyor). Medium = powered conveyor for pack/takeaway. High = full sortation + pick-to-light.">Automation Level</label>
          <select class="hub-input" data-field="facility.automationLevel">
            ${['none','low','medium','high'].map(v => `<option value="${v}"${(f.automationLevel || 'none') === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}
          </select>
          <div class="hub-field__hint">Conveyor auto-adds at Medium/High.</div>
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Drives security auto-add. Tier 1 = alarm only. Tier 2 = + CCTV (TI). Tier 3 = + access control (TI; default). Tier 4 = + guard shack + gate (capital).">Security Tier</label>
          <select class="hub-input" data-field="facility.securityTier" data-type="number">
            ${[1,2,3,4].map(v => `<option value="${v}"${Number(f.securityTier ?? 3) === v ? ' selected' : ''}>Tier ${v}</option>`).join('')}
          </select>
          <div class="hub-field__hint">Default: 3 (CCTV + access control).</div>
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Linear feet of perimeter fencing. If > 0, auto-adds Capital fencing at ~$52/LF.">Fenced Perimeter (LF)</label>
          <input class="hub-input" type="number" value="${f.fencedPerimeterLf || 0}" placeholder="0" step="100" data-field="facility.fencedPerimeterLf" data-type="number" data-field-commit="change" />
          <div class="hub-field__hint">0 = no fencing.</div>
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Landlord TI allowance in $ per SF — build-out dollars the landlord funds. Only provider-funded TI (total TI − allowance) amortizes into rent (TI Phase A). Market: ~$15–25/SF on a 5-yr industrial lease.">Landlord TI Allowance ($/SF)</label>
          <input class="hub-input" type="number" value="${f.tiAllowancePsf || 0}" placeholder="0" step="1" data-field="facility.tiAllowancePsf" data-type="number" data-field-commit="change" />
          <div class="hub-field__hint">Don&#39;t leave $0 silently — market is $15–25/SF (5-yr industrial).</div>
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Explicit total allowance in dollars. When set (> 0), wins over $/SF × sqft.">TI Allowance Override ($)</label>
          <input class="hub-input" type="number" value="${f.tiAllowanceTotal || ''}" placeholder="auto: $/SF × sqft" step="10000" data-field="facility.tiAllowanceTotal" data-type="number" data-field-commit="change" />
          <div class="hub-field__hint">Blank = derive from $/SF.</div>
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Mode B (TI Phase B): when the landlord funds TI and recoups it through elevated rent, enter the $/SF/month slice of quoted rent that is TI recovery. Gross rent stays in the P&L; this drives the net market-equivalent rent benchmark.">TI Rent Credit ($/SF/mo)</label>
          <input class="hub-input" type="number" value="${f.tiRentCreditPsfMo || 0}" placeholder="0" step="0.01" data-field="facility.tiRentCreditPsfMo" data-type="number" data-field-commit="change" />
          <div class="hub-field__hint">Mode B only — landlord-funded TI recovered via rent.</div>
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="TI Phase C: explicit amortization period for provider-funded TI. Blank = contract term (the usual case — amortize over the lease).">TI Amort Years (override)</label>
          <input class="hub-input" type="number" value="${f.tiAmortYears || ''}" placeholder="auto: contract term" step="1" data-field="facility.tiAmortYears" data-type="number" data-field-commit="change" />
          <div class="hub-field__hint">Blank = amortize over contract term.</div>
        </div>
      </div>

      <!-- Security Tier comparison panel (Brock 2026-04-21 pm finance-review
           readiness). Shows exactly what each tier adds so reviewers don't
           have to flip the dropdown. Active tier highlighted. -->
      <details class="mt-3" style="border:1px solid var(--ies-gray-200);border-radius:6px;padding:0;">
        <summary style="padding:8px 12px;cursor:pointer;font-size:12px;font-weight:600;color:var(--ies-gray-700);background:var(--ies-gray-50);border-radius:6px 6px 0 0;user-select:none;">What changes at each Security Tier?</summary>
        <div style="padding:12px;">
          <div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:8px;font-size:11px;">
            ${[
              { tier: 1, name: 'Alarm + basics',       adds: ['Burglar alarm', 'Door controls ($75/door)', 'Overhead-door locks ($10/each)', 'Ramp-door mgmt ($300/door)', 'Signage + driver cages', 'C-TPAT baseline'], cost: '$7–12K base', financing: 'Capital' },
              { tier: 2, name: '+ CCTV',                adds: ['Camera head-end ($20K)', 'Cameras ($1,562/each)'], cost: '+$20K + $1.6K/cam', financing: 'TI' },
              { tier: 3, name: '+ Access control',      adds: ['Access control head-end ($20K)', 'Badge readers ($1,150/each)', 'Employee entrance ($2.5K)', 'Metal detectors ($5K)'], cost: '+$27K typical', financing: 'TI' },
              { tier: 4, name: '+ Guard-shack full',    adds: ['External guard shack ($43K)', 'Gate automation ($25K)'], cost: '+$68K', financing: 'Capital' },
            ].map(t => {
              const active = Number(f.securityTier ?? 3) === t.tier;
              return `
                <div style="padding:10px;border-radius:6px;border:${active ? '2px solid var(--ies-blue)' : '1px solid var(--ies-gray-200)'};background:${active ? '#ecf5ff' : '#fff'};">
                  <div style="font-weight:700;color:${active ? 'var(--ies-blue)' : 'var(--ies-gray-700)'};margin-bottom:4px;">Tier ${t.tier}${active ? ' ✓' : ''} — ${t.name}</div>
                  <ul style="margin:0;padding-left:14px;color:var(--ies-gray-600);line-height:1.45;">
                    ${t.adds.map(a => `<li>${a}</li>`).join('')}
                  </ul>
                  <div style="margin-top:6px;padding-top:6px;border-top:1px dashed var(--ies-gray-200);color:var(--ies-gray-500);">
                    <strong style="color:var(--ies-gray-700);">${t.cost}</strong> · ${t.financing}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div style="margin-top:10px;font-size:11px;color:var(--ies-gray-500);font-style:italic;">
            Tiers are cumulative — Tier 3 includes Tier 2 includes Tier 1.
            Reference: Cost Model Planning Heuristics doc §3.6. Regulated verticals (pharma, hazmat) default to Tier 4; specialty retail to Tier 3; general warehousing can drop to Tier 2.
          </div>
        </div>
      </details>
    </div>

    ${renderFacilityOverridePanel()}
    ${renderFacilityCostCard()}
  `;
}

/**
 * CM-FAC-1 (2026-04-25): per-deal override panel for facility seed rates.
 * Lets users override the market lease+CAM+tax+insurance bundle, the utility
 * rate, and tack on a maintenance/repair %. All three fields are optional —
 * blank means "use the market seed". Stored on model.facility.overrides.
 */
function renderFacilityOverridePanel() {
  const ov = (model.facility && model.facility.overrides) || {};
  const _hasOv = (k) => ov[k] != null && Number.isFinite(Number(ov[k])) && Number(ov[k]) >= 0;
  const hasAny = ['ratePerSfYr','utilPerSfMo','maintPct'].some(_hasOv);
  return `
    <details class="hub-card mt-4" ${hasAny ? 'open' : ''} style="border:1px solid var(--ies-gray-200);">
      <summary style="cursor:pointer;font-weight:600;padding:4px 0;display:flex;align-items:center;justify-content:space-between;">
        <span>Override Market Rates ${hasAny ? '<span style="font-size:11px;color:var(--c-warn-ink);background:var(--c-warn-bg);padding:2px 6px;border-radius:3px;margin-left:6px;">Active</span>' : '<span style="font-size:11px;color:var(--ies-gray-500);font-weight:400;margin-left:6px;">— optional, per-deal adjustments</span>'}</span>
      </summary>
      <div style="padding-top:10px;">
        <div class="cm-narrow-form" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
          <div class="hub-field">
            <label class="hub-field__label" title="Replaces lease + CAM + tax + insurance combined ($/SF/Yr). Useful when you have a known all-in rent number.">Rent ($/SF/Yr)</label>
            <input class="hub-input" type="number" step="0.10" min="0" value="${_hasOv('ratePerSfYr') ? ov.ratePerSfYr : ''}" placeholder="market" data-field="facility.overrides.ratePerSfYr" data-type="number" data-field-commit="change" />
            <div class="hub-field__hint">Blank = use market</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label" title="Replaces market utility rate ($/SF/Mo).">Utilities ($/SF/Mo)</label>
            <input class="hub-input" type="number" step="0.01" min="0" value="${_hasOv('utilPerSfMo') ? ov.utilPerSfMo : ''}" placeholder="market" data-field="facility.overrides.utilPerSfMo" data-type="number" data-field-commit="change" />
            <div class="hub-field__hint">Blank = use market</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label" title="Maintenance/repair as % of base rent (industry typical 0.5–2%). Adds on top of base rent.">Maintenance %</label>
            <input class="hub-input" type="number" step="0.1" min="0" value="${_hasOv('maintPct') ? ov.maintPct : ''}" placeholder="0" data-field="facility.overrides.maintPct" data-type="number" data-field-commit="change" />
            <div class="hub-field__hint">% of base rent</div>
          </div>
        </div>
        <div style="margin-top:10px;display:flex;justify-content:flex-end;">
          <button class="hub-btn hub-btn-secondary hub-btn-sm${hasAny ? '' : ' u-disabled'}" data-action="clear-facility-overrides" ${hasAny ? '' : 'disabled'}>Clear all overrides</button>
        </div>
      </div>
    </details>
  `;
}

function renderFacilityCostCard() {
  const market = model.projectDetails?.market;
  const fr = (refData.facilityRates || []).find(r => r.market_id === market);
  const ur = (refData.utilityRates || []).find(r => r.market_id === market);
  const tiAmort = calc.tiAmortAnnual(model.equipmentLines || [], model.projectDetails?.contractTerm || 5, model.facility || {});
  const bd = calc.facilityCostBreakdown(model.facility || {}, fr, ur, { tiAmort });

  if (bd.total === 0 && !market) {
    return `<div class="hub-card mt-4" style="background: var(--ies-gray-50);"><p class="text-body text-muted">Select a market in Setup to see facility cost calculations.</p></div>`;
  }

  const sqft = (model.facility?.totalSqft || 0);
  const ovFlags = bd.overrideFlags || {};
  const amberCellStyle = 'background:#fef3c7;';
  // When rent override is active, collapse the four base-rent rows into a single Rent row.
  const baseRentRows = ovFlags.rent
    ? `<tr title="Override active — replaces lease + CAM + tax + insurance" style="${amberCellStyle}">
         <td>Rent (override)</td>
         <td class="cm-num">${sqft > 0 ? (bd.lease / sqft).toFixed(2) : '0.00'}</td>
         <td class="cm-num">${calc.formatCurrency(bd.lease)}</td>
       </tr>`
    : `<tr><td>Lease</td><td class="cm-num">${(fr?.lease_rate_psf_yr || 0).toFixed(2)}</td><td class="cm-num">${calc.formatCurrency(bd.lease)}</td></tr>
       <tr><td>CAM</td><td class="cm-num">${(fr?.cam_rate_psf_yr || 0).toFixed(2)}</td><td class="cm-num">${calc.formatCurrency(bd.cam)}</td></tr>
       <tr><td>Property Tax</td><td class="cm-num">${(fr?.tax_rate_psf_yr || 0).toFixed(2)}</td><td class="cm-num">${calc.formatCurrency(bd.tax)}</td></tr>
       <tr><td>Insurance</td><td class="cm-num">${(fr?.insurance_rate_psf_yr || 0).toFixed(2)}</td><td class="cm-num">${calc.formatCurrency(bd.insurance)}</td></tr>`;
  const utilStyle = ovFlags.util ? `style="${amberCellStyle}"` : '';
  const utilLabel = ovFlags.util ? 'Utilities (override)' : 'Utilities';
  const utilPsf = ovFlags.util && sqft > 0 ? (bd.utility / sqft) : ((ur?.avg_monthly_per_sqft || 0) * 12);
  return `
    <div class="hub-card mt-4">
      <div class="text-subtitle mb-4">Annual Facility Cost Breakdown</div>
      <table class="cm-grid-table">
        <thead><tr><th>Component</th><th class="cm-num">$/PSF/Yr</th><th class="cm-num">Annual Cost</th></tr></thead>
        <tbody>
          ${baseRentRows}
          <tr ${utilStyle}><td>${utilLabel}</td><td class="cm-num">${utilPsf.toFixed(2)}</td><td class="cm-num">${calc.formatCurrency(bd.utility)}</td></tr>
          ${ovFlags.maint ? `<tr title="Maintenance/repair add-on (% of base rent)" style="${amberCellStyle}">
            <td>Maintenance (override)</td>
            <td class="cm-num">${sqft > 0 ? (bd.maintenance / sqft).toFixed(2) : '0.00'}</td>
            <td class="cm-num">${calc.formatCurrency(bd.maintenance)}</td>
          </tr>` : ''}
          ${bd.tiAmort > 0 ? `
            <tr title="TI (Tenant Improvement) items from Equipment — dock levelers, office build-out, CCTV, etc. — amortize through rent over the contract term per Asset Defaults Guidance. TI Phase A: only the provider-funded share (total TI − landlord allowance) amortizes; the landlord-funded share is the landlord's capital, recovered through base rent.">
              <td>TI Amortization <span class="u-cap u-faint">(provider share, contract term)</span></td>
              <td class="cm-num">${((bd.tiAmort / ((model.facility?.totalSqft || 1))) || 0).toFixed(2)}</td>
              <td class="cm-num">${calc.formatCurrency(bd.tiAmort)}</td>
            </tr>
          ` : ''}
          <tr class="cm-total-row"><td>Total</td><td></td><td class="cm-num">${calc.formatCurrency(bd.total)}</td></tr>
          ${(bd.tiRentCredit || 0) > 0 ? `
            <tr title="Mode B (TI Phase B): the slice of quoted rent attributable to landlord TI recovery. Informational — gross rent above is the P&L cost; net shows market-equivalent rent for benchmarking against comps.">
              <td class="u-muted">− TI Rent Credit <span class="u-cap u-faint">(Mode B, informational)</span></td>
              <td class="cm-num u-muted">${((bd.tiRentCredit / ((model.facility?.totalSqft || 1))) || 0).toFixed(2)}</td>
              <td class="cm-num u-muted">−${calc.formatCurrency(bd.tiRentCredit)}</td>
            </tr>
            <tr title="Gross facility cost minus Mode B TI rent credit — the market-equivalent rent.">
              <td class="u-semibold">Net (market-equivalent)</td>
              <td class="cm-num"></td>
              <td class="cm-num u-semibold">${calc.formatCurrency(bd.netTotal)}</td>
            </tr>
          ` : ''}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================
// SECTION 5: SHIFTS
// ============================================================

function renderShifts() {
  // Renamed Shifts → Labor Factors (Brock 2026-04-20). Section key stays
  // 'shifts' for persistence compatibility; only the label changes.
  const s = model.shifts || (model.shifts = {});
  const lc = model.laborCosting || (model.laborCosting = {});
  // Brock 2026-04-21 pm: PTO hours + Holiday hours are the primary inputs
  // (editable ints). Annual Paid Hours / FTE stays the constant 2,080.
  // Productive = 2,080 − PTO hrs − Holiday hrs.
  const paidHrs = calc.ANNUAL_PAID_HOURS_PER_FTE;
  const opHrs = paidHrs;
  const ptoHrs      = Math.max(0, Math.round(Number(s.ptoHoursPerYear     ?? 80)));
  const holidayHrs  = Math.max(0, Math.round(Number(s.holidayHoursPerYear ?? 64)));
  const productiveHrs = Math.max(0, paidHrs - ptoHrs - holidayHrs);
  // Legacy fractions for calc-layer compat (calc engine still consumes ptoPct)
  const ptoFrac     = ptoHrs / paidHrs;
  const holidayFrac = holidayHrs / paidHrs;
  // Keep legacy fields in sync so calc adapters + scenario snapshots stay valid
  s.ptoPct     = Math.round(ptoFrac     * 1000) / 10; // 1-decimal %
  s.holidayPct = Math.round(holidayFrac * 1000) / 10;
  // Seed Benefit Load buckets (Brock 2026-04-21 pm — segments the prior flat
  // Wage Load into Payroll Taxes / Workers Comp / Health & Welfare /
  // Retirement / Other Leave & Misc). Sum drives the calc engine via
  // `defaultBurdenPct`. If the project pre-dates buckets, preserve the legacy
  // total by proportionally scaling the standard splits.
  if (lc.benefitLoadPayrollTaxesPct == null
      && lc.benefitLoadWorkersCompPct == null
      && lc.benefitLoadHealthWelfarePct == null) {
    const legacyTotal = Number(lc.defaultBurdenPct);
    const STD = { taxes: 8.5, wc: 3.5, health: 10, retire: 4, other: 6 }; // sums to 32
    if (Number.isFinite(legacyTotal) && legacyTotal > 0 && Math.abs(legacyTotal - 32) > 0.5) {
      const scale = legacyTotal / 32;
      lc.benefitLoadPayrollTaxesPct  = Math.round(STD.taxes  * scale * 100) / 100;
      lc.benefitLoadWorkersCompPct   = Math.round(STD.wc     * scale * 100) / 100;
      lc.benefitLoadHealthWelfarePct = Math.round(STD.health * scale * 100) / 100;
      lc.benefitLoadRetirementPct    = Math.round(STD.retire * scale * 100) / 100;
      lc.benefitLoadOtherPct         = Math.round(STD.other  * scale * 100) / 100;
    } else {
      lc.benefitLoadPayrollTaxesPct  = STD.taxes;
      lc.benefitLoadWorkersCompPct   = STD.wc;
      lc.benefitLoadHealthWelfarePct = STD.health;
      lc.benefitLoadRetirementPct    = STD.retire;
      lc.benefitLoadOtherPct         = STD.other;
    }
  }
  const benefitLoadTotalPct = calc.benefitLoadTotal(lc);
  // Total drives calc.defaultBurdenPct — the value the calc engine consumes
  lc.defaultBurdenPct = Math.round(benefitLoadTotalPct * 100) / 100;
  const positions = Array.isArray(s.positions) ? s.positions : [];
  const directCount = positions.filter(p => p.category === 'direct').length;
  const indirectCount = positions.filter(p => p.category === 'indirect').length;

  // 2026-12-08 (Brock): catalog rebuilt for readability — roles in use first,
  // hourly vs salaried split (only the columns each needs), formatted money,
  // inherited defaults shown instead of blanks, notes behind an icon.
  const _posUse = new Map();
  for (const ln of (model.laborLines || []).concat(model.indirectLaborLines || [])) {
    if (ln && ln.position_id) _posUse.set(ln.position_id, (_posUse.get(ln.position_id) || 0) + 1);
  }
  const useOf = (p) => _posUse.get(p.id) || 0;
  const defBenefit = Number(lc.defaultBurdenPct ?? calc.DEFAULT_WAGE_LOAD_PCT);
  const defBonus = Number(s.bonusPct ?? 5);
  const money2 = (v) => (Number(v) || 0).toFixed(2);
  const money0 = (v) => Math.round(Number(v) || 0).toLocaleString('en-US');
  const posRow = (p, i) => {
    const isExpanded = !!(p.id && _expandedPositionIds.has(p.id));
    const hasNote = !!(p.notes || '').trim();
    const used = useOf(p);
    const salaried = !!p.is_salaried;
    const isTemp = p.employment_type === 'temp_agency';
    const pct = (field, def, title) => `<td class="hub-num"><input class="hub-input hub-num cm-pos-num" type="number" step="0.5" min="0" max="100" value="${p[field] ?? ''}" placeholder="${def.toFixed(1)}" data-field-commit="change" data-array="shifts.positions" data-idx="${i}" data-field="${field}" data-type="number" title="${title}" /></td>`;
    const roleCell = `<td><div class="cm-pos-role">
        <input class="hub-input" value="${_esc(p.name || '')}" data-field-commit="change" data-array="shifts.positions" data-idx="${i}" data-field="name" title="${_esc(p.name || '')}" />
        <button type="button" class="cm-pos-ibtn${hasNote ? ' cm-pos-ibtn--on' : ''}${isExpanded ? ' cm-pos-ibtn--open' : ''}" data-action="toggle-position-notes" data-idx="${i}" title="${hasNote ? _esc(p.notes) : 'Add a note'}">ⓘ</button>
      </div></td>`;
    const typeCell = `<td><select class="hub-input cm-pos-sel" data-array="shifts.positions" data-idx="${i}" data-field="category">
          <option value="direct"${(p.category || 'direct') === 'direct' ? ' selected' : ''}>Direct</option>
          <option value="indirect"${p.category === 'indirect' ? ' selected' : ''}>Indirect</option>
        </select></td>`;
    const usedCell = `<td class="hub-num cm-pos-used">${used ? `${used} line${used === 1 ? '' : 's'}` : '<span class="u-faint">—</span>'}</td>`;
    const actCell = `<td class="cm-pos-act">
        <button type="button" class="cm-pos-swap" data-action="toggle-position-salaried" data-idx="${i}" title="${salaried ? 'Switch to hourly (wage × hours)' : 'Switch to salaried (annual salary)'}">${salaried ? 'Hourly' : 'Salaried'}</button>
        <button class="cm-delete-btn" data-action="delete-position" data-idx="${i}" title="Delete position">×</button>
      </td>`;
    const mainRow = salaried
      ? `<tr${isExpanded ? ' class="cm-pos-row-expanded"' : ''}>${roleCell}${typeCell}
        <td class="hub-num"><span class="cm-pos-money"><span>$</span><input class="hub-input hub-num" type="text" inputmode="decimal" value="${money0(p.annual_salary)}" data-field-commit="change" data-array="shifts.positions" data-idx="${i}" data-field="annual_salary" data-type="currency" title="Annual salary" /></span></td>
        ${pct('benefit_load_pct', defBenefit, 'Benefit load % for this role. Blank = the deal-wide total above.')}
        ${pct('bonus_pct', defBonus, 'Bonus % for this role. Blank = the deal-wide bonus.')}
        ${usedCell}${actCell}</tr>`
      : `<tr${isExpanded ? ' class="cm-pos-row-expanded"' : ''}>${roleCell}${typeCell}
        <td><select class="hub-input cm-pos-sel" data-array="shifts.positions" data-idx="${i}" data-field="employment_type">
          <option value="permanent"${(p.employment_type || 'permanent') === 'permanent' ? ' selected' : ''}>Permanent</option>
          <option value="temp_agency"${isTemp ? ' selected' : ''}>Temp</option>
          <option value="contractor"${p.employment_type === 'contractor' ? ' selected' : ''}>Contractor</option>
        </select></td>
        <td class="hub-num"><span class="cm-pos-money"><span>$</span><input class="hub-input hub-num" type="text" inputmode="decimal" value="${money2(p.hourly_wage)}" data-field-commit="change" data-array="shifts.positions" data-idx="${i}" data-field="hourly_wage" data-type="currency" title="Starting hourly wage (before benefit load)" /></span></td>
        <td class="hub-num">${isTemp
          ? `<input class="hub-input hub-num cm-pos-num" type="number" step="1" min="0" max="100" value="${p.temp_markup_pct || 0}" data-field-commit="change" data-array="shifts.positions" data-idx="${i}" data-field="temp_markup_pct" data-type="number" title="Temp agency markup on the base wage" />`
          : '<span class="u-faint" title="Temp markup applies to Temp roles only">—</span>'}</td>
        ${pct('benefit_load_pct', defBenefit, 'Benefit load % for this role. Blank = the deal-wide total above.')}
        ${pct('bonus_pct', defBonus, 'Bonus % for this role. Blank = the deal-wide bonus.')}
        ${usedCell}${actCell}</tr>`;
    if (!isExpanded) return mainRow;
    const cols = salaried ? 7 : 9;
    return mainRow + `
    <tr class="cm-pos-notes-row"><td colspan="${cols}">
      <textarea class="hub-input cm-pos-notes-textarea" rows="2"
        placeholder="e.g., 1 per 2-shift 8K-order/day op · backfilled by Group Leads"
        data-array="shifts.positions" data-idx="${i}" data-field="notes"
        data-field-commit="change">${_esc(p.notes || '')}</textarea>
    </td></tr>`;
  };
  const visible = (p) => useOf(p) > 0 || _posShowUnused || _posRecentIds.has(p.id) || _expandedPositionIds.has(p.id);
  const indexed = positions.map((p, i) => ({ p, i }));
  const byUseThenName = (x, y) => (useOf(y.p) > 0) - (useOf(x.p) > 0)
    || (x.p.category === y.p.category ? 0 : (x.p.category === 'direct' ? -1 : 1))
    || String(x.p.name || '').localeCompare(String(y.p.name || ''));
  const hourly = indexed.filter(x => !x.p.is_salaried).sort(byUseThenName);
  const salariedRows = indexed.filter(x => x.p.is_salaried).sort(byUseThenName);
  const inUseCount = positions.filter(p => useOf(p) > 0).length;
  const unusedCount = positions.length - inUseCount;
  const posTable = (rows, kind) => {
    const shown = rows.filter(x => visible(x.p));
    if (!shown.length) return '';
    const head = kind === 'salaried'
      ? `<th>Role</th><th style="width:92px;">Type</th><th class="hub-num" style="width:128px;">Annual salary</th><th class="hub-num" style="width:76px;" title="Blank = the deal-wide benefit load (shown in grey)">Benefits %</th><th class="hub-num" style="width:64px;" title="Blank = the deal-wide bonus (shown in grey)">Bonus %</th><th class="hub-num" style="width:58px;">Used by</th><th style="width:76px;"></th>`
      : `<th>Role</th><th style="width:92px;">Type</th><th style="width:120px;">Employment</th><th class="hub-num" style="width:92px;">Wage $/hr</th><th class="hub-num" style="width:60px;">Temp %</th><th class="hub-num" style="width:76px;" title="Blank = the deal-wide benefit load (shown in grey)">Benefits %</th><th class="hub-num" style="width:64px;" title="Blank = the deal-wide bonus (shown in grey)">Bonus %</th><th class="hub-num" style="width:58px;">Used by</th><th style="width:76px;"></th>`;
    return `<div class="cm-pos-group">
      <div class="cm-pos-gh">${kind === 'salaried' ? 'Salaried roles' : 'Hourly roles'} <span>${shown.length}${shown.length < rows.length ? ` of ${rows.length}` : ''}</span></div>
      <div class="cm-pos-scroll"><table class="hub-datatable hub-datatable--dense cm-pos-table"><thead><tr>${head}</tr></thead>
      <tbody>${shown.map(x => posRow(x.p, x.i)).join('')}</tbody></table></div>
    </div>`;
  };

  return `
    <div class="cm-wide-layout">
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Labor Factors</div>
        <div class="cm-section-desc">Global labor economics (PTO, holidays, benefit load, overtime, shift premiums) + the <strong>position catalog</strong> that drives per-activity rates in the Labor section. Change a position's wage here and every labor line using that position updates automatically.</div>
      </div>
    </div>

    <!-- Shift Structure — same card as on Shift Planning. Surfaced here too
         because these fields are the most fundamental labor-calc inputs: they
         define operating hrs/yr, which is the denominator for every FTE and
         every annual_hours rollup. Editing in either location updates the
         same model.shifts.* fields via data-field. (Brock 2026-04-22 EVE.) -->
    <div class="mb-4">
      ${shiftPlannerUi.renderStructureCard(model.shifts, { mount: 'labor' })}
    </div>

    <!-- Wage Factors (shift premiums, PTO, holiday hours) -->
    <!-- 2026-04-22 IA reshuffle: this card used to be called "Shift
         Structure" and held shifts/day + workweek pattern. Those fields
         moved to Shift Planner. What remains is pure wage-factor
         economics — premiums + paid-time-off hours that drive the
         Productive Hours tile. -->
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin:0 0 12px;gap:12px;">
        <div class="text-subtitle u-m0">Wage Factors</div>
        <span class="hub-field__hint">US FT reference: 2,080 paid hrs / FTE. PTO &amp; holiday hours subtract to give Productive.</span>
      </div>
      <!-- IA 2026-04-22: Shifts/Day + Workweek Pattern moved to Shift Planner
           under "Shift Structure" card. Labor Factors retains only labor
           COSTING: premiums, PTO, holiday, benefit load, OT, turnover,
           position catalog. -->
      <!-- Row 1: shift wage premiums -->
      <div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:12px;margin-bottom:12px;">
        <div class="hub-field">
          <label class="hub-field__label" title="Pay premium applied to 2nd-shift hours. Shift structure (shifts/day, workweek pattern) lives on Shift Planner.">2nd Shift Premium %</label>
          <input class="hub-input" type="number" value="${s.shift2Premium || 0}" min="0" max="50" step="0.5" data-field="shifts.shift2Premium" data-type="number" data-field-commit="change" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Pay premium applied to 3rd-shift hours. Shift structure (shifts/day, workweek pattern) lives on Shift Planner.">3rd Shift Premium %</label>
          <input class="hub-input" type="number" value="${s.shift3Premium || 0}" min="0" max="50" step="0.5" data-field="shifts.shift3Premium" data-type="number" data-field-commit="change" />
        </div>
        <div></div>
        <div></div>
      </div>
      <!-- Row 2: PTO + Holiday hours (the inputs that drive Productive) -->
      <div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:12px;margin-bottom:12px;">
        <div class="hub-field">
          <label class="hub-field__label" title="Paid Time Off (vacation + personal days) — hours per FTE per year. Default 80 = 10 days × 8 hrs. Typical 80-120. Editable per region/role. Subtracts from 2,080 paid hours → Productive.">PTO Hours / Year</label>
          <input class="hub-input" type="number" min="0" max="400" step="8" value="${ptoHrs}" data-field="shifts.ptoHoursPerYear" data-type="number" data-field-commit="change" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Paid holidays — hours per FTE per year. Default 64 = 8 holidays × 8 hrs. Some regions observe more/fewer. Subtracts from 2,080 paid hours → Productive.">Holiday Hours / Year</label>
          <input class="hub-input" type="number" min="0" max="200" step="8" value="${holidayHrs}" data-field="shifts.holidayHoursPerYear" data-type="number" data-field-commit="change" />
        </div>
        <div></div>
        <div></div>
      </div>
      <!-- Row 3: tiles with inline math -->
      <div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px;">
        <div class="cm-opshours-card u-m0" title="US FT standard — 2,080 paid hrs/yr per FTE. Constant across all facility patterns (8×5×52, 4×10, 24/7-with-rotation all sum to 2,080).">
          <div class="cm-opshours-card__label">Annual Paid Hours / FTE</div>
          <div class="cm-opshours-card__value">${paidHrs.toLocaleString()}</div>
          <div class="cm-opshours-card__formula">US FT standard</div>
        </div>
        <div class="cm-opshours-card u-m0" title="2,080 − PTO hrs (${ptoHrs}) − Holiday hrs (${holidayHrs}) = ${productiveHrs}.">
          <div class="cm-opshours-card__label">Productive Hours / FTE</div>
          <div class="cm-opshours-card__value" style="color:var(--ies-orange,#ff3a00);">${productiveHrs.toLocaleString()}</div>
          <div class="cm-opshours-card__formula">= 2,080 − ${ptoHrs} PTO − ${holidayHrs} Holiday</div>
        </div>
      </div>
    </div>

    <!-- Benefit Load + Global Economics -->
    <!-- Brock 2026-04-21 pm: Wage Load → Benefit Load (rename) + segmented
         into 5 buckets (Payroll Taxes / Workers Comp / Health & Welfare /
         Retirement / Other Leave & Misc). Total drives the calc engine.
         Year-scheduled schedule removed; per-position overrides live in
         the Position Catalog below.
         PTO + Holiday are now hour inputs (default 80 / 64). No
         Holiday Treatment dropdown — hours always subtract from 2,080. -->
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <div>
          <div class="text-subtitle u-m0">Benefit Load %</div>
          <div class="hub-field__hint">Employer-side loaded costs on top of base wage. Buckets sum to the Total below. Per-position overrides live in the Position Catalog.</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;padding:6px 12px;background:var(--ies-gray-50);border:1px solid var(--ies-gray-200);border-radius:6px;">
          <span style="font-size:11px;text-transform:uppercase;color:var(--ies-gray-500);letter-spacing:0.5px;">Total Benefit Load</span>
          <strong style="font-size:16px;color:var(--ies-blue);">${benefitLoadTotalPct.toFixed(2)}%</strong>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(5, minmax(0, 1fr));gap:12px;">
        <div class="hub-field">
          <label class="hub-field__label" title="FICA (7.65%) + FUTA + SUTA. Employer share of payroll taxes on base wage + OT + bonus.">Payroll Taxes %</label>
          <input class="hub-input" type="number" min="0" max="20" step="0.25" value="${lc.benefitLoadPayrollTaxesPct ?? 8.5}" data-field="laborCosting.benefitLoadPayrollTaxesPct" data-type="number" data-recompute-benefit-load="true" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Workers' compensation insurance. Varies by state + job risk class (warehouse typical 2.5-5%).">Workers Comp %</label>
          <input class="hub-input" type="number" min="0" max="15" step="0.25" value="${lc.benefitLoadWorkersCompPct ?? 3.5}" data-field="laborCosting.benefitLoadWorkersCompPct" data-type="number" data-recompute-benefit-load="true" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Medical + dental + vision + employer-paid life/LTD. Typical 8-12% for 3PL. Higher for salaried.">Health &amp; Welfare %</label>
          <input class="hub-input" type="number" min="0" max="25" step="0.25" value="${lc.benefitLoadHealthWelfarePct ?? 10}" data-field="laborCosting.benefitLoadHealthWelfarePct" data-type="number" data-recompute-benefit-load="true" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="401(k) match + profit sharing. Typical 3-6%. Often higher for salaried positions.">Retirement %</label>
          <input class="hub-input" type="number" min="0" max="15" step="0.25" value="${lc.benefitLoadRetirementPct ?? 4}" data-field="laborCosting.benefitLoadRetirementPct" data-type="number" data-recompute-benefit-load="true" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Paid sick accrual, bereavement, jury duty, EAP, tuition assistance, disability. Anything not PTO/holidays and not captured elsewhere.">Other Leave &amp; Misc %</label>
          <input class="hub-input" type="number" min="0" max="15" step="0.25" value="${lc.benefitLoadOtherPct ?? 6}" data-field="laborCosting.benefitLoadOtherPct" data-type="number" data-recompute-benefit-load="true" />
        </div>
      </div>
    </div>

    <!-- Labor Economics -->
    <!-- Brock 2026-04-21 pm: renamed from "Global Labor Economics" and
         trimmed. PTO + Holiday moved up into Shift Structure (they drive the
         Productive Hours tile). This card holds rate/productivity factors
         that feed cost math downstream but don't affect paid/productive hours. -->
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:12px;">
        <div class="text-subtitle u-m0">Labor Economics</div>
        <span class="hub-field__hint">Rate + productivity factors. Per-position overrides live in the catalog below.</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:12px;">
        <div class="hub-field">
          <label class="hub-field__label" title="Planned bonus pay as % of base wage. Blend across all roles.">Bonus %</label>
          <input class="hub-input" type="number" min="0" max="50" step="0.25" value="${s.bonusPct ?? 5}" data-field="shifts.bonusPct" data-type="number" data-field-commit="change" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Planned overtime hours as % of regular. Each OT hour costs 1.5×. Typical 3-8%. Hourly-nonexempt only — salary roles are exempt (doc §3.4).">Overtime %</label>
          <input class="hub-input" type="number" min="0" max="50" step="0.5" value="${lc.overtimePct ?? 5}" data-field="laborCosting.overtimePct" data-type="number" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Annual % of workforce turning over — drives recruiting/onboarding cost. 3PL typical 40-80%.">Turnover %</label>
          <input class="hub-input" type="number" min="0" max="150" step="1" value="${lc.turnoverPct ?? 45}" data-field="laborCosting.turnoverPct" data-type="number" />
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="PF&amp;D haircut applied to UPH (not hours) per doc §2.1. Captures personal allowance, fatigue, delay, paid breaks, activity-switching. Reference 85%. Range 75-90%.">Direct Utilization %</label>
          <input class="hub-input" type="number" min="50" max="100" step="0.5" value="${s.directUtilization ?? 85}" data-field="shifts.directUtilization" data-type="number" data-field-commit="change" />
        </div>
      </div>
    </div>

    <!-- Workforce strategy (2026-07-14, Brock ruling): perm mix + agency
         markup are DEAL-WIDE attributes. Both write the project's heuristic
         overrides (perm_mix_pct / temp_markup_pct) — the SAME knobs the
         Assumptions register shows, one mechanism with two surfaces. -->
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:12px;">
        <div class="text-subtitle u-m0">Workforce Strategy <span style="font-size:11px;font-weight:500;color:var(--ies-gray-400);">(deal-wide)</span></div>
        <span class="hub-field__hint">Applies to every labor line. Also visible in the Assumptions register; What-If's temp-share lever shifts the mix transiently.</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:12px;">
        <div class="hub-field">
          <label class="hub-field__label" title="% of direct-labor hours staffed by permanent employees; the remainder is priced as temp agency at the agency markup (no wage load).">Perm Mix %</label>
          <input class="hub-input" type="number" min="0" max="100" step="5" value="${heuristicOverrides['perm_mix_pct'] ?? ''}" placeholder="100" data-lf-heuristic="perm_mix_pct" />
          <div class="hub-field__hint">${heuristicOverrides['perm_mix_pct'] != null && heuristicOverrides['perm_mix_pct'] !== '' ? `${100 - Number(heuristicOverrides['perm_mix_pct'])}% of hours priced as temp` : 'Blank = house default (100% permanent)'}</div>
        </div>
        <div class="hub-field">
          <label class="hub-field__label" title="Agency markup on base wage for the temp share. Explicit values here outrank the market profile's temp premium.">Agency Markup %</label>
          <input class="hub-input" type="number" min="0" max="100" step="1" value="${heuristicOverrides['temp_markup_pct'] ?? ''}" placeholder="${scenarios.DEFAULT_TEMP_MARKUP_PCT}" data-lf-heuristic="temp_markup_pct" />
          <div class="hub-field__hint">Blank = market profile, else house ${scenarios.DEFAULT_TEMP_MARKUP_PCT}%</div>
        </div>
      </div>
    </div>

    <!-- Position Catalog (2026-12-08 rebuild) -->
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <div>
          <div class="text-subtitle u-m0">Position Catalog</div>
          <div class="hub-field__hint">The wage authority: change a role's pay here and every labor line using it updates. Grey italic values are deal-wide defaults. <strong>${inUseCount}</strong> role${inUseCount === 1 ? '' : 's'} in use on this deal${unusedCount ? ` · ${unusedCount} more in the catalog` : ''}.</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${unusedCount ? `<button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="toggle-unused-positions">${_posShowUnused ? 'Hide unused roles' : `Show ${unusedCount} unused role${unusedCount === 1 ? '' : 's'}`}</button>` : ''}
          <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="replace-with-standard-positions" title="Wipe current positions and seed the ${STANDARD_POSITIONS.length}-role standard catalog. Existing labor lines will unlink from removed positions — re-select them from the dropdown.">↺ Replace with Standard Roles</button>
          <button class="hub-btn hub-btn-primary hub-btn-sm" data-action="add-position">+ Add Position</button>
        </div>
      </div>
      ${positions.length === 0
        ? `<div style="text-align:center;padding:18px;color:var(--ies-gray-400);"><em>No positions yet. Click <strong>↺ Replace with Standard Roles</strong> to seed the ${STANDARD_POSITIONS.length}-role catalog, or <strong>+ Add Position</strong> to build manually.</em></div>`
        : (posTable(hourly, 'hourly') + posTable(salariedRows, 'salaried')
           || `<div class="u-cap u-muted" style="padding:12px 2px;">No roles are in use yet — pick positions on labor lines, or click <strong>Show ${unusedCount} unused roles</strong>.</div>`)}
    </div>
    <style>
      .cm-pos-group{margin-top:6px;}
      .cm-pos-group + .cm-pos-group{margin-top:18px;}
      .cm-pos-gh{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ies-gray-600,#57534e);margin:0 0 6px 2px;}
      .cm-pos-gh span{font-weight:600;color:var(--ies-gray-400,#a8a29e);margin-left:6px;letter-spacing:0;}
      .cm-pos-scroll{max-height:520px;overflow:auto;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:10px;}
      .cm-pos-table{width:100%;min-width:820px;margin:0;table-layout:fixed;}
      .cm-pos-table thead th{position:sticky;top:0;z-index:1;background:var(--ies-gray-50,#fafaf9);white-space:nowrap;}
      .cm-pos-table td{vertical-align:middle;}
      .cm-pos-role{display:flex;align-items:center;gap:6px;}
      .cm-pos-role .hub-input{flex:1;min-width:0;font-weight:600;}
      .cm-pos-ibtn{border:0;background:none;cursor:pointer;color:var(--ies-gray-300,#d6d3d1);font-size:14px;line-height:1;padding:2px;}
      .cm-pos-ibtn--on{color:var(--ies-blue,#0047AB);}
      .cm-pos-ibtn--open{color:var(--ies-orange,#ff3a00);}
      .cm-pos-table select.hub-input.cm-pos-sel{width:100%;min-width:0;padding:4px 0 4px 4px;font-size:12px;text-overflow:clip;}
      .cm-pos-table input.hub-input.cm-pos-num{width:100%;padding:4px 5px;text-align:right;font-size:12.5px;}
      .cm-pos-table input.hub-input.cm-pos-num::placeholder{color:var(--ies-gray-400,#a8a29e);font-style:italic;}
      .cm-pos-table .cm-pos-money input.hub-input{padding:4px 5px;}
      .cm-pos-role .hub-input{padding-left:6px;padding-right:6px;}
      .cm-pos-table td{padding-left:6px;padding-right:6px;}
      .cm-pos-table th{padding-left:6px;padding-right:6px;}
      .cm-pos-money,.cm-pos-pct{display:inline-flex;align-items:center;gap:3px;justify-content:flex-end;width:100%;}
      .cm-pos-money span,.cm-pos-pct span{color:var(--ies-gray-400,#a8a29e);font-size:12px;}
      .cm-pos-money .hub-input{width:100%;max-width:96px;text-align:right;}
      .cm-pos-pct .hub-input{width:100%;max-width:58px;text-align:right;}
      .cm-pos-pct .hub-input::placeholder{color:var(--ies-gray-400,#a8a29e);font-style:italic;}
      .cm-pos-def{font-size:10px;color:var(--ies-gray-400,#a8a29e);text-align:right;margin-top:1px;}
      .cm-pos-used{white-space:nowrap;font-variant-numeric:tabular-nums;}
      .cm-pos-act{white-space:nowrap;text-align:right;}
      .cm-pos-swap{border:1px solid var(--ies-gray-200,#e7e5e4);background:#fff;border-radius:6px;font-size:10.5px;padding:2px 5px;cursor:pointer;color:var(--ies-gray-600,#57534e);margin-right:4px;}
      .cm-pos-swap:hover{border-color:var(--ies-orange,#ff3a00);color:var(--ies-orange,#ff3a00);}
      .cm-pos-notes-row td{background:var(--ies-gray-50,#fafaf9);padding:8px 12px;}
      .cm-pos-notes-textarea{width:100%;min-height:52px;resize:vertical;font-family:inherit;font-size:13px;}
    </style>
    </div>
  `;
}

// ============================================================
// SECTIONS 6-13: Stub renderers (will be fully built out)
// ============================================================

/**
 * Recompute annual_hours from volume and base_uph for a labor line in place.
 * Mirrors v2 behavior where picking a MOST template or editing volume/UPH
 * drives Hrs/Yr = volume / base_uph (no PFD applied — shifts handle allowance elsewhere).
 * @param {any} line
 */
function recomputeLineHours(line) {
  const v = line.volume || 0;
  const u = line.base_uph || 0;
  line.annual_hours = u > 0 ? v / u : 0;
}

/**
 * Brock 2026-04-20 — Effective UPH per Labor Build-Up Logic doc §2.1:
 * base_uph × direct_utilization × (productivity_pct/100). This is the
 * "PF&D haircut on UPH" path the doc flags as the #1 hours-chain gap.
 *
 * Reads shifts.directUtilization as percent (85), defaults to 85; reads
 * line.productivity_pct (defaults 100 = no adjustment). Returns 0 for
 * lines without a base_uph so the UI can show em-dash.
 * @param {any} line
 * @returns {number}
 */
function effectiveUphForLine(line) {
  const baseUph = Number(line.base_uph) || 0;
  if (baseUph === 0) return 0;
  const s = model.shifts || {};
  const utilFrac = ((Number(s.directUtilization) || 85)) / 100;
  const prodFrac = ((Number(line.productivity_pct) || 100)) / 100;
  return baseUph * utilFrac * prodFrac;
}

/**
 * Brock 2026-04-20 — Labor position cell. Renders a dropdown backed by
 * the Labor Factors position catalog. Selecting a position pulls its
 * hourly_wage → line.hourly_rate, employment_type, and temp_markup.
 * Existing per-line rate stays as an override path (editable in the Rate
 * column); selecting "— None —" leaves position_id null.
 *
 * category filter: 'direct' shows direct positions; 'indirect' shows the
 * indirect subset. Keeps each dropdown lean.
 */
// 2026-07-14 (Brock ruling — the position catalog is the wage authority):
// pull position attrs onto the line so existing calc paths (which read
// line.hourly_rate / line.employment_type / line.temp_agency_markup_pct /
// line.burden_pct) stay defensible. Salaried roles pull annual_salary;
// hourly roles pull hourly_wage. Used on position ASSIGN, on catalog EDITS
// (re-applied to every line holding the position), and by the detail pane's
// Adopt action for legacy diverged rates.
function _applyPositionToLine(line, p) {
  if (p.is_salaried) {
    line.hourly_rate = 0;
    line.annual_salary = Number(p.annual_salary) || 0;
    line.pay_type = 'salary';
  } else {
    line.hourly_rate = Number(p.hourly_wage) || 0;
    line.pay_type = 'hourly';
  }
  line.employment_type = p.employment_type || 'permanent';
  if (p.employment_type === 'temp_agency') {
    line.temp_agency_markup_pct = Number(p.temp_markup_pct) || 0;
  }
  // Per-position Benefit Load override (Brock 2026-04-21 pm). Null =
  // inherit global; any number overrides burden_pct for this line.
  if (p.benefit_load_pct != null && p.benefit_load_pct !== '') {
    line.burden_pct = Number(p.benefit_load_pct) || 0;
  } else {
    line.burden_pct = null; // clear per-line override so global applies
  }
}

function renderPositionCell(line, idx, categoryFilter) {
  const positions = (model.shifts && model.shifts.positions) || [];
  const eligible = positions.filter(p => {
    if (categoryFilter === 'indirect') return p.category === 'indirect';
    return p.category !== 'indirect'; // 'direct' → anything not flagged indirect
  });
  const current = line.position_id || '';
  return `
    <select style="width:150px;font-size:11px;" data-whatif-position="${idx}" data-labor-kind="${categoryFilter}" title="Pick a role from the Position Catalog on Labor Factors. Rate pulls from the position.">
      <option value=""${current ? '' : ' selected'}>— Manual —</option>
      ${eligible.map(p => `
        <option value="${p.id}"${current === p.id ? ' selected' : ''}>
          ${_esc(p.name)}${p.employment_type === 'temp_agency' ? ' · Temp' : ''} · $${(p.hourly_wage || 0).toFixed(2)}
        </option>
      `).join('')}
    </select>
  `;
}

// ---- MOST schema accessors -------------------------------------------------
// ref_most_templates uses activity_name / units_per_hour_base / total_tmu_base
// (not the `name`/`base_uph`/`tmu_total` v3 types.js declared). These helpers
// read both shapes so we stay robust if the schema is normalized later.
const mostTplName = (t) => t?.activity_name || t?.name || t?.wms_transaction || '';
const mostTplUph  = (t) => Number(t?.units_per_hour_base || t?.base_uph || 0);
const mostTplTmu  = (t) => Number(t?.total_tmu_base || t?.tmu_total || 0);
// ref_most_elements uses sequence_order / element_name / tmu_value
const mostElSeq  = (e) => (e?.sequence_order ?? e?.sequence ?? 0);
const mostElName = (e) => e?.element_name || e?.description || '';
const mostElTmu  = (e) => Number(e?.tmu_value || e?.tmu || 0);

/**
 * Render the per-row MOST Template picker cell (v3 port of v2 _mostSelectHtml).
 * Groups templates by process_area in canonical warehouse-flow order.
 * When a template is assigned, shows:
 *  • ⓘ info button (view template details modal)
 *  • "Override" badge + ↺ reset button when line.base_uph diverges from template.base_uph
 * @param {any} line
 * @param {number} idx
 */
/**
 * Render the Volume cell for a direct-labor row.
 *
 * S7d (2026-07-28) — sources are CHANNEL-KEY references
 * ({ channelKey, figure }, resolved via channelCalc.resolveVolumeSource),
 * replacing the retired volumeLines-index shape. Semantics per Brock's S7d
 * ruling: COPY-AT-SELECTION — picking (or re-syncing) copies the resolved
 * figure into line.volume; nothing reprices silently afterward. When the
 * source figure drifts from the copied value (>0.5%), an amber drift chip
 * (provenance grammar) surfaces it with a one-click ↺ re-sync.
 */
function renderLaborVolumeCell(line, idx) {
  const channels = channelCalc.getChannels(model);
  const src = (line.volume_source && typeof line.volume_source === 'object') ? line.volume_source : null;
  const resolved = src ? channelCalc.resolveVolumeSource(model, src) : null;
  const selValue = (src && resolved) ? `${src.channelKey}|${src.figure}` : 'custom';
  const figures = channelCalc.VOLUME_SOURCE_FIGURES;
  const optGroup = (key, name) => `<optgroup label="${escapeAttr(name)}">` + figures.map(f => {
    const v = `${key}|${f}`;
    return `<option value="${escapeAttr(v)}"${v === selValue ? ' selected' : ''}>${escapeHtml(name)} · ${f}</option>`;
  }).join('') + '</optgroup>';
  const isMulti = channels.filter(c => !c.hidden).length > 1;
  const groups = [optGroup(channelCalc.VOLUME_SOURCE_ALL, isMulti ? 'All channels' : 'Channel total')]
    .concat(isMulti ? channels.filter(c => !c.hidden).map(c => optGroup(c.key, c.name || c.key)) : [])
    .join('');

  let sourcedHtml = '';
  if (selValue !== 'custom' && resolved) {
    const cur = Number(line.volume) || 0;
    const target = Math.round(resolved.value) || 0;
    const driftFrac = target > 0 ? Math.abs(cur - target) / target : (cur > 0 ? 1 : 0);
    sourcedHtml = `<div style="font-size:10px;color:var(--ies-gray-400);padding-left:4px;">${prov.fxGlyph(`Copied from ${resolved.label}. Copy-at-selection: this line holds ${cur.toLocaleString()} until you re-sync.`)}= ${cur.toLocaleString()}</div>`;
    if (driftFrac > 0.005) {
      sourcedHtml += `<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
        ${prov.provPill('override', `source now ${target.toLocaleString()}`, `${resolved.label} moved since this line copied ${cur.toLocaleString()}. Nothing changes until you re-sync.`)}
        <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="labor-volume-resync" data-idx="${idx}" title="Copy the current ${escapeAttr(resolved.label)} (${target.toLocaleString()}) into this line and recompute hours">↺ re-sync</button>
      </div>`;
    }
  }

  return `
    <div style="display:flex;flex-direction:column;gap:2px;">
      <select style="width:170px;font-size:11px;" data-labor-volume-source data-idx="${idx}" title="Source this line's volume from a channel figure (copies the value; drift shows here) or enter a custom number">
        ${groups}
        <option value="custom"${selValue === 'custom' ? ' selected' : ''}>— Custom —</option>
      </select>
      ${selValue === 'custom'
        ? `<input type="number" value="${line.volume || 0}" style="width:170px;font-size:11px;" data-array="laborLines" data-idx="${idx}" data-field="volume" data-type="number" placeholder="Volume" />`
        : sourcedHtml}
    </div>
  `;
}

/**
 * S7d — count sourced labor lines whose copied volume has drifted >0.5%
 * from their source figure's current value. Drives the re-sync-all button.
 */
function countDriftedLaborVolumes() {
  return (model.laborLines || []).reduce((n, line) => {
    const src = (line && line.volume_source && typeof line.volume_source === 'object') ? line.volume_source : null;
    if (!src) return n;
    const resolved = channelCalc.resolveVolumeSource(model, src);
    if (!resolved) return n;
    const cur = Number(line.volume) || 0;
    const target = Math.round(resolved.value) || 0;
    const driftFrac = target > 0 ? Math.abs(cur - target) / target : (cur > 0 ? 1 : 0);
    return driftFrac > 0.005 ? n + 1 : n;
  }, 0);
}

/**
 * Q4 (2026-04-20) — render a small provenance chip for lines generated by
 * `autoGenerateIndirectLabor`. The chip's visual state tells the user
 * WHERE the number came from at a glance:
 *   - blue "ℹ catalog" when value came from ref_planning_ratios
 *   - amber "ℹ override" when the project overrode the catalog default
 *   - gray "ℹ legacy" when no catalog lookup applied (hardcoded rule)
 *
 * Tooltip spells out the rule, the value used, the legacy fallback value
 * for comparison, and the source citation if available.
 *
 * Shape of line._heuristic (from calc.js):
 *   { code, label, value, source, legacy_value, source_detail, source_date, source_citation }
 *
 * @param {any} line — labor line (direct or indirect) with optional `_heuristic`
 * @returns {string} HTML
 */
function renderHeuristicChip(line, opts = {}) {
  const h = line?._heuristic;
  if (!h) return '';
  const source = h.source || 'legacy';
  const sourceLabel = source === 'catalog'  ? 'catalog'
                    : source === 'override' ? 'override'
                    : source === 'channels' ? 'channels'
                    : 'legacy';
  const sourceColor = source === 'catalog'  ? { bg: '#dbeafe', fg: '#1e40af', border: '#93c5fd' }
                    : source === 'override' ? { bg: '#fef3c7', fg: '#b45309', border: '#fcd34d' }
                    : source === 'channels' ? { bg: '#dcfce7', fg: '#166534', border: '#86efac' }
                    :                          { bg: '#f3f4f6', fg: '#6b7280', border: '#d1d5db' };
  // Build an informative tooltip. Newlines render as line breaks in
  // native `title` on most browsers — good enough for an inline chip.
  const lines = [];
  lines.push(`${h.label || h.code}`);
  lines.push(`Value used: ${h.value}${source !== 'legacy' ? ` (${source})` : ''}`);
  if (h.legacy_value != null && String(h.legacy_value) !== String(h.value)) {
    lines.push(`Legacy default: ${h.legacy_value}`);
  }
  if (h.formula) lines.push(`Formula: ${h.formula}`);
  if (h.driver)  lines.push(`Driver: ${h.driver}`);
  if (h.source_citation) lines.push(`Source: ${h.source_citation}`);
  if (h.source_date) lines.push(`Dated: ${h.source_date}`);
  lines.push('Click for full formula inspector →');
  const tipText = lines.join(' · ');
  // Phase 5.3 — chip is now a button with data-cm-cell="gen:<category>:<code>"
  // so clicks open the existing side-panel inspector. Hover tooltip stays
  // as fallback for users who want the quick read without opening the panel.
  const category = opts.category || 'auto';
  const cellKey = `gen:${category}:${h.code}`;
  const styleBase = `display:inline-flex;align-items:center;gap:2px;background:${sourceColor.bg};color:${sourceColor.fg};border:1px solid ${sourceColor.border};border-radius:10px;padding:1px 6px;font-size:10px;font-weight:600;line-height:1.3;margin-left:6px;white-space:nowrap;cursor:pointer;font-family:inherit;`;
  return `<button type="button" class="cm-heuristic-chip cm-heuristic-chip--clickable" data-cm-cell="${escapeAttr(cellKey)}" data-cm-year="1" style="${styleBase}" title="${escapeAttr(tipText)}" aria-label="${escapeAttr(tipText)}">ℹ ${sourceLabel}</button>`;
}

function renderMostCell(line, idx) {
  const templates = (refData.mostTemplates || []).filter(t => t.is_active !== false);
  const currentId = line.most_template_id || '';
  const currentTpl = currentId
    ? templates.find(t => String(t.id) === String(currentId))
    : null;
  const tplUph = currentTpl ? mostTplUph(currentTpl) : 0;
  const isOverridden = currentTpl
    && (line.base_uph || 0) > 0
    && tplUph > 0
    && Math.abs((line.base_uph || 0) - tplUph) > 0.5;

  // Group templates by process_area
  const groups = {};
  templates.forEach(t => {
    const area = t.process_area || 'Other';
    (groups[area] = groups[area] || []).push(t);
  });
  const areaOrder = ['Receiving', 'Putaway', 'Replenishment', 'Picking', 'Packing', 'Shipping', 'Inventory', 'Returns', 'VAS'];
  const sortedAreas = areaOrder.filter(k => groups[k])
    .concat(Object.keys(groups).filter(k => !areaOrder.includes(k)).sort());

  let optionsHtml = '<option value="">— Select —</option>';
  sortedAreas.forEach(area => {
    optionsHtml += `<optgroup label="${area}">`;
    groups[area].forEach(t => {
      const selected = String(t.id) === String(currentId) ? ' selected' : '';
      let name = mostTplName(t) || `Template ${t.id}`;
      if (name.length > 32) name = name.substring(0, 30) + '…';
      optionsHtml += `<option value="${t.id}"${selected}>${name}</option>`;
    });
    optionsHtml += '</optgroup>';
  });

  const hasTemplate = !!currentTpl;
  const infoBtn = hasTemplate
    ? `<button class="cm-most-icon" data-action="view-most-template" data-idx="${idx}" data-template-id="${currentTpl.id}" title="View template details" style="background:none;border:none;cursor:pointer;padding:2px 4px;color:var(--ies-blue,#0047AB);font-size:14px;">ⓘ</button>`
    : '';
  // When the row's UPH differs from the template's default UPH, style the select
  // with an amber border instead of a separate 'OVERRIDE' chip + orange reset
  // button stacked below. Hover the select to see the template UPH; click the
  // small ↺ to reset. Single row, quieter visual.
  const resetBtn = isOverridden
    ? `<button class="cm-most-icon cm-most-revert" data-action="reset-most-uph" data-idx="${idx}" title="Reset UPH to template default (${Math.round(tplUph)})" aria-label="Reset UPH to template default">↺</button>`
    : '';
  const selectStyle = isOverridden
    ? 'width:150px;font-size:11px;padding:4px 6px;border:1px solid #d97706;background:#fffbeb;'
    : 'width:150px;font-size:11px;padding:4px 6px;';
  const selectTitle = isOverridden
    ? `UPH overridden (template default: ${Math.round(tplUph)}). Click ↺ to reset.`
    : (hasTemplate ? `Template UPH: ${Math.round(tplUph)}` : 'Pick a MOST template to drive labor UPH');

  return `
    <div style="display:flex;align-items:center;gap:2px;">
      <select data-most-select data-idx="${idx}" style="${selectStyle}" title="${selectTitle}">${optionsHtml}</select>
      ${infoBtn}${resetBtn}
    </div>
  `;
}

// ============================================================
// SECTION 5b: SHIFT PLANNING (2026-04-22 — Brock day-1 MVP)
// ============================================================

// 2026-04-22 EVE (Brock): shift-archetypes catalog prefetch removed along with
// the throughput-matrix archetype picker. Grid now seeds Even by default via
// createEvenShiftAllocation in shift-planner-ui.js — no async catalog needed.

function renderShiftPlanning() {
  // Keep the allocation's shift count in sync with model.shifts.shiftsPerDay.
  // (Structure fields live on this same page — 2026-04-22 IA reshuffle — so
  // the resize triggers right after the user edits Shifts / Day inline.)
  shiftPlannerUi.syncAllocationToShifts(model);
  // 2026-12-08: the Monthly Labor View (seasonal FTE, fleet, indirect flex)
  // moved here from the Flow & Labor page — it's about peaks, not line setup.
  return shiftPlannerUi.renderShiftPlanningSection({ model })
    + (_useDShell() ? renderMonthlyLaborViewCard() : '');
}

function renderLabor() {
  // M5 — Labor is V2-only (Brock decision 2026-07-13); V1 retired.
  // M5-Operation — under the D shell the station face is flow-as-face
  // (concept-d Operation canvas); classic keeps the V2 master-detail.
  // Either way there is NO V1 path.
  if (_useDShell()) return renderOperationFace();
  return renderLaborV2();
}

// ============================================================
// M5-OPERATION — flow-as-face (D shell only, 2026-07-13)
// ============================================================

/**
 * Build the per-line entry bags the station-operation module aggregates
 * and renders. Direct lines bin via the OFP classifier (flowLane override
 * → keywords → unclassified); indirect is forced to 'support', mirroring
 * renderOperationalFlow's rule.
 */
function _opBuildEntries(lines, indirects, opHrs, lc) {
  const supportKey = (model.ofpAreas || []).some(a => a.key === 'support') ? 'support' : 'unclassified';
  const direct = lines.map((l, i) => {
    const tpl = l.most_template_id
      ? (refData.mostTemplates || []).find(t => String(t.id) === String(l.most_template_id))
      : null;
    return {
      idx: i,
      areaKey: _classifyAreaFromLine(l),
      isIndirect: false,
      name: l.activity_name || '',
      mostLabel: tpl ? ('MOST · ' + (tpl.activity_name || tpl.code || tpl.name || l.most_template_name || 'template')) : null,
      hasStandard: !!tpl,
      uph: l.base_uph || 0,
      volume: l.volume || 0,
      fte: calc.fte(l, opHrs),
      cost: calc.directLineAnnualSimple(l, lc),
    };
  });
  const indirect = indirects.map((l, i) => ({
    idx: i,
    areaKey: supportKey,
    isIndirect: true,
    name: l.role_name || '',
    mostLabel: null, hasStandard: false, uph: 0, volume: 0,
    fte: l.headcount || 0,
    cost: calc.indirectLineAnnualBreakdown(l, opHrs, lc).total,
  }));
  return direct.concat(indirect);
}

/** Resolve the effective selected area for the Operation face. */
function _opEffectiveArea(agg, entries) {
  if (_opSelectedArea && agg.areas.some(a => a.key === _opSelectedArea)) return _opSelectedArea;
  // Follow the selected labor line's area (covers the just-added-a-line
  // case, where the add handler nulls _opSelectedArea), else biggest
  // direct area by cost, else whatever is first in flow order.
  const selEntry = entries.find(e => !e.isIndirect && e.idx === _selectedLaborIdx);
  if (selEntry && agg.areas.some(a => a.key === selEntry.areaKey)) return selEntry.areaKey;
  const direct = agg.areas.filter(a => !a.isIndirect);
  if (direct.length) return direct.reduce((m, a) => (a.cost > m.cost ? a : m), direct[0]).key;
  return agg.areas[0]?.key || null;
}

/**
 * The Operation station face: flow strip → selected-area lines table →
 * drill-in detail pane (existing Labor V2 detail pane, full-width) →
 * indirect block when Support is selected → Monthly Labor View. The rail
 * inspector follows area/line selection via dl:/oparea: provenance cells.
 */
function renderOperationFace() {
  // 2026-12-08 — Flow & Labor merge (Brock): ONE page, two views of the same
  // lines (Map = the flow canvas, Table = every line by area), ONE editor
  // (side panel, next to the view so the P&L rail stays visible). Replaces
  // the flow strip + per-area table + inline drill AND the separate
  // Operational Flow page with its own pop-up editor.
  const lines = model.laborLines || [];
  const indirects = model.indirectLaborLines || [];
  const opHrs = calc.operatingHours(model.shifts || {});
  const lc = model.laborCosting || (model.laborCosting = {});
  _ofpEnsureAreaRegistry();
  const registry = _ofpRegistry();
  const entries = _opBuildEntries(lines, indirects, opHrs, lc);
  const agg = stationOp.aggregateAreas(entries, registry);

  // Drop a stale drawer target (line deleted, list shrunk).
  if (_opDrawer) {
    const arr = _opDrawer.kind === 'indirect' ? indirects : lines;
    if (!arr[_opDrawer.idx]) _opDrawer = null;
  }
  if (_opDrawer && _opDrawer.kind === 'direct') _selectedLaborIdx = _opDrawer.idx;

  const totalIndirect = indirects.reduce((s, l) => s + calc.indirectLineAnnualSimple(l, opHrs, lc), 0);
  const actions =
    `<button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="add-labor" title="Add a direct labor line">+ Line</button>` +
    `<button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="apply-pfd-haircut" title="Recompute annual_hours using effective UPH (base_uph × Direct Utilization × productivity_pct) per Labor Build-Up Logic doc §2.1.">Apply PF&amp;D Haircut</button>`;

  const viewHtml = _opView === 'table'
    ? stationOp.renderAllLinesTable(agg, entries, { selected: _opDrawer })
      + renderIndirectLaborBlock(opHrs, lc, totalIndirect)
    : renderOperationalFlow({ embedded: true });

  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Flow &amp; Labor</div>
        <div class="cm-section-desc">The operation as a flow of activities, each staffed from its volume and standard. Click any activity to edit it; the P&amp;L on the right updates as you go.</div>
      </div>
    </div>
    ${renderLaborFactorsBanner(lc, model.shifts)}
    <div class="cmop-top">
      ${stationOp.renderViewToggle(_opView, agg.mostBackedPct)}
      <span class="cmop-actions">${actions}</span>
    </div>
    <div class="cmop-split${_opDrawer ? ' cmop-split--open' : ''}">
      <div class="cmop-main">${viewHtml}</div>
      ${_opDrawer ? _opDrawerHtml(lines, indirects, opHrs, lc) : ''}
    </div>
    ${stationOp.operationStyles()}
  `;
}

/** Side-panel editor for one line (direct: the full line editor; indirect: role fields). */
function _opDrawerHtml(lines, indirects, opHrs, lc) {
  if (!_opDrawer) return '';
  if (_opDrawer.kind === 'direct') {
    const l = lines[_opDrawer.idx];
    return `<aside class="cmop-drawer" aria-label="Edit activity">
      <div class="cmop-drawer-hd"><h3>${escapeHtml(l.activity_name || 'New activity')}</h3>
        <button type="button" class="cmop-x" data-op-drawer-close aria-label="Close">×</button></div>
      <div class="hub-master-detail">${renderLaborDetailPane(lines, opHrs, lc)}</div>
    </aside>`;
  }
  const i = _opDrawer.idx;
  const l = indirects[i];
  const buckets = model.pricingBuckets || [];
  const bd = calc.indirectLineAnnualBreakdown(l, opHrs, lc);
  const num = (field, label, attrs = '') => `<div class="hub-field"><label class="hub-field__label">${label}</label>
    <input class="hub-input hub-num" type="number" ${attrs} value="${escapeAttr(String(l[field] || 0))}" data-array="indirectLaborLines" data-idx="${i}" data-field="${field}" data-type="number" data-field-commit="change" /></div>`;
  return `<aside class="cmop-drawer" aria-label="Edit role">
    <div class="cmop-drawer-hd"><h3>${escapeHtml(l.role_name || 'Indirect role')}</h3>
      <button type="button" class="cmop-x" data-op-drawer-close aria-label="Close">×</button></div>
    <div class="cmop-ind">
      <div class="hub-field cmop-ind-wide"><label class="hub-field__label">Role</label>
        <input class="hub-input" value="${escapeAttr(l.role_name || '')}" data-array="indirectLaborLines" data-idx="${i}" data-field="role_name" data-field-commit="change" /></div>
      ${num('headcount', 'Headcount', 'min="0" step="1"')}
      ${l.position_id
        ? `<div class="hub-field"><label class="hub-field__label">Hourly rate</label><div class="hub-detail-readonly hub-num" title="Wage flows from the position — edit it in Labor Factors.">$${(l.hourly_rate || 0).toFixed(2)}</div></div>`
        : num('hourly_rate', 'Hourly rate ($)', 'min="0" step="0.5"')}
      <div class="hub-field cmop-ind-wide"><label class="hub-field__label">Pricing bucket</label>
        <select class="hub-input" data-array="indirectLaborLines" data-idx="${i}" data-field="pricing_bucket">
          <option value=""${!l.pricing_bucket ? ' selected' : ''}>— Unassigned —</option>
          ${buckets.map(b => `<option value="${escapeAttr(b.id)}"${l.pricing_bucket === b.id ? ' selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}
        </select></div>
      ${num('peak_only_hc', 'Peak-only HC', 'min="0" step="1"')}
      ${num('peak_months', 'Peak months', 'min="0" max="12" step="1"')}
      ${num('peak_markup_pct', 'Peak markup %', 'min="0" max="100" step="1"')}
      <div class="hub-field"><label class="hub-field__label">Annual cost</label>
        <div class="hub-detail-readonly hub-num"><b>${calc.formatCurrency(bd.total)}</b>${bd.seasonal > 0 ? ` <span class="u-cap" style="color:var(--ies-orange,#ff3a00);">incl. +${calc.formatCurrency(bd.seasonal, { compact: true })} peak</span>` : ''}</div></div>
      <div class="cmop-ind-wide u-cap u-muted">All roles, Regenerate and delete: Table view → Indirect / Management Labor.</div>
    </div>
  </aside>`;
}

// ============================================================
// v2 LABOR — master-detail layout
// ============================================================

/**
 * Short, human labels for employment types used in the compact master list.
 */
const EMPLOYMENT_CHIP = {
  permanent: { label: 'Permanent', variant: 'brand' },
  temp_agency: { label: 'Temp', variant: 'warn' },
  contractor: { label: 'Contractor', variant: 'info' },
};

function renderLaborV2() {
  const lines = model.laborLines || [];
  const opHrs = calc.operatingHours(model.shifts || {});
  const lc = model.laborCosting || (model.laborCosting = {});
  const totalDirect = lines.reduce((s, l) => s + calc.directLineAnnualSimple(l, lc), 0);
  const totalIndirect = (model.indirectLaborLines || []).reduce((s, l) => s + calc.indirectLineAnnualSimple(l, opHrs, lc), 0);
  const totalFtes = lines.reduce((s, l) => s + calc.fte(l, opHrs), 0);

  // Selected index — clamp and default sensibly
  if (lines.length === 0) _selectedLaborIdx = null;
  else if (_selectedLaborIdx === null || _selectedLaborIdx === undefined || _selectedLaborIdx >= lines.length) {
    _selectedLaborIdx = 0;
  }

  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Labor</div>
        <div class="cm-section-desc">Direct labor (MOST-driven) + indirect/management labor. Cost factors apply across all rows.</div>
      </div>
    </div>

    ${renderLaborFactorsBanner(lc, model.shifts)}
    ${renderLaborKpiStripV2(lines.length, totalFtes, totalDirect, totalIndirect)}

    <!-- Master-detail for Direct Labor -->
    <div style="margin-top:24px;">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px;gap:12px;flex-wrap:wrap;">
        <div>
          <h3 class="hub-section-heading u-m0">Direct Labor</h3>
          <div class="hub-field__hint">Volume sourced from Volumes tab · MOST template drives UPH</div>
        </div>
        <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="apply-pfd-haircut" title="Recompute annual_hours using effective UPH (base_uph × Direct Utilization × productivity_pct) per Labor Build-Up Logic doc §2.1. Corrects the ~15% under-staffing the doc identifies.">Apply PF&amp;D Haircut to Hours</button>
      </div>

      <div class="hub-master-detail">
        ${renderLaborMasterPane(lines, opHrs, lc)}
        ${renderLaborDetailPane(lines, opHrs, lc)}
      </div>
    </div>

    ${renderIndirectLaborBlock(opHrs, lc, totalIndirect)}

    ${renderMonthlyLaborViewCard()}
  `;
}

/**
 * M5-Operation (2026-07-13) — Indirect / Management labor block, extracted
 * verbatim from renderLaborV2 so BOTH faces share it: the classic V2
 * master-detail AND the D-shell Operation face (where it renders when the
 * Support / Indirect area card is selected).
 */
function renderIndirectLaborBlock(opHrs, lc, totalIndirect) {
  return `
    <!-- Indirect Labor — keeps the dense table, which fits fine at 4 columns -->
    <div style="margin-top:28px;">
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px;">
        <div>
          <h3 class="hub-section-heading u-m0">Indirect / Management Labor</h3>
          <div class="hub-field__hint">Burden % set in Labor Costing Factors above${(model.indirectLaborLines || []).length > 0 ? ` · <span class="u-muted">${(model.indirectLaborLines || []).length} rows auto-generated — click Regenerate to replace</span>` : ''}</div>
        </div>
        <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="auto-gen-indirect">${(model.indirectLaborLines || []).length > 0 ? '↻ Regenerate' : '↺ Auto-Generate'}</button>
      </div>

      <div class="hub-card cm-card-flush">
        <table class="hub-datatable hub-datatable--dense">
          <thead>
            <tr>
              <th>Role</th>
              <th style="width:160px;" title="Pull from Labor Factors position catalog (indirect category). Selecting a position cascades wage + employment + markup onto the row.">Position</th>
              <th class="hub-num" style="width:70px;">HC</th>
              <th class="hub-num" style="width:70px;">Rate</th>
              <th style="width:160px;">Pricing Bucket</th>
              <th class="hub-num" style="width:60px;" title="Extra headcount needed only during peak months (temps, seasonal backfill). 0 = no seasonal flex.">Peak HC</th>
              <th class="hub-num" style="width:58px;" title="How many months per year the peak headcount is active. Default 3 for Q4 ecomm peaks.">Peak Mo</th>
              <th class="hub-num" style="width:62px;" title="Temp-agency / short-term markup applied to seasonal headcount's labor cost. Typical 25-35%.">Peak %</th>
              <th class="hub-num" style="width:130px;">Annual Cost</th>
              <th style="width:44px;"></th>
            </tr>
          </thead>
          <tbody>
            ${(() => {
              // Compute indirect seasonal-uplift subtotals so the UI can
              // expose Baseline + Seasonal lines (matches Equipment pattern).
              const indirectBreakdown = (model.indirectLaborLines || []).reduce((acc, l) => {
                const bd = calc.indirectLineAnnualBreakdown(l, opHrs, lc);
                return { baseline: acc.baseline + bd.baseline, seasonal: acc.seasonal + bd.seasonal, total: acc.total + bd.total };
              }, { baseline: 0, seasonal: 0, total: 0 });
              _indirectBreakdownCache = indirectBreakdown; // see tfoot
              return '';
            })()}
            ${(model.indirectLaborLines || []).map((l, i) => {
              const buckets = model.pricingBuckets || [];
              const bd = calc.indirectLineAnnualBreakdown(l, opHrs, lc);
              return `
              <tr>
                <td class="u-nowrap">
                  <input class="hub-input" style="width:calc(100% - 90px);display:inline-block;" value="${escapeAttr(l.role_name || '')}" data-array="indirectLaborLines" data-idx="${i}" data-field="role_name" />
                  ${renderHeuristicChip(l, { category: 'indirect-labor' })}
                </td>
                <td>${renderPositionCell(l, i, 'indirect')}</td>
                <td><input class="hub-input hub-num" type="number" value="${l.headcount || 0}" data-array="indirectLaborLines" data-idx="${i}" data-field="headcount" data-type="number" /></td>
                <td>${l.position_id
                  ? `<div class="hub-detail-readonly hub-num" title="Wage flows from the position — edit it in Labor Factors.">$${(l.hourly_rate || 0).toFixed(2)}</div>`
                  : `<input class="hub-input hub-num" type="number" step="0.5" value="${l.hourly_rate || 0}" data-array="indirectLaborLines" data-idx="${i}" data-field="hourly_rate" data-type="number" />`}</td>
                <td>
                  ${buckets.length === 0
                    ? `<span class="hub-chip hub-chip--danger">no buckets</span>`
                    : `<select class="hub-input" data-array="indirectLaborLines" data-idx="${i}" data-field="pricing_bucket">
                        <option value=""${!l.pricing_bucket ? ' selected' : ''}>— Unassigned —</option>
                        ${buckets.map(b => `<option value="${escapeAttr(b.id)}"${l.pricing_bucket === b.id ? ' selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}
                       </select>`}
                </td>
                <td><input class="hub-input hub-num" type="number" min="0" step="1" value="${l.peak_only_hc || 0}" data-array="indirectLaborLines" data-idx="${i}" data-field="peak_only_hc" data-type="number" /></td>
                <td><input class="hub-input hub-num" type="number" min="0" max="12" step="1" value="${l.peak_months || 0}" data-array="indirectLaborLines" data-idx="${i}" data-field="peak_months" data-type="number" /></td>
                <td><input class="hub-input hub-num" type="number" min="0" max="100" step="1" value="${l.peak_markup_pct || 0}" data-array="indirectLaborLines" data-idx="${i}" data-field="peak_markup_pct" data-type="number" /></td>
                <td class="hub-num u-semibold" title="${bd.seasonal > 0 ? `Baseline ${calc.formatCurrency(bd.baseline)} + Seasonal ${calc.formatCurrency(bd.seasonal)}` : 'Baseline only'}">
                  ${calc.formatCurrency(bd.total)}${bd.seasonal > 0 ? `<span style="display:block;font-size:10px;color:var(--ies-orange, #ff3a00);font-weight:600;">+${calc.formatCurrency(bd.seasonal, {compact:true})} peak</span>` : ''}
                </td>
                <td><button class="cm-delete-btn" data-action="delete-indirect" data-idx="${i}" aria-label="Delete">×</button></td>
              </tr>
            `;
            }).join('')}
            ${(model.indirectLaborLines || []).length === 0
              ? `<tr><td colspan="10" style="padding:24px;text-align:center;color:var(--ies-gray-400);font-size:12px;">No indirect labor yet. Click <strong>Auto-Generate</strong> above, or add a role manually.</td></tr>`
              : ''}
          </tbody>
          ${(model.indirectLaborLines || []).length > 0 ? `
            <tfoot>
              ${_indirectBreakdownCache && _indirectBreakdownCache.seasonal > 0 ? `
                <tr style="background:rgba(217,119,6,0.06);">
                  <td colspan="8" style="padding:8px 12px;font-size:12px;font-weight:600;color:var(--ies-orange, #ff3a00);">↳ Seasonal Uplift (temp / short-term during peak months)</td>
                  <td class="hub-num" style="padding:8px 12px;font-weight:600;color:var(--ies-orange, #ff3a00);">+${calc.formatCurrency(_indirectBreakdownCache.seasonal)}</td>
                  <td></td>
                </tr>
                <tr>
                  <td colspan="8" style="padding:6px 12px;font-size:12px;color:var(--ies-gray-500);">Baseline year-round</td>
                  <td class="hub-num" style="padding:6px 12px;font-size:12px;color:var(--ies-gray-500);">${calc.formatCurrency(_indirectBreakdownCache.baseline)}</td>
                  <td></td>
                </tr>
              ` : ''}
              <tr style="background:var(--ies-gray-50);font-weight:700;">
                <td colspan="8" style="padding:10px 12px;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:var(--ies-gray-600);">Total Indirect${_indirectBreakdownCache && _indirectBreakdownCache.seasonal > 0 ? ' (baseline + seasonal)' : ''}</td>
                <td class="hub-num" style="padding:10px 12px;">${calc.formatCurrency(totalIndirect)}</td>
                <td></td>
              </tr>
            </tfoot>` : ''}
        </table>
      </div>
      <div class="u-mt-2"><button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="add-indirect">+ Add Indirect Role</button></div>
    </div>
  `;
}

// ============================================================
// Monthly Direct Labor View (Brock 2026-04-20)
// ============================================================

/**
 * Build a Monthly Direct Labor card that surfaces peak / avg / min FTE
 * across the contract term, per-MHE-type fleet counts implied by shift
 * structure, same for IT devices, and the seasonal indirect-staffing
 * implication. Appended below Indirect Labor in the Labor section.
 */
function renderMonthlyLaborViewCard() {
  const lines = model.laborLines || [];
  if (lines.length === 0) return '';
  const shifts = model.shifts || {};
  const shiftsPerDay = Math.max(1, Math.floor(shifts.shiftsPerDay || 1));
  // M2 (2026-07-10) — MLV comes from the shared recompute seam (memoized,
  // indirect-generator variant). Periods synthesis + calcHeur resolution
  // moved to compute-all.js getMlv().
  const view = computeAll(_computeCtx()).getMlv(true);
  if (!view) return '';
  const { summary, months } = view;
  const { direct, byMhe, byIt, indirect } = summary;

  // ── PER-YEAR SCOPE (Brock 2026-04-20) ─────────────────────────────
  // Flat 60-month sparkline conflated seasonality (intra-year) with
  // volume growth (year-over-year). Chart now defaults to a single year
  // so the J-D seasonality curve is legible. Year pills + "All" toggle.
  const nContractYears = Math.max(1, Math.ceil(months.length / 12));
  if (_mlvViewYear > nContractYears) _mlvViewYear = 1;
  const selectedYear = _mlvViewYear; // 0 = All, 1..N = that year
  const monthsInView = selectedYear === 0
    ? months
    : months.filter(m => Math.floor(m.period_index / 12) === selectedYear - 1);

  // Scoped peak / avg / min (replaces contract-wide numbers in KPI strip
  // when a single year is selected).
  let scopePeakFte = 0, scopePeakLabel = '';
  let scopeMinFte  = Number.POSITIVE_INFINITY, scopeMinLabel = '';
  let scopeSumFte  = 0;
  for (const m of monthsInView) {
    if (m.total_fte > scopePeakFte) { scopePeakFte = m.total_fte; scopePeakLabel = m.label; }
    if (m.total_fte < scopeMinFte)  { scopeMinFte  = m.total_fte; scopeMinLabel  = m.label; }
    scopeSumFte += m.total_fte;
  }
  if (!Number.isFinite(scopeMinFte)) scopeMinFte = 0;
  const scopeAvgFte = monthsInView.length > 0 ? scopeSumFte / monthsInView.length : 0;

  // Baseline band = min-month FTE in view. Seasonal wedge = total - baseline.
  // Bars are stacked: gray baseline on bottom (year-round FTE you need
  // regardless) + orange wedge on top (short-term flex during peak months).
  const baseline = scopeMinFte;
  const chartMax = Math.max(1, scopePeakFte);

  // Year pills — Y1..YN + "All". N based on labor lines' period coverage.
  const yearPills = nContractYears > 1 ? `
    <div class="cm-mlv-year-pills" role="tablist" aria-label="Contract year">
      ${Array.from({ length: nContractYears }, (_, i) => i + 1).map(y => `
        <button class="cm-mlv-year-pill${selectedYear === y ? ' is-active' : ''}" role="tab"
                aria-selected="${selectedYear === y}" data-action="set-mlv-year" data-idx="${y}"
                title="Year ${y} of the contract">Y${y}</button>
      `).join('')}
      <button class="cm-mlv-year-pill${selectedYear === 0 ? ' is-active' : ''}" role="tab"
              aria-selected="${selectedYear === 0}" data-action="set-mlv-year" data-idx="0"
              title="All ${nContractYears} contract years — useful for seeing year-over-year growth on top of seasonality">All</button>
    </div>
  ` : '';

  // Chart bars (stacked wedge + baseline).
  const chartBars = monthsInView.map(m => {
    const total  = m.total_fte;
    const wedge  = Math.max(0, total - baseline);
    const basePct  = chartMax > 0 ? (baseline / chartMax) * 100 : 0;
    const wedgePct = chartMax > 0 ? (wedge    / chartMax) * 100 : 0;
    const isPeak = Math.abs(total - scopePeakFte) < 1e-6 && wedge > 0;
    const tip = `${m.label}: ${total.toFixed(1)} FTE`
              + ` (baseline ${baseline.toFixed(1)}`
              + (wedge > 0 ? ` + ${wedge.toFixed(1)} flex` : '')
              + ')';
    return `
      <div class="cm-mlv-bar-col" title="${escapeAttr(tip)}">
        <div class="cm-mlv-bar-wedge${isPeak ? ' is-peak' : ''}" style="height:${wedgePct.toFixed(1)}%;"></div>
        <div class="cm-mlv-bar-base" style="height:${basePct.toFixed(1)}%;"></div>
      </div>
    `;
  }).join('');

  // X-axis labels — month abbreviations for single year, year markers for "All"
  const MONTH_ABBR = ['J','F','M','A','M','J','J','A','S','O','N','D'];
  const xAxis = selectedYear === 0
    ? monthsInView.map(m => {
        // Only label every 12th month (first month of each contract year).
        const isYearStart = (m.period_index % 12) === 0;
        const yearLabel = isYearStart ? `Y${Math.floor(m.period_index / 12) + 1}` : '';
        return `<span class="cm-mlv-axis-label${isYearStart ? ' is-year-start' : ''}">${yearLabel}</span>`;
      }).join('')
    : monthsInView.map(m => {
        const abbr = MONTH_ABBR[(m.calendar_month - 1 + 12) % 12] || '';
        return `<span class="cm-mlv-axis-label">${abbr}</span>`;
      }).join('');

  // Per-type fleet table — one row per MHE type
  const typeRows = (types, labelFn) => {
    const entries = Object.entries(types);
    if (entries.length === 0) {
      return `<tr><td colspan="6" style="text-align:center;color:var(--ies-gray-400);padding:12px;font-size:12px;">No lines assigned to this equipment family.</td></tr>`;
    }
    return entries.map(([type, s]) => `
      <tr>
        <td><strong>${escapeHtml(labelFn ? labelFn(type) : type)}</strong></td>
        <td class="hub-num">${s.peakFte.toFixed(1)} <span style="color:var(--ies-gray-400);font-size:11px;">(${escapeHtml(s.peakMonthLabel)})</span></td>
        <td class="hub-num">${s.minFte.toFixed(1)} <span style="color:var(--ies-gray-400);font-size:11px;">(${escapeHtml(s.minMonthLabel)})</span></td>
        <td class="hub-num u-bold">${s.peakCount}</td>
        <td class="hub-num">${s.baselineCount}</td>
        <td class="hub-num">${s.seasonalCount > 0 ? `<span style="color:var(--ies-orange, #ff3a00);font-weight:600;">+${s.seasonalCount}</span>` : '—'}</td>
      </tr>
    `).join('');
  };
  const MHE_LABELS = {
    reach_truck: 'Reach Truck',
    sit_down_forklift: 'Sit-Down Forklift',
    stand_up_forklift: 'Stand-Up Forklift',
    order_picker: 'Order Picker',
    walkie_rider: 'Walkie Rider',
    pallet_jack: 'Pallet Jack',
    electric_pallet_jack: 'Electric Pallet Jack',
    turret_truck: 'Turret Truck',
    amr: 'AMR / Robot',
    conveyor: 'Conveyor',
  };
  const IT_LABELS = { rf_scanner: 'RF Scanner', voice_pick: 'Voice Pick', wearable: 'Wearable', tablet: 'Tablet',
    vision_system: 'Vision System', pick_to_light: 'Pick-to-Light', pick_to_display: 'Pick-to-Display' };

  // Aggregate seasonal flex across all types (drives the inline Sync CTA).
  const totalFlexMhe = Object.values(byMhe).reduce((s, t) => s + (t.seasonalCount || 0), 0);
  const totalFlexIt  = Object.values(byIt).reduce((s, t) => s + (t.seasonalCount || 0), 0);
  const totalFlexHc  = indirect?.seasonalHc || 0;
  const hasAnyFlex   = totalFlexMhe > 0 || totalFlexIt > 0 || totalFlexHc > 0;
  const flexParts = [];
  if (totalFlexMhe > 0) flexParts.push(`<strong>${totalFlexMhe}</strong> MHE unit${totalFlexMhe !== 1 ? 's' : ''}`);
  if (totalFlexIt > 0)  flexParts.push(`<strong>${totalFlexIt}</strong> IT device${totalFlexIt !== 1 ? 's' : ''}`);
  if (totalFlexHc > 0)  flexParts.push(`<strong>${totalFlexHc}</strong> indirect HC`);

  // Scope label for KPI sub-line ("Y1 monthly avg" vs "across 60 months")
  const scopeLbl = selectedYear === 0
    ? `across ${monthsInView.length} contract months`
    : `Y${selectedYear} — ${monthsInView.length} months`;
  const swingPct = scopeMinFte > 0
    ? `+${(((scopePeakFte / scopeMinFte) - 1) * 100).toFixed(0)}%`
    : '—';

  return `
    <div class="hub-card cm-mlv-card" style="margin-top:28px;padding:20px;">
      <div class="cm-mlv-header">
        <div class="cm-mlv-header__title">
          <h3 class="hub-section-heading u-m0">Monthly Labor View</h3>
          <div class="hub-field__hint">
            Seasonality of direct labor — how peak staffing swings above the year-round baseline.
            Use this to size peak MHE rentals and temp indirect staffing. Fleet counts derive from <strong>${shiftsPerDay}</strong>-shift ops.
          </div>
        </div>
        ${yearPills}
      </div>

      <!-- KPI strip — scoped to the currently selected year -->
      <div class="cm-mlv-kpi-strip">
        <div class="cm-mlv-kpi">
          <div class="cm-mlv-kpi-label">PEAK DIRECT FTE</div>
          <div class="cm-mlv-kpi-value" style="color:var(--ies-orange, #ff3a00);">${scopePeakFte.toFixed(1)}</div>
          <div class="cm-mlv-kpi-sub">${escapeHtml(scopePeakLabel)}</div>
        </div>
        <div class="cm-mlv-kpi">
          <div class="cm-mlv-kpi-label">AVG DIRECT FTE</div>
          <div class="cm-mlv-kpi-value">${scopeAvgFte.toFixed(1)}</div>
          <div class="cm-mlv-kpi-sub">${scopeLbl}</div>
        </div>
        <div class="cm-mlv-kpi">
          <div class="cm-mlv-kpi-label">BASELINE (MIN)</div>
          <div class="cm-mlv-kpi-value" style="color:var(--ies-blue, #0047AB);">${scopeMinFte.toFixed(1)}</div>
          <div class="cm-mlv-kpi-sub">${escapeHtml(scopeMinLabel)}</div>
        </div>
        <div class="cm-mlv-kpi">
          <div class="cm-mlv-kpi-label">PEAK → BASELINE Δ</div>
          <div class="cm-mlv-kpi-value">${(scopePeakFte - scopeMinFte).toFixed(1)}</div>
          <div class="cm-mlv-kpi-sub">${swingPct} swing</div>
        </div>
      </div>

      <!-- Seasonality chart: gray baseline + orange wedge above it -->
      <div class="cm-mlv-chart-wrap">
        <div class="cm-mlv-chart-legend">
          <span class="cm-mlv-legend-swatch cm-mlv-legend-swatch--wedge"></span>
          <span>Seasonal flex (peak uplift above baseline)</span>
          <span class="cm-mlv-legend-swatch cm-mlv-legend-swatch--base" style="margin-left:16px;"></span>
          <span>Baseline (year-round min-month FTE)</span>
        </div>
        <div class="cm-mlv-chart${selectedYear === 0 ? ' is-all-years' : ''}" role="img"
             aria-label="Monthly direct-labor FTE curve${selectedYear === 0 ? ' across the full contract' : ` for year ${selectedYear}`}">
          ${chartBars}
        </div>
        <div class="cm-mlv-chart-axis${selectedYear === 0 ? ' is-all-years' : ''}">
          ${xAxis}
        </div>
      </div>

      <!-- Inline Sync CTA — directly under the chart that surfaces the flex -->
      ${hasAnyFlex ? `
        <div class="cm-mlv-flex-cta">
          <div class="cm-mlv-flex-cta__text">
            <strong>Peak months</strong> need ${flexParts.join(', ')} above the year-round baseline.
            Sync these into Equipment (as peak-markup %) and Indirect Labor (as peak-only HC) so the P&L and pricing reflect the seasonal cost.
          </div>
          <button class="hub-btn hub-btn-primary hub-btn-sm cm-mlv-flex-cta__btn" data-action="sync-seasonal-flex"
                  title="Populate peak_markup_pct on matching Equipment lines (20% default) + peak_only_hc/peak_months/peak_markup_pct on matching Indirect lines (30% temp-agency default, 3 peak months). Non-destructive: leaves your baseline quantity/headcount alone.">
            ↻ Sync flex → Equipment / Indirect
          </button>
        </div>
      ` : `
        <div class="cm-mlv-flex-cta cm-mlv-flex-cta--empty">
          <div class="cm-mlv-flex-cta__text">
            No seasonal flex detected in ${selectedYear === 0 ? 'the full contract' : `Y${selectedYear}`}. Staffing is flat across all ${monthsInView.length} months — nothing to sync.
          </div>
        </div>
      `}

      <!-- MHE implications table -->
      <div style="margin-top:20px;">
        <div style="font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-500);margin-bottom:6px;">MHE Fleet — implied by line-level assignments ÷ ${shiftsPerDay} shift${shiftsPerDay > 1 ? 's' : ''} · full contract (M = contract month)</div>
        <div class="hub-card cm-card-flush">
          <table class="hub-datatable hub-datatable--dense">
            <thead>
              <tr>
                <th>Type</th>
                <th class="hub-num">Peak FTE (month)</th>
                <th class="hub-num">Min FTE (month)</th>
                <th class="hub-num" title="Count needed at peak month">Peak Count</th>
                <th class="hub-num" title="Count needed year-round (min-month FTE)">Baseline</th>
                <th class="hub-num" title="Seasonal flex: candidate for short-term lease">Seasonal Flex</th>
              </tr>
            </thead>
            <tbody>
              ${typeRows(byMhe, t => MHE_LABELS[t] || String(t).replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase()))}
            </tbody>
          </table>
        </div>
      </div>

      <!-- IT implications table -->
      <div class="u-mt-4">
        <div style="font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-500);margin-bottom:6px;">IT / Device Fleet · full contract (M = contract month)</div>
        <div class="hub-card cm-card-flush">
          <table class="hub-datatable hub-datatable--dense">
            <thead>
              <tr>
                <th>Type</th>
                <th class="hub-num">Peak FTE (month)</th>
                <th class="hub-num">Min FTE (month)</th>
                <th class="hub-num">Peak Count</th>
                <th class="hub-num">Baseline</th>
                <th class="hub-num">Seasonal Flex</th>
              </tr>
            </thead>
            <tbody>
              ${typeRows(byIt, t => IT_LABELS[t] || String(t).replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase()))}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Indirect implications -->
      ${indirect ? `
      <div class="u-mt-4">
        <div style="font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-500);margin-bottom:6px;">Indirect Staffing — scaled with direct peak vs avg</div>
        <div class="hub-card" style="padding:14px 16px;background:var(--ies-gray-50);">
          <div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:12px;margin-bottom:10px;">
            <div class="cm-mlv-kpi" style="background:#fff;">
              <div class="cm-mlv-kpi-label">PEAK INDIRECT HC</div>
              <div class="cm-mlv-kpi-value">${indirect.peakHc}</div>
              <div class="cm-mlv-kpi-sub">peak direct FTE assumption</div>
            </div>
            <div class="cm-mlv-kpi" style="background:#fff;">
              <div class="cm-mlv-kpi-label">AVG INDIRECT HC</div>
              <div class="cm-mlv-kpi-value">${indirect.avgHc}</div>
              <div class="cm-mlv-kpi-sub">avg direct FTE assumption</div>
            </div>
            <div class="cm-mlv-kpi" style="background:#fff;">
              <div class="cm-mlv-kpi-label">SEASONAL FLEX HC</div>
              <div class="cm-mlv-kpi-value" style="color:var(--ies-orange, #ff3a00);">${indirect.seasonalHc}</div>
              <div class="cm-mlv-kpi-sub">candidates for temp staffing</div>
            </div>
          </div>
          ${indirect.byRole && indirect.byRole.some(r => r.seasonalHc > 0) ? `
            <details style="margin-top:6px;">
              <summary style="cursor:pointer;font-size:12px;color:var(--ies-gray-600);">Breakdown by role</summary>
              <table class="hub-datatable hub-datatable--dense u-mt-2">
                <thead><tr><th>Role</th><th class="hub-num">Peak HC</th><th class="hub-num">Avg HC</th><th class="hub-num">Δ Seasonal</th></tr></thead>
                <tbody>
                  ${indirect.byRole.map(r => `
                    <tr>
                      <td>${escapeHtml(r.role)}</td>
                      <td class="hub-num">${r.peakHc}</td>
                      <td class="hub-num">${r.avgHc}</td>
                      <td class="hub-num">${r.seasonalHc > 0 ? `<span style="color:var(--ies-orange, #ff3a00);font-weight:600;">+${r.seasonalHc}</span>` : '—'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </details>
          ` : ''}
        </div>
      </div>
      ` : ''}
    </div>
  `;
}

/**
 * Read-only summary banner for Labor section — replaces the old "Global
 * Costing Factors" duplicate card. The editable source of truth lives on
 * Labor Factors (section key: 'shifts'). This banner just surfaces the
 * current values inline so the user doesn't have to navigate away to check.
 *
 * Brock 2026-04-21 pm: renamed Wage Load → Benefit Load. PTO/Holiday now
 * hours-based. Segmented buckets live on Labor Factors; this banner shows
 * the rolled-up total. Per-position overrides live in the Position Catalog.
 */
function renderLaborFactorsBanner(lc, shifts) {
  const s = shifts || {};
  const benefitLoad = lc?.defaultBurdenPct ?? calc.DEFAULT_WAGE_LOAD_PCT;
  const ot          = lc?.overtimePct      ?? 5;
  const bonus       = s.bonusPct           ?? 5;
  const turnover    = lc?.turnoverPct      ?? 45;
  const ptoHrs      = Math.max(0, Math.round(Number(s.ptoHoursPerYear     ?? 80)));
  const holidayHrs  = Math.max(0, Math.round(Number(s.holidayHoursPerYear ?? 64)));
  const util        = s.directUtilization  ?? 85;
  const chip = (label, value, suffix = '%') => `
    <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;background:#fff;border:1px solid var(--ies-gray-200);border-radius:999px;font-size:12px;line-height:1.2;">
      <span class="u-muted">${label}</span>
      <span style="font-weight:600;color:var(--ies-gray-800);">${value}${suffix}</span>
    </span>`;
  return `
    <div class="hub-card" style="padding:12px 16px;background:var(--ies-gray-50);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span style="font-size:12px;color:var(--ies-gray-500);font-weight:500;">Global factors</span>
        ${chip('Benefit Load', Number(benefitLoad).toFixed(1))}
        ${chip('OT', ot)}
        ${chip('Bonus', bonus)}
        ${chip('Turnover', turnover)}
        ${chip('PTO', ptoHrs, ' hrs')}
        ${chip('Holiday', holidayHrs, ' hrs')}
        ${chip('Util', util)}
        ${chip('Perm Mix', heuristicOverrides['perm_mix_pct'] ?? 100)}
        ${chip('Agency Mkup', heuristicOverrides['temp_markup_pct'] ?? scenarios.DEFAULT_TEMP_MARKUP_PCT)}
      </div>
      <button class="hub-btn hub-btn-secondary hub-btn-sm"
              data-action="goto-section" data-section="shifts"
              title="Edit these factors on the Labor Factors page">
        Edit in Labor Factors →
      </button>
    </div>
  `;
}

function renderLaborKpiStripV2(lineCount, totalFtes, totalDirect, totalIndirect) {
  return `
    <div class="hub-kpi-strip u-mt-3">
      <div class="hub-kpi-tile">
        <div class="hub-kpi-tile__label">Direct Lines</div>
        <div class="hub-kpi-tile__value">${lineCount}</div>
      </div>
      <div class="hub-kpi-tile">
        <div class="hub-kpi-tile__label">Total Direct FTEs</div>
        <div class="hub-kpi-tile__value">${totalFtes.toFixed(1)}</div>
      </div>
      <div class="hub-kpi-tile">
        <div class="hub-kpi-tile__label">Direct Annual $</div>
        <div class="hub-kpi-tile__value hub-kpi-tile__value--brand">${calc.formatCurrency(totalDirect)}</div>
      </div>
      <div class="hub-kpi-tile">
        <div class="hub-kpi-tile__label">Indirect Annual $</div>
        <div class="hub-kpi-tile__value hub-kpi-tile__value--brand">${calc.formatCurrency(totalIndirect)}</div>
      </div>
    </div>
  `;
}

function renderLaborMasterPane(lines, opHrs, lc) {
  // Pre-compute total direct labor cost once so each master item can
  // render its share. Passed into renderLaborMasterItem so it doesn't
  // re-sum the array N times.
  const totalDirectCost = lines.reduce((s, l) => s + calc.directLineAnnualSimple(l, lc), 0);
  return `
    <div class="hub-master-detail__master">
      <div class="hub-master-detail__master-header">
        <span>Lines (${lines.length})</span>
        ${(() => {
          // S7d — bulk drift closure for channel-sourced volumes.
          const drifted = countDriftedLaborVolumes();
          return drifted > 0
            ? `<button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="labor-volume-resync-all" title="${drifted} sourced line${drifted === 1 ? '' : 's'} drifted from their channel figures — copy the current values in and recompute hours">↺ re-sync ${drifted}</button>`
            : '';
        })()}
        <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="add-labor" title="Add a new direct labor line">+ Add</button>
      </div>
      <div class="hub-master-detail__master-body">
        ${lines.length === 0
          ? `<div class="hub-master-detail__empty"><div style="margin-bottom:8px;">${icon('users', {size:28})}</div>No direct labor lines yet.<br/><span class="u-muted">Click <strong>+ Add</strong> to create one.</span></div>`
          : lines.map((l, i) => renderLaborMasterItem(l, i, opHrs, lc, totalDirectCost)).join('')}
      </div>
    </div>
  `;
}

/**
 * Build the Shift chip for a Direct Labor master-pane row. Shows how the
 * line relates to the Shift Planning matrix (explicit, split, or unset).
 *
 * Returns a chip HTML string, or '' when there's no signal to show.
 * Brock 2026-04-22 — day-1 MVP surface for Shift Planner on Direct Labor.
 */
function buildShiftChipForLine(l) {
  if (!l) return '';
  // Explicit override wins
  if (l.shift === 'floating' || l.shift === 'Floating') {
    return `<span class="hub-chip hub-chip--brand" title="Floating across shifts (no pin)">Floating</span>`;
  }
  const s = Number(l.shift);
  if (Number.isFinite(s) && s > 0) {
    return `<span class="hub-chip hub-chip--brand" title="Manually assigned to Shift ${s}">S${s}</span>`;
  }
  // Matrix-driven path: allocation exists AND the line maps to a function AND
  // that row has any non-zero cell → "Split".
  const alloc = model && model.shiftAllocation;
  if (!alloc || !alloc.matrix) return '';
  const fn = shiftPlannerCalc.deriveFunctionForLine(l);
  if (!fn) return '';
  const row = alloc.matrix[fn];
  if (!Array.isArray(row) || !row.some(v => Number(v) > 0)) return '';
  const tip = row.map((v, i) => `S${i + 1}: ${(Number(v) || 0).toFixed(0)}%`).join(' · ');
  return `<span class="hub-chip hub-chip--info" title="Split via Shift Planning matrix — ${escapeAttr(tip)}">Split</span>`;
}

function renderLaborMasterItem(l, i, opHrs, lc, totalDirectCost = 0) {
  const selected = i === _selectedLaborIdx;
  const emp = EMPLOYMENT_CHIP[l.employment_type || 'permanent'] || EMPLOYMENT_CHIP.permanent;
  const fte = calc.fte(l, opHrs);
  const annualCost = calc.directLineAnnualSimple(l, lc);
  const activityLabel = l.activity_name || '(unnamed activity)';
  const hasSeasonality = Array.isArray(l.monthly_overtime_profile) || Array.isArray(l.monthly_absence_profile);
  const hasVariance = (l.performance_variance_pct || 0) > 0;
  // Phase 4e: perm/temp retention mix badge (permanent lines only).
  const mixPct = (l.employment_type || 'permanent') === 'permanent' ? (l.retention_mix_pct ?? 100) : 100;
  const mixChip = mixPct < 100
    ? `<span class="hub-chip hub-chip--info" title="Retention mix: ${mixPct}% permanent / ${100 - mixPct}% temp agency">${mixPct}/${100 - mixPct} P/T</span>`
    : '';

  // NEW: share-of-total direct labor. Brock ask — helps the team focus on
  // the big activities driving labor. Shown as a compact pill + a thin
  // bar underneath the row so scanning the list surfaces outliers fast.
  const sharePct = totalDirectCost > 0 ? (annualCost / totalDirectCost) * 100 : 0;
  const shareStr = sharePct >= 10 ? `${sharePct.toFixed(0)}%` : `${sharePct.toFixed(1)}%`;
  // Color the share chip by magnitude: top-tier lines (>20% of total) get
  // a subtle blue highlight so eyes go there first.
  const shareVariant = sharePct >= 20 ? 'info' : 'neutral';

  // Bucket chip — shows which pricing bucket this line feeds
  const bucket = (model.pricingBuckets || []).find(b => b.id === l.pricing_bucket);
  const bucketChip = bucket
    ? `<span class="hub-chip hub-chip--neutral" title="Routes to pricing bucket: ${escapeAttr(bucket.name)}">${icon('package')} ${escapeHtml(bucket.name)}</span>`
    : `<span class="hub-chip hub-chip--danger" title="No pricing bucket assigned — this line's cost will orphan to Management Fee">⚠ no bucket</span>`;

  // Shift chip (2026-04-22 Brock) — surfaces how this line relates to the
  // Shift Planning matrix. Three states:
  //   explicit shift (S1/S2/S3/Floating) → brand chip, user manually pinned
  //   matrix-driven (allocation exists + line has a matchable function)   → info chip "Split"
  //   no matrix, no explicit shift                                         → nothing (clean)
  const shiftChip = buildShiftChipForLine(l);

  // Inline bar visualizing share — helps scan the list at a glance
  // without reading every percentage. Capped at 100% width.
  const barWidth = Math.min(100, Math.max(0, sharePct));
  const barColor = sharePct >= 20 ? 'var(--ies-blue, #0047AB)' : 'var(--ies-gray-300, #d1d5db)';

  return `
    <div class="hub-master-detail__item${selected ? ' is-selected' : ''}" data-labor-select="${i}" title="Click to edit">
      <div class="hub-master-detail__item-primary">
        <span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(activityLabel)}</span>
        <span class="hub-master-detail__item-value">${calc.formatCurrency(annualCost)}</span>
      </div>
      <div class="hub-master-detail__item-secondary">
        <span class="hub-chip hub-chip--${emp.variant}">${emp.label}</span>
        <span class="hub-chip hub-chip--${shareVariant}" title="${shareStr} of total direct labor cost (${calc.formatCurrency(annualCost)} of ${calc.formatCurrency(totalDirectCost)})">${shareStr} of DL</span>
        ${bucketChip}
        ${shiftChip}
        <span>${fte.toFixed(1)} FTE · ${(l.base_uph || 0).toLocaleString()} UPH</span>
        ${mixChip}
        ${hasSeasonality ? `<span class="hub-chip hub-chip--info" title="Has monthly OT/absence seasonality">${icon('chart')}</span>` : ''}
        ${hasVariance ? `<span class="hub-chip hub-chip--warn" title="Variance ±${l.performance_variance_pct}%">±${l.performance_variance_pct}%</span>` : ''}
      </div>
      <div class="cm-labor-share-bar" aria-hidden="true" title="${shareStr} of total direct labor">
        <div class="cm-labor-share-bar__fill" style="width:${barWidth.toFixed(2)}%; background:${barColor};"></div>
      </div>
    </div>
  `;
}

/** 2026-12-08 — open the merged page's side editor on a line. */
function _opOpenDrawer(kind, idx) {
  _opDrawer = { kind, idx };
  if (kind === 'direct') _selectedLaborIdx = idx;
  renderSection();
  // Rail inspector follows direct lines; a role has no dl: cell, so close
  // it rather than leave the previous line's build-up showing.
  try { if (kind === 'direct') openProvenancePanel('dl:' + idx, 1); else closeProvenancePanel(); } catch (_) {}
  try { rootEl?.querySelector('.cmop-drawer')?.scrollIntoView({ block: 'nearest' }); } catch (_) {}
}

function _bindOpMergedEvents(container) {
  container.querySelectorAll('[data-op-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const v = btn.dataset.opView === 'table' ? 'table' : 'map';
      if (v === _opView) return;
      _opView = v;
      renderSection();
    });
  });
  container.querySelectorAll('[data-op-line]').forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('input, button, select, textarea')) return;
      const [kind, idxStr] = String(row.dataset.opLine).split(':');
      const idx = Number(idxStr);
      if (Number.isFinite(idx)) _opOpenDrawer(kind === 'indirect' ? 'indirect' : 'direct', idx);
    });
  });
  container.querySelectorAll('[data-op-drawer-close]').forEach(btn => {
    btn.addEventListener('click', () => { _opDrawer = null; renderSection(); });
  });
  if (container._opEscDetach) try { container._opEscDetach(); } catch (_) {}
  const onEsc = (e) => {
    if (e.key !== 'Escape' || !_opDrawer || activeSection !== 'labor') return;
    if (document.querySelector('.ofp-detail-modal[style*="flex"]')) return; // a manage modal owns Esc
    _opDrawer = null; renderSection();
  };
  document.addEventListener('keydown', onEsc);
  container._opEscDetach = () => document.removeEventListener('keydown', onEsc);
}

function renderLaborDetailPane(lines, opHrs, lc) {
  if (lines.length === 0) {
    return `
      <div class="hub-master-detail__detail">
        <div class="hub-master-detail__empty">
          <div style="font-size:14px;color:var(--ies-gray-600);margin-bottom:6px;">Nothing to edit yet.</div>
          Add a line from the panel on the left to start defining direct labor.
        </div>
      </div>
    `;
  }
  const i = _selectedLaborIdx;
  const l = lines[i];
  if (!l) return `<div class="hub-master-detail__detail"><div class="hub-master-detail__empty">Select a line on the left to edit.</div></div>`;

  const hourly = l.hourly_rate || 0;
  const fte = calc.fte(l, opHrs);
  const annualCost = calc.directLineAnnualSimple(l, lc);
  const empType = l.employment_type || 'permanent';
  const isTemp = empType === 'temp_agency';

  const buckets = model.pricingBuckets || [];

  return `
    <div class="hub-master-detail__detail">
      <div class="hub-master-detail__detail-header">
        <h3 class="hub-master-detail__detail-title">${escapeHtml(l.activity_name || `Line ${i + 1}`)}</h3>
        <div style="display:flex;gap:6px;">
          <button class="hub-btn hub-btn-secondary hub-btn-sm" data-cm-action="edit-labor-seasonality" data-idx="${i}" title="Edit monthly OT/absence seasonality">${icon('chart')} Seasonality</button>
          <button class="cm-delete-btn" data-action="delete-labor" data-idx="${i}" title="Delete this line">Delete</button>
        </div>
      </div>

      <!-- Group 1: Activity + MOST (2-col) -->
      <div class="hub-detail-group">
        <h4 class="hub-detail-group__title">Activity</h4>
        <div class="hub-detail-grid hub-detail-grid--2col">
          <div class="hub-field">
            <label class="hub-field__label">Activity Name</label>
            <input class="hub-input" value="${escapeAttr(l.activity_name || '')}" data-array="laborLines" data-idx="${i}" data-field="activity_name" placeholder="e.g. Pick — case"/>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">MOST Template</label>
            ${renderMostCell(l, i)}
          </div>
        </div>
      </div>

      <!-- Group 2: Volume + UPH (4-col) -->
      <div class="hub-detail-group">
        <h4 class="hub-detail-group__title">Volume &amp; Productivity</h4>
        <div class="hub-detail-grid hub-detail-grid--4col">
          <div class="hub-field">
            <label class="hub-field__label">Volume Source</label>
            ${renderLaborVolumeCell(l, i)}
          </div>
          <div class="hub-field">
            <label class="hub-field__label" title="Base UPH (raw MOST throughput, excludes PF&D)">Base UPH</label>
            <input class="hub-input hub-num" type="number" step="1" value="${l.base_uph || 0}" data-array="laborLines" data-idx="${i}" data-field="base_uph" data-type="number" />
          </div>
          <div class="hub-field">
            <label class="hub-field__label" title="Effective UPH = Base UPH × Direct Utilization × productivity_pct per Labor Build-Up Logic doc §2.1. This is the throughput an operator actually delivers after PF&D.">Effective UPH</label>
            <div class="hub-detail-readonly" style="color:var(--ies-blue,#0047AB);">${effectiveUphForLine(l).toLocaleString(undefined, {maximumFractionDigits:1})}</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label" title="Volume ÷ Base UPH. Click 'Apply PF&D Haircut to Hours' above to divide by Effective UPH instead (adds ~15% hours to match reality).">Annual Hours</label>
            <div class="hub-detail-readonly">${(l.annual_hours || 0).toLocaleString(undefined, {maximumFractionDigits:0})}</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">FTEs</label>
            <div class="hub-detail-readonly">${fte.toFixed(2)}</div>
          </div>
        </div>
      </div>

      <!-- Group 3: Equipment (2-col) -->
      <div class="hub-detail-group">
        <h4 class="hub-detail-group__title">Equipment Assigned</h4>
        <div class="hub-detail-grid hub-detail-grid--2col">
          <div class="hub-field">
            <label class="hub-field__label">MHE</label>
            <select class="hub-input" data-array="laborLines" data-idx="${i}" data-field="mhe_type" title="Material-handling equipment">
              <option value=""${!l.mhe_type && !['reach_truck','sit_down_forklift','stand_up_forklift','order_picker','walkie_rider','pallet_jack','electric_pallet_jack','turret_truck','amr','conveyor','manual'].includes(l.equipment_type) ? ' selected' : ''}>None</option>
              <option value="reach_truck"${(l.mhe_type === 'reach_truck' || l.equipment_type === 'reach_truck') ? ' selected' : ''}>Reach Truck</option>
              <option value="sit_down_forklift"${(l.mhe_type === 'sit_down_forklift' || l.equipment_type === 'sit_down_forklift') ? ' selected' : ''}>Sit-Down FL</option>
              <option value="stand_up_forklift"${(l.mhe_type === 'stand_up_forklift' || l.equipment_type === 'stand_up_forklift') ? ' selected' : ''}>Stand-Up FL</option>
              <option value="order_picker"${(l.mhe_type === 'order_picker' || l.equipment_type === 'order_picker') ? ' selected' : ''}>Order Picker</option>
              <option value="walkie_rider"${(l.mhe_type === 'walkie_rider' || l.equipment_type === 'walkie_rider') ? ' selected' : ''}>Walkie Rider</option>
              <option value="pallet_jack"${(l.mhe_type === 'pallet_jack' || l.equipment_type === 'pallet_jack') ? ' selected' : ''}>Pallet Jack</option>
              <option value="electric_pallet_jack"${(l.mhe_type === 'electric_pallet_jack' || l.equipment_type === 'electric_pallet_jack') ? ' selected' : ''}>Elec Pallet Jack</option>
              <option value="turret_truck"${(l.mhe_type === 'turret_truck' || l.equipment_type === 'turret_truck') ? ' selected' : ''}>Turret Truck</option>
              <option value="amr"${(l.mhe_type === 'amr' || l.equipment_type === 'amr') ? ' selected' : ''}>AMR / Robot</option>
              <option value="conveyor"${(l.mhe_type === 'conveyor' || l.equipment_type === 'conveyor') ? ' selected' : ''}>Conveyor</option>
              <option value="manual"${(l.mhe_type === 'manual' || l.equipment_type === 'manual') ? ' selected' : ''}>Manual / Walk</option>
            </select>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">IT / Device</label>
            <select class="hub-input" data-array="laborLines" data-idx="${i}" data-field="it_device" title="IT / scanning device">
              <option value=""${!l.it_device && !['rf_scanner','voice_pick'].includes(l.equipment_type) ? ' selected' : ''}>None</option>
              <option value="rf_scanner"${(l.it_device === 'rf_scanner' || l.equipment_type === 'rf_scanner') ? ' selected' : ''}>RF Scanner</option>
              <option value="voice_pick"${(l.it_device === 'voice_pick' || l.equipment_type === 'voice_pick') ? ' selected' : ''}>Voice Pick</option>
              <option value="wearable"${l.it_device === 'wearable' ? ' selected' : ''}>Wearable</option>
              <option value="tablet"${l.it_device === 'tablet' ? ' selected' : ''}>Tablet</option>
              <option value="vision_system"${l.it_device === 'vision_system' ? ' selected' : ''}>Vision System</option>
              <option value="pick_to_light"${l.it_device === 'pick_to_light' ? ' selected' : ''}>Pick-to-Light</option>
              <option value="pick_to_display"${l.it_device === 'pick_to_display' ? ' selected' : ''}>Pick-to-Display</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Group 3b: Position (Brock 2026-04-20) — primary lever. Pulls
           wage/employment/markup from the Labor Factors catalog so those
           fields become derived (still editable as per-line overrides). -->
      <div class="hub-detail-group">
        <h4 class="hub-detail-group__title">Position</h4>
        <div class="hub-detail-grid hub-detail-grid--2col">
          <div class="hub-field">
            <label class="hub-field__label" title="Select a role from the Labor Factors Position Catalog. Rate/employment/markup below will pull from the selected position.">Labor Position</label>
            ${renderPositionCell(l, i, 'direct')}
            <div class="hub-field__hint">Edit the catalog in <strong>Structure → Labor Factors</strong>.</div>
          </div>
          <div class="hub-field" style="align-self:flex-end;">
            ${l.position_id
              ? (() => {
                  const p = ((model.shifts && model.shifts.positions) || []).find(pp => pp.id === l.position_id);
                  return p ? `<div class="hub-field__hint"><strong>${escapeHtml(p.name)}</strong> · ${p.employment_type === 'temp_agency' ? 'Temp Agency' : p.employment_type === 'contractor' ? 'Contractor' : 'Permanent'} · $${(p.hourly_wage || 0).toFixed(2)}/hr${p.employment_type === 'temp_agency' ? ` · +${p.temp_markup_pct || 0}% mkup` : ''}</div>`
                         : `<div class="hub-field__hint" style="color:var(--ies-orange);">⚠ Linked position not found</div>`;
                })()
              : `<div class="hub-field__hint">No position selected — rate/employment below are used as-is.</div>`}
          </div>
        </div>
      </div>

      <!-- Group 4: Rate & Employment. 2026-07-14 (Brock ruling): wages are a
           ROLE attribute — the position (deal-wide catalog) is the wage
           authority, so rate/employment are READ-ONLY on positioned lines.
           Perm mix + agency markup are DEAL-WIDE (Labor Factors) — the
           per-line override fields are retired (engines still honor legacy
           per-line values pinned in saved data). -->
      <div class="hub-detail-group">
        <h4 class="hub-detail-group__title">Rate &amp; Employment <span style="font-size:11px;font-weight:500;color:var(--ies-gray-400);">${l.position_id ? '(from position — the catalog is the wage authority)' : '(manual — no position selected)'}</span></h4>
        <div class="hub-detail-grid hub-detail-grid--4col">
          <div class="hub-field">
            <label class="hub-field__label">Base Hourly Rate</label>
            ${(() => {
              if (!l.position_id) {
                return `<input class="hub-input hub-num" type="number" step="0.25" min="0" value="${hourly}" data-array="laborLines" data-idx="${i}" data-field="hourly_rate" data-type="number" />`;
              }
              const p = ((model.shifts && model.shifts.positions) || []).find(pp => pp.id === l.position_id);
              const posWage = p && !p.is_salaried ? (Number(p.hourly_wage) || 0) : null;
              const diverges = posWage != null && Math.abs(posWage - hourly) > 0.004;
              return `<div class="hub-detail-readonly">$${hourly.toFixed(2)}</div>`
                + (diverges
                  ? `<div class="hub-field__hint" style="color:var(--c-warn-strong);">≠ position $${posWage.toFixed(2)} (legacy per-line rate)
                       <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="labor-adopt-position-rate" data-idx="${i}" style="padding:1px 8px;font-size:10px;margin-left:4px;" title="Adopt the position's wage — this line reprices to $${posWage.toFixed(2)}/hr.">Adopt $${posWage.toFixed(2)}</button></div>`
                  : `<div class="hub-field__hint">Wage flows from the position — edit it in <strong>Labor Factors</strong> (reprices every line using it).</div>`);
            })()}
          </div>
          <div class="hub-field">
            <label class="hub-field__label">Employment Type</label>
            ${l.position_id
              ? `<div class="hub-detail-readonly">${empType === 'temp_agency' ? 'Temp Agency' : empType === 'contractor' ? 'Contractor' : 'Permanent'}</div><div class="hub-field__hint">From position</div>`
              : `<select class="hub-input" data-array="laborLines" data-idx="${i}" data-field="employment_type">
              <option value="permanent"${empType === 'permanent' ? ' selected' : ''}>Permanent</option>
              <option value="temp_agency"${empType === 'temp_agency' ? ' selected' : ''}>Temp Agency</option>
              <option value="contractor"${empType === 'contractor' ? ' selected' : ''}>Contractor</option>
            </select>`}
          </div>
          <div class="hub-field">
            <label class="hub-field__label" title="Productivity variance (% std dev) fed into the Monte Carlo sensitivity card in Summary.">Variance %</label>
            <input class="hub-input hub-num" type="number" step="1" min="0" max="50" value="${l.performance_variance_pct || 0}" data-array="laborLines" data-idx="${i}" data-field="performance_variance_pct" data-type="number" />
            <div class="hub-field__hint">Monte Carlo σ</div>
          </div>
          <div class="hub-field" style="align-self:flex-end;">
            <div class="hub-field__hint">Perm mix &amp; agency markup are <strong>deal-wide</strong> —
              <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="goto-section" data-section="shifts" style="padding:1px 8px;font-size:10px;" title="Set the deal's workforce strategy on Labor Factors.">Labor Factors →</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Group 5: Pricing Bucket (2-col) — the restored field -->
      <div class="hub-detail-group">
        <h4 class="hub-detail-group__title">Cost Routing</h4>
        <div class="hub-detail-grid hub-detail-grid--2col">
          <div class="hub-field">
            <label class="hub-field__label" title="Which pricing bucket this line's cost flows into. Defined in Structure → Pricing Buckets.">Pricing Bucket</label>
            ${buckets.length === 0
              ? `<div class="hub-field__error">No buckets defined. <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="jump-to-buckets" style="padding:2px 8px;font-size:11px;margin-left:6px;">Open Buckets →</button></div>`
              : `<select class="hub-input" data-array="laborLines" data-idx="${i}" data-field="pricing_bucket">
                   <option value=""${!l.pricing_bucket ? ' selected' : ''}>— Unassigned —</option>
                   ${buckets.map(b => `<option value="${escapeAttr(b.id)}"${l.pricing_bucket === b.id ? ' selected' : ''}>${escapeHtml(b.name)} (${b.type}/${b.uom})</option>`).join('')}
                 </select>`}
          </div>
          <div class="hub-field" style="align-self:flex-end;">
            ${l.pricing_bucket
              ? `<div class="hub-field__hint">Cost flows to rate card as part of the <strong>${escapeHtml((buckets.find(b => b.id === l.pricing_bucket) || {}).name || '')}</strong> bucket.</div>`
              : `<div class="hub-field__error">⚠ Unassigned costs are rolled into Management Fee. Pick a bucket above.</div>`}
          </div>
        </div>
      </div>

      <!-- Group 6: Calculated output (read-only callout) -->
      <div class="hub-detail-group hub-detail-readout" style="background:var(--ies-gray-50);padding:16px 18px;border-radius:10px;margin:0;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;">
          <div>
            <div class="hub-field__label" style="margin-bottom:4px;">Annual Cost (loaded)</div>
            <div style="font-size:20px;font-weight:800;color:var(--ies-blue);line-height:1.1;">${calc.formatCurrency(annualCost)}</div>
          </div>
          <div style="text-align:right;font-size:12px;color:var(--ies-gray-500);line-height:1.5;">
            <div>${fte.toFixed(2)} FTE · ${(l.annual_hours || 0).toLocaleString(undefined, {maximumFractionDigits:0})} hrs/yr</div>
            <div>Base rate $${hourly.toFixed(2)}/hr · burden applied</div>
          </div>
        </div>
      </div>
    </div>
  `;
}



function renderEquipment() {
  const lines = model.equipmentLines || [];
  // Monthly Labor View supplies per-type FTE curves so each equipment
  // line with `peak_markup_pct` set can derive its monthly overflow.
  // Computed once here + re-used per-line; when MLV can't be built
  // (no labor lines / no periods), overflow is null → baseline-only cost.
  const mlv = _tryComputeMlvForEquipment();
  const shiftsPerDay = Math.max(1, Math.floor(model.shifts?.shiftsPerDay || 1));
  const overflowByLine = calc.equipmentOverflowByLine(lines, { mlv, shiftsPerDay });
  const breakdown = calc.totalEquipmentCostBreakdown(lines, { mlv, shiftsPerDay });
  const total = breakdown.total;
  const capital = calc.totalEquipmentCapital(lines);
  const lineCount = lines.length;
  const mheCount = lines.filter(l => l.category === 'MHE').reduce((s, l) => s + (parseInt(l.quantity) || 1), 0);
  const rackCount = lines.filter(l => l.category === 'Racking').length;

  // Equipment uses a table rather than master-detail because each row has
  // few enough fields to fit a dense grid legibly. Migrated to hub-datatable
  // primitives + KPI strip summary on top.
  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Equipment</div>
        <div class="cm-section-desc">MHE, IT, racking, dock, and infrastructure equipment. Toggle lease vs purchase per line.</div>
      </div>
    </div>

    <!-- KPI strip — at-a-glance summary (primitives kit) -->
    ${lineCount > 0 ? `
      <div class="hub-kpi-strip mb-4">
        <div class="hub-kpi-tile">
          <div class="hub-kpi-tile__label">Lines</div>
          <div class="hub-kpi-tile__value">${lineCount}</div>
        </div>
        <div class="hub-kpi-tile">
          <div class="hub-kpi-tile__label">MHE Units</div>
          <div class="hub-kpi-tile__value">${mheCount}</div>
        </div>
        <div class="hub-kpi-tile">
          <div class="hub-kpi-tile__label">Annual Operating</div>
          <div class="hub-kpi-tile__value">${calc.formatCurrency(total, {compact: true})}</div>
        </div>
        <div class="hub-kpi-tile">
          <div class="hub-kpi-tile__label">Capital</div>
          <div class="hub-kpi-tile__value">${calc.formatCurrency(capital, {compact: true})}</div>
        </div>
      </div>
    ` : ''}

    <div class="cm-section-toolbar">
      <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="auto-gen-equipment"
              title="Generates a starting equipment list from your current volumes + labor + facility sqft. Rules:
• MHE — Reach Trucks (1 per 3 FTEs × 1.15 spare) + Order Pickers (1 per 5 FTEs)
• IT — RF Terminals (30% of FTEs), Label Printers (1 per 50 HC), WiFi APs (1 per 10K sqft)
• Racking — Selective Pallet Rack sized to avg pallets on-hand + 15% buffer (assumes 12 turns/yr)
• Dock — Hydraulic Levelers sized at 90 daily pallets per door
• Charging — 1 station per 6 electric forklifts
• Office — Build-out (120 sqft per indirect HC) + Break Room (15 sqft per total HC)
• Security — 1 camera system per 30K sqft (for ≥50K sqft facilities) + Access Control
• Conveyor — Belt conveyor linear ft (for ≥500K orders/yr)
All lines are editable after generation.">${(model.equipmentLines || []).length > 0 ? '↻ Regenerate Equipment' : icon('bolt') + ' Auto-Generate Equipment'}</button>
      <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="open-equipment-catalog" title="Browse the GXO equipment reference catalog (33 items with specs, pricing, vendors)">${icon('book')} Browse Catalog</button>
      <span class="cm-section-toolbar__hint">${(model.equipmentLines || []).length > 0 ? `<b>${(model.equipmentLines || []).length} rows auto-generated</b> — click Regenerate to replace. ` : ''}Covers MHE · IT · Racking · Dock · Charging · Office · Security · Conveyor. Hover for sizing rules.</span>
    </div>

    <div class="cm-table-scroll">
      <table class="hub-datatable hub-datatable--dense cm-table-equipment">
        <thead>
          <tr>
            <th style="width:150px;">Equipment</th>
            <th style="width:135px;" title="Peak-capacity classification (2026-04-22 Phase 2a).
Owned MHE — permanent fleet, sized to steady-state HC
Rented MHE — short-term peak rental (Phase 2b+ seasonal opex)
IT Equipment — RF/printers/AP, always owned, sized to peak HC
Owned Facility — racking/dock/charging/office/security/conveyor">Line Type</th>
            <th style="width:100px;">Category</th>
            <th class="hub-num" style="width:54px;">Qty</th>
            <th style="width:120px;">Type</th>
            <th class="hub-num" style="width:80px;">$ / Mo</th>
            <th class="hub-num" style="width:88px;">Acq Cost</th>
            <th class="hub-num" style="width:82px;">Maint / Mo</th>
            <th class="hub-num" style="width:72px;">Amort Yrs</th>
            <th class="hub-num" style="width:68px;" title="Short-term rental premium applied to extras needed during peak months (from Monthly Labor View seasonal flex). 0 = no seasonal uplift.">Peak %</th>
            <th class="hub-num" style="width:96px;">Annual</th>
            <th class="cm-actions" style="width:36px;"></th>
          </tr>
        </thead>
        <tbody>
          ${lines.map((l, i) => {
            const overflow = overflowByLine[i];
            const lineBd = calc.equipLineAnnualBreakdown(l, overflow);
            const seasonalUnits = overflow ? overflow.reduce((s, u) => s + (u || 0), 0) : 0;
            const peakTooltip = overflow
              ? `MLV overflow this year: ${seasonalUnits} unit-months above baseline (${overflow.map((u, mi) => u > 0 ? `M${mi+1}:+${u}` : '').filter(Boolean).join(' ') || 'none'})`
              : 'No MLV match — set a peak markup to activate seasonal uplift when a matching MHE/IT line exists';
            return `
            <tr>
              <td><input class="hub-input" value="${l.equipment_name || ''}" data-array="equipmentLines" data-idx="${i}" data-field="equipment_name" />${renderHeuristicChip(l, { category: 'equipment' })}</td>
              <td>
                <select class="hub-input" data-array="equipmentLines" data-idx="${i}" data-field="line_type" title="Peak-capacity classification. Drives financing UI (Phase 2b) and auto-gen split (Phase 2d).">
                  <option value="owned_mhe"${l.line_type === 'owned_mhe' ? ' selected' : ''}>Owned MHE</option>
                  <option value="rented_mhe"${l.line_type === 'rented_mhe' ? ' selected' : ''}>Rented MHE</option>
                  <option value="it_equipment"${l.line_type === 'it_equipment' ? ' selected' : ''}>IT Equipment</option>
                  <option value="owned_facility"${l.line_type === 'owned_facility' ? ' selected' : ''}>Owned Facility</option>
                </select>
              </td>
              <td>
                <select class="hub-input" data-array="equipmentLines" data-idx="${i}" data-field="category">
                  ${['MHE', 'IT', 'Racking', 'Dock', 'Charging', 'Office', 'Security', 'Conveyor'].map(c =>
                    `<option value="${c}"${l.category === c ? ' selected' : ''}>${c}</option>`
                  ).join('')}
                </select>
              </td>
              <td><input class="hub-input hub-num" type="number" value="${l.quantity || 1}" data-array="equipmentLines" data-idx="${i}" data-field="quantity" data-type="number" /></td>
              ${(() => {
                // Phase 2b (2026-04-22): financing cells switch by line_type.
                //   owned_mhe / owned_facility — original UI, all 4 financing options
                //   rented_mhe                 — lease-locked, acq disabled, amort_years
                //                                repurposed as seasonal_months picker,
                //                                peak_markup_pct disabled
                //   it_equipment               — capital-locked, "Amort Yrs" title shifts
                //                                to "Refresh Cycle (yrs)"
                const lt = l.line_type || 'owned_facility';
                const norm = calc.normalizeAcqType ? calc.normalizeAcqType(l.acquisition_type) : (l.acquisition_type || 'lease');
                const isRented = lt === 'rented_mhe';
                const isIt = lt === 'it_equipment';
                const smStr = (() => {
                  // Normalize seasonal_months for display — array or missing → "10,11,12"
                  const mo = Array.isArray(l.seasonal_months) ? l.seasonal_months.filter(n => Number.isInteger(n) && n >= 1 && n <= 12) : null;
                  return (mo && mo.length) ? mo.join(',') : '10,11,12';
                })();
                const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
                const smTooltip = (() => {
                  const parsed = smStr.split(',').map(Number).filter(n => n >= 1 && n <= 12);
                  return parsed.length
                    ? `Peak rental active in: ${parsed.map(n => MONTH_ABBR[n-1]).join(', ')}`
                    : 'Enter peak months as comma-separated numbers 1-12 (defaults to 10,11,12 for Oct-Dec)';
                })();
                const renterDisabledStyle = 'style="background:var(--ies-gray-100,#f3f4f6);color:var(--ies-gray-400,#9ca3af);cursor:not-allowed;"';
                return `
                  <td>
                    ${isRented ? `
                      <select class="hub-input" disabled title="Rented MHE is opex-only — lease is the only option" ${renterDisabledStyle}>
                        <option selected>Rental</option>
                      </select>
                    ` : isIt ? `
                      <select class="hub-input" data-array="equipmentLines" data-idx="${i}" data-field="acquisition_type" data-equip-type-flip="${i}" title="IT Equipment is always capital (refresh-cycle amortized); change with care.">
                        <option value="capital" selected>Capital</option>
                        <option value="lease"${norm === 'lease' ? ' selected' : ''}>Lease</option>
                      </select>
                    ` : `
                      <select class="hub-input" data-array="equipmentLines" data-idx="${i}" data-field="acquisition_type" data-equip-type-flip="${i}" title="Capital = buy + depreciate; Lease = monthly operating lease; TI = built into facility (rolls into rent); Service = per-month managed service (no residual)">
                        <option value="capital"${norm === 'capital' ? ' selected' : ''}>Capital</option>
                        <option value="lease"${norm === 'lease'     ? ' selected' : ''}>Lease</option>
                        <option value="ti"${norm === 'ti'           ? ' selected' : ''}>TI</option>
                        <option value="service"${norm === 'service' ? ' selected' : ''}>Service</option>
                      </select>
                    `}
                  </td>
                  <td><input class="hub-input hub-num" type="number" value="${l.monthly_cost || 0}" data-array="equipmentLines" data-idx="${i}" data-field="monthly_cost" data-type="number" ${isRented ? 'title="Peak rental monthly rate per unit (default rates: reach $1,000 / walkie $650 / sit-down $2,500 / picker $900). Applied only in seasonal months."' : ''}/></td>
                  <td>
                    ${isRented ? `
                      <input class="hub-input hub-num" type="number" value="0" disabled ${renterDisabledStyle} title="Rentals have no acquisition cost" />
                    ` : `
                      <input class="hub-input hub-num" type="number" value="${l.acquisition_cost || 0}" data-array="equipmentLines" data-idx="${i}" data-field="acquisition_cost" data-type="number" ${(() => {
                        if ((norm === 'capital' || norm === 'ti') && (Number(l.acquisition_cost) || 0) <= 0) {
                          return `style="border-color: var(--ies-orange, #ff3a00); background: rgba(255,193,7,0.08);" title="$0 acquisition cost on a ${norm === 'capital' ? 'Capital' : 'TI'} line — set a unit cost or pull from the Equipment Catalog"`;
                        }
                        // 2026-04-30 PM (item 3a): leased lines correctly read $0 acquisition
                        // (the $/mo column is the cost). Mute the field + add a tooltip so the
                        // $0 doesn't read as missing data.
                        if (norm === 'lease' && (Number(l.acquisition_cost) || 0) <= 0) {
                          return `style="background: var(--ies-gray-50, #f9fafb); color: var(--ies-gray-500);" title="Leased — see $/mo column for cost. $0 acquisition is intentional for leases."`;
                        }
                        return '';
                      })()} />
                    `}
                  </td>
                  <td><input class="hub-input hub-num" type="number" value="${l.monthly_maintenance || 0}" data-array="equipmentLines" data-idx="${i}" data-field="monthly_maintenance" data-type="number" ${isRented ? 'title="Optional maintenance uplift per rental unit — typically bundled into the rental rate, so leave 0"' : ''}/></td>
                  <td>
                    ${isRented ? `
                      <input class="hub-input" type="text" value="${smStr}" data-array="equipmentLines" data-idx="${i}" data-field="seasonal_months" data-type="season-months" title="${escapeAttr(smTooltip)}" style="font-size:11px;text-align:center;" />
                    ` : isIt ? `
                      <input class="hub-input hub-num" type="number" value="${l.amort_years || 5}" data-array="equipmentLines" data-idx="${i}" data-field="amort_years" data-type="number" title="Refresh Cycle (yrs) — how often IT devices are replaced. Typical: 3 yrs RF/handhelds, 5 yrs printers/APs, 7 yrs switches." />
                    ` : `
                      <input class="hub-input hub-num" type="number" value="${l.amort_years || 5}" data-array="equipmentLines" data-idx="${i}" data-field="amort_years" data-type="number" />
                    `}
                  </td>
                  <td>
                    ${isRented ? `
                      <input class="hub-input hub-num" type="number" value="0" disabled ${renterDisabledStyle} title="Rented lines are 100% seasonal — no additional peak-% markup needed" />
                    ` : `
                      <input class="hub-input hub-num" type="number" min="0" max="100" step="1" value="${l.peak_markup_pct || 0}" data-array="equipmentLines" data-idx="${i}" data-field="peak_markup_pct" data-type="number" title="${escapeAttr(peakTooltip)}" />
                    `}
                  </td>
                `;
              })()}
              <td class="hub-num" title="${lineBd.seasonal > 0 ? `Baseline ${calc.formatCurrency(lineBd.baseline)} + Seasonal ${calc.formatCurrency(lineBd.seasonal)}` : 'Baseline only'}">
                ${calc.formatCurrency(calc.equipLineTableCost(l, overflow))}${lineBd.seasonal > 0 ? `<span style="display:block;font-size:10px;color:var(--ies-orange, #ff3a00);font-weight:600;">+${calc.formatCurrency(lineBd.seasonal, {compact:true})} peak</span>` : ''}
              </td>
              <td class="cm-actions"><button class="cm-delete-btn" data-action="delete-equipment" data-idx="${i}" title="Delete row">×</button></td>
            </tr>
          `;}).join('')}
          ${lineCount === 0 ? `
            <tr><td colspan="12" class="cm-empty">No equipment lines yet. Click Auto-Generate Equipment or Add Equipment Line to start.</td></tr>
          ` : ''}
          ${breakdown.seasonal > 0 ? `
            <tr style="background:rgba(217,119,6,0.06);">
              <td colspan="10" style="font-weight:600;color:var(--ies-orange, #ff3a00);">↳ Seasonal Uplift (short-term rental during peak)</td>
              <td class="hub-num" style="font-weight:600;color:var(--ies-orange, #ff3a00);">+${calc.formatCurrency(breakdown.seasonal)}</td>
              <td></td>
            </tr>
            <tr>
              <td colspan="10" style="font-weight:500;color:var(--ies-gray-500);font-size:12px;">Baseline year-round</td>
              <td class="hub-num" style="color:var(--ies-gray-500);font-size:12px;">${calc.formatCurrency(breakdown.baseline)}</td>
              <td></td>
            </tr>
          ` : ''}
          <tr class="cm-total-row"><td colspan="10">Operating Cost${breakdown.seasonal > 0 ? ' (baseline + seasonal)' : ''}</td><td class="hub-num">${calc.formatCurrency(total)}</td><td></td></tr>
          <tr><td colspan="10" style="font-weight:600; color: var(--ies-gray-500);">Capital Investment</td><td class="hub-num u-semibold">${calc.formatCurrency(capital)}</td><td></td></tr>
          ${(() => {
            // EQ-3: surface IT vs non-IT capital split below the total so
            // buy-to-peak IT capex is distinct from MHE/racking purchases.
            const split = calc.equipmentCapitalByType(lines);
            if (split.total <= 0) return '';
            return `
              <tr class="u-cap u-muted">
                <td colspan="10" style="text-align:right;padding-right:8px;">↳ IT capex / non-IT capex</td>
                <td class="hub-num" title="EQ-3: IT equipment (RF terminals, printers, APs) capital split out from MHE/racking/conveyor capital. IT refresh cycles (3-7 yrs) differ from MHE life (10+ yrs), so deal modelers want this separated.">${calc.formatCurrency(split.itCapital, {compact:true})} / ${calc.formatCurrency(split.nonItCapital, {compact:true})}</td>
                <td></td>
              </tr>
            `;
          })()}
        </tbody>
      </table>
    </div>

    ${(() => {
      // EQ-1 + EQ-2: Own vs Rent vs Buy-to-Peak ROI compare panel.
      // Only renders when there are MHE lines with cost data — otherwise
      // the comparison is meaningless. Honors the contract term so the
      // 5-year default reflects real deal length.
      const mheLines = lines.filter(l => l && l.category === 'MHE');
      if (mheLines.length === 0) return '';
      const contractYrs = parseInt(model.projectDetails?.contractTerm) || 5;
      const peakOverflowByMHE = mheLines.map(line => {
        const idx = lines.indexOf(line);
        return overflowByLine[idx] || null;
      });
      const roi = calc.totalEquipment3WayRoi(lines, { peakOverflowByLine: lines.map((_, i) => overflowByLine[i]), years: contractYrs });
      // Wins/savings vs the worst alternative for headline framing.
      const ownVsRent = roi.rentYearRound - roi.ownYearRound;
      const buyToPeakVsOwn = roi.ownYearRound - roi.buyToPeak;
      const cheapestPretty = roi.cheapest === 'buy_to_peak' ? 'Buy-to-Peak' : roi.cheapest === 'own' ? 'Own Year-Round' : 'Rent Year-Round';
      const cheapestColor = roi.cheapest === 'buy_to_peak' ? '#0ea5e9' : roi.cheapest === 'own' ? '#10b981' : '#d97706';
      return `
      <div class="hub-card" style="margin-top:24px;border-left:4px solid ${cheapestColor};padding:16px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-400);">MHE ROI · Own vs Rent vs Buy-to-Peak</div>
            <div style="font-size:13px;color:var(--ies-gray-500);margin-top:2px;">${roi.mheLineCount} MHE line(s) · ${contractYrs}-year horizon · cheapest: <strong style="color:${cheapestColor};">${cheapestPretty}</strong></div>
          </div>
          <div style="font-size:11px;color:var(--ies-gray-400);max-width:340px;text-align:right;line-height:1.5;">Own = capital ÷ amort + maint · Rent = $/mo × 12 × qty · Buy-to-Peak = own steady-state + rent peak overflow.</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px;">
          <div style="border:2px solid ${roi.cheapest==='own'?'#10b981':'#e5e7eb'};border-radius:8px;padding:12px;background:${roi.cheapest==='own'?'rgba(16,185,129,0.05)':'#fff'};">
            <div style="font-size:11px;font-weight:700;color:#10b981;letter-spacing:0.5px;">OWN YEAR-ROUND</div>
            <div style="font-size:22px;font-weight:700;color:var(--ies-blue);margin-top:4px;">${calc.formatCurrency(roi.ownYearRound, {compact:true})}</div>
            <div class="u-cap u-muted u-mt-1">Capital amortized + maintenance over ${contractYrs} yr</div>
          </div>
          <div style="border:2px solid ${roi.cheapest==='rent'?'var(--c-warn-strong)':'#e5e7eb'};border-radius:8px;padding:12px;background:${roi.cheapest==='rent'?'rgba(217,119,6,0.05)':'#fff'};">
            <div style="font-size:11px;font-weight:700;color:var(--c-warn-strong);letter-spacing:0.5px;">RENT YEAR-ROUND</div>
            <div style="font-size:22px;font-weight:700;color:var(--ies-blue);margin-top:4px;">${calc.formatCurrency(roi.rentYearRound, {compact:true})}</div>
            <div class="u-cap u-muted u-mt-1">Monthly rate × 12 × qty × ${contractYrs} yr</div>
          </div>
          <div style="border:2px solid ${roi.cheapest==='buy_to_peak'?'#0ea5e9':'#e5e7eb'};border-radius:8px;padding:12px;background:${roi.cheapest==='buy_to_peak'?'rgba(14,165,233,0.05)':'#fff'};">
            <div style="font-size:11px;font-weight:700;color:#0ea5e9;letter-spacing:0.5px;">BUY-TO-PEAK ✓</div>
            <div style="font-size:22px;font-weight:700;color:var(--ies-blue);margin-top:4px;">${calc.formatCurrency(roi.buyToPeak, {compact:true})}</div>
            <div class="u-cap u-muted u-mt-1">Own steady-state + rent peak overflow</div>
          </div>
        </div>

        <!-- EQ-2: per-line break-even table -->
        <div style="font-size:12px;font-weight:700;color:var(--ies-gray-500);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;">Per-Line Break-Even (Peak Months / yr where Rent wins)</div>
        <div style="overflow-x:auto;">
          <table class="hub-datatable hub-datatable--dense" style="width:100%;font-size:12px;">
            <thead>
              <tr>
                <th class="u-left">Line</th>
                <th class="hub-num">Qty</th>
                <th class="hub-num" title="Per-unit cost of owning (capital ÷ amort_yrs + maintenance × 12)">Annual Own / Unit</th>
                <th class="hub-num" title="Monthly rental rate per unit (from $/Mo column or 1.5%/mo of acq cost as fallback)">Rent $/Mo / Unit</th>
                <th class="hub-num" title="Peak months/year at which renting matches the cost of owning. <0.5 = Always Rent · >12 = Always Own. Anything in-between = the buy-to-peak sweet spot.">Break-Even (mo/yr)</th>
                <th>Verdict</th>
              </tr>
            </thead>
            <tbody>
              ${roi.perLine.map(({ line, roi: lr }) => {
                if (!lr) return '';
                const verdictPretty = lr.verdict === 'always_own' ? '<span style="color:var(--c-success-strong)">' + icon('circle') + '</span> Always Own' : lr.verdict === 'always_rent' ? '<span style="color:var(--ies-orange)">' + icon('circle') + '</span> Always Rent' : lr.verdict === 'buy_to_peak' ? '<span style="color:var(--c-info-strong)">' + icon('circle') + '</span> Buy-to-Peak' : '<span style="color:var(--ies-gray-400)">' + icon('circle') + '</span> Tied';
                const beStr = lr.breakEvenPeakMonths >= 12 ? '> 12' : lr.breakEvenPeakMonths < 0.5 ? '< 0.5' : lr.breakEvenPeakMonths.toFixed(1);
                return `
                  <tr>
                    <td>${escapeAttr(line.equipment_name || '(unnamed)')}</td>
                    <td class="hub-num">${lr.qtyBaseline}</td>
                    <td class="hub-num">${calc.formatCurrency(lr.annualOwnPerUnit, {compact:true})}</td>
                    <td class="hub-num">${calc.formatCurrency(lr.monthlyRentPerUnit, {compact:true})}</td>
                    <td class="hub-num"><strong>${beStr}</strong>${lr.peakMonths > 0 ? ` <span style="color:var(--ies-gray-400);font-size:10px;">(${lr.peakMonths} actual)</span>` : ''}</td>
                    <td>${verdictPretty}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        ${roi.cheapest === 'buy_to_peak' && buyToPeakVsOwn > 0 ? `
          <div style="margin-top:12px;padding:10px 12px;background:rgba(14,165,233,0.07);border-left:3px solid #0ea5e9;border-radius:4px;font-size:12px;color:var(--ies-blue);">
            <strong>Buy-to-Peak saves ${calc.formatCurrency(buyToPeakVsOwn, {compact:true})}</strong> over Own Year-Round across ${contractYrs} yr — own steady-state and rent the seasonal overflow only when peak labor demands it.
          </div>` : ''}
        ${roi.cheapest === 'own' && ownVsRent > 0 ? `
          <div style="margin-top:12px;padding:10px 12px;background:rgba(16,185,129,0.07);border-left:3px solid #10b981;border-radius:4px;font-size:12px;color:#065f46;">
            <strong>Own Year-Round saves ${calc.formatCurrency(ownVsRent, {compact:true})}</strong> over Rent Year-Round across ${contractYrs} yr — at this utilization, capital recovery beats short-term rental.
          </div>` : ''}
      </div>
    `;
    })()}

    <button class="cm-add-row-btn" data-action="add-equipment">+ Add Equipment Line</button>

    ${renderCapitalPlanCard(lines)}
  `;
}

/**
 * Phase 2 asset master (2026-06-12) — Capital Loading editor + Capital Plan.
 * Loading editor: per capital/TI line, contingency / freight / tax /
 * allowances %, residual $, life (months), amort method — with a live
 * loaded-cost breakdown (Roadmap §Phase 2 "Advanced panel").
 * Capital Plan: computeCapital() rollup — loaded capex by category, monthly
 * depreciation, lease-vs-capital split, year-end book values.
 */
function renderCapitalPlanCard(lines) {
  const capIdx = (lines || [])
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => {
      const t = calc.normalizeAcqType(l.acquisition_type);
      return t === 'capital' || t === 'ti';
    });
  if (capIdx.length === 0) return '';

  const contractYrs = Math.max(1, parseInt(model.projectDetails?.contractTerm) || 5);
  const cap = calc.computeCapital(lines, { contractMonths: contractYrs * 12 });
  const fmtC = v => calc.formatCurrency(v, { compact: true });

  const loadingRows = capIdx.map(({ l, i }) => {
    const bd = calc.assetLoadedCostBreakdown(l);
    const isTi = calc.normalizeAcqType(l.acquisition_type) === 'ti';
    const loadedTip = `Base ${fmtC(bd.baseUnit)} + cont ${fmtC(bd.contingency)} + frt ${fmtC(bd.freight)} + tax ${fmtC(bd.tax)} + allow ${fmtC(bd.allowances)} = ${fmtC(bd.loadedUnit)}/unit × ${bd.qty}`;
    return `
      <tr>
        <td>${escapeAttr(l.equipment_name || '(unnamed)')}${isTi ? ' <span style="font-size:10px;color:var(--c-warn-strong);font-weight:700;">TI</span>' : ''}</td>
        <td class="hub-num"><input class="hub-input hub-num" type="number" min="0" step="0.5" value="${l.contingency_pct ?? 0}" data-array="equipmentLines" data-idx="${i}" data-field="contingency_pct" data-type="number" /></td>
        <td class="hub-num"><input class="hub-input hub-num" type="number" min="0" step="0.5" value="${l.freight_pct ?? 0}" data-array="equipmentLines" data-idx="${i}" data-field="freight_pct" data-type="number" /></td>
        <td class="hub-num"><input class="hub-input hub-num" type="number" min="0" step="0.5" value="${l.tax_pct ?? 0}" data-array="equipmentLines" data-idx="${i}" data-field="tax_pct" data-type="number" /></td>
        <td class="hub-num"><input class="hub-input hub-num" type="number" min="0" step="0.5" value="${l.allowances_pct ?? 0}" data-array="equipmentLines" data-idx="${i}" data-field="allowances_pct" data-type="number" /></td>
        <td class="hub-num"><input class="hub-input hub-num" type="number" min="0" step="100" value="${l.residual_value ?? 0}" data-array="equipmentLines" data-idx="${i}" data-field="residual_value" data-type="number" ${isTi ? 'disabled title="TI assets stay with the building — no residual"' : ''} /></td>
        <td class="hub-num"><input class="hub-input hub-num" type="number" min="1" step="12" value="${l.useful_life_months ?? calc.equipLifeMonths(l)}" data-array="equipmentLines" data-idx="${i}" data-field="useful_life_months" data-type="number" ${isTi ? 'disabled title="TI amortizes via facility rent over the lease term"' : ''} /></td>
        <td>
          <select class="hub-input" data-array="equipmentLines" data-idx="${i}" data-field="amort_method" ${isTi ? 'disabled' : ''}>
            <option value="straight_line"${(l.amort_method || 'straight_line') === 'straight_line' ? ' selected' : ''}>Straight-line</option>
            <option value="declining_balance"${l.amort_method === 'declining_balance' ? ' selected' : ''}>Declining bal.</option>
          </select>
        </td>
        <td class="hub-num" title="${escapeAttr(loadedTip)}"><strong>${fmtC(bd.total)}</strong></td>
      </tr>`;
  }).join('');

  const catRows = Object.entries(cap.capexByCategory)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, v]) => `<tr><td>${escapeAttr(cat)}</td><td class="hub-num">${fmtC(v)}</td><td class="hub-num">${cap.totalCapex > 0 ? (100 * v / cap.totalCapex).toFixed(1) : '0.0'}%</td></tr>`)
    .join('');

  const yearEnds = [];
  for (let y = 1; y <= contractYrs; y++) {
    const m = Math.min(y * 12 - 1, cap.series.length - 1);
    yearEnds.push(`<div class="u-center"><div style="font-size:10px;color:var(--ies-gray-400);font-weight:700;">EOY ${y}</div><div style="font-size:13px;font-weight:700;color:var(--ies-blue);">${fmtC(cap.series[m].book_value)}</div></div>`);
  }

  return `
    <details class="cm-card" style="margin-top:16px;padding:14px 16px;">
      <summary style="cursor:pointer;font-weight:700;color:var(--ies-blue);font-size:13px;">
        ⚙ Capital Plan — loaded costs, depreciation &amp; book value
        <span style="font-weight:400;color:var(--ies-gray-500);font-size:12px;margin-left:8px;">
          ${fmtC(cap.totalCapex)} loaded capex · ${fmtC(cap.series[0]?.depreciation || 0)}/mo depreciation · ${fmtC(cap.totalLeaseOpexMo)}/mo operating leases
        </span>
      </summary>
      <div class="u-mt-3">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-400);margin-bottom:6px;">Capital Loading (capital + TI lines)</div>
        <div class="cm-table-scroll">
          <table class="hub-datatable hub-datatable--dense" style="width:100%;font-size:12px;">
            <thead>
              <tr>
                <th class="u-left">Line</th>
                <th class="hub-num" title="Contingency % of base unit cost">Cont %</th>
                <th class="hub-num" title="Freight % of base unit cost">Frt %</th>
                <th class="hub-num" title="Sales/use tax % of base unit cost">Tax %</th>
                <th class="hub-num" title="Install / allowances % of base unit cost">Allow %</th>
                <th class="hub-num" title="Salvage value at end of life (absolute $, whole line)">Residual $</th>
                <th class="hub-num" title="Useful life in months (drives depreciation)">Life (mo)</th>
                <th title="Straight-line or double-declining balance with SL switch">Method</th>
                <th class="hub-num" title="Loaded line total — hover for the base + loading breakdown">Loaded Total</th>
              </tr>
            </thead>
            <tbody>${loadingRows}</tbody>
          </table>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:14px;">
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-400);margin-bottom:6px;">Capex by Category (loaded)</div>
            <table class="hub-datatable hub-datatable--dense" style="width:100%;font-size:12px;">
              <thead><tr><th class="u-left">Category</th><th class="hub-num">Capex</th><th class="hub-num">Share</th></tr></thead>
              <tbody>${catRows || '<tr><td colspan="3" style="color:var(--ies-gray-400);">No capital purchases — all lines lease/service/TI.</td></tr>'}</tbody>
            </table>
          </div>
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:var(--ies-gray-400);margin-bottom:6px;">Book Value Roll-Forward (year-end)</div>
            <div style="display:grid;grid-template-columns:repeat(${Math.min(contractYrs, 5)},1fr);gap:8px;padding:8px;border:1px solid var(--ies-gray-200, #e5e7eb);border-radius:8px;">
              ${yearEnds.slice(0, 5).join('')}
            </div>
            <div style="font-size:11px;color:var(--ies-gray-400);margin-top:8px;line-height:1.5;">
              Operating leases (${fmtC(cap.totalLeaseOpexMo)}/mo) flow straight to opex and never hit capex.
              TI lines amortize via facility rent, not the equipment capital plan.
              Per-asset schedules persist to the database on save.
            </div>
          </div>
        </div>
      </div>
    </details>
  `;
}

/**
 * Sync MLV seasonal flex → Equipment + Indirect lines (Brock 2026-04-20).
 * Non-destructive: never touches line.quantity or line.headcount. Only sets
 * peak_markup_pct / peak_only_hc / peak_months — so the user's baseline
 * inputs are preserved.
 *
 * Default markup rates reflect standard short-term rental / temp-agency
 * premiums; the user can tune them per-line afterward. A default of 0 is
 * retained for lines where we can't find a match (leaves them baseline-
 * only). Shows a toast summarizing what was touched.
 */
function syncSeasonalFlex() {
  const mlv = _tryComputeMlvForEquipment();
  if (!mlv) {
    showToast('Cannot sync — populate Labor lines first', 'warn');
    return;
  }
  const shiftsPerDay = Math.max(1, Math.floor(model.shifts?.shiftsPerDay || 1));
  const byMhe = mlv.summary?.byMhe || {};
  const byIt = mlv.summary?.byIt || {};
  const indirectSum = mlv.summary?.indirect;
  const DEFAULT_EQUIP_MARKUP = 20;
  const DEFAULT_INDIRECT_MARKUP = 30;
  const DEFAULT_PEAK_MONTHS = 3;

  let equipTouched = 0;
  let indirectTouched = 0;

  // ── Equipment: set peak_markup_pct where the line matches a type with seasonal flex ──
  for (const line of (model.equipmentLines || [])) {
    const cat = (line.category || '').toLowerCase();
    const name = (line.equipment_name || '').toLowerCase();
    const mheType = line.mhe_type || '';
    const itDevice = line.it_device || '';

    let summary = null;
    if (mheType && byMhe[mheType]) summary = byMhe[mheType];
    else if (itDevice && byIt[itDevice]) summary = byIt[itDevice];
    else if (cat === 'mhe') {
      for (const key of Object.keys(byMhe)) {
        if (name.includes(key.replace(/_/g, ' ')) || name.includes(key)) { summary = byMhe[key]; break; }
      }
    } else if (cat === 'it') {
      for (const key of Object.keys(byIt)) {
        if (name.includes(key.replace(/_/g, ' ')) || name.includes(key)) { summary = byIt[key]; break; }
      }
    }
    if (summary && summary.seasonalCount > 0) {
      // Only set if not already user-configured (non-destructive)
      if (!line.peak_markup_pct || line.peak_markup_pct === 0) {
        line.peak_markup_pct = DEFAULT_EQUIP_MARKUP;
        equipTouched++;
      }
    }
  }

  // ── Indirect: set peak_only_hc + peak_months + peak_markup_pct per-role ──
  if (indirectSum && indirectSum.byRole && indirectSum.seasonalHc > 0) {
    const byRole = Object.fromEntries(indirectSum.byRole.map(r => [r.role, r]));
    for (const line of (model.indirectLaborLines || [])) {
      const roleMatch = byRole[line.role_name];
      if (roleMatch && roleMatch.seasonalHc > 0) {
        // Non-destructive: only fill if unset
        let changed = false;
        if (!line.peak_only_hc || line.peak_only_hc === 0) {
          line.peak_only_hc = roleMatch.seasonalHc;
          changed = true;
        }
        if (!line.peak_months || line.peak_months === 0) {
          line.peak_months = DEFAULT_PEAK_MONTHS;
          changed = true;
        }
        if (!line.peak_markup_pct || line.peak_markup_pct === 0) {
          line.peak_markup_pct = DEFAULT_INDIRECT_MARKUP;
          changed = true;
        }
        if (changed) indirectTouched++;
      }
    }
  }

  _markCmDirty();
  refreshNavCompletion();
  renderSection();

  const parts = [];
  if (equipTouched > 0) parts.push(`${equipTouched} equipment line${equipTouched === 1 ? '' : 's'} (default ${DEFAULT_EQUIP_MARKUP}% markup)`);
  if (indirectTouched > 0) parts.push(`${indirectTouched} indirect role${indirectTouched === 1 ? '' : 's'} (${DEFAULT_PEAK_MONTHS} peak months, ${DEFAULT_INDIRECT_MARKUP}% markup)`);
  if (parts.length === 0) {
    showToast('Nothing to sync — lines already have seasonal settings or no matches found', 'info');
  } else {
    showToast(`Seasonal flex synced: ${parts.join(' + ')}. Tune per-line in Equipment / Indirect.`, 'success');
  }
}

/**
 * Build an MLV computation for the current model — used by Equipment +
 * Indirect renders to pull the seasonal FTE curve. Wraps computeMonthlyLaborView
 * with defensive fallbacks so it never throws if the caller's state is
 * partial (e.g., no labor lines, no periods loaded yet).
 *
 * @returns {Object|null} — full MLV result, or null when unbuildable.
 */
function _tryComputeMlvForEquipment() {
  try {
    if (!(model.laborLines || []).length) return null;
    // M2 (2026-07-10) — shared recompute seam, no-indirect variant (the
    // equipment overflow probe never ran the indirect auto-generator).
    return computeAll(_computeCtx()).getMlv(false);
  } catch (e) {
    console.warn('[CM] MLV build failed for equipment overflow:', e);
    return null;
  }
}

function renderOverhead() {
  const lines = model.overheadLines || [];
  const total = calc.totalOverheadCost(lines);
  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Overhead</div>
        <div class="cm-section-desc">Facility overhead, IT, insurance, and administrative costs.</div>
      </div>
    </div>

    <div class="cm-section-toolbar">
      <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="auto-gen-overhead">${(model.overheadLines || []).length > 0 ? '↻ Regenerate Overhead' : icon('bolt') + ' Auto-Generate Overhead'}</button>
      <span class="cm-section-toolbar__hint">${(model.overheadLines || []).length > 0 ? `<b>${(model.overheadLines || []).length} rows auto-generated</b> — click Regenerate to replace. ` : ''}One-click seed from facility sqft + headcount. All rows editable.</span>
    </div>

    <div class="cm-table-scroll">
      <table class="hub-datatable hub-datatable--dense cm-table-overhead cm-tidy-table">
        <thead>
          <tr>
            <th style="width:22%;">Category</th>
            <th>Description</th>
            <th style="width:96px;">Basis</th>
            <th class="hub-num" style="width:120px;">Amount</th>
            <th class="hub-num" style="width:100px;">Annual</th>
            <th class="cm-actions" style="width:36px;"></th>
          </tr>
        </thead>
        <tbody>
          ${lines.map((l, i) => `
            <tr>
              <td><input class="hub-input" value="${escapeAttr(l.category || '')}" title="${escapeAttr(l.category || '')}" data-array="overheadLines" data-idx="${i}" data-field="category" />${renderHeuristicChip(l, { category: 'overhead' })}</td>
              <td><input class="hub-input" value="${escapeHtml(l.description || l.notes || '')}" title="${escapeAttr(l.description || l.notes || '')}" data-array="overheadLines" data-idx="${i}" data-field="description" /></td>
              <td>
                <select class="hub-input cm-tidy-sel" data-array="overheadLines" data-idx="${i}" data-field="cost_type">
                  <option value="monthly"${l.cost_type === 'monthly' ? ' selected' : ''}>Monthly</option>
                  <option value="annual"${l.cost_type !== 'monthly' ? ' selected' : ''}>Annual</option>
                </select>
              </td>
              <td class="hub-num"><span class="cm-money"><span>$</span><input class="hub-input hub-num" type="text" inputmode="decimal" value="${(n => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 }))(l.cost_type === 'monthly' ? l.monthly_cost : l.annual_cost)}" data-field-commit="change" data-array="overheadLines" data-idx="${i}" data-field="${l.cost_type === 'monthly' ? 'monthly_cost' : 'annual_cost'}" data-type="currency" /></span></td>
              <td class="hub-num">${calc.formatCurrency(calc.overheadLineAnnual(l), {decimals: 0})}</td>
              <td class="cm-actions"><button class="cm-delete-btn" data-action="delete-overhead" data-idx="${i}" title="Delete row">×</button></td>
            </tr>
          `).join('')}
          ${lines.length === 0 ? `
            <tr><td colspan="6" class="cm-empty">No overhead lines yet. Click Auto-Generate or Add Overhead Line.</td></tr>
          ` : ''}
          <tr class="cm-total-row"><td colspan="4">Total Overhead</td><td class="hub-num">${calc.formatCurrency(total)}</td><td></td></tr>
        </tbody>
      </table>
    </div>
    <button class="cm-add-row-btn" data-action="add-overhead">+ Add Overhead Line</button>
  `;
}

function renderVas() {
  const lines = model.vasLines || [];
  const total = calc.totalVasCost(lines);
  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Value-Added Services</div>
        <div class="cm-section-desc">Kitting, labeling, special packaging, and other VAS line items.</div>
      </div>
    </div>
    <div class="cm-table-scroll">
      <table class="hub-datatable hub-datatable--dense cm-table-vas">
        <thead>
          <tr>
            <th style="width:42%;">Service</th>
            <th style="width:18%;">Rate</th>
            <th style="width:20%;">Volume</th>
            <th class="hub-num" style="width:18%;">Annual Cost</th>
            <th class="cm-actions"></th>
          </tr>
        </thead>
        <tbody>
          ${lines.map((l, i) => `
            <tr>
              <td><input class="hub-input" value="${l.service || ''}" data-array="vasLines" data-idx="${i}" data-field="service" /></td>
              <td><input class="hub-input hub-num" type="number" value="${l.rate || 0}" step="0.01" data-array="vasLines" data-idx="${i}" data-field="rate" data-type="number" /></td>
              <td><input class="hub-input hub-num" type="number" value="${l.volume || 0}" data-array="vasLines" data-idx="${i}" data-field="volume" data-type="number" /></td>
              <td class="hub-num">${calc.formatCurrency(calc.vasLineAnnual(l))}</td>
              <td class="cm-actions"><button class="cm-delete-btn" data-action="delete-vas" data-idx="${i}" title="Delete row">×</button></td>
            </tr>
          `).join('')}
          ${lines.length === 0 ? `
            <tr><td colspan="5" class="cm-empty">No VAS lines yet. Click Add VAS Line to start.</td></tr>
          ` : ''}
          <tr class="cm-total-row"><td colspan="3">Total VAS</td><td class="hub-num">${calc.formatCurrency(total)}</td><td></td></tr>
        </tbody>
      </table>
    </div>
    <button class="cm-add-row-btn" data-action="add-vas">+ Add VAS Line</button>
  `;
}

function renderFinancial() {
  const f = model.financial || {};
  // M1 (2026-04-21): G&A + Mgmt Fee are the source of truth; targetMargin
  // is the derived sum, kept for downstream back-compat. Defaults: G&A 4.5,
  // Mgmt Fee 7.5 → Total 12.0 (W1 2026-07-13 — was 16, a pre-M1 fossil).
  const ga  = Number(f.gaMargin  ?? (Number(f.targetMargin || 12) * 0.375).toFixed(2));
  const mgmt = Number(f.mgmtFeeMargin ?? (Number(f.targetMargin || 12) * 0.625).toFixed(2));
  const total = Number((ga + mgmt).toFixed(2));
  const grossUpFactor = (1 / (1 - total / 100)).toFixed(2);
  const contractType = model.projectDetails?.contractType || 'fixed_variable';
  const buckets = model.pricingBuckets || [];
  const storageBucket = buckets.find(b => /storage/i.test(b.name || b.id || ''));
  const mgmtFeeBucket = buckets.find(b => /mgmt|manage/i.test(b.name || b.id || ''));
  const autoBucket = storageBucket || mgmtFeeBucket || buckets[0];
  const autoLabel = autoBucket
    ? `Auto — routes to ${autoBucket.name}`
    : 'Auto — Storage bucket if available, otherwise Management Fee';

  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Financial Assumptions</div>
        <div class="cm-section-desc">Margin build-up, growth rates, return targets, and how costs flow into pricing buckets. Revenue is calculated cost-plus: <strong>Revenue = Cost ÷ (1 − Total Margin)</strong>.</div>
      </div>
    </div>

    <div class="cm-fin-grid">

      <!-- ============== Card 1 — Margin & Pricing ============== -->
      <section class="cm-fin-section">
        <header class="cm-fin-section__header">
          <h3>Margin &amp; Pricing</h3>
          <p>The components that build revenue on top of cost, and how the deal is invoiced.</p>
        </header>

        <div class="hub-field hub-field--full">
          <label class="hub-field__label">Target Margin Components</label>
          <div class="cm-margin-split">
            <div class="cm-margin-split-field">
              <div class="cm-margin-split-sublabel" title="Corporate overhead layer that scales with the deal. Typical default 6%.">G&amp;A Margin (%)</div>
              <input class="hub-input" type="number" step="0.25" min="0" max="30" value="${ga}" data-field="financial.gaMargin" data-type="number" data-field-commit="change" />
            </div>
            <div class="cm-margin-split-op">+</div>
            <div class="cm-margin-split-field">
              <div class="cm-margin-split-sublabel" title="Management fee margin layered on top of cost + G&A. Typical default 10%.">Mgmt Fee Margin (%)</div>
              <input class="hub-input" type="number" step="0.25" min="0" max="30" value="${mgmt}" data-field="financial.mgmtFeeMargin" data-type="number" data-field-commit="change" />
            </div>
            <div class="cm-margin-split-op">=</div>
            <div class="cm-margin-split-total">
              <div class="cm-margin-split-sublabel">Total Margin</div>
              <div class="cm-margin-split-total-value">${total.toFixed(2)}%</div>
            </div>
          </div>
          <div class="hub-field__hint">Every $1 of cost generates <strong>$${grossUpFactor}</strong> of revenue. The Pricing Schedule shows each bucket\'s revenue broken into G&amp;A and management-fee components.</div>
        </div>

        <div class="hub-field hub-field--full" style="margin-top:14px;">
          <label class="hub-field__label">Contract Type</label>
          <select class="hub-input" data-field="projectDetails.contractType">
            <option value="fixed_variable"${contractType === 'fixed_variable' ? ' selected' : ''}>Fixed / Variable (standard bucketed pricing)</option>
            <option value="open_book"${contractType === 'open_book' ? ' selected' : ''}>Open Book (cost pass-through + declared margin)</option>
            <option value="unit_rate"${contractType === 'unit_rate' ? ' selected' : ''}>Unit Rate (per-unit rate-card emphasis)</option>
            <option value="split_month"${contractType === 'split_month' ? ' selected' : ''}>Split-Month Billing (fixed monthly fee + variable arrears)</option>
          </select>
          <div class="hub-field__hint">All four use the cost-plus formula above. They differ only in how the invoice is presented and when cash arrives. Split-Month divides the bill into a fixed management fee (paid net-15) and a variable transaction fee (paid net-30 from month-end).</div>
        </div>

        ${contractType === 'split_month' ? `
          <div class="hub-field hub-field--full cm-split-month-controls" style="margin-top:14px;">
            <div class="cm-split-month-header">
              <span class="cm-split-month-title">Split-Month Billing Configuration</span>
              <span class="cm-split-month-subtitle">The customer is invoiced in two cycles per month. Mix and DSO per stream determine the weighted-average DSO used in the cash-flow engine.</span>
            </div>
            <div class="cm-split-month-grid">
              <div class="hub-field">
                <label class="hub-field__label" title="Share of total revenue billed as a fixed monthly management fee at start-of-month. Covers overhead, management, facility. The remainder is billed as a variable transaction fee at month-end.">Fixed Fee (% of total revenue)</label>
                <input class="hub-input" type="number" step="5" min="0" max="100" value="${model.projectDetails?.splitBillingFixedPct != null ? model.projectDetails.splitBillingFixedPct : 40}" data-field="projectDetails.splitBillingFixedPct" data-type="number" data-field-commit="change" />
                <div class="hub-field__hint">30–50% typical. Default 40%.</div>
              </div>
              <div class="hub-field">
                <label class="hub-field__label" title="Days Sales Outstanding for the fixed-fee stream. Short — billed day 1, collected net-15.">Fixed-Fee DSO (days)</label>
                <input class="hub-input" type="number" step="1" min="0" max="90" value="${model.projectDetails?.splitBillingFixedDsoDays != null ? model.projectDetails.splitBillingFixedDsoDays : 15}" data-field="projectDetails.splitBillingFixedDsoDays" data-type="number" data-field-commit="change" />
                <div class="hub-field__hint">Default 15 days.</div>
              </div>
              <div class="hub-field">
                <label class="hub-field__label" title="DSO for the variable transaction-fee stream. Longer — billed day 30 (month-end), collected net-30 → ~60 days after service delivery.">Variable-Fee DSO (days)</label>
                <input class="hub-input" type="number" step="1" min="0" max="120" value="${model.projectDetails?.splitBillingVariableDsoDays != null ? model.projectDetails.splitBillingVariableDsoDays : 45}" data-field="projectDetails.splitBillingVariableDsoDays" data-type="number" data-field-commit="change" />
                <div class="hub-field__hint">Default 45 days.</div>
              </div>
            </div>
            ${(() => {
              const fixedPct = Number(model.projectDetails?.splitBillingFixedPct ?? 40);
              const fixedDso = Number(model.projectDetails?.splitBillingFixedDsoDays ?? 15);
              const varDso   = Number(model.projectDetails?.splitBillingVariableDsoDays ?? 45);
              const weightedDso = (fixedPct / 100) * fixedDso + (1 - fixedPct / 100) * varDso;
              return `
                <div class="cm-split-month-weighted">
                  Weighted-average DSO applied to revenue: <strong>${weightedDso.toFixed(1)} days</strong>
                  (= ${fixedPct.toFixed(0)}% × ${fixedDso} + ${(100 - fixedPct).toFixed(0)}% × ${varDso})
                </div>
              `;
            })()}
          </div>
        ` : ''}
      </section>

      <!-- ============== Card 2 — Year-Over-Year Growth ============== -->
      <section class="cm-fin-section">
        <header class="cm-fin-section__header">
          <h3>Year-Over-Year Growth</h3>
          <p>Annual rates that compound across the multi-year P&amp;L.</p>
        </header>
        <div class="cm-fin-row cm-fin-row--3">
          <div class="hub-field">
            <label class="hub-field__label">Volume Growth (% / yr)</label>
            <input class="hub-input" type="number" value="${f.volumeGrowth || 3}" step="0.5" data-field="financial.volumeGrowth" data-type="number" />
            <div class="hub-field__hint">Applied to inbound, outbound, and storage volumes for years 2+.</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">Labor Escalation (% / yr)</label>
            <input class="hub-input" type="number" value="${f.laborEscalation || 4}" step="0.5" data-field="financial.laborEscalation" data-type="number" />
            <div class="hub-field__hint">Annual wage inflation. Often higher than general cost escalation.</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">Cost Escalation (% / yr)</label>
            <input class="hub-input" type="number" value="${f.annualEscalation || 3}" step="0.5" data-field="financial.annualEscalation" data-type="number" />
            <div class="hub-field__hint">Non-labor cost growth (utilities, materials, services).</div>
          </div>
        </div>
        <div class="cm-fin-row cm-fin-row--3">
          <div class="hub-field">
            <label class="hub-field__label">Price Escalation (% / yr)</label>
            <input class="hub-input" type="number" value="${f.priceEscalation != null && f.priceEscalation !== '' ? f.priceEscalation : ''}" placeholder="${f.annualEscalation || 3} (= cost)" step="0.5" data-field="financial.priceEscalation" data-type="number" />
            <div class="hub-field__hint">Annual rate-card increase from year 2. Blank follows Cost Escalation.</div>
          </div>
        </div>
      </section>

      <!-- ============== Card 3 — Returns & Tax ============== -->
      <section class="cm-fin-section">
        <header class="cm-fin-section__header">
          <h3>Returns &amp; Tax</h3>
          <p>Inputs to NPV, MIRR, and after-tax cash-flow projections.</p>
        </header>
        <div class="cm-fin-row cm-fin-row--3">
          <div class="hub-field">
            <label class="hub-field__label">Discount Rate / WACC (%)</label>
            <input class="hub-input" type="number" value="${f.discountRate || 10}" step="0.5" data-field="financial.discountRate" data-type="number" />
            <div class="hub-field__hint">Used for NPV and MIRR. Typically 8–12% for 3PL contracts.</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">Tax Rate (%)</label>
            <input class="hub-input" type="number" value="${model.projectDetails?.taxRate || 25}" step="0.5" min="0" max="50" data-field="projectDetails.taxRate" data-type="number" data-field-commit="change" />
            <div class="hub-field__hint">Federal + state blend. Default 25%. Operating losses don\'t generate refunds.</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">Reinvestment Rate (%)</label>
            <input class="hub-input" type="number" value="${f.reinvestRate || 8}" step="0.5" data-field="financial.reinvestRate" data-type="number" />
            <div class="hub-field__hint">Assumed return on reinvested cash. Used in MIRR calculation.</div>
          </div>
        </div>
      </section>

      <!-- ============== Card 4 — Cost Recovery ============== -->
      <section class="cm-fin-section">
        <header class="cm-fin-section__header">
          <h3>Cost Recovery</h3>
          <p>How specific cost categories are routed into the pricing buckets the customer sees.</p>
        </header>
        <div class="cm-fin-row cm-fin-row--2">
          <div class="hub-field">
            <label class="hub-field__label">SG&amp;A Overlay (% of net revenue)</label>
            <input class="hub-input" type="number" step="0.25" min="0" max="30" value="${f.sgaOverlayPct != null ? f.sgaOverlayPct : 0}" data-field="financial.sgaOverlayPct" data-type="number" data-field-commit="change" />
            <div class="hub-field__hint">Optional flat overlay on net revenue, on top of any Overhead and start-up amortization rows. Leave at 0 unless your reference model requires it (4.5% is the typical reference value).</div>
          </div>
          <div class="hub-field">
            <label class="hub-field__label">Facility Cost Recovery</label>
            <select class="hub-input" data-field="financial.facilityBucketId">
              <option value=""${!f.facilityBucketId ? ' selected' : ''}>${autoLabel}</option>
              ${buckets.map(b =>
                `<option value="${b.id}"${f.facilityBucketId === b.id ? ' selected' : ''}>${b.name} (${b.type}/${b.uom})</option>`
              ).join('')}
            </select>
            <div class="hub-field__hint">Facility expenses (lease, CAM, utilities, maintenance) are recovered through one of your pricing buckets. The default routes them into Storage, since pallet positions are what occupy the building. Override only when a client contract requires a specific bucket.</div>
          </div>
        </div>
      </section>

    </div>
  `;
}

function renderStartup() {
  const lines = model.startupLines || [];
  const contractYears = model.projectDetails?.contractTerm || 5;
  const totalCapital = calc.totalStartupCapital(lines);
  const totalAmort = calc.totalStartupAmort(lines, contractYears);
  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Start-Up / Capital</div>
        <div class="cm-section-desc">One-time implementation costs amortized over the ${contractYears}-year contract term.</div>
      </div>
    </div>

    <div class="cm-section-toolbar">
      <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="auto-gen-startup">${(model.startupLines || []).length > 0 ? '↻ Regenerate Start-Up Costs' : icon('bolt') + ' Auto-Generate Start-Up Costs'}</button>
      <span class="cm-section-toolbar__hint">${(model.startupLines || []).length > 0 ? `<b>${(model.startupLines || []).length} rows auto-generated</b> — click Regenerate to replace. ` : ''}Generates typical 3PL implementation line items (PM, IT, training, travel).</span>
    </div>

    <div class="cm-table-scroll">
      <table class="hub-datatable hub-datatable--dense cm-table-startup cm-tidy-table">
        <thead>
          <tr>
            <th>Description</th>
            <th class="hub-num" style="width:130px;">One-time cost</th>
            <th style="width:138px;" title="Capitalized = amortized over contract term + grossed up (standard). As-Incurred = zero-margin pass-through (reference Part I §9 sub-branch).">Billing</th>
            <th class="hub-num" style="width:104px;">Annual amort.</th>
            <th class="hub-num" style="width:104px;">Monthly amort.</th>
            <th class="cm-actions" style="width:36px;"></th>
          </tr>
        </thead>
        <tbody>
          ${lines.map((l, i) => {
            const billingType = l.billing_type || 'capitalized';
            const isAsIncurred = billingType === 'as_incurred';
            // As-Incurred lines bypass amortization (pass-through at cost) — the
            // "Annual Amort" display becomes the one-time cost itself in Y1, 0 after.
            const amort = isAsIncurred ? 0 : (l.one_time_cost || 0) / Math.max(1, contractYears);
            return `
              <tr${isAsIncurred ? ' class="cm-startup-as-incurred"' : ''}>
                <td><input class="hub-input" value="${escapeAttr(l.description || '')}" title="${escapeAttr(l.description || '')}" data-array="startupLines" data-idx="${i}" data-field="description" />${renderHeuristicChip(l, { category: 'startup' })}</td>
                <td class="hub-num"><span class="cm-money"><span>$</span><input class="hub-input hub-num" type="text" inputmode="decimal" value="${(n => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 }))(l.one_time_cost)}" data-field-commit="change" data-array="startupLines" data-idx="${i}" data-field="one_time_cost" data-type="currency" /></span></td>
                <td>
                  <select class="hub-input cm-tidy-sel" data-array="startupLines" data-idx="${i}" data-field="billing_type" title="Capitalized = amortized + grossed up. As-Incurred = zero-margin pass-through (customer pays at cost).">
                    <option value="capitalized"${billingType === 'capitalized' ? ' selected' : ''}>Capitalized</option>
                    <option value="as_incurred"${isAsIncurred ? ' selected' : ''}>Pass-through</option>
                  </select>
                </td>
                <td class="hub-num">${isAsIncurred ? '<span class="cm-as-inc-tag" title="Billed at cost in Year 1 — no amortization">at cost</span>' : calc.formatCurrency(amort, {decimals: 0})}</td>
                <td class="hub-num">${isAsIncurred ? '—' : calc.formatCurrency(amort / 12, {decimals: 0})}</td>
                <td class="cm-actions"><button class="cm-delete-btn" data-action="delete-startup" data-idx="${i}" title="Delete row">×</button></td>
              </tr>
            `;
          }).join('')}
          ${lines.length === 0 ? `
            <tr><td colspan="5" class="cm-empty">No capital line items yet. Click Auto-Generate or Add Capital Item.</td></tr>
          ` : ''}
          <tr class="cm-total-row"><td>Total</td><td class="hub-num">${calc.formatCurrency(totalCapital, {decimals: 0})}</td><td></td><td class="hub-num">${calc.formatCurrency(totalAmort, {decimals: 0})}</td><td class="hub-num">${calc.formatCurrency(totalAmort / 12, {decimals: 0})}</td><td></td></tr>
        </tbody>
      </table>
    </div>
    <button class="cm-add-row-btn" data-action="add-startup">+ Add Capital Item</button>
  `;
}

// ============================================================
// SECTION: PRICING BUCKETS (v2 — bucket taxonomy, defined BEFORE cost build)
// ============================================================

/**
 * Starter bucket template — 5 canonical 3PL buckets that cover the
 * typical rate card structure. Seeded when the user clicks "Apply
 * Starter Template" and the project has no existing buckets.
 */
const STARTER_PRICING_BUCKETS = [
  { id: 'mgmt_fee',  name: 'Management Fee',    type: 'fixed',    uom: 'month',  rate: 0,
    description: 'Monthly fixed fee covering overhead and management overhead allocation.' },
  { id: 'storage',   name: 'Storage',           type: 'variable', uom: 'pallet', rate: 0,
    description: 'Storage cost per pallet position per month. Pass-through of facility cost + storage-specific labor/equipment.' },
  { id: 'inbound',   name: 'Inbound Handling',  type: 'variable', uom: 'pallet', rate: 0,
    description: 'Receiving / put-away per inbound pallet. Includes dock, dock-staff, and inbound MHE costs.' },
  { id: 'pick_pack', name: 'Pick & Pack',       type: 'variable', uom: 'order',  rate: 0,
    description: 'Order fulfillment rate per outbound order. Primary pricing bucket for e-comm DTC.' },
  { id: 'vas',       name: 'Value-Added Svcs',  type: 'variable', uom: 'each',   rate: 0,
    description: 'Kitting, labeling, packaging, returns processing — charge per transaction.' },
];

const BUCKET_UOM_OPTIONS = [
  { value: 'month',    label: 'per month' },
  { value: 'pallet',   label: 'per pallet' },
  { value: 'order',    label: 'per order' },
  { value: 'each',     label: 'per unit / each' },
  { value: 'case',     label: 'per case' },
  { value: 'line',     label: 'per line' },
  { value: 'shipment', label: 'per shipment' },
  { value: 'cube',     label: 'per cube (ft³)' },
  { value: 'lb',       label: 'per pound' },
  { value: 'sqft',     label: 'per sqft / month' },
];

function renderPricingBuckets() {
  const buckets = model.pricingBuckets || [];
  const empty = buckets.length === 0;

  return `
    <div class="cm-wide-layout">
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Pricing Buckets</div>
        <div class="cm-section-desc">Define the pricing structure before you build cost lines. Every labor, equipment, overhead, VAS, and startup line routes into one of these buckets, which becomes a line on the customer's rate card.</div>
      </div>
    </div>

    ${empty ? `
      <div class="hub-card" style="margin-bottom:20px;padding:24px;background:var(--ies-gray-50);text-align:center;">
        <div style="margin-bottom:8px;">${icon('package', {size:32})}</div>
        <h3 style="margin:0 0 6px;font-size:16px;font-weight:700;">No pricing buckets yet</h3>
        <div style="color:var(--ies-gray-500);font-size:13px;margin-bottom:16px;max-width:560px;margin-left:auto;margin-right:auto;line-height:1.5;">
          Start with the standard 5-bucket template (Management Fee, Storage, Inbound, Pick &amp; Pack, VAS) — typical for most 3PL deals — or define your own from scratch. You can edit, rename, or add buckets at any time.
        </div>
        <div style="display:flex;gap:10px;justify-content:center;">
          <button class="hub-btn hub-btn-primary hub-btn-sm" data-action="apply-bucket-starter">Apply Starter Template</button>
          <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="add-bucket">Add Empty Bucket</button>
        </div>
      </div>
    ` : `
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:12px;gap:16px;">
        <div class="hub-field__hint" style="flex:1;max-width:640px;">
          <strong style="color:var(--ies-gray-700);">${buckets.length} bucket${buckets.length === 1 ? '' : 's'}.</strong>
          Each bucket has a pricing type (fixed / variable / cost-plus) and a UOM. Rates are computed in the Pricing step later — or you can set an explicit rate here to override the derivation.
        </div>
        <div style="display:flex;gap:8px;flex-shrink:0;">
          <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="auto-assign-buckets" title="Walk all cost lines and assign each one to the bucket suggested by its role / type. Existing assignments are kept.">↻ Auto-assign Lines</button>
          <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="apply-bucket-starter" title="Reset to the standard 5-bucket template (overwrites current buckets)">↺ Reset to Template</button>
          <button class="hub-btn hub-btn-primary hub-btn-sm" data-action="add-bucket">+ Add Bucket</button>
        </div>
      </div>

      <div class="hub-card cm-card-flush">
        <table class="hub-datatable">
          <thead>
            <tr>
              <th style="width:30%;">Name</th>
              <th style="width:140px;">Pricing Type</th>
              <th style="width:170px;">UOM</th>
              <th class="hub-num" style="width:140px;">Explicit Rate</th>
              <th>Description</th>
              <th style="width:40px;"></th>
            </tr>
          </thead>
          <tbody>
            ${buckets.map((b, i) => `
              <tr>
                <td>
                  <input class="hub-input" value="${escapeAttr(b.name || '')}" data-array="pricingBuckets" data-idx="${i}" data-field="name" placeholder="e.g. Pick &amp; Pack" />
                </td>
                <td>
                  <select class="hub-input" data-array="pricingBuckets" data-idx="${i}" data-field="type" title="Fixed = flat monthly; Variable = $ per unit of volume; Cost-Plus = pass-through with markup">
                    <option value="fixed"${(b.type || 'variable') === 'fixed' ? ' selected' : ''}>Fixed</option>
                    <option value="variable"${b.type === 'variable' ? ' selected' : ''}>Variable</option>
                    <option value="cost_plus"${b.type === 'cost_plus' ? ' selected' : ''}>Cost-Plus</option>
                  </select>
                </td>
                <td>
                  <select class="hub-input" data-array="pricingBuckets" data-idx="${i}" data-field="uom">
                    ${BUCKET_UOM_OPTIONS.map(o => `<option value="${o.value}"${(b.uom || 'order') === o.value ? ' selected' : ''}>${o.label}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <input class="hub-input hub-num" type="number" step="0.01" min="0" value="${b.rate || 0}" data-array="pricingBuckets" data-idx="${i}" data-field="rate" data-type="number" placeholder="derived" title="Leave 0 to let the Pricing section derive the rate from assigned costs + target margin. Set a value here to lock an explicit rate." />
                </td>
                <td>
                  <input class="hub-input" value="${escapeAttr(b.description || '')}" data-array="pricingBuckets" data-idx="${i}" data-field="description" placeholder="optional note" />
                </td>
                <td class="u-center">
                  <button class="cm-delete-btn" data-action="delete-bucket" data-idx="${i}" aria-label="Delete bucket" title="Delete bucket">×</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div style="margin-top:14px;padding:12px 14px;background:var(--c-info-soft);border:1px solid var(--c-info-border);border-radius: 10px;font-size:12px;color:var(--c-info-deep);line-height:1.5;">
        <strong>What happens next:</strong> when you build Labor, Equipment, Overhead, VAS, or Startup lines, each line picks one of these buckets to route its cost into. Buckets with no assigned lines are allowed — they'll just show $0 in the Pricing section. Missing a bucket? Add it here, then go back and re-assign the line.
      </div>
    `}
    </div>
  `;
}

/** Compact volume for rate-card cells: 22,800,000 → 22.8M, 50,833 → 50.8K. */
function _fmtVolCompact(v) {
  const n = Number(v) || 0, a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
  if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(Math.round(n));
}

function renderPricing() {
  // CM-VAR-1: hydrate variance display prefs on legacy models that pre-date
  // the uiPrefs namespace. Cheap defensive default — runs every render but
  // only mutates when the keys are missing.
  if (!model.uiPrefs) model.uiPrefs = {};
  if (model.uiPrefs.varianceMode !== 'pct' && model.uiPrefs.varianceMode !== 'abs' && model.uiPrefs.varianceMode !== 'both') {
    model.uiPrefs.varianceMode = 'both';
  }
  if (typeof model.uiPrefs.varianceSeparateColumn !== 'boolean') {
    model.uiPrefs.varianceSeparateColumn = false;
  }
  const _varMode = model.uiPrefs.varianceMode;
  const _varSep  = !!model.uiPrefs.varianceSeparateColumn && _varMode === 'both';
  const buckets = model.pricingBuckets || [];
  const market = model.projectDetails?.market;
  const fr = (refData.facilityRates || []).find(r => r.market_id === market);
  const ur = (refData.utilityRates || []).find(r => r.market_id === market);
  const opHrs = calc.operatingHours(model.shifts || {});
  const contractYears = model.projectDetails?.contractTerm || 5;
  // 2026-04-21 PM: ensure Y1 projections are populated so the M3 banner can
  // show the Y1-ramped actual margin alongside the reference-basis achieved.
  // ensureMonthlyBundle is cached — no-op on repeat renders in the same session.
  if (!_lastProjections) {
    try { ensureMonthlyBundle(); } catch (_) { /* best-effort */ }
  }
  const tiAmort = calc.tiAmortAnnual(model.equipmentLines || [], contractYears, model.facility || {});
  const facilityCost = calc.totalFacilityCost(model.facility || {}, fr, ur, { tiAmort });

  // Prep startup lines with annual_amort
  const startupWithAmort = (model.startupLines || []).map(l => ({
    ...l,
    annual_amort: (l.one_time_cost || 0) / Math.max(1, contractYears),
  }));

  // P1-2 PARITY FIX (2026-07-27): this table used to derive its own bucket
  // costs here, WITHOUT the laborOpts bag, while the price-strip tiles above it
  // read computeAll().pricingSnapshot WITH it. Same engine, two labor bases —
  // the table quoted rates ~8% above the P&L basis on labor-heavy buckets
  // (effective-hours factor (1 + OT×0.5) × (1 − absence) = 0.902 on house
  // defaults), diluted per bucket by its non-labor share. It also read the raw
  // stored target margin instead of the resolved heuristic, so any What-If or
  // heuristic margin override moved the tiles and not the table.
  //
  // One path now: consume the engine snapshot, which is the same object the
  // tiles read. The local derivation below survives ONLY as a fallback for the
  // case where computeAll throws — never as a second source of truth.
  // See test-cm-pricing-table-parity.mjs.
  let _snapshot = null;
  let _snapMarginPct = null;
  try {
    const _cAll = computeAll(_computeCtx());
    if (_cAll && _cAll.pricingSnapshot && _cAll.pricingSnapshot.bucketCosts) {
      _snapshot = _cAll.pricingSnapshot;
      const _hm = Number(_cAll.calcHeur?.targetMarginPct);
      if (Number.isFinite(_hm)) _snapMarginPct = _hm;
    }
  } catch (_) { /* fall through to the local derivation */ }

  const bucketCosts = _snapshot ? _snapshot.bucketCosts : calc.computeBucketCosts({
    buckets,
    laborLines: model.laborLines || [],
    indirectLaborLines: model.indirectLaborLines || [],
    equipmentLines: model.equipmentLines || [],
    overheadLines: model.overheadLines || [],
    vasLines: model.vasLines || [],
    startupLines: startupWithAmort,
    facilityCost,
    operatingHours: opHrs,
    // I-01 edge: route facility cost to user-configured bucket. Falls through
    // to 'storage' → 'mgmt_fee' → first bucket → orphan. Orphans surface in
    // the table below as an explicit row so they don't silently vanish.
    facilityBucketId: model.financial?.facilityBucketId || null,
  });

  const targetMarginPct = _snapMarginPct != null
    ? _snapMarginPct
    : (model.financial?.targetMargin || 0);
  const marginPct = targetMarginPct / 100;
  // Sum only real bucket costs — exclude meta keys ('_unassigned', '_facilityOrphan', '_facilityTarget')
  const totalCost = Object.entries(bucketCosts).reduce((s, [k, v]) => (typeof v === 'number' && !k.startsWith('_')) ? s + v : s, 0);
  // Reference-aligned gross-up: Revenue = Cost / (1 − m).
  const mFracGuarded = Math.min(0.999, Math.max(0, marginPct));
  const totalRecommendedRevenue = totalCost / (1 - mFracGuarded);

  // Single source of truth — enriched buckets carry recommendedRate +
  // overrideRate + effective rate, matching what the monthly engine reads.
  const enriched = _snapshot ? _snapshot.buckets : calc.enrichBucketsWithDerivedRates({
    buckets, bucketCosts, marginPct, volumeLines: model.volumeLines || [], model,
  });
  const impact = calc.computeOverrideImpact(enriched);
  // Snapshot for the override-audit listener — see bindSectionEvents. The
  // audit row should report what the user SAW, not what gets recomputed
  // later, so we freeze the enrichment and the bucket-cost rollup here.
  _pricingAuditSnapshot = { enriched, bucketCosts, ts: Date.now() };

  // M3 reframed: achieved margin (from effective rates including overrides)
  // vs target. Only meaningful when at least one override is present.
  const achievedMarginFrac = calc.achievedMargin(impact.totalEffectiveRevenue, totalCost);
  const achievedMarginPct  = achievedMarginFrac * 100;
  const marginDeltaPP      = achievedMarginPct - targetMarginPct; // in pp
  const hasAnyOverride     = impact.overriddenBucketCount > 0;

  // 2026-04-21 PM: full computational reconciliation — pull Y1 ramped margin
  // from the cached projections when Summary has been rendered this session.
  // When it hasn't, we fall back to "labeling-only" mode (see-Summary link).
  // This gives the banner BOTH bases when data is available: reference-basis
  // (steady-state, no ramp) from the Pricing Schedule rollup AND Y1-actual
  // from the P&L engine (ramp shape applied).
  const y1Proj = Array.isArray(_lastProjections) && _lastProjections.length ? _lastProjections[0] : null;
  const y1AchievedPct = y1Proj && y1Proj.revenue > 0
    ? (((y1Proj.grossProfit != null) ? y1Proj.grossProfit : (y1Proj.revenue - y1Proj.totalCost)) / y1Proj.revenue) * 100
    : null;
  const y1VsTargetPP = y1AchievedPct != null ? y1AchievedPct - targetMarginPct : null;
  // Thresholds: warn at 2pp shortfall, error at 5pp (per MD4 recommendation).
  const m3Level = !hasAnyOverride ? 'ok'
    : marginDeltaPP <= -5 ? 'error'
    : marginDeltaPP <= -2 ? 'warn'
    : 'ok';
  // UX nit #1: softer copy when delta is negative but within ±2pp tolerance
  // (banner stays green, but we don't want a triumphant ✓ on a -1.2pp day).
  const m3Copy = !hasAnyOverride
    ? 'No overrides — achieved margin equals target by construction'
    : m3Level === 'error' ? '⚠ Achieved margin well below target'
    : m3Level === 'warn' ? '⚠ Achieved margin below target'
    : marginDeltaPP < -0.1 ? `Within tolerance — achieved ${Math.abs(marginDeltaPP).toFixed(1)}pp below target`
    : marginDeltaPP > 0.1 ? `✓ Achieved margin above target (+${marginDeltaPP.toFixed(1)}pp)`
    : '✓ Achieved margin on target';

  // Override Implications Panel inputs: run the closed-form helper with the
  // current recommended/effective/cost baselines + project financial params.
  const startupCapital = calc.totalStartupCapital(model.startupLines || []);
  const fin = model.financial || {};
  const taxRatePct = Number(model.projectDetails?.taxRate ?? 25);
  const implications = calc.computeImplicationsImpact({
    totalOverrideDeltaY1: impact.totalOverrideDelta,
    baselineAnnualRevenue: impact.totalRecommendedRevenue,
    baselineAnnualCost: totalCost,
    startupCapital,
    years: Math.max(1, Math.min(10, Number(model.projectDetails?.contractTerm || 5))),
    volGrowthPct: Number(fin.volumeGrowth || 0),
    taxRatePct,
    discountRatePct: Number(fin.discountRate || 10),
  });

  const contractType = model.projectDetails?.contractType || 'fixed_variable';
  const contractTypeLabel = {
    fixed_variable: 'Fixed / Variable',
    open_book:      'Open Book',
    unit_rate:      'Unit Rate',
    split_month:    'Split-Month Billing',
  }[contractType] || 'Fixed / Variable';
  const splitFixedPct = Number(model.projectDetails?.splitBillingFixedPct ?? 40);
  const contractTypeDesc = {
    fixed_variable: `Recommended rates derived from cost + ${calc.formatPct(targetMarginPct, 1)} target margin. Override any rate inline; the Variance column and Summary banner surface the impact.`,
    open_book:      `Open Book — cost is passed through to the customer transparently with a declared ${calc.formatPct(targetMarginPct, 1)} margin on top. Recommended rates shown below are what would produce the stated margin if billed as fixed/variable; actual billing mechanic is line-item cost pass-through.`,
    unit_rate:      `Unit Rate contract — emphasis on per-unit rates below. Derived from cost + ${calc.formatPct(targetMarginPct, 1)} target margin (Revenue = Cost / (1 − margin)). Override any rate inline.`,
    split_month:    `Split-Month Billing — ${splitFixedPct.toFixed(0)}% of total revenue billed as fixed monthly management fee (start-of-month, net-15) and ${(100 - splitFixedPct).toFixed(0)}% billed as variable transaction fee (month-end, net-30). Recommended rates still derived from cost + ${calc.formatPct(targetMarginPct, 1)} target margin. The weighted-average DSO drives working-capital on the P&L — configure the split on the Financial section.`,
  }[contractType];
  return `
    <div class="cm-wide-layout">
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Pricing Schedule <span class="cm-contract-type-chip cm-contract-${contractType}">${contractTypeLabel}</span></div>
        <div class="cm-section-desc">${contractTypeDesc}</div>
      </div>
      <div class="u-flex">
        <button class="hub-btn" data-cm-action="pricing-compare-scenarios"
                title="Side-by-side rate-card comparison — pick another scenario on this deal and see Recommended/Override/Effective rates aligned per bucket with Δ% deltas. Same engine as the Summary Compare modal but auto-scoped to pricing."
                ${(dealScenarios||[]).length < 2 ? 'disabled' : ''}>⇄ Compare Pricing</button>
      </div>
    </div>

    ${buckets.length === 0 ? `
      <div class="hub-card" style="padding:24px;text-align:center;background:var(--ies-gray-50);margin-bottom:16px;">
        <div style="margin-bottom:6px;">${icon('package', {size:28})}</div>
        <h3 style="margin:0 0 6px;font-size:16px;">No pricing buckets defined</h3>
        <div style="color:var(--ies-gray-500);font-size:13px;margin-bottom:14px;">Buckets are defined in <strong>Structure → Pricing Buckets</strong>. Without them the cost lines can't be allocated to a rate card.</div>
        <button class="hub-btn hub-btn-primary hub-btn-sm" data-action="jump-to-buckets">Open Pricing Buckets →</button>
      </div>
    ` : ''}

    ${buckets.length > 0 && !hasAnyOverride ? (() => {
      // 2026-12-08: no overrides → one plain sentence instead of six tiles
      // (target, ref, Y1, Δ, overridden, impact) that read as four margins.
      let y1 = null, contract = null;
      try {
        const pj = computeAll(_computeCtx()).projections || [];
        const p1 = pj[0];
        if (p1 && p1.revenue > 0) y1 = (((p1.grossProfit != null) ? p1.grossProfit : (p1.revenue - p1.totalCost)) / p1.revenue) * 100;
        const rv = pj.reduce((a, p) => a + (p.revenue || 0), 0);
        const gp = pj.reduce((a, p) => a + ((p.grossProfit != null) ? p.grossProfit : ((p.revenue || 0) - (p.totalCost || 0))), 0);
        if (rv > 0) contract = (gp / rv) * 100;
      } catch (_) {}
      const yrs = Math.max(1, Number(model.projectDetails?.contractTerm || 5));
      return `<div class="cm-margin-banner cm-margin-ok cm-margin-banner--plain">
        <div class="cm-margin-banner-main"><div class="cm-margin-banner-label">
          Priced at <strong>${targetMarginPct.toFixed(1)}%</strong> target margin (steady state)${y1 != null ? ` · Year 1 <strong>${y1.toFixed(1)}%</strong> during ramp-up` : ''}${contract != null ? ` · ${yrs}-yr contract <strong>${contract.toFixed(1)}%</strong>` : ''}
        </div></div>
      </div>`;
    })() : ''}

    ${buckets.length > 0 && hasAnyOverride ? `
    <!-- M3 Achieved-vs-Target Margin banner (only when overrides present) -->
    <div class="cm-margin-banner cm-margin-${m3Level}">
      <div class="cm-margin-banner-main">
        <div class="cm-margin-banner-label">
          ${m3Copy}
          <div class="cm-margin-banner-basis">
            <span class="cm-margin-basis-chip" title="Pricing margin uses steady-state (reference) volumes and cost — the basis you set prices against. Summary tiles use Y1 P&L values which include the ramp curve; those will read lower and are expected to reconcile to this banner by Y2-Y3 once the site is at steady state.">
              @ reference volumes
            </span>
            <span class="cm-margin-basis-compare">
              For Y1 P&L-basis (ramped) margin, see
              <a href="#" class="cm-margin-basis-link" data-cm-nav="summary">Summary → Financial Metrics</a>.
            </span>
          </div>
        </div>
        <div class="cm-margin-banner-nums">
          <span class="cm-margin-tile">
            <span class="cm-margin-tile-label">Target</span>
            <span class="cm-margin-tile-value">${targetMarginPct.toFixed(1)}%</span>
          </span>
          <span class="cm-margin-tile" title="Reference-basis: steady-state cost / volume × effective rates. Matches target by construction when no overrides; deviates by override variance otherwise. Pre-ramp.">
            <span class="cm-margin-tile-label">Achieved (ref)</span>
            <span class="cm-margin-tile-value ${hasAnyOverride && marginDeltaPP < 0 ? 'cm-margin-value-down' : ''}">${achievedMarginPct.toFixed(1)}%</span>
          </span>
          ${y1AchievedPct != null ? `
            <span class="cm-margin-tile" title="Y1 gross profit / Y1 revenue, from the monthly engine (ramp curve included) — the same Y1 gross margin as the P&L rail and the Summary Y1 GP Margin tile. Y1 margin often reads higher than the contract-life aggregate when labor/facility escalation outpace volume growth; they converge in lighter-escalation deals by Y2-Y3.">
              <span class="cm-margin-tile-label">Y1 Actual (ramped)</span>
              <span class="cm-margin-tile-value ${y1VsTargetPP < -2 ? 'cm-margin-value-down' : y1VsTargetPP > 2 ? 'cm-margin-value-up' : ''}">${y1AchievedPct.toFixed(1)}%</span>
            </span>
          ` : ''}
          <span class="cm-margin-tile" title="Δ of reference-basis achieved vs target. Drives the banner severity (ok / warn / error). Y1 ramped will differ — see the Y1 Actual tile when populated.">
            <span class="cm-margin-tile-label">Δ vs target</span>
            <span class="cm-margin-tile-value ${marginDeltaPP < 0 ? 'cm-margin-value-down' : marginDeltaPP > 0 ? 'cm-margin-value-up' : ''}">${marginDeltaPP >= 0 ? '+' : ''}${marginDeltaPP.toFixed(1)}pp</span>
          </span>
          <span class="cm-margin-tile">
            <span class="cm-margin-tile-label">Overridden buckets</span>
            <span class="cm-margin-tile-value">${impact.overriddenBucketCount} / ${buckets.length}</span>
          </span>
          <span class="cm-margin-tile" title="Annual revenue delta at reference volumes. Actual Y1 impact is lower by the ramp-up factor; see Summary for Y1-basis numbers.">
            <span class="cm-margin-tile-label">Annual rev impact (ref)</span>
            <span class="cm-margin-tile-value ${impact.totalOverrideDelta < 0 ? 'cm-margin-value-down' : impact.totalOverrideDelta > 0 ? 'cm-margin-value-up' : ''}">${impact.totalOverrideDelta === 0 ? '—' : (impact.totalOverrideDelta >= 0 ? '+' : '') + calc.formatCurrency(impact.totalOverrideDelta, { compact: true })}</span>
          </span>
        </div>
      </div>
    </div>
    ` : ''}

    ${buckets.length > 0 && implications.hasOverrides ? `
    <!-- Override Implications Panel (medium scope: Y1 Rev / Y1 EBITDA / 5yr NPV / Payback shift) -->
    <div class="cm-implications-panel">
      <div class="cm-implications-title">
        Override Implications
        <span class="cm-implications-subtitle">Closed-form estimate of how the current overrides propagate through the P&amp;L. Exact numbers flow into Summary + Multi-Year P&amp;L.</span>
      </div>
      <div class="cm-implications-tiles">
        <!-- 2026-04-21 audit: merged "Y1 Revenue Δ" + "Y1 EBITDA Δ" into one
             tile. Revenue-side overrides flow 1:1 to EBITDA (no offsetting
             cost impact), so showing both as separate tiles produced identical
             values side-by-side — read as noise, not insight. Single tile
             with a dual-basis subtitle is cleaner. -->
        <div class="cm-impl-tile ${implications.y1RevDelta < 0 ? 'cm-impl-down' : implications.y1RevDelta > 0 ? 'cm-impl-up' : ''}">
          <div class="cm-impl-tile-label">Y1 Revenue &amp; EBITDA Δ</div>
          <div class="cm-impl-tile-value">${implications.y1RevDelta >= 0 ? '+' : ''}${calc.formatCurrency(implications.y1RevDelta, { compact: true })}</div>
          <div class="cm-impl-tile-sub">annual, @ current volumes · 1:1 revenue→EBITDA</div>
        </div>
        <div class="cm-impl-tile ${implications.fiveYrNpvDelta < 0 ? 'cm-impl-down' : implications.fiveYrNpvDelta > 0 ? 'cm-impl-up' : ''}">
          <div class="cm-impl-tile-label">Contract-Life NPV Δ</div>
          <div class="cm-impl-tile-value">${implications.fiveYrNpvDelta >= 0 ? '+' : ''}${calc.formatCurrency(implications.fiveYrNpvDelta, { compact: true })}</div>
          <div class="cm-impl-tile-sub">${model.projectDetails?.contractTerm || 5}-yr, after-tax, @ ${(Number(fin.discountRate || 10)).toFixed(1)}% discount</div>
        </div>
        <div class="cm-impl-tile ${implications.paybackShiftMonths > 0 ? 'cm-impl-down' : implications.paybackShiftMonths < 0 ? 'cm-impl-up' : ''}">
          <div class="cm-impl-tile-label">Payback Shift</div>
          <div class="cm-impl-tile-value">${Math.abs(implications.paybackShiftMonths) < 0.5 ? '—' : (implications.paybackShiftMonths > 0 ? '+' : '') + implications.paybackShiftMonths.toFixed(1) + ' mo'}</div>
          <div class="cm-impl-tile-sub">${startupCapital > 0 ? 'vs baseline payback schedule' : 'n/a (no startup capital)'}</div>
        </div>
      </div>
    </div>
    ` : ''}

    ${buckets.length > 0 ? `
    <!-- CM-VAR-1 (2026-04-26): Variance display toggle. Causal-style flexibility — pick how variance is rendered. Stored on model.uiPrefs so it travels with the model. -->
    <div class="cm-var-toggle-bar" role="toolbar" aria-label="Variance display options">
      <span class="cm-var-toggle-label">Variance display:</span>
      <div class="cm-var-toggle-group" role="group">
        <button type="button" class="cm-var-toggle-btn ${_varMode === 'pct' ? 'is-active' : ''}" data-action="set-var-mode" data-mode="pct" aria-pressed="${_varMode === 'pct'}" title="Show only the % delta vs recommended rate">% only</button>
        <button type="button" class="cm-var-toggle-btn ${_varMode === 'abs' ? 'is-active' : ''}" data-action="set-var-mode" data-mode="abs" aria-pressed="${_varMode === 'abs'}" title="Show only the annual $ revenue impact">$ only</button>
        <button type="button" class="cm-var-toggle-btn ${_varMode === 'both' ? 'is-active' : ''}" data-action="set-var-mode" data-mode="both" aria-pressed="${_varMode === 'both'}" title="Show both % and $ in the variance cell">% + $</button>
      </div>
      <label class="cm-var-toggle-sep ${_varMode === 'both' ? '' : 'is-disabled'}" title="${_varMode === 'both' ? 'Break $ into its own column for tighter scanning' : 'Available when display mode is % + $'}">
        <input type="checkbox" data-action="toggle-var-sep" ${_varSep ? 'checked' : ''} ${_varMode === 'both' ? '' : 'disabled'} />
        <span>Separate column for $</span>
      </label>
    </div>
    ` : ''}
    <table class="cm-grid-table cm-pricing-schedule">
      <thead>
        <tr>
          <th>Bucket</th>
          <th>Type</th>
          <th class="cm-num">Annual Cost</th>
          <th class="cm-num">Volume</th>
          <th class="cm-num" title="Recommended = Cost / (1 − target margin) / volume. This is what we'd propose to the customer.">Recommended Rate</th>
          <th class="cm-num" title="Override rate — leave blank to use recommended. Enter a value to reflect negotiation, competitive pressure, or strategic concession.">Override Rate</th>
          ${_varSep
            ? `<th class="cm-num" title="% delta of override vs recommended rate.">% Variance</th>
               <th class="cm-num" title="Annual revenue impact at the bucket's volume.">$ Variance</th>`
            : `<th class="cm-num" title="Variance of the override against the recommended rate — ${_varMode === 'pct' ? '% delta of the override.' : _varMode === 'abs' ? 'annual revenue impact at the bucket' + String.fromCharCode(0x2019) + 's volume.' : '% delta plus annual revenue impact at the bucket' + String.fromCharCode(0x2019) + 's volume.'}">${_varMode === 'pct' ? '% Variance' : _varMode === 'abs' ? '$ Variance' : 'Variance'}</th>`
          }
          <th style="width:80px;"></th>
        </tr>
      </thead>
      <tbody>
        ${enriched.map((b, idx) => {
          const cost = bucketCosts[b.id] || 0;
          const rec = Number(b.recommendedRate) || 0;
          const ovr = b._rateSource === 'override' ? Number(b.rate) : null;
          const vol = Number(b.annualVolume) || 0;
          const hasVol = vol > 0 || b.type === 'fixed';
          const uomSuffix = b.type === 'fixed' ? '/mo' : '/' + (b.uom || 'unit');
          const recDisplay = hasVol ? calc.formatCurrency(rec, { decimals: rec < 10 ? 4 : 2 }) : '—';
          const variancePerBucket = impact.perBucket.find(p => p.id === b.id) || { deltaAnnual: 0, deltaPct: 0, isOverridden: false };
          const vClass = variancePerBucket.deltaAnnual < 0 ? 'cm-variance-down' : variancePerBucket.deltaAnnual > 0 ? 'cm-variance-up' : '';
          const overrideIdx = (model.pricingBuckets || []).findIndex(pb => pb.id === b.id);
          const reasonValue = b.overrideReason || '';
          const reasonOptions = [
            'Customer counter-offer',
            'Competitive pressure',
            'Strategic concession',
            'Pricing error correction',
            'Market adjustment',
          ];
          return `
            <tr${variancePerBucket.isOverridden ? ' class="cm-row-overridden"' : ''}>
              <td>
                <div class="u-semibold">${b.name}</div>
                ${/\bvas\b/i.test(b.name || '') && cost > 0 && !((model.vasLines || []).length) ? `<div class="cm-bucket-note" title="Value-added-service labor lines route to this bucket; the P&amp;L reports them under Labor, so its VAS line reads $0.">VAS labor · in P&amp;L Labor</div>` : ''}
                ${b._rateSource === 'override' ? `
                  <div class="cm-row-override-chip">OVERRIDE</div>
                  ${reasonValue ? `<div class="cm-row-override-reason" title="Override reason">${escapeHtml(reasonValue)}</div>` : ''}
                ` : ''}
              </td>
              <td><span class="cm-bucket-type">${b.type === 'fixed' ? 'Fixed' : 'Variable'}</span></td>
              <td class="cm-num">${calc.formatCurrency(cost)}</td>
              <td class="cm-num u-nowrap" title="${hasVol && b.type !== 'fixed' ? Math.round(vol).toLocaleString() + ' ' + (b.uom || '') + ' / yr' : ''}">${hasVol ? (b.type === 'fixed' ? '12 mo' : _fmtVolCompact(vol) + ' <span class="cm-uom-tick">' + (b.uom || '') + '</span>') : '—'}</td>
              <td class="cm-num u-dim">${recDisplay}<span class="cm-uom-tick">${uomSuffix}</span></td>
              <td class="cm-num">
                <input type="number" step="0.01" min="0"
                  class="hub-input cm-override-input"
                  value="${ovr != null ? ovr : ''}"
                  placeholder="${hasVol ? rec.toFixed(rec < 10 ? 4 : 2) : '—'}"
                  data-array="pricingBuckets" data-idx="${overrideIdx}" data-field="rate" data-type="number"
                  title="Leave blank to use recommended rate. Enter a value to override." />
                ${variancePerBucket.isOverridden ? `
                  <select class="hub-input cm-override-reason-select"
                    data-array="pricingBuckets" data-idx="${overrideIdx}" data-field="overrideReason"
                    title="Document why this rate was overridden (for audit trail)">
                    <option value=""${!reasonValue ? ' selected' : ''}>— Reason —</option>
                    ${reasonOptions.map(r => `<option value="${escapeAttr(r)}"${reasonValue === r ? ' selected' : ''}>${r}</option>`).join('')}
                    ${reasonValue && !reasonOptions.includes(reasonValue) ? `<option value="${escapeAttr(reasonValue)}" selected>${escapeHtml(reasonValue)}</option>` : ''}
                  </select>
                ` : ''}
              </td>
              ${(() => {
                // CM-VAR-1: render variance cells per uiPrefs. When _varSep is on,
                // emit two cells (% then $); otherwise one cell formatted by mode.
                if (!variancePerBucket.isOverridden) {
                  return _varSep
                    ? `<td class="cm-num">—</td><td class="cm-num">—</td>`
                    : `<td class="cm-num">—</td>`;
                }
                const pctStr = `${variancePerBucket.deltaPct >= 0 ? '+' : ''}${(variancePerBucket.deltaPct * 100).toFixed(1)}%`;
                const absStr = `${variancePerBucket.deltaAnnual >= 0 ? '+' : ''}${calc.formatCurrency(variancePerBucket.deltaAnnual, { compact: true })}/yr`;
                if (_varSep) {
                  return `<td class="cm-num ${vClass} u-semibold">${pctStr}</td>` +
                         `<td class="cm-num ${vClass} u-semibold">${absStr}</td>`;
                }
                if (_varMode === 'pct') {
                  return `<td class="cm-num ${vClass} u-semibold" title="${absStr}">${pctStr}</td>`;
                }
                if (_varMode === 'abs') {
                  return `<td class="cm-num ${vClass} u-semibold" title="${pctStr}">${absStr}</td>`;
                }
                // 'both' (stacked, current default)
                return `<td class="cm-num ${vClass} u-semibold">${pctStr}<div class="cm-variance-abs">${absStr}</div></td>`;
              })()}
              <td class="cm-num">
                ${variancePerBucket.isOverridden
                  ? `<button class="hub-btn hub-btn-xs hub-btn-ghost" data-action="reset-override" data-idx="${overrideIdx}" title="Clear override, revert to recommended">↺ Reset</button>`
                  : ''
                }
              </td>
            </tr>
          `;
        }).join('')}
        <tr class="cm-total-row">
          <td colspan="2">Total <span class="cm-bucket-type" title="Bucket costs and rates are set on the steady-state year. Year 1 (P&amp;L panel) runs higher while the site ramps up.">· steady-state year</span></td>
          <td class="cm-num">${calc.formatCurrency(totalCost)}</td>
          <td class="cm-num"></td>
          <td class="cm-num u-dim">${calc.formatCurrency(impact.totalRecommendedRevenue)}/yr</td>
          <td class="cm-num u-bold">${calc.formatCurrency(impact.totalEffectiveRevenue)}/yr</td>
          ${(() => {
            // CM-VAR-1 total row: aggregate % is delta vs recommended-revenue.
            const tDelta = impact.totalOverrideDelta;
            const tCls = tDelta < 0 ? 'cm-variance-down' : tDelta > 0 ? 'cm-variance-up' : '';
            const tRecRev = impact.totalRecommendedRevenue || 0;
            const totPct = tRecRev > 0 ? tDelta / tRecRev : 0;
            const tPctStr = tDelta === 0 ? '—' : `${totPct >= 0 ? '+' : ''}${(totPct * 100).toFixed(1)}%`;
            const tAbsStr = tDelta === 0 ? '—' : `${tDelta >= 0 ? '+' : ''}${calc.formatCurrency(tDelta, { compact: true })}/yr`;
            if (_varSep) {
              return `<td class="cm-num ${tCls} u-bold">${tPctStr}</td>` +
                     `<td class="cm-num ${tCls} u-bold">${tAbsStr}</td>`;
            }
            if (_varMode === 'pct') {
              return `<td class="cm-num ${tCls} u-bold" title="${tAbsStr}">${tPctStr}</td>`;
            }
            if (_varMode === 'abs') {
              return `<td class="cm-num ${tCls} u-bold" title="${tPctStr}">${tAbsStr}</td>`;
            }
            return `<td class="cm-num ${tCls} u-bold">${tDelta === 0 ? '—' : tPctStr + '<div class="cm-variance-abs">' + tAbsStr + '</div>'}</td>`;
          })()}
          <td></td>
        </tr>
      </tbody>
    </table>

    ${buckets.length > 0 ? (() => {
      // Customer Budget Summary (reference Part I §4 stacked display)
      // Each bucket shows: Cost → + G&A layer → + Mgmt Fee layer = Total Revenue
      // Mirrors the way 3PL pricing proposals decompose each line for the customer.
      const gaFrac   = (Number(model.financial?.gaMargin)  || 0) / 100;
      const mgmtFrac = (Number(model.financial?.mgmtFeeMargin) || 0) / 100;
      if (gaFrac + mgmtFrac <= 0) return '';
      let totGa = 0, totMgmt = 0, totRev = 0;
      const rows = enriched.map(b => {
        const cost = bucketCosts[b.id] || 0;
        const stack = calc.computeStackedRevenue({ cost, gaPct: gaFrac, mgmtPct: mgmtFrac });
        totGa   += stack.gaComponent;
        totMgmt += stack.mgmtComponent;
        totRev  += stack.totalRevenue;
        return `
          <tr>
            <td class="u-semibold">${b.name}</td>
            <td class="cm-num">${calc.formatCurrency(stack.cost)}</td>
            <td class="cm-num cm-stack-ga">+${calc.formatCurrency(stack.gaComponent)}</td>
            <td class="cm-num cm-stack-mgmt">+${calc.formatCurrency(stack.mgmtComponent)}</td>
            <td class="cm-num u-bold">${calc.formatCurrency(stack.totalRevenue)}</td>
          </tr>
        `;
      }).join('');
      return `
        <details class="cm-customer-budget" open>
          <summary>
            <span class="cm-cbs-title">Customer Budget Summary</span>
            <span class="cm-cbs-subtitle">How each bucket's price is built up from cost: cost + G&amp;A + management fee — the customer-facing view of how each bucket's recommended revenue is built up from cost.</span>
          </summary>
          <table class="cm-grid-table cm-stacked-budget">
            <thead>
              <tr>
                <th>Line</th>
                <th class="cm-num">Cost</th>
                <th class="cm-num cm-stack-ga-head">G&amp;A Layer<br><span class="cm-stack-pct">(${(gaFrac*100).toFixed(2)}%)</span></th>
                <th class="cm-num cm-stack-mgmt-head">Mgmt Fee Layer<br><span class="cm-stack-pct">(${(mgmtFrac*100).toFixed(2)}%)</span></th>
                <th class="cm-num">= Recommended Revenue</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
              <tr class="cm-total-row">
                <td>Total</td>
                <td class="cm-num">${calc.formatCurrency(totalCost)}</td>
                <td class="cm-num cm-stack-ga">+${calc.formatCurrency(totGa)}</td>
                <td class="cm-num cm-stack-mgmt">+${calc.formatCurrency(totMgmt)}</td>
                <td class="cm-num u-bold">${calc.formatCurrency(totRev)}</td>
              </tr>
            </tbody>
          </table>
          <div class="cm-cbs-formula" title="G&amp;A layer = Cost / ((1 − ${(gaFrac*100).toFixed(2)}%) / (1 − ${((gaFrac+mgmtFrac)*100).toFixed(2)}%)) − Cost · Mgmt fee layer = (Cost + G&amp;A) × (1 / (1 − ${(mgmtFrac*100).toFixed(2)}%) − 1)">
            <span>Recommended revenue = cost ÷ (1 − ${((gaFrac+mgmtFrac)*100).toFixed(1)}% combined margin) — matches the Recommended column above.</span>
          </div>
        </details>
      `;
    })() : ''}

    ${(() => {
      // Render orphan banners. Two distinct kinds of orphans:
      //   (a) facility-cost orphan — facility target bucket missing
      //   (b) line-cost orphan — lines with no pricing_bucket set
      const facilityTarget = bucketCosts['_facilityTarget'];
      const facilityOrphan = bucketCosts['_facilityOrphan'] || 0;
      const lineUnassigned = bucketCosts['_unassigned'] || 0;
      const facilityRoutedTo = facilityTarget && buckets.find(b => b.id === facilityTarget);
      const facilityNote = facilityCost > 0 && facilityRoutedTo
        ? `Facility cost (${calc.formatCurrency(facilityCost)}) routes to <b>${facilityRoutedTo.name}</b>.`
        : '';
      const facilityWarn = facilityOrphan > 0
        ? `<div style="font-size:13px;font-weight:600;color:var(--ies-red);">⚠ ${calc.formatCurrency(facilityOrphan)} facility cost has no target bucket — pick one in Setup → Financial.</div>`
        : '';
      const lineWarn = lineUnassigned > 0
        ? `<div style="font-size:13px;font-weight:600;color:var(--ies-orange);">${calc.formatCurrency(lineUnassigned)} in unassigned line costs rolled into Management Fee.</div><div style="font-size:12px;color:var(--ies-gray-500);margin-top:4px;">Assign pricing buckets to labor, equipment, overhead, and VAS lines to distribute costs accurately.</div>`
        : '';
      const noteRow = facilityNote
        ? `<div style="font-size:12px;color:var(--ies-gray-500);margin-top:6px;">${facilityNote}</div>`
        : '';
      if (!facilityWarn && !lineWarn && !facilityNote) return '';
      const borderColor = facilityOrphan > 0 ? 'var(--ies-red)' : 'var(--ies-orange)';
      return `<div class="hub-card mt-4" style="border-left:3px solid ${borderColor};background:rgba(255,193,7,0.06);">${facilityWarn}${lineWarn}${noteRow}</div>`;
    })()}

    <!-- I-01: Line → Bucket assignment table lets users review + reassign every line in one place -->
    ${renderBucketAssignments(buckets)}

    <style>
      .hub-badge { display:inline-block; padding:2px 8px; border-radius:10px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.3px; }
      .hub-badge-info { background:rgba(0,71,171,0.1); color:var(--ies-blue); }
      .hub-badge-success { background:rgba(32,201,151,0.1); color:#0d9668; }
      .cm-rate-source { display:inline-block; margin-left:6px; padding:1px 6px; font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:0.3px; color:var(--ies-gray-500); background:var(--ies-gray-100); border-radius: 10px; cursor:help; }
      .cm-bucket-unassigned { background:rgba(255,193,7,0.1) !important; border-left:2px solid var(--ies-orange); }
      .cm-bucket-select { width:140px; font-size:12px; padding:3px 4px; }
      /* M3 achieved-vs-target margin banner */
      /* Startup "As-Incurred" row styling */
      .cm-startup-as-incurred { background:rgba(107,76,168,0.05); }
      .cm-startup-as-incurred td { color:var(--ies-gray-700); }
      .cm-as-inc-tag { display:inline-block; padding:1px 6px; font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:0.3px; color:#6d4ca8; background:rgba(107,76,168,0.12); border-radius:6px; }
      .cm-margin-banner { padding:14px 18px; margin-bottom:16px; border-radius: 10px; border:1px solid var(--ies-gray-200); background:#fff; }
      .cm-margin-banner.cm-margin-ok { border-left:3px solid var(--ies-green, #20c997); }
      .cm-margin-banner.cm-margin-warn { border-left:3px solid var(--ies-amber, #f59e0b); background:rgba(245,158,11,0.04); }
      .cm-margin-banner.cm-margin-error { border-left:3px solid var(--ies-red, #dc3545); background:rgba(220,53,69,0.05); }
      .cm-margin-banner-main { display:flex; flex-direction:column; gap:10px; }
      .cm-margin-banner-label { font-size:13px; font-weight:600; color:var(--ies-gray-700); }
      /* Basis disclosure row (2026-04-21 PM) — makes the reference-vs-Y1 reconciliation explicit
         right under the banner copy instead of burying it in a tooltip. */
      .cm-margin-banner-basis { display:flex; gap:10px; align-items:center; margin-top:4px; font-weight:400; flex-wrap:wrap; }
      .cm-margin-basis-chip { display:inline-block; padding:1px 8px; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; color:var(--ies-gray-700); background:var(--ies-gray-100, #f3f4f6); border-radius:6px; cursor:help; }
      .cm-margin-basis-compare { font-size:11px; color:var(--ies-gray-500); }
      .cm-margin-basis-link { color:var(--ies-blue, #2563eb); text-decoration:underline; }
      .cm-margin-basis-link:hover { text-decoration:none; }
      .cm-margin-banner-nums { display:flex; gap:24px; flex-wrap:wrap; }
      .cm-margin-tile { display:flex; flex-direction:column; gap:2px; }
      .cm-margin-tile-label { font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:0.4px; color:var(--ies-gray-500); }
      .cm-margin-tile-value { font-size:20px; font-weight:700; color:var(--ies-gray-900); line-height:1.1; }
      .cm-margin-value-down { color:var(--ies-red, #dc3545); }
      .cm-margin-value-up { color:var(--ies-green, #0d9668); }
      /* Pricing Schedule 3-col */
      .cm-pricing-schedule .cm-override-input { width:110px; font-size:13px; padding:4px 6px; text-align:right; font-weight:600; }
      .cm-pricing-schedule .cm-override-input:placeholder-shown { font-weight:400; color:var(--ies-gray-500); }
      .cm-pricing-schedule .cm-row-overridden { background:rgba(245,158,11,0.06); }
      .cm-pricing-schedule .cm-row-override-chip { display:inline-block; margin-top:2px; padding:1px 6px; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; color:var(--ies-amber, #f59e0b); background:rgba(245,158,11,0.12); border-radius:6px; }
      .cm-pricing-schedule .cm-row-override-reason { margin-top:4px; font-size:10px; font-style:italic; color:var(--ies-gray-500); max-width:180px; line-height:1.3; }
      .cm-pricing-schedule .cm-override-reason-select { margin-top:4px; width:140px; font-size:10px; padding:2px 4px; text-align:left; font-weight:400; color:var(--ies-gray-700); }
      .cm-pricing-schedule .cm-variance-down { color:var(--ies-red, #dc3545); }
      .cm-pricing-schedule .cm-variance-up { color:var(--ies-green, #0d9668); }
      .cm-pricing-schedule .cm-variance-abs { font-size:11px; font-weight:500; color:var(--ies-gray-500); margin-top:2px; }
      .cm-pricing-schedule .cm-uom-tick { font-size:10px; color:var(--ies-gray-400); margin-left:2px; font-weight:400; }
      .cm-pricing-schedule .cm-bucket-type { font-size:11.5px; font-weight:600; color:var(--ies-gray-500); }
      .cm-pricing-schedule .cm-bucket-note { font-size:11px; color:var(--ies-gray-500); margin-top:2px; line-height:1.35; max-width:220px; }
      /* CM-VAR-1 — variance display toggle bar */
      .cm-var-toggle-bar { display:flex; align-items:center; gap:14px; flex-wrap:wrap; padding:8px 12px; margin:0 0 10px; background:var(--ies-gray-50, #f8fafc); border:1px solid var(--ies-gray-200, #e5e7eb); border-radius:8px; font-size:12px; color:var(--ies-gray-700); }
      .cm-var-toggle-label { font-weight:600; color:var(--ies-gray-600); text-transform:uppercase; letter-spacing:0.4px; font-size:10px; }
      .cm-var-toggle-group { display:inline-flex; border:1px solid var(--ies-gray-300, #d1d5db); border-radius:6px; overflow:hidden; background:#fff; }
      .cm-var-toggle-btn { padding:4px 10px; font-size:12px; font-weight:600; color:var(--ies-gray-600); background:#fff; border:none; border-right:1px solid var(--ies-gray-200, #e5e7eb); cursor:pointer; transition:background 0.15s ease, color 0.15s ease; }
      .cm-var-toggle-btn:last-child { border-right:none; }
      .cm-var-toggle-btn:hover { background:var(--ies-gray-100, #f3f4f6); color:var(--ies-gray-900); }
      .cm-var-toggle-btn.is-active { background:var(--ies-blue, #2563eb); color:#fff; }
      .cm-var-toggle-btn.is-active:hover { background:var(--ies-blue, #2563eb); color:#fff; }
      .cm-var-toggle-sep { display:inline-flex; align-items:center; gap:6px; cursor:pointer; user-select:none; }
      .cm-var-toggle-sep.is-disabled { opacity:0.5; cursor:not-allowed; }
      .cm-var-toggle-sep input[type="checkbox"] { accent-color:var(--ies-blue, #2563eb); cursor:inherit; }
      .hub-btn-xs { padding:2px 8px; font-size:11px; border-radius:4px; }
      .hub-btn-ghost { background:transparent; color:var(--ies-gray-600); border:1px solid var(--ies-gray-300); }
      .hub-btn-ghost:hover { background:var(--ies-gray-50); }
      /* Contract-type chip on Pricing Schedule header */
      .cm-contract-type-chip { display:inline-block; margin-left:10px; padding:2px 10px; border-radius:10px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; vertical-align:middle; }
      .cm-contract-type-chip.cm-contract-fixed_variable { background:rgba(0,71,171,0.1); color:var(--ies-blue); }
      .cm-contract-type-chip.cm-contract-open_book { background:rgba(107,76,168,0.12); color:#6d4ca8; }
      .cm-contract-type-chip.cm-contract-unit_rate { background:rgba(32,201,151,0.12); color:#0d9668; }
      .cm-contract-type-chip.cm-contract-split_month { background:rgba(245,158,11,0.14); color:var(--c-warn-deep); }
      /* Split-Month controls — visible on the Financial section only when the
         contract_type is split_month. Laid out as a 3-field grid with a
         derived-weighted-DSO line beneath. */
      .cm-split-month-controls { padding:14px 16px; margin-top:4px; border:1px solid rgba(245,158,11,0.25); border-left:3px solid var(--c-warn-deep); border-radius: 10px; background:rgba(245,158,11,0.03); }
      .cm-split-month-header { display:flex; flex-direction:column; gap:2px; margin-bottom:10px; }
      .cm-split-month-title { font-size:13px; font-weight:700; color:var(--c-warn-deep); letter-spacing:0.2px; }
      .cm-split-month-subtitle { font-size:11px; color:var(--ies-gray-500); font-weight:400; line-height:1.4; }
      .cm-split-month-grid { display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; }
      .cm-split-month-weighted { margin-top:8px; padding:8px 10px; font-size:12px; color:var(--ies-gray-700); background:#fff; border-radius:6px; border:1px dashed rgba(245,158,11,0.3); }
      .cm-split-month-weighted strong { color:var(--c-warn-deep); font-weight:700; }
      /* Planning Ratios audit banner (2026-04-21 PM) — surfaces stale catalog
         rules at the top of the section with two bulk-review actions. */
      .cm-audit-banner { display:flex; gap:14px; align-items:center; padding:10px 14px; margin-top:10px; background:var(--c-warn-bg); border-left:3px solid var(--c-warn-strong); border-radius:6px; }
      .cm-audit-banner-label { flex:1; font-size:12px; color:#78350f; line-height:1.4; }
      .cm-audit-banner-label strong { color:var(--c-warn-ink); }
      .cm-audit-banner-actions { display:flex; gap:6px; flex-shrink:0; }
      .hub-btn-sm { padding:4px 10px; font-size:11px; }
      /* Override Implications Panel */
      .cm-implications-panel { padding:14px 18px; margin-bottom:16px; border-radius: 10px; border:1px solid var(--ies-gray-200); background:#fff; }
      .cm-implications-title { font-size:13px; font-weight:600; color:var(--ies-gray-700); margin-bottom:10px; display:flex; flex-direction:column; gap:3px; }
      .cm-implications-subtitle { font-size:11px; font-weight:400; color:var(--ies-gray-500); }
      .cm-implications-tiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; }
      .cm-impl-tile { padding:10px 14px; border:1px solid var(--ies-gray-200); border-radius:6px; background:var(--ies-gray-50); }
      .cm-impl-tile.cm-impl-up { border-left:3px solid var(--ies-green, #20c997); }
      .cm-impl-tile.cm-impl-down { border-left:3px solid var(--ies-red, #dc3545); }
      .cm-impl-tile-label { font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:0.4px; color:var(--ies-gray-500); margin-bottom:4px; }
      .cm-impl-tile-value { font-size:20px; font-weight:700; color:var(--ies-gray-900); line-height:1.1; }
      .cm-impl-tile.cm-impl-up .cm-impl-tile-value { color:var(--ies-green, #0d9668); }
      .cm-impl-tile.cm-impl-down .cm-impl-tile-value { color:var(--ies-red, #dc3545); }
      .cm-impl-tile-sub { font-size:10px; color:var(--ies-gray-500); margin-top:3px; line-height:1.3; }
      /* Customer Budget Summary (reference Part I §4 stacked G&A + Mgmt display) */
      .cm-customer-budget { margin-top:20px; border:1px solid var(--ies-gray-200); border-radius: 10px; background:#fff; padding:0; }
      .cm-customer-budget > summary { padding:14px 18px; cursor:pointer; list-style:none; display:flex; flex-direction:column; gap:4px; border-bottom:1px solid transparent; }
      .cm-customer-budget[open] > summary { border-bottom-color:var(--ies-gray-200); background:var(--ies-gray-50); }
      .cm-customer-budget > summary::-webkit-details-marker { display:none; }
      .cm-customer-budget > summary::marker { content:''; }
      .cm-customer-budget > summary .cm-cbs-title::before { content:'▸'; color:var(--ies-gray-400); font-size:11px; margin-right:6px; display:inline-block; }
      .cm-customer-budget[open] > summary .cm-cbs-title::before { content:'▾'; }
      .cm-cbs-title { font-size:14px; font-weight:600; color:var(--ies-gray-900); }
      .cm-cbs-subtitle { font-size:12px; color:var(--ies-gray-500); font-weight:400; line-height:1.4; }
      .cm-stacked-budget { margin:0; border:none; }
      .cm-stacked-budget th { background:var(--ies-gray-50); }
      .cm-stack-ga, .cm-stack-ga-head { color:#0a6b9e; }
      .cm-stack-mgmt, .cm-stack-mgmt-head { color:#6d4ca8; }
      .cm-stack-pct { font-size:10px; color:var(--ies-gray-500); font-weight:500; }
      .cm-cbs-formula { padding:10px 18px; font-size:11px; color:var(--ies-gray-500); background:var(--ies-gray-50); border-top:1px solid var(--ies-gray-200); display:flex; flex-direction:column; gap:4px; line-height:1.5; }
    </style>
    </div>
  `;
}

/**
 * I-01 — compact table showing every cost line with its pricing_bucket
 * dropdown, grouped by source. Lets users reassign without digging
 * through the individual Labor/Equipment/Overhead grids.
 */
function renderBucketAssignments(buckets) {
  if (!buckets.length) return '';
  const groups = [
    { type: 'labor',     label: 'Direct Labor',   arrayName: 'laborLines',         nameField: 'activity_name', lines: model.laborLines || [] },
    { type: 'indirect',  label: 'Indirect Labor', arrayName: 'indirectLaborLines', nameField: 'role_name',     lines: model.indirectLaborLines || [] },
    { type: 'equipment', label: 'Equipment',      arrayName: 'equipmentLines',     nameField: 'equipment_name',lines: model.equipmentLines || [] },
    { type: 'overhead',  label: 'Overhead',       arrayName: 'overheadLines',      nameField: 'category',      lines: model.overheadLines || [] },
    { type: 'vas',       label: 'VAS',            arrayName: 'vasLines',           nameField: 'service',       lines: model.vasLines || [] },
    { type: 'startup',   label: 'Startup',        arrayName: 'startupLines',       nameField: 'description',   lines: model.startupLines || [] },
  ].filter(g => g.lines.length > 0);

  if (groups.length === 0) return '';

  const opts = (selectedId) => `
    <option value=""${!selectedId ? ' selected' : ''}>— Unassigned —</option>
    ${buckets.map(b => `<option value="${b.id}"${selectedId === b.id ? ' selected' : ''}>${b.name} (${b.type})</option>`).join('')}
  `;

  return `
    <details class="mt-6 cm-cost-routing"${groups.some(g => g.lines.some(l => !l.pricing_bucket)) ? ' open' : ''}>
      <summary class="text-subtitle mb-2" style="cursor:pointer;">Show cost routing <span style="font-size:11px;color:var(--ies-gray-400);font-weight:500;">— ${groups.reduce((n, g) => n + g.lines.length, 0)} cost lines → pricing buckets</span></summary>
      <table class="cm-grid-table">
        <thead>
          <tr>
            <th>Source</th>
            <th>Line</th>
            <th>Bucket</th>
          </tr>
        </thead>
        <tbody>
          ${groups.map(g => g.lines.map((l, i) => {
            const label = l[g.nameField] || `(unnamed ${g.label.toLowerCase()} #${i + 1})`;
            const unassigned = !l.pricing_bucket;
            return `
              <tr${unassigned ? ' class="cm-bucket-unassigned"' : ''}>
                <td><span class="hub-badge hub-badge-${g.type === 'labor' || g.type === 'vas' ? 'success' : 'info'}">${g.label}</span></td>
                <td style="font-weight:500;">${label}</td>
                <td>
                  <select class="cm-bucket-select" style="min-width:200px;" title="${l.pricing_bucket ? (buckets.find(b => b.id === l.pricing_bucket)?.name || '') : 'Unassigned'}" data-array="${g.arrayName}" data-idx="${i}" data-field="pricing_bucket">
                    ${opts(l.pricing_bucket)}
                  </select>
                </td>
              </tr>
            `;
          }).join('')).join('')}
        </tbody>
      </table>
    </details>
  `;
}

/** M2 recompute seam (2026-07-10) — bag of the module-scope state
 *  compute-all.js reads. regenSiblingProjections' model-swap pattern keeps
 *  working: the bag is rebuilt from the (swapped) module vars on each call. */
function _computeCtx() {
  return {
    model, refData,
    currentScenario, currentScenarioSnapshots,
    heuristicOverrides, whatIfTransient, currentMarketLaborProfile,
  };
}

function renderSummary() {
  // M2 (2026-07-10) — single recompute seam. The heuristics -> summary ->
  // pricing -> projections pipeline that lived here verbatim now runs in
  // compute-all.js (content-memoized); this render consumes the result.
  // All prior alignment notes (P1-2 labor basis, I-01/I-02 bucket
  // enrichment, Phase-2a shared params builder) live in that module.
  const c = computeAll(_computeCtx());
  const { market, fr, ur, opHrs, outboundStar, orders, outboundUomLabel,
          contractYears, fin, calcHeur, laborOpts, marginFrac, summary,
          pricingSnapshot, projections } = c;
  const enrichedPricingBuckets = pricingSnapshot.buckets;
  const unassignedCost = pricingSnapshot.bucketCosts['_unassigned'] || 0;
  const unassignedCount = pricingSnapshot.unassignedCount;
  _lastCalcHeuristics = calcHeur; // for the frozen-banner in Summary/Timeline
  // CM-PROV-1 — stash the inputs the cell-inspector panel needs to explain
  // any P&L cell. Refreshed every Summary render so heuristic / what-if
  // changes flow through immediately. _source tag marks this ctx as
  // Summary-page-authoritative so refreshHeaderKpis does not overwrite it
  // with the lighter KPI ctx.
  _lastProvenanceContext = {
    projections,
    summary,
    calcHeur,
    marginFrac,
    contractYears,
    baseOrders: orders || 1,
    computedAt: new Date().toISOString(),
    // Phase 5.1 — per-channel lineage feeds the inspector's "By channel"
    // sub-rows for volume-driven cells (orders, revenue, labor, vas, dWC).
    channelLineage: c.channelLineage,
    _source: 'summary',
  };
  // Stash the monthly bundle for save-time persistence
  if (c.monthlyBundle) _lastMonthlyBundle = c.monthlyBundle;
  // Cache for cross-section reads (M3 banner on Pricing page reads Y1 margin
  // from this to surface ramp-adjusted actual alongside reference-basis).
  _lastProjections = projections;

  // Financial metrics — 2026-04-20 PM audit: MIRR/NPV/Payback now use FCF
  // (not grossProfit), ROIC uses NOPAT with a working-capital-inflated
  // invested-capital denominator, and EBIT/EBITDA are sourced from the new
  // monthly-engine COGS/SG&A split. taxRatePct + dso/dpo threaded through
  // so ROIC/NOPAT reconcile with the P&L's tax line and AR/AP carry.
// Phase 2a (2026-06-10): buildMetricsOpts — discount/reinvest now read
  // calcHeur.discountRatePct/reinvestRatePct (full override→snapshot→project
  // chain). This site previously read fin.discountRate||10, ignoring
  // heuristic overrides — the F3-class drift the suite claims to lock.
  const metrics = c.metrics;

  // Sensitivity data — use Year-1 projection as the base so the driver deltas
  // tie out to the P&L the user is looking at. Previously we used
  // steady-state (pre-escalation/pre-learning) base costs which produced
  // deltas that didn't reconcile with the Multi-Year P&L row the user was
  // reading immediately below.
  const p1 = projections[0] || {};
  const baseCosts = {
    labor:     p1.labor     ?? summary.laborCost,
    facility:  p1.facility  ?? summary.facilityCost,
    // Breakdown shows WHERE THE MONEY GOES — equipment total includes its
    // depreciation line even though the P&L now books that to D&A (2026-07-04).
    equipment: (p1.equipment != null)
      ? p1.equipment + (p1.equipmentDepr || 0)
      : (summary.equipmentCost + (summary.equipmentAmort || 0)),
    overhead:  p1.overhead  ?? summary.overheadCost,
    vas:       p1.vas       ?? summary.vasCost,
    startup:   p1.startup   ?? summary.startupAmort,
  };
  const baseOrdersY1 = p1.orders || orders || 1;
  const lc = model.laborCosting || {};
  const sensi = calc.sensitivityTable(baseCosts, baseOrdersY1, undefined, {
    burdenPct:  lc.defaultBurdenPct ?? 30,
    benefitPct: lc.benefitLoadPct   ?? 15,
    marginPct:  (fin.targetMargin || 0),
    // 2026-04-20 PM audit: tie sensitivity baseline revenue to the Y1 P&L
    // row directly above. On projects with explicit pricing-bucket rates
    // (e.g. Wayfair), the P&L revenue is NOT cost × (1+margin), so the
    // Base-GP footnote used to contradict the P&L.
    baseRevenue: p1.revenue,
  });

  const pcts = summary.totalCost > 0 ? {
    labor: (summary.laborCost / summary.totalCost * 100).toFixed(0),
    facility: (summary.facilityCost / summary.totalCost * 100).toFixed(0),
    equipment: ((summary.equipmentCost + (summary.equipmentAmort || 0)) / summary.totalCost * 100).toFixed(0),
    overhead: (summary.overheadCost / summary.totalCost * 100).toFixed(0),
    vas: (summary.vasCost / summary.totalCost * 100).toFixed(0),
    startup: (summary.startupAmort / summary.totalCost * 100).toFixed(0),
  } : { labor: 0, facility: 0, equipment: 0, overhead: 0, vas: 0, startup: 0 };

  // Threshold defaults for metric coloring
  const thresholds = fin.thresholds || {
    grossMargin: 10, ebitda: 8, ebit: 5, roic: 15, mirr: 12, payback: contractYears * 12,
  };

  const frozenBannerSummary = renderFrozenBanner();

  // I-01 — unassigned cost warning banner. Shows on Summary (not just
  // Pricing) so users see the silent Management-Fee rollup as soon as
  // they land on the dashboard.
  const unassignedBanner = unassignedCost > 0 ? `
    <div class="hub-card mb-4" style="border-left: 3px solid var(--ies-orange); background: rgba(255,193,7,0.06); padding: 12px 16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
        <div>
          <div style="font-size:13px; font-weight:600; color: var(--ies-orange);">
            ${calc.formatCurrency(unassignedCost)} in unassigned costs — rolled into Management Fee
          </div>
          <div style="font-size:12px; color: var(--ies-gray-500); margin-top:2px;">
            ${unassignedCount} cost line${unassignedCount === 1 ? '' : 's'} ${unassignedCount === 1 ? 'is' : 'are'} missing a pricing bucket. New lines auto-assign a bucket now; fix older lines in the Pricing section.
          </div>
        </div>
        <button class="hub-btn u-nowrap" data-cm-action="go-pricing">Fix in Pricing →</button>
      </div>
    </div>
  ` : '';

  return `
    ${frozenBannerSummary}
    ${unassignedBanner}
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Summary Dashboard</div>
        <div class="cm-section-desc">Cost breakdown, financial metrics, multi-year P&L, and sensitivity analysis.</div>
      </div>
      <div class="u-flex">
        <button class="hub-btn" data-cm-action="summary-compare-scenarios" title="Side-by-side compare 2–4 scenarios on this deal — KPIs, pricing buckets, inputs" ${dealScenarios.length < 2 ? 'disabled' : ''}>
          ⇄ Compare Scenarios
        </button>
        <button class="hub-btn hub-btn-primary" data-cm-action="export-scenario-xlsx" title="Export the active scenario as a 7-sheet Excel workbook">
          ⬇ Export Scenario XLSX
        </button>
      </div>
    </div>

    <!-- KPI Strip (primitives-kit, 5-tile override) — Year-1 figures so they
         tie out to the Multi-Year P&L's Y1 column immediately below. Prior
         version used steady-state summary.totalCost/totalRevenue which
         drifted from Y1 by ~3% (escalation averaging),
         reading as an inconsistency on the Summary page. -->
    ${(() => {
      const p1 = projections[0] || {};
      const y1Cost    = p1.totalCost ?? summary.totalCost;
      const y1Revenue = p1.revenue   ?? summary.totalRevenue;
      const y1Orders  = p1.orders    || orders || 0;
      const y1CostPerOrder = y1Orders > 0 ? y1Cost / y1Orders : 0;
      return `
    <div class="hub-kpi-strip mb-4" style="grid-template-columns: repeat(6, minmax(0, 1fr));">
      <div class="hub-kpi-tile" data-cm-disclose="summary-y1-cost" title="Hover for breakdown · Year 1 total cost">
        <div class="hub-kpi-tile__label">Y1 Total Cost</div>
        <div class="hub-kpi-tile__value">${calc.formatCurrency(y1Cost, {compact: true})}</div>
      </div>
      <div class="hub-kpi-tile" data-cm-disclose="summary-y1-revenue" title="Hover for breakdown · Year 1 revenue at target margin">
        <div class="hub-kpi-tile__label">Y1 Revenue</div>
        <div class="hub-kpi-tile__value hub-kpi-tile__value--brand">${calc.formatCurrency(y1Revenue, {compact: true})}</div>
      </div>
      <div class="hub-kpi-tile" title="Year-1 Gross Profit ÷ Year-1 Revenue · ties to the GP row in the P&L below">
        <div class="hub-kpi-tile__label">Y1 GP Margin</div>
        <div class="hub-kpi-tile__value" style="color:${y1Revenue > 0 && (((p1.grossProfit||0) / y1Revenue) >= ((thresholds.grossMargin||10)/100)) ? 'var(--ies-green)' : 'var(--ies-gray-700)'};">${y1Revenue > 0 ? calc.formatPct(((p1.grossProfit||0) / y1Revenue) * 100) : '—'}</div>
      </div>
      <div class="hub-kpi-tile" data-cm-disclose="summary-y1-cost-per-order" title="Hover for breakdown · Year 1 cost ÷ Year 1 ${outboundUomLabel.toLowerCase()}s">
        <div class="hub-kpi-tile__label">Cost / ${outboundUomLabel} (Y1)</div>
        <div class="hub-kpi-tile__value">${y1Orders > 0 ? calc.formatCurrency(y1CostPerOrder, {decimals: 2}) : '—'}</div>
      </div>
      <div class="hub-kpi-tile" data-cm-disclose="summary-ftes" title="Hover for breakdown · Direct + indirect FTEs">
        <div class="hub-kpi-tile__label">FTEs</div>
        <div class="hub-kpi-tile__value">${summary.totalFtes.toFixed(0)}</div>
      </div>
      <div class="hub-kpi-tile" data-cm-disclose="summary-capital" title="Hover for breakdown · Equipment + start-up capital">
        <div class="hub-kpi-tile__label">Capital</div>
        <div class="hub-kpi-tile__value">${calc.formatCurrency(summary.equipmentCapital + summary.startupCapital, {compact: true})}</div>
      </div>
    </div>
      `;
    })()}

    ${renderSensitivityCard({ laborLines: model?.laborLines || [], lastCalcHeuristics: _lastCalcHeuristics, marketLaborProfile: currentMarketLaborProfile, scenarios })}

    <!-- Cost Breakdown + Financial Metrics — paired side-by-side after the
         CM Chrome v3 ripple reclaimed horizontal space. Stacks back to
         single-column at <1100px viewport. -->
    <div class="cm-summary-row mb-4">
      <!-- Cost Breakdown — stacked bar + legend (primitives-style).
         2026-04-21 audit: swapped the ad-hoc teal/amber/gray/red palette for
         a brand-aligned ramp anchored by ies-blue (Labor — biggest slice) and
         ies-orange (Start-Up — smallest, accent). Middle slices step down in
         blue/slate shades to stay on-brand at a glance. -->
    <div class="hub-card">
      <h3 class="hub-section-heading">Cost Breakdown <span class="u-cap u-faint" style="font-weight:400;">steady-state year</span></h3>
      <div class="cm-stacked-bar">
        <div style="width:${pcts.labor}%; background: #ff3a00;" title="Labor ${pcts.labor}%"></div>
        <div style="width:${pcts.facility}%; background: #171717;" title="Facility ${pcts.facility}%"></div>
        <div style="width:${pcts.equipment}%; background: #525252;" title="Equipment ${pcts.equipment}%"></div>
        <div style="width:${pcts.overhead}%; background: #a3a3a3;" title="Overhead ${pcts.overhead}%"></div>
        <div style="width:${pcts.vas}%; background: #d4d4d4;" title="VAS ${pcts.vas}%"></div>
        <div style="width:${pcts.startup}%; background: #ffb199;" title="Start-Up ${pcts.startup}%"></div>
      </div>
      <div class="cm-stacked-legend">
        ${(() => {
          // Phase 2e (2026-04-22): compute Peak Rentals sub-slice of Equipment
          // so the Summary cost breakdown explicitly surfaces seasonal rental
          // opex. The Equipment total already includes it; this just annotates.
          const rentalCost = calc.totalRentedMheCost(model.equipmentLines || []);
          return [
            { label: 'Labor', value: summary.laborCost, pct: pcts.labor, color: '#ff3a00' },
            { label: 'Facility', value: summary.facilityCost, pct: pcts.facility, color: '#171717' },
            { label: 'Equipment', value: summary.equipmentCost + (summary.equipmentAmort || 0), pct: pcts.equipment, color: '#525252',
              subAnnotation: rentalCost > 0
                ? `incl. ${calc.formatCurrency(rentalCost, {compact: true})} peak rentals`
                : null },
            { label: 'Overhead', value: summary.overheadCost, pct: pcts.overhead, color: '#a3a3a3' },
            { label: 'VAS', value: summary.vasCost, pct: pcts.vas, color: '#d4d4d4' },
            { label: 'Start-Up', value: summary.startupAmort, pct: pcts.startup, color: '#ffb199' },
          ].filter(c => (Number(c.value) || 0) > 0).map(c => `
            <div class="cm-stacked-legend__item">
              <span class="cm-stacked-legend__swatch" style="background:${c.color};"></span>
              <div>
                <div class="hub-field__label" style="text-transform:none; letter-spacing:0;">${c.label} <span style="color:var(--ies-gray-400);font-weight:500;">(${c.pct}%)</span></div>
                <div class="hub-num" style="font-size:14px; font-weight:700; text-align:left;">${calc.formatCurrency(c.value, {compact: true})}</div>
                ${c.subAnnotation ? `<div style="font-size:11px;color:var(--ies-gray-500);margin-top:2px;">${c.subAnnotation}</div>` : ''}
              </div>
            </div>
          `).join('');
        })()}
      </div>
    </div>

    <!-- Financial Metrics — primitives kpi-tile grid. Each tile carries an
         audit-trail tooltip so finance / pricing reviewers can see exactly
         how the number was derived without reading the code. -->
    <div class="hub-card">
      <h3 class="hub-section-heading">Financial Metrics <span class="u-cap u-faint" style="font-weight:400;">over the ${contractYears}-year contract</span></h3>
      <div class="cm-metrics-grid cm-metrics-grid--3">
        ${(() => {
          const y1Rev = Number(p1?.revenue || 0);
          const y1Gp  = Number(p1?.grossProfit || 0);
          const y1Ebitda = Number(p1?.ebitda || 0);
          const y1Ebit   = Number(p1?.ebit   || 0);
          const y1GpPct    = y1Rev > 0 ? (y1Gp     / y1Rev) * 100 : 0;
          const y1EbitdaPct= y1Rev > 0 ? (y1Ebitda / y1Rev) * 100 : 0;
          const y1EbitPct  = y1Rev > 0 ? (y1Ebit   / y1Rev) * 100 : 0;
          return `
        ${renderMetricCard('Contract Value (5-yr)', calc.formatCurrency(metrics.contractValue, {compact: true}), null, `Sum of Revenue across the ${contractYears}-year horizon = Total Contract Value (TCV). Horizon horizon average = $${((metrics.contractValue / Math.max(1, contractYears))/1000).toFixed(0)}K/yr.`)}
        ${renderMetricCard('5-yr Gross Margin', calc.formatPct(metrics.grossMarginPct), metrics.grossMarginPct >= (thresholds.grossMargin || 10), `Contract-life (${contractYears}-yr) aggregate Gross Margin. Formula: Σ Revenue − Σ COGS, divided by Σ Revenue. COGS = Labor + Facility + Equipment + VAS pass-through + Overhead (utilities, supplies, sanitation, security — site-level direct cost per 3PL convention). Y1 Gross Margin: ${y1GpPct.toFixed(1)}% — reconciles with the Pricing Schedule M3 banner's "Y1 Actual (ramped)" tile. Contract margin trends lower than Y1 when labor/facility escalation outpace volume growth.`)}
        ${renderMetricCard('5-yr Operating Margin', calc.formatPct(metrics.ebitMarginPct), metrics.ebitMarginPct >= (thresholds.ebit || 5), `Contract-life (${contractYears}-yr) aggregate EBIT Margin. EBIT = EBITDA − D&A. Y1 EBIT Margin: ${y1EbitPct.toFixed(1)}%. Ties exactly to the EBIT row in the P&L below.`, 'kpi:ebitMargin')}
        ${renderMetricCard('NPV', calc.formatCurrency(metrics.npv, {compact: true}), metrics.npv > 0, `NPV of FCF series discounted at ${fin.discountRate || 10}%. Sums [−Total Investment $${(metrics.totalInvestment/1000).toFixed(0)}K at t=0] + Σ FCF_yr / (1+${(fin.discountRate||10)/100})^yr. Ties to the Cumulative FCF row in the P&L (Y5 value) when discount ≈ 0.`)}
        ${renderMetricCard('Total Investment', calc.formatCurrency(metrics.totalInvestment, {compact: true}), null, `Startup capital $${(summary.startupCapital/1000).toFixed(0)}K — equipment ($${(summary.equipmentCapital/1000).toFixed(0)}K) is amortized into opex over the contract term, not booked at Y0. EXCLUDES TI Upfront (rolled into facility rent via amortization). The Y0 outflow used as the anchor for MIRR/NPV/Payback.`)}
        ${renderMetricCard('Payback', metrics.paybackMonths > 0 ? metrics.paybackMonths + ' mo' : '—', metrics.paybackMonths > 0 && metrics.paybackMonths <= (thresholds.payback || contractYears * 12), `Months until Cumulative FCF first turns positive. Starts at −Total Investment of $${(metrics.totalInvestment/1000).toFixed(0)}K at Y0; adds annual FCF each year. Assumes even monthly FCF within each year. Read Cum FCF row in P&L below to see the crossover.`)}
          `;
        })()}
      </div>
      <details class="cm-more-metrics">
        <summary>More metrics</summary>
        <div class="cm-metrics-grid cm-metrics-grid--3" style="margin-top:10px;">
        ${(() => {
          const y1Rev = Number(p1?.revenue || 0);
          const y1Gp  = Number(p1?.grossProfit || 0);
          const y1Ebitda = Number(p1?.ebitda || 0);
          const y1Ebit   = Number(p1?.ebit   || 0);
          const y1GpPct    = y1Rev > 0 ? (y1Gp     / y1Rev) * 100 : 0;
          const y1EbitdaPct= y1Rev > 0 ? (y1Ebitda / y1Rev) * 100 : 0;
          const y1EbitPct  = y1Rev > 0 ? (y1Ebit   / y1Rev) * 100 : 0;
          return `
        ${renderMetricCard('5-yr EBITDA Margin', calc.formatPct(metrics.ebitdaMarginPct), metrics.ebitdaMarginPct >= (thresholds.ebitda || 8), `Contract-life (${contractYears}-yr) aggregate EBITDA Margin. EBITDA = GP − SG&A (Overhead + pre-live one-times). Y1 EBITDA Margin: ${y1EbitdaPct.toFixed(1)}%. Ties exactly to the EBITDA row in the P&L below. Pricing Schedule banner shows the reference-basis (steady-state) achieved margin, which reads higher until the site hits steady state.`, 'kpi:ebitdaMargin')}`;
        })()}
        ${renderMetricCard('ROIC', calc.formatPct(metrics.roicPct), metrics.roicPct >= (thresholds.roic || 15), `NOPAT / Invested Capital. NOPAT = avg annual EBIT × (1 − ${calcHeur.taxRatePct || 25}% tax) = $${((metrics.nopat||0)/1000).toFixed(0)}K. Invested Capital = $${(metrics.investedCapital/1000).toFixed(0)}K = Startup $${(summary.startupCapital/1000).toFixed(0)}K + Equipment $${(summary.equipmentCapital/1000).toFixed(0)}K + avg NWC $${((metrics.estimatedNwc||0)/1000).toFixed(0)}K (horizon-avg Revenue × DSO/365 − horizon-avg COGS × DPO/365).`)}
        ${renderMetricCard('MIRR', calc.formatPct(metrics.mirrPct), metrics.mirrPct >= (thresholds.mirr || 12), `Modified IRR of FCF series. Financing rate ${fin.discountRate || 10}%, reinvestment rate ${fin.reinvestRate || 8}%. Uses Y0 outflow of $${(metrics.totalInvestment/1000).toFixed(0)}K plus each year's Free Cash Flow.`)}
        ${renderMetricCard('Rev / FTE', calc.formatCurrency(metrics.revenuePerFte, {compact: true}), null, `Y1 Revenue $${((p1.revenue||0)/1000).toFixed(0)}K ÷ ${summary.totalFtes.toFixed(1)} total FTE. Industry benchmark ~$250K–$400K for fulfillment 3PL. Below benchmark may indicate labor-heavy deal structure.`)}
        ${renderMetricCard('GP / Order', calc.formatCurrency(metrics.contribPerOrder, {decimals: 2}), metrics.contribPerOrder > 0, `Y1 Gross Profit $${((p1.grossProfit||0)/1000).toFixed(0)}K ÷ Y1 Orders ${((p1.orders||orders||0)/1000).toFixed(0)}K. GP = Revenue − COGS (site-level direct costs only). Useful for unit-economics benchmarking across deals.`)}
        ${renderMetricCard('Op Leverage', calc.formatPct(metrics.opLeveragePct), null, `(Facility + Overhead + Start-Up Amort) ÷ Y1 Total Cost. Y1 fixed-ish costs: Facility $${((p1.facility||0)/1000).toFixed(0)}K + Overhead $${((p1.overhead||0)/1000).toFixed(0)}K + Startup Amort $${((p1.startup||0)/1000).toFixed(0)}K. Y1 Total Cost $${((p1.totalCost||0)/1000).toFixed(0)}K. Higher = more sensitive to volume swings (less ability to flex).`)}
        ${(summary.tiUpfront || 0) > 0 ? renderMetricCard('TI Upfront', calc.formatCurrency(summary.tiUpfront, {compact: true}), null, `Tenant Improvement outlay at Y0 (dock levelers, office build-out, CCTV, access control, etc.) — per Asset Defaults Guidance, TI does NOT hit Total Investment or D&A. Landlord allowance funds ${calc.formatCurrency(summary.tiLandlordFunded || 0)}; the provider-funded ${calc.formatCurrency(summary.tiProviderFunded || 0)} amortizes over the ${(model.projectDetails?.contractTerm || 5)}-year contract at $${(((summary.tiAmortAnnual)||0)/1000).toFixed(0)}K/yr as a line in Facility Cost (TI Phase A).`) : ''}
        </div>
      </details>
    </div>
    </div>

    <!-- Multi-Year P&L — standard accounting stack post-2026-04-20 audit:
         Revenue − COGS = GP − SG&A = EBITDA − D&A = EBIT − Tax = NI;
         CapEx + ΔWC yields FCF and running Cum FCF. Subtotal rows (COGS /
         SG&A / EBITDA / EBIT) are bolded with a subtle divider so finance
         reviewers can trace the stack line-by-line. -->
    <div class="hub-card mb-4">
      <h3 class="hub-section-heading">${contractYears}-Year P&L Projection</h3>
      <div class="cm-table-scroll">
        <table class="hub-datatable hub-datatable--dense">
          <thead>
            <tr>
              <th></th>
              ${projections.map(p => `<th class="hub-num">Year ${p.year}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            <tr><td class="u-semibold">Orders</td>${projections.map(p => `<td class="hub-num" data-cm-cell="orders" data-cm-year="${p.year}" title="Click for formula details">${Math.round(p.orders).toLocaleString()}</td>`).join('')}</tr>
            <tr class="cm-pnl-row-revenue"><td style="font-weight:700; color:var(--ies-blue);">Revenue</td>${projections.map(p => `<td class="hub-num" style="font-weight:700; color:var(--ies-blue);" data-cm-cell="revenue" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.revenue, {compact: true})}</td>`).join('')}</tr>

            <tr><td class="cm-sub-row">Labor</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="labor" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.labor, {compact: true})}</td>`).join('')}</tr>
            <tr><td class="cm-sub-row">Facility</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="facility" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.facility, {compact: true})}</td>`).join('')}</tr>
            <tr><td class="cm-sub-row">Equipment</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="equipment" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.equipment, {compact: true})}</td>`).join('')}</tr>
            ${projections.every(p => !Number(p.vas)) ? '' : `<tr><td class="cm-sub-row">VAS (Pass-through)</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="vas" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.vas, {compact: true})}</td>`).join('')}</tr>`}
            <tr><td class="cm-sub-row">Site overhead</td>${projections.map(p => { const _oh = Math.max(0, (p.cogs ?? 0) - (p.labor || 0) - (p.facility || 0) - (p.equipment || 0) - (p.vas || 0)); return `<td class="hub-num u-dim" data-cm-cell="overhead" data-cm-year="${p.year}" title="Site overhead booked in COGS (management, IT, admin lines) — the COGS rows sum to Total COGS">${p.cogs != null ? calc.formatCurrency(_oh, {compact: true}) : '—'}</td>`; }).join('')}</tr>
            <tr class="cm-rule-dashed"><td class="u-semibold">Total COGS</td>${projections.map(p => `<td class="hub-num u-semibold" data-cm-cell="cogs" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.cogs ?? (p.labor + p.facility + p.equipment + p.vas + (p.overhead || 0)), {compact: true})}</td>`).join('')}</tr>
            <tr class="cm-pnl-row-total"><td class="u-bold">Gross Profit</td>${projections.map(p => `<td class="hub-num" style="font-weight:700; color:${p.grossProfit >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'};" data-cm-cell="grossProfit" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.grossProfit, {compact: true})}</td>`).join('')}</tr>

            ${projections.every(p => !Number(p.sga ?? p.overhead)) ? '' : `<tr><td class="cm-sub-row">SG&amp;A (corporate)</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="sga" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.sga ?? p.overhead, {compact: true})}</td>`).join('')}</tr>`}
            <tr class="cm-rule-dashed"><td class="u-bold">EBITDA</td>${projections.map(p => `<td class="hub-num u-bold" data-cm-cell="ebitda" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.ebitda, {compact: true})}</td>`).join('')}</tr>
            <tr><td style="padding-left:16px; color:var(--ies-gray-500); font-size:12px; font-style:italic;">EBITDA Margin %</td>${projections.map(p => `<td class="hub-num" style="color:var(--ies-gray-500); font-size:12px;" title="EBITDA / Revenue">${p.revenue > 0 ? calc.formatPct((p.ebitda / p.revenue) * 100) : '—'}</td>`).join('')}</tr>

            <tr><td class="cm-sub-row">Depreciation &amp; Amort.</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="depreciation" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.depreciation ?? p.startup, {compact: true})}</td>`).join('')}</tr>
            <tr class="cm-rule-dashed"><td class="u-bold">EBIT</td>${projections.map(p => `<td class="hub-num u-bold" data-cm-cell="ebit" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.ebit, {compact: true})}</td>`).join('')}</tr>
            <tr><td style="padding-left:16px; color:var(--ies-gray-500); font-size:12px; font-style:italic;">EBIT Margin %</td>${projections.map(p => `<td class="hub-num" style="color:var(--ies-gray-500); font-size:12px;" title="EBIT / Revenue">${p.revenue > 0 ? calc.formatPct((p.ebit / p.revenue) * 100) : '—'}</td>`).join('')}</tr>

            <tr><td class="cm-sub-row">Taxes</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="taxes" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.taxes || 0, {compact: true})}</td>`).join('')}</tr>
            <tr class="cm-rule-dashed"><td class="u-bold">Net Income</td>${projections.map(p => `<td class="hub-num" style="font-weight:700; color:${p.netIncome >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'};" data-cm-cell="netIncome" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.netIncome, {compact: true})}</td>`).join('')}</tr>

            <tr class="cm-pnl-row-capex"><td class="cm-sub-row">CapEx</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="capex" data-cm-year="${p.year}" title="Click for formula details">${p.capex > 0 ? '(' + calc.formatCurrency(p.capex, {compact: true}) + ')' : '—'}</td>`).join('')}</tr>
            <tr><td class="cm-sub-row">Δ Working Capital</td>${projections.map(p => `<td class="hub-num u-dim" data-cm-cell="workingCapitalChange" data-cm-year="${p.year}" title="Click for formula details">${p.workingCapitalChange ? ((p.workingCapitalChange > 0 ? '(' : '') + calc.formatCurrency(Math.abs(p.workingCapitalChange), {compact: true}) + (p.workingCapitalChange > 0 ? ')' : '')) : '—'}</td>`).join('')}</tr>
            <tr class="cm-rule-dashed"><td class="u-bold">Free Cash Flow</td>${projections.map(p => `<td class="hub-num" style="font-weight:700; color:${p.freeCashFlow >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'};" data-cm-cell="freeCashFlow" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.freeCashFlow, {compact: true})}</td>`).join('')}</tr>
            <tr><td style="color:var(--ies-gray-500); font-size:12px;">Cumulative FCF</td>${projections.map(p => `<td class="hub-num" style="color:${(p.cumFcf||0) >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'}; font-size:12px;" data-cm-cell="cumFcf" data-cm-year="${p.year}" title="Click for formula details">${calc.formatCurrency(p.cumFcf || 0, {compact: true})}</td>`).join('')}</tr>
          </tbody>
        </table>
      </div>
      <div class="hub-field__hint mt-2 u-cap u-muted">
        Stack: <strong>Revenue − COGS = GP − SG&amp;A = EBITDA − D&amp;A = EBIT − Tax = Net Income.</strong>
        CapEx + ΔWorking Capital bridge NI to Free Cash Flow. Cum FCF turns positive at payback.
      </div>
    </div>

    <!-- Design Heuristics — 2026-12-08: after the numbers (story first, checks second) -->
    <div class="hub-card mb-4">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <div class="text-subtitle u-m0">Design Heuristics & Benchmarks</div>
        <span class="u-cap u-faint">Pass/warn checks against industry norms</span>
      </div>
      <div id="cm-heuristics-panel" style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
        ${renderHeuristicsPanel(model, summary, calc)}
      </div>
    </div>

    <!-- Sensitivity Analysis — shows Δ Gross Profit (3PL P&L lens):
         +volume = +revenue and +cost, but net is positive because pricing
         is cost+margin. Coloring reflects that: green = good for the deal. -->
    <div class="hub-card mb-4">
      <h3 class="hub-section-heading">Sensitivity Analysis</h3>
      <div class="cm-table-scroll">
        <table class="hub-datatable hub-datatable--dense">
          <thead>
            <tr>
              <th>Driver</th>
              ${sensi[0]?.adjustments.map(a => `<th class="hub-num">${a.pct > 0 ? '+' : ''}${a.pct}%</th>`).join('') || ''}
            </tr>
          </thead>
          <tbody>
            ${sensi.map(driver => `
              <tr>
                <td class="u-semibold">${driver.label}</td>
                ${driver.adjustments.map(a => {
                  // ΔGP: positive = good (green) for the 3PL. Previously
                  // we showed ΔTotalCost which read backwards on Volume.
                  const isPos = a.gpDelta > 0;
                  const isNeg = a.gpDelta < 0;
                  const color = isPos ? 'var(--ies-green)' : isNeg ? 'var(--ies-red)' : 'inherit';
                  const sign  = isPos ? '+' : (isNeg ? '−' : '');
                  const mag   = Math.abs(a.gpDelta);
                  return `
                    <td class="hub-num" style="color:${color};" title="Scenario operating profit ${calc.formatCurrency(a.grossProfit, {compact: true})} · Revenue ${calc.formatCurrency(a.revenue, {compact: true})} · Cost ${calc.formatCurrency(a.totalCost, {compact: true})}">
                      <div>${a.grossProfit < 0 ? '(' + calc.formatCurrency(Math.abs(a.grossProfit), {compact: true}) + ')' : calc.formatCurrency(a.grossProfit, {compact: true})}</div>
                      <div class="hub-field__hint" style="text-align:right;color:${color};">${sign}${calc.formatCurrency(mag, {compact: true})}</div>
                    </td>
                  `;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="hub-field__hint mt-2">
        Shown: scenario <strong>Y1 operating profit</strong> (revenue − total cost incl. start-up amortization; ties to Year 1 EBIT above) + change vs baseline. Green = better for the deal, red = worse. Base (Y1): ${calc.formatCurrency(((p1.revenue || 0) - (p1.totalCost || 0)), {compact: true})}. Hover any cell to see the underlying revenue / cost split.
      </div>
    </div>

  `;
}

/**
 * Render a single metric card. `passes` semantics:
 *   true  → green (pass against threshold)
 *   false → red   (fail against threshold)
 *   null  → neutral (display-only metric, no judgment applied)
 * `tooltip` (optional) explains the underlying math — shown on native hover
 * so finance reviewers can audit how the number was derived without leaving
 * the page.
 * Migrated to primitives kit (hub-kpi-tile base + .cm-metric-card mod).
 */
function renderMetricCard(label, value, passes, tooltip, cellKey) {
  const stateClass = passes === null ? 'is-neutral' : (passes ? 'is-pass' : 'is-fail');
  const titleAttr = tooltip ? ` title="${String(tooltip).replace(/"/g, '&quot;')}"` : '';
  // 2026-04-30 PM (item 4): clickable variant when caller passes cellKey.
  // Mirrors Phase 5.2 chrome-strip pattern; click delegation is global on
  // [data-cm-cell] in bindSectionEvents.
  if (cellKey) {
    const safeKey = String(cellKey).replace(/"/g, '&quot;');
    return `
      <button type="button" class="hub-kpi-tile cm-metric-card ${stateClass}" data-cm-cell="${safeKey}" data-cm-year="1" style="text-align:left;cursor:pointer;border:none;font:inherit;width:100%;"${titleAttr}>
        <div class="hub-kpi-tile__label">${label}</div>
        <div class="hub-kpi-tile__value">${value}</div>
      </button>
    `;
  }
  return `
    <div class="hub-kpi-tile cm-metric-card ${stateClass}"${titleAttr}>
      <div class="hub-kpi-tile__label">${label}</div>
      <div class="hub-kpi-tile__value">${value}</div>
    </div>
  `;
}

/** Render heuristics panel with 10 benchmark checks */
// ============================================================
// EVENT BINDING — generic data-field system
// ============================================================

function bindSectionEvents(section, container) {
  // Section-specific event delegation — wired BEFORE the generic data-field
  // binder so delegated handlers can run without collision. Shift Planning
  // uses data-sp-cell / data-sp-action and does not use data-field.
  // 2026-04-28 — internal phase stepper inside the Implementation section.
  if (section === 'implementation') {
    bindPhaseStepper(container.querySelector('#cm-impl-stepper'), (phase) => {
      activeImplPhase = phase;
      renderSection();
    });
  }

  // 2026-12-08 — merged Flow & Labor page (D shell).
  if (section === 'labor' && _useDShell()) _bindOpMergedEvents(container);

  // OFP v0.1 (2026-04-28) — click a node card → open detail panel.
  if (section === 'flow' || (section === 'labor' && _useDShell() && _opView === 'map')) {
    _bindOperationalFlowEvents(container);
    // v0.3a.6 — draw dotted same-path connectors. Try synchronously first
    // (DOM is in place after the innerHTML set above), then schedule a
    // setTimeout(0) AND a setTimeout(120) retry to cover the case where
    // initial getBoundingClientRect returns 0-width before layout settles.
    // (Earlier rAF-only scheduling was unreliable in this codebase —
    // some downstream code wraps rAF and the chain wasn't always firing.)
    const drawConnectors = () => {
      try { _renderOfpFlowConnectors(container); } catch (e) {}
    };
    drawConnectors();
    setTimeout(drawConnectors, 0);
    setTimeout(drawConnectors, 120);
    if (container._ofpResizeDetach) try { container._ofpResizeDetach(); } catch (_) {}
    const onResize = () => setTimeout(drawConnectors, 0);
    window.addEventListener('resize', onResize);
    container._ofpResizeDetach = () => window.removeEventListener('resize', onResize);
  }

  if (section === 'shiftPlanning') {
    shiftPlannerUi.bindShiftPlanningEvents(container, {
      model,
      toast: (msg) => { try { showToast(msg); } catch (_) {} },
      onModelChange: () => {
        _markCmDirty();
        if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
        refreshNavCompletion();
        renderSection();
      },
    });
    // 2026-04-22 IA reshuffle — Shift Structure fields (shiftsPerDay /
    // hoursPerShift / daysPerWeek / weeksPerYear / workweekPattern) now
    // live on the Shift Planner page as data-field inputs. Fall through
    // to the generic binder below (no `return`) so those inputs get wired.
  }

  // Generic input binding: data-field="path.to.field"
  //
  // Event selection:
  //   - <select> / checkbox inputs → 'change'
  //   - Opt-in: any field carrying `data-field-commit="change"` → 'change'
  //   - Everything else → 'input' (live-updates the model on every keystroke)
  //
  // Why the opt-in: for fields whose `setNestedValue → shouldRerender` path
  // triggers a full `renderSection()` (which re-builds the section's innerHTML
  // and destroys the in-progress input), the 'input' event steals focus on
  // every keystroke, so the user can never type a multi-digit number like
  // "10" — the first keystroke commits "1" and focus is lost. The Shift
  // Structure fields (shifts.shiftsPerDay / hoursPerShift / daysPerWeek /
  // weeksPerYear) are explicitly marked with data-field-commit="change" so
  // they commit on blur/Enter and the user can type a full value. (Brock
  // 2026-04-22: "Shift Structure tile doesn't appear to do anything.")
  // CM-IMPL-1 (2026-04-26) — direct scalar dot-path inputs that don't
  // also carry data-field (e.g., implementationTimeline.goLiveWeek).
  // Wired before the generic [data-field] binder so we don't double-bind.
  container.querySelectorAll('[data-field-direct]:not([data-field])').forEach(input => {
    const event = input.tagName === 'SELECT' ? 'change'
                : input.type === 'checkbox' ? 'change'
                : 'change';
    input.addEventListener(event, () => {
      const path = input.dataset.fieldDirect;
      const parts = path.split('.');
      const last = parts.pop();
      const parent = parts.reduce((o, k) => { o[k] = o[k] || {}; return o[k]; }, model);
      const v = (input.dataset.type === 'number') ? (parseFloat(input.value) || 0) : input.value;
      parent[last] = v;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      refreshNavCompletion();
    });
  });

  container.querySelectorAll('[data-field]').forEach(input => {
    const commit = input.dataset.fieldCommit;
    const event = input.tagName === 'SELECT' ? 'change'
                : input.type === 'checkbox' ? 'change'
                : commit === 'change' ? 'change'
                : 'input';
    input.addEventListener(event, (e) => {
      const field = input.dataset.field;
      const type = input.dataset.type;
      let val;
      if (type === 'checkbox' || input.type === 'checkbox') val = input.checked;
      else if (type === 'number') val = input.value === '' ? null : (parseFloat(input.value) || 0);
      // 2026-12-08: formatted money inputs ("65,000", "$22.00") strip to a number.
      else if (type === 'currency') val = String(input.value).trim() === '' ? null : (parseFloat(String(input.value).replace(/[^0-9.\-]/g, '')) || 0);
      else if (type === 'season-months') {
        // Phase 2b (2026-04-22): rented_mhe seasonal_months field. Parse the
        // comma-/whitespace-separated user input into an int[] 1-12. Invalid
        // entries silently dropped; empty → default [10,11,12]. Dedup + sort.
        const parsed = [];
        for (const tok of String(input.value || '').split(/[,\s]+/)) {
          if (!tok) continue;
          const n = Math.floor(Number(tok));
          if (Number.isFinite(n) && n >= 1 && n <= 12 && !parsed.includes(n)) parsed.push(n);
        }
        val = parsed.length ? parsed.sort((a, b) => a - b) : [10, 11, 12];
      }
      else val = input.value;

      // Handle direct scalar dot-path fields (data-field-direct="implementationTimeline.goLiveWeek")
      if (input.dataset.fieldDirect) {
        const path = input.dataset.fieldDirect;
        const parts = path.split('.');
        const last = parts.pop();
        const parent = parts.reduce((o, k) => { o[k] = o[k] || {}; return o[k]; }, model);
        parent[last] = (input.dataset.type === 'number') ? (parseFloat(input.value) || 0) : input.value;
        _markCmDirty();
        if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
        refreshNavCompletion();
        return;
      }
      // Handle array fields (data-array + data-idx). data-array supports
      // dot-paths (e.g. "shifts.positions") so macro-section catalogs can
      // live alongside top-level arrays like laborLines.
      if (input.dataset.array) {
        const arrPath = input.dataset.array;
        let arr;
        if (arrPath.includes('.')) {
          arr = arrPath.split('.').reduce((o, k) => (o ? o[k] : undefined), model);
        } else {
          arr = model[arrPath];
        }
        const idx = parseInt(input.dataset.idx);
        // Scalar-array override (data-field="_direct"): the array holds raw
        // values, not objects. Auto-create if absent and pad with null out
        // to the requested idx so later indices can fill in sparsely. Used
        // by Labor Factors → Year-Scheduled Wage Load (Brock 2026-04-21).
        if (input.dataset.field === '_direct') {
          if (!Array.isArray(arr)) {
            const parts = arrPath.split('.');
            const last = parts.pop();
            const parent = parts.length
              ? parts.reduce((o, k) => { o[k] = o[k] || {}; return o[k]; }, model)
              : model;
            parent[last] = [];
            arr = parent[last];
          }
          while (arr.length <= idx) arr.push(null);
          arr[idx] = (val === '' || val === null) ? null : val;
          _markCmDirty();
          if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
          refreshNavCompletion();
          return;
        }
        if (arr && arr[idx] !== undefined) {
          arr[idx][field] = val;
          // 2026-07-14 (Brock ruling): the position catalog is the wage
          // authority — pay/employment edits re-apply to EVERY line holding
          // the position (that's the point of deal-wide wage governance).
          // Legacy diverged lines also snap here: the detail pane warns
          // about divergence and offers Adopt before you ever edit the
          // catalog. Toast reports the blast radius.
          if (input.dataset.array === 'shifts.positions'
              && ['hourly_wage', 'annual_salary', 'employment_type', 'temp_markup_pct', 'is_salaried', 'benefit_load_pct'].includes(field)) {
            const pos = arr[idx];
            let touched = 0;
            for (const ln of (model.laborLines || []).concat(model.indirectLaborLines || [])) {
              if (ln.position_id === pos.id) { _applyPositionToLine(ln, pos); touched++; }
            }
            _markCmDirty();
            if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
            refreshNavCompletion();
            renderSection();
            if (touched > 0) { try { showToast(`${escapeHtml(pos.name || 'Position')} updated — re-applied to ${touched} labor line${touched === 1 ? '' : 's'}.`, 'success'); } catch (_) {} }
            return;
          }
          // Labor: recompute annual_hours + re-render so Hrs/Yr, FTE, Annual Cost, override badge refresh
          if (input.dataset.array === 'laborLines' && (field === 'volume' || field === 'base_uph')) {
            recomputeLineHours(arr[idx]);
            _markCmDirty();
            if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
            renderSection();
            return;
          }
          // Equipment: flipping acquisition_type (lease ↔ capital ↔ ti ↔ service)
          // auto-populates the appropriate cost field from the ref_equipment
          // catalog if the equipment_name matches, so the user doesn't see
          // a $0 cost after a flip. (Brock 2026-04-20: this is the "flip lease
          // to purchase and cost stays 0" bug from the catalog.)
          if (input.dataset.array === 'equipmentLines' && field === 'acquisition_type') {
            autoPopulateCostOnAcqTypeFlip(arr[idx], val).then((changed) => {
              _markCmDirty();
              if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
              // Always re-render so the cost input reflects the pulled value
              // and the $0 warning styling clears.
              renderSection();
            });
            return;
          }
          // Equipment: flipping line_type re-renders so the financing cells
          // switch between owned-mhe / rented-mhe / it-equipment / owned-
          // facility layouts (Phase 2b, 2026-04-22). Also resets seasonal_months
          // to [10,11,12] default when a line becomes rented_mhe for the first
          // time so the user sees sensible defaults.
          if (input.dataset.array === 'equipmentLines' && field === 'line_type') {
            if (val === 'rented_mhe' && !Array.isArray(arr[idx].seasonal_months)) {
              arr[idx].seasonal_months = [10, 11, 12];
            }
            if (val === 'it_equipment' && (arr[idx].acquisition_type || 'lease') !== 'capital') {
              // IT lines are always capital — flip the financing type to match
              arr[idx].acquisition_type = 'capital';
            }
            _markCmDirty();
            if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
            renderSection();
            return;
          }
          // Equipment: seasonal_months text input re-renders so the tooltip
          // refreshes with the human-readable month names.
          if (input.dataset.array === 'equipmentLines' && field === 'seasonal_months') {
            _markCmDirty();
            if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
            renderSection();
            return;
          }
          // Startup: flipping billing_type (capitalized ↔ as_incurred) changes
          // row styling + amort display + pass-through tag. Re-render the
          // Start-Up table so the affordances match.
          if (input.dataset.array === 'startupLines' && field === 'billing_type') {
            _markCmDirty();
            if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
            renderSection();
            return;
          }
        }
      } else {
        // C3 (2026-07-22): EXPLICIT CONFIRMED DETACH — choosing "— No linked
        // deal —" on a SAVED model that currently carries a linked deal is a
        // real detach, not a silent no-op. Since C1, _modelUpdatePayload
        // intentionally OMITS deal_deals_id when unlinked (a stale in-memory
        // model must never null a DM-side link), so the ordinary save path
        // can never persist this selection. Confirm, then persist through
        // the dedicated single-purpose api.detachModelFromDeal. Cancel
        // reverts the select to the prior deal — no writes. New models and
        // already-unlinked models fall through to the old no-op assignment
        // (no confirm spam).
        if (field === 'projectDetails.dealId' && !val
            && model?.id && model?.projectDetails?.dealId) {
          const prevDealId = model.projectDetails.dealId;
          const _deal = (savedDeals || []).find(d => String(d.id) === String(prevDealId));
          const _dealLabel = _deal
            ? _deal.deal_name + (_deal.client_name ? ` (${_deal.client_name})` : '')
            : 'its linked deal';
          (async () => {
            const ok = await showConfirm(
              `Detach this model from ${_dealLabel}? The deal keeps its other links; this model becomes stand-alone.`,
              { okLabel: 'Detach', danger: true });
            if (!ok) { input.value = prevDealId; return; } // revert — no writes
            try {
              await api.detachModelFromDeal(model.id);
              model.projectDetails.dealId = null;
              // The api also nulls site_id (a model off the deal can't keep
              // the deal's site) — mirror that in memory so the next save's
              // conditional site stamp doesn't resurrect the binding.
              if (model.projectDetails.siteId) model.projectDetails.siteId = null;
              const _sm = (savedModels || []).find(m => String(m.id) === String(model.id));
              if (_sm) _sm.deal_deals_id = null;
              showToast('Model detached — now stand-alone.', 'success');
              renderSection();
            } catch (err) {
              input.value = prevDealId; // revert on failure
              showToast('Detach failed: ' + (err?.message || err), 'error');
            }
          })();
          return; // persisted (or reverted) via the dedicated path — skip dirty/assign
        }
        // Dot-path assignment
        setNestedValue(model, field, val);
        // S7d (2026-07-28): the Phase 2.1 channels→legacy dual-write is
        // RETIRED. Every consumer reads channel accessors; legacy
        // volumeLines/orderProfile/seasonalityProfile persist inert on old
        // saves and hydrate through backfillChannelsFromLegacy only.
        // M1 (2026-04-21): recompute derived targetMargin whenever a component
        // margin field changes, so every downstream consumer (calc engine,
        // Pricing Schedule, validateModel, What-If) sees the updated total.
        if (field === 'financial.gaMargin' || field === 'financial.mgmtFeeMargin') {
          syncDerivedTargetMargin();
        }
      }

      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      // Benefit Load buckets: any edit should refresh the Total pill + the
      // underlying defaultBurdenPct the calc engine consumes. Re-render the
      // section so both update (cheap — Labor Factors is ~1 card + a table).
      if (input.dataset.recomputeBenefitLoad === 'true') {
        const lc = model.laborCosting || (model.laborCosting = {});
        lc.defaultBurdenPct = Math.round(calc.benefitLoadTotal(lc) * 100) / 100;
        refreshNavCompletion();
        renderSection();
        return;
      }
      // Refresh sidebar completion dots + group rollup so checkmarks update
      // live as the user fills fields — previously only updated on mount /
      // section navigation, so Order Profile / Financial / VAS / Start-Up /
      // Pricing Buckets never flipped green without navigating away first.
      refreshNavCompletion();
      // Re-render if the field affects calculated values
      if (shouldRerender(field)) renderSection();
    });
  });

  // MOST per-row template picker (data-most-select)
  // Position-catalog dropdown on Labor grid — picking a position pulls
  // wage / employment / markup from the catalog onto the line. Clearing
  // to "— Manual —" unlinks the position but leaves per-line rate intact.
  container.querySelectorAll('[data-whatif-position]').forEach(sel => {
    sel.addEventListener('change', () => {
      const idx = parseInt(sel.dataset.whatifPosition);
      const kind = sel.dataset.laborKind || 'direct';
      const posId = sel.value || null;
      const positions = (model.shifts && model.shifts.positions) || [];
      const target = kind === 'indirect' ? (model.indirectLaborLines || []) : (model.laborLines || []);
      const line = target[idx];
      if (!line) return;
      line.position_id = posId;
      if (posId) {
        const p = positions.find(pp => pp.id === posId);
        if (p) {
          _applyPositionToLine(line, p);
          // Use the position name as the activity name hint if line was empty
          if (!line.activity_name) line.activity_name = p.name;
        }
      }
      _markCmDirty();
      renderSection();
    });
  });

  // 2026-07-14 — Labor Factors deal-wide Workforce Strategy inputs write the
  // project's heuristic overrides (perm_mix_pct / temp_markup_pct): one
  // mechanism, two surfaces (this card + the Assumptions register). Empty
  // input = clear the override (fall back to market/house default).
  if (container.querySelector('[data-lf-heuristic]')) {
    if (heuristicsCatalog.length === 0 && !_heuristicsLoadInFlight) {
      _heuristicsLoadInFlight = true;
      ensureHeuristicsLoaded()
        .finally(() => { _heuristicsLoadInFlight = false; })
        .then(() => renderSection());
    }
    container.querySelectorAll('[data-lf-heuristic]').forEach(inp => {
      inp.addEventListener('change', async () => {
        const key = inp.dataset.lfHeuristic;
        const raw = inp.value;
        const merged = { ...heuristicOverrides };
        if (raw === '' || raw === null) delete merged[key];
        else {
          const v = Number(raw);
          if (!Number.isFinite(v)) { renderSection(); return; }
          merged[key] = Math.max(0, Math.min(100, v));
        }
        _heurEditEpoch++;
        heuristicOverrides = setHeuristicOverrides(merged);
        if (model?.id) {
          try { await api.saveHeuristicOverrides(model.id, heuristicOverrides); resetDirty(); }
          catch (err) { console.warn('[CM] saveHeuristicOverrides failed:', err); }
        } else {
          model.heuristicOverrides = heuristicOverrides;
          _markCmDirty();
        }
        renderSection();
      });
    });
  }

  container.querySelectorAll('[data-most-select]').forEach(sel => {
    sel.addEventListener('change', () => {
      const idx = parseInt(sel.dataset.idx);
      applyMostTemplate(idx, sel.value);
    });
  });

  // v2 Labor — click a master-detail item to select it (updates detail pane)
  // M5-Operation — same delegation drives the face's lines-table rows; under
  // the D shell the rail inspector follows the selection (dl:<idx> cell).
  container.querySelectorAll('[data-labor-select]').forEach(item => {
    item.addEventListener('click', (e) => {
      // Don't hijack clicks on inputs/buttons/selects inside the item
      if (e.target.closest('input, button, select, textarea')) return;
      const idx = parseInt(item.dataset.laborSelect, 10);
      if (!Number.isNaN(idx) && idx !== _selectedLaborIdx) {
        _selectedLaborIdx = idx;
        renderSection();
      }
      if (_useDShell() && !Number.isNaN(idx)) openProvenancePanel('dl:' + idx, 1);
    });
  });

  // M5-Operation — flow-area cards select the open area; inspector follows.
  container.querySelectorAll('[data-op-area]').forEach(card => {
    card.addEventListener('click', () => {
      const key = card.dataset.opArea;
      if (!key) return;
      if (key !== _opSelectedArea) {
        _opSelectedArea = key;
        renderSection();
      }
      if (_useDShell()) openProvenancePanel('oparea:' + key, 1);
    });
  });

  // v2 Labor — up/down arrow keys on the master pane cycle selection
  // (ignored when focus is inside an input/select/textarea so typing isn't hijacked)
  if (section === 'labor') {
    const masterBody = container.querySelector('.hub-master-detail__master-body');
    if (masterBody) {
      // Make focusable so it can receive keydown
      masterBody.setAttribute('tabindex', '0');
      masterBody.addEventListener('keydown', (e) => {
        if (e.target !== masterBody) return; // only when pane itself is focused
        const lines = model.laborLines || [];
        if (!lines.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          _selectedLaborIdx = Math.min(lines.length - 1, (_selectedLaborIdx ?? -1) + 1);
          renderSection();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          _selectedLaborIdx = Math.max(0, (_selectedLaborIdx ?? 0) - 1);
          renderSection();
        } else if (e.key === 'Home') {
          e.preventDefault();
          _selectedLaborIdx = 0;
          renderSection();
        } else if (e.key === 'End') {
          e.preventDefault();
          _selectedLaborIdx = lines.length - 1;
          renderSection();
        }
      });
    }
  }

  // Pricing Schedule — override-audit listeners (2026-04-21).
  // Every commit of an override rate or an override reason fires a
  // fire-and-forget audit-log write. The generic data-field binder above
  // mutates model state on each keystroke; we attach a parallel `change`
  // listener here that runs on blur/commit so we don't flood audit_log
  // with one row per keystroke.
  if (section === 'pricing' && model?.id) {
    // Capture the pre-edit shape for every input/select so the audit row
    // can diff against what the user started with on this render.
    /** @type {Map<HTMLElement, number|null>} */
    const rateBefore = new Map();
    /** @type {Map<HTMLElement, string|null>} */
    const reasonBefore = new Map();
    container.querySelectorAll('.cm-override-input').forEach(input => {
      const idx = parseInt(input.dataset.idx);
      const bucket = (model.pricingBuckets || [])[idx];
      if (!bucket) return;
      const before = (input.defaultValue === '' || input.defaultValue == null)
        ? null
        : parseFloat(input.defaultValue);
      rateBefore.set(input, Number.isFinite(before) ? before : null);
    });
    container.querySelectorAll('.cm-override-reason-select').forEach(sel => {
      const idx = parseInt(sel.dataset.idx);
      const bucket = (model.pricingBuckets || [])[idx];
      if (!bucket) return;
      reasonBefore.set(sel, bucket.overrideReason || null);
    });
    container.querySelectorAll('.cm-override-input').forEach(input => {
      // 2026-04-21 PM (UX nit #3): maintain rateExplicitOverride flag on every
      // keystroke. Any non-blank value — including "0" — flags the bucket as
      // explicitly-overridden. A blank input clears the flag. Runs on 'input'
      // (per keystroke) so the flag is live before the change-fire audit write.
      input.addEventListener('input', () => {
        const idx = parseInt(input.dataset.idx);
        const bucket = (model.pricingBuckets || [])[idx];
        if (!bucket) return;
        bucket.rateExplicitOverride = input.value.trim() !== '';
      });
      input.addEventListener('change', () => {
        const idx = parseInt(input.dataset.idx);
        const bucket = (model.pricingBuckets || [])[idx];
        if (!bucket) return;
        const before = rateBefore.get(input);
        const after  = input.value === '' ? null : parseFloat(input.value);
        const afterN = Number.isFinite(after) ? after : null;
        const beforeN = before == null ? null : Number(before);
        if (beforeN === afterN) return; // no effective change
        const eb = (_pricingAuditSnapshot?.enriched || []).find(e => e.id === bucket.id);
        writeOverrideAuditEvent({
          action: 'price-override',
          bucket,
          oldRate: beforeN,
          newRate: afterN,
          recommendedRate: eb ? Number(eb.recommendedRate) || 0 : null,
          oldReason: bucket.overrideReason || null,
          newReason: bucket.overrideReason || null,
        });
        // Refresh the Pricing Schedule so the Variance column, OVERRIDE chip,
        // Reset button, M3 banner, and Override Implications tiles all reflect
        // the committed value live (the generic input handler doesn't re-render
        // because shouldRerender('rate') is false, for good reason — every
        // keystroke re-rendering the whole section would be janky).
        renderSection();
      });
    });
    container.querySelectorAll('.cm-override-reason-select').forEach(sel => {
      sel.addEventListener('change', () => {
        const idx = parseInt(sel.dataset.idx);
        const bucket = (model.pricingBuckets || [])[idx];
        if (!bucket) return;
        const before = reasonBefore.get(sel);
        const after  = sel.value || null;
        if (before === after) return;
        const eb = (_pricingAuditSnapshot?.enriched || []).find(e => e.id === bucket.id);
        writeOverrideAuditEvent({
          action: 'price-override-reason',
          bucket,
          oldRate: Number(bucket.rate) || null,
          newRate: Number(bucket.rate) || null,
          recommendedRate: eb ? Number(eb.recommendedRate) || 0 : null,
          oldReason: before,
          newReason: after,
        });
        // Re-render so the override-reason chip on the row reflects the new
        // reason immediately (chip rendering is driven by bucket.overrideReason).
        renderSection();
      });
    });
    // M3-banner "see Summary → Financial Metrics" link — jumps cleanly to
    // the Y1-basis margin view so finance reviewers can reconcile the two
    // denominators without hunting through the sidebar.
    container.querySelectorAll('[data-cm-nav]').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const key = a.dataset.cmNav;
        if (key) navigateSection(key);
      });
    });
  }

  // Direct-labor Volume source picker — S7d: channel-key sources.
  // Copy-at-selection (Brock ruling): picking copies the resolved figure
  // into line.volume; later channel edits surface as drift chips only.
  container.querySelectorAll('[data-labor-volume-source]').forEach(sel => {
    sel.addEventListener('change', () => {
      const idx = parseInt(sel.dataset.idx);
      const line = (model.laborLines || [])[idx];
      if (!line) return;
      const val = sel.value;
      if (val === 'custom' || val === '') {
        line.volume_source = null; // user wants manual value
      } else {
        if (!Array.isArray(model.channels) || model.channels.length === 0) api.backfillChannelsFromLegacy(model);
        const [channelKey, figure] = val.split('|');
        const src = { channelKey, figure };
        const resolved = channelCalc.resolveVolumeSource(model, src);
        if (resolved) {
          line.volume_source = src;
          line.volume = Math.round(resolved.value) || 0;
          recomputeLineHours(line);
        }
      }
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
    });
  });

  // Action buttons
  container.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      const idx = parseInt(btn.dataset.idx);
      // Template-detail viewer needs the template id, not just the row idx
      if (action === 'view-most-template') {
        openMostTemplateDetail(btn.dataset.templateId);
        return;
      }
      handleAction(action, idx, btn);
    });
  });

  // Phase 2.2 — keyboard shortcuts on the inline override input.
  // Enter saves, Esc cancels. Wired here because the input renders inside
  // the table and needs a per-render rebind.
  container.querySelectorAll('input.cm-vol-override-input').forEach(input => {
    input.addEventListener('keydown', (e) => {
      const key = input.dataset.volOverrideKey;
      if (!key) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        const saveBtn = input.closest('tr')?.querySelector('button[data-action="vol-override-save"]');
        saveBtn?.click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        _volEditingOverrideKey = null;
        renderSection();
      }
    });
    // Auto-focus + select for fast keyboard editing
    setTimeout(() => { try { input.focus(); input.select(); } catch (_) {} }, 0);
  });

  // S7b (2026-07-28): legacy Volumes star-button binding DELETED — the
  // channels page replaced that table; no render site emits .cm-star-btn
  // (grep-verified). WSC-pull seeding still sets isOutboundPrimary directly.

  // Phase 4b: per-row labor seasonality editor (monthly OT/absence)
  container.querySelectorAll('[data-cm-action="edit-labor-seasonality"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.idx);
      openLaborSeasonalityModal(idx);
    });
  });

  // Brock 2026-04-22 PM — project-level Seasonality Profile editor
  // (new card in Volumes & Profile). Preset dropdown applies a canned
  // monthly_shares pattern; per-month inputs mutate the array and flip
  // preset to 'custom' so the user sees their hand-edits aren't reverted.
  // Phase 2.4 — channel mix mode + allocations
  function _recomputeChannelPrimariesFromMix() {
    const mix = model.channelMix;
    if (!mix || mix.mode !== 'byMix' || !Number.isFinite(Number(mix.totalVolume))) return;
    const totalUom = mix.totalUom || 'units';
    const allocs = Array.isArray(mix.allocations) ? mix.allocations : [];
    (model.channels || []).forEach(c => {
      if (!c || !c.primary) return;
      if (c.primary.activity === 'returns') return; // reverse channels auto-derive separately (Phase 2.5)
      const allocPct = (allocs.find(a => a.channelKey === c.key) || {}).pct;
      if (!Number.isFinite(Number(allocPct))) return;
      const allocFraction = Number(allocPct) / 100;
      const tgtUomCount = Number(mix.totalVolume) * allocFraction;
      // Convert from totalUom into the channel's primary UOM via channelCalc.convertUom
      const channelUom = c.primary.uom || 'units';
      c.primary.value = Math.round(channelCalc.convertUom(tgtUomCount, totalUom, channelUom, c.conversions) || 0);
    });
    // S7d: dual-write retired — channels are the sole volumes store.
  }

  container.querySelectorAll('[data-cm-action="vol-mix-mode"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (!mode || mode === (model.channelMix?.mode || 'byVolume')) return;
      if (!model.channelMix) model.channelMix = { mode: 'byVolume' };
      // Switching to byMix: snapshot the current state into channelMix.
      if (mode === 'byMix') {
        const mixSnap = channelCalc.getChannelMix(model);
        const grandUnits = mixSnap.reduce((s, m) => s + (m.annualUnits || 0), 0);
        model.channelMix.mode = 'byMix';
        model.channelMix.totalVolume = Math.round(grandUnits);
        model.channelMix.totalUom = 'units';
        model.channelMix.allocations = mixSnap.map(m => ({ channelKey: m.channelKey, pct: Number(m.pct.toFixed(2)) }));
      } else {
        model.channelMix.mode = 'byVolume';
      }
      _markCmDirty();
      renderSection();
    });
  });

  container.querySelectorAll('[data-cm-action="vol-mix-total-edit"]').forEach(inp => {
    inp.addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!Number.isFinite(v) || v < 0) return;
      if (!model.channelMix) model.channelMix = { mode: 'byMix' };
      model.channelMix.totalVolume = v;
      _recomputeChannelPrimariesFromMix();
      _markCmDirty();
      renderSection();
    });
  });

  container.querySelectorAll('[data-cm-action="vol-mix-uom-edit"]').forEach(sel => {
    sel.addEventListener('change', (e) => {
      if (!model.channelMix) model.channelMix = { mode: 'byMix' };
      model.channelMix.totalUom = e.target.value;
      _recomputeChannelPrimariesFromMix();
      _markCmDirty();
      renderSection();
    });
  });

  container.querySelectorAll('[data-cm-action="vol-reverse-override"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.channelKey;
      const ch = (model.channels || []).find(c => c.key === key);
      if (!ch || !ch.primary) return;
      ch.primary.autoDerived = false;
      _markCmDirty();
      renderSection();
      showToast(`Reverse channel "${ch.name}" — manual entry mode`, 'info');
    });
  });

  container.querySelectorAll('[data-cm-action="vol-reverse-reset"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.channelKey;
      const ch = (model.channels || []).find(c => c.key === key);
      if (!ch || !ch.primary) return;
      ch.primary.autoDerived = true;
      // Recomputation happens at next render
      _markCmDirty();
      renderSection();
      showToast(`Reverse channel "${ch.name}" — auto-derived from outbound × returns%`, 'success');
    });
  });

  // S7 (2026-07-28) — proportional normalize for drifted allocations.
  container.querySelectorAll('[data-cm-action="vol-mix-normalize"]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!model.channelMix || !Array.isArray(model.channelMix.allocations)) return;
      model.channelMix.allocations = channelCalc.normalizeMixAllocations(model.channelMix.allocations);
      _recomputeChannelPrimariesFromMix();
      _markCmDirty();
      renderSection();
      showToast('Allocations normalized to 100%', 'success');
    });
  });

  container.querySelectorAll('[data-cm-action="vol-mix-pct-edit"]').forEach(inp => {
    inp.addEventListener('change', (e) => {
      const key = e.target.dataset.key;
      const pct = parseFloat(e.target.value);
      if (!key || !Number.isFinite(pct) || pct < 0 || pct > 100) return;
      if (!model.channelMix) model.channelMix = { mode: 'byMix', totalVolume: 0, totalUom: 'units', allocations: [] };
      if (!Array.isArray(model.channelMix.allocations)) model.channelMix.allocations = [];
      const existing = model.channelMix.allocations.find(a => a.channelKey === key);
      if (existing) existing.pct = pct;
      else model.channelMix.allocations.push({ channelKey: key, pct });
      _recomputeChannelPrimariesFromMix();
      _markCmDirty();
      renderSection();
    });
  });

  container.querySelectorAll('[data-cm-action="seasonality-preset-change"]').forEach(sel => {
    sel.addEventListener('change', (e) => {
      const name = e.target.value;
      if (name === 'custom') return; // don't auto-apply anything when user picks custom
      const preset = SEASONALITY_PRESETS[name] || SEASONALITY_PRESETS.flat;
      // Phase 2.3: write to active channel (resolved from _activeChannelKey).
      if (!Array.isArray(model.channels) || model.channels.length === 0) api.backfillChannelsFromLegacy(model);
      const activeIdx = Math.max(0, model.channels.findIndex(c => c.key === _activeChannelKey));
      model.channels[activeIdx].seasonality = { preset: name, monthly_shares: preset.slice() };
      _markCmDirty();
      renderSection();
      showToast(`Applied "${SEASONALITY_PRESET_LABELS[name]}" profile`, 'success');
    });
  });
  container.querySelectorAll('[data-cm-action="seasonality-month"]').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.idx);
      if (!(idx >= 0 && idx < 12)) return;
      // Phase 2.3: read which channel this seasonality input belongs to.
      const chIdx = parseInt(e.target.dataset.channelIdx) || 0;
      if (!Array.isArray(model.channels) || !model.channels[chIdx]) api.backfillChannelsFromLegacy(model);
      const targetCh = model.channels[chIdx] || model.channels[0];
      const chSeason = targetCh.seasonality || (targetCh.seasonality = { preset: 'flat', monthly_shares: new Array(12).fill(1/12) });
      if (!Array.isArray(chSeason.monthly_shares) || chSeason.monthly_shares.length !== 12) {
        chSeason.monthly_shares = new Array(12).fill(1/12);
      }
      const pct = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
      chSeason.monthly_shares[idx] = pct / 100;
      // Hand-edit flips preset to 'custom' so future preset changes don't
      // silently clobber the user's tweaks.
      chSeason.preset = 'custom';
      // S7d: dual-write retired — no legacy mirror.
      _markCmDirty();
      // Debounced re-render so sum/peak summary updates without losing focus
      clearTimeout(_seasonalityRerenderTimer);
      _seasonalityRerenderTimer = setTimeout(() => renderSection(), 400);
    });
  });

  // Phase 5a: scenario xlsx export (on Summary)
  container.querySelector('[data-cm-action="export-scenario-xlsx"]')?.addEventListener('click', () => {
    exportScenarioToXlsx();
  });
  // CM-SCN-1: cross-section entry-point for Compare Scenarios on the Summary header.
  container.querySelector('[data-cm-action="summary-compare-scenarios"]')?.addEventListener('click', () => {
    if (!Array.isArray(dealScenarios) || dealScenarios.length < 2) {
      showToast('Need at least 2 scenarios on this deal to compare. Spawn a child from the Scenarios section first.', 'warning');
      return;
    }
    openCompareModal();
  });
  // CM-SET-2 — Seed default reference data into Supabase. Idempotent upsert
  // path: the api layer skips rows that already exist (matched by natural keys).
  container.querySelector('[data-cm-action="seed-default-refdata"]')?.addEventListener('click', async () => {
    if (!(await showConfirm('Seed default reference data into Supabase? Existing rows are kept; only missing rows are inserted.', { okLabel: 'Seed' }))) return;
    showToast('Seeding reference data — this may take a few seconds…', 'info');
    try {
      const result = await api.seedDefaultRefData();
      showToast(`Seeded: ${result.marketsAdded} markets, ${result.laborRatesAdded} labor rates, ${result.equipmentAdded} catalog items, ${result.facilityRatesAdded} facility rates, ${result.overheadRatesAdded} overhead rows.`, 'success');
      // Re-fetch + re-render so counts update.
      const rd = await api.loadAllRefData();
      refData = setRefData({ ...rd, periods: refData.periods || [] });
      renderSection();
    } catch (err) {
      console.warn('[CM-SET-2] seedDefaultRefData failed:', err);
      showToast('Seed failed — see console for details.', 'error');
    }
  });
  // CM-PRC-3: focused Pricing comparison entry-point on the Pricing Schedule header.
  // Opens the same compare modal but pre-flags the pricing-buckets section so
  // the user lands directly in the rate-card view without scrolling past KPIs.
  container.querySelector('[data-cm-action="pricing-compare-scenarios"]')?.addEventListener('click', () => {
    if (!Array.isArray(dealScenarios) || dealScenarios.length < 2) {
      showToast('Need at least 2 scenarios on this deal to compare pricing. Spawn a child scenario first.', 'warning');
      return;
    }
    openCompareModal({ focus: 'pricing' });
  });

  // I-01: Summary "Fix in Pricing" shortcut
  container.querySelector('[data-cm-action="go-pricing"]')?.addEventListener('click', () => {
    navigateSection('pricing');
  });

  // --------------------------------------------------------------
  // Phase 5b: What-If Studio event wiring
  // --------------------------------------------------------------
  if (section === 'whatif') {
    const applySliderUpdate = (key, raw) => {
      const v = raw === '' ? '' : Number(raw);
      whatIfTransient = setWhatIfTransient({ ...whatIfTransient, [key]: v });
      // Mirror the slider and the number input together
      const slider = container.querySelector(`[data-whatif-slider="${key}"]`);
      const number = container.querySelector(`[data-whatif-number="${key}"]`);
      if (slider && String(slider.value) !== String(raw)) slider.value = raw;
      if (number && String(number.value) !== String(raw)) number.value = raw;
      // Debounce the full re-render (recompute is cheap but avoid churn on drag)
      if (_whatIfDebounce) clearTimeout(_whatIfDebounce);
      _whatIfDebounce = setTimeout(() => { _whatIfDebounce = null; renderSection(); }, 120);
    };

    container.querySelectorAll('[data-whatif-slider]').forEach(inp => {
      // input event fires during drag; change fires on release
      inp.addEventListener('change', () => applySliderUpdate(inp.dataset.whatifSlider, inp.value));
      // Mirror the number input DURING drag for responsiveness
      inp.addEventListener('input', () => {
        const key = inp.dataset.whatifSlider;
        const number = container.querySelector(`[data-whatif-number="${key}"]`);
        if (number) number.value = inp.value;
      });
    });
    container.querySelectorAll('[data-whatif-number]').forEach(inp => {
      inp.addEventListener('change', () => applySliderUpdate(inp.dataset.whatifNumber, inp.value));
    });

    container.querySelectorAll('[data-whatif-metric]').forEach(btn => {
      btn.addEventListener('click', () => {
        window._whatIfChartMetric = btn.dataset.whatifMetric;
        renderSection();
      });
    });

    container.querySelector('[data-cm-action="whatif-reset"]')?.addEventListener('click', async () => {
      const ok = await showConfirm('Reset all What-If sliders?\n\nThis discards the transient overlay and returns to your persisted assumptions.', { okLabel: 'Reset' });
      if (!ok) return;
      whatIfTransient = setWhatIfTransient({});
      renderSection();
    });

    container.querySelector('[data-cm-action="whatif-apply"]')?.addEventListener('click', async () => {
      const keys = Object.keys(whatIfTransient).filter(k => whatIfTransient[k] !== '' && whatIfTransient[k] !== undefined);
      if (keys.length === 0) return;
      const msg = `Commit ${keys.length} What-If slider value${keys.length === 1 ? '' : 's'} as scenario overrides?\n\n` +
                  keys.map(k => `  • ${k} → ${whatIfTransient[k]}`).join('\n') +
                  `\n\nThis writes to heuristic_overrides on the project and affects every subsequent calc.`;
      const ok = await showConfirm(msg, { okLabel: 'Apply overrides' });
      if (!ok) return;
      // Merge transient into persistent overrides
      const merged = { ...heuristicOverrides };
      for (const k of keys) merged[k] = whatIfTransient[k];
      heuristicOverrides = setHeuristicOverrides(merged);
      if (model?.id) {
        try { await api.saveHeuristicOverrides(model.id, heuristicOverrides); }
        catch (err) { showToast('Save failed: ' + (err?.message || err), 'error'); return; }
      } else {
        model.heuristicOverrides = heuristicOverrides;
      }
      whatIfTransient = setWhatIfTransient({});
      showToast(`Applied ${keys.length} override${keys.length === 1 ? '' : 's'}`, 'success');
      renderSection();
    });
  }

  // Phase 4c/d: fire-and-forget market-profile load on Summary/Timeline open
  if (section === 'summary' || section === 'timeline') {
    ensureMarketLaborProfileLoaded().then(fresh => {
      // Only re-render on a truly fresh fetch to avoid an infinite loop.
      if (fresh) renderSection();
    });
  }

  // CM-PROV-1 — Click delegation now lives on rootEl in wireEditorEvents()
  // so it survives renderShell()/renderCurrentView() passes. Here we only
  // refresh the panel state on each Summary render (so active-cell outline
  // re-applies after innerHTML replacement) and close the panel when the
  // user navigates away from Summary.
  if (_useDShell()) {
    // M4 — the rail inspector follows the user across sections (rail rows
    // are clickable everywhere), so section navigation refreshes it instead
    // of force-closing. Classic keeps the Summary-scoped behavior.
    refreshProvenancePanel();
  } else if (section === 'summary') {
    refreshProvenancePanel();
  } else if (_activeProvCell) {
    closeProvenancePanel();
  }

  // --------------------------------------------------------------
  // Phase 3: Assumptions section event wiring
  // --------------------------------------------------------------
  if (section === 'assumptions') {
    // First-open: lazy-load catalog + overrides, then re-render.
    // Guarded against re-entry so the post-load renderSection can't
    // trigger another load if the catalog happens to still be empty
    // (API error, no rows, etc.).
    if (heuristicsCatalog.length === 0 && !_heuristicsLoadInFlight) {
      _heuristicsLoadInFlight = true;
      ensureHeuristicsLoaded()
        .finally(() => { _heuristicsLoadInFlight = false; })
        .then(() => renderSection());
    }
    // Heuristic value input → merge into overrides jsonb
    container.querySelectorAll('[data-heuristic-input]').forEach(inp => {
      const evt = inp.tagName === 'SELECT' ? 'change' : 'change';
      inp.addEventListener(evt, async (e) => {
        const key = inp.dataset.heuristicInput;
        const raw = inp.value;
        const def = heuristicsCatalog.find(h => h.key === key);
        if (!def) return;
        const issue = scenarios.validateHeuristic(def, raw);
        if (issue) { console.warn('[CM] heuristic validation:', issue); return; }
        const value = def.data_type === 'enum' ? raw : (raw === '' ? null : Number(raw));
        const merged = { ...heuristicOverrides };
        if (value === null || value === undefined || value === '') delete merged[key];
        else merged[key] = value;
        _heurEditEpoch++;
        heuristicOverrides = setHeuristicOverrides(merged);
        // Persist if we have a saved project
        if (model?.id) {
          try {
            await api.saveHeuristicOverrides(model.id, heuristicOverrides);
            resetDirty();
          } catch (err) {
            console.warn('[CM] saveHeuristicOverrides failed:', err);
          }
        } else {
          model.heuristicOverrides = heuristicOverrides;
          _markCmDirty();
        }
        renderSection();
      });
    });
    // Reset-per-row + reset-all
    container.querySelectorAll('[data-cm-action="reset-heuristic"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.heuristicKey;
        const merged = { ...heuristicOverrides };
        delete merged[key];
        _heurEditEpoch++;
        heuristicOverrides = setHeuristicOverrides(merged);
        if (model?.id) {
          try { await api.saveHeuristicOverrides(model.id, heuristicOverrides); } catch (_) {}
        } else {
          model.heuristicOverrides = heuristicOverrides;
        }
        renderSection();
      });
    });
    container.querySelector('[data-cm-action="reset-all-heuristics"]')?.addEventListener('click', async () => {
      const ok = await showConfirm('Reset all heuristics on this scenario to standard defaults?', { okLabel: 'Reset' });
      if (!ok) return;
      _heurEditEpoch++;
      heuristicOverrides = setHeuristicOverrides({});
      if (model?.id) {
        try { await api.saveHeuristicOverrides(model.id, heuristicOverrides); } catch (_) {}
      } else {
        model.heuristicOverrides = heuristicOverrides;
      }
      renderSection();
    });

    // 2026-07-14 (Brock feature): per-deal edits to the pinned house-
    // assumptions (corporate governance) table. Commit-on-change (blur/
    // enter) — same pattern as the heuristics inputs, avoids the focus-
    // loss re-render class. Badged seed rows' Yr-1 edits sync the matching
    // engine escalation input so the display matches the mechanism.
    container.querySelectorAll('[data-house-input]').forEach(inp => {
      inp.addEventListener('change', () => {
        const rowKey = inp.dataset.houseRow;
        const yr = Number(inp.dataset.houseYear);
        const rows = model.houseAssumptions?.rows || [];
        const row = rows.find(r => `${r.scope}|${r.scope_key || ''}|${r.metric}` === rowKey);
        if (!row || !(yr >= 1 && yr <= 5)) return;
        const v = inp.value === '' ? 0 : Number(inp.value);
        if (!Number.isFinite(v)) { renderSection(); return; }
        if (Number(row[`year_${yr}_pct`]) === v) return;
        row[`year_${yr}_pct`] = v;
        let synced = null;
        if (yr === 1) {
          const SEED_TARGETS = {
            'labor_category|hourly|wage': ['laborEscalation', 'Labor Escalation'],
            'global||capex': ['annualEscalation', 'Cost Escalation'],
            'equipment_category|Facility|capex': ['facilityEscalation', 'Facility Escalation'],
            'equipment_category|MHE|capex': ['equipmentEscalation', 'Equipment Escalation'],
          };
          const t = SEED_TARGETS[rowKey];
          if (t) {
            model.financial = model.financial || {};
            model.financial[t[0]] = v;
            synced = t[1];
          }
        }
        _markCmDirty();
        renderSection();
        showToast(synced
          ? `Pinned guidance updated — ${synced} synced to ${v}%`
          : 'Pinned guidance updated (deal-specific, reference only)', 'success');
      });
    });

    // --------------------------------------------------------------
    // Phase 6: Planning Ratios event wiring (ref_planning_ratios)
    // --------------------------------------------------------------
    if (isPlanningRatiosFlagOn()) {
      // Lazy-load once; then re-render so the catalog is visible.
      if (planningRatiosCatalog.length === 0 && !_planningRatiosLoadInFlight) {
        ensurePlanningRatiosLoaded().then(() => renderSection());
      }
      // Toggle category expand/collapse
      container.querySelectorAll('[data-pr-toggle-category]').forEach(btn => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.prToggleCategory;
          _planningRatioOpenCategory = (_planningRatioOpenCategory === code) ? null : code;
          renderSection();
        });
      });
      // Planning-ratio value override
      container.querySelectorAll('[data-pr-input]').forEach(inp => {
        inp.addEventListener('change', async () => {
          const code = inp.dataset.prInput;
          const raw = inp.value;
          const merged = { ...planningRatioOverrides };
          if (raw === '' || raw === null || raw === undefined) {
            delete merged[code];
          } else {
            const n = Number(raw);
            if (!Number.isFinite(n)) return;
            merged[code] = { value: n, updated_at: new Date().toISOString() };
          }
          planningRatioOverrides = merged;
          if (model?.id) {
            try {
              await api.savePlanningRatioOverrides(model.id, planningRatioOverrides);
              resetDirty();
            } catch (err) {
              console.warn('[CM] savePlanningRatioOverrides failed:', err);
            }
          } else {
            model.planningRatioOverrides = planningRatioOverrides;
            _markCmDirty();
          }
          renderSection();
        });
      });
      // Reset single planning ratio
      container.querySelectorAll('[data-cm-action="reset-planning-ratio"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const code = btn.dataset.prCode;
          const merged = { ...planningRatioOverrides };
          delete merged[code];
          planningRatioOverrides = merged;
          if (model?.id) {
            try { await api.savePlanningRatioOverrides(model.id, planningRatioOverrides); } catch (_) {}
          } else {
            model.planningRatioOverrides = planningRatioOverrides;
          }
          renderSection();
        });
      });
      // 2026-04-21 PM — Mark-reviewed: stamp reviewed_at on a single ratio's
      // override payload so the stale chip goes green on this project only.
      container.querySelectorAll('[data-cm-action="mark-ratio-reviewed"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const code = btn.dataset.prCode;
          if (!code) return;
          planningRatioOverrides = planningRatios.markRatioReviewed(planningRatioOverrides, code);
          if (model?.id) {
            try { await api.savePlanningRatioOverrides(model.id, planningRatioOverrides); } catch (_) {}
          } else {
            model.planningRatioOverrides = planningRatioOverrides;
          }
          renderSection();
        });
      });
      // Bulk: mark every unreviewed-stale ratio as reviewed at once. Useful
      // when the analyst has done a pass through the numbers and wants the
      // audit banner to go quiet.
      container.querySelector('[data-cm-action="mark-all-stale-reviewed"]')?.addEventListener('click', async () => {
        const stale = (planningRatiosCatalog || []).filter(r =>
          planningRatios.isStaleForProject(r, planningRatioOverrides));
        if (stale.length === 0) return;
        const ok = await showConfirm(
          `Mark all ${stale.length} stale rule${stale.length === 1 ? '' : 's'} as reviewed for this project?\n\nThis does NOT change any values — it just clears the "needs refresh" chip on rows where you've audited the pre-2022 source. Each project tracks its own review state.`,
          { okLabel: 'Mark All Reviewed', danger: false }
        );
        if (!ok) return;
        let next = planningRatioOverrides;
        for (const r of stale) next = planningRatios.markRatioReviewed(next, r.ratio_code);
        planningRatioOverrides = next;
        if (model?.id) {
          try { await api.savePlanningRatioOverrides(model.id, planningRatioOverrides); } catch (_) {}
        } else {
          model.planningRatioOverrides = planningRatioOverrides;
        }
        showToast(`${stale.length} rule${stale.length === 1 ? '' : 's'} marked reviewed`, 'success');
        renderSection();
      });
      // Bulk: expand every category that contains a stale rule. UI-only —
      // just for navigation. Doesn't mutate overrides.
      container.querySelector('[data-cm-action="expand-all-stale-categories"]')?.addEventListener('click', () => {
        const categoriesWithStale = new Set();
        for (const r of planningRatiosCatalog || []) {
          if (planningRatios.isStaleForProject(r, planningRatioOverrides)) {
            categoriesWithStale.add(r.category_code);
          }
        }
        // UI state only supports ONE open category at a time (accordion-style).
        // Open the first stale category; the user can click through the others.
        if (categoriesWithStale.size > 0) {
          _planningRatioOpenCategory = Array.from(categoriesWithStale)[0];
          renderSection();
          showToast(`Expanded "${_planningRatioOpenCategory}". ${categoriesWithStale.size - 1} more categor${categoriesWithStale.size - 1 === 1 ? 'y' : 'ies'} have stale rows.`, 'info');
        }
      });
    }
  }

  // --------------------------------------------------------------
  // Phase 3: Scenarios section event wiring
  // --------------------------------------------------------------
  if (section === 'scenarios') {
    // Lazy-load once per section open. The previous implementation
    // checked (!currentScenario && dealScenarios.length === 0) and
    // triggered the loader on every render — which looped forever when
    // the project genuinely has no scenario record (load returns empty,
    // condition is still true, re-renders, re-fires load, ...).
    if (!_scenariosLoadedOnce && !_scenariosLoadInFlight) {
      _scenariosLoadInFlight = true;
      ensureScenariosLoaded()
        .finally(() => {
          _scenariosLoadInFlight = false;
          _scenariosLoadedOnce = true;
        })
        .then(() => renderSection());
    }
    // Field edits on current scenario
    container.querySelectorAll('[data-scenario-field]').forEach(inp => {
      inp.addEventListener('change', async () => {
        const field = inp.dataset.scenarioField;
        if (!currentScenario) return;
        const patch = { id: currentScenario.id };
        if (field === 'label') patch.scenario_label = inp.value;
        if (field === 'description') patch.scenario_description = inp.value;
        try {
          currentScenario = setCurrentScenario(await api.saveScenario(patch));
          await ensureScenariosLoaded();
          renderSection();
        } catch (err) { console.warn('[CM] save scenario field failed:', err); }
      });
    });

    const act = (name) => container.querySelector(`[data-cm-action="${name}"]`);

    act('scenario-save-header')?.addEventListener('click', () => {
      // Field changes auto-save on blur; this button is just a reassurance
      showToast('Scenario fields auto-save on change', 'success');
    });

    act('scenario-to-review')?.addEventListener('click', async () => {
      if (!currentScenario) return;
      currentScenario = setCurrentScenario(await api.saveScenario({ id: currentScenario.id, status: 'review' }));
      renderSection();
    });
    act('scenario-to-draft')?.addEventListener('click', async () => {
      if (!currentScenario) return;
      currentScenario = setCurrentScenario(await api.saveScenario({ id: currentScenario.id, status: 'draft' }));
      renderSection();
    });
    act('scenario-archive')?.addEventListener('click', async () => {
      if (!currentScenario) return;
      const ok = await showConfirm('Archive this scenario?\n\nSnapshots are preserved; status moves to "archived".',
        { okLabel: 'Archive', danger: true });
      if (!ok) return;
      currentScenario = setCurrentScenario(await api.archiveScenario(currentScenario.id));
      showToast('Scenario archived', 'success');
      renderSection();
    });
    act('scenario-approve')?.addEventListener('click', async () => {
      if (!currentScenario) return;
      const ok = await showConfirm(
        'Approve this scenario?\n\nAll active rate cards (labor, facility, utility, overhead, equipment) and the heuristics catalog will be frozen as snapshots. You will no longer be able to edit this scenario — further changes will spawn a child scenario.',
        { okLabel: 'Approve + Freeze', danger: false }
      );
      if (!ok) return;
      // 2026-04-30 PM (PL1): flush in-memory model edits to DB BEFORE
      // freezing the snapshot. Without this, unsaved edits stay in memory
      // and a post-Approve reload silently loses them. The approval row
      // itself goes to cost_model_scenarios via the RPC; project_data
      // only persists via handleSave().
      if (!(await handleSave())) {
        showToast('Approve cancelled — save failed. Fix the error and retry.', 'warning');
        return;
      }
      try {
        const email = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ies_user_email') : null);
        const result = await api.approveScenarioRpc(currentScenario.id, email);
        // Write a revision row via the client so the log captures this event
        try {
          const prev = await api.getLatestRevisionNumber(currentScenario.id);
          const row = scenarios.buildRevisionRow(
            currentScenario.id, prev, email,
            `Approved — ${result?.snap_labor || 0} labor + ${result?.snap_facility || 0} facility + ${result?.snap_heuristics || 0} heuristic snapshots frozen`,
            { overrides: heuristicOverrides },
            { snap_counts: result }
          );
          await api.writeRevision(row);
        } catch (revErr) { console.warn('[CM] writeRevision on approve failed:', revErr); }
        await ensureScenariosLoaded();
        renderSection();
      } catch (err) {
        console.error('[CM] approve failed:', err);
        showToast('Approval failed: ' + (err?.message || err), 'error');
      }
    });
    act('scenario-clone')?.addEventListener('click', async () => {
      if (!currentScenario) return;
      const label = await showPrompt('Label for the new child scenario?',
        (currentScenario.scenario_label || 'Scenario') + ' (child)');
      if (label === null) return;
      try {
        const { scenario: newScen, projectId: newProjId } = await api.cloneScenario(currentScenario.id, label.trim() || null);
        showToast(`Child scenario #${newScen.id} created on project #${newProjId}. Open it from the list below.`, 'success');
        await ensureScenariosLoaded();
        renderSection();
      } catch (err) {
        console.error('[CM] clone failed:', err);
        showToast('Clone failed: ' + (err?.message || err), 'error');
      }
    });
    act('scenario-init')?.addEventListener('click', async () => {
      if (!model?.id) {
        showToast('Save the project first, then initialize a scenario.', 'warning');
        return;
      }
      try {
        currentScenario = setCurrentScenario(await api.saveScenario({
          project_id: model.id,
          deal_id: model?.projectDetails?.dealId || model?.deal_deals_id || null,
          scenario_label: model?.scenario_label || 'Baseline',
          is_baseline: true,
          status: 'draft',
        }));
        await ensureScenariosLoaded();
        showToast('Scenario initialized', 'success');
        renderSection();
      } catch (err) { showToast('Init failed: ' + (err?.message || err), 'error'); }
    });
    act('scenario-add-sibling')?.addEventListener('click', async () => {
      if (!currentScenario) return;
      // 2026-04-30 (G4): clone the current scenario into a sibling so demo
      // prep / scenario family (Baseline / Peak-Volume / Automation-Heavy /
      // Labor-Stress) is buildable from inside CM without round-tripping
      // through Deal Mgmt. cloneScenario sets parent_scenario_id; the
      // sibling is fully editable from the moment it lands.
      const defaultLabel = (() => {
        const used = new Set(dealScenarios.map(s => (s.scenario_label || '').toLowerCase()));
        const candidates = ['Peak-Volume', 'Automation-Heavy', 'Labor-Stress', 'Pessimistic', 'Optimistic'];
        for (const c of candidates) if (!used.has(c.toLowerCase())) return c;
        return 'Scenario ' + (dealScenarios.length + 1);
      })();
      const label = await showPrompt('Label for the new sibling scenario?', defaultLabel);
      if (label === null) return;
      try {
        const { scenario: newScen, projectId: newProjId } = await api.cloneScenario(currentScenario.id, label.trim() || null);
        showToast('Sibling "' + (newScen.scenario_label || label) + '" created on project #' + newProjId + '. Open it from the list below to edit.', 'success');
        await ensureScenariosLoaded();
        renderSection();
      } catch (err) {
        console.error('[CM] add sibling failed:', err);
        showToast('Add sibling failed: ' + (err?.message || err), 'error');
      }
    });
    act('scenarios-compare-picker')?.addEventListener('click', () => {
      openCompareModal();
    });
    container.querySelectorAll('[data-cm-action="scenario-open"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const projId = parseInt(btn.dataset.projectId);
        if (!projId) return;
        // 2026-04-30 (G13b): the previous broken handoff used
        // #/cost-model/${projId} which the hash router never registered.
        // First fix attempt (G13) used the sessionStorage 'cm_pending_open'
        // hand-off + hash change, mirroring F1 on cm-drillback.js. That
        // works only when the route changes; when the user is already
        // ON 'designtools/cost-model' the hash-set is a no-op so mount()
        // never re-fires and the payload is left unconsumed. Since we
        // know we're inside CM here, just call loadModelByCmId(projId)
        // directly — the same function the mount-time consumer uses.
        try {
          await loadModelByCmId(projId);
        } catch (err) {
          console.error('[CM] sibling open failed:', err);
          showToast('Could not open scenario #' + projId + ': ' + (err?.message || err), 'error');
        }
      });
    });
  }
}

/**
 * CM-SCN-1 (2026-04-26) — First-class scenario compare modal.
 *
 * Promotes scenario comparison from a thin delta grid (rows) to a wide
 * scenarios-as-columns view with three rolled-up sections:
 *   1. Headline KPIs (revenue / opex / ebitda / net income / capex / margin %)
 *   2. Pricing Schedule — effective rate per bucket, aligned by label
 *   3. Inputs — total HC, volume by UOM, building sqft, target margin
 *
 * Picks 2–4 scenarios. The first picked is treated as the comparison
 * baseline; other columns show value + Δ% (color-coded). Pricing pulls
 * `project_data.pricingBuckets[*].rate` (effective override) for each
 * scenario and falls back to recommendedRate when override absent.
 *
 * Entry points: "Compare scenarios →" button on Scenarios section AND on
 * the Summary section header (so it surfaces during demo walkthroughs).
 */
async function openCompareModal(opts = {}) {
  if (!Array.isArray(dealScenarios) || dealScenarios.length < 2) {
    showToast('Need at least 2 scenarios on this deal to compare.', 'warning');
    return;
  }
  const overlay = document.createElement('div');
  overlay.className = 'hub-modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:9999;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:10px;padding:24px;width:1180px;max-width:95vw;max-height:92vh;overflow:auto;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
        <div>
          <h3 class="u-m0">Compare Scenarios</h3>
          <p class="cm-subtle u-mt-1">Select 2–4 scenarios. The deal’s baseline anchors the comparison; other columns show Δ% vs. baseline.</p>
        </div>
        <button class="hub-btn" data-close>×</button>
      </div>
      <div style="margin-top:12px;display:grid;grid-template-columns:repeat(2,1fr);gap:6px 16px;max-height:200px;overflow:auto;border:1px solid var(--ies-gray-200);border-radius:6px;padding:8px 12px;">
        ${dealScenarios.map(sc => `
          <label style="display:flex;align-items:center;gap:8px;padding:4px 0;">
            <input type="checkbox" data-compare-id="${sc.id}" data-project-id="${sc.project_id}" ${sc.is_baseline ? 'checked' : ''} />
            <span style="flex:1;font-size:13px;">${sc.scenario_label}${sc.is_baseline ? ' ' + icon('star') : ''}</span>
            <span class="hub-status-chip" style="background:${STATUS_COLORS[sc.status] || 'var(--c-muted)'};color:white;font-size:10px;">${sc.status}</span>
          </label>
        `).join('')}
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button class="hub-btn" data-close>Cancel</button>
        <button class="hub-btn hub-btn-primary" data-run-compare>Compare →</button>
      </div>
      <div id="cm-compare-result" class="u-mt-4"></div>
    </div>
  `;
  overlay.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(overlay);
  overlay.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => overlay.remove()));
  // CM-PRC-3 — when entry was the Pricing Schedule's "Compare Pricing" button,
  // pre-tick all scenarios + auto-run the compare and scroll to the pricing anchor.
  if (opts && opts.focus === 'pricing') {
    overlay.querySelectorAll('[data-compare-id]').forEach((el, i) => {
      // Pre-tick up to 4 scenarios. Already-checked stay checked.
      if (i < 4) /** @type {HTMLInputElement} */ (el).checked = true;
    });
    // Auto-run after the DOM settles so the result placeholder exists.
    setTimeout(() => {
      const runBtn = /** @type {HTMLButtonElement} */ (overlay.querySelector('[data-run-compare]'));
      if (runBtn) {
        runBtn.click();
        // After the result re-renders (Promise.all on getModel), scroll to the anchor.
        setTimeout(() => {
          const anchor = overlay.querySelector('#cm-cmp-pricing-anchor');
          if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 600);
      }
    }, 60);
  }

  overlay.querySelector('[data-run-compare]').addEventListener('click', async () => {
    const picked = Array.from(overlay.querySelectorAll('[data-compare-id]:checked')).map(el => ({
      scenarioId: parseInt(el.dataset.compareId),
      projectId: parseInt(el.dataset.projectId),
    }));
    if (picked.length < 2 || picked.length > 4) {
      showToast('Pick 2–4 scenarios to compare.', 'warning');
      return;
    }
    // 2026-04-30 PM (PL3): always anchor the comparison on the deal's
    // baseline scenario regardless of click order. Pre-PL3, "first picked"
    // depended on DOM order which made siblings appear to be the baseline
    // when the user unchecked + reordered. Stable sort preserves user's
    // ordering for the non-baseline columns.
    picked.sort((a, b) => {
      const aBase = dealScenarios.find(s => s.id === a.scenarioId)?.is_baseline ? 1 : 0;
      const bBase = dealScenarios.find(s => s.id === b.scenarioId)?.is_baseline ? 1 : 0;
      return bBase - aBase;
    });
    const resultEl = overlay.querySelector('#cm-compare-result');
    resultEl.innerHTML = '<em>Loading scenarios…</em>';

    // 2026-04-30 PM (PL4): probe each picked scenario for empty
    // monthly_projections. Siblings spawned via cloneScenario have no
    // monthly facts until the user opens + saves them — which makes
    // Compare render $0 across non-baseline columns. Auto-regen any
    // missing siblings using the model-swap helper before fetching the
    // bundles. Sequential to avoid hammering the writer with parallel
    // RPC writes.
    try {
      const probes = await Promise.all(picked.map(async (p) => {
        const monthly = await api.fetchMonthlyProjections(p.projectId).catch(() => []);
        return { p, hasData: Array.isArray(monthly) && monthly.length > 0 };
      }));
      const needsRegen = probes.filter(x => !x.hasData).map(x => x.p);
      if (needsRegen.length > 0) {
        resultEl.innerHTML = `<em>Generating projections for ${needsRegen.length} scenario${needsRegen.length === 1 ? '' : 's'}…</em>`;
        showToast(`Generating projections for ${needsRegen.length} sibling${needsRegen.length === 1 ? '' : 's'}…`, 'info');
        for (const p of needsRegen) {
          try {
            const result = await regenSiblingProjections(p.projectId);
          } catch (regenErr) {
            console.error('[CM] regen failed for project', p.projectId, regenErr);
            showToast(`Could not regen scenario ${p.scenarioId}: ${regenErr?.message || regenErr}`, 'warning');
          }
        }
        resultEl.innerHTML = '<em>Loading scenarios…</em>';
      }
    } catch (probeErr) {
      console.warn('[CM] PL4 probe/regen pass failed (continuing):', probeErr);
    }

    const bundles = await Promise.all(picked.map(async (p) => {
      const [monthly, proj] = await Promise.all([
        api.fetchMonthlyProjections(p.projectId).catch(() => []),
        api.getModel(p.projectId).catch(() => null),
      ]);
      const summary = (monthly || []).reduce((a, r) => {
        a.total_revenue += (r.revenue || 0);
        a.total_opex   += (r.opex || 0);
        a.ebitda       += (r.ebitda || 0);
        a.net_income   += (r.net_income || 0);
        a.capex        += (r.capex || 0);
        return a;
      }, { total_revenue: 0, total_opex: 0, ebitda: 0, net_income: 0, capex: 0 });
      summary.margin_pct = summary.total_revenue > 0 ? summary.ebitda / summary.total_revenue : 0;
      const sc = dealScenarios.find(s => s.id === p.scenarioId);
      const pdata = proj?.project_data || {};
      const laborLines = Array.isArray(pdata.laborLines) ? pdata.laborLines : [];
      const totalHC = laborLines.reduce((s, l) => s + (Number(l.fte) || 0), 0);
      const totalLaborCost = laborLines.reduce((s, l) => {
        const hrs = Number(l.annual_hours) || 0;
        const rate = Number(l.rate) || 0;
        return s + hrs * rate;
      }, 0);
      const avgCostPerHC = totalHC > 0 ? totalLaborCost / totalHC : 0;
      const volumeLines = Array.isArray(pdata.volumeLines) ? pdata.volumeLines : [];
      const volumeByUom = {};
      for (const vl of volumeLines) {
        const k = vl.uom || 'each';
        volumeByUom[k] = (volumeByUom[k] || 0) + (Number(vl.volume) || 0);
      }
      const sqft = Number(pdata?.facility?.totalSqft || pdata?.facility?.sqft || 0);
      const margin = Number(pdata?.financial?.targetMargin || 0);
      const buckets = Array.isArray(pdata.pricingBuckets) ? pdata.pricingBuckets : [];
      return {
        label: sc?.scenario_label || `#${p.scenarioId}`,
        status: sc?.status || 'unknown',
        is_baseline: !!sc?.is_baseline,
        scenarioId: p.scenarioId,
        projectId: p.projectId,
        summary,
        inputs: { totalHC, avgCostPerHC, volumeByUom, sqft, margin },
        buckets,
      };
    }));

    const fmtMoney = n => (n == null || !isFinite(n)) ? '—'
      : Math.abs(n) >= 1e6 ? '$' + (n/1e6).toFixed(2) + 'M'
      : Math.abs(n) >= 1e3 ? '$' + (n/1e3).toFixed(0) + 'K'
      : '$' + n.toFixed(0);
    const fmtNum = n => (n == null || !isFinite(n)) ? '—' : Math.abs(n) >= 1e6 ? (n/1e6).toFixed(2)+'M' : Math.abs(n) >= 1e3 ? (n/1e3).toFixed(1)+'K' : n.toFixed(0);
    const fmtRate = n => (n == null || !isFinite(n) || n === 0) ? '—' : '$' + n.toFixed(2);
    const fmtPct = n => (n == null || !isFinite(n)) ? '—' : (n*100).toFixed(1) + '%';
    const deltaCell = (val, base, opts={}) => {
      if (val == null || base == null || !isFinite(val) || !isFinite(base) || base === 0) return '';
      const d = (val - base) / Math.abs(base);
      if (Math.abs(d) < 0.005) return '';
      const arrow = d > 0 ? '↑' : '↓';
      const inv = !!opts.lowerIsBetter;
      const goodGreen = (d > 0) !== inv;
      const color = goodGreen ? 'var(--ies-green)' : 'var(--ies-red)';
      return `<span style="color:${color};font-size:11px;margin-left:4px;">${arrow}${(Math.abs(d)*100).toFixed(0)}%</span>`;
    };

    const baselineBuckets = bundles[0].buckets;
    const seenLabels = new Set();
    const orderedLabels = [];
    for (const b of baselineBuckets) {
      const lbl = b.label || b.name || `Bucket ${b.id}`;
      if (!seenLabels.has(lbl)) { seenLabels.add(lbl); orderedLabels.push({ label: lbl, uom: b.uom, type: b.type }); }
    }
    for (const bundle of bundles.slice(1)) {
      for (const b of bundle.buckets) {
        const lbl = b.label || b.name || `Bucket ${b.id}`;
        if (!seenLabels.has(lbl)) { seenLabels.add(lbl); orderedLabels.push({ label: lbl, uom: b.uom, type: b.type }); }
      }
    }
    const bucketRateForBundle = (bundle, lbl) => {
      const b = bundle.buckets.find(x => (x.label || x.name) === lbl);
      if (!b) return null;
      const override = Number(b.rate);
      if (isFinite(override) && override > 0) return override;
      const rec = Number(b.recommendedRate);
      return isFinite(rec) && rec > 0 ? rec : null;
    };

    const uomSet = new Set();
    bundles.forEach(b => Object.keys(b.inputs.volumeByUom).forEach(u => uomSet.add(u)));
    const uoms = Array.from(uomSet);

    const colCount = bundles.length;
    const colWidthPct = Math.floor(70 / colCount);

    const colHeaders = bundles.map((b, i) => `
      <th style="text-align:right;padding:8px;${i === 0 ? 'background:var(--c-warn-bg);' : ''}width:${colWidthPct}%;">
        <div style="font-weight:600;font-size:13px;">${b.label}${b.is_baseline ? ' ' + icon('star') : ''}</div>
        <div style="font-size:10px;color:var(--ies-gray-500);font-weight:400;margin-top:2px;">
          <span class="hub-status-chip" style="background:${STATUS_COLORS[b.status] || 'var(--c-muted)'};color:white;font-size:9px;padding:1px 4px;">${b.status}</span>
          ${i === 0 ? '<span style="margin-left:6px;color:var(--c-warn-ink);">baseline</span>' : ''}
        </div>
      </th>
    `).join('');

    const kpiRow = (label, key, opts={}) => {
      const fmt = opts.fmt || fmtMoney;
      const base = bundles[0].summary[key];
      return `
        <tr>
          <td style="padding:6px 10px;">${label}</td>
          ${bundles.map((b, i) => `
            <td class="cm-num" style="padding:6px 10px;${i === 0 ? 'background:var(--c-warn-bg);' : ''}">
              ${fmt(b.summary[key])}${i > 0 ? deltaCell(b.summary[key], base, opts) : ''}
            </td>
          `).join('')}
        </tr>
      `;
    };

    const inputRow = (label, getter, opts={}) => {
      const fmt = opts.fmt || fmtNum;
      const base = getter(bundles[0]);
      return `
        <tr>
          <td style="padding:6px 10px;">${label}</td>
          ${bundles.map((b, i) => {
            const v = getter(b);
            return `
              <td class="cm-num" style="padding:6px 10px;${i === 0 ? 'background:var(--c-warn-bg);' : ''}">
                ${fmt(v)}${i > 0 ? deltaCell(v, base, opts) : ''}
              </td>
            `;
          }).join('')}
        </tr>
      `;
    };

    const bucketRow = (meta) => {
      const base = bucketRateForBundle(bundles[0], meta.label);
      return `
        <tr>
          <td style="padding:6px 10px;">
            ${meta.label}
            <span style="font-size:10px;color:var(--ies-gray-500);margin-left:6px;">${meta.type === 'fixed' ? 'fixed/mo' : '/'+meta.uom}</span>
          </td>
          ${bundles.map((b, i) => {
            const v = bucketRateForBundle(b, meta.label);
            return `
              <td class="cm-num" style="padding:6px 10px;${i === 0 ? 'background:var(--c-warn-bg);' : ''}">
                ${fmtRate(v)}${i > 0 ? deltaCell(v, base, { lowerIsBetter: false }) : ''}
              </td>
            `;
          }).join('')}
        </tr>
      `;
    };

    // Sanity-check: when scenarios produce identical surfaced metrics (no monthly
    // projections + identical inputs), the grid looks "broken" because every column
    // matches every other column. Surface an advisory banner so the user knows it's
    // an upstream save/Run issue, not the modal failing to differentiate.
    const allKpisZero = bundles.every(b =>
      b.summary.total_revenue === 0 && b.summary.total_opex === 0 &&
      b.summary.ebitda === 0 && b.summary.capex === 0
    );
    const inputsHash = (b) => JSON.stringify({
      hc: b.inputs.totalHC, sqft: b.inputs.sqft, margin: b.inputs.margin,
      vol: b.inputs.volumeByUom,
      buckets: (b.buckets || []).map(x => ({ l: x.label || x.name, r: x.rate, rec: x.recommendedRate })),
    });
    const baselineHash = inputsHash(bundles[0]);
    const allInputsIdentical = bundles.every(b => inputsHash(b) === baselineHash);
    const advisoryParts = [];
    if (allKpisZero) advisoryParts.push('No monthly projections found for any picked scenario — open each one and click <strong>Save</strong> (or run the calc) to generate revenue/opex/EBITDA before comparing.');
    if (allInputsIdentical && bundles.length >= 2) advisoryParts.push('Picked scenarios have <strong>identical inputs</strong> on volumes / pricing / labor / facility / margin. If you edited a scenario expecting a difference, confirm the edit landed in the right row and that you clicked Save.');
    const advisoryBanner = advisoryParts.length ? `
      <div style="background:var(--c-warn-bg);border:1px solid var(--c-warn);border-radius:6px;padding:10px 12px;margin-bottom:10px;font-size:12px;color:#78350f;">
        <strong>⚠ Compare advisory:</strong>
        <ul style="margin:6px 0 0 18px;padding:0;">${advisoryParts.map(p => `<li style="margin:2px 0;">${p}</li>`).join('')}</ul>
      </div>
    ` : '';

    resultEl.innerHTML = `
      ${advisoryBanner}
      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;">
        <div class="cm-subtle">Δ% colors: green = better for the deal vs. baseline; red = worse. Lower-is-better metrics (opex, capex, cost/HC, sqft) invert. Pricing rates use the effective rate (override → recommended).</div>
        <div style="display:flex;gap:6px;">
          <button class="hub-btn" data-copy-table title="Copy the comparison as TSV (paste into Excel / Google Sheets / Slides)">Copy as table</button>
        </div>
      </div>
      <table class="cm-table cm-compare-table" style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th style="text-align:left;padding:8px;width:30%;background:var(--ies-gray-50);">Metric</th>
            ${colHeaders}
          </tr>
        </thead>
        <tbody>
          <tr><td colspan="${colCount + 1}" style="padding:10px 10px 4px;background:var(--ies-gray-50);font-size:11px;font-weight:600;letter-spacing:0.04em;color:var(--ies-gray-500);">HEADLINE KPIs (LIFE-OF-CONTRACT)</td></tr>
          ${kpiRow('Total Revenue', 'total_revenue')}
          ${kpiRow('Total Opex',    'total_opex',  { lowerIsBetter: true })}
          ${kpiRow('EBITDA',        'ebitda')}
          ${kpiRow('Net Income',    'net_income')}
          ${kpiRow('CapEx',         'capex',       { lowerIsBetter: true })}
          ${kpiRow('EBITDA Margin', 'margin_pct',  { fmt: fmtPct })}

          ${orderedLabels.length > 0 ? `
            <tr id="cm-cmp-pricing-anchor"><td colspan="${colCount + 1}" style="padding:10px 10px 4px;background:var(--ies-gray-50);font-size:11px;font-weight:600;letter-spacing:0.04em;color:var(--ies-gray-500);">PRICING SCHEDULE (EFFECTIVE RATE)</td></tr>
            ${orderedLabels.map(meta => bucketRow(meta)).join('')}
          ` : ''}

          <tr><td colspan="${colCount + 1}" style="padding:10px 10px 4px;background:var(--ies-gray-50);font-size:11px;font-weight:600;letter-spacing:0.04em;color:var(--ies-gray-500);">INPUTS</td></tr>
          ${inputRow('Total Headcount (FTE)', b => b.inputs.totalHC, { fmt: n => (n == null ? '—' : n.toFixed(1)) })}
          ${inputRow('Avg Cost / HC',         b => b.inputs.avgCostPerHC, { fmt: fmtMoney, lowerIsBetter: true })}
          ${uoms.map(u => inputRow(`Volume — ${u}`, b => b.inputs.volumeByUom[u] || 0)).join('')}
          ${inputRow('Building Sqft',         b => b.inputs.sqft, { lowerIsBetter: true })}
          ${inputRow('Target Margin',         b => b.inputs.margin / 100, { fmt: fmtPct })}
        </tbody>
      </table>
      <p class="cm-subtle u-mt-2">Approved scenarios reflect frozen snapshots; draft/review scenarios reflect their current saved inputs. Open any scenario to drill in.</p>
    `;

    overlay.querySelector('[data-copy-table]')?.addEventListener('click', () => {
      const rows = [];
      rows.push(['Metric', ...bundles.map(b => b.label + (b.is_baseline ? ' (baseline)' : ''))]);
      const pushKpi = (label, key, opts={}) => {
        const fmt = opts.fmt || fmtMoney;
        rows.push([label, ...bundles.map(b => fmt(b.summary[key]).replace(/[↑↓]/g,''))]);
      };
      rows.push(['HEADLINE KPIs']);
      pushKpi('Total Revenue', 'total_revenue');
      pushKpi('Total Opex',    'total_opex');
      pushKpi('EBITDA',        'ebitda');
      pushKpi('Net Income',    'net_income');
      pushKpi('CapEx',         'capex');
      pushKpi('EBITDA Margin', 'margin_pct', { fmt: fmtPct });
      if (orderedLabels.length) {
        rows.push(['PRICING SCHEDULE (EFFECTIVE RATE)']);
        orderedLabels.forEach(m => {
          rows.push([`${m.label} (${m.type === 'fixed' ? 'fixed/mo' : '/'+m.uom})`,
            ...bundles.map(b => fmtRate(bucketRateForBundle(b, m.label)))]);
        });
      }
      rows.push(['INPUTS']);
      rows.push(['Total Headcount (FTE)', ...bundles.map(b => (b.inputs.totalHC || 0).toFixed(1))]);
      rows.push(['Avg Cost / HC',         ...bundles.map(b => fmtMoney(b.inputs.avgCostPerHC))]);
      uoms.forEach(u => rows.push([`Volume — ${u}`, ...bundles.map(b => fmtNum(b.inputs.volumeByUom[u] || 0))]));
      rows.push(['Building Sqft',         ...bundles.map(b => fmtNum(b.inputs.sqft))]);
      rows.push(['Target Margin',         ...bundles.map(b => fmtPct((b.inputs.margin || 0) / 100))]);
      const tsv = rows.map(r => r.join('\t')).join('\n');
      navigator.clipboard.writeText(tsv).then(() => {
        showToast('Compare table copied as TSV — paste into Excel / Sheets / Slides.', 'success');
      }).catch(err => {
        console.warn('[CM] copy compare TSV failed:', err);
        showToast('Copy failed — check console.', 'error');
      });
    });
  });
}

/**
 * Per-row monthly OT/absence seasonality editor (Phase 4b).
 * Opens a modal with two 12-column rows of percent inputs (one for OT,
 * one for absence). "Use Market Defaults" pulls from ref_labor_market_profiles
 * for the project's market.
 */
async function openLaborSeasonalityModal(idx) {
  const line = (model.laborLines || [])[idx];
  if (!line) return;
  const otProfile = Array.isArray(line.monthly_overtime_profile) ? [...line.monthly_overtime_profile] : null;
  const absProfile = Array.isArray(line.monthly_absence_profile) ? [...line.monthly_absence_profile] : null;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fmtCell = (val) => (val === null || val === undefined) ? '' : (Number(val) * 100).toFixed(1);

  const overlay = document.createElement('div');
  overlay.className = 'hub-modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:9999;';
  overlay.innerHTML = `
    <div style="background:white;border-radius: 10px;padding:24px;min-width:780px;max-width:95vw;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <h3 class="u-m0">Monthly OT / Absence Seasonality</h3>
          <p class="cm-subtle u-mt-1">${line.activity_name || line.role_name || `Line #${idx+1}`} — values are percent (e.g. 5 means 5%)</p>
        </div>
        <button class="hub-btn" data-close>×</button>
      </div>
      <div class="u-mt-3">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <strong>Overtime % per month</strong>
          <button class="hub-btn u-cap" data-clear-ot>Clear (use project flat)</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(12,1fr);gap:4px;">
          ${months.map((m, mi) => `
            <div>
              <label style="font-size:11px;color:#666;display:block;text-align:center;">${m}</label>
              <input type="number" step="0.5" min="0" max="200" data-ot-month="${mi}"
                value="${otProfile ? fmtCell(otProfile[mi]) : ''}"
                placeholder=""
                style="width:100%;text-align:right;padding:4px;" />
            </div>
          `).join('')}
        </div>
      </div>
      <div class="u-mt-4">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <strong>Absence % per month</strong>
          <button class="hub-btn u-cap" data-clear-abs>Clear (use project flat)</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(12,1fr);gap:4px;">
          ${months.map((m, mi) => `
            <div>
              <label style="font-size:11px;color:#666;display:block;text-align:center;">${m}</label>
              <input type="number" step="0.5" min="0" max="100" data-abs-month="${mi}"
                value="${absProfile ? fmtCell(absProfile[mi]) : ''}"
                style="width:100%;text-align:right;padding:4px;" />
            </div>
          `).join('')}
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:16px;border-top:1px solid #eee;padding-top:12px;">
        <button class="hub-btn" data-use-market>Use Market Defaults</button>
        <div class="u-flex">
          <button class="hub-btn" data-close>Cancel</button>
          <button class="hub-btn hub-btn-primary" data-save>Save Seasonality</button>
        </div>
      </div>
      <div id="cm-seasonality-status" style="margin-top:8px;font-size:11px;color:#666;"></div>
    </div>
  `;
  overlay.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(overlay);
  const status = overlay.querySelector('#cm-seasonality-status');
  overlay.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => overlay.remove()));

  // Read inputs into 12-element fractional arrays. Empty cells = null
  // (means inherit). If ANY cell has a value, missing cells default to 0.
  const collect = (selectorPrefix) => {
    const arr = [];
    let hasAny = false;
    for (let m = 0; m < 12; m++) {
      const el = overlay.querySelector(`[${selectorPrefix}="${m}"]`);
      const v = el?.value?.trim();
      if (v === '' || v === undefined || v === null) { arr.push(null); }
      else { hasAny = true; arr.push(Number(v) / 100); }
    }
    if (!hasAny) return null;
    // Replace nulls with 0 so persisted profile is exactly 12 numerics
    return arr.map(x => x === null ? 0 : x);
  };

  overlay.querySelector('[data-clear-ot]')?.addEventListener('click', () => {
    overlay.querySelectorAll('[data-ot-month]').forEach(el => { el.value = ''; });
  });
  overlay.querySelector('[data-clear-abs]')?.addEventListener('click', () => {
    overlay.querySelectorAll('[data-abs-month]').forEach(el => { el.value = ''; });
  });

  overlay.querySelector('[data-use-market]')?.addEventListener('click', async () => {
    const market = model.projectDetails?.market;
    if (!market) { status.textContent = 'No market selected — pick one in Setup first.'; return; }
    status.textContent = 'Loading market profile…';
    try {
      const mp = await api.fetchLaborMarketProfile(market);
      if (!mp) { status.textContent = 'No labor market profile defined for this market.'; return; }
      const ot = Array.isArray(mp.peak_month_overtime_pct) ? mp.peak_month_overtime_pct : [];
      const abs = Array.isArray(mp.peak_month_absence_pct) ? mp.peak_month_absence_pct : [];
      for (let m = 0; m < 12; m++) {
        const otEl = overlay.querySelector(`[data-ot-month="${m}"]`);
        const absEl = overlay.querySelector(`[data-abs-month="${m}"]`);
        if (otEl && ot[m] !== undefined) otEl.value = (Number(ot[m]) * 100).toFixed(1);
        if (absEl && abs[m] !== undefined) absEl.value = (Number(abs[m]) * 100).toFixed(1);
      }
      status.textContent = `Loaded ${mp.notes || 'market defaults'} — turnover ${mp.turnover_pct_annual}%, temp premium ${mp.temp_cost_premium_pct}%. Click Save to persist to this line.`;
    } catch (e) { status.textContent = 'Load failed: ' + (e?.message || e); }
  });

  overlay.querySelector('[data-save]')?.addEventListener('click', async () => {
    const ot = collect('data-ot-month');
    const abs = collect('data-abs-month');
    const otIssue = scenarios.validateMonthlyProfile(ot);
    if (otIssue) { status.textContent = 'Overtime seasonality: ' + otIssue; return; }
    const absIssue = scenarios.validateMonthlyProfile(abs);
    if (absIssue) { status.textContent = 'Absence seasonality: ' + absIssue; return; }
    line.monthly_overtime_profile = ot;
    line.monthly_absence_profile = abs;
    if (line.id) {
      try {
        await api.saveLaborMonthlyProfile(line.id, {
          monthly_overtime_profile: ot,
          monthly_absence_profile: abs,
        });
      } catch (e) { status.textContent = 'Save failed: ' + (e?.message || e); return; }
    } else {
      _markCmDirty();
    }
    overlay.remove();
    renderSection();
  });
}

// ============================================================
// PHASE 5b — WHAT-IF STUDIO (transient slider overlay + live KPI)
// ============================================================

/** Slider config — 11 high-leverage heuristics. */
const WHATIF_SLIDERS = [
  { key: 'tax_rate_pct',              label: 'Tax Rate',               group: 'Financial',    min: 0,  max: 50, step: 0.5, unit: '%' },
  { key: 'discount_rate_pct',         label: 'Discount Rate',          group: 'Financial',    min: 3,  max: 25, step: 0.25, unit: '%' },
  { key: 'target_margin_pct',         label: 'Target Margin',          group: 'Financial',    min: 0,  max: 30, step: 0.5, unit: '%' },
  // M4 (2026-04-21): Pricing Discount — uniform multiplier applied to every
  // bucket's effective rate. Simulates competitive-pressure negotiation
  // scenarios. −5% = "customer wins a 5% concession across all buckets."
  { key: 'pricing_discount_pct',      label: 'Pricing Discount',       group: 'Financial',    min: -15, max: 15, step: 0.5, unit: '%' },
  { key: 'annual_volume_growth_pct',  label: 'Volume Growth',          group: 'Financial',    min: -20, max: 30, step: 0.5, unit: '%' },
  { key: 'dso_days',                  label: 'DSO',                    group: 'WC',           min: 0,  max: 120, step: 1, unit: 'days' },
  { key: 'dpo_days',                  label: 'DPO',                    group: 'WC',           min: 0,  max: 120, step: 1, unit: 'days' },
  // Benefit Load removed 2026-04-21 PM (Brock live feedback): slider only
  // takes effect when per-line wage_load is unset. Post 2026-04-20 single-
  // source wage-load fix, most labor lines carry their own value so this
  // was silently quiet on real projects. Manage benefit load on the
  // Labor Factors card instead — it's a single source of truth now.
  { key: 'overtime_pct',              label: 'Overtime %',             group: 'Labor',        min: 0,  max: 30, step: 0.5, unit: '%' },
  // 2026-06-12 Phase 4e: retention-mix levers. Temp Agency Markup feeds the
  // temp share of mixed lines (line value still wins when set); Temp Share
  // Shift moves N pp of every permanent line's hours to temp (negative =
  // more permanent) — the "what if we flex more temps in peak" lever.
  { key: 'temp_markup_pct',           label: 'Temp Agency Markup',     group: 'Labor',        min: 0,  max: 75, step: 1, unit: '%' },
  { key: 'temp_share_delta_pp',       label: 'Temp Share Shift',       group: 'Labor',        min: -50, max: 50, step: 1, unit: 'pp' },
  { key: 'absence_allowance_pct',     label: 'Absence %',              group: 'Labor',        min: 0,  max: 25, step: 0.5, unit: '%' },
  // Brock 2026-04-20: direct-labor productivity (% to MOST engineered
  // standard). 100% = pure engineered. Typical trained op: 85–95%.
  // Flows to labor cost via a 1/prod multiplier on base_uph (lower UPH =
  // more hours = more $). Matches the MOST productivity_pct concept.
  { key: 'direct_labor_productivity_pct', label: 'Direct Labor Productivity', group: 'Labor', min: 70, max: 110, step: 0.5, unit: '%' },
  { key: 'labor_escalation_pct',      label: 'Labor Escalation / yr',  group: 'Escalation',   min: 0,  max: 15, step: 0.25, unit: '%' },
  // 2026-06-12: UPH productivity growth — divides labor escalation (3% wage
  // + 3% UPH = flat real labor cost). Catalog default escalation.uph_yoy = 3%.
  { key: 'uph_yoy_pct',               label: 'UPH Productivity / yr',  group: 'Escalation',   min: 0,  max: 10, step: 0.25, unit: '%' },
  { key: 'facility_escalation_pct',   label: 'Facility Escalation',    group: 'Escalation',   min: 0,  max: 15, step: 0.25, unit: '%' },
  // 2026-06-12: completeness — every YoY factor the engine resolves now has
  // a visible slider. Equipment + general-cost escalation were adjustable
  // only via heuristic overrides (equipment) or the Setup card (cost).
  { key: 'equipment_escalation_pct',  label: 'Equipment Escalation',   group: 'Escalation',   min: 0,  max: 15, step: 0.25, unit: '%' },
  { key: 'cost_escalation_pct',       label: 'Cost Escalation (general)', group: 'Escalation', min: 0,  max: 15, step: 0.25, unit: '%' },
];

/**
 * Return the current effective value for a slider key, preferring transient
 * → override → catalog default.
 */
function whatIfCurrentValue(sliderKey) {
  if (Object.prototype.hasOwnProperty.call(whatIfTransient, sliderKey) && whatIfTransient[sliderKey] !== '') {
    return Number(whatIfTransient[sliderKey]);
  }
  if (Object.prototype.hasOwnProperty.call(heuristicOverrides, sliderKey) && heuristicOverrides[sliderKey] !== '' && heuristicOverrides[sliderKey] !== null) {
    return Number(heuristicOverrides[sliderKey]);
  }
  // 2026-04-21 audit: several sliders shadow project-level fields (target
  // margin, tax rate, DSO/DPO, volume growth, escalation). If no override /
  // transient is set, read the current project value so the slider reflects
  // live state rather than the catalog default (e.g. Wayfair targetMargin
  // 11.5% was rendering as catalog default 12%).
  const projectValue = _whatIfProjectFallback(sliderKey);
  if (projectValue != null) return projectValue;
  const def = (heuristicsCatalog || []).find(h => h.key === sliderKey);
  if (def?.default_value != null) return def.default_value;
  // Hard-coded fallback defaults for sliders that may not be in the catalog
  // (yet). Keeps the slider from rendering at 0 and zeroing out downstream
  // calcs on first load.
  return WHATIF_FALLBACK_DEFAULTS[sliderKey] ?? 0;
}

/**
 * Project-value fallback for sliders that shadow a project-level setting.
 * Returns a Number if the project carries that value, or null to defer to
 * the catalog default. Keeps the What-If Studio "baseline" equal to the
 * project's actual current state instead of a generic catalog figure.
 */
function _whatIfProjectFallback(sliderKey) {
  const fin = model?.financial || {};
  const pd  = model?.projectDetails || {};
  switch (sliderKey) {
    case 'target_margin_pct':
      return typeof fin.targetMargin === 'number' ? fin.targetMargin : null;
    case 'tax_rate_pct':
      return typeof pd.taxRate === 'number' ? pd.taxRate : null;
    case 'discount_rate_pct':
      return typeof fin.discountRate === 'number' ? fin.discountRate : null;
    case 'reinvest_rate_pct':
      return typeof fin.reinvestRate === 'number' ? fin.reinvestRate : null;
    case 'annual_volume_growth_pct':
      return typeof fin.volumeGrowth === 'number' ? fin.volumeGrowth : null;
    case 'labor_escalation_pct':
      return typeof fin.laborEscalation === 'number' ? fin.laborEscalation : null;
    case 'facility_escalation_pct':
      return typeof fin.facilityEscalation === 'number' ? fin.facilityEscalation : null;
    case 'equipment_escalation_pct':
      return typeof fin.equipmentEscalation === 'number' ? fin.equipmentEscalation : null;
    case 'cost_escalation_pct':
      // Setup → Financial card stores general cost escalation as annualEscalation
      return typeof fin.costEscalation === 'number' ? fin.costEscalation
           : typeof fin.annualEscalation === 'number' ? fin.annualEscalation : null;
    case 'dso_days':
      return typeof fin.dsoDays === 'number' ? fin.dsoDays : null;
    case 'dpo_days':
      return typeof fin.dpoDays === 'number' ? fin.dpoDays : null;
    default:
      return null;
  }
}

/** Fallback defaults for sliders not represented in the heuristics catalog. */
const WHATIF_FALLBACK_DEFAULTS = {
  temp_markup_pct: 38,                 // heuristics §2.3 contractual wage load
  temp_share_delta_pp: 0,              // 0 = use each line's own retention mix
  uph_yoy_pct: 3,                      // escalation.uph_yoy catalog default (IES policy)
  direct_labor_productivity_pct: 100,  // 100% = pure MOST engineered (no drag)
  pricing_discount_pct: 0,             // M4: 0 = no discount (recommended rates)
};

/** Same, but as a display string so sliders + readouts stay consistent. */
function whatIfSource(sliderKey) {
  if (Object.prototype.hasOwnProperty.call(whatIfTransient, sliderKey) && whatIfTransient[sliderKey] !== '') return 'transient';
  if (Object.prototype.hasOwnProperty.call(heuristicOverrides, sliderKey) && heuristicOverrides[sliderKey] !== '' && heuristicOverrides[sliderKey] !== null) return 'override';
  return 'default';
}

/**
 * Build a what-if preview using the current model + a transient slider
 * overlay. When `overlay` is omitted, uses the live `whatIfTransient`. Pass
 * `{}` to get the baseline (no slider changes) for side-by-side delta
 * rendering.
 *
 * Returns an object mirroring the Summary KPI shape + NPV + baseline
 * annotations so the UI can compute deltas without re-entering this fn.
 *
 * Direct-Labor Productivity (Brock 2026-04-20): when the overlay contains
 * `direct_labor_productivity_pct` (or when it's resolved from overrides),
 * we scale labor UPH by (prod/100) — lower prod → lower effective UPH →
 * more hours for the same volume → higher labor cost. Applied to both the
 * monthly per-line path and the aggregate fallback.
 *
 * @param {Object} [overlay] — transient slider map. Defaults to whatIfTransient.
 */

/**
 * Per-slider isolated impact — re-runs the preview with an overlay that
 * contains ONLY this slider's transient value. Returns deltas across all
 * the financial-review metrics so the drivers panel can attribute movement
 * honestly: some sliders only move NPV (Discount Rate), some only move
 * working capital (DSO/DPO), some move NI/EBITDA/Margin. Caveat: ignores
 * interactions between sliders (superposition approx).
 */
function _computeWhatIfDriverImpacts(baseline) {
  if (!baseline) return {};
  const out = {};
  const activeKeys = Object.keys(whatIfTransient).filter(
    k => whatIfTransient[k] !== '' && whatIfTransient[k] !== undefined,
  );
  for (const key of activeKeys) {
    const iso = computeWhatIfPreview({ [key]: whatIfTransient[key] }, { model, refData, whatIfTransient, heuristicOverrides, currentScenario, currentScenarioSnapshots, currentMarketLaborProfile, scenarios });
    if (!iso) continue;
    out[key] = {
      dNI:       iso.totalNI       - baseline.totalNI,
      dEbitda:   iso.totalEbitda   - baseline.totalEbitda,
      dRevenue:  iso.totalRev      - baseline.totalRev,
      dNPV:      (iso.npv ?? 0)    - (baseline.npv ?? 0),
      dCumFcf:   (iso.cumFcf ?? 0) - (baseline.cumFcf ?? 0),
      dMarginPp: iso.ebitdaMargin  - baseline.ebitdaMargin, // percentage points
    };
  }
  return out;
}

function renderWhatIfStudio() {
  // Lazy-load catalog so defaults render
  if (heuristicsCatalog.length === 0 && !_heuristicsLoadInFlight) {
    _heuristicsLoadInFlight = true;
    ensureHeuristicsLoaded()
      .finally(() => { _heuristicsLoadInFlight = false; })
      .then(() => renderSection());
  }
  // Compute BOTH baseline (empty overlay) and current-preview (with
  // transient overlay) so KPIs show Baseline | Scenario | Δ in-line.
  const preview = computeWhatIfPreview(undefined, { model, refData, whatIfTransient, heuristicOverrides, currentScenario, currentScenarioSnapshots, currentMarketLaborProfile, scenarios });
  const baseline = computeWhatIfPreview({}, { model, refData, whatIfTransient, heuristicOverrides, currentScenario, currentScenarioSnapshots, currentMarketLaborProfile, scenarios });
  const impacts = _computeWhatIfDriverImpacts(baseline);

  const groups = new Map();
  for (const s of WHATIF_SLIDERS) {
    if (!groups.has(s.group)) groups.set(s.group, []);
    groups.get(s.group).push(s);
  }
  const activeCount = Object.keys(whatIfTransient).filter(k => whatIfTransient[k] !== '' && whatIfTransient[k] !== undefined).length;
  const contractYears = model.projectDetails?.contractTerm || 5;

  const fmt = n => (n == null ? '—' : (
    Math.abs(n) >= 1e6 ? '$' + (n/1e6).toFixed(2) + 'M' :
    Math.abs(n) >= 1e3 ? '$' + (n/1e3).toFixed(0) + 'K' :
    '$' + n.toFixed(0)
  ));
  const fmtShort = n => (n == null ? '—' : (
    Math.abs(n) >= 1e6 ? '$' + (n/1e6).toFixed(1) + 'M' :
    Math.abs(n) >= 1e3 ? '$' + (n/1e3).toFixed(0) + 'K' :
    '$' + n.toFixed(0)
  ));
  const pctFmt = n => (n == null ? '—' : `${n.toFixed(1)}%`);
  const deltaColor = (delta, positiveIsGood) =>
    delta === 0 ? 'var(--ies-gray-400, #9ca3af)'
                : (delta > 0 ? (positiveIsGood ? '#16a34a' : '#dc2626') : (positiveIsGood ? '#dc2626' : '#16a34a'));

  // Per-slider impact chip: "→ +$120K NI" or "→ −0.4pp margin"
  const impactChip = (key) => {
    const imp = impacts[key];
    if (!imp) return '';
    const v = imp.dNI;
    if (Math.abs(v) < 1000) return '';
    const sign = v >= 0 ? '+' : '−';
    const color = v >= 0 ? '#16a34a' : '#dc2626';
    return `<span class="cm-whatif-impact-chip" style="color:${color};" title="Isolated impact if only this slider were changed (ignores interactions with other sliders)">→ ${sign}${fmtShort(Math.abs(v))} NI</span>`;
  };

  const sliderRow = s => {
    const val = whatIfCurrentValue(s.key);
    const src = whatIfSource(s.key);
    const srcBadge = src === 'transient'
      ? '<span class="hub-chip hub-chip--info" style="font-size:9px;padding:1px 6px;">live</span>'
      : src === 'override'
        ? '<span class="hub-chip hub-chip--warn" style="font-size:9px;padding:1px 6px;">override</span>'
        : '';
    return `
      <div class="cm-whatif-slider-row">
        <div class="cm-whatif-slider-row__header">
          <div class="cm-whatif-slider-row__label">
            <span>${s.label}</span>
            ${srcBadge}
            ${impactChip(s.key)}
          </div>
          <div style="display:flex;align-items:center;gap:4px;">
            <input type="number" step="${s.step}" min="${s.min}" max="${s.max}" value="${val}"
              data-whatif-number="${s.key}" style="width:52px;font-size:12px;text-align:right;padding:2px 4px;" />
            <span style="font-size:11px;color:var(--ies-gray-400);min-width:24px;">${s.unit}</span>
          </div>
        </div>
        <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${val}"
          data-whatif-slider="${s.key}" style="width:100%;margin-top:2px;" />
      </div>
    `;
  };

  // 3-col KPI row: Baseline | Scenario | Δ
  const kpiRow = (label, cur, base, opts = {}) => {
    const f = opts.formatter || fmt;
    const curStr = cur == null ? '—' : f(cur);
    const baseStr = base == null ? '—' : f(base);
    const delta = (cur == null || base == null) ? null : (cur - base);
    const showDelta = delta != null && Math.abs(delta) >= 0.001 * Math.max(Math.abs(base || 0), 1);
    const sign = delta >= 0 ? '+' : '−';
    const pctChange = (delta != null && base !== 0) ? (delta / base) * 100 : null;
    const color = delta == null ? 'var(--ies-gray-400)' : deltaColor(delta, opts.positiveIsGood);
    return `
      <tr>
        <td class="cm-whatif-kpi-row__label">${label}</td>
        <td class="hub-num cm-whatif-kpi-row__baseline">${baseStr}</td>
        <td class="hub-num cm-whatif-kpi-row__scenario">${curStr}</td>
        <td class="hub-num cm-whatif-kpi-row__delta" style="color:${color};">
          ${showDelta
            ? `${sign}${f(Math.abs(delta))}${pctChange != null && Math.abs(pctChange) >= 0.1 ? ` <span style="color:var(--ies-gray-400);font-size:11px;font-weight:500;">(${sign}${Math.abs(pctChange).toFixed(1)}%)</span>` : ''}`
            : '—'}
        </td>
      </tr>
    `;
  };

  // Multi-year trajectory chart — two SVG polylines (baseline grey, scenario
  // colored). Metric key comes from window._whatIfChartMetric (user toggle).
  const chartMetric = (typeof window !== 'undefined' && window._whatIfChartMetric) || 'netIncome';
  const METRICS = {
    netIncome:    { label: 'Net Income',      pick: p => p.netIncome },
    ebitda:       { label: 'EBITDA',          pick: p => p.ebitda },
    revenue:      { label: 'Revenue',         pick: p => p.revenue },
    freeCashFlow: { label: 'Free Cash Flow',  pick: p => p.freeCashFlow ?? p.free_cash_flow },
    // 2026-04-21 PM: include NPV/cum-FCF as selectable chart metrics so
    // Discount Rate / DSO / DPO have a meaningful attribution surface.
    // NPV is horizon-aggregate (scalar), not per-year; the trajectory chart
    // still uses per-year metrics, but the driver bars switch to the scalar.
    // For the chart we plot the cumulative FCF discounted to NPV per-year,
    // which the baseline projections already expose via cumFcf × discount.
    // Simplification: for NPV metric, plot cumFcf trajectory as a proxy —
    // the scalar NPV shown in the KPI panel is the authoritative number.
    cumFcf:       { label: 'Cum Cash',        pick: p => p.cumFcf },
  };
  const metricDef = METRICS[chartMetric] || METRICS.netIncome;

  const trajectoryChart = (() => {
    const pBase = baseline?.projections || [];
    const pSce  = preview?.projections  || [];
    if (pBase.length < 2 || pSce.length < 2) return '';
    const basePts = pBase.map(metricDef.pick);
    const scePts  = pSce.map(metricDef.pick);
    const all = [...basePts, ...scePts];
    const maxV = Math.max(...all, 0);
    const minV = Math.min(...all, 0);
    const range = Math.max(1, maxV - minV);
    const W = 100, H = 100; // viewBox units; CSS scales to container
    const toXY = (v, i, n) => {
      const x = n > 1 ? (i / (n - 1)) * W : 0;
      const y = H - ((v - minV) / range) * H;
      return [x, y];
    };
    const toPoly = pts => pts.map((v, i) => toXY(v, i, pts.length).join(',')).join(' ');
    const baseline0 = minV <= 0 && maxV >= 0 ? (H - ((0 - minV) / range) * H) : null;
    const years = pBase.map((_, i) => `Y${i + 1}`);

    // 2026-04-21 PM (Brock feedback): Y-axis needs a title + tick labels so
    // reviewers can read scale without hovering. Compute 3-5 tick values
    // (max, zero-crossing if present, min, and a midpoint on each side of
    // zero where it fits) and render them as HTML outside the SVG — the SVG
    // uses preserveAspectRatio="none" which stretches any embedded <text>.
    const ticks = (() => {
      const out = [{ value: maxV, pct: 0 }];
      if (baseline0 != null) out.push({ value: 0, pct: baseline0 });
      out.push({ value: minV, pct: 100 });
      // Add a midpoint between max and zero (or max and min if no zero crossing)
      const upperMid = baseline0 != null
        ? { value: maxV / 2, pct: baseline0 / 2 }
        : null;
      if (upperMid && upperMid.pct > 8 && upperMid.pct < (baseline0 ?? 92) - 8) {
        out.splice(1, 0, upperMid);
      }
      return out;
    })();

    // Y-axis title: "{Metric Name} ($)" for currency metrics, just label otherwise.
    // All current metrics are currency so we keep "($)" unconditionally but the
    // code supports swapping in percent/other units if future metrics need it.
    const yAxisUnit = '$';
    const yAxisTitle = `${metricDef.label} (${yAxisUnit})`;

    return `
      <div class="cm-whatif-chart">
        <div class="cm-whatif-chart__header">
          <div class="cm-whatif-chart__title">
            <strong>${metricDef.label}</strong> over ${contractYears} years
            <span class="cm-whatif-chart__legend">
              <span class="cm-whatif-chart__swatch cm-whatif-chart__swatch--base"></span>baseline
              <span class="cm-whatif-chart__swatch cm-whatif-chart__swatch--sce" style="margin-left:10px;"></span>scenario
            </span>
          </div>
          <div class="cm-whatif-chart__metric-pills" role="tablist">
            ${Object.entries(METRICS).map(([k, m]) => `
              <button class="cm-whatif-chart__pill${chartMetric === k ? ' is-active' : ''}"
                data-whatif-metric="${k}" title="Chart ${m.label}">${m.label}</button>
            `).join('')}
          </div>
        </div>
        <div class="cm-whatif-chart__plot">
          <div class="cm-whatif-chart__yaxis-title" title="${metricDef.label} on the vertical axis, all values in ${yAxisUnit === '$' ? 'US dollars' : yAxisUnit}">${yAxisTitle}</div>
          <div class="cm-whatif-chart__yaxis-ticks" aria-hidden="true">
            ${ticks.map(t => `<div class="cm-whatif-chart__ytick" style="top:${t.pct.toFixed(1)}%;">${fmt(t.value)}</div>`).join('')}
          </div>
          <div class="cm-whatif-chart__canvas">
            <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${metricDef.label} trajectory baseline vs scenario">
              ${ticks.map(t => `<line x1="0" x2="${W}" y1="${t.pct}" y2="${t.pct}" stroke="${t.value === 0 ? 'var(--ies-gray-300,#d1d5db)' : 'var(--ies-gray-100,#f3f4f6)'}" stroke-dasharray="${t.value === 0 ? '2 2' : '1 2'}" stroke-width="${t.value === 0 ? '0.3' : '0.25'}" vector-effect="non-scaling-stroke"/>`).join('')}
              <polygon points="0,${H} ${toPoly(scePts)} ${W},${H}" fill="rgba(255,58,0,0.07)" stroke="none"/>
              <polyline points="${toPoly(basePts)}" fill="none" stroke="var(--ies-gray-400,#9ca3af)" stroke-width="1.6" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>
              <polyline points="${toPoly(scePts)}" fill="none" stroke="#ff3a00" stroke-width="2.6" vector-effect="non-scaling-stroke"/>
              ${scePts.map((v, i) => {
                const [x, y] = toXY(v, i, scePts.length);
                return `<circle cx="${x}" cy="${y}" r="1.1" fill="#ff3a00" vector-effect="non-scaling-stroke"><title>Y${i+1}: ${fmt(v)} (baseline ${fmt(basePts[i])})</title></circle>`;
              }).join('')}
            </svg>
          </div>
        </div>
        <div class="cm-whatif-chart__xaxis-wrap">
          <div class="cm-whatif-chart__xaxis-title">Contract Year</div>
          <div class="cm-whatif-chart__xaxis">
            ${years.map(y => `<span>${y}</span>`).join('')}
          </div>
        </div>
      </div>
    `;
  })();

  // Driver-impact horizontal bars — show every active slider with its
  // effect on the CURRENTLY-SELECTED chart metric (NI / EBITDA / Revenue /
  // Free Cash Flow / NPV). Previously filtered at |dNI| ≥ $1K which
  // silently dropped sliders like Discount Rate (moves NPV only), DSO/DPO
  // (move FCF timing), and direct-labor productivity (moves everything,
  // but was dead before today's fix). Now every active slider renders —
  // even a "—" row when the slider doesn't move the selected metric, so
  // the reviewer knows the input landed and can switch metrics to see
  // where the move actually shows up.
  const driverBars = (() => {
    // Map the chart metric to the corresponding delta field on impacts[key]
    const driverMetricMap = {
      netIncome:    { label: 'Net Income',     field: 'dNI',      kind: 'currency' },
      ebitda:       { label: 'EBITDA',         field: 'dEbitda',  kind: 'currency' },
      revenue:      { label: 'Revenue',        field: 'dRevenue', kind: 'currency' },
      freeCashFlow: { label: 'Free Cash Flow', field: 'dCumFcf',  kind: 'currency' },
      npv:          { label: 'NPV',            field: 'dNPV',     kind: 'currency' },
    };
    const dm = driverMetricMap[chartMetric] || driverMetricMap.netIncome;
    const fieldName = dm.field;

    const allActive = Object.entries(impacts)
      .map(([key, v]) => ({ key, ...v, slider: WHATIF_SLIDERS.find(s => s.key === key), delta: v[fieldName] || 0 }))
      .filter(r => r.slider)
      // Sort by |delta on selected metric| desc, then by any other delta so
      // sliders that move OTHER metrics still appear below the primary movers.
      .sort((a, b) => {
        const ad = Math.abs(a.delta), bd = Math.abs(b.delta);
        if (ad !== bd) return bd - ad;
        // Tiebreaker — total abs across all metrics
        const aOther = Math.abs(a.dNPV || 0) + Math.abs(a.dEbitda || 0) + Math.abs(a.dCumFcf || 0);
        const bOther = Math.abs(b.dNPV || 0) + Math.abs(b.dEbitda || 0) + Math.abs(b.dCumFcf || 0);
        return bOther - aOther;
      });

    if (allActive.length === 0) {
      return `<div class="cm-whatif-drivers-empty">
         <em>Move any slider in the Drivers panel to see which drivers contribute most to the scenario delta.</em>
       </div>`;
    }

    // Threshold: $100 (not $1K). At $100 we're below the visual noise floor
    // but still separate real movement from numerical-precision wiggle.
    const MIN_DELTA = 100;
    const maxAbs = Math.max(...allActive.map(r => Math.abs(r.delta) || 0), 1);

    return `
      <div class="cm-whatif-drivers">
        <div class="cm-whatif-drivers__hint">
          Isolated contribution to <strong>${dm.label}</strong> — each bar shows what that one slider would move on its own. Switch the chart metric above to re-attribute against another metric. Sliders marked "—" don't move the selected metric but may move others.
        </div>
        <div class="cm-whatif-drivers__rows">
          ${allActive.map(r => {
            const absDelta = Math.abs(r.delta);
            if (absDelta < MIN_DELTA) {
              // Slider is active but doesn't meaningfully move the selected
              // metric. Show a muted row + a hint about where it DID move
              // (if anywhere) so the reviewer can switch metrics.
              const movedOn = [];
              if (Math.abs(r.dNPV)      > MIN_DELTA && fieldName !== 'dNPV')      movedOn.push('NPV');
              if (Math.abs(r.dCumFcf)   > MIN_DELTA && fieldName !== 'dCumFcf')   movedOn.push('FCF');
              if (Math.abs(r.dEbitda)   > MIN_DELTA && fieldName !== 'dEbitda')   movedOn.push('EBITDA');
              if (Math.abs(r.dRevenue)  > MIN_DELTA && fieldName !== 'dRevenue')  movedOn.push('Revenue');
              if (Math.abs(r.dNI)       > MIN_DELTA && fieldName !== 'dNI')       movedOn.push('NI');
              const crossHint = movedOn.length
                ? `<span class="cm-whatif-drivers__crosshint" title="This slider doesn't move ${dm.label} but does move the metrics listed. Switch the chart metric above to see the effect.">moves ${movedOn.join(' · ')}</span>`
                : `<span class="cm-whatif-drivers__crosshint cm-whatif-drivers__crosshint--none" title="Slider is active but below the $100 materiality threshold on every metric.">no measurable effect</span>`;
              return `
                <div class="cm-whatif-drivers__row cm-whatif-drivers__row--muted">
                  <div class="cm-whatif-drivers__label">${r.slider.label}</div>
                  <div class="cm-whatif-drivers__bar-track"></div>
                  <div class="cm-whatif-drivers__value cm-whatif-drivers__value--muted">— ${crossHint}</div>
                </div>
              `;
            }
            const pct = maxAbs > 0 ? absDelta / maxAbs * 100 : 0;
            const isPos = r.delta > 0;
            const color = isPos ? '#16a34a' : '#dc2626';
            const sign = isPos ? '+' : '−';
            return `
              <div class="cm-whatif-drivers__row">
                <div class="cm-whatif-drivers__label">${r.slider.label}</div>
                <div class="cm-whatif-drivers__bar-track">
                  <div class="cm-whatif-drivers__bar${isPos ? ' is-pos' : ' is-neg'}" style="width:${pct.toFixed(1)}%;background:${color};"></div>
                </div>
                <div class="cm-whatif-drivers__value" style="color:${color};">${sign}${fmtShort(absDelta)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  })();

  return `
    <div class="cm-wide-layout">
      <div class="cm-section-header">
        <div>
          <h2 class="u-m0">What-If Studio
            ${activeCount > 0
              ? `<span class="hub-chip hub-chip--info" style="margin-left:8px;">${activeCount} live override${activeCount === 1 ? '' : 's'}</span>`
              : '<span class="hub-chip" style="margin-left:8px;">baseline</span>'}
          </h2>
          <p class="cm-subtle" style="margin:4px 0 0;">Drag sliders to preview how heuristic changes move the deal. Changes are <strong>transient</strong> — click Apply to commit as per-scenario overrides, or Reset to discard.</p>
        </div>
      </div>

      <div class="cm-whatif-layout">
        <!-- DRIVERS (left) -->
        <div class="hub-card cm-whatif-drivers-card">
          <div class="cm-whatif-drivers-card__header">
            <span class="cm-whatif-drivers-card__title">Drivers</span>
            <span class="cm-whatif-drivers-card__count">${WHATIF_SLIDERS.length} levers · ${activeCount} active</span>
          </div>
          ${Array.from(groups.entries()).map(([group, items]) => `
            <div class="cm-whatif-group">
              <div class="cm-whatif-group__title">${group}</div>
              ${items.map(sliderRow).join('')}
            </div>
          `).join('')}
          <div class="cm-whatif-actions">
            <button class="hub-btn" data-cm-action="whatif-reset" ${activeCount === 0 ? 'disabled' : ''}>Reset</button>
            <button class="hub-btn hub-btn-primary" data-cm-action="whatif-apply" ${activeCount === 0 ? 'disabled' : ''}>Apply as overrides</button>
          </div>
        </div>

        <!-- PREVIEW (right) -->
        <div class="cm-whatif-preview-pane">
          ${preview ? `
            <!-- 3-col KPI: Baseline | Scenario | Δ -->
            <div class="hub-card cm-whatif-preview-card">
              <div class="cm-whatif-preview-card__header">
                <span class="cm-whatif-preview-card__title">Live Preview</span>
                <span class="cm-whatif-preview-card__sub">Totals over ${contractYears}-year horizon</span>
              </div>
              <table class="cm-whatif-kpi-table">
                <thead>
                  <tr>
                    <th></th>
                    <th class="hub-num">Baseline</th>
                    <th class="hub-num">Scenario</th>
                    <th class="hub-num">Δ</th>
                  </tr>
                </thead>
                <tbody>
                  ${kpiRow('Total Revenue', preview.totalRev, baseline?.totalRev, { positiveIsGood: true })}
                  ${kpiRow('Total Opex', preview.totalOpex, baseline?.totalOpex, { positiveIsGood: false })}
                  ${kpiRow('EBITDA', preview.totalEbitda, baseline?.totalEbitda, { positiveIsGood: true })}
                  ${kpiRow('EBITDA Margin', preview.ebitdaMargin, baseline?.ebitdaMargin, { positiveIsGood: true, formatter: pctFmt })}
                  ${kpiRow('Net Income', preview.totalNI, baseline?.totalNI, { positiveIsGood: true })}
                  ${kpiRow('NPV', preview.npv, baseline?.npv, { positiveIsGood: true })}
                  ${kpiRow('Cum FCF', preview.cumFcf, baseline?.cumFcf, { positiveIsGood: true })}
                </tbody>
              </table>
            </div>

            <!-- Multi-year trajectory -->
            <div class="hub-card cm-whatif-preview-card">
              ${trajectoryChart}
            </div>

            <!-- Driver impact bars -->
            <div class="hub-card cm-whatif-preview-card">
              <div class="cm-whatif-preview-card__header">
                <span class="cm-whatif-preview-card__title">Driver Impact</span>
                <span class="cm-whatif-preview-card__sub">What's moving the deal</span>
              </div>
              ${driverBars}
            </div>
          ` : `
            <div class="hub-card">
              <div style="text-align:center;padding:40px;color:var(--ies-gray-400);">
                <em>No preview available — populate Labor + Pricing sections first.</em>
              </div>
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}
// ============================================================
// LINKED DESIGNS — reverse-direction linkage from CM to design tools
// ============================================================

// Module-local cache for this render; async load kicks off on section enter.
let linkedDesigns = null; // { wsc:[], cog:[], netopt:[], fleet:[] }
let _linkedDesignsLoadInFlight = false;
// Scenario family for the currently-loaded project — list of cost_model_scenarios
// rows in the same parent chain (root + descendants) with embedded project info.
// Loaded lazily by renderLinkedDesigns; reset by loadModelByCmId on project switch.
let scenarioFamily = null;
let _scenarioFamilyLoadInFlight = false;
async function ensureScenarioFamilyLoaded() {
  if (!model?.id) { scenarioFamily = []; return; }
  if (scenarioFamily !== null) return;
  if (_scenarioFamilyLoadInFlight) return;
  _scenarioFamilyLoadInFlight = true;
  try {
    scenarioFamily = await api.listScenarioFamilyForProject(model.id);
  } catch (err) {
    console.warn('[CM] scenario-family load failed:', err);
    scenarioFamily = [];
  } finally {
    _scenarioFamilyLoadInFlight = false;
  }
}

// Local escape helper (CM ui.js has no shared escapeHtml import)
function _esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Singular, title-cased label for a volume-line UOM. Used by Summary / Pricing
 * tiles that read "Cost / {UOM}" — the label needs to flip when the user
 * changes the outbound-primary star on Volumes & Profile.
 * @param {string|undefined|null} uom
 * @returns {string}
 */

async function ensureLinkedDesignsLoaded() {
  if (!model?.id) return;
  if (linkedDesigns !== null) return;
  if (_linkedDesignsLoadInFlight) return;
  _linkedDesignsLoadInFlight = true;
  try {
    linkedDesigns = await api.listLinkedDesignScenarios(model.id);
  } catch (err) {
    console.warn('[CM] linked-designs load failed:', err);
    linkedDesigns = { wsc: [], cog: [], netopt: [], fleet: [] };
  } finally {
    _linkedDesignsLoadInFlight = false;
  }
}

function renderLinkedDesigns() {
  if (!model?.id) {
    return `
      <div class="cm-section-header">
        <div>
          <div class="cm-section-title">Linked Designs</div>
          <div class="cm-section-desc">Save this model before linking design scenarios.</div>
        </div>
      </div>`;
  }
  if (linkedDesigns === null) {
    ensureLinkedDesignsLoaded().then(() => renderSection());
    return `
      <div class="cm-section-header">
        <div>
          <div class="cm-section-title">Linked Designs</div>
          <div class="cm-section-desc">Loading linked design scenarios…</div>
        </div>
      </div>`;
  }
  // Trigger family load once linkedDesigns is ready — separate lazy load so
  // a slow scenarios query doesn't block the main panel.
  if (scenarioFamily === null) {
    ensureScenarioFamilyLoaded().then(() => renderSection());
  }
  const groups = [
    { key: 'wsc',    label: 'Warehouse Sizing',   icon: icon('warehouse'), route: 'designtools/warehouse-sizing' },
    { key: 'cog',    label: 'Center of Gravity',  icon: icon('pin'), route: 'designtools/center-of-gravity' },
    { key: 'netopt', label: 'Network Optimizer',  icon: icon('network'),  route: 'designtools/network-opt' },
    { key: 'fleet',  label: 'Fleet Modeler',      icon: icon('truck'), route: 'designtools/fleet-modeler' },
  ];
  const totalLinked = groups.reduce((s, g) => s + (linkedDesigns[g.key] || []).length, 0);

  // Scenario family rollup: baseline + sibling scenarios from cost_model_scenarios.
  // Empty when the project has no scenario record (legacy duplicate) or when only
  // one scenario exists in the family (no siblings to switch to).
  const fam = Array.isArray(scenarioFamily) ? scenarioFamily : [];
  const familyHtml = (fam.length >= 2) ? (() => {
    const formatSqft = (n) => {
      const v = Number(n);
      if (!Number.isFinite(v) || v <= 0) return null;
      return v >= 1000 ? `${(v/1000).toLocaleString(undefined,{maximumFractionDigits:0})}K SF` : `${v.toLocaleString()} SF`;
    };
    const rows = fam.map(s => {
      const proj = s.cost_model_projects || {};
      const isCurrent = proj.id === model.id;
      const isBaseline = !!s.is_baseline;
      const label = (s.scenario_label || proj.scenario_label || (isBaseline ? 'Baseline' : 'Scenario')).toString();
      const status = s.status || 'draft';
      const statusBg = status === 'approved' ? 'rgba(22,163,74,0.10)'
                      : status === 'rejected' ? 'rgba(220,38,38,0.10)'
                      : 'var(--ies-gray-100)';
      const statusFg = status === 'approved' ? '#16a34a'
                      : status === 'rejected' ? '#dc2626'
                      : 'var(--ies-gray-500)';
      const marginRaw = Number(proj.target_margin_pct);
      const marginDisp = Number.isFinite(marginRaw) && marginRaw > 0 ? `${marginRaw.toFixed(1)}%` : '—';
      const sqftDisp = formatSqft(proj.facility_sqft);
      const updated = proj.updated_at ? new Date(proj.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
      // Single clean pill in the Type column. Current row gets a left-bar
      // accent + a tint to convey 'this is where you are' without an extra chip.
      const pillCss = isBaseline
        ? 'color:var(--ies-blue);background:rgba(0,71,171,0.10);'
        : 'color:var(--ies-gray-600);background:var(--ies-gray-100);';
      const pillLabel = isBaseline ? '★ Baseline' : 'Scenario';
      const ribbon = `<span style="display:inline-block;white-space:nowrap;font-size:10px;font-weight:700;padding:3px 9px;border-radius:10px;letter-spacing:0.04em;text-transform:uppercase;${pillCss}">${pillLabel}</span>`;
      const action = isCurrent
        ? '<span style="font-size:11px;color:var(--ies-gray-400);font-style:italic;">current</span>'
        : `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="switch-scenario" data-target-id="${proj.id}" title="Open this scenario" style="font-size:11px;padding:3px 10px;">Open →</button>`;
      const rowStyle = isCurrent
        ? 'background:rgba(0,71,171,0.05);box-shadow:inset 3px 0 0 var(--ies-blue);'
        : '';
      return `
        <tr style="${rowStyle}">
          <td>${ribbon}</td>
          <td class="u-semibold">${_esc(label)}</td>
          <td><span style="font-size:10px;padding:2px 8px;border-radius:8px;background:${statusBg};color:${statusFg};font-weight:700;text-transform:uppercase;letter-spacing:0.04em;">${status}</span></td>
          <td class="cm-num">${marginDisp}</td>
          <td class="cm-num">${sqftDisp || '—'}</td>
          <td style="color:var(--ies-gray-500);font-size:11px;">${updated}</td>
          <td class="u-right">${action}</td>
        </tr>
      `;
    }).join('');
    return `
      <div class="hub-card mb-4" style="border-left:3px solid var(--ies-blue);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <div>
            <div class="text-subtitle u-m0">Scenarios in this Family</div>
            <div class="u-cap u-muted">Baseline + child scenarios on the same deal. Switch between them to compare assumptions side-by-side.</div>
          </div>
          <span class="hub-badge hub-badge-info">${fam.length} scenarios</span>
        </div>
        <table class="cm-grid-table" style="font-size:13px;">
          <thead>
            <tr>
              <th style="width:120px;">Type</th>
              <th>Scenario</th>
              <th style="width:90px;">Status</th>
              <th class="cm-num" style="width:80px;">Margin</th>
              <th class="cm-num" style="width:80px;">Facility</th>
              <th style="width:90px;">Updated</th>
              <th style="width:100px;text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  })() : '';

  // P4-1 (2026-07-03): render linkedCogFacts — the COG writeback was
  // write-only since 2026-05-28 (G2). Headline card: transport $/yr,
  // coverage, DC count, CO2, delta vs current network.
  const _cog = model?.linkedCogFacts;
  const cogFactsHtml = (_cog && typeof _cog === 'object') ? (() => {
    const money = (n) => Number.isFinite(Number(n)) ? '$' + (Number(n) >= 1e6 ? (Number(n)/1e6).toFixed(2) + 'M' : Math.round(Number(n)).toLocaleString('en-US')) : '—';
    const pct = (n) => Number.isFinite(Number(n)) ? Number(n).toFixed(1) + '%' : '—';
    const d = _cog.deltaVsCurrent;
    const deltaTxt = d && Number.isFinite(Number(d.costDelta))
      ? `<span style="font-weight:700;color:${Number(d.costDelta) <= 0 ? 'var(--c-success)' : 'var(--c-danger)'};">${Number(d.costDelta) <= 0 ? '−' : '+'}${money(Math.abs(Number(d.costDelta)))} vs current network</span>`
      : '';
    return `
      <div class="hub-card mb-4" style="border-left:3px solid var(--ies-teal);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <div>
            <div class="text-subtitle u-m0">Network facts — from COG${_cog.scenarioName ? ` · ${_esc(_cog.scenarioName)}` : ''}</div>
            <div class="u-cap u-muted">Pushed by Center of Gravity on save${_cog.updatedAt ? ` · ${new Date(_cog.updatedAt).toLocaleString()}` : ''}. Transport is NOT in this model's P&L — benchmark only.</div>
          </div>
          <a href="#designtools/center-of-gravity" class="hub-btn hub-btn-sm hub-btn-secondary">Open COG →</a>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px;">
          <div><span class="u-muted">Transport</span> <strong>${money(_cog.totalCost)}/yr</strong></div>
          <div><span class="u-muted">DCs</span> <strong>${Number(_cog.nCenters) || '—'}</strong></div>
          <div><span class="u-muted">Coverage</span> <strong>${pct(_cog.serviceCoveragePct)}</strong></div>
          <div><span class="u-muted">CO₂</span> <strong>${Number.isFinite(Number(_cog.co2Tons)) ? Math.round(Number(_cog.co2Tons)).toLocaleString('en-US') + ' t/yr' : '—'}</strong></div>
          ${deltaTxt ? `<div>${deltaTxt}</div>` : ''}
        </div>
      </div>
    `;
  })() : '';

  return `
    <div class="cm-section-header">
      <div>
        <div class="cm-section-title">Linked Designs</div>
        <div class="cm-section-desc">Sister scenarios on this deal (above) and design-tool scenarios pointing back at this Cost Model (below). Click any row to switch context.</div>
      </div>
      <div class="u-row">
        <span class="hub-badge hub-badge-info">${totalLinked} linked</span>
        <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="linked-refresh" title="Re-query linked scenarios">Refresh</button>
      </div>
    </div>

    ${familyHtml}

    ${cogFactsHtml}

    ${totalLinked === 0 ? `
      <div class="hub-card" style="padding:24px;text-align:center;color:var(--ies-gray-500);font-size:13px;">
        No design scenarios linked to this Cost Model yet.<br>
        Open a design tool (WSC / COG / NetOpt / Fleet), save a scenario, and select this Cost Model as its parent.
      </div>
    ` : `<div class="cm-linked-grid">` + groups.map(g => {
      const rows = linkedDesigns[g.key] || [];
      if (rows.length === 0) return '';
      return `
        <div class="hub-card">
          <div class="text-subtitle mb-2">${g.icon} ${g.label} <span style="color:var(--ies-gray-400);font-weight:500;font-size:11px;">(${rows.length})</span></div>
          <table class="cm-grid-table" style="font-size:13px;">
            <thead>
              <tr><th>Scenario</th><th style="width:160px;">Last Updated</th><th style="width:90px;text-align:right;">Action</th></tr>
            </thead>
            <tbody>
              ${rows.map(r => `
                <tr>
                  <td class="u-semibold">${_esc(r.name)}</td>
                  <td class="u-muted">${r.updated ? new Date(r.updated).toLocaleString() : '—'}</td>
                  <td class="u-right"><a class="hub-btn hub-btn-sm hub-btn-secondary" href="#${g.route}?scenario=${encodeURIComponent(r.id)}" title="Open in ${g.label}" style="font-size:11px;padding:3px 8px;">Open →</a></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }).filter(Boolean).join('') + `</div>`}
  `;
}

// ============================================================
// PHASE 4e — SENSITIVITY (MONTE CARLO) CARD
// ============================================================

/**
 * Render the Monte-Carlo labor-cost sensitivity card for Summary.
 * Runs 1000 trials against the active labor lines + calcHeur. Only
 * renders when at least one labor line has performance_variance_pct > 0.
 * Uses a seeded RNG so repeated renders are stable within a session.
 */
// ============================================================
// PHASE 5a — SCENARIO XLSX EXPORT
// ============================================================

/**
 * Build the multi-sheet xlsx payload for the active scenario.
 * Pure function returning the sheet configuration; caller invokes
 * downloadXLSX. Kept here (not in calc.*) because it pulls from
 * module-local state (model, currentScenario, heuristics, etc.).
 *
 * @returns {{ filename: string, sheets: any[] }}
 */
function buildScenarioExportPayload() {
  const scen = currentScenario;
  const snaps = currentScenarioSnapshots;
  const isFrozen = !!(scen && scen.status === 'approved' && snaps);
  const bundle = _lastMonthlyBundle;
  const calcHeur = _lastCalcHeuristics;
  const proj = model?.projectDetails || {};
  const fin = model?.financial || {};
  const nameSlug = (proj.name || 'cost_model')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const today = new Date().toISOString().slice(0, 10);
  const filename = `cm_${nameSlug}_${scen?.scenario_label || 'draft'}_${today}.xlsx`.replace(/\s+/g, '_');

  // ----- Sheet 1: Overview -----
  const overviewRows = [
    { Field: 'Project Name',        Value: proj.name || '' },
    { Field: 'Client',              Value: proj.clientName || '' },
    { Field: 'Market',              Value: (refData.markets || []).find(m => m.id === proj.market)?.name || proj.market || '' },
    { Field: 'Storage Environment', Value: proj.storageEnvironment || _legacyEnvToStorage(proj.environment) || '' },
    { Field: 'Industry Vertical',   Value: proj.vertical           || _legacyEnvToVertical(proj.environment) || '' },
    { Field: 'Contract Term (yrs)', Value: proj.contractTerm || 5 },
    { Field: '',                    Value: '' },
    { Field: 'Scenario ID',         Value: scen?.id ?? '' },
    { Field: 'Scenario Label',      Value: scen?.scenario_label || 'draft' },
    { Field: 'Scenario Status',     Value: scen?.status || 'draft' },
    { Field: 'Is Baseline',         Value: scen?.is_baseline ? 'Yes' : 'No' },
    { Field: 'Parent Scenario ID',  Value: scen?.parent_scenario_id ?? '' },
    { Field: 'Approved At',         Value: scen?.approved_at || '' },
    { Field: 'Approved By',         Value: scen?.approved_by || '' },
    { Field: '',                    Value: '' },
    { Field: 'Reading Frozen Rates?', Value: isFrozen ? 'YES — ref_* snapshots' : 'No — live rate cards' },
    { Field: 'Exported At',         Value: new Date().toISOString() },
    { Field: 'Exported By',         Value: (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ies_user_email') : '') || '(anonymous)' },
  ];

  // ----- Sheet 2: KPI snapshot -----
  const kpiRows = [];
  if (bundle && Array.isArray(bundle.cashflow)) {
    const totalRev = bundle.cashflow.reduce((s, r) => s + (r.revenue || 0), 0);
    const totalOpex = bundle.cashflow.reduce((s, r) => s + (r.opex || 0), 0);
    const totalEbitda = bundle.cashflow.reduce((s, r) => s + (r.ebitda || 0), 0);
    const totalNI = bundle.cashflow.reduce((s, r) => s + (r.net_income || 0), 0);
    const totalCapex = bundle.cashflow.reduce((s, r) => s + (r.capex || 0), 0);
    const lastCFCF = bundle.cashflow.length > 0
      ? bundle.cashflow.reduce((_, r) => r.cumulative_cash_flow, 0)
      : 0;
    kpiRows.push({ Metric: 'Total Revenue',        Value: totalRev },
                 { Metric: 'Total Opex',           Value: totalOpex },
                 { Metric: 'Total EBITDA',         Value: totalEbitda },
                 { Metric: 'Total Net Income',     Value: totalNI },
                 { Metric: 'Total Capex',          Value: totalCapex },
                 { Metric: 'Ending Cumulative FCF', Value: lastCFCF },
                 { Metric: 'EBITDA Margin',        Value: totalRev > 0 ? (totalEbitda / totalRev * 100) : 0 });
  }

  // ----- Sheet 3: Monthly P&L (flat wide view) -----
  const monthlyRows = [];
  if (bundle && Array.isArray(bundle.cashflow)) {
    const periodById = new Map((bundle.periods || []).map(p => [p.id, p]));
    const revByPeriod = new Map(); const expByPeriod = new Map();
    for (const r of (bundle.revenue || [])) {
      if (!revByPeriod.has(r.period_id)) revByPeriod.set(r.period_id, 0);
      revByPeriod.set(r.period_id, revByPeriod.get(r.period_id) + (r.amount || 0));
    }
    for (const e of (bundle.expense || [])) {
      if (!expByPeriod.has(e.period_id)) expByPeriod.set(e.period_id, {});
      const m = expByPeriod.get(e.period_id);
      m[e.expense_line_code] = (m[e.expense_line_code] || 0) + (e.amount || 0);
    }
    for (const cf of bundle.cashflow) {
      const p = periodById.get(cf.period_id);
      const exp = expByPeriod.get(cf.period_id) || {};
      monthlyRows.push({
        Period:        p?.label || '',
        CalYear:       p?.calendar_year || '',
        CalMonth:      p?.calendar_month || '',
        PreGoLive:     p?.is_pre_go_live ? 'Yes' : 'No',
        Revenue:       cf.revenue || 0,
        // 2026-12-07: keys match the codes calc.monthly.js actually emits
        // (EQUIPMENT_LEASE / VAS / STARTUP_AMORT never existed there, so
        // those export columns read 0). Indirect labor = LABOR_SALARY.
        LaborHourly:   exp.LABOR_HOURLY || 0,
        LaborIndirect: exp.LABOR_SALARY || 0,
        Facility:      exp.FACILITY || 0,
        Equipment:     exp.LEASED_EQUIP || 0,
        Overhead:      exp.OVERHEAD || 0,
        VAS:           exp.PASS_THROUGH_EXP || 0,
        StartupAmort:  exp.DEPRECIATION || 0,
        Depreciation:  exp.EQUIP_DEPR || 0,
        Opex:          cf.opex || 0,
        GrossProfit:   cf.gross_profit || 0,
        EBITDA:        cf.ebitda || 0,
        EBIT:          cf.ebit || 0,
        Taxes:         cf.taxes || 0,
        NetIncome:     cf.net_income || 0,
        Capex:         cf.capex || 0,
        WC_Delta:      cf.working_capital_change || 0,
        OperatingCF:   cf.operating_cash_flow || 0,
        FreeCashFlow:  cf.free_cash_flow || 0,
        CumFCF:        cf.cumulative_cash_flow || 0,
      });
    }
  }

  // ----- Sheet 4: Labor Lines (per-line detail incl. Phase 4 profile) -----
  const fmt12 = (arr) => Array.isArray(arr) && arr.length === 12
    ? arr.map(v => (Number(v) * 100).toFixed(1)).join(', ')
    : '';
  const laborRows = (model?.laborLines || []).map((l, i) => ({
    '#':              i + 1,
    Activity:         l.activity_name || '',
    Volume:           l.volume || 0,
    BaseUPH:          l.base_uph || 0,
    AnnualHours:      l.annual_hours || 0,
    Rate:             l.hourly_rate || 0,
    Burden:           l.burden_pct || 0,
    Employment:       l.employment_type || 'permanent',
    TempMarkup:       l.temp_agency_markup_pct || 0,
    OT_Profile_Pct:   fmt12(l.monthly_overtime_profile),
    Absence_Profile_Pct: fmt12(l.monthly_absence_profile),
    MOST_Template:    l.most_template_name || '',
  }));

  // ----- Sheet 5: Assumptions (heuristics with Used From source) -----
  const assumptionRows = (heuristicsCatalog || []).map(h => {
    const eff = scenarios.heuristicEffective(h, heuristicOverrides);
    let usedFrom = 'default';
    if (isFrozen && Array.isArray(snaps?.heuristics)) {
      const snap = snaps.heuristics.find(s => s.key === h.key);
      if (snap) usedFrom = 'snapshot';
    } else if (heuristicOverrides && Object.prototype.hasOwnProperty.call(heuristicOverrides, h.key)
              && heuristicOverrides[h.key] !== '' && heuristicOverrides[h.key] !== null) {
      usedFrom = 'override';
    }
    return {
      Category:   HEURISTIC_CATEGORY_LABELS[h.category] || h.category,
      Key:        h.key,
      Label:      h.label,
      Default:    h.default_value ?? h.default_enum ?? '',
      Effective:  eff ?? '',
      UsedFrom:   usedFrom,
      Unit:       h.unit || '',
      Description: h.description || '',
    };
  });

  // ----- Sheet 6: Rate Snapshots (only when frozen) -----
  const snapshotRows = [];
  if (isFrozen) {
    for (const [cardType, rows] of Object.entries(snaps || {})) {
      for (const r of rows) {
        snapshotRows.push({
          CardType:    cardType,
          CardID:      r._rate_card_id || r.id || '',
          VersionHash: r._version_hash || '',
          CapturedAt:  r._captured_at || '',
          Name:        r.role_name || r.building_type || r.category || r.name || r.key || '',
          Rate:        r.hourly_rate || r.lease_rate_psf_yr || r.monthly_cost || r.purchase_cost || r.default_value || '',
          Notes:       r.notes || r.label || '',
        });
      }
    }
  }

  // ----- Sheet 7: Revisions -----
  const revisionRows = (currentRevisions || []).map(r => ({
    RevisionNumber: r.revision_number,
    ChangedAt:      r.changed_at,
    ChangedBy:      r.changed_by || '',
    Summary:        r.change_summary || '',
  }));

  return {
    filename,
    sheets: [
      { name: 'Overview',    rows: overviewRows,    columns: [
        { key: 'Field', label: 'Field' },
        { key: 'Value', label: 'Value' },
      ] },
      { name: 'KPIs',        rows: kpiRows, columns: [
        { key: 'Metric', label: 'Metric' },
        { key: 'Value',  label: 'Value', format: 'number', decimals: 0 },
      ] },
      { name: 'Monthly P&L', rows: monthlyRows },
      { name: 'Labor',       rows: laborRows },
      { name: 'Assumptions', rows: assumptionRows },
      { name: 'Snapshots',   rows: snapshotRows.length ? snapshotRows : [{ Note: 'No snapshots — scenario is not approved.' }] },
      { name: 'Revisions',   rows: revisionRows.length ? revisionRows : [{ Note: 'No revisions logged.' }] },
    ],
  };
}

/**
 * Export the active scenario as xlsx. Triggered from the Summary
 * "Export Scenario" button.
 */
async function exportScenarioToXlsx() {
  // Ensure heuristics + scenarios are loaded so export is complete
  await ensureHeuristicsLoaded();
  await ensureScenariosLoaded();
  const payload = buildScenarioExportPayload();
  if (!payload.sheets.some(s => (s.rows || []).length > 0)) {
    showToast('Nothing to export yet — open the Summary section first to build the monthly bundle.', 'warning');
    return;
  }
  try {
    downloadXLSX(payload);
    // Audit-log the export (fire-and-forget)
    if (currentScenario?.id) {
      try {
        const { recordAudit } = await import('../../shared/audit.js?v=20260504-auth1');
        recordAudit({
          table: 'cost_model_scenarios',
          id: currentScenario.id,
          action: 'update',
          fields: { exported_at: new Date().toISOString(), format: 'xlsx' },
        }).catch(() => {});
      } catch (_) { /* ignore */ }
    }
  } catch (err) {
    console.error('[CM] export failed:', err);
    showToast('Export failed: ' + (err?.message || err), 'error');
  }
}

function shouldRerender(field) {
  return field.startsWith('channels.') || field.startsWith('channelMix.') ||
         field.includes('shifts.') || field.includes('facility.') ||
         field === 'projectDetails.market' || field === 'projectDetails.contractTerm' ||
         field === 'financial.targetMargin' ||
         // M1 (2026-04-21): G&A / Mgmt Fee edits drive the derived total and
         // the Pricing Schedule gross-up; both fields trigger re-render.
         field === 'financial.gaMargin' || field === 'financial.mgmtFeeMargin' ||
         // M2 (2026-04-21): SG&A overlay affects Summary/P&L but not Pricing Schedule
         // cost rollup, so re-render is cheap + desirable for live preview.
         field === 'financial.sgaOverlayPct' ||
         // Contract type changes Pricing Schedule subtitle + banner +
         // un/reveals the Split-Month controls block on Financial section.
         field === 'projectDetails.contractType' ||
         // Split-Month billing fields — drive the weighted-DSO readout + engine
         field === 'projectDetails.splitBillingFixedPct' ||
         field === 'projectDetails.splitBillingFixedDsoDays' ||
         field === 'projectDetails.splitBillingVariableDsoDays' ||
         // M5 (2026-04-21): tax rate change re-renders P&L numbers in Summary
         field === 'projectDetails.taxRate' ||
         // I-01: reassigning a line's bucket shifts the rollup; Pricing tables must re-render.
         field === 'pricing_bucket';
}

/**
 * M1 (2026-04-21): whenever gaMargin or mgmtFeeMargin changes, recompute the
 * derived `financial.targetMargin` so every downstream consumer keeps working
 * without needing to know about the split. Called from the generic data-field
 * input handler.
 */
function syncDerivedTargetMargin() {
  const f = model.financial;
  if (!f) return;
  const ga = Number(f.gaMargin) || 0;
  const mgmt = Number(f.mgmtFeeMargin) || 0;
  f.targetMargin = Number((ga + mgmt).toFixed(2));
}

// ============================================================
// HEURISTICS PROJECT-COL FALLBACK BAG (2026-04-29 OT-fix)
// ============================================================
/**
 * `scenarios.resolveCalcHeuristics(scenario, snaps, overrides, projectCols, transient)`
 * reads project-level fallbacks from the `projectCols` bag (e.g. `p.overtime`
 * for OT%, `p.targetMargin` for margin). Historically callers passed
 * `model.financial` directly, which works for fields that live there.
 *
 * The Settings → Labor Factors → "Overtime %" input writes to
 * `model.laborCosting.overtimePct`, not `model.financial.overtime`. Without
 * this bridge, the field is dead-wired: edits saved to the DB but every calc
 * silently ignores them and falls back to the catalog default (5%).
 *
 * This helper builds the fallback bag by starting from `model.financial` and
 * spreading in the laborCosting fields that the heuristics chain expects to
 * see at the `p.*` keys. Add a new line here whenever a `laborCosting.*`
 * Settings field needs to feed `calcHeur.*`.
 *
 * @param {Object} cmModel — the current cost model
 * @returns {Object} fallback bag for resolveCalcHeuristics
 */

// ============================================================
// SPLIT-MONTH BILLING (2026-04-21)
// ============================================================
/**
 * When contract_type is 'split_month', the customer is invoiced in two cycles
 * per month (fixed monthly management fee early + variable transaction fee in
 * arrears). Each stream carries its own DSO; the engine sees a single
 * weighted-average DSO on the revenue side. This helper post-processes
 * calcHeur to inject that weighted DSO in place of the flat `dsoDays`.
 *
 * For other contract types, calcHeur is returned unchanged.
 *
 * @param {Object} calcHeur — output of scenarios.resolveCalcHeuristics
 * @param {Object} cmModel  — the current cost model (we read contract_type + split fields)
 * @returns {Object} calcHeur, either unchanged or with `dsoDays` overridden
 */

// ============================================================
// OVERRIDE AUDIT TRAIL (2026-04-21)
// ============================================================
// Every override mutation (rate set, rate cleared, reason changed) is
// written to public.audit_log via the shared recordAudit helper. Fires
// are best-effort — a flaky network must never block the pricing edit.
// Action values used:
//   - 'price-override'        — user set or changed a rate override
//   - 'price-override-reset'  — user cleared an override (via ↺ Reset)
//   - 'price-override-reason' — user changed the reason on an override
// Rows are keyed by (entity_table='cost_model_projects', entity_id=project id)
// so they group under the project in the Admin → Audit Log viewer.
/**
 * @param {{
 *   action: 'price-override'|'price-override-reset'|'price-override-reason',
 *   bucket: { id: string, name: string, type?: string, uom?: string },
 *   oldRate?: number|null, newRate?: number|null,
 *   recommendedRate?: number|null,
 *   oldReason?: string|null, newReason?: string|null,
 * }} ev
 */
function writeOverrideAuditEvent(ev) {
  if (!model?.id) return; // unsaved projects can't anchor an audit row
  if (!ev || !ev.bucket?.id) return;
  const toNum = v => v == null || v === '' ? null : Number(v);
  const oldR = toNum(ev.oldRate);
  const newR = toNum(ev.newRate);
  const rec  = toNum(ev.recommendedRate);
  const variancePct =
    rec != null && rec > 0 && newR != null
      ? (newR - rec) / rec
      : null;
  const fields = {
    bucket_id:        ev.bucket.id,
    bucket_name:      ev.bucket.name || '',
    bucket_type:      ev.bucket.type || null,
    uom:              ev.bucket.uom || null,
    old_rate:         oldR,
    new_rate:         newR,
    recommended_rate: rec,
    variance_pct:     variancePct,
    old_reason:       ev.oldReason || null,
    new_reason:       ev.newReason || null,
    delta_abs:        (oldR != null && newR != null) ? (newR - oldR) : null,
  };
  import('../../shared/audit.js?v=20260504-auth1').then(mod => {
    mod.recordAudit({
      table:  'cost_model_projects',
      id:     model.id,
      action: ev.action,
      fields,
    }).catch(() => {});
  }).catch(() => {});
}

// ============================================================
// ACTIONS (add/delete rows)
// ============================================================

/**
 * CM-LAUNCH-UNIFY (2026-04-30 PM s7) — single source of truth for the
 * CM → WSC and CM → NetOpt launch handoff. Three legacy call sites
 * (`launch-wsc` button on Facility, `cm-launch-wsc` link on Volumes,
 * `cm-launch-netopt` link on Volumes) all funnel through here so their
 * payload-build / sessionStorage-stash / bus-emit / hash-change sequence
 * can't drift apart.
 *
 * Background:
 *   - Brock 2026-04-20: cross-tool linkage was broken because bus.emit fired
 *     before the WSC mount() registered its listener. Fix was sessionStorage
 *     handoff that the receiving tool consumes on mount.
 *   - Phase 4 Layer A (2026-04-29): payload extended with 9-field channel-
 *     derived volumes so WSC pre-fills its panel.
 *   - G10/G12 (2026-04-30 AM): inline `cm-launch-wsc` link and parent CM
 *     linkage added to NetOpt.
 *   - s7 (2026-04-30 PM): three call sites collapsed onto this helper.
 *
 * @param {'wsc'|'netopt'} target
 */
function _launchToTool(target) {
  if (target === 'wsc') {
    const payload = api.buildWscLaunchPayload(model);
    try { sessionStorage.setItem('cm_pending_push', JSON.stringify(payload)); } catch {}
    // 2026-05-12 — stamp origin so WSC's Back button can return here + the
    // editor can render a "seeded from CM" banner when no linked scenario exists.
    try {
      sessionStorage.setItem('wsc_origin_cm', JSON.stringify({
        cmId: model?.id || null,
        cmName: model?.projectDetails?.name || model?.name || 'Cost Model',
        at: Date.now(),
      }));
    } catch {}
    bus.emit('cm:push-to-wsc', payload); // fire even though listener may not be mounted yet — sessionStorage covers the gap
    // 2026-05-12 (slide-over) — open WSC in a right-side slide-over panel so
    // the user feels "still in CM" rather than punted to a separate route.
    // The hash-nav fallback preserves prior behavior if the dynamic import
    // throws (e.g., network blip).
    openToolInSlideOver({
      // 2026-06-11: tag was stale (20260514-shellextract) vs the router's —
      // the slide-over dynamically imported a SECOND module instance of WSC
      // ui.js (browser caches ES modules per full URL), splitting module
      // state. Invisible to the cache-bust guard because the './tools/...'
      // path resolves module-relative in the scanner but page-relative at
      // runtime. Keep in lockstep with index.html's warehouse-sizing entry.
      toolPath: './tools/warehouse-sizing/ui.js?v=20261207-g8',
      title: 'Warehouse Sizing Calculator',
      subtitle: model?.projectDetails?.name ? `for ${model.projectDetails.name}` : 'slide-over from CM',
    }).catch((err) => {
      console.warn('[cm→wsc] slide-over failed; falling back to hash nav', err);
      window.location.hash = '#designtools/warehouse-sizing';
    });
    return;
  }
  if (target === 'netopt') {
    const payload = api.buildNetOptLaunchPayload(model);
    try { sessionStorage.setItem('cm_pending_netopt_push', JSON.stringify(payload)); } catch {}
    bus.emit('cm:push-to-netopt', payload);
    window.location.hash = '#designtools/network-opt';
    return;
  }
  // Unknown target — no-op rather than throw, to avoid breaking unrelated UI.
  // eslint-disable-next-line no-console
  console.warn('_launchToTool: unknown target', target);
}

async function handleAction(action, idx, btn) {
  switch (action) {
    case 'vol-channel-tab':
      _activeChannelKey = btn?.dataset?.key || _activeChannelKey;
      _volEditingOverrideKey = null;
      renderSection();
      return;
    case 'vol-channel-add-open':
      openChannelArchetypePicker();
      return;
    case 'vol-channel-manage-open':
      openChannelManageModal();
      return;
    case 'vol-override-start':
      _volEditingOverrideKey = btn?.dataset?.key || null;
      renderSection();
      return;
    case 'vol-override-cancel':
      _volEditingOverrideKey = null;
      renderSection();
      return;
    case 'vol-override-save': {
      const key = btn?.dataset?.key;
      if (!key) return;
      const input = btn.closest('tr')?.querySelector('input.cm-vol-override-input');
      if (!input) return;
      const raw = parseFloat(input.value);
      if (!Number.isFinite(raw) || raw < 0) {
        showToast('Override must be a non-negative number', 'warning');
        return;
      }
      if (!Array.isArray(model.channels) || !model.channels[0]) api.backfillChannelsFromLegacy(model);
      const ch = model.channels[0];
      if (!Array.isArray(ch.overrides)) ch.overrides = [];
      const existing = ch.overrides.find(o => o && o.key === key);
      const now = new Date().toISOString();
      if (existing) {
        existing.pinnedValue = raw;
        existing.pinnedAt = now;
      } else {
        ch.overrides.push({ key, pinnedValue: raw, pinnedAt: now });
      }
      _volEditingOverrideKey = null;
      _markCmDirty();
      // Override is channel-only state; legacy fields don't represent it.
      // Phase 3 calc consumers will read overrides via accessors.
      renderSection();
      showToast(`Pinned ${key}: ${Math.round(raw).toLocaleString()}`, 'success');
      return;
    }
    case 'vol-override-remove': {
      const key = btn?.dataset?.key;
      if (!key) return;
      if (!Array.isArray(model.channels) || !model.channels[0]) return;
      const ch = model.channels[0];
      if (Array.isArray(ch.overrides)) {
        ch.overrides = ch.overrides.filter(o => !o || o.key !== key);
      }
      _volEditingOverrideKey = null;
      _markCmDirty();
      renderSection();
      showToast(`Removed override for ${key}`, 'info');
      return;
    }
    case 'linked-refresh':
      // Force re-query of parent_cost_model_id across design-tool tables + scenario family.
      linkedDesigns = null;
      scenarioFamily = null;
      ensureLinkedDesignsLoaded().then(() => renderSection());
      return;
    case 'switch-scenario': {
      // Open the targeted sister scenario via the same load path the landing uses.
      const targetId = Number(btn?.dataset?.targetId);
      if (!targetId || targetId === model.id) return;
      // Warn if there are unsaved changes — they\'ll be discarded by the load.
      if (getIsDirty()) {
        const ok = await showConfirm('You have unsaved changes. Switch scenarios anyway? Unsaved edits will be lost.', { okLabel: 'Switch' });
        if (!ok) return;
      }
      loadModelByCmId(targetId);
      return;
    }
    // S7b (2026-07-28): add-volume / delete-volume cases DELETED — the
    // legacy Volumes table they served was replaced by the channels page
    // (Phase 2.3); zero render sites emit these actions (grep-verified).
    // S7d — channel-key volume sourcing: explicit re-sync per the
    // copy-at-selection ruling. Drift only closes when the user clicks.
    case 'labor-volume-resync': {
      const line = (model.laborLines || [])[idx];
      const resolved = line && line.volume_source ? channelCalc.resolveVolumeSource(model, line.volume_source) : null;
      if (!line || !resolved) return;
      line.volume = Math.round(resolved.value) || 0;
      recomputeLineHours(line);
      showToast(`Volume re-synced from ${resolved.label}`, 'success');
      break;
    }
    case 'labor-volume-resync-all': {
      let resynced = 0;
      (model.laborLines || []).forEach(line => {
        const resolved = line && line.volume_source ? channelCalc.resolveVolumeSource(model, line.volume_source) : null;
        if (!resolved) return;
        const target = Math.round(resolved.value) || 0;
        if (target !== (Number(line.volume) || 0)) {
          line.volume = target;
          recomputeLineHours(line);
          resynced++;
        }
      });
      showToast(resynced ? `${resynced} labor volume${resynced === 1 ? '' : 's'} re-synced from channel figures` : 'All sourced volumes already current', resynced ? 'success' : 'info');
      break;
    }
    // 2026-07-14 — legacy per-line rate diverges from its position: one
    // click adopts the position's wage (full attr re-pull, so employment/
    // markup/burden re-sync too).
    case 'labor-adopt-position-rate': {
      const idx = Number(btn.dataset.idx);
      const line = (model.laborLines || [])[idx];
      const p = line ? ((model.shifts && model.shifts.positions) || []).find(pp => pp.id === line.position_id) : null;
      if (!line || !p) { showToast('Linked position not found', 'error'); return; }
      const before = line.hourly_rate;
      _applyPositionToLine(line, p);
      _markCmDirty();
      renderSection();
      showToast(`Adopted ${escapeHtml(p.name)} — $${Number(before || 0).toFixed(2)} → $${Number(line.hourly_rate || 0).toFixed(2)}/hr`, 'success');
      break;
    }
    case 'add-labor':
      model.laborLines.push({ activity_name: '', volume: 0, base_uph: 0, annual_hours: 0, hourly_rate: 0, burden_pct: 30, employment_type: 'permanent', temp_agency_markup_pct: 0, performance_variance_pct: 0, pricing_bucket: defaultBucketFor('labor') });
      // v2 UI — select the newly added line so the detail pane opens to it
      _selectedLaborIdx = model.laborLines.length - 1;
      _opDrawer = { kind: 'direct', idx: model.laborLines.length - 1 };
      // M5-Operation — let the face follow the new line's area (a fresh
      // line classifies to 'unclassified' until named; pinning the old
      // area would hide the row the user just added).
      _opSelectedArea = null;
      break;
    case 'delete-labor':
      _opDrawer = null;
      model.laborLines.splice(idx, 1);
      // v2 UI — keep selected idx valid after removal
      if (_selectedLaborIdx !== null) {
        if (model.laborLines.length === 0) _selectedLaborIdx = null;
        else if (_selectedLaborIdx >= model.laborLines.length) _selectedLaborIdx = model.laborLines.length - 1;
      }
      break;
    // CM-IMPL-1 (2026-04-26) — Implementation phase / ramp actions
    case 'impl-add-phase': {
      if (!model.implementationTimeline) model.implementationTimeline = createEmptyModel().implementationTimeline;
      const phs = model.implementationTimeline.phases = model.implementationTimeline.phases || [];
      const lastEnd = phs.reduce((mx, p) => Math.max(mx, (p.startWeek || 0) + (p.durationWeeks || 0)), 0);
      phs.push({ id: `phase_${Date.now()}`, name: 'New Phase', startWeek: lastEnd, durationWeeks: 4, owner: '', color: '#64748b' });
      break;
    }
    case 'impl-delete-phase':
      if (model.implementationTimeline && Array.isArray(model.implementationTimeline.phases)) {
        model.implementationTimeline.phases.splice(idx, 1);
      }
      break;
    case 'impl-resize-ramps': {
      const it = model.implementationTimeline;
      if (!it) return;
      const target_n = Math.max(1, Math.min(24, Number(it.rampMonths) || 6));
      const reshape = (arr) => {
        const cur = (arr || []).map(v => Number(v) || 0);
        if (cur.length === target_n) return cur;
        if (cur.length === 0) return Array(target_n).fill(0).map((_, i) => Math.round(40 + (60 * (i + 1) / target_n)));
        const out = [];
        for (let i = 0; i < target_n; i++) {
          const srcIdx = (i / Math.max(1, target_n - 1)) * (cur.length - 1);
          const lo = Math.floor(srcIdx), hi = Math.ceil(srcIdx);
          const f = srcIdx - lo;
          out.push(Math.round(cur[lo] * (1 - f) + cur[hi] * f));
        }
        return out;
      };
      it.volumeRamp = reshape(it.volumeRamp);
      it.headcountRamp = reshape(it.headcountRamp);
      showToast(`Ramp curves resized to ${target_n} months.`, 'success');
      break;
    }
    case 'impl-reset-defaults':
      model.implementationTimeline = createEmptyModel().implementationTimeline;
      showToast('Implementation Timeline reset to defaults.', 'success');
      break;
    case 'add-indirect':
      model.indirectLaborLines.push({ role_name: '', headcount: 0, hourly_rate: 0, burden_pct: 30, pricing_bucket: defaultBucketFor('indirect') });
      break;
    case 'delete-indirect':
      _opDrawer = null;
      model.indirectLaborLines.splice(idx, 1);
      break;
    case 'auto-gen-indirect': {
      // Phase 6 — pull span-of-control from the planning ratios catalog
      // when the flag is on and we have a loaded catalog. Otherwise calc
      // falls back to its legacy hardcoded divisors.
      const prMap = (isPlanningRatiosFlagOn() && planningRatiosCatalog.length)
        ? planningRatios.resolvePlanningRatios(planningRatiosCatalog, planningRatioOverrides, {
            // R12 — vertical now sourced from new dedicated field
            vertical:         (model.projectDetails && (model.projectDetails.vertical || _legacyEnvToVertical(model.projectDetails.environment))) || null,
            // R12 — environment_type passes the storage axis (climate) to planning-ratios
            environment_type: (model.projectDetails && (model.projectDetails.storageEnvironment || _legacyEnvToStorage(model.projectDetails.environment))) || null,
          })
        : null;
      const _priorIndirectCount = (model.indirectLaborLines || []).length;
      model.indirectLaborLines = calc.autoGenerateIndirectLabor(model, { planningRatiosMap: prMap });
      // I-01 — auto-gen paths also need default bucket assignment
      model.indirectLaborLines.forEach(l => { if (!l.pricing_bucket) l.pricing_bucket = defaultBucketFor('indirect'); });
      showToast(
        _priorIndirectCount > 0
          ? `Regenerated Indirect Labor — replaced ${_priorIndirectCount} rows with ${model.indirectLaborLines.length} new.`
          : `Auto-generated ${model.indirectLaborLines.length} Indirect Labor rows.`,
        'success',
      );
      break;
    }
    case 'adopt-house-guidance': {
      const live = refData?.pricingAssumptions || [];
      if (!live.length) { showToast('No live guidance loaded', 'error'); return; }
      showConfirm(
        'Adopt current corporate guidance? This re-pins the house assumptions shown on this project to today\u2019s values. Your escalation inputs (sliders / Setup card) are NOT changed \u2014 adjust those separately if needed.',
        () => {
          model.houseAssumptions = calc.pinHouseAssumptions(live);
          _markCmDirty();
          renderSection();
          showToast('House assumptions re-pinned to current guidance', 'success');
        });
      return;
    }
    case 'toggle-esc-schedule': {
      // Escalation Option B (Brock 2026-07-22) — flip projections between
      // the pinned Y1–Y5 schedules and the flat Y1 knobs. Reprices
      // out-years only (Year 1 multiplier is 1.0 either way).
      model.financial = model.financial || {};
      const on = model.financial.useEscalationSchedules === true;
      model.financial.useEscalationSchedules = !on;
      _markCmDirty();
      renderSection();
      refreshHeaderKpis();
      showToast(!on
        ? 'Projections now compound the pinned Y1–Y5 schedule per category (What-If sliders still override flat).'
        : 'Projections back on the four flat escalation rates — the Y2–Y5 columns are reference only.', 'success');
      return;
    }
    case 'add-equipment':
      // Phase 2a (2026-04-22): new blank rows default to owned_mhe since the
      // default category is 'MHE'. Users re-classify via the Line Type column.
      model.equipmentLines.push({ equipment_name: '', category: 'MHE', line_type: 'owned_mhe', quantity: 1, acquisition_type: 'lease', monthly_cost: 0, acquisition_cost: 0, monthly_maintenance: 0, amort_years: 5, pricing_bucket: defaultBucketFor('equipment') });
      break;
    case 'seasonality-reset': {
      // Brock 2026-04-22 PM — resets the seasonality profile to flat 1/12.
      // Useful when a user loaded a preset and wants to start over.
      // S7 (2026-07-28): was writing legacy model.seasonalityProfile only —
      // on multi-channel models that reset NOTHING the engine reads (channels
      // won the read path). Now resets the ACTIVE channel, dual-write synced.
      if (!Array.isArray(model.channels) || model.channels.length === 0) api.backfillChannelsFromLegacy(model);
      const rsIdx = Math.max(0, model.channels.findIndex(c => c.key === _activeChannelKey));
      model.channels[rsIdx].seasonality = { preset: 'flat', monthly_shares: new Array(12).fill(1/12) };
      _markCmDirty();
      renderSection();
      showToast('Seasonality reset to flat (1/12 per month)', 'info');
      return;
    }
    case 'delete-equipment':
      model.equipmentLines.splice(idx, 1);
      break;
    case 'auto-gen-equipment': {
      // Brock 2026-04-20 — pass MLV so MHE counts use shift-math, not
      // the 1-per-3-total-FTE heuristic that over-sizes 3-shift ops.
      // Falls back cleanly when labor lines don't have mhe_type.
      const mlvForAutoGen = _tryComputeMlvForEquipment();
      const _priorEqCount = (model.equipmentLines || []).length;
      // Item 31 closure (2026-06-11): equipment auto-gen consumes the same
      // planning-ratios catalog as indirect labor (WiFi AP / switch / CCTV
      // densities resolve override > catalog > legacy constants).
      const eqPrMap = (isPlanningRatiosFlagOn() && planningRatiosCatalog.length)
        ? planningRatios.resolvePlanningRatios(planningRatiosCatalog, planningRatioOverrides, {
            vertical:         (model.projectDetails && (model.projectDetails.vertical || _legacyEnvToVertical(model.projectDetails.environment))) || null,
            environment_type: (model.projectDetails && (model.projectDetails.storageEnvironment || _legacyEnvToStorage(model.projectDetails.environment))) || null,
          })
        : null;
      model.equipmentLines = calc.autoGenerateEquipment(model, { mlv: mlvForAutoGen, planningRatiosMap: eqPrMap });
      model.equipmentLines.forEach(l => { if (!l.pricing_bucket) l.pricing_bucket = defaultBucketFor('equipment'); });
      showToast(
        _priorEqCount > 0
          ? `Regenerated Equipment — replaced ${_priorEqCount} rows with ${model.equipmentLines.length} new.`
          : `Auto-generated ${model.equipmentLines.length} Equipment rows.`,
        'success',
      );
      break;
    }
    case 'sync-seasonal-flex':
      syncSeasonalFlex();
      return; // syncSeasonalFlex handles its own renderSection + toast
    case 'set-mlv-year':
      // `idx` carries the year value (0 = All, 1..N = contract year)
      _mlvViewYear = Number.isFinite(idx) && idx >= 0 ? idx : 1;
      renderSection();
      return;
    case 'add-position': {
      if (!model.shifts) model.shifts = {};
      if (!Array.isArray(model.shifts.positions)) model.shifts.positions = [];
      const id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : 'pos_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      _posRecentIds.add(id);
      model.shifts.positions.push({
        id, name: 'New Position', category: 'direct', employment_type: 'permanent',
        hourly_wage: 18.00, annual_salary: 0, temp_markup_pct: 0,
        bonus_pct: null, is_salaried: false, notes: '',
      });
      break;
    }
    case 'delete-position': {
      const positions = (model.shifts && model.shifts.positions) || [];
      if (positions[idx]) {
        const delId = positions[idx].id;
        // Unlink any labor lines pointing at this position
        (model.laborLines || []).forEach(l => { if (l.position_id === delId) l.position_id = null; });
        (model.indirectLaborLines || []).forEach(l => { if (l.position_id === delId) l.position_id = null; });
        if (delId) _expandedPositionIds.delete(delId);
        positions.splice(idx, 1);
      }
      break;
    }
    case 'toggle-unused-positions': {
      _posShowUnused = !_posShowUnused;
      renderSection();
      return; // UI-only state
    }
    case 'toggle-position-salaried': {
      // 2026-12-08: replaces the Salaried? checkbox column. Seeds the other
      // pay basis from the current one (2,080 hrs) so a flip never lands on
      // $0, then re-applies the position to every line using it.
      const positions = (model.shifts && model.shifts.positions) || [];
      const pos = positions[idx];
      if (!pos) break;
      pos.is_salaried = !pos.is_salaried;
      if (pos.is_salaried && !(Number(pos.annual_salary) > 0)) pos.annual_salary = Math.round((Number(pos.hourly_wage) || 0) * 2080);
      if (!pos.is_salaried && !(Number(pos.hourly_wage) > 0)) pos.hourly_wage = Math.round(((Number(pos.annual_salary) || 0) / 2080) * 100) / 100;
      for (const ln of (model.laborLines || []).concat(model.indirectLaborLines || [])) {
        if (ln.position_id === pos.id) _applyPositionToLine(ln, pos);
      }
      break;
    }
    case 'toggle-position-notes': {
      // Brock 2026-04-26 — replaces the old sliver-width inline notes <input>
      // with a per-row collapsible textarea sub-row. Identity by position id
      // (uuid or fallback string) so state survives row reorders within the
      // session. Skip persisting through markDirty — UI-only state.
      const positions = (model.shifts && model.shifts.positions) || [];
      const pos = positions[idx];
      if (!pos) break;
      const pid = pos.id;
      if (!pid) break;
      if (_expandedPositionIds.has(pid)) _expandedPositionIds.delete(pid);
      else _expandedPositionIds.add(pid);
      renderSection();
      // Auto-focus the textarea if we just opened it
      if (_expandedPositionIds.has(pid)) {
        setTimeout(() => {
          const ta = rootEl?.querySelector(`textarea[data-array="shifts.positions"][data-idx="${idx}"][data-field="notes"]`);
          if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
        }, 0);
      }
      return; // already re-rendered, skip the default markDirty branch
    }
    case 'replace-with-standard-positions': {
      // Brock 2026-04-21 pm: wipe the per-project catalog and seed the
      // 43-role standard catalog (Material Handler, Forklift Operator,
      // Ops Supervisor, etc.). Existing labor lines unlink from removed
      // positions — user reselects via dropdown.
      showConfirm(
        `Replace the current Position Catalog with the ${STANDARD_POSITIONS.length}-role standard set?\n\n` +
        `• All existing positions will be removed.\n` +
        `• Labor lines pointing at removed positions will become unlinked — you'll re-pick their role from the dropdown.\n` +
        `• Wages + salaries + benefit load overrides on your current positions will be lost.`,
        { okLabel: 'Replace', danger: true },
      ).then((ok) => {
        if (!ok) return;
        if (!model.shifts) model.shifts = {};
        model.shifts.positions = materializeStandardPositions();
        // Unlink every labor line — the old position_ids no longer exist
        (model.laborLines || []).forEach(l => { l.position_id = null; });
        (model.indirectLaborLines || []).forEach(l => { l.position_id = null; });
        _markCmDirty();
        showToast(`Replaced catalog with ${STANDARD_POSITIONS.length} standard roles. Re-link labor lines via the Position dropdown in the Labor section.`, 'success');
        renderSection();
      });
      return;
    }
    case 'open-equipment-catalog':
      openEquipmentCatalog();
      return; // modal is async, don't re-render the section yet
    case 'goto-section': {
      // Used by the Labor section banner to jump to Labor Factors
      // (section key 'shifts'). See renderLaborFactorsBanner.
      const target = btn && btn.dataset && btn.dataset.section;
      if (target) navigateSection(target);
      return;
    }
    case 'apply-pfd-haircut': {
      // Brock 2026-04-20 — Labor Build-Up Logic doc §2.1/§5.2: the
      // hours-chain was missing the PF&D haircut on UPH. Applying it
      // sets annual_hours = volume / effectiveUPH, which surfaces the
      // ~15% additional hours the doc says you actually need.
      //
      // Opt-in action (not automatic) so existing projects can verify
      // the impact before committing.
      const s = model.shifts || {};
      const utilPct = Number(s.directUtilization) || 85;
      let updated = 0;
      let totalBefore = 0, totalAfter = 0;
      let skippedMost = 0;
      (model.laborLines || []).forEach(line => {
        // P4-3 (2026-07-03): MOST-pushed lines arrive with adjusted_uph
        // (PF&D + productivity already applied by MOST) stored in base_uph
        // and hours already baked. Re-applying the haircut here double-counts
        // the reduction — skip them.
        if (line.most_template_id) { skippedMost++; return; }
        const v = Number(line.volume) || 0;
        const base = Number(line.base_uph) || 0;
        if (v <= 0 || base <= 0) return;
        const eff = effectiveUphForLine(line);
        if (eff <= 0) return;
        totalBefore += line.annual_hours || 0;
        line.annual_hours = v / eff;
        totalAfter += line.annual_hours;
        updated++;
      });
      _markCmDirty();
      const deltaHrs = totalAfter - totalBefore;
      const deltaPct = totalBefore > 0 ? (deltaHrs / totalBefore * 100) : 0;
      const fmtHrs = (n) => Math.round(n).toLocaleString('en-US');
      showToast(
        `Applied PF&D haircut (Direct Utilization ${utilPct}%) to ${updated} lines.` +
        (skippedMost ? ` Skipped ${skippedMost} MOST-sourced line${skippedMost === 1 ? '' : 's'} (PF&D already applied by MOST).` : '') +
        ` Total hours ${fmtHrs(totalBefore)} → ${fmtHrs(totalAfter)} (+${deltaPct.toFixed(1)}%).`,
        'success'
      );
      renderSection();
      return;
    }
    case 'add-overhead':
      model.overheadLines.push({ category: '', description: '', cost_type: 'monthly', monthly_cost: 0, pricing_bucket: defaultBucketFor('overhead') });
      break;
    case 'delete-overhead':
      model.overheadLines.splice(idx, 1);
      break;
    case 'auto-gen-overhead': {
      const _priorOhCount = (model.overheadLines || []).length;
      // Phase 4f: hand the generator the market labor profile so HR/PPE
      // replacement-hire lines use market turnover instead of the 43% hardcode.
      model.overheadLines = calc.autoGenerateOverhead(
        currentMarketLaborProfile ? { ...model, marketLaborProfile: currentMarketLaborProfile } : model);
      model.overheadLines.forEach(l => { if (!l.pricing_bucket) l.pricing_bucket = defaultBucketFor('overhead'); });
      showToast(
        _priorOhCount > 0
          ? `Regenerated Overhead — replaced ${_priorOhCount} rows with ${model.overheadLines.length} new.`
          : `Auto-generated ${model.overheadLines.length} Overhead rows.`,
        'success',
      );
      break;
    }
    case 'add-vas':
      model.vasLines.push({ service: '', rate: 0, volume: 0, pricing_bucket: defaultBucketFor('vas') });
      break;
    case 'delete-vas':
      model.vasLines.splice(idx, 1);
      break;
    case 'add-startup':
      model.startupLines.push({ description: '', one_time_cost: 0, pricing_bucket: defaultBucketFor('startup') });
      break;
    case 'delete-startup':
      model.startupLines.splice(idx, 1);
      break;
    case 'auto-gen-startup': {
      const _priorSuCount = (model.startupLines || []).length;
      model.startupLines = calc.autoGenerateStartup(model);
      model.startupLines.forEach(l => { if (!l.pricing_bucket) l.pricing_bucket = defaultBucketFor('startup'); });
      showToast(
        _priorSuCount > 0
          ? `Regenerated Start-Up — replaced ${_priorSuCount} rows with ${model.startupLines.length} new.`
          : `Auto-generated ${model.startupLines.length} Start-Up rows.`,
        'success',
      );
      break;
    }
    // Pricing Buckets (v2 — taxonomy editor in the Structure phase)
    case 'auto-assign-buckets': {
      // CM-PRC-1 — auto-assign pricing_bucket on every line that doesn't have one.
      const before = JSON.stringify({
        labor: (model.laborLines||[]).map(l=>l.pricing_bucket||null),
        ind:   (model.indirectLaborLines||[]).map(l=>l.pricing_bucket||null),
        eq:    (model.equipmentLines||[]).map(l=>l.pricing_bucket||null),
        ov:    (model.overheadLines||[]).map(l=>l.pricing_bucket||null),
        vas:   (model.vasLines||[]).map(l=>l.pricing_bucket||null),
        st:    (model.startupLines||[]).map(l=>l.pricing_bucket||null),
      });
      const out = calc.autoAssignBuckets(model, { overwrite: false });
      try { showToast(`Auto-assigned ${out.assigned} line${out.assigned===1?'':'s'} (${out.skipped} kept, ${out.unmatched} no match).`, out.assigned > 0 ? 'success' : 'info'); } catch {}
      // P3-3 bonus fix: was bare markDirty() — a ReferenceError (the import is
      // renamed _stateMarkDirty), so this action crashed on every fire.
      _markCmDirty();
      render();
      return;
    }
    case 'add-bucket': {
      model.pricingBuckets = model.pricingBuckets || [];
      // Generate a unique id slug
      const nextId = `bucket_${Date.now().toString(36).slice(-5)}`;
      model.pricingBuckets.push({
        id: nextId,
        name: '',
        type: 'variable',
        uom: 'order',
        rate: 0,
        description: '',
      });
      break;
    }
    case 'delete-bucket': {
      const removed = (model.pricingBuckets || [])[idx];
      model.pricingBuckets.splice(idx, 1);
      // Null out any lines that referenced this bucket so they show up as
      // unassigned in the Pricing section (better than silently re-pointing).
      const reassign = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const l of arr) {
          if (l && l.pricing_bucket === removed?.id) l.pricing_bucket = '';
        }
      };
      reassign(model.laborLines);
      reassign(model.indirectLaborLines);
      reassign(model.equipmentLines);
      reassign(model.overheadLines);
      reassign(model.vasLines);
      reassign(model.startupLines);
      // Clear financial.facilityBucketId if it pointed here
      if (model.financial && model.financial.facilityBucketId === removed?.id) {
        model.financial.facilityBucketId = '';
      }
      break;
    }
    case 'apply-bucket-starter': {
      // Clone the starter template so mutations don't bleed into the const
      model.pricingBuckets = STARTER_PRICING_BUCKETS.map(b => ({ ...b }));
      break;
    }
    case 'jump-to-buckets':
      navigateSection('pricingBuckets');
      return;
    case 'set-var-mode': {
      // CM-VAR-1: switch the Pricing Schedule variance display mode.
      const mode = btn?.dataset?.mode;
      if (mode !== 'pct' && mode !== 'abs' && mode !== 'both') return;
      if (!model.uiPrefs) model.uiPrefs = {};
      model.uiPrefs.varianceMode = mode;
      // Disable the separate-column flag when mode isn't 'both' (it has no meaning).
      if (mode !== 'both') model.uiPrefs.varianceSeparateColumn = false;
      break;
    }
    case 'toggle-var-sep': {
      // CM-VAR-1: flip the separate-column flag (only meaningful in 'both' mode).
      if (!model.uiPrefs) model.uiPrefs = {};
      model.uiPrefs.varianceSeparateColumn = !model.uiPrefs.varianceSeparateColumn;
      break;
    }
    case 'reset-override': {
      // Clear the override rate on a pricing bucket → reverts to recommended.
      // idx is the position in model.pricingBuckets. Set to null (matches the
      // "cleared input" shape that data-field binding produces) rather than 0,
      // so a future "$0 override for free services" edge case can distinguish
      // cleared (null/undefined) from explicit-zero (0).
      const b = (model.pricingBuckets || [])[idx];
      if (b) {
        // Capture the pre-reset shape BEFORE mutating so the audit row can
        // report what the user cleared. Fire-and-forget — audit failures
        // must never block the reset itself.
        const priorRate   = b.rate;
        const priorReason = b.overrideReason;
        const eb = (_pricingAuditSnapshot?.enriched || []).find(e => e.id === b.id);
        writeOverrideAuditEvent({
          action: 'price-override-reset',
          bucket: b,
          oldRate: priorRate,
          newRate: null,
          recommendedRate: eb ? Number(eb.recommendedRate) || 0 : null,
          oldReason: priorReason,
          newReason: null,
        });
        b.rate = null;
        b.overrideReason = null;
        // 2026-04-21 PM (UX nit #3): also clear the explicit-override flag,
        // otherwise a cleared rate=null with flag=true would still show as
        // overridden (a new $0 edge case introduced for free-tier services).
        b.rateExplicitOverride = false;
      }
      break;
    }
    case 'clear-facility-overrides': {
      // CM-FAC-1: wipe all per-deal facility overrides and re-render the section.
      if (model.facility) {
        delete model.facility.overrides;
      }
      // P3-3 bonus fix: was bare markDirty() — ReferenceError, same as above.
      _markCmDirty();
      break;
    }
    case 'cm-launch-wsc': {
      // CM-LAUNCH-UNIFY (2026-04-30 PM s7): the inline 'WSC ->' link and the
      // Facility "Size with Calculator ->" button now both route through the
      // shared `_launchToTool('wsc')` helper so they cannot drift in the
      // future. See helper definition below for the canonical handoff path.
      _launchToTool('wsc');
      return;
    }
    case 'cm-launch-netopt': {
      // CM-LAUNCH-UNIFY (2026-04-30 PM s7): unified through the same helper.
      _launchToTool('netopt');
      return;
    }
    case 'launch-wsc': {
      // CM-LAUNCH-UNIFY (2026-04-30 PM s7): collapsed into _launchToTool.
      // History: Brock 2026-04-20 wired up sessionStorage handoff to survive
      // the WSC mount gap (bus.emit fired before WSC listener was registered).
      // Phase 4 (2026-04-29) extended payload with channel-derived volumes.
      // G12 added the cm-launch-wsc inline link with identical behavior. This
      // s7 cleanup unifies the three call sites onto one helper so future
      // payload-shape or sequencing changes don't drift across them.
      _launchToTool('wsc');
      return;
    }
    case 'reset-most-uph':
      resetMostUph(idx);
      return; // resetMostUph already re-renders
    case 'apply-suggested-sqft': {
      // R14 (2026-04-29) — one-click apply the volume-driven sqft suggestion.
      const v = Number(btn?.dataset?.value);
      if (Number.isFinite(v) && v > 0) {
        model.facility = model.facility || {};
        model.facility.totalSqft = v;
        _markCmDirty();
        showToast(`Total Sqft set to ${v.toLocaleString()} sqft (suggested)`, 'success');
      }
      break;
    }
  }
  _markCmDirty();
  renderSection();
}

// ============================================================
// MOST TEMPLATE → LABOR LINE INTEGRATION (per-row)
// ============================================================

/**
 * Apply (or clear) a MOST template to a specific labor line.
 * Fills most_template_id / most_template_name; auto-fills activity_name if blank,
 * base_uph if unset or still matching a previous template, uom if set on template,
 * process_area + labor_category when we have them. Then recomputes annual_hours.
 * @param {number} idx
 * @param {string} templateId — empty string clears the selection
 */
function applyMostTemplate(idx, templateId) {
  const line = model.laborLines?.[idx];
  if (!line) return;

  if (!templateId) {
    line.most_template_id = '';
    line.most_template_name = '';
    _markCmDirty();
    renderSection();
    return;
  }

  const templates = refData.mostTemplates || [];
  const tpl = templates.find(t => String(t.id) === String(templateId));
  if (!tpl) return;

  // Was the previous base_uph the old template's default? If so, it's safe to
  // overwrite with the new template's default instead of treating it as a manual override.
  const prevTplId = line.most_template_id;
  const prevTpl = prevTplId ? templates.find(t => String(t.id) === String(prevTplId)) : null;
  const prevTplUph = prevTpl ? mostTplUph(prevTpl) : 0;
  const prevWasDefault = prevTpl
    && (line.base_uph || 0) > 0
    && prevTplUph > 0
    && Math.abs((line.base_uph || 0) - prevTplUph) <= 0.5;

  const tplName = mostTplName(tpl);
  const tplUph = mostTplUph(tpl);

  line.most_template_id = tpl.id;
  line.most_template_name = tplName;

  if (!line.activity_name) line.activity_name = tplName;
  if (tpl.process_area && !line.process_area) line.process_area = tpl.process_area;
  if (tpl.labor_category && !line.labor_category) line.labor_category = tpl.labor_category;
  if (tpl.uom && !line.uom) line.uom = tpl.uom;

  // Only overwrite base_uph when it's zero or was the previous template's default.
  if ((line.base_uph || 0) === 0 || prevWasDefault) {
    line.base_uph = tplUph;
  }

  recomputeLineHours(line);

  _markCmDirty();
  if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
  renderSection();
}

/**
 * Reset a labor line's base_uph back to its MOST template default.
 * @param {number} idx
 */
function resetMostUph(idx) {
  const line = model.laborLines?.[idx];
  if (!line || !line.most_template_id) return;
  const tpl = (refData.mostTemplates || []).find(t => String(t.id) === String(line.most_template_id));
  if (!tpl) return;
  const uph = mostTplUph(tpl);
  if (uph <= 0) return; // don't wipe user's uph if template has no uph
  line.base_uph = uph;
  recomputeLineHours(line);
  _markCmDirty();
  renderSection();
}

/**
 * Open a read-only modal showing template details and element breakdown.
 * Elements fetched lazily via api.fetchMostElements on first open for a template.
 * @param {string} templateId
 */
async function openMostTemplateDetail(templateId) {
  if (!rootEl || !templateId) return;
  const tpl = (refData.mostTemplates || []).find(t => String(t.id) === String(templateId));
  if (!tpl) return;

  rootEl.querySelector('#cm-most-detail-modal')?.remove();

  const modal = document.createElement('div');
  modal.id = 'cm-most-detail-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:1000;';

  const header = `
    <div style="padding:20px 24px 12px 24px;border-bottom:1px solid var(--ies-gray-200);">
      <div style="display:flex;align-items:start;gap:12px;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:16px;font-weight:700;">MOST Template — ${mostTplName(tpl) || '—'}</div>
          <div style="font-size:12px;color:var(--ies-gray-400);margin-top:2px;">${tpl.process_area || '—'} · ${tpl.labor_category || '—'} · UOM: ${tpl.uom || '—'}${tpl.wms_transaction ? ` · ${tpl.wms_transaction}` : ''}</div>
        </div>
        <button id="cm-most-detail-close" class="hub-btn hub-btn-sm hub-btn-secondary">✕ Close</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px;">
        <div style="background:var(--ies-gray-50);border-radius:6px;padding:10px 12px;">
          <div style="font-size:10px;color:var(--ies-gray-400);text-transform:uppercase;letter-spacing:0.5px;">Base UPH</div>
          <div style="font-size:22px;font-weight:700;color:var(--ies-blue,#0047AB);">${Math.round(mostTplUph(tpl)).toLocaleString()}</div>
        </div>
        <div style="background:var(--ies-gray-50);border-radius:6px;padding:10px 12px;">
          <div style="font-size:10px;color:var(--ies-gray-400);text-transform:uppercase;letter-spacing:0.5px;">Total TMU</div>
          <div style="font-size:22px;font-weight:700;color:var(--ies-gray-700);">${Math.round(mostTplTmu(tpl)).toLocaleString()}</div>
        </div>
        <div style="background:var(--ies-gray-50);border-radius:6px;padding:10px 12px;">
          <div style="font-size:10px;color:var(--ies-gray-400);text-transform:uppercase;letter-spacing:0.5px;">Equipment</div>
          <div style="font-size:14px;font-weight:700;color:var(--ies-gray-700);margin-top:6px;">${tpl.equipment_type || '—'}</div>
        </div>
      </div>
      ${tpl.description ? `<div style="margin-top:12px;font-size:12px;color:var(--ies-gray-600);line-height:1.5;">${tpl.description}</div>` : ''}
    </div>
  `;

  modal.innerHTML = `
    <div style="background:#fff;border-radius: 10px;width:min(760px,92vw);max-height:82vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,0.2);overflow:hidden;">
      ${header}
      <div id="cm-most-detail-body" style="flex:1;overflow-y:auto;padding:16px 20px;">
        <div style="text-align:center;color:var(--ies-gray-400);font-size:13px;padding:24px;">Loading elements…</div>
      </div>
    </div>
  `;
  rootEl.appendChild(modal);

  const close = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelector('#cm-most-detail-close')?.addEventListener('click', close);

  // Lazy-load elements
  const body = modal.querySelector('#cm-most-detail-body');
  try {
    const elements = await api.fetchMostElements(templateId);
    const sorted = (elements || []).slice().sort((a, b) => mostElSeq(a) - mostElSeq(b));
    if (sorted.length === 0) {
      body.innerHTML = `<div style="padding:24px;text-align:center;color:var(--ies-gray-400);font-size:13px;">No MOST elements defined for this template yet.</div>`;
      return;
    }
    const totalTmu = sorted.reduce((s, e) => s + mostElTmu(e), 0);
    const rows = sorted.map((el, i) => `
      <tr style="${i % 2 ? 'background:var(--ies-gray-50);' : ''}">
        <td style="padding:6px 10px;color:var(--ies-gray-400);">${mostElSeq(el) || (i + 1)}</td>
        <td style="padding:6px 10px;font-weight:500;">${mostElName(el) || '—'}</td>
        <td style="padding:6px 10px;font-family:monospace;font-size:11px;color:var(--ies-gray-500);">${el.most_sequence || '—'}</td>
        <td style="padding:6px 10px;text-align:right;font-weight:600;">${mostElTmu(el) || 0}</td>
        <td style="padding:6px 10px;text-align:center;">${el.is_variable ? `<span style="background:var(--c-warn-bg);color:var(--c-warn-ink);padding:1px 6px;border-radius:4px;font-size:11px;">${el.variable_driver || 'Yes'}</span>` : '<span style="color:var(--ies-gray-300);">—</span>'}</td>
      </tr>
    `).join('');
    body.innerHTML = `
      <div style="font-size:13px;font-weight:600;margin-bottom:8px;">MOST Element Breakdown (${sorted.length} steps)</div>
      <div style="border:1px solid var(--ies-gray-200);border-radius: 10px;overflow:hidden;">
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead><tr style="background:var(--ies-gray-50);">
            <th style="padding:8px 10px;text-align:left;font-size:11px;color:var(--ies-gray-400);">#</th>
            <th style="padding:8px 10px;text-align:left;font-size:11px;color:var(--ies-gray-400);">Element</th>
            <th style="padding:8px 10px;text-align:left;font-size:11px;color:var(--ies-gray-400);">MOST Sequence</th>
            <th style="padding:8px 10px;text-align:right;font-size:11px;color:var(--ies-gray-400);">TMU</th>
            <th style="padding:8px 10px;text-align:center;font-size:11px;color:var(--ies-gray-400);">Variable?</th>
          </tr></thead>
          <tbody>${rows}
            <tr style="background:var(--ies-gray-100);font-weight:700;">
              <td colspan="3" style="padding:8px 10px;text-align:right;">Total TMU</td>
              <td style="padding:8px 10px;text-align:right;">${totalTmu}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    console.warn('[CM] fetchMostElements failed:', err);
    body.innerHTML = `<div style="padding:24px;text-align:center;color:var(--c-danger-strong);font-size:13px;">Could not load elements: ${err?.message || err}</div>`;
  }
}

// ============================================================
// EQUIPMENT CATALOG MODAL — browse ref_equipment and pick items
// ============================================================

/** @type {Array<any>} Cached after first fetch so re-open is instant. */
let catalogCache = null;

/**
 * Find a catalog entry by equipment_name. Returns null if no match.
 * Matching strategy (in order of precedence):
 *   1. Exact case-insensitive match
 *   2. Substring match either direction ("Reach Truck" ⊂ "Reach Truck 300\"")
 *   3. Significant-token overlap — rank by % of line's significant tokens
 *      found in the catalog name. "Sit-down Forklift" matches
 *      "Sit-Down Counterbalance Forklift" (both tokens found) and scores
 *      above "Reach Truck" (no overlap).
 * Loads the catalog lazily.
 */
async function findCatalogMatch(equipmentName) {
  if (!equipmentName) return null;
  if (!catalogCache) {
    try { catalogCache = await api.fetchEquipmentCatalog(); }
    catch (err) { console.warn('[CM] catalog fetch failed on flip:', err); catalogCache = []; }
  }
  const items = Array.isArray(catalogCache) ? catalogCache : [];
  const q = equipmentName.toLowerCase().trim();
  // 1. Exact match
  let hit = items.find(i => (i.name || '').toLowerCase().trim() === q);
  if (hit) return hit;
  // 2. Substring either direction
  hit = items.find(i => {
    const n = (i.name || '').toLowerCase();
    return n && (n.includes(q) || q.includes(n));
  });
  if (hit) return hit;
  // 3. Token-overlap — pick the catalog entry with the highest fraction of
  //    significant tokens matched. Filter out "fluff" words so common
  //    descriptors don't inflate false positives.
  const STOPWORDS = new Set(['the','a','an','and','or','of','in','for','to','with','per','unit','system','each','pack','mobile','portable']);
  const tokens = q.split(/[\s\-_,\/()]+/).filter(t => t.length >= 3 && !STOPWORDS.has(t));
  if (tokens.length === 0) return null;
  let best = null;
  let bestScore = 0;
  for (const item of items) {
    const name = (item.name || '').toLowerCase();
    if (!name) continue;
    const hits = tokens.filter(t => name.includes(t)).length;
    const score = hits / tokens.length;
    // Require ≥50% token overlap so noise matches get rejected.
    if (score >= 0.5 && score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}

/**
 * When a user flips an equipment line's acquisition_type, auto-populate the
 * relevant cost field from the ref_equipment catalog (by name match), so
 * they don't end up with a $0 cost that silently breaks downstream math.
 *
 *   → capital : populate acquisition_cost from catalog.purchase_cost
 *   → lease   : populate monthly_cost from catalog.monthly_lease_cost
 *   → service : populate monthly_cost from catalog.monthly_lease_cost
 *               (service is a monthly fee like lease, with no residual)
 *   → ti      : populate acquisition_cost from catalog.purchase_cost
 *               (TI is a one-time upfront built into facility)
 *
 * Only sets a field if (a) we have a catalog match AND (b) the target field
 * is currently $0 or empty. If the user has already typed a custom cost, we
 * respect it.
 *
 * Returns `true` if any value was changed, `false` otherwise.
 */
async function autoPopulateCostOnAcqTypeFlip(line, newAcqType) {
  if (!line) return false;
  const match = await findCatalogMatch(line.equipment_name);
  if (!match) return false;

  let changed = false;
  const t = (newAcqType || '').toLowerCase();

  if (t === 'capital' || t === 'purchase' || t === 'ti') {
    const cost = Number(match.purchase_cost) || 0;
    if (cost > 0 && (!line.acquisition_cost || Number(line.acquisition_cost) <= 0)) {
      line.acquisition_cost = cost;
      changed = true;
    }
  }
  if (t === 'lease' || t === 'service') {
    const cost = Number(match.monthly_lease_cost) || 0;
    if (cost > 0 && (!line.monthly_cost || Number(line.monthly_cost) <= 0)) {
      line.monthly_cost = cost;
      changed = true;
    }
  }
  // Also refresh useful life from catalog on any flip to capital (affects amort).
  if ((t === 'capital' || t === 'purchase') && match.useful_life_years && !line.amort_years) {
    line.amort_years = Number(match.useful_life_years) || 5;
    changed = true;
  }
  return changed;
}

async function openEquipmentCatalog() {
  if (!rootEl) return;
  // Remove any existing modal
  rootEl.querySelector('#cm-eq-catalog-modal')?.remove();

  // Ensure catalog is loaded
  if (!catalogCache) {
    try {
      catalogCache = await api.fetchEquipmentCatalog();
    } catch (err) {
      console.warn('[CM] fetchEquipmentCatalog failed:', err);
      catalogCache = [];
    }
  }
  const items = Array.isArray(catalogCache) ? catalogCache : [];
  const categories = Array.from(new Set(items.map(i => i.category).filter(Boolean))).sort();

  const modal = document.createElement('div');
  modal.id = 'cm-eq-catalog-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:1000;';

  const renderRows = (query, cat) => {
    const q = (query || '').trim().toLowerCase();
    return items
      .filter(i => !cat || i.category === cat)
      .filter(i => !q || `${i.name} ${i.subcategory || ''} ${i.notes || ''}`.toLowerCase().includes(q))
      .map(i => `
        <tr data-eq-id="${i.id}" style="cursor:pointer;border-bottom:1px solid var(--ies-gray-100);">
          <td style="padding:8px 10px;">
            <div style="font-weight:600;font-size:13px;">${i.name}</div>
            ${i.subcategory ? `<div class="u-cap u-faint">${i.subcategory}</div>` : ''}
          </td>
          <td style="padding:8px 10px;"><span style="font-size:11px;padding:2px 8px;border-radius:12px;background:var(--ies-gray-100);color:var(--ies-gray-600);">${i.category || '—'}</span></td>
          <td style="padding:8px 10px;text-align:right;font-weight:600;">${i.monthly_lease_cost ? '$' + Number(i.monthly_lease_cost).toLocaleString() : '—'}</td>
          <td style="padding:8px 10px;text-align:right;font-weight:600;">${i.purchase_cost ? '$' + Number(i.purchase_cost).toLocaleString() : '—'}</td>
          <td style="padding:8px 10px;text-align:right;">${i.useful_life_years || '—'}</td>
          <td style="padding:8px 10px;font-size:11px;color:var(--ies-gray-500);max-width:280px;">${(i.capacity_description || '')}</td>
        </tr>
      `).join('') || `<tr><td colspan="6" style="padding:24px;text-align:center;color:var(--ies-gray-400);">No items match.</td></tr>`;
  };

  modal.innerHTML = `
    <div style="background:#fff;border-radius: 10px;width:min(960px,92vw);max-height:82vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,0.2);overflow:hidden;">
      <div style="padding:20px 24px 12px 24px;border-bottom:1px solid var(--ies-gray-200);">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <div>
            <div style="font-size:16px;font-weight:700;">Equipment Catalog</div>
            <div style="font-size:12px;color:var(--ies-gray-400);">${items.length} items from the GXO reference catalog — click a row to add it as a new line.</div>
          </div>
          <button id="eq-close" class="hub-btn hub-btn-sm hub-btn-secondary" style="margin-left:auto;">✕ Close</button>
        </div>
        <div class="u-flex">
          <input id="eq-search" class="hub-input" placeholder="Search name, subcategory, notes…" style="flex:1;font-size:13px;" />
          <select id="eq-cat" class="hub-select" style="width:160px;font-size:13px;">
            <option value="">All categories</option>
            ${categories.map(c => `<option value="${c}">${c}</option>`).join('')}
          </select>
        </div>
      </div>
      <div style="flex:1;overflow-y:auto;">
        <table class="u-table">
          <thead style="position:sticky;top:0;background:var(--ies-gray-50);z-index:1;">
            <tr style="border-bottom:2px solid var(--ies-gray-200);">
              <th style="padding:10px;text-align:left;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Equipment</th>
              <th style="padding:10px;text-align:left;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Category</th>
              <th style="padding:10px;text-align:right;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Lease $/mo</th>
              <th style="padding:10px;text-align:right;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Purchase $</th>
              <th style="padding:10px;text-align:right;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Life (yrs)</th>
              <th style="padding:10px;text-align:left;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Capacity / Notes</th>
            </tr>
          </thead>
          <tbody id="eq-tbody">${renderRows('', '')}</tbody>
        </table>
      </div>
    </div>
  `;
  rootEl.appendChild(modal);

  const close = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelector('#eq-close')?.addEventListener('click', close);

  const search = /** @type {HTMLInputElement} */ (modal.querySelector('#eq-search'));
  const catSel = /** @type {HTMLSelectElement} */ (modal.querySelector('#eq-cat'));
  const tbody  = modal.querySelector('#eq-tbody');
  const refresh = () => { if (tbody) tbody.innerHTML = renderRows(search.value, catSel.value); };
  search?.addEventListener('input', refresh);
  catSel?.addEventListener('change', refresh);

  // Row click → fill a new equipment line, close modal, re-render section
  modal.querySelector('#eq-tbody')?.addEventListener('click', (e) => {
    const row = /** @type {HTMLElement} */ (e.target).closest('[data-eq-id]');
    if (!row) return;
    const id = row.getAttribute('data-eq-id');
    const item = items.find(i => i.id === id);
    if (!item) return;
    // Map catalog fields → equipment line shape used by createEmptyModel & renderEquipment
    // Pick a sensible default acquisition type from the catalog shape:
    //   has_lease AND has_purchase → lease (user can flip; purchase cost is pre-populated)
    //   has_purchase only          → capital (build-to-buy items)
    //   has_lease only             → lease
    // Either way, we hydrate BOTH monthly_cost and acquisition_cost from the
    // catalog so a later type-flip finds the value already present.
    const hasLease    = Number(item.monthly_lease_cost) > 0;
    const hasPurchase = Number(item.purchase_cost) > 0;
    const defaultType = hasLease ? 'lease' : (hasPurchase ? 'capital' : 'lease');
    const newLine = {
      equipment_name: item.name || '',
      category: ['MHE','IT','Racking','Dock','Charging','Office','Security','Conveyor'].includes(item.category) ? item.category : 'MHE',
      quantity: 1,
      acquisition_type: defaultType,
      monthly_cost: Number(item.monthly_lease_cost) || 0,
      acquisition_cost: Number(item.purchase_cost) || 0,
      monthly_maintenance: Number(item.monthly_maintenance) || 0,
      amort_years: Number(item.useful_life_years) || 5,
      notes: item.capacity_description || '',
      pricing_bucket: defaultBucketFor('equipment'), // I-01 — don't silently roll into Management Fee
    };
    if (!Array.isArray(model.equipmentLines)) model.equipmentLines = [];
    model.equipmentLines.push(newLine);
    _markCmDirty();
    close();
    renderSection();
  });

  // Focus search on open
  search?.focus();
}

// ============================================================
// TOOLBAR HANDLERS
// ============================================================

async function handleNew() {
  if (getIsDirty() && !(await showConfirm('You have unsaved changes. Start a new model?', { okLabel: 'Start new' }))) return;
  model = setModel(createEmptyModel());
  // House assumptions: pin current corporate guidance + seed escalation
  // defaults — this project keeps these values even if guidance changes.
  ensureHouseAssumptions(true);
  resetDirty();
  // CM-SAVE-1 — Reset save-state on a brand-new model.
  setSavedMeta(null, null);
  refreshSaveStateChip();
  activeSection = 'setup';
  navigateSection('setup');
}

/**
 * House assumptions (2026-06-12): pin corporate pricing_assumptions into the
 * project on creation (seeded defaults) or first save (reference only, for
 * pre-existing projects). Pinned guidance NEVER changes after that except
 * via the explicit "Adopt current guidance" action on the Setup card.
 * @param {boolean} seedDefaults — also seed financial escalation defaults
 *   (new models only)
 * @returns {boolean} true if a pin happened
 */
function ensureHouseAssumptions(seedDefaults) {
  if (model.houseAssumptions) return false;
  const live = refData?.pricingAssumptions;
  if (!Array.isArray(live) || live.length === 0) return false;
  model.houseAssumptions = calc.pinHouseAssumptions(live);
  if (seedDefaults) {
    const seeds = calc.houseGuidanceSeeds(model.houseAssumptions);
    model.financial = model.financial || {};
    if (seeds.laborEscalation  != null) model.financial.laborEscalation  = seeds.laborEscalation;
    if (seeds.annualEscalation != null) model.financial.annualEscalation = seeds.annualEscalation;
    // W3 (2026-07-13): per-category seeds — ride the engine's existing
    // facilityEscPct/equipmentEscPct seams (default was costEscPct).
    if (seeds.facilityEscalation  != null) model.financial.facilityEscalation  = seeds.facilityEscalation;
    if (seeds.equipmentEscalation != null) model.financial.equipmentEscalation = seeds.equipmentEscalation;
    // Escalation Option B (Brock 2026-07-22): NEW models ride the pinned
    // Y1–Y5 schedules; the Y1 flat seeds above remain the fallback + the
    // What-If override base. Existing models opt in via the House card.
    model.financial.useEscalationSchedules = true;
  }
  return true;
}

async function handleSave() {
  try {
    // Lazy pin for projects that predate house-assumption pinning — captures
    // the guidance in force NOW as their baseline (reference only, no reseed).
    ensureHouseAssumptions(false);
    // CM-authoritative pricing (2026-07-04, D1 vocab decision): stamp the
    // engine's steady-state annual revenue/cost onto the model so the api
    // payload builders can lift them into flat columns. Deal financials
    // (hub deal tabs) prefer these over the DM markup heuristic. Fail-soft:
    // a compute error just skips the stamp — save must never be blocked.
    try {
      const hk = computeHeaderKpis({ model, refData, userHasInteracted, whatIfTransient, currentScenario, currentScenarioSnapshots, heuristicOverrides, currentMarketLaborProfile, scenarios });
      const sum = hk?.kpiCtx?.summary;
      if (hk?.ready && sum && (sum.totalRevenue > 0 || sum.totalCost > 0)) {
        model.headlineFacts = {
          totalAnnualRevenue: sum.totalRevenue || 0,
          totalAnnualCost: sum.totalCost || 0,
          source: 'cm-engine',
          computedAt: new Date().toISOString(),
        };
      }
    } catch (err) { console.warn('[CM] headlineFacts stamp failed:', err); }
    let savedRow = null;
    if (model.id) {
      // P3-3 optimistic concurrency (2026-07-03): compare-and-swap on
      // updated_at. If the DB row changed since we loaded it (another user,
      // or a WSC/NetOpt writeback), the guarded update matches 0 rows and
      // we ask before clobbering instead of silently last-write-wins.
      const expected = getLastSavedAt();
      const res = await api.updateModelGuarded(model.id, model, expected);
      if (res.conflict) {
        const when = res.currentUpdatedAt ? new Date(res.currentUpdatedAt).toLocaleString() : 'recently';
        const ok = await showConfirm(
          `This model changed in the database since you loaded it (${when}) — ` +
          'another user or a linked-tool writeback saved a newer copy. Overwrite it with yours?'
        );
        if (!ok) {
          showToast('Save cancelled — use Load to pick up the latest copy.', 'info');
          return;
        }
        savedRow = await api.updateModel(model.id, model); // deliberate overwrite
      } else {
        savedRow = res.row;
      }
    } else {
      const saved = await api.createModel(model);
      model.id = saved.id;
      savedRow = saved;
    }
    resetDirty();
    // CM-SAVE-1 — Capture audit metadata for the toolbar chip.
    let _savedBy = getLastSavedBy();
    try { _savedBy = auth.getUser()?.email || _savedBy || null; } catch { /* ignore — chip falls back to time-only */ }
    // P3-3: store the SERVER updated_at — it is the CAS baseline for the next save.
    setSavedMeta(savedRow?.updated_at || new Date().toISOString(), _savedBy);
    refreshSaveStateChip();
    bus.emit('cm:model-saved', { id: model.id });

    // Phase 1: if the monthly engine flag is on and we have the latest
    // projection bundle in memory, persist the monthly facts + refresh the
    // materialized view. Fire-and-forget so a flaky RPC never blocks save.
    if (typeof window !== 'undefined' && window.COST_MODEL_MONTHLY_ENGINE !== false) {
      const bundle = _lastMonthlyBundle;
      if (bundle && model.id) {
        api.persistMonthlyFacts(model.id, bundle)
          .then(({ wrote }) => ({}))
          .catch(err => { console.warn('[CM] persistMonthlyFacts failed:', err);  });
      }
    }
    // Phase 2 (2026-06-12): persist asset instances + depreciation schedules
    // (capital + TI lines). Fire-and-forget — never blocks the save.
    if (model.id) {
      api.persistCapitalFacts(model.id, calc.buildAssetInstances(model.equipmentLines || []), calc.buildDepreciationSchedule)
        .catch(err => { console.warn('[CM] persistCapitalFacts failed:', err); });
    }
    // 2026-04-30 PM (PL1): return success so callers (notably the Approve
    // handler) can gate follow-up work on whether the save actually landed.
    return true;
  } catch (err) {
    console.error('[CM] Save failed:', err);
    showToast('Save failed: ' + (err?.message || err), 'error');
    return false;
  }
}

/** Cached monthly bundle from the most recent buildYearlyProjections call. */
let _lastMonthlyBundle = null;
export function setLastMonthlyBundle(bundle) { _lastMonthlyBundle = bundle; }

/**
 * Build the monthly bundle on demand so sections other than Summary (notably
 * Timeline) can render without first requiring a Summary roundtrip. Reads the
 * current model/refData/heuristic chain the same way Summary does and caches
 * the result into `_lastMonthlyBundle`.
 */
function ensureMonthlyBundle() {
  if (_lastMonthlyBundle) return _lastMonthlyBundle;
  if (!model) return null;
  try {
    // M2 (2026-07-10) — consume the shared recompute seam. This block was a
    // verbatim copy of renderSummary's pipeline (P1-2: the two MUST agree or
    // persisted monthly facts drift from the Summary P&L — that agreement is
    // now structural).
    const c = computeAll(_computeCtx());
    if (c.monthlyBundle) _lastMonthlyBundle = c.monthlyBundle;
    if (c.projections) _lastProjections = c.projections;
    if (c.calcHeur) _lastCalcHeuristics = c.calcHeur;
    return _lastMonthlyBundle;
  } catch (err) {
    console.warn('[CM] ensureMonthlyBundle failed:', err);
    return null;
  }
}

/**
 * 2026-04-30 PM (PL4) — Regenerate monthly_projections for a sibling scenario
 * without forcing the user to navigate into it.
 *
 * Demo problem: Compare Scenarios reads `cost_model_*_monthly` rows that only
 * get persisted when handleSave runs against a loaded model. Siblings spawned
 * via cloneScenario inherit project_data but get NO monthly facts — so they
 * show $0 across the Compare grid.
 *
 * Approach: model-swap pattern. Stash the module-scope state, swap in the
 * sibling's persisted state, run ensureMonthlyBundle (which reads from those
 * module variables), persist via api.persistMonthlyFacts, then restore the
 * stashed state inside try/finally. Assumes the sibling is on the same deal
 * and market as the currently-loaded view (refData + currentMarketLaborProfile
 * are session-cached for that market). For different-market siblings the
 * labor profile would be wrong but the demo set is always same-market.
 *
 * @param {number} projectId — the sibling project_id (same deal as current view)
 * @returns {Promise<{ wrote: { revenue: number, expense: number, cashflow: number } }>}
 */
async function regenSiblingProjections(projectId) {
  if (!projectId) throw new Error('regenSiblingProjections: projectId required');

  // Fetch the sibling's persisted project row + scenario row.
  const fullProj = await api.getModel(projectId);
  if (!fullProj) throw new Error('Sibling project not found in DB');
  const siblingPd = fullProj.project_data;
  if (!siblingPd) {
    throw new Error('Sibling has legacy schema — open + save it once via the UI first');
  }
  const siblingModel = JSON.parse(JSON.stringify(siblingPd));
  siblingModel.id = projectId;

  const siblingScen = (dealScenarios || []).find(sc => sc.project_id === projectId) || null;

  // 2026-04-30 PM (Step 1A) — close the same-market caveat. If the sibling
  // is on a different market_id than the parent view, fetch ITS labor
  // profile so the calc engine applies the right per-market OT/absence
  // defaults. Same goes for snapshots: if the sibling is approved, pull
  // its frozen snapshots so the regen reflects the snapshot freeze, not
  // live ref_* rates.
  const siblingMarketId = siblingModel?.projectDetails?.market;
  const currentMarketId = currentMarketLaborProfile?.market_id;
  let siblingLaborProfile = currentMarketLaborProfile;
  if (siblingMarketId && siblingMarketId !== currentMarketId) {
    try {
      siblingLaborProfile = await api.fetchLaborMarketProfile(siblingMarketId);
    } catch (err) {
      console.warn('[CM] PL4 fetchLaborMarketProfile failed for sibling, falling back to current:', err);
    }
  }
  let siblingSnapshots = null;
  if (siblingScen?.status === 'approved' && siblingScen.id) {
    try {
      siblingSnapshots = await api.fetchSnapshots(siblingScen.id) || null;
    } catch (err) {
      console.warn('[CM] PL4 fetchSnapshots failed for approved sibling:', err);
    }
  }

  // Stash + swap module-scope state. ensureMonthlyBundle reads from these.
  const savedModel = model;
  const savedScenario = currentScenario;
  const savedSnapshots = currentScenarioSnapshots;
  const savedHOver = heuristicOverrides;
  const savedTransient = whatIfTransient;
  const savedBundle = _lastMonthlyBundle;
  const savedProjections = _lastProjections;
  const savedCalcHeur = _lastCalcHeuristics;
  const savedLaborProfile = currentMarketLaborProfile;

  try {
    model = setModel(siblingModel);
    currentScenario = setCurrentScenario(siblingScen);
    currentScenarioSnapshots = setCurrentScenarioSnapshots(siblingSnapshots);
    heuristicOverrides = setHeuristicOverrides(fullProj.heuristic_overrides || {});
    whatIfTransient = setWhatIfTransient({});
    _lastMonthlyBundle = null; // force ensureMonthlyBundle to rebuild
    _lastProjections = null;
    _lastCalcHeuristics = null;
    currentMarketLaborProfile = setCurrentMarketLaborProfile(siblingLaborProfile);

    const bundle = ensureMonthlyBundle();
    if (!bundle) throw new Error('ensureMonthlyBundle returned null for sibling');

    return await api.persistMonthlyFacts(projectId, bundle);
  } finally {
    // Restore module-scope state regardless of success/failure.
    model = setModel(savedModel);
    currentScenario = setCurrentScenario(savedScenario);
    currentScenarioSnapshots = setCurrentScenarioSnapshots(savedSnapshots);
    heuristicOverrides = setHeuristicOverrides(savedHOver);
    whatIfTransient = setWhatIfTransient(savedTransient);
    _lastMonthlyBundle = savedBundle;
    _lastProjections = savedProjections;
    _lastCalcHeuristics = savedCalcHeur;
    currentMarketLaborProfile = setCurrentMarketLaborProfile(savedLaborProfile);
  }
}

async function handleLoad() {
  // The Load button now returns to the landing page where models are shown as cards.
  // Refreshes the list so any newly-saved model appears.
  try { savedModels = await api.listModels(); } catch {}
  if (getIsDirty() && !(await showConfirm('You have unsaved changes. Leave this model?', { okLabel: 'Leave' }))) return;
  viewMode = 'landing';
  renderCurrentView();
}

// ============================================================
// EXCEL EXPORT — multi-sheet .xlsx via SheetJS CDN (window.XLSX)
// ============================================================

function handleExportExcel() {
  if (!window.XLSX) {
    // C3 (2026-07-22): blocking alert() → non-blocking shared toast.
    showToast('Excel library not loaded. Refresh the page and try again.', 'error');
    return;
  }
  try {
    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const pd = model.projectDetails || {};

    // --- Compute summary (best-effort; if it fails we still export raw data) ---
    let summary = null;
    try {
      const outbound = (model.volumeLines || []).find(v => v.isOutboundPrimary);
      // W2 (2026-07-13): export rides the same channel-aggregate orders
      // basis as the seam (starred line = channel-less fallback).
      const exportChanOrders = channelCalc.getAggregateDerived(model || {}, 'orders');
      // P1-2 (2026-07-02 assessment): export totals carry the same labor
      // basis as the Summary tab (market temp premium / OT / absence /
      // temp-share What-If) — otherwise profile models export stale labor.
      const exportCalcHeur = applySplitMonthBilling(scenarios.resolveCalcHeuristics(
        currentScenario, currentScenarioSnapshots, heuristicOverrides,
        _heurProjectFallbacks(model), whatIfTransient,
      ), model);
      summary = calc.computeSummary({
        shifts: model.shifts,
        facility: model.facility,
        laborLines: model.laborLines || [],
        indirectLaborLines: model.indirectLaborLines || [],
        equipmentLines: model.equipmentLines || [],
        overheadLines: model.overheadLines || [],
        vasLines: model.vasLines || [],
        startupLines: model.startupLines || [],
        contractYears: pd.contractTerm || 5,
        targetMarginPct: (model.financial && model.financial.targetMargin) || 0,
        annualOrders: exportChanOrders > 0 ? exportChanOrders : ((outbound && outbound.volume) || 1),
        facilityRate: 0,
        utilityRate: 0,
        laborOpts: scenarios.resolveSummaryLaborOpts({
          calcHeur: exportCalcHeur, marketLaborProfile: currentMarketLaborProfile,
        }),
      });
    } catch (err) {
      console.warn('[CM] computeSummary failed during export — skipping totals:', err);
    }

    // --- Sheet 1: Summary ---
    const rows = [
      ['IES Cost Model — Export'],
      ['Generated', new Date().toISOString()],
      [],
      ['Project Name',     pd.name || 'Untitled Model'],
      ['Client',           pd.clientName || '—'],
      ['Facility Location',pd.facilityLocation || '—'],
      ['Market',           pd.market || '—'],
      ['Storage Environment', pd.storageEnvironment || _legacyEnvToStorage(pd.environment) || '—'],
      ['Industry Vertical',   pd.vertical           || _legacyEnvToVertical(pd.environment) || '—'],
      ['Contract Term (yrs)', pd.contractTerm || 5],
    ];
    if (summary) {
      rows.push([]);
      rows.push(['— Annual Cost Summary —']);
      rows.push(['Labor Cost',       Math.round(summary.laborCost || 0)]);
      rows.push(['Facility Cost',    Math.round(summary.facilityCost || 0)]);
      rows.push(['Equipment Cost',   Math.round(summary.equipmentCost || 0)]);
      rows.push(['Equipment Capital Amortization', Math.round(summary.equipmentAmort || 0)]);
      rows.push(['Overhead Cost',    Math.round(summary.overheadCost || 0)]);
      rows.push(['VAS Cost',         Math.round(summary.vasCost || 0)]);
      rows.push(['Startup Amortization', Math.round(summary.startupAmort || 0)]);
      rows.push(['Total Annual Cost',    Math.round(summary.totalCost || 0)]);
      rows.push(['Total Annual Revenue', Math.round(summary.totalRevenue || 0)]);
      rows.push(['Target Margin %',      (model.financial && model.financial.targetMargin) || 0]);
      rows.push(['Total FTEs',           (summary.totalFtes || 0).toFixed(1)]);
      rows.push(['Cost per Order',       +(summary.costPerOrder || 0).toFixed(2)]);
      rows.push(['Equipment Capital',    Math.round(summary.equipmentCapital || 0)]);
      rows.push(['Startup Capital',      Math.round(summary.startupCapital || 0)]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Summary');

    // --- Helper: append an object-array sheet, coping with empty lists ---
    const appendObjectSheet = (name, arr, fallbackHeader) => {
      if (!Array.isArray(arr) || arr.length === 0) {
        const ws = XLSX.utils.aoa_to_sheet([[...fallbackHeader], ['— no data —']]);
        XLSX.utils.book_append_sheet(wb, ws, name);
        return;
      }
      const ws = XLSX.utils.json_to_sheet(arr);
      XLSX.utils.book_append_sheet(wb, ws, name);
    };

    // --- Sheets: Volumes / Labor (Direct, Indirect) / Equipment / Overhead / VAS / Startup / Pricing / Shifts ---
    // S7d — export the CHANNELS (the volumes store), not legacy volumeLines.
    appendObjectSheet('Volumes',       channelCalc.buildChannelLineage(model).map(r => ({
      channel: r.name, activity: r.primary.activity, volume: r.primary.value, uom: r.primary.uom,
      annual_units: Math.round(r.primaryAsUnits), annual_orders: Math.round(r.primaryAsOrders),
      annual_pallets: Math.round(r.primaryAsPallets),
      pct_of_outbound: Math.round((r.contributionPctOfOutboundUnits || 0) * 10) / 10,
    })), ['channel','activity','volume','uom','annual_units','annual_orders','annual_pallets','pct_of_outbound']);
    appendObjectSheet('Labor-Direct',  model.laborLines || [],         ['activity_name','process_area','volume','base_uph','hourly_rate','burden_pct']);
    appendObjectSheet('Labor-Indirect',model.indirectLaborLines || [], ['role','hourly_rate','ratio_to_direct','burden_pct']);
    appendObjectSheet('Equipment',     model.equipmentLines || [],     ['equipment_name','category','quantity','acquisition_type','monthly_lease','acquisition_cost','annual_maintenance','amortization_years']);
    appendObjectSheet('Overhead',      model.overheadLines || [],      ['category','annual_cost','driver','notes']);
    appendObjectSheet('VAS',           model.vasLines || [],           ['name','annual_cost']);
    appendObjectSheet('Startup',       model.startupLines || [],       ['category','amount','amortization_years']);
    appendObjectSheet('Pricing',       model.pricingBuckets || [],     ['id','name','type','uom','rate']);

    // --- Shifts block as a short sheet ---
    const s = model.shifts || {};
    const shiftsAOA = [
      ['Shifts per Day',      s.shiftsPerDay || 1],
      ['Hours per Shift',     s.hoursPerShift || 8],
      ['Days per Week',       s.daysPerWeek || 5],
      ['Weeks per Year',      s.weeksPerYear || 52],
      ['Facility Total Sqft', (model.facility && model.facility.totalSqft) || 0],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(shiftsAOA), 'Facility-Shifts');

    // --- Filename: CM_<projectName>_<yyyy-mm-dd>.xlsx, safe-chars only ---
    const safeName = (pd.name || 'Untitled_Model').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `CM_${safeName}_${dateStr}.xlsx`;
    XLSX.writeFile(wb, fileName);
  } catch (err) {
    console.error('[CM] Excel export failed:', err);
    // C3 (2026-07-22): blocking alert() → non-blocking shared toast.
    showToast('Excel export failed: ' + (err.message || 'unknown error'), 'error');
  }
}

// ============================================================
// VALIDATION UI
// ============================================================

function updateValidation() {
  const el = rootEl?.querySelector('#cm-validation');
  if (!el) return;

  // Don't show validation errors until the user starts working, but once a
  // model is loaded with data, swap the onboarding copy for a quiet "saved"
  // signal — "Ready — enter project details to begin" on a fully-loaded
  // Wayfair build reads as stale instructions.
  if (!userHasInteracted) {
    const hasData = !!(model && (
      (model.projectDetails?.name) ||
      (Array.isArray(model.laborLines) && model.laborLines.length) ||
      (Array.isArray(model.pricingBuckets) && model.pricingBuckets.length)
    ));
    if (hasData) {
      el.innerHTML = '<span style="color: var(--ies-gray-500); font-weight: 500;">✓ Loaded — changes auto-validate on edit</span>';
    } else {
      el.innerHTML = '<span style="color: var(--ies-blue); font-weight: 600;">Ready — enter project details to begin</span>';
    }
    return;
  }

  // P1-2 parity (2026-07-27): hand the validator the same labor basis the
  // pricing surfaces use, so its achieved-margin warning judges the rates the
  // user is actually looking at. Best-effort — validation still runs if
  // computeAll throws.
  let _valOpts = {};
  try {
    const _c = computeAll(_computeCtx());
    if (_c && _c.laborOpts) _valOpts = { laborOpts: _c.laborOpts };
  } catch (_) { /* validate on engine defaults */ }
  const warnings = calc.validateModel(model, _valOpts);
  if (warnings.length === 0) {
    el.innerHTML = '<span style="color: var(--ies-green); font-weight: 600;">No issues found</span>';
    return;
  }

  const errors = warnings.filter(w => w.level === 'error').length;
  const warns = warnings.filter(w => w.level === 'warning').length;

  el.innerHTML = `
    <div style="color: ${errors > 0 ? 'var(--ies-red)' : 'var(--ies-yellow)'}; font-weight: 600;">
      ${errors > 0 ? `${errors} error${errors > 1 ? 's' : ''}` : ''}
      ${errors > 0 && warns > 0 ? ', ' : ''}
      ${warns > 0 ? `${warns} warning${warns > 1 ? 's' : ''}` : ''}
    </div>
  `;

  // Update section completion checks
  SECTIONS.forEach(s => {
    const check = rootEl?.querySelector(`#cm-check-${s.key}`);
    if (!check) return;
    const hasError = warnings.some(w => w.area === s.key && w.level === 'error');
    const hasData = sectionHasData(s.key);
    check.classList.toggle('complete', hasData && !hasError);
  });
}

function sectionHasData(key) {
  switch (key) {
    case 'setup': return !!(model.projectDetails?.name);
    // S7b (2026-07-28): channels are the volumes store — legacy volumeLines
    // only exists as the channels[0] mirror + labor-picker source rows.
    case 'volumes': return channelCalc.getOutboundChannels(model).some(c => (Number(c.primary?.value) || 0) > 0)
      || (model.volumeLines || []).length > 0;
    case 'facility': return (model.facility?.totalSqft || 0) > 0;
    case 'shifts': return true; // defaults always valid
    case 'labor': return model.laborLines.length > 0;
    case 'equipment': return model.equipmentLines.length > 0;
    case 'overhead': return model.overheadLines.length > 0;
    case 'financial': return (model.financial?.targetMargin || 0) > 0;
    default: return false;
  }
}

// ============================================================
// MOST → CM INTEGRATION
// ============================================================

/**
 * Handle incoming labor lines from MOST tool.
 * Merges or replaces CM laborLines with MOST-derived data.
 * @param {import('../most-standards/types.js?v=20260418-sM').MostToCmPayload} payload
 */
function handleMostPush(payload) {
  if (!payload?.laborLines?.length) return;

  // Replace any existing MOST-sourced lines (by template_id), keep manual ones
  const manualLines = model.laborLines.filter(l => !l.most_template_id);
  const mostLines = payload.laborLines.map(l => ({
    activity_name: l.activity_name || '',
    process_area: l.process_area || '',
    labor_category: l.labor_category || 'manual',
    volume: l.volume || 0,
    base_uph: l.base_uph || 0,
    annual_hours: l.annual_hours || 0,
    hourly_rate: l.hourly_rate || 0,
    burden_pct: l.burden_pct || 30,
    most_template_id: l.most_template_id || '',
    most_template_name: l.most_template_name || '',
  }));

  model.laborLines = [...manualLines, ...mostLines];
  _markCmDirty();
  // Navigate to labor section to show the result
  navigateSection('labor');
  updateValidation();

}

// ============================================================
// WSC → CM INTEGRATION
// ============================================================

/**
 * Handle incoming facility data from Warehouse Sizing Calculator.
 * Populates CM facility section fields.
 * @param {import('../warehouse-sizing/types.js?v=20260418-sL').WscToCmPayload} payload
 */
function handleWscPush(payload) {
  if (!payload) return;

  // If WSC fired this while we were still on the landing view, enter the editor
  // with a fresh model first — otherwise navigateSection is a no-op.
  if (viewMode === 'landing') {
    model = setModel(createEmptyModel());
    resetDirty();
    userHasInteracted = setUserHasInteracted(false);
    activeSection = 'facility';
    viewMode = 'editor';
  }

  model.facility = model.facility || {};
  // WSC-J1 (2026-04-25): mirror of the sessionStorage handoff branch above.
  if (payload.totalSqft)        model.facility.totalSqft = payload.totalSqft;
  if (payload.storageSqft)      model.facility.storageSqft = payload.storageSqft;
  if (payload.clearHeight)      model.facility.clearHeight = payload.clearHeight;
  if (payload.buildingWidth)    model.facility.buildingWidth = payload.buildingWidth;
  if (payload.buildingDepth)    model.facility.buildingDepth = payload.buildingDepth;
  if (payload.dockDoors)        model.facility.dockDoors = payload.dockDoors;
  if (payload.inboundDoors)     model.facility.inboundDoors = payload.inboundDoors;
  if (payload.outboundDoors)    model.facility.outboundDoors = payload.outboundDoors;
  if (payload.officeSqft)       model.facility.officeSqft = payload.officeSqft;
  if (payload.stagingSqft)      model.facility.stagingSqft = payload.stagingSqft;
  if (payload.palletPositions)  model.facility.palletPositions = payload.palletPositions;
  if (payload.sfPerPosition)    model.facility.sfPerPosition = payload.sfPerPosition;
  if (payload.peakUnitsPerDay)  model.facility.peakUnitsPerDay = payload.peakUnitsPerDay;

  _markCmDirty();
  if (viewMode === 'editor') {
    navigateSection('facility');
    updateValidation();
  } else {
    renderCurrentView();
  }

}

// ============================================================
// NetOpt -> CM INTEGRATION
// ============================================================

/**
 * Handle incoming network scenario from Network Optimizer.
 * Seeds Volumes (Outbound Orders) with totalAnnualDemand and stashes
 * transport / facility / handling cost benchmarks on the model so the
 * Cost Model author can validate their own bottom-up math against the
 * upstream network design.
 */
function handleNetOptPush(payload) {
  if (!payload) return;

  if (viewMode === 'landing') {
    model = setModel(createEmptyModel());
    resetDirty();
    userHasInteracted = setUserHasInteracted(false);
    viewMode = 'editor';
  }

  const demand = Number(payload.totalAnnualDemand) || 0;
  if (demand > 0) {
    // S7d (2026-07-28): write the PRIMARY CHANNEL, not legacy volumeLines.
    // The old seed wrote the legacy starred row — a field the engine
    // stopped reading in Phase 3, so on channel-backed models a NetOpt
    // push silently updated nothing. Channels are the volumes store.
    if (!Array.isArray(model.channels) || model.channels.length === 0) api.backfillChannelsFromLegacy(model);
    const pc = model.channels[0];
    pc.name = pc.archetypeId ? pc.name : (pc.name || 'Outbound');
    pc.primary = {
      ...(pc.primary || {}),
      value: demand,
      uom: 'orders',
      activity: 'outbound',
      source: 'netopt', // CM-VOL-3 — renders as the ⇄ linked pill
    };
  }

  model.netoptBenchmark = {
    sourceScenario: payload.sourceScenario || 'NetOpt scenario',
    transportCost: Number(payload.transportCost) || 0,
    facilityCost:  Number(payload.facilityCost)  || 0,
    handlingCost:  Number(payload.handlingCost)  || 0,
    totalCost:     Number(payload.totalCost)     || 0,
    openFacilities: Number(payload.openFacilities) || 0,
    receivedAt: Date.now(),
  };

  _markCmDirty();
  navigateSection('volumes');
  updateValidation();

}

// ============================================================
// HELPERS
// ============================================================

// ============================================================
// LANDING PAGE — saved-scenarios grid + "+ Create New Model" CTA
// ============================================================

function renderLanding() {
  applyToolCrumb(''); // R1: back at landing — drop the model crumb
  const count = savedModels.length;
  // ref_markets primary key is `id` (uuid) with a `name` column; the fallback shape
  // uses market_id/name. Build a lookup that works for either shape.
  const marketById = {};
  (refData.markets || DEMO_MARKETS_FALLBACK).forEach(m => {
    const key = m.market_id || m.id;
    const label = m.name || m.market_name || m.abbr || key;
    if (key) marketById[key] = label;
  });
  // UX-1 D2 (2026-07-03): active deal context chip — shows the hub-wide
  // binding and lets the user drop it. Groups for the active deal sort first.
  const _dcCtx = dealContext.getActive();
  const _dcDeal = _dcCtx ? (savedDeals || []).find(d => String(d.id) === _dcCtx.id) : null;
  const _dcLabel = _dcCtx ? (_dcCtx.name || _dcDeal?.deal_name || _dcCtx.id) : '';
  return `
    <div style="padding:32px;max-width:1280px;margin:0 auto;">
      <a href="#designtools" style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--ies-gray-500);text-decoration:none;margin-bottom:8px;" onmouseover="this.style.color='#ff3a00'" onmouseout="this.style.color='var(--ies-gray-500)'">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        Back to Design Tools
      </a>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;">
        <div>
          <h2 class="text-page" style="margin:0 0 4px 0;">Cost Model Builder</h2>
          <div style="font-size:13px;color:var(--ies-gray-400);">
            ${count === 0 ? 'Build a new pricing model from scratch.' : `${count} saved model${count === 1 ? '' : 's'} — pick one to continue, or start fresh.`}
          </div>
          ${_dcCtx ? `
          <div style="margin-top:10px;display:inline-flex;align-items:center;gap:8px;font-size:12px;background:#fff7f5;border:1px solid #ffd9cf;border-radius:16px;padding:4px 12px;">
            <span class="u-muted">Working in deal:</span>
            <span style="font-weight:700;color:var(--ies-navy);">${escapeHtml(_dcLabel)}</span>
            ${_dcCtx.siteId && _dcCtx.siteName ? `<span class="u-muted">·</span><span style="font-weight:600;color:var(--ies-gray-600);" title="Site binding — new models save attached to this site">${escapeHtml(_dcCtx.siteName)}</span>` : ''}
            <button data-dc-clear title="Clear deal binding — new models will start unassigned" style="border:none;background:none;cursor:pointer;color:var(--ies-gray-400);font-weight:700;font-size:12px;line-height:1;">✕</button>
          </div>` : ''}
        </div>
        <button class="hub-btn hub-btn-primary u-bold" id="cm-create-new">+ Create New Model</button>
      </div>

      ${count === 0 ? `
        <div class="hub-card" style="padding:48px;text-align:center;border:2px dashed var(--ies-gray-200);">
          <div style="margin-bottom:12px;">${icon('chart', {size:36})}</div>
          <div style="font-size:16px;font-weight:700;margin-bottom:6px;">No saved models yet</div>
          <div style="font-size:13px;color:var(--ies-gray-400);margin-bottom:20px;">Start a pricing model to compute labor, equipment, overhead, and P&amp;L for a facility.</div>
          <button class="hub-btn hub-btn-primary" id="cm-create-new-alt" onclick="document.getElementById('cm-create-new').click()">+ Create New Model</button>
        </div>
      ` : (() => {
        // CM-LND-1 (2026-04-25): group saved models by linked deal so users
        // can collapse families of scenarios. Models with no deal id get
        // their own "Unassigned" group at the bottom. Collapse state is
        // persisted in localStorage so it survives navigation.
        const dealById = {};
        (savedDeals || []).forEach(d => { if (d?.id) dealById[d.id] = d; });
        const groups = new Map();
        for (const m of savedModels) {
          const key = m.deal_deals_id || '__unassigned__';
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(m);
        }
        // Read collapse state
        let collapsed = {};
        try { collapsed = JSON.parse(localStorage.getItem('cm-deal-group-collapsed') || '{}'); } catch {}
        // Sort groups: real deals first (by deal_name), unassigned last
        const orderedKeys = [...groups.keys()].sort((a, b) => {
          if (a === '__unassigned__') return 1;
          if (b === '__unassigned__') return -1;
          // Active deal context group first (UX-1 D2).
          if (_dcCtx) {
            if (a === _dcCtx.id && b !== _dcCtx.id) return -1;
            if (b === _dcCtx.id && a !== _dcCtx.id) return 1;
          }
          const an = (dealById[a]?.deal_name || a).toLowerCase();
          const bn = (dealById[b]?.deal_name || b).toLowerCase();
          return an < bn ? -1 : an > bn ? 1 : 0;
        });
        // Compact chip used inside renderFamilyCard for each child scenario.
        const renderScenarioChip = (m) => {
          const safeName = (m.name || 'Untitled Model').replace(/"/g, '&quot;');
          const sc = (Array.isArray(m.cost_model_scenarios) ? m.cost_model_scenarios[0] : (m.cost_model_scenarios || null));
          const labelRaw = (sc?.scenario_label || m.scenario_label || '').toString().trim() || 'Scenario';
          const status = sc?.status || 'draft';
          const statusBg = status === 'approved' ? 'rgba(22,163,74,0.10)'
                          : status === 'rejected' ? 'rgba(220,38,38,0.10)'
                          : 'var(--ies-gray-100)';
          const statusFg = status === 'approved' ? '#16a34a'
                          : status === 'rejected' ? '#dc2626'
                          : 'var(--ies-gray-500)';
          const marginRaw = Number(m.target_margin_pct);
          const marginDisp = Number.isFinite(marginRaw) && marginRaw > 0 ? `${marginRaw.toFixed(1)}%` : '—';
          const sqftRaw = Number(m.facility_sqft);
          const sqftDisp = Number.isFinite(sqftRaw) && sqftRaw > 0
            ? (sqftRaw >= 1000 ? `${(sqftRaw/1000).toLocaleString(undefined,{maximumFractionDigits:0})}K SF` : `${sqftRaw.toLocaleString()} SF`)
            : null;
          return `
            <div class="cm-family-chip" data-cm-card="${m.id}" data-cm-name="${safeName}"
                 title="Open ${labelRaw}"
                 style="padding:8px 10px;border:1px solid var(--ies-gray-200);border-radius:8px;background:#fff;cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:all 0.12s;">
              <div class="u-row-tight">
                <span style="font-size:11px;font-weight:700;color:var(--ies-navy);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${labelRaw}</span>
                <span style="font-size:9px;padding:1px 6px;border-radius:8px;background:${statusBg};color:${statusFg};font-weight:700;text-transform:uppercase;letter-spacing:0.04em;">${status}</span>
              </div>
              <div style="display:flex;gap:10px;font-size:10px;color:var(--ies-gray-500);">
                <span><span style="color:var(--ies-gray-400);">Margin</span> <strong style="color:var(--ies-navy);">${marginDisp}</strong></span>
                ${sqftDisp ? `<span><span style=\"color:var(--ies-gray-400);\">${sqftDisp}</span></span>` : ''}
              </div>
            </div>
          `;
        };

        // Family card: baseline header + child-scenario chip strip. Uses the same
        // visual language as the solo renderCard but reserves a footer for chips.
        const renderFamilyCard = (fam) => {
          const m = fam.baseline;
          const updated = m.updated_at ? new Date(m.updated_at) : null;
          const updatedStr = updated ? updated.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
          const market = m.market_id ? (marketById[m.market_id] || m.market_id) : null;
          const safeName = (m.name || 'Untitled Model').replace(/"/g, '&quot;');
          const sqftRaw = Number(m.facility_sqft);
          const sqftDisp = Number.isFinite(sqftRaw) && sqftRaw > 0
            ? (sqftRaw >= 1000 ? `${(sqftRaw/1000).toLocaleString(undefined,{maximumFractionDigits:0})}K` : sqftRaw.toLocaleString())
            : null;
          const marginRaw = Number(m.target_margin_pct);
          const marginDisp = Number.isFinite(marginRaw) && marginRaw > 0 ? `${marginRaw.toFixed(1)}%` : null;
          const childCount = fam.children.length;
          // Sort children by created_at ascending so the chip order is stable.
          const sortedChildren = [...fam.children].sort((a, b) => {
            const ad = a.created_at ? new Date(a.created_at).getTime() : 0;
            const bd = b.created_at ? new Date(b.created_at).getTime() : 0;
            return ad - bd;
          });
          return `
            <div class="hub-card cm-landing-card cm-landing-family" data-cm-card="${m.id}" data-cm-name="${safeName}" draggable="true"
                 style="padding:16px;cursor:pointer;transition:all 0.15s;border:1px solid var(--ies-blue);position:relative;display:flex;flex-direction:column;gap:12px;">
              <!-- Family ribbon: distinguishes from solo cards -->
              <div style="position:absolute;top:-1px;left:-1px;right:-1px;height:3px;background:var(--ies-blue);border-radius:8px 8px 0 0;"></div>
              <button class="cm-landing-duplicate" data-cm-duplicate="${m.id}" data-cm-name="${safeName}" draggable="false"
                      title="Duplicate the baseline model"
                      style="position:absolute;top:8px;right:36px;width:24px;height:24px;padding:0;display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:var(--ies-gray-300);cursor:pointer;border-radius:4px;font-size:13px;">⎘</button>
              <button class="cm-landing-delete" data-cm-delete="${m.id}" data-cm-name="${safeName}" draggable="false"
                      title="Delete the baseline model"
                      style="position:absolute;top:8px;right:8px;width:24px;height:24px;padding:0;display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:var(--ies-gray-300);cursor:pointer;border-radius:4px;font-size:14px;">✕</button>
              <!-- Baseline header -->
              <div>
                <div style="font-size:14px;font-weight:700;margin-bottom:4px;color:var(--ies-navy);padding-right:24px;">${m.name || 'Untitled Model'}</div>
                <div style="font-size:12px;color:var(--ies-gray-500);margin-bottom:10px;">${m.client_name || '<span style=\"color:var(--ies-gray-300);\">No client</span>'}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
                  <span title="Baseline scenario" style="font-size:10px;padding:2px 8px;border-radius:12px;background:rgba(0,71,171,0.12);color:var(--ies-blue);font-weight:700;letter-spacing:0.02em;">★ Baseline</span>
                  ${market ? `<span style=\"font-size:10px;padding:2px 8px;border-radius:12px;background:var(--ies-gray-100);color:var(--ies-gray-600);\">${market}</span>` : ''}
                </div>
                ${(sqftDisp || marginDisp) ? `
                  <div style=\"display:flex;gap:14px;margin-bottom:8px;font-size:11px;color:var(--ies-gray-500);\">
                    ${sqftDisp ? `<div><span style=\"color:var(--ies-gray-400);\">Facility</span> <strong style=\"color:var(--ies-navy);\">${sqftDisp} SF</strong></div>` : ''}
                    ${marginDisp ? `<div><span style=\"color:var(--ies-gray-400);\">Margin</span> <strong style=\"color:var(--ies-navy);\">${marginDisp}</strong></div>` : ''}
                  </div>
                ` : ''}
                <div class="u-cap u-faint">Updated ${updatedStr}</div>
              </div>
              <!-- Scenario chip strip -->
              <div style="border-top:1px dashed var(--ies-gray-200);padding-top:10px;">
                <div style="font-size:11px;color:var(--ies-gray-500);margin-bottom:6px;font-weight:600;letter-spacing:0.02em;text-transform:uppercase;">${childCount} scenario${childCount === 1 ? '' : 's'}</div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px;">
                  ${sortedChildren.map(renderScenarioChip).join('')}
                </div>
              </div>
            </div>
          `;
        };

        const renderCard = (m) => {
          const updated = m.updated_at ? new Date(m.updated_at) : null;
          const updatedStr = updated ? updated.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
          const market = m.market_id ? (marketById[m.market_id] || m.market_id) : null;
          const safeName = (m.name || 'Untitled Model').replace(/"/g, '&quot;');
          // 2026-04-27: surface scenario_label + sqft + margin so cards differentiate
          // when one deal has multiple scenarios (e.g., baseline / pessimistic / optimistic).
          const rawLabel = (m.scenario_label || '').toString().trim();
          const labelDisp = rawLabel ? rawLabel : 'Baseline';
          const isBaseline = !rawLabel || /^baseline$/i.test(rawLabel);
          const labelBg = isBaseline ? 'var(--ies-gray-100)' : 'rgba(0,71,171,0.10)';
          const labelFg = isBaseline ? 'var(--ies-gray-600)' : 'var(--ies-blue)';
          const sqftRaw = Number(m.facility_sqft);
          const sqftDisp = Number.isFinite(sqftRaw) && sqftRaw > 0
            ? (sqftRaw >= 1000 ? `${(sqftRaw/1000).toLocaleString(undefined,{maximumFractionDigits:0})}K` : sqftRaw.toLocaleString())
            : null;
          const marginRaw = Number(m.target_margin_pct);
          const marginDisp = Number.isFinite(marginRaw) && marginRaw > 0 ? `${marginRaw.toFixed(1)}%` : null;
          return `
            <div class="hub-card cm-landing-card" data-cm-card="${m.id}" data-cm-name="${safeName}" draggable="true" style="padding:16px;cursor:pointer;transition:all 0.15s;border:1px solid var(--ies-gray-200);position:relative;">
              <button class="cm-landing-duplicate" data-cm-duplicate="${m.id}" data-cm-name="${safeName}" draggable="false"
                      title="Duplicate this model"
                      style="position:absolute;top:8px;right:36px;width:24px;height:24px;padding:0;display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:var(--ies-gray-300);cursor:pointer;border-radius:4px;font-size:13px;">
                ⎘
              </button>
              <button class="cm-landing-delete" data-cm-delete="${m.id}" data-cm-name="${safeName}" draggable="false"
                      title="Delete this model"
                      style="position:absolute;top:8px;right:8px;width:24px;height:24px;padding:0;display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:var(--ies-gray-300);cursor:pointer;border-radius:4px;font-size:14px;">
                ✕
              </button>
              <div style="font-size:14px;font-weight:700;margin-bottom:4px;color:var(--ies-navy);padding-right:24px;">${m.name || 'Untitled Model'}</div>
              <div style="font-size:12px;color:var(--ies-gray-500);margin-bottom:10px;">${m.client_name || '<span style=\"color:var(--ies-gray-300);\">No client</span>'}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
                <span title="Scenario" style="font-size:10px;padding:2px 8px;border-radius:12px;background:${labelBg};color:${labelFg};font-weight:700;letter-spacing:0.02em;">${labelDisp}</span>
                ${market ? `<span style="font-size:10px;padding:2px 8px;border-radius:12px;background:var(--ies-gray-100);color:var(--ies-gray-600);">${market}</span>` : ''}
              </div>
              ${(sqftDisp || marginDisp) ? `
                <div style="display:flex;gap:14px;margin-bottom:10px;font-size:11px;color:var(--ies-gray-500);">
                  ${sqftDisp ? `<div><span style=\"color:var(--ies-gray-400);\">Facility</span> <strong style=\"color:var(--ies-navy);\">${sqftDisp} SF</strong></div>` : ''}
                  ${marginDisp ? `<div><span style=\"color:var(--ies-gray-400);\">Margin</span> <strong style=\"color:var(--ies-navy);\">${marginDisp}</strong></div>` : ''}
                </div>
              ` : ''}
              <div class="u-cap u-faint">Updated ${updatedStr}</div>
            </div>
          `;
        };
        return orderedKeys.map(key => {
          const items = groups.get(key) || [];
          const deal = dealById[key];
          const heading = key === '__unassigned__' ? 'Unassigned' : (deal?.deal_name || 'Untitled deal');
          const subtitle = key === '__unassigned__'
            ? 'Models not linked to a deal'
            : (deal?.client_name ? deal.client_name : '');
          const isOpen = !collapsed[key];
          return `
            <details data-cm-deal-group="${key}" ${isOpen ? 'open' : ''} style="margin-bottom:18px;">
              <summary style="cursor:pointer;padding:8px 12px;background:var(--ies-gray-50);border:1px solid var(--ies-gray-200);border-radius:8px;display:flex;align-items:center;justify-content:space-between;user-select:none;">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="font-size:14px;font-weight:700;color:var(--ies-navy);">${heading}</span>
                  ${subtitle ? `<span style="font-size:12px;color:var(--ies-gray-500);">· ${subtitle}</span>` : ''}
                </div>
                <span style="font-size:11px;color:var(--ies-gray-500);background:var(--ies-gray-100);padding:2px 8px;border-radius:10px;">${items.length} model${items.length === 1 ? '' : 's'}</span>
              </summary>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px;margin-top:14px;">
                ${(() => {
                  // Group models by scenario family. Family key = root baseline scenario id;
                  // children resolve via parent_scenario_id chain. Models with no scenario
                  // record (legacy duplicates) render as solo cards via the existing renderCard.
                  const scenById = new Map();
                  for (const m of items) {
                    const sc = (Array.isArray(m.cost_model_scenarios) ? m.cost_model_scenarios[0] : (m.cost_model_scenarios || null));
                    if (sc) scenById.set(sc.id, { model: m, sc });
                  }
                  const families = new Map(); // key -> { baseline, children: [], rootSc }
                  const solo = [];
                  for (const m of items) {
                    const sc = (Array.isArray(m.cost_model_scenarios) ? m.cost_model_scenarios[0] : (m.cost_model_scenarios || null));
                    if (!sc) { solo.push(m); continue; }
                    let rootSc = sc;
                    let guard = 0;
                    while (rootSc.parent_scenario_id && scenById.has(rootSc.parent_scenario_id) && guard++ < 10) {
                      rootSc = scenById.get(rootSc.parent_scenario_id).sc;
                    }
                    const key = rootSc.id;
                    if (!families.has(key)) families.set(key, { baseline: null, children: [], rootSc });
                    const fam = families.get(key);
                    if (sc.id === rootSc.id) fam.baseline = m;
                    else fam.children.push(m);
                  }
                  // Render. Family with baseline → renderFamilyCard. Family with only orphan
                  // children (baseline filtered/deleted) → render each child as solo.
                  const out = [];
                  for (const fam of families.values()) {
                    if (fam.baseline) {
                      out.push(renderFamilyCard(fam));
                    } else {
                      for (const c of fam.children) out.push(renderCard(c));
                    }
                  }
                  for (const m of solo) out.push(renderCard(m));
                  return out.join('');
                })()}
              </div>
            </details>
          `;
        }).join('');
      })()}
    </div>
    <style>
      .cm-landing-card:hover { border-color: var(--ies-blue) !important; box-shadow: 0 2px 8px rgba(0,71,171,0.08); transform: translateY(-1px); }
      .cm-landing-delete:hover { color: #e23d3d !important; background: rgba(226,61,61,0.08) !important; }
      .cm-landing-duplicate:hover { color: var(--ies-blue) !important; background: rgba(0,71,171,0.08) !important; }
      /* CM-LND-2 — drag-to-reassign visuals */
      .cm-landing-card[draggable="true"] { cursor: grab; }
      .cm-landing-card[draggable="true"]:active { cursor: grabbing; }
      .cm-landing-card.cm-landing-card--dragging { opacity: 0.4; }
      details[data-cm-deal-group] > summary.cm-landing-group--dragover {
        background: var(--c-info-soft) !important;
        border-color: var(--ies-blue) !important;
        box-shadow: 0 0 0 2px rgba(0,71,171,0.18) inset;
      }
      details[data-cm-deal-group] > summary.cm-landing-group--dragover::after {
        content: "Drop to move here";
        font-size: 11px;
        font-weight: 600;
        color: var(--ies-blue);
        margin-left: 12px;
      }
    </style>
  `;
}

/**
 * Brock 2026-04-20 — Labor Factors migration.
 *
 * Walks existing labor lines and creates a position catalog by clustering
 * on (activity_name, hourly_rate, employment_type). Assigns position_id to
 * each line. Idempotent: if positions already exist, only fills in missing
 * position_ids on any unmapped lines.
 *
 * Indirect labor lines also get positions (category = 'indirect') so the
 * Labor Factors catalog is comprehensive.
 */
function migrateLaborLinesToPositions(m) {
  if (!m) return;
  if (!m.shifts) m.shifts = {};
  // Brock 2026-04-21 pm: PTO + Holiday are primary hour-based inputs
  // (default 80 / 64). Legacy % fields migrate to hours if present; else
  // default. ptoPct + holidayPct are then derived (2080-based fractions)
  // for calc-layer compat — ui.js keeps them in sync on every render.
  const s = m.shifts;
  if (s.ptoHoursPerYear == null) {
    const legacyPct = Number(s.ptoPct);
    s.ptoHoursPerYear = (Number.isFinite(legacyPct) && legacyPct > 0)
      ? Math.round(legacyPct / 100 * 2080)
      : 80; // 10 days × 8 hrs
  }
  if (s.holidayHoursPerYear == null) {
    const legacyPct = Number(s.holidayPct);
    s.holidayHoursPerYear = (Number.isFinite(legacyPct) && legacyPct > 0)
      ? Math.round(legacyPct / 100 * 2080)
      : 64; // 8 holidays × 8 hrs
  }
  if (s.directUtilization == null) s.directUtilization = 85;
  // holidayTreatment retired — always reduce_hours. Legacy data can remain,
  // calc engine ignores it.

  if (!Array.isArray(m.shifts.positions)) m.shifts.positions = [];
  // Brock 2026-04-21 pm (sandbox confirmation): auto-migrate every project
  // to the 44-role standard catalog exactly once. Catalog version flag on
  // the shifts blob gates re-seeding so user edits stick on subsequent
  // loads. Existing labor lines keyword-match to the closest standard role
  // (Receive → Receiver, Each pick → Each Picker, etc.) so they stay linked
  // without the user having to re-pick.
  if (m.shifts._catalogVersion !== CATALOG_VERSION) {
    const seeded = materializeStandardPositions();
    m.shifts.positions = seeded;
    const matchByName = (name) => seeded.find(p => p.name === name) || null;

    for (const line of m.laborLines || []) {
      let hint = findStandardRoleByHint(line.activity_name || '', 'direct');
      // Temp-agency overrides (2026-04-21 PM, CATALOG_VERSION bump to 4):
      //   Material Handler + temp_agency → Temp Material Handler
      //   Equipment Operator + temp_agency → Equipment Operator (Temp)
      // Both temp variants carry their own 38% markup via catalog defaults.
      if (hint && line.employment_type === 'temp_agency') {
        if (hint.name === 'Material Handler') {
          hint = STANDARD_POSITIONS.find(p => p.name === 'Temp Material Handler') || hint;
        } else if (hint.name === 'Equipment Operator') {
          hint = STANDARD_POSITIONS.find(p => p.name === 'Equipment Operator (Temp)') || hint;
        }
      }
      const pos = hint ? matchByName(hint.name) : null;
      line.position_id = pos ? pos.id : null;
    }
    for (const line of m.indirectLaborLines || []) {
      const hint = findStandardRoleByHint(line.role || line.activity_name || '', 'indirect');
      const pos = hint ? matchByName(hint.name) : null;
      line.position_id = pos ? pos.id : null;
    }
    m.shifts._catalogVersion = CATALOG_VERSION;
  }
  // The legacy loops that auto-created activity-named positions for any
  // labor line with a null position_id have been removed (Brock 2026-04-21 pm).
  // After auto-migration, unmatched lines stay unlinked — user picks a role
  // from the Position dropdown on the Labor section. Creating activity-named
  // positions silently would re-introduce the mess we just cleaned up.
}

/**
 * R12 (2026-04-30) — Legacy environment-field split helpers.
 *
 * The pre-R12 `environment_type` column conflated storage climate
 * (Ambient/Refrigerated/Freezer/Temp Controlled) with industry vertical
 * (Ecommerce/Retail/Food&Bev/Industrial/Pharma/Auto/Consumer Goods).
 * Models saved before the split need their old single value mapped onto
 * one or the other axis at hydration time. These helpers do the mapping
 * deterministically so the UI can render even when only the legacy
 * `projectDetails.environment` field is populated.
 */
function _legacyEnvToStorage(legacy) {
  if (!legacy) return '';
  const s = String(legacy).toLowerCase().trim();
  if (s === 'ambient') return 'ambient';
  if (s === 'refrigerated' || s === 'cold' || s === 'chilled') return 'refrigerated';
  if (s === 'freezer' || s === 'frozen') return 'freezer';
  if (s === 'temperature_controlled' || s === 'temperature controlled' ||
      s === 'temp controlled' || s === 'temp_controlled') return 'temperature_controlled';
  return '';
}
function _legacyEnvToVertical(legacy) {
  if (!legacy) return '';
  const s = String(legacy).toLowerCase().trim();
  if (s === 'ecommerce' || s === 'e-commerce') return 'ecommerce';
  if (s === 'retail') return 'retail';
  if (s === 'food & beverage' || s === 'food and beverage' || s === 'food_beverage') return 'food_beverage';
  if (s === 'industrial') return 'industrial';
  if (s === 'pharmaceutical' || s === 'pharma') return 'pharmaceutical';
  if (s === 'automotive') return 'automotive';
  if (s === 'consumer goods' || s === 'consumer_goods') return 'consumer_goods';
  if (s === 'other') return 'other';
  return '';
}

// ============================================================
// UX-2 / D6 (2026-07-04) — STARTER TEMPLATES (Brock decision #3)
// ============================================================
// createEmptyModel() is now a BLANK skeleton: structural + policy defaults
// only (shifts, burden %s, pricing buckets, ramp), NO demo operating data.
// The old "representative 150k-sqft eComm DC" seed lives on as the ecomm_dc
// template below. Every template seed patches ONLY keys createEmptyModel
// owns (volumeLines / facility / equipmentLines / overheadLines /
// projectDetails) — pinned by test-ux2-cm-template-picker.mjs.
const CM_STARTER_TEMPLATES = {
  blank: {
    label: 'Blank model',
    description: 'Empty spine — you enter every volume, asset and cost line. Nothing pre-filled.',
    seed: {},
  },
  ecomm_dc: {
    label: 'eComm DC',
    description: 'Mid-size 150k-sqft each-pick fulfillment: 80k orders/yr, 800k each picks, reach trucks + selective rack + WMS.',
    seed: {
      volumeLines: [
        { name: 'Receiving (Pallets)', volume: 15000, uom: 'pallets', isOutboundPrimary: false },
        { name: 'Put-Away',            volume: 15000, uom: 'pallets', isOutboundPrimary: false },
        { name: 'Orders Shipped',      volume: 80000, uom: 'orders',  isOutboundPrimary: true  },
        { name: 'Each Picks',          volume: 800000, uom: 'eaches', isOutboundPrimary: false },
        { name: 'Case Picks',          volume: 200000, uom: 'cases',  isOutboundPrimary: false },
      ],
      facility: { totalSqft: 150000, clearHeightFt: 32 },
      equipmentLines: [
        { equipment_name: 'Reach Truck',              category: 'MHE',     line_type: 'owned_mhe',       quantity: 4,    acquisition_type: 'lease',    monthly_cost: 850,  acquisition_cost: 0,     monthly_maintenance: 100, amort_years: 7,  notes: '' },
        { equipment_name: 'RF Scanners',              category: 'IT',      line_type: 'it_equipment',    quantity: 15,   acquisition_type: 'lease',    monthly_cost: 45,   acquisition_cost: 0,     monthly_maintenance: 12,  amort_years: 5,  notes: '' },
        { equipment_name: 'Selective Pallet Racking', category: 'Racking', line_type: 'owned_facility',  quantity: 3000, acquisition_type: 'purchase', monthly_cost: 0,    acquisition_cost: 95,    monthly_maintenance: 0,   amort_years: 15, notes: 'Position count' },
        { equipment_name: 'Dock Levelers',            category: 'Dock',    line_type: 'owned_facility',  quantity: 20,   acquisition_type: 'purchase', monthly_cost: 0,    acquisition_cost: 4500,  monthly_maintenance: 21,  amort_years: 10, notes: '' },
        { equipment_name: 'WMS License',              category: 'IT',      line_type: 'it_equipment',    quantity: 1,    acquisition_type: 'service',  monthly_cost: 8500, acquisition_cost: 0,     monthly_maintenance: 0,   amort_years: 5,  notes: 'Annual SaaS license' },
      ],
      overheadLines: [
        { category: 'Maintenance',  annual_cost: 60000,  driver: 'equipment value',  notes: '' },
        { category: 'Supplies',     annual_cost: 48000,  driver: 'per unit shipped', notes: 'Labels, tape, stretch wrap' },
      ],
    },
  },
  b2b_retail: {
    label: 'B2B Retail',
    description: 'Case/pallet store replenishment: 250k sqft, 30k orders/yr, 900k case picks, full-pallet lane + deeper rack.',
    seed: {
      volumeLines: [
        { name: 'Receiving (Pallets)', volume: 25000,  uom: 'pallets', isOutboundPrimary: false },
        { name: 'Put-Away',            volume: 25000,  uom: 'pallets', isOutboundPrimary: false },
        { name: 'Orders Shipped',      volume: 30000,  uom: 'orders',  isOutboundPrimary: true  },
        { name: 'Case Picks',          volume: 900000, uom: 'cases',   isOutboundPrimary: false },
        { name: 'Full-Pallet Picks',   volume: 120000, uom: 'pallets', isOutboundPrimary: false },
      ],
      facility: { totalSqft: 250000, clearHeightFt: 36 },
      equipmentLines: [
        { equipment_name: 'Reach Truck',              category: 'MHE',     line_type: 'owned_mhe',      quantity: 8,    acquisition_type: 'lease',    monthly_cost: 850,  acquisition_cost: 0,    monthly_maintenance: 100, amort_years: 7,  notes: '' },
        { equipment_name: 'Sit-Down Counterbalance',  category: 'MHE',     line_type: 'owned_mhe',      quantity: 4,    acquisition_type: 'lease',    monthly_cost: 780,  acquisition_cost: 0,    monthly_maintenance: 95,  amort_years: 7,  notes: 'Dock + full-pallet lane' },
        { equipment_name: 'RF Scanners',              category: 'IT',      line_type: 'it_equipment',   quantity: 25,   acquisition_type: 'lease',    monthly_cost: 45,   acquisition_cost: 0,    monthly_maintenance: 12,  amort_years: 5,  notes: '' },
        { equipment_name: 'Selective Pallet Racking', category: 'Racking', line_type: 'owned_facility', quantity: 8000, acquisition_type: 'purchase', monthly_cost: 0,    acquisition_cost: 95,   monthly_maintenance: 0,   amort_years: 15, notes: 'Position count' },
        { equipment_name: 'Dock Levelers',            category: 'Dock',    line_type: 'owned_facility', quantity: 30,   acquisition_type: 'purchase', monthly_cost: 0,    acquisition_cost: 4500, monthly_maintenance: 21,  amort_years: 10, notes: '' },
        { equipment_name: 'WMS License',              category: 'IT',      line_type: 'it_equipment',   quantity: 1,    acquisition_type: 'service',  monthly_cost: 8500, acquisition_cost: 0,    monthly_maintenance: 0,   amort_years: 5,  notes: 'Annual SaaS license' },
      ],
      overheadLines: [
        { category: 'Maintenance',  annual_cost: 90000,  driver: 'equipment value',  notes: '' },
        { category: 'Supplies',     annual_cost: 36000,  driver: 'per unit shipped', notes: 'Stretch wrap, corner boards' },
      ],
    },
  },
  cold_chain: {
    label: 'Cold Chain',
    description: 'Refrigerated/frozen F&B: 120k sqft, pallet-in/pallet-out, reefer maintenance + cold-rated MHE.',
    seed: {
      projectDetails: { environment: 'cold' },
      volumeLines: [
        { name: 'Receiving (Pallets)', volume: 40000,  uom: 'pallets', isOutboundPrimary: false },
        { name: 'Put-Away',            volume: 40000,  uom: 'pallets', isOutboundPrimary: false },
        { name: 'Orders Shipped',      volume: 20000,  uom: 'orders',  isOutboundPrimary: true  },
        { name: 'Full-Pallet Picks',   volume: 36000,  uom: 'pallets', isOutboundPrimary: false },
        { name: 'Case Picks',          volume: 250000, uom: 'cases',   isOutboundPrimary: false },
      ],
      facility: { totalSqft: 120000, clearHeightFt: 30 },
      equipmentLines: [
        { equipment_name: 'Cold-Rated Reach Truck',   category: 'MHE',     line_type: 'owned_mhe',      quantity: 6,    acquisition_type: 'lease',    monthly_cost: 1050, acquisition_cost: 0,    monthly_maintenance: 140, amort_years: 6,  notes: 'Freezer package' },
        { equipment_name: 'RF Scanners (cold-rated)', category: 'IT',      line_type: 'it_equipment',   quantity: 15,   acquisition_type: 'lease',    monthly_cost: 60,   acquisition_cost: 0,    monthly_maintenance: 15,  amort_years: 4,  notes: 'Condensation-hardened' },
        { equipment_name: 'Drive-In Racking',         category: 'Racking', line_type: 'owned_facility', quantity: 4500, acquisition_type: 'purchase', monthly_cost: 0,    acquisition_cost: 140,  monthly_maintenance: 0,   amort_years: 15, notes: 'Position count' },
        { equipment_name: 'Dock Levelers (insulated)',category: 'Dock',    line_type: 'owned_facility', quantity: 12,   acquisition_type: 'purchase', monthly_cost: 0,    acquisition_cost: 6200, monthly_maintenance: 30,  amort_years: 10, notes: '' },
        { equipment_name: 'WMS License',              category: 'IT',      line_type: 'it_equipment',   quantity: 1,    acquisition_type: 'service',  monthly_cost: 8500, acquisition_cost: 0,    monthly_maintenance: 0,   amort_years: 5,  notes: 'Annual SaaS license' },
      ],
      overheadLines: [
        { category: 'Refrigeration Maintenance', annual_cost: 180000, driver: 'refrigeration plant', notes: 'Compressors, evaporators, ammonia/CO2 loop PM' },
        { category: 'Maintenance',               annual_cost: 60000,  driver: 'equipment value',     notes: '' },
        { category: 'Supplies',                  annual_cost: 30000,  driver: 'per unit shipped',    notes: '' },
      ],
    },
  },
};

/** Apply a starter template onto a (blank) model. Deep-copies seed arrays so
 *  two models never share line objects. Stamps projectDetails.starterTemplate
 *  for the draft-chip provenance hint. Unknown key = no-op (stays blank). */
function applyStarterTemplate(m, key) {
  const tpl = CM_STARTER_TEMPLATES[key];
  if (!tpl || !m) return m;
  const seed = tpl.seed || {};
  for (const [k, v] of Object.entries(seed)) {
    if (Array.isArray(v)) m[k] = v.map(row => ({ ...row }));
    else if (v && typeof v === 'object') m[k] = { ...m[k], ...v };
    else m[k] = v;
  }
  if (m.projectDetails) m.projectDetails.starterTemplate = key;
  return m;
}

function createEmptyModel() {
  // UX-2 / D6: BLANK skeleton — no demo operating data. Structural + policy
  // defaults (shifts, burden %s, buckets, ramp) stay: they are corporate
  // catalog conventions, not fabricated customer numbers. Starter data comes
  // from CM_STARTER_TEMPLATES via the landing template picker.
  return {
    id: null,
    projectDetails: { name: '', clientName: '', market: '', storageEnvironment: '', vertical: '', environment: '', facilityLocation: '', contractTerm: 5, dealId: null },
    volumeLines: [],
    orderProfile: {},
    facility: { totalSqft: 0, clearHeightFt: 0 },
    shifts: {
      shiftsPerDay: 1, hoursPerShift: 8, daysPerWeek: 5, weeksPerYear: 52,
      // Brock 2026-04-21 pm: PTO + Holiday are now hour-based (editable ints).
      // ptoPct + holidayPct are derived at render time for calc-layer compat;
      // holidayTreatment is gone (always reduce_hours now).
      bonusPct: 5,
      ptoHoursPerYear: 80,      // 10 days × 8 hrs (editable)
      holidayHoursPerYear: 64,  // 8 holidays × 8 hrs (editable)
      directUtilization: 85,    // PF&D factor × 100. Applied to UPH per §2.1.
      // Legacy shadows kept for scenario snapshot / calc-layer compat
      ptoPct: 3.85,     // 80 / 2080
      holidayPct: 3.08, // 64 / 2080
      // Position catalog — seeded empty here to avoid TDZ on STANDARD_POSITIONS
      // at module-init time. migrateLaborLinesToPositions() seeds the 43-role
      // standard catalog on first mount when positions array is empty.
      positions: [],
    },
    // Labor lines seeded empty — users add activities and pick roles from
    // the standard Position Catalog (Brock 2026-04-21 pm).
    laborLines: [],
    indirectLaborLines: [],
    equipmentLines: [],
    overheadLines: [],
    vasLines: [],
    financial: { gaMargin: 4.5, mgmtFeeMargin: 7.5, targetMargin: 12, volumeGrowth: 3, laborEscalation: 4, annualEscalation: 3, discountRate: 10, reinvestRate: 8 },
    laborCosting: {
      // Benefit Load buckets sum to defaultBurdenPct (Brock 2026-04-21 pm)
      benefitLoadPayrollTaxesPct:  8.5,
      benefitLoadWorkersCompPct:   3.5,
      benefitLoadHealthWelfarePct: 10,
      benefitLoadRetirementPct:    4,
      benefitLoadOtherPct:         6,
      defaultBurdenPct: 32, // sum of buckets — calc-engine consumer
      overtimePct: 5,
      turnoverPct: 45,
    },
    startupLines: [],
    // CM-IMPL-1 (2026-04-26) — Implementation Timeline. Default 16-wk
    // mobilization to go-live + 6-mo volume/headcount ramp curve.
    // Used by renderImplementation({ model, calc, createEmptyModel, escapeAttr, escapeHtml, renderImplPhaseStepperContent, renderImplRampPanel }) and (in future) by the monthly engine
    // to derive ramp burn vs. steady-state cost. Keep simple shape so the
    // section can edit it without bespoke handlers.
    implementationTimeline: {
      goLiveWeek: 16,
      rampMonths: 6,
      phases: [
        { id: 'mobilization', name: 'Mobilization & Kickoff',     startWeek: 0,  durationWeeks: 2,  owner: 'PM',     color: '#0047AB' },
        { id: 'site_setup',   name: 'Site Setup & Fit-Out',       startWeek: 2,  durationWeeks: 6,  owner: 'Ops',    color: '#0891b2' },
        { id: 'it_cutover',   name: 'IT / WMS Cutover',           startWeek: 6,  durationWeeks: 4,  owner: 'IT',     color: '#7c3aed' },
        { id: 'training',     name: 'Hiring & Training',          startWeek: 10, durationWeeks: 4,  owner: 'HR',     color: '#d97706' },
        { id: 'go_live',      name: 'Go-Live & Stabilize',        startWeek: 14, durationWeeks: 4,  owner: 'Ops',    color: '#16a34a' },
        { id: 'ramp',         name: 'Volume Ramp to Steady-State', startWeek: 16, durationWeeks: 24, owner: 'Ops',    color: '#94a3b8' },
      ],
      // % of steady-state by month after go-live (idx 0 = month 1)
      volumeRamp:    [40, 60, 75, 85, 92, 100],
      headcountRamp: [55, 70, 85, 95, 100, 100],
    },
    pricingBuckets: [
      { id: 'mgmt_fee', name: 'Management Fee', type: 'fixed', uom: 'month' },
      { id: 'storage', name: 'Storage', type: 'variable', uom: 'pallet' },
      { id: 'inbound', name: 'Inbound Handling', type: 'variable', uom: 'pallet' },
      { id: 'pick_pack', name: 'Pick & Pack', type: 'variable', uom: 'order' },
      { id: 'each_pick', name: 'Each Pick', type: 'variable', uom: 'each' },
      { id: 'outbound', name: 'Outbound Handling', type: 'variable', uom: 'order' },
      { id: 'vas', name: 'VAS', type: 'variable', uom: 'each' },
      { id: 'case_pick', name: 'Case Pick', type: 'variable', uom: 'case' },
    ],
    // Shift Planning (2026-04-22 — Brock day-1 MVP). Null on new projects so
    // the section renders an empty matrix; lazy-created on first visit.
    shiftAllocation: null,
    // CM-VAR-1 (2026-04-26) — variance display preferences for the
    // Pricing Schedule. Travels with the model so colleagues opening the
    // same record see the same display. varianceMode: 'pct' | 'abs' | 'both'.
    uiPrefs: {
      varianceMode: 'both',
      varianceSeparateColumn: false,
    },
  };
}

/**
 * I-01 helper: pick a sensible default pricing_bucket for a new cost line
 * so it doesn't silently roll into Management Fee.
 *
 * Strategy by line type:
 *   - labor (direct):  prefer 'outbound', then first variable bucket, then first
 *   - indirect labor:  prefer 'mgmt_fee', then first fixed bucket, then first
 *   - equipment:       prefer 'mgmt_fee', then first fixed bucket, then first
 *   - overhead:        prefer 'mgmt_fee', then first fixed bucket, then first
 *   - vas:             prefer 'vas',      then first variable bucket, then first
 *   - startup:         prefer 'mgmt_fee', then first fixed bucket, then first
 *
 * Returns null when no buckets exist (caller should leave pricing_bucket unset).
 */
function defaultBucketFor(lineType) {
  const buckets = (model && model.pricingBuckets) || [];
  if (buckets.length === 0) return null;
  const byId = (id) => buckets.find(b => b.id === id);
  const firstOfType = (type) => buckets.find(b => b.type === type);
  const preference = {
    labor:    ['outbound', 'pick_pack', 'each_pick', 'case_pick'],
    indirect: ['mgmt_fee'],
    equipment:['mgmt_fee'],
    overhead: ['mgmt_fee'],
    vas:      ['vas'],
    startup:  ['mgmt_fee'],
  }[lineType] || ['mgmt_fee'];
  for (const id of preference) {
    if (byId(id)) return id;
  }
  // Fallbacks
  if (['labor', 'vas'].includes(lineType)) {
    return (firstOfType('variable') || buckets[0]).id;
  }
  return (firstOfType('fixed') || buckets[0]).id;
}

/**
 * I-02 helper: build a pricingBuckets array with rate + annualVolume
 * derived from the same cost rollup the Pricing Schedule UI shows.
 * Explicit bucket.rate values win; this is only the fallback so brand-new
 * models don't render $0 monthly revenue.
 *
 * @param {Object} summary — output of calc.computeSummary
 * @param {number} marginFrac — target margin as a 0-based fraction
 * @param {number} opHrs — operating hours per year
 * @param {number} contractYears — for startup amortization
 * @param {Object} [laborOpts] — P1-2 (2026-07-02 assessment): pass the same
 *   resolveSummaryLaborOpts bag used for computeSummary so derived bucket
 *   rates price the identical labor basis (temp premium / OT / absence /
 *   temp-share What-If).
 */
function buildEnrichedPricingBuckets(summary, marginFrac, opHrs, contractYears, laborOpts) {
  return calc.computePricingSnapshot({ model, summary, marginFrac, opHrs, contractYears, laborOpts }).buckets;
}

/**
 * Sum the five Benefit Load buckets on `laborCosting` (Payroll Taxes,
 * Workers Comp, Health & Welfare, Retirement, Other Leave & Misc) into
 * a single Total Benefit Load %. The total is then written back to
 * `laborCosting.defaultBurdenPct` — the value every calc-engine call
 * consumes as the employer-side load. Brock 2026-04-21 pm — segments
 * the prior flat Wage Load into per-line-itemable buckets.
 */
/**
 * Full pricing snapshot for Summary — returns both the enriched buckets
 * (I-02) and the raw bucket costs including the '_unassigned' pseudo-bucket
 * (I-01 warning banner).
 */

// S7d (2026-07-28): syncLegacyFromChannel DELETED — the Phase 2.1
// channels→legacy dual-write is fully retired. Blocker cleared this commit:
// the labor Volume-source picker now stores channel-key references
// (line.volume_source, resolved via channelCalc.resolveVolumeSource), and
// saved volume_source_idx values convert at hydrate
// (api.migrateLaborVolumeSources — numbers untouched, drift surfaces
// visually). Legacy volumeLines/orderProfile/seasonalityProfile persist
// inert on old saves; backfillChannelsFromLegacy remains the one-way
// legacy→channels hydration path. NEVER reintroduce a mirror.

function setNestedValue(obj, path, value) {
  const parts = path.split('.');
  let current = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!current[parts[i]] || typeof current[parts[i]] !== 'object') {
      current[parts[i]] = {};
    }
    current = current[parts[i]];
  }
  current[parts[parts.length - 1]] = value;
}

// ============================================================
// VOLUMES & PROFILE — channel modals (Phase 2.3)
// ============================================================

/**
 * Picker modal for adding a new channel from the master_channel_archetypes
 * catalog. Renders the 7 archetype cards + a "Custom channel" option.
 * Selecting an archetype creates a new channel block on model.channels[],
 * switches the active tab to it, and re-renders.
 */
async function openChannelArchetypePicker(targetChannelKey = null) {
  // R13 (2026-04-29): when targetChannelKey is set, the picker re-archetypes
  // that channel rather than adding a new one. Volume + overrides are
  // preserved; conversions / assumptions / seasonality / color / name
  // are replaced from the chosen archetype.
  const isRearchetype = !!targetChannelKey;
  const targetCh = isRearchetype
    ? (model.channels || []).find(c => c.key === targetChannelKey)
    : null;
  const headerTitle = isRearchetype
    ? `Change archetype${targetCh ? ` — ${targetCh.name || ''}` : ''}`
    : 'Add channel';
  const headerSub = isRearchetype
    ? "Pick a new archetype to overwrite this channel's UOM, structural assumptions, seasonality, and color. Volume + your custom row overrides stay intact."
    : 'Pick an archetype to seed sensible defaults — you can edit any field afterward.';

  const overlay = document.createElement('div');
  overlay.className = 'hub-modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:9999;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:10px;padding:24px;width:780px;max-width:95vw;max-height:92vh;overflow:auto;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
        <div>
          <h3 class="u-m0">${headerTitle}</h3>
          <p class="cm-subtle" style="margin-top:4px;font-size:13px;color:var(--ies-gray-600);">${headerSub}</p>
        </div>
        <button class="hub-btn hub-btn-secondary" data-close>×</button>
      </div>
      <div id="cm-channel-picker-body" class="u-mt-4">
        <div style="text-align:center;padding:32px;color:var(--ies-gray-500);">Loading archetypes…</div>
      </div>
    </div>
  `;
  overlay.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(overlay);
  overlay.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => overlay.remove()));

  const archetypes = await api.fetchChannelArchetypes();
  const body = overlay.querySelector('#cm-channel-picker-body');
  if (!body) return;
  if (!archetypes.length) {
    body.innerHTML = `<p style="color:var(--ies-gray-500);font-size:13px;">No archetypes available. Pick a Custom channel below.</p>`;
  } else {
    body.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        ${archetypes.map(a => `
          <button class="cm-arch-card" data-archetype-key="${a.archetype_key}" title="${a.description || ''}">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              ${a.color ? `<span class="cm-arch-card__dot" style="background:${a.color};"></span>` : ''}
              <span style="font-weight:600;font-size:13px;color:var(--ies-navy);">${a.name}</span>
              ${a.auto_derived_returns ? '<span class="cm-vol-pill cm-vol-pill--info" style="margin-left:auto;">auto-derived</span>' : ''}
            </div>
            <div style="font-size:11px;color:var(--ies-gray-600);line-height:1.4;">${a.description || ''}</div>
          </button>
        `).join('')}
        <button class="cm-arch-card cm-arch-card--custom" data-archetype-key="__custom__">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
            <span style="font-weight:600;font-size:13px;color:var(--ies-navy);">Custom channel</span>
          </div>
          <div style="font-size:11px;color:var(--ies-gray-600);line-height:1.4;">Empty channel with neutral defaults — use when none of the catalog archetypes fit.</div>
        </button>
      </div>
      <style>
        .cm-arch-card { background: white; border: 1px solid var(--ies-gray-200); border-radius: 10px; padding: 14px 16px; text-align: left; cursor: pointer; transition: border-color 120ms, transform 120ms; }
        .cm-arch-card:hover { border-color: var(--ies-blue); transform: translateY(-1px); box-shadow: 0 2px 6px rgba(0,71,171,0.08); }
        .cm-arch-card--custom { border-style: dashed; }
        .cm-arch-card__dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
      </style>
    `;

    body.querySelectorAll('[data-archetype-key]').forEach(card => {
      card.addEventListener('click', async () => {
        const key = card.dataset.archetypeKey;
        const arch = key === '__custom__' ? null : archetypes.find(a => a.archetype_key === key);
        if (isRearchetype && targetCh) {
          // R13 — re-archetype existing channel. Confirm before clobbering.
          const archName = arch ? arch.name : 'Custom';
          const ok = await showConfirm(
            `Change "${targetCh.name || 'this channel'}" to "${archName}"?\n\n` +
            `Replaced: UOM conversions · structural assumptions · seasonality · color.\n` +
            `Preserved: annual volume · UOM · activity · row overrides.`,
            { okLabel: 'Replace archetype' }
          );
          if (!ok) return;
          // Build a fresh archetype shell, then merge its archetype-driven
          // fields onto the existing channel (preserve volume + overrides).
          const fresh = buildChannelFromArchetype(arch);
          targetCh.archetypeId = fresh.archetypeId;
          targetCh.color = fresh.color;
          // Only rename if the user hasn't customized away from the prior
          // archetype's name — i.e. current name still equals the archetype
          // they had (or is the generic "Custom channel"). Otherwise keep.
          const prevArchName = targetCh.archetypeSnapshot?.name || 'Custom channel';
          if (!targetCh.name || targetCh.name === prevArchName || targetCh.name === 'Custom channel') {
            targetCh.name = fresh.name;
          }
          targetCh.conversions = fresh.conversions;
          targetCh.assumptions = fresh.assumptions;
          targetCh.seasonality = fresh.seasonality;
          targetCh.archetypeSnapshot = fresh.archetypeSnapshot;
          // Mark reverse if newly so. Don't clobber existing primary.value.
          const wasReverse = !!targetCh.primary?.autoDerived;
          const isNowReverse = !!fresh.primary?.autoDerived;
          if (!wasReverse && isNowReverse) {
            targetCh.primary = { ...targetCh.primary, activity: 'returns', autoDerived: true };
          } else if (wasReverse && !isNowReverse) {
            targetCh.primary = { ...targetCh.primary, activity: 'outbound', autoDerived: false };
          }
          _markCmDirty();
          overlay.remove();
          renderSection();
          showToast(`Re-archetyped: ${targetCh.name}`, 'success');
          return;
        }
        // Add-new path (default).
        const newCh = buildChannelFromArchetype(arch);
        const isReverseNew = !!newCh.primary?.autoDerived;

        // R8 (2026-04-29) — channel-add volume partition prompt. When the
        // user is adding their FIRST extra non-reverse channel onto a
        // single-channel deal that already has volume, default behavior is
        // to leave the legacy channel at 100% and create the new one at 0
        // — confusing because the user picked an archetype they expected to
        // share the existing volume. Ask the user to allocate.
        const legacyCandidates = (model.channels || []).filter(c =>
          !c.hidden && !c.primary?.autoDerived && (Number(c.primary?.value) || 0) > 0
        );
        if (!isReverseNew && legacyCandidates.length === 1) {
          const legacy = legacyCandidates[0];
          const legacyVol = Number(legacy.primary?.value) || 0;
          const half = Math.round(legacyVol / 2);
          const ok = await showConfirm(
            `Allocate volume from "${legacy.name}" (${legacyVol.toLocaleString()} ${legacy.primary?.uom || 'units'}) to "${newCh.name}"?\n\n` +
            `OK → split 50 / 50: ${half.toLocaleString()} stays in "${legacy.name}", ${(legacyVol - half).toLocaleString()} moves to "${newCh.name}".\n\n` +
            `Cancel → "${newCh.name}" starts at 0 and total volume is unchanged. (You can edit either channel afterward.)`,
            { okLabel: 'Split 50/50' }
          );
          if (ok) {
            // Shift half of legacy volume into the new channel. Match UOM
            // so downstream calc consumers don't have to reconvert.
            legacy.primary = { ...(legacy.primary || {}), value: half };
            newCh.primary = {
              ...(newCh.primary || {}),
              value: legacyVol - half,
              uom: legacy.primary?.uom || newCh.primary?.uom || 'units',
              source: 'manual',
            };
          }
        }

        if (!Array.isArray(model.channels)) model.channels = [];
        model.channels.push(newCh);
        _activeChannelKey = newCh.key;
        _markCmDirty();
        overlay.remove();
        renderSection();
        showToast(`Added channel: ${newCh.name}`, 'success');
      });
    });
  }
}

/**
 * Build a Channel block from a master_channel_archetypes row, or seed a
 * Custom channel when arch is null.
 */
function buildChannelFromArchetype(arch) {
  const existing = (model.channels || []).map(c => c.key);
  const baseKey = arch ? arch.archetype_key : 'custom';
  let key = baseKey;
  let n = 2;
  while (existing.includes(key)) { key = `${baseKey}-${n++}`; }

  const seedConv = (arch && arch.default_conversions) || {
    unitsPerCase: 12, casesPerPallet: 40, linesPerOrder: 2, unitsPerLine: 5, weightPerUnit: 1, weightUnit: 'lbs',
  };
  const seedAss = (arch && arch.default_assumptions) || {
    returnsPercent: 5, inboundOutboundRatio: 1.0, peakSurgeFactor: 1.5,
  };
  const presetName = (arch && arch.default_seasonality_preset) || 'flat';
  const presetShares = (SEASONALITY_PRESETS[presetName] || SEASONALITY_PRESETS.flat).slice();

  const isReverse = !!(arch && arch.auto_derived_returns);
  const sortOrders = (model.channels || []).map(c => c.sortOrder || 0);
  const sortOrder = sortOrders.length ? Math.max(...sortOrders) + 10 : 10;

  return {
    key,
    name: arch ? arch.name : 'Custom channel',
    archetypeId: arch ? arch.archetype_key : null,
    color: (arch && arch.color) || null,
    sortOrder,
    primary: {
      value: 0,
      uom: 'units',
      activity: isReverse ? 'returns' : 'outbound',
      source: 'manual',
      autoDerived: isReverse,
    },
    conversions: { ...seedConv },
    assumptions: { ...seedAss },
    seasonality: { preset: presetName, monthly_shares: presetShares },
    overrides: [],
    archetypeSnapshot: arch ? {
      archetype_key: arch.archetype_key,
      name: arch.name,
      default_conversions: arch.default_conversions,
      default_assumptions: arch.default_assumptions,
      default_seasonality_preset: arch.default_seasonality_preset,
      auto_derived_returns: !!arch.auto_derived_returns,
      capturedAt: new Date().toISOString(),
    } : null,
  };
}

/**
 * Manage channels modal — rename, delete, reorder, hide.
 */
function openChannelManageModal() {
  const overlay = document.createElement('div');
  overlay.className = 'hub-modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:9999;';
  const renderBody = () => {
    const channels = (model.channels || []).slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    return channels.map((c, i) => `
      <div class="cm-mgmt-row" data-channel-key="${c.key}">
        <div class="cm-mgmt-row__handle">${c.color ? `<span class="cm-vol-tab__dot" style="background:${c.color};"></span>` : ''}</div>
        <input class="hub-input cm-mgmt-row__name" value="${escapeAttr(c.name || '')}" data-action="vol-channel-rename" data-key="${c.key}" placeholder="Channel name" />
        <span class="cm-mgmt-row__type">${escapeHtml(c.archetypeId || 'custom')}</span>
        <div class="cm-mgmt-row__actions">
          <button class="hub-btn hub-btn-secondary hub-btn-sm" ${i === 0 ? 'disabled' : ''} data-action="vol-channel-reorder-up" data-key="${c.key}" title="Move up">▲</button>
          <button class="hub-btn hub-btn-secondary hub-btn-sm" ${i === channels.length - 1 ? 'disabled' : ''} data-action="vol-channel-reorder-down" data-key="${c.key}" title="Move down">▼</button>
          <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-channel-rearchetype" data-key="${c.key}" title="Change archetype — replaces UOM / structural / seasonality / color; volume preserved">↻ Archetype</button>
          <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-channel-toggle-hidden" data-key="${c.key}" title="${c.hidden ? 'Show channel' : 'Hide channel from page'}">${c.hidden ? icon('eye-off') : icon('eye')}</button>
          <button class="hub-btn hub-btn-danger hub-btn-sm" ${channels.length <= 1 ? 'disabled' : ''} data-action="vol-channel-delete" data-key="${c.key}" title="Delete channel">×</button>
        </div>
      </div>
    `).join('');
  };
  overlay.innerHTML = `
    <div style="background:white;border-radius:10px;padding:24px;width:760px;max-width:95vw;max-height:92vh;overflow:auto;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
        <div>
          <h3 class="u-m0">Manage channels</h3>
          <p class="cm-subtle" style="margin-top:4px;font-size:13px;color:var(--ies-gray-600);">Rename, reorder, hide, or delete channels. Deleting drops all channel data — there's no undo.</p>
        </div>
        <button class="hub-btn hub-btn-secondary" data-close>×</button>
      </div>
      <div id="cm-channel-mgmt-body" style="margin-top:16px;display:flex;flex-direction:column;gap:8px;">
        ${renderBody()}
      </div>
      <div style="display:flex;justify-content:flex-end;margin-top:16px;">
        <button class="hub-btn hub-btn-primary" data-close>Done</button>
      </div>
      <style>
        .cm-mgmt-row { display: grid; grid-template-columns: 24px 1fr 100px auto; gap: 8px; align-items: center; padding: 8px 10px; border: 1px solid var(--ies-gray-200); border-radius: 8px; }
        .cm-mgmt-row__actions .hub-btn-sm { white-space: nowrap; }
        .cm-mgmt-row__handle { display: flex; align-items: center; justify-content: center; }
        .cm-mgmt-row__type { font-size: 11px; color: var(--ies-gray-500); text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; }
        .cm-mgmt-row__actions { display: inline-flex; gap: 4px; }
      </style>
    </div>
  `;
  overlay.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(overlay);

  const wireBody = () => {
    overlay.querySelectorAll('input[data-action="vol-channel-rename"]').forEach(inp => {
      inp.addEventListener('change', (e) => {
        const key = e.target.dataset.key;
        const ch = model.channels.find(c => c.key === key);
        if (!ch) return;
        ch.name = e.target.value || ch.name;
        _markCmDirty();
        renderSection();
      });
    });
    overlay.querySelectorAll('button[data-action]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.action;
        const key = btn.dataset.key;
        if (action === 'vol-channel-reorder-up' || action === 'vol-channel-reorder-down') {
          const sorted = (model.channels || []).slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
          const i = sorted.findIndex(c => c.key === key);
          const j = action === 'vol-channel-reorder-up' ? i - 1 : i + 1;
          if (j < 0 || j >= sorted.length) return;
          const tmp = sorted[i].sortOrder;
          sorted[i].sortOrder = sorted[j].sortOrder;
          sorted[j].sortOrder = tmp;
          _markCmDirty();
        } else if (action === 'vol-channel-toggle-hidden') {
          const ch = model.channels.find(c => c.key === key);
          if (ch) { ch.hidden = !ch.hidden; _markCmDirty(); }
        } else if (action === 'vol-channel-rearchetype') {
          // R13 (2026-04-29): close the manage modal first so the picker
          // overlay doesn't stack on top of it; openChannelArchetypePicker
          // will reopen on its own.
          overlay.remove();
          openChannelArchetypePicker(key);
          return;
        } else if (action === 'vol-channel-delete') {
          if (model.channels.length <= 1) return;
          if (!(await showConfirm(`Delete channel? All channel data is dropped — there's no undo.`, { okLabel: 'Delete', danger: true }))) return;
          model.channels = model.channels.filter(c => c.key !== key);
          if (_activeChannelKey === key) _activeChannelKey = model.channels[0]?.key || null;
          _markCmDirty();
        }
        const body = overlay.querySelector('#cm-channel-mgmt-body');
        if (body) { body.innerHTML = renderBody(); wireBody(); }
        renderSection();
      });
    });
  };
  wireBody();
  overlay.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => overlay.remove()));
}

// ============================================================
// SECTION 14: TIMELINE (Phase 1)
// ============================================================

/**
 * Monthly P&L + cumulative cash flow rendered from the monthly bundle.
 * When the flag is off or no bundle exists, shows a helpful empty state.
 */
// ============================================================
// IMPLEMENTATION TIMELINE (CM-IMPL-1, 2026-04-26)
// ============================================================
//
// Project-management view of the deal's stand-up: mobilization → site
// setup → IT cutover → training → go-live → volume ramp. Distinct from
// Cashflow & P&L (which shows post-go-live monthly $ flows). This section
// captures the WHEN of implementation: phase Gantt + ramp curves that
// scale steady-state FTE/volume into months 1-N after go-live.
//
// Model shape:
//   model.implementationTimeline = {
//     goLiveWeek:     number,           // week of contract start when ops go live
//     rampMonths:     number,           // months from go-live to steady-state
//     phases:         Array<{id, name, startWeek, durationWeeks, owner, color}>,
//     volumeRamp:     number[],         // % of steady-state by month
//     headcountRamp:  number[],         // % of steady-state FTE by month
//   }
//
// All edits flow through the standard data-array delegation handler so
// no bespoke wiring is needed beyond add/delete row buttons.

// 2026-04-28 — Implementation Timeline phase stepper helper.
// Status logic mirrors the design-tool steppers: 'complete' once a phase
// has any user data, 'active' when it's the current view, 'pending' otherwise.
function renderImplPhaseStepperContent() {
  const it = model.implementationTimeline || {};
  const hasPhases = Array.isArray(it.phases) && it.phases.length > 0;
  const hasRamp = (Array.isArray(it.volumeRamp) && it.volumeRamp.some(v => Number(v) > 0))
    || (Array.isArray(it.headcountRamp) && it.headcountRamp.some(v => Number(v) > 0));
  // Forecast is derived/read-only — mark complete whenever ramp has values.
  const planStatus = hasPhases ? (activeImplPhase === 'plan' ? 'active' : 'complete')
                               : (activeImplPhase === 'plan' ? 'active' : 'pending');
  const rampStatus = hasRamp ? (activeImplPhase === 'ramp' ? 'active' : 'complete')
                             : (activeImplPhase === 'ramp' ? 'active' : 'pending');
  const fcStatus   = hasRamp ? (activeImplPhase === 'forecast' ? 'active' : 'complete')
                             : (activeImplPhase === 'forecast' ? 'active' : 'pending');
  return renderPhaseStepper({
    phases: [
      { key: 'plan',     num: 1, label: 'Plan',     sub: 'Phases & Gantt',  status: planStatus },
      { key: 'ramp',     num: 2, label: 'Ramp',     sub: 'Ramp curves',     status: rampStatus },
      { key: 'forecast', num: 3, label: 'Forecast', sub: 'Burn estimate',   status: fcStatus },
    ],
    activePhase: activeImplPhase,
  });
}

/**
 * Helper: render a one-row editable table for a ramp curve array.
 * Uses the _direct scalar-array pattern in the data-array handler.
 */
/**
 * 2026-04-27 — Unified ramp panel (replaces renderImplRampTable +
 * renderImplRampSparkline pair). Tall vertical-bar chart on top with
 * the % rendered on/above each bar, a dashed 100% reference line, and
 * a row of full-width editable inputs aligned 1:1 below each bar.
 *
 * Why bars not a polyline: a polyline reads as "trend" but you can't
 * see WHICH month has WHICH value without hover. Vertical bars give
 * you the Y-axis read-out for free, and they line up cleanly with the
 * input row below. Also matches the dominant pattern in CM tools that
 * deal with month-indexed series (Seasonality grid, MLV).
 *
 * @param {string} arrayKey   — "volumeRamp" | "headcountRamp"
 * @param {Array<number>} values
 * @param {string} label      — short axis label (e.g. "Volume", "FTE")
 * @param {string} color      — bar fill (and the 100% reference dashed line color)
 */
function renderImplRampPanel(arrayKey, values, label, color) {
  if (!values || values.length === 0) {
    return `<div class="cm-empty-state" style="padding:16px;text-align:center;color:var(--ies-gray-400);">No ramp data — adjust Ramp Period above and click <strong>Resize Ramp Curves</strong>.</div>`;
  }
  const n = values.length;
  // Cap the y-axis at the larger of 100 or actual max — lets users overshoot
  // 100% during early ramp without clipping (rare but possible for volume).
  const maxVal = Math.max(100, ...values.map(v => Number(v) || 0));
  // Reference line at 100% (steady-state). Y-percentage from chart top.
  const ssYPct = (1 - 100 / maxVal) * 100;
  return `
    <div class="cm-impl-ramp u-mt-2">
      <!-- chart. 2026-04-27 AM7: bar value labels moved to absolute
           positioning ABOVE each bar's top edge so the column's vertical
           layout = bar height only. Previously the in-column value label
           ate ~14px of column height, pushing the 100% bar's top BELOW
           the dashed reference line (which sits at top:0 of the chart).
           Now the bar truly fills 100% of column height when pct=100 and
           the dashed line sits at the same Y as the bar top. Reserved
           18px padding-top on the chart container for the floating
           labels above the tallest bars. -->
      <div class="cm-impl-ramp__chart" style="position:relative;height:140px;display:flex;align-items:flex-end;gap:6px;padding:18px 0 0;border-bottom:1px solid var(--ies-gray-200);">
        <!-- 100% reference -->
        <div title="Steady-state reference (100%)" style="position:absolute;left:0;right:0;top:calc(18px + ${ssYPct.toFixed(1)}% * (140 - 18) / 140);border-top:1px dashed ${color};opacity:0.55;pointer-events:none;">
          <span style="position:absolute;left:0;top:-9px;font-size:10px;font-weight:600;color:${color};background:#fff;padding:0 4px;">100% steady-state</span>
        </div>
        ${values.map((v, i) => {
          const pct = Number(v) || 0;
          const hPct = (pct / maxVal) * 100;
          return `
            <div class="cm-impl-ramp__col" style="flex:1 1 0;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;" title="Month ${i + 1}: ${pct}% of ${label === 'Volume' ? 'volume' : 'FTE'} steady-state">
              <div class="cm-impl-ramp__bar-value" style="position:absolute;left:0;right:0;bottom:calc(${hPct.toFixed(1)}% + 2px);font-size:11px;font-weight:700;color:${color};text-align:center;pointer-events:none;">${pct}%</div>
              <div class="cm-impl-ramp__bar" style="width:100%;max-width:48px;height:${hPct.toFixed(1)}%;background:${color};border-radius:4px 4px 0 0;min-height:2px;transition:height 0.18s ease;"></div>
            </div>
          `;
        }).join('')}
      </div>
      <!-- month labels + editable inputs aligned 1:1 with bars -->
      <div class="cm-impl-ramp__inputs" style="display:flex;align-items:flex-start;gap:6px;margin-top:8px;">
        ${values.map((v, i) => `
          <div style="flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:4px;">
            <span style="font-size:10px;color:var(--ies-gray-500);font-weight:600;letter-spacing:0.4px;">M${i + 1}</span>
            <input class="hub-input hub-num" type="number" min="0" max="200" step="5" value="${Number(v) || 0}"
              data-array="implementationTimeline.${arrayKey}" data-idx="${i}" data-field="_direct" data-type="number"
              style="width:100%;max-width:60px;text-align:center;font-weight:600;padding:6px 4px;" />
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// ============================================================
// OPERATIONAL FLOW PAGE (OFP) — v0.4 (Functional Areas + Flows), 2026-04-29
// Rename ripple from v0.3a.9: "lanes" → "Functional Areas", "paths" → "Flows".
// Persistence keys (line.flowLane, line.path_tag) intentionally retained for
// backward compatibility with saved scenarios.
// ============================================================
//
// Visual end-to-end view of the labor activities in this cost model:
// Inbound → Storage → Outbound, with Returns/VAS and Support overlays.
//
// v0.1 is READ-ONLY and AUTO-DERIVED from existing laborLines +
// indirectLaborLines. Each row binds into one of six areas by activity-
// keyword classification (`_classifyAreaFromLine`). Click any node card
// to open a side detail panel mirroring the Labor row's read-only
// values + an "Edit on Labor page" jump.
//
// v0.2 (planned) adds: editable flow-primary canvas, drag/drop palette,
// validation lints (volume conservation, missing MHE, etc.), shared-MHE
// pools, archetype templates. Until v0.2, edits still happen on Labor;
// OFP is a complementary visualization.

/**
 * Bind OFP click handlers — node cards open the detail panel; empty-state
 * "Go to Labor" button switches sections.
 */
function _bindOperationalFlowEvents(container) {
  // Empty state CTA
  container.querySelectorAll('[data-action="ofp-go-to-labor"]').forEach(btn => {
    btn.addEventListener('click', () => navigateSection('labor'));
  });

  // v0.4 — Manage Areas: top-right ⚙ button + per-area inline pencil.
  // Both use data-ofp-action="manage-areas". The pencil also carries
  // data-area-key so the modal can scroll/focus on that area.
  container.querySelectorAll('[data-ofp-action="manage-areas"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const focusKey = btn.dataset.areaKey || null;
      _ofpOpenManageAreasModal(container, focusKey);
    });
  });

  // v0.4 — Manage Flows: top-right ⚙ button + per-flow inline pencil
  // on flow dividers. Both use data-ofp-action="manage-flows". The
  // pencil carries data-flow-tag so the modal can scroll/focus on
  // that flow.
  container.querySelectorAll('[data-ofp-action="manage-flows"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const focusTag = btn.dataset.flowTag || null;
      _ofpOpenManageFlowsModal(container, focusTag);
    });
  });

  // Phase 5.4 — OFP channel chip drillback. Click → activate the named
  // channel in Volumes & Profile, then navigate the section there. Same-
  // CM-model context, so we route via direct section assignment +
  // renderCurrentView() rather than an event-bus hop (S11 prune killed
  // the never-subscribed `cm:goto-section` emit; comment fixed S17).
  container.querySelectorAll('[data-ofp-channel-drillback]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const channelKey = btn.dataset.ofpChannelDrillback;
      if (!channelKey) return;
      // Activate the channel before switching sections so the volumes
      // page renders with that tab pre-selected.
      if (model.channels && model.channels.find(c => c.key === channelKey)) {
        _activeChannelKey = channelKey;
      }
      // Navigate to volumes section via the existing CM section router.
      activeSection = 'volumes';
      renderCurrentView();
      try {
        const volSection = rootEl?.querySelector('#cm-section-content');
        if (volSection) volSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch {}
    });
  });

  // v0.9 — Zoom controls. Update model.ofpZoom + apply directly to the
  // canvas card style + update the percentage label, all without a full
  // section re-render so the zoom feels snappy.
  const _OFP_ZOOM_STEPS_BIND = [0.75, 0.9, 1.0, 1.15, 1.3];
  const applyZoom = (z) => {
    model.ofpZoom = z;
    _markCmDirty();
    if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
    const card = container.querySelector('.ofp-canvas-card');
    if (card) card.style.zoom = String(z);
    const pct = container.querySelector('.ofp-zoom-pct');
    if (pct) pct.textContent = `${Math.round(z * 100)}%`;
    const minus = container.querySelector('[data-ofp-action="zoom-out"]');
    const plus = container.querySelector('[data-ofp-action="zoom-in"]');
    if (minus) minus.disabled = z <= _OFP_ZOOM_STEPS_BIND[0] + 1e-6;
    if (plus) plus.disabled = z >= _OFP_ZOOM_STEPS_BIND[_OFP_ZOOM_STEPS_BIND.length - 1] - 1e-6;
    // Re-draw same-flow connectors (they use getBoundingClientRect which
    // reflects post-zoom coords, but timing matters — draw on next frame).
    setTimeout(() => { try { _renderOfpFlowConnectors(container); } catch (_) {} }, 50);
  };
  container.querySelectorAll('[data-ofp-action="zoom-in"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = Number(model.ofpZoom) || 1.0;
      const idx = _OFP_ZOOM_STEPS_BIND.findIndex(s => Math.abs(s - cur) < 1e-6);
      const next = idx === -1 ? 1.0 : _OFP_ZOOM_STEPS_BIND[Math.min(idx + 1, _OFP_ZOOM_STEPS_BIND.length - 1)];
      applyZoom(next);
    });
  });
  container.querySelectorAll('[data-ofp-action="zoom-out"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = Number(model.ofpZoom) || 1.0;
      const idx = _OFP_ZOOM_STEPS_BIND.findIndex(s => Math.abs(s - cur) < 1e-6);
      const next = idx === -1 ? 1.0 : _OFP_ZOOM_STEPS_BIND[Math.max(idx - 1, 0)];
      applyZoom(next);
    });
  });
  container.querySelectorAll('[data-ofp-action="zoom-reset"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      applyZoom(1.0);
    });
  });
  // Apply initial disabled-state on render
  {
    const cur = Number(model.ofpZoom) || 1.0;
    const minus = container.querySelector('[data-ofp-action="zoom-out"]');
    const plus = container.querySelector('[data-ofp-action="zoom-in"]');
    if (minus) minus.disabled = cur <= _OFP_ZOOM_STEPS_BIND[0] + 1e-6;
    if (plus) plus.disabled = cur >= _OFP_ZOOM_STEPS_BIND[_OFP_ZOOM_STEPS_BIND.length - 1] - 1e-6;
  }

  // ============================================================
  // v0.6 — Hidden-strip chip handlers + Show-all
  // ============================================================
  container.querySelectorAll('.ofp-hidden-chip[data-restore-area]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.dataset.restoreArea;
      const a = (model.ofpAreas || []).find(x => x.key === key);
      if (!a) return;
      a.hidden = false;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
    });
  });
  container.querySelectorAll('.ofp-hidden-chip[data-restore-flow]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tag = btn.dataset.restoreFlow;
      const f = (model.ofpFlows || []).find(x => x.tag === tag);
      if (!f) return;
      f.hidden = false;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
    });
  });
  container.querySelectorAll('[data-ofp-action="show-all-hidden"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      (model.ofpAreas || []).forEach(a => { if (a.hidden) a.hidden = false; });
      (model.ofpFlows || []).forEach(f => { if (f.hidden) f.hidden = false; });
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
    });
  });

  // ============================================================
  // v0.5 — Canvas drag-to-reorder for Functional Areas + Flows
  // ============================================================
  //
  // Independent from the existing card-drag (dragInfo). Uses separate
  // closure vars so the existing card-area drop handler (which checks
  // !dragInfo and bails out) doesn't fire when we're reordering.
  // Drop targets are whole .ofp-area elements for area reorder, and
  // .ofp-flow-divider elements for flow reorder.

  let areaCanvasDragKey = null;
  let flowCanvasDragTag = null;

  // --- Area dragstart/dragend (drag the whole title-row) ---
  // Drag source is .ofp-area__title-row[data-area-key]; grip is just a
  // visual cue. Title-row is naturally large and obvious to grab.
  container.querySelectorAll('.ofp-area__title-row[data-area-key]').forEach(row => {
    row.addEventListener('dragstart', (e) => {
      // Don't fire for buttons inside the row (pencil ✎). HTML5 only
      // dispatches dragstart from the closest draggable ancestor,
      // which for buttons is still the row — but the user pressing on
      // a button without dragging won't trigger this anyway.
      e.stopPropagation();
      areaCanvasDragKey = row.dataset.areaKey;
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `area:${areaCanvasDragKey}`); } catch (_) {}
      const areaEl = row.closest('.ofp-area');
      if (areaEl) areaEl.classList.add('ofp-area--reorder-dragging');
    });
    row.addEventListener('dragend', () => {
      areaCanvasDragKey = null;
      container.querySelectorAll('.ofp-area--reorder-dragging').forEach(el => el.classList.remove('ofp-area--reorder-dragging'));
      container.querySelectorAll('.ofp-area--reorder-target-before, .ofp-area--reorder-target-after').forEach(el =>
        el.classList.remove('ofp-area--reorder-target-before', 'ofp-area--reorder-target-after'));
    });
  });

  // --- Area drop targets ---
  // v0.8 — use X-midpoint threshold for direction (left half of target
  // = insert before, right half = insert after). Visual indicator is
  // an inset blue line on the appropriate side of the target.
  container.querySelectorAll('.ofp-area[data-ofp-area]').forEach(areaEl => {
    areaEl.addEventListener('dragover', (e) => {
      if (!areaCanvasDragKey) return; // card-drag handles this case separately
      const tgtKey = areaEl.dataset.ofpArea;
      if (tgtKey === areaCanvasDragKey) return;
      e.preventDefault();
      e.stopPropagation();
      try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      const rect = areaEl.getBoundingClientRect();
      const before = e.clientX < rect.left + rect.width / 2;
      areaEl.classList.toggle('ofp-area--reorder-target-before', before);
      areaEl.classList.toggle('ofp-area--reorder-target-after', !before);
    });
    areaEl.addEventListener('dragleave', (e) => {
      if (!areaCanvasDragKey) return;
      if (e.target === areaEl) {
        areaEl.classList.remove('ofp-area--reorder-target-before', 'ofp-area--reorder-target-after');
      }
    });
    areaEl.addEventListener('drop', (e) => {
      if (!areaCanvasDragKey) return; // let the card-drop handler run if dragInfo set
      e.preventDefault();
      e.stopPropagation();
      const tgtKey = areaEl.dataset.ofpArea;
      const before = areaEl.classList.contains('ofp-area--reorder-target-before');
      areaEl.classList.remove('ofp-area--reorder-target-before', 'ofp-area--reorder-target-after');
      if (areaCanvasDragKey === tgtKey) { areaCanvasDragKey = null; return; }
      _ofpReorderArea(areaCanvasDragKey, tgtKey, before ? 'before' : 'after');
      areaCanvasDragKey = null;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
    });
  });

  // --- Flow divider dragstart/dragend (drag the whole divider band) ---
  container.querySelectorAll('.ofp-flow-divider[data-flow-tag]').forEach(dividerEl => {
    dividerEl.addEventListener('dragstart', (e) => {
      // Don't fire if the user is dragging from the pencil button.
      if (e.target.closest('.ofp-flow-divider__pencil')) { e.preventDefault(); return; }
      e.stopPropagation();
      flowCanvasDragTag = dividerEl.dataset.flowTag;
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `flow:${flowCanvasDragTag}`); } catch (_) {}
      dividerEl.classList.add('ofp-flow-divider--reorder-dragging');
    });
    dividerEl.addEventListener('dragend', () => {
      flowCanvasDragTag = null;
      container.querySelectorAll('.ofp-flow-divider--reorder-dragging').forEach(el => el.classList.remove('ofp-flow-divider--reorder-dragging'));
      container.querySelectorAll('.ofp-flow-divider--reorder-above, .ofp-flow-divider--reorder-below').forEach(el =>
        el.classList.remove('ofp-flow-divider--reorder-above', 'ofp-flow-divider--reorder-below'));
    });
  });

  // --- Flow divider drop targets ---
  container.querySelectorAll('.ofp-flow-divider[data-flow-tag]').forEach(dividerEl => {
    dividerEl.addEventListener('dragover', (e) => {
      if (!flowCanvasDragTag) return;
      const tgtTag = dividerEl.dataset.flowTag;
      if (tgtTag === flowCanvasDragTag) return;
      e.preventDefault();
      e.stopPropagation();
      try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      const rect = dividerEl.getBoundingClientRect();
      const above = e.clientY < rect.top + rect.height / 2;
      dividerEl.classList.toggle('ofp-flow-divider--reorder-above', above);
      dividerEl.classList.toggle('ofp-flow-divider--reorder-below', !above);
    });
    dividerEl.addEventListener('dragleave', (e) => {
      if (!flowCanvasDragTag) return;
      if (e.target === dividerEl) {
        dividerEl.classList.remove('ofp-flow-divider--reorder-above', 'ofp-flow-divider--reorder-below');
      }
    });
    dividerEl.addEventListener('drop', (e) => {
      if (!flowCanvasDragTag) return;
      e.preventDefault();
      e.stopPropagation();
      const tgtTag = dividerEl.dataset.flowTag;
      const above = dividerEl.classList.contains('ofp-flow-divider--reorder-above');
      dividerEl.classList.remove('ofp-flow-divider--reorder-above', 'ofp-flow-divider--reorder-below');
      if (flowCanvasDragTag === tgtTag) { flowCanvasDragTag = null; return; }
      _ofpReorderFlow(flowCanvasDragTag, tgtTag, above ? 'before' : 'after');
      flowCanvasDragTag = null;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
    });
  });

  // Node click → detail panel. Don't open if the click landed on the
  // delete button or the issues chip (those have their own handlers).
  container.querySelectorAll('.ofp-node').forEach(node => {
    node.addEventListener('click', (e) => {
      if (e.target.closest('.ofp-node__del') || e.target.closest('.ofp-node__chip')) return;
      const ref = node.dataset.ofpLine;
      if (!ref) return;
      const [kind, idxStr] = ref.split(':');
      const idx = Number(idxStr);
      const arr = kind === 'direct' ? (model.laborLines || []) : (model.indirectLaborLines || []);
      const line = arr[idx];
      if (!line) return;
      if (activeSection === 'labor' && _useDShell()) {
        _opOpenDrawer(kind === 'direct' ? 'direct' : 'indirect', idx);
        return;
      }
      _openOfpDetail(container, line, kind, idx);
      container.querySelectorAll('.ofp-node--selected').forEach(n => n.classList.remove('ofp-node--selected'));
      node.classList.add('ofp-node--selected');
    });
  });

  // v0.2 — Add button on each area header (and v0.10 sub-area headers)
  container.querySelectorAll('.ofp-add-btn, .ofp-subarea__add').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const area = btn.dataset.ofpAddArea;
      const subArea = btn.dataset.ofpAddSubarea || null;
      if (!area) return;
      _ofpAddLineToArea(area, subArea);
    });
  });

  // v0.2 — Delete button on each node card
  container.querySelectorAll('.ofp-node__del').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const kind = btn.dataset.ofpDelKind;
      const idx = Number(btn.dataset.ofpDelIdx);
      const name = btn.dataset.ofpDelName || 'this activity';
      if (!(await showConfirm(`Delete "${name}"? This removes the underlying labor line.`, { okLabel: 'Delete', danger: true }))) return;
      _opDrawer = null;
      _ofpDeleteLine(kind, idx);
    });
  });

  // v0.2 — Drag-and-drop reassign between areas. Persists as line.flowLane.
  let dragInfo = null;
  container.querySelectorAll('.ofp-node').forEach(node => {
    node.addEventListener('dragstart', (e) => {
      const kind = node.dataset.ofpKind;
      const idx = Number(node.dataset.ofpIdx);
      dragInfo = { kind, idx };
      node.classList.add('ofp-node--dragging');
      try { e.dataTransfer.effectAllowed = 'all'; } catch (_) {}
    });
    node.addEventListener('dragend', () => {
      node.classList.remove('ofp-node--dragging');
      dragInfo = null;
      container.querySelectorAll('.ofp-area--dragover').forEach(el => el.classList.remove('ofp-area--dragover'));
    });
  });
  container.querySelectorAll('.ofp-area[data-ofp-area]').forEach(area => {
    const targetArea = area.dataset.ofpArea;
    area.addEventListener('dragover', (e) => {
      if (!dragInfo) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      area.classList.add('ofp-area--dragover');
    });
    area.addEventListener('dragleave', (e) => {
      // Only drop the highlight when leaving the area itself, not a child.
      if (e.target === area) area.classList.remove('ofp-area--dragover');
    });
    area.addEventListener('drop', (e) => {
      e.preventDefault();
      area.classList.remove('ofp-area--dragover');
      if (!dragInfo) return;
      const { kind, idx } = dragInfo;
      const arr = kind === 'direct' ? (model.laborLines || []) : (model.indirectLaborLines || []);
      const line = arr[idx];
      dragInfo = null;
      if (!line) return;
      // Dropping into the area the line is already in: say so instead of
      // silently doing nothing (2026-07-14 — silent no-ops read as broken).
      const currentArea = kind === 'direct' ? _classifyAreaFromLine(line) : 'support';
      if (currentArea === targetArea) {
        const meta = (model.ofpAreas || []).find(a => a.key === targetArea);
        try { showToast(`Already in ${meta ? meta.label : targetArea}.`, 'info'); } catch (_) {}
        return;
      }
      // Indirect labor lives in 'support' by convention. Allow override
      // anyway — the user knows what they want.
      line.flowLane = targetArea;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      try { showToast(`Reassigned to ${targetArea === 'returnsVas' ? 'Returns/VAS' : (targetArea.charAt(0).toUpperCase() + targetArea.slice(1))}.`, 'success'); } catch (_) {}
    });
  });

  // v0.10 — Sub-area drop targets. Card-drag with dragInfo set drops on
  // a sub-area → line.flowSubArea = subKey AND line.flowLane = areaKey.
  // Drop on the (other) bucket clears flowSubArea (line falls back to
  // keyword classification within parent). stopPropagation prevents the
  // outer .ofp-area drop from also firing.
  container.querySelectorAll('.ofp-subarea[data-subarea-key]').forEach(subEl => {
    const targetArea = subEl.dataset.areaKey;
    const targetSub = subEl.dataset.subareaKey;
    subEl.addEventListener('dragover', (e) => {
      if (!dragInfo) return;
      e.preventDefault();
      e.stopPropagation();
      try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      subEl.classList.add('ofp-subarea--dragover');
    });
    subEl.addEventListener('dragleave', (e) => {
      if (e.target === subEl) subEl.classList.remove('ofp-subarea--dragover');
    });
    subEl.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      subEl.classList.remove('ofp-subarea--dragover');
      if (!dragInfo) return;
      const { kind, idx } = dragInfo;
      const arr = kind === 'direct' ? (model.laborLines || []) : (model.indirectLaborLines || []);
      const line = arr[idx];
      dragInfo = null;
      if (!line) return;
      // Always set parent flowLane to the area we dropped into.
      line.flowLane = targetArea;
      if (targetSub === '__other__') {
        // Drop on (other) → clear sub-area override; line falls back
        // to keyword classification within parent.
        delete line.flowSubArea;
        _markCmDirty();
        if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
        renderSection();
        try { showToast('Cleared sub-area assignment.', 'success'); } catch (_) {}
      } else {
        line.flowSubArea = targetSub;
        const a = (model.ofpAreas || []).find(x => x.key === targetArea);
        const sa = a ? (a.subAreas || []).find(x => x.key === targetSub) : null;
        const lbl = sa ? `${a.label} → ${sa.label}` : targetSub;
        _markCmDirty();
        if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
        renderSection();
        try { showToast(`Moved to ${lbl}`, 'success'); } catch (_) {}
      }
    });
  });

  // v0.3a.1 drop-to-connect RETIRED (Brock ruling 2026-07-14): dropping a
  // card onto another card used to link both on a flow path (path_tag) via
  // stopPropagation handlers here. In dense columns nearly every drop lands
  // on a card, so the common intent — move the line to that area — silently
  // turned into a flow-link instead ("drag doesn't work"). Now card drops
  // bubble to the .ofp-area / .ofp-subarea handlers above and MOVE the line.
  // Flow tags are assigned explicitly via the card's ✎ detail drawer
  // (path_tag select, incl. "+ new flow") or Manage Flows.

  // v0.2.2 — Modal close paths: × button, Esc key, click on backdrop.
  const modal = container.querySelector('#ofp-detail-modal');
  const panel = container.querySelector('#ofp-detail-panel');
  const closeModal = () => {
    if (modal) modal.style.display = 'none';
    // v0.3a.8 — don't touch panel.style.display here. Setting it to
    // 'none' on close left a stale inline style that the next
    // _openOfpDetail() (which only resets modal.style.display) never
    // cleared, so subsequent opens showed an empty drawer. Modal
    // visibility is controlled by the OUTER overlay's display.
    document.body.style.overflow = '';
    container.querySelectorAll('.ofp-node--selected').forEach(n => n.classList.remove('ofp-node--selected'));
  };
  // Click on backdrop (modal root, not the dialog) closes.
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }
  // × button + edit-on-labor inside the dialog.
  if (panel) {
    panel.addEventListener('click', (e) => {
      const action = e.target?.dataset?.ofpAction;
      if (action === 'close') {
        closeModal();
      } else if (action === 'edit-on-labor') {
        closeModal();
        navigateSection('labor');
      }
    });
  }
  // Esc to close. Bind once per renderSection — store on container so
  // we can detach if container is wiped (renderSection re-builds the
  // child tree but reuses #cm-section-content; the listener follows).
  const onEsc = (e) => {
    if (e.key !== 'Escape') return;
    if (modal && modal.style.display !== 'none') closeModal();
  };
  document.addEventListener('keydown', onEsc);
  // Attach a cleanup hook on the container so a future bindSectionEvents
  // call can detach the previous listener (re-renders rewire everything).
  if (container._ofpEscDetach) try { container._ofpEscDetach(); } catch (_) {}
  container._ofpEscDetach = () => document.removeEventListener('keydown', onEsc);
}

/**
 * Collect distinct path_tag values across direct + indirect labor lines
 * for autocomplete in the detail panel. Returns a sorted array; empty
 * tags are dropped.
 */

/**
 * v0.3a.4 — Draw dotted bezier connectors between same-flow cards
 * across adjacent main-row areas (Inbound → Storage → Outbound).
 * Wide areas (Returns/VAS, Support, Unclassified) are skipped — they
 * don't fit the left-to-right flow concept.
 *
 * Algorithm:
 *   1. Walk every card in the three main areas; bucket by (path_tag, area).
 *   2. For each flow, for each adjacent populated area pair, draw one
 *      bezier from (source-area right edge, mean Y of that flow's cards)
 *      to (target-area left edge, mean Y of that flow's cards).
 *   3. Stroke = flow color; dasharray for dotted; low opacity so cards
 *      stay visually dominant.
 *
 * If a flow has cards only in one main area (or none), nothing draws.
 * If a flow skips an area (e.g., crossdock: Inbound + Outbound, no Storage),
 * the connector hops directly across the gap — populated-area order, not
 * raw area order.
 */
function _renderOfpFlowConnectors(container) {
  const svg = container.querySelector('.ofp-flow-overlay');
  if (!svg) return;
  const svgRect = svg.getBoundingClientRect();
  if (!svgRect.width) return; // not laid out yet

  const mainAreas = ['inbound', 'storage', 'outbound'];
  // Map<flowTag, Map<areaKey, { ys: number[], leftX, rightX }>>
  const byFlow = new Map();

  for (const areaKey of mainAreas) {
    const areaEl = container.querySelector(`.ofp-area[data-ofp-area="${areaKey}"]`);
    if (!areaEl) continue;
    const areaRect = areaEl.getBoundingClientRect();
    const areaLeftX = areaRect.left - svgRect.left;
    const areaRightX = areaRect.right - svgRect.left;
    const cards = Array.from(areaEl.querySelectorAll('.ofp-node'));
    for (const card of cards) {
      // v0.3a.4 hotfix — read tag from the rendered pill's data
      // attribute. Must be data-flow-tag, NOT pill.textContent: post-v0.4
      // the pill displays the editable label (which can differ from the
      // canonical tag the connector logic groups on). Pills are rendered
      // by _renderOfpNode unconditionally when the line has a path_tag,
      // so DOM remains an authoritative source.
      const pillEl = card.querySelector('.ofp-node__flow-pill');
      const tag = (pillEl?.dataset?.flowTag || '').trim();
      if (!tag) continue;
      const cardRect = card.getBoundingClientRect();
      const cy = cardRect.top + cardRect.height / 2 - svgRect.top;
      if (!byFlow.has(tag)) byFlow.set(tag, new Map());
      const areaMap = byFlow.get(tag);
      if (!areaMap.has(areaKey)) {
        areaMap.set(areaKey, { ys: [], leftX: areaLeftX, rightX: areaRightX });
      }
      areaMap.get(areaKey).ys.push(cy);
    }
  }

  const flowStrs = [];
  for (const [tag, areaMap] of byFlow) {
    const populated = mainAreas.filter(k => areaMap.has(k));
    if (populated.length < 2) continue;
    const color = _flowColor(tag);
    for (let i = 0; i < populated.length - 1; i++) {
      const from = areaMap.get(populated[i]);
      const to = areaMap.get(populated[i + 1]);
      const fromY = from.ys.reduce((a, b) => a + b, 0) / from.ys.length;
      const toY = to.ys.reduce((a, b) => a + b, 0) / to.ys.length;
      const x1 = from.rightX;
      const x2 = to.leftX;
      const dx = Math.max(20, (x2 - x1) * 0.45);
      const d = `M ${x1.toFixed(1)} ${fromY.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${fromY.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${toY.toFixed(1)}, ${x2.toFixed(1)} ${toY.toFixed(1)}`;
      flowStrs.push(`<path d="${d}" stroke="${color}" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" fill="none" opacity="0.75" />`);
    }
  }
  // Set viewBox/size to match canvas so coords are pixels
  svg.setAttribute('width', String(Math.round(svgRect.width)));
  svg.setAttribute('height', String(Math.round(svgRect.height)));
  svg.innerHTML = flowStrs.join('');
}

/**
 * Defaults for "+ Add" on each area. Activity name + role + a sane MHE
 * are seeded so the new card reads as a real placeholder rather than
 * an empty row, and so the keyword classifier puts it back in the same
 * area on next render even before the user fills in details.
 */
const _OFP_AREA_DEFAULTS = {
  inbound:    { activity_name: 'Receiving',          position: 'Receiver',         mhe_type: 'sit-down forklift', it_device: 'RF', uom_in: 'pallet', uom_out: 'pallet' },
  storage:    { activity_name: 'Putaway',            position: 'Putaway Driver',   mhe_type: 'reach truck',       it_device: 'RF', uom_in: 'pallet', uom_out: 'pallet' },
  outbound:   { activity_name: 'Picking',            position: 'Picker',           mhe_type: 'EPJ',               it_device: 'RF', uom_in: 'each',   uom_out: 'each' },
  returnsVas: { activity_name: 'Returns Processing', position: 'Returns Clerk',    mhe_type: '',                  it_device: 'RF', uom_in: 'each',   uom_out: 'each' },
  support:    { activity_name: 'Lead',               position: 'Operations Lead',  mhe_type: '',                  it_device: '' },
};

function _ofpAddLineToArea(areaKey, subAreaKey) {
  // For built-in areas use the curated default seed (with sensible
  // activity_name + role + MHE). For custom user-added areas fall back
  // to a generic placeholder labelled with the area's display name.
  const builtinDef = _OFP_AREA_DEFAULTS[areaKey];
  const meta = _ofpAreaMeta(areaKey);
  // v0.10 — When adding into a sub-area, seed activity_name from the
  // sub-area label so the new line is recognizable without extra typing.
  let seedDef;
  if (subAreaKey) {
    const sa = (meta.subAreas || []).find(s => s.key === subAreaKey);
    seedDef = {
      activity_name: sa ? sa.label : (meta.label || 'Activity'),
      position: '',
      mhe_type: '',
      it_device: '',
      uom_in: 'pallet',
      uom_out: 'pallet',
    };
  } else {
    seedDef = builtinDef || {
      activity_name: meta.label || 'Activity',
      position: '',
      mhe_type: '',
      it_device: '',
      uom_in: 'pallet',
      uom_out: 'pallet',
    };
  }
  if (areaKey === 'unclassified') return; // not allowed; UI also blocks
  // Support area → indirect labor; everything else → direct labor.
  if (areaKey === 'support') {
    if (!Array.isArray(model.indirectLaborLines)) model.indirectLaborLines = [];
    const line = {
      ...seedDef,
      annual_hours: 2080,
      hourly_rate: 0,
      burden_pct: 30,
      employment_type: 'permanent',
      flowLane: 'support',
      pricing_bucket: defaultBucketFor('labor'),
    };
    if (subAreaKey) line.flowSubArea = subAreaKey;
    model.indirectLaborLines.push(line);
    if (activeSection === 'labor') _opDrawer = { kind: 'indirect', idx: model.indirectLaborLines.length - 1 };
  } else {
    if (!Array.isArray(model.laborLines)) model.laborLines = [];
    const line = {
      ...seedDef,
      volume: 0,
      base_uph: 0,
      annual_hours: 0,
      hourly_rate: 0,
      burden_pct: 30,
      employment_type: 'permanent',
      temp_agency_markup_pct: 0,
      performance_variance_pct: 0,
      flowLane: areaKey,
      pricing_bucket: defaultBucketFor('labor'),
    };
    if (subAreaKey) line.flowSubArea = subAreaKey;
    model.laborLines.push(line);
    if (activeSection === 'labor') {
      _opDrawer = { kind: 'direct', idx: model.laborLines.length - 1 };
      _selectedLaborIdx = model.laborLines.length - 1;
    }
  }
  _markCmDirty();
  if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
  renderSection();
}

function _ofpDeleteLine(kind, idx) {
  const arr = kind === 'direct' ? (model.laborLines || []) : (model.indirectLaborLines || []);
  if (!arr[idx]) return;
  arr.splice(idx, 1);
  _markCmDirty();
  if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
  renderSection();
}

function _openOfpDetail(container, line, kind, idx) {
  const panel = container.querySelector('#ofp-detail-panel');
  if (!panel) return;
  const opHrs = calc.operatingHours(model.shifts || {});
  const lc = model.laborCosting || {};
  const fte = calc.fte(line, opHrs);
  const cost = kind === 'direct'
    ? calc.directLineAnnualSimple(line, lc)
    : calc.indirectLineAnnualSimple(line, opHrs, lc);
  const area = kind === 'direct' ? _classifyAreaFromLine(line) : 'support';
  const meta = _ofpAreaMeta(area);
  // 2026-04-30 (G6): indirect labor uses role_name, not activity_name.
  const name = line.activity_name || line.role_name || line.position || line.role || '(unnamed)';
  const arrayPath = kind === 'direct' ? 'laborLines' : 'indirectLaborLines';

  // Build the area override <select> options from the per-cost-model
  // registry. "" means flowLane is unset → fall through to keyword
  // classification.
  const areaOpts = [
    { val: '', label: 'Auto (keyword match)' },
    ..._ofpRegistry().map(a => ({ val: a.key, label: a.label })),
  ];
  const areaSelectHtml = areaOpts.map(o =>
    `<option value="${o.val}" ${(line.flowLane || '') === o.val ? 'selected' : ''}>${escapeHtml(o.label)}</option>`
  ).join('');

  panel.innerHTML = `
    <div class="ofp-detail-panel__header" style="border-top:4px solid ${meta.color};">
      <div>
        <div class="ofp-detail-panel__area">${escapeHtml(meta.label)}${kind === 'indirect' ? ' · indirect' : ''}</div>
        <div class="ofp-detail-panel__name">${escapeHtml(name)}</div>
      </div>
      <button class="hub-btn hub-btn-secondary hub-btn-sm" data-ofp-action="close" title="Close panel">✕</button>
    </div>
    <div class="ofp-detail-panel__grid">
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">Activity</label>
        <input class="hub-input ofp-edit-input" type="text" value="${escapeAttr(line.activity_name || '')}"
          data-array="${arrayPath}" data-idx="${idx}" data-field="activity_name" />
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">Position / Role</label>
        ${(() => {
          // Pull positions catalog from the same source the Labor page
          // uses (model.shifts.positions). Filter by direct vs indirect.
          const positions = (model.shifts && model.shifts.positions) || [];
          const wantIndirect = kind !== 'direct';
          const eligible = positions.filter(pp => wantIndirect ? pp.category === 'indirect' : pp.category !== 'indirect');
          const currentId = line.position_id || '';
          return `
            <select class="hub-input ofp-edit-input" data-array="${arrayPath}" data-idx="${idx}" data-field="position_id">
              <option value="" ${!currentId ? 'selected' : ''}>— Manual —</option>
              ${eligible.map(pp => `
                <option value="${escapeAttr(pp.id)}" ${currentId === pp.id ? 'selected' : ''}>${escapeHtml(pp.name)}${pp.employment_type === 'temp_agency' ? ' · Temp' : ''} · $${(pp.hourly_wage || 0).toFixed(2)}</option>
              `).join('')}
            </select>
          `;
        })()}
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">Functional Area</label>
        <select class="hub-input ofp-edit-input" data-array="${arrayPath}" data-idx="${idx}" data-field="flowLane">
          ${areaSelectHtml}
        </select>
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">Flow</label>
        <select class="hub-input ofp-edit-input" data-array="${arrayPath}" data-idx="${idx}" data-field="path_tag">
          <option value="" ${!line.path_tag ? 'selected' : ''}>(none)</option>
          ${_ofpAllFlowTags().map(t => {
            const lbl = _ofpFlowLabel(t);
            const display = lbl === t ? lbl : `${lbl} (${t})`;
            return `<option value="${escapeAttr(t)}" ${line.path_tag === t ? 'selected' : ''}>${escapeHtml(display)}</option>`;
          }).join('')}
          <option value="__OFP_NEW_FLOW__">+ New flow…</option>
        </select>
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">UoM In</label>
        <select class="hub-input ofp-edit-input" data-array="${arrayPath}" data-idx="${idx}" data-field="uom_in">
          <option value="" ${!line.uom_in ? 'selected' : ''}>—</option>
          ${_OFP_UOMS.map(u => `<option value="${u}" ${(line.uom_in || '').toLowerCase() === u ? 'selected' : ''}>${u}</option>`).join('')}
        </select>
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">UoM Out</label>
        <select class="hub-input ofp-edit-input" data-array="${arrayPath}" data-idx="${idx}" data-field="uom_out">
          <option value="" ${!line.uom_out ? 'selected' : ''}>—</option>
          ${_OFP_UOMS.map(u => `<option value="${u}" ${(line.uom_out || '').toLowerCase() === u ? 'selected' : ''}>${u}</option>`).join('')}
        </select>
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">MHE</label>
        <select class="hub-input ofp-edit-input" data-array="${arrayPath}" data-idx="${idx}" data-field="mhe_type">
          ${_OFP_MHE_OPTIONS.map(([v, l]) => `<option value="${v}" ${(line.mhe_type || '') === v ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}
        </select>
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">IT / Device</label>
        <select class="hub-input ofp-edit-input" data-array="${arrayPath}" data-idx="${idx}" data-field="it_device">
          ${_OFP_IT_OPTIONS.map(([v, l]) => `<option value="${v}" ${(line.it_device || '') === v ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}
        </select>
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">Volume (annual)</label>
        <input class="hub-input ofp-edit-input" type="number" min="0" step="1" value="${Number(line.volume) || 0}"
          data-array="${arrayPath}" data-idx="${idx}" data-field="volume" data-type="number" />
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">UPH</label>
        <input class="hub-input ofp-edit-input" type="number" min="0" step="1" value="${Number(line.base_uph) || 0}"
          data-array="${arrayPath}" data-idx="${idx}" data-field="base_uph" data-type="number" />
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">Hourly Rate ($)</label>
        <input class="hub-input ofp-edit-input" type="number" min="0" step="0.5" value="${Number(line.hourly_rate) || 0}"
          data-array="${arrayPath}" data-idx="${idx}" data-field="hourly_rate" data-type="number" />
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">FTE (computed)</label>
        <div class="ofp-detail-panel__field-value">${fte.toFixed(2)}</div>
      </div>
      <div class="ofp-detail-panel__field">
        <label class="ofp-detail-panel__field-label">Annual Cost (computed)</label>
        <div class="ofp-detail-panel__field-value">${calc.formatCurrency(cost, { compact: false })}</div>
      </div>
    </div>
    <div class="ofp-detail-panel__footer">
      <span class="cm-subtle u-cap">v0.2 — edits write through to the Labor page model. FTE + Cost recompute on commit.</span>
      <button class="hub-btn hub-btn-sm" data-ofp-action="edit-on-labor">Open in Labor page →</button>
    </div>
  `;
  // v0.2.2 — show the modal overlay (parent of #ofp-detail-panel).
  const modal = container.querySelector('#ofp-detail-modal');
  if (modal) {
    modal.style.display = 'flex';
    panel.style.display = ''; // v0.3a.8 — clear any stale inline 'none' from older close handlers
    document.body.style.overflow = 'hidden'; // prevent background scroll while modal open
    // Focus the first editable input so keyboard users land in the form.
    const firstInput = panel.querySelector('.ofp-edit-input');
    if (firstInput) try { firstInput.focus(); firstInput.select?.(); } catch (_) {}
  } else {
    // Fallback if the modal scaffold is missing for any reason — show
    // the panel inline (degenerate to v0.2 behavior).
    panel.style.display = 'block';
  }

  // Wire the editable inputs. Use commit-on-change semantics for text /
  // number / select so a full re-render doesn't steal focus on the first
  // keystroke (same issue Brock hit with Shift Structure 2026-04-22).
  _bindOfpPanelInputs(panel, container);
}

/**
 * Bind editable inputs inside the OFP detail panel. Mirrors the central
 * data-array binder but commits on 'change' (not 'input') so a typed
 * value isn't truncated by an interim re-render.
 */
function _bindOfpPanelInputs(panel, container) {
  panel.querySelectorAll('.ofp-edit-input[data-array]').forEach(input => {
    const arrayPath = input.dataset.array;
    const idx = Number(input.dataset.idx);
    const field = input.dataset.field;
    const isNum = input.dataset.type === 'number';
    const arr = arrayPath === 'laborLines' ? (model.laborLines || []) : (model.indirectLaborLines || []);
    if (!arr[idx]) return;
    input.addEventListener('change', async () => {
      let val = input.value;
      if (isNum) val = val === '' ? 0 : Number(val);
      // Empty string for flowLane = clear override (back to keyword auto).
      if (field === 'flowLane' && val === '') val = undefined;
      // Empty string for mhe_type / it_device = clear (treat 'none').
      if ((field === 'mhe_type' || field === 'it_device') && val === '') val = undefined;
      // v0.3a.1 — Flow "+ New flow…" sentinel triggers a prompt for
      // the new tag name. If user cancels or types blank, restore the
      // previous selection without persisting the change.
      // v0.4 — slugify the input + register in the flow registry so it
      // shows up everywhere (manager modal, autocomplete dropdown).
      if (field === 'path_tag' && val === '__OFP_NEW_FLOW__') {
        const newLabel = await showPrompt('Name this flow (e.g. Full Pallet, Loose Case):', '');
        if (!newLabel || !newLabel.trim()) {
          input.value = arr[idx].path_tag || '';
          return;
        }
        const labelTrim = newLabel.trim();
        // Build a unique tag from the label (kebab-case, dedup).
        const slug = labelTrim.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 32) || 'flow';
        const existing = new Set((model.ofpFlows || []).map(f => f.tag));
        let tag = slug;
        let n = 2;
        while (existing.has(tag)) { tag = `${slug}-${n++}`; }
        _ofpRegisterFlow(tag, labelTrim);
        val = tag;
      }
      // Empty path_tag = clear (so the line drops back to "(untagged)").
      if (field === 'path_tag' && val === '') val = undefined;
      if (val === undefined) {
        delete arr[idx][field];
      } else {
        arr[idx][field] = val;
      }
      // Recompute hours if volume or UPH changed (mirrors what the Labor
      // page does on those fields).
      if ((field === 'volume' || field === 'base_uph') && typeof recomputeLineHours === 'function') {
        try { recomputeLineHours(arr[idx]); } catch (_) {}
      }
      // v0.3a.9 — Position picker side effects. When the user selects a
      // position from the catalog, sync the same line attrs the Labor
      // page sync's (hourly_rate, employment_type, markup, burden, etc.)
      // so the cost calc downstream stays defensible. Mirrors the
      // [data-whatif-position] change handler at line ~7234.
      if (field === 'position_id') {
        const posId = arr[idx].position_id;
        const positions = (model.shifts && model.shifts.positions) || [];
        if (posId) {
          const pos = positions.find(pp => pp.id === posId);
          if (pos) {
            if (pos.is_salaried) {
              arr[idx].hourly_rate = 0;
              arr[idx].annual_salary = Number(pos.annual_salary) || 0;
              arr[idx].pay_type = 'salary';
            } else {
              arr[idx].hourly_rate = Number(pos.hourly_wage) || 0;
              arr[idx].pay_type = 'hourly';
            }
            arr[idx].employment_type = pos.employment_type || 'permanent';
            if (pos.employment_type === 'temp_agency') {
              arr[idx].temp_agency_markup_pct = Number(pos.temp_markup_pct) || 0;
            }
            arr[idx].burden_pct = (pos.benefit_load_pct != null && pos.benefit_load_pct !== '')
              ? Number(pos.benefit_load_pct) || 0
              : null;
            // Hint activity_name from the position when blank
            if (!arr[idx].activity_name) arr[idx].activity_name = pos.name;
          }
        }
      }
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
    });
  });
}

// ============================================================
// v0.4 — Manage Functional Areas modal
// ============================================================
//
// Opens a centered dialog with a row-per-area editable table:
//   color picker | label | keyword chips | display mode | line count | delete
// Each edit mutates model.ofpAreas immediately and re-renders both the
// canvas behind and the modal body (so the row-count column stays fresh).
// `unclassified` is protected — the classifier requires it as a fallback
// bucket; UI disables its delete button.

function _ofpOpenManageAreasModal(container, focusKey) {
  const panel = container.querySelector('#ofp-areas-panel');
  const modal = container.querySelector('#ofp-areas-modal');
  if (!panel || !modal) return;
  panel.innerHTML = _renderManageAreasModal();
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
  _bindManageAreasEvents(container);
  if (focusKey) {
    const row = panel.querySelector(`[data-area-row-key="${focusKey}"]`);
    if (row) {
      row.scrollIntoView({ block: 'center' });
      const lblInput = row.querySelector('input[data-area-field="label"]');
      if (lblInput) try { lblInput.focus(); lblInput.select?.(); } catch (_) {}
    }
  }
}


function _bindManageAreasEvents(container) {
  const modal = container.querySelector('#ofp-areas-modal');
  const panel = container.querySelector('#ofp-areas-panel');
  if (!modal || !panel) return;

  const closeModal = () => {
    modal.style.display = 'none';
    document.body.style.overflow = '';
    if (container._ofpAreasMgrEscDetach) try { container._ofpAreasMgrEscDetach(); } catch (_) {}
    container._ofpAreasMgrEscDetach = null;
  };

  // Close handlers — × button + Done button + click-on-backdrop
  panel.querySelectorAll('[data-ofp-action="close-areas-modal"]').forEach(btn => {
    btn.addEventListener('click', closeModal);
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Esc → close. Detach previous Esc listener first to avoid stacking.
  if (container._ofpAreasMgrEscDetach) try { container._ofpAreasMgrEscDetach(); } catch (_) {}
  const onEsc = (e) => {
    if (e.key === 'Escape' && modal.style.display !== 'none') closeModal();
  };
  document.addEventListener('keydown', onEsc);
  container._ofpAreasMgrEscDetach = () => document.removeEventListener('keydown', onEsc);

  // Field edits — label, color, displayMode. Each edit mutates the
  // registry, re-renders the section, then re-opens the modal so the
  // user can keep editing.
  panel.querySelectorAll('[data-area-field]').forEach(input => {
    input.addEventListener('change', () => {
      const key = input.dataset.areaKey;
      const field = input.dataset.areaField;
      const a = model.ofpAreas.find(x => x.key === key);
      if (!a) return;
      a[field] = input.value;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container);
    });
  });

  // Keyword chip removal
  panel.querySelectorAll('.ofp-area-mgr__chip-x').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.dataset.areaKey;
      const kw = btn.dataset.keyword;
      const a = model.ofpAreas.find(x => x.key === key);
      if (!a) return;
      a.keywords = (a.keywords || []).filter(k => k !== kw);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container);
    });
  });

  // Keyword chip add — Enter or comma in the chip-input commits.
  panel.querySelectorAll('.ofp-area-mgr__chip-input').forEach(input => {
    const commit = () => {
      const key = input.dataset.areaKey;
      const raw = (input.value || '').trim().toLowerCase();
      if (!raw) return;
      const a = model.ofpAreas.find(x => x.key === key);
      if (!a) return;
      const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
      a.keywords = Array.from(new Set([...(a.keywords || []), ...parts]));
      input.value = '';
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, key);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        commit();
      }
    });
    input.addEventListener('blur', commit);
  });

  // Delete area
  panel.querySelectorAll('.ofp-area-mgr__del[data-area-key]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const key = btn.dataset.areaKey;
      const count = Number(btn.dataset.areaCount) || 0;
      const a = model.ofpAreas.find(x => x.key === key);
      if (!a || a.isProtected) return;
      let msg = `Delete Functional Area "${a.label}"?`;
      if (count > 0) {
        msg += `\n\n${count} activit${count === 1 ? 'y is' : 'ies are'} currently in this area. They will be reassigned to "Unclassified" (or re-classified by keyword match if their override is cleared).`;
      }
      if (!(await showConfirm(msg, { okLabel: 'Delete', danger: true }))) return;
      // Clear flowLane on any line that explicitly points to this area.
      // Cleared lines fall through to keyword classification on the next render.
      (model.laborLines || []).forEach(l => {
        if (l.flowLane === key) delete l.flowLane;
      });
      (model.indirectLaborLines || []).forEach(l => {
        if (l.flowLane === key) delete l.flowLane;
      });
      // Remove from registry.
      model.ofpAreas = model.ofpAreas.filter(x => x.key !== key);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container);
    });
  });

  // Add area
  const addBtn = panel.querySelector('[data-ofp-action="add-area"]');
  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      const label = await showPrompt('Name the new Functional Area:', 'New Area');
      if (!label || !label.trim()) return;
      const slug = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 40);
      const existing = new Set(model.ofpAreas.map(a => a.key));
      let key = slug || `area-${model.ofpAreas.length + 1}`;
      let n = 2;
      while (existing.has(key)) { key = `${slug || 'area'}-${n++}`; }
      const palette = ['#0EA5E9', '#8B5CF6', '#16A34A', '#F59E0B', '#64748B', '#DC2626', '#EC4899', '#06B6D4', '#84CC16', '#A855F7', '#F97316', '#14B8A6'];
      const usedColors = new Set(model.ofpAreas.map(a => a.color));
      const color = palette.find(c => !usedColors.has(c)) || palette[model.ofpAreas.length % palette.length];
      // Insert with sortOrder just before the unclassified bucket so
      // the new area appears in the main flow rather than after the
      // catch-all (Unclassified should always be last).
      const unclassified = model.ofpAreas.find(a => a.key === 'unclassified');
      const beforeUnc = unclassified ? unclassified.sortOrder : model.ofpAreas.length;
      const newArea = {
        key,
        label: label.trim(),
        color,
        keywords: [],
        displayMode: 'main',
        isProtected: false,
        sortOrder: beforeUnc,
      };
      if (unclassified) unclassified.sortOrder = beforeUnc + 1;
      model.ofpAreas.push(newArea);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, key);
    });
  }

  // v0.6 — Show/hide toggle (👁) on each row
  panel.querySelectorAll('.ofp-mgr-row__visible[data-area-key]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.dataset.areaKey;
      const a = model.ofpAreas.find(x => x.key === key);
      if (!a) return;
      a.hidden = !a.hidden;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, key);
    });
  });

  // v0.5 — Up/Down buttons
  panel.querySelectorAll('.ofp-mgr-row__move[data-area-key]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.dataset.areaKey;
      const dir = btn.dataset.move;
      if (dir === 'up') _ofpMoveAreaUp(key);
      else _ofpMoveAreaDown(key);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, key);
    });
  });

  // v0.5 — Drag-handle drag/drop reorder. Closure-scoped sourceKey so
  // it doesn't collide with anything else.
  let areaRowDragKey = null;
  panel.querySelectorAll('.ofp-mgr-row__grip[data-area-key]').forEach(grip => {
    grip.addEventListener('dragstart', (e) => {
      areaRowDragKey = grip.dataset.areaKey;
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', areaRowDragKey); } catch (_) {}
      const row = grip.closest('tr');
      if (row) row.classList.add('ofp-mgr-row--dragging');
    });
    grip.addEventListener('dragend', () => {
      areaRowDragKey = null;
      panel.querySelectorAll('.ofp-mgr-row--dragging').forEach(r => r.classList.remove('ofp-mgr-row--dragging'));
      panel.querySelectorAll('.ofp-mgr-row--drop-above, .ofp-mgr-row--drop-below').forEach(r =>
        r.classList.remove('ofp-mgr-row--drop-above', 'ofp-mgr-row--drop-below'));
    });
  });
  panel.querySelectorAll('tr.ofp-mgr-row[data-area-row-key]').forEach(row => {
    row.addEventListener('dragover', (e) => {
      if (!areaRowDragKey) return;
      const tgtKey = row.dataset.areaRowKey;
      if (tgtKey === areaRowDragKey) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      const rect = row.getBoundingClientRect();
      const above = e.clientY < rect.top + rect.height / 2;
      row.classList.toggle('ofp-mgr-row--drop-above', above);
      row.classList.toggle('ofp-mgr-row--drop-below', !above);
    });
    row.addEventListener('dragleave', (e) => {
      if (e.target === row || row.contains(e.target) === false) {
        row.classList.remove('ofp-mgr-row--drop-above', 'ofp-mgr-row--drop-below');
      }
    });
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      const tgtKey = row.dataset.areaRowKey;
      const above = row.classList.contains('ofp-mgr-row--drop-above');
      row.classList.remove('ofp-mgr-row--drop-above', 'ofp-mgr-row--drop-below');
      if (!areaRowDragKey || areaRowDragKey === tgtKey) return;
      _ofpReorderArea(areaRowDragKey, tgtKey, above ? 'before' : 'after');
      const moved = areaRowDragKey;
      areaRowDragKey = null;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, moved);
    });
  });

  // ============================================================
  // v0.10 — Sub-area handlers: chevron toggle, edit, add, delete, etc.
  // ============================================================

  // Chevron — toggle expand/collapse for an area's sub-area rows
  panel.querySelectorAll('[data-action="toggle-expand"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.dataset.areaKey;
      const set = (typeof window !== 'undefined' && window.__ofpExpandedAreas) || new Set();
      if (set.has(key)) set.delete(key); else set.add(key);
      if (typeof window !== 'undefined') window.__ofpExpandedAreas = set;
      _ofpOpenManageAreasModal(container, key);
    });
  });

  // Add sub-area
  panel.querySelectorAll('[data-action="add-subarea"]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const areaKey = btn.dataset.areaKey;
      const a = model.ofpAreas.find(x => x.key === areaKey);
      if (!a) return;
      const label = await showPrompt(`Name the new Sub-Area for "${a.label}" (e.g. Bulk, Rack, Forward Pick):`, 'New Sub-Area');
      if (!label || !label.trim()) return;
      const labelTrim = label.trim();
      const slug = labelTrim.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 32) || 'sub';
      if (!Array.isArray(a.subAreas)) a.subAreas = [];
      const existing = new Set(a.subAreas.map(s => s.key));
      let key = slug;
      let n = 2;
      while (existing.has(key)) { key = `${slug}-${n++}`; }
      const palette = ['#0EA5E9', '#8B5CF6', '#16A34A', '#F59E0B', '#EC4899', '#06B6D4', '#84CC16', '#A855F7', '#F97316', '#14B8A6', '#94A3B8', '#7C3AED'];
      const usedColors = new Set(a.subAreas.map(s => s.color));
      const color = palette.find(c => !usedColors.has(c)) || palette[a.subAreas.length % palette.length];
      const next = (a.subAreas.reduce((mx, s) => Math.max(mx, s.sortOrder || 0), -1)) + 1;
      a.subAreas.push({ key, label: labelTrim, color, keywords: [], sortOrder: next, hidden: false });
      // Auto-expand when adding the first sub-area
      const set = (typeof window !== 'undefined' && window.__ofpExpandedAreas) || new Set();
      set.add(areaKey);
      if (typeof window !== 'undefined') window.__ofpExpandedAreas = set;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, areaKey);
    });
  });

  // Sub-area field edits (color, label)
  panel.querySelectorAll('[data-subarea-field]').forEach(input => {
    input.addEventListener('change', () => {
      const areaKey = input.dataset.areaKey;
      const subKey = input.dataset.subareaKey;
      const field = input.dataset.subareaField;
      const a = model.ofpAreas.find(x => x.key === areaKey);
      if (!a) return;
      const sa = (a.subAreas || []).find(x => x.key === subKey);
      if (!sa) return;
      sa[field] = input.value;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, areaKey);
    });
  });

  // Sub-area keyword chip removal
  panel.querySelectorAll('.ofp-area-mgr__chip-x[data-scope="sub"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const areaKey = btn.dataset.areaKey;
      const subKey = btn.dataset.subareaKey;
      const kw = btn.dataset.keyword;
      const a = model.ofpAreas.find(x => x.key === areaKey);
      if (!a) return;
      const sa = (a.subAreas || []).find(x => x.key === subKey);
      if (!sa) return;
      sa.keywords = (sa.keywords || []).filter(k => k !== kw);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, areaKey);
    });
  });

  // Sub-area keyword chip add (Enter or comma)
  panel.querySelectorAll('.ofp-area-mgr__chip-input[data-scope="sub"]').forEach(input => {
    const commit = () => {
      const areaKey = input.dataset.areaKey;
      const subKey = input.dataset.subareaKey;
      const raw = (input.value || '').trim().toLowerCase();
      if (!raw) return;
      const a = model.ofpAreas.find(x => x.key === areaKey);
      if (!a) return;
      const sa = (a.subAreas || []).find(x => x.key === subKey);
      if (!sa) return;
      const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
      sa.keywords = Array.from(new Set([...(sa.keywords || []), ...parts]));
      input.value = '';
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, areaKey);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        commit();
      }
    });
    input.addEventListener('blur', commit);
  });

  // Sub-area visibility toggle
  panel.querySelectorAll('[data-toggle="sub-visible"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const areaKey = btn.dataset.areaKey;
      const subKey = btn.dataset.subareaKey;
      const a = model.ofpAreas.find(x => x.key === areaKey);
      if (!a) return;
      const sa = (a.subAreas || []).find(x => x.key === subKey);
      if (!sa) return;
      sa.hidden = !sa.hidden;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, areaKey);
    });
  });

  // Sub-area up/down move
  panel.querySelectorAll('[data-sub-move]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const areaKey = btn.dataset.areaKey;
      const subKey = btn.dataset.subareaKey;
      const dir = btn.dataset.subMove;
      if (dir === 'up') _ofpMoveSubAreaUp(areaKey, subKey);
      else _ofpMoveSubAreaDown(areaKey, subKey);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, areaKey);
    });
  });

  // Sub-area delete
  panel.querySelectorAll('[data-sub-delete]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const areaKey = btn.dataset.areaKey;
      const subKey = btn.dataset.subareaKey;
      const a = model.ofpAreas.find(x => x.key === areaKey);
      if (!a) return;
      const sa = (a.subAreas || []).find(x => x.key === subKey);
      if (!sa) return;
      const lineCount = (model.laborLines || []).filter(l => l.flowSubArea === subKey).length
                      + (model.indirectLaborLines || []).filter(l => l.flowSubArea === subKey).length;
      let msg = `Delete Sub-Area "${sa.label}" from "${a.label}"?`;
      if (lineCount > 0) {
        msg += `\n\n${lineCount} activit${lineCount === 1 ? 'y has' : 'ies have'} an explicit override pointing to this sub-area; the override will be cleared (lines fall back to keyword classification within "${a.label}").`;
      }
      if (!(await showConfirm(msg, { okLabel: 'Delete', danger: true }))) return;
      // Clear flowSubArea on lines that explicitly point here
      (model.laborLines || []).forEach(l => { if (l.flowSubArea === subKey) delete l.flowSubArea; });
      (model.indirectLaborLines || []).forEach(l => { if (l.flowSubArea === subKey) delete l.flowSubArea; });
      a.subAreas = a.subAreas.filter(x => x.key !== subKey);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageAreasModal(container, areaKey);
    });
  });
}

// ============================================================
// v0.4 — Manage Flows modal
// ============================================================
//
// Same UX pattern as Manage Areas: centered dialog, editable rows,
// + Add / × Delete. Schema simpler — flow has tag (canonical id, also
// stored on each line.path_tag), label (display name; can differ from
// tag), and optional color override.
//
// Tag is immutable post-creation in v0.4 — renaming via the label is
// the supported path. (Renaming tags would require rewriting every
// line.path_tag reference; we may add a migration helper later.)

function _ofpOpenManageFlowsModal(container, focusTag) {
  const panel = container.querySelector('#ofp-flows-panel');
  const modal = container.querySelector('#ofp-flows-modal');
  if (!panel || !modal) return;
  panel.innerHTML = _renderManageFlowsModal();
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
  _bindManageFlowsEvents(container);
  if (focusTag) {
    const row = panel.querySelector(`[data-flow-row-tag="${focusTag}"]`);
    if (row) {
      row.scrollIntoView({ block: 'center' });
      const lblInput = row.querySelector('input[data-flow-field="label"]');
      if (lblInput) try { lblInput.focus(); lblInput.select?.(); } catch (_) {}
    }
  }
}


function _bindManageFlowsEvents(container) {
  const modal = container.querySelector('#ofp-flows-modal');
  const panel = container.querySelector('#ofp-flows-panel');
  if (!modal || !panel) return;

  const closeModal = () => {
    modal.style.display = 'none';
    document.body.style.overflow = '';
    if (container._ofpFlowsMgrEscDetach) try { container._ofpFlowsMgrEscDetach(); } catch (_) {}
    container._ofpFlowsMgrEscDetach = null;
  };

  panel.querySelectorAll('[data-ofp-action="close-flows-modal"]').forEach(btn => {
    btn.addEventListener('click', closeModal);
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  if (container._ofpFlowsMgrEscDetach) try { container._ofpFlowsMgrEscDetach(); } catch (_) {}
  const onEsc = (e) => {
    if (e.key === 'Escape' && modal.style.display !== 'none') closeModal();
  };
  document.addEventListener('keydown', onEsc);
  container._ofpFlowsMgrEscDetach = () => document.removeEventListener('keydown', onEsc);

  // Field edits — label, color
  panel.querySelectorAll('[data-flow-field]').forEach(input => {
    input.addEventListener('change', () => {
      const tag = input.dataset.flowTag;
      const field = input.dataset.flowField;
      const f = model.ofpFlows.find(x => x.tag === tag);
      if (!f) return;
      f[field] = input.value;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageFlowsModal(container, tag);
    });
  });

  // Reset color override (↻ button)
  panel.querySelectorAll('.ofp-flow-mgr__reset-color').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tag = btn.dataset.flowTag;
      const f = model.ofpFlows.find(x => x.tag === tag);
      if (!f) return;
      delete f.color;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageFlowsModal(container, tag);
    });
  });

  // Delete flow
  panel.querySelectorAll('.ofp-area-mgr__del[data-flow-tag]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const tag = btn.dataset.flowTag;
      const count = Number(btn.dataset.flowCount) || 0;
      const f = model.ofpFlows.find(x => x.tag === tag);
      if (!f) return;
      let msg = `Delete Flow "${f.label}"?`;
      if (count > 0) {
        msg += `\n\n${count} activit${count === 1 ? 'y' : 'ies'} reference this flow. They will become untagged.`;
      }
      if (!(await showConfirm(msg, { okLabel: 'Delete', danger: true }))) return;
      // Untag every line that points to this flow.
      (model.laborLines || []).forEach(l => { if (l.path_tag === tag) delete l.path_tag; });
      (model.indirectLaborLines || []).forEach(l => { if (l.path_tag === tag) delete l.path_tag; });
      // Remove from registry.
      model.ofpFlows = model.ofpFlows.filter(x => x.tag !== tag);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageFlowsModal(container);
    });
  });

  // Add flow
  const addBtn = panel.querySelector('[data-ofp-action="add-flow"]');
  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      const label = await showPrompt('Name the new Flow (e.g. Full Pallet, Case Pick, Kitting):', 'New Flow');
      if (!label || !label.trim()) return;
      const labelTrim = label.trim();
      const slug = labelTrim.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 32) || 'flow';
      const existing = new Set(model.ofpFlows.map(f => f.tag));
      let tag = slug;
      let n = 2;
      while (existing.has(tag)) { tag = `${slug}-${n++}`; }
      const next = (model.ofpFlows.reduce((mx, f) => Math.max(mx, f.sortOrder || 0), -1)) + 1;
      model.ofpFlows.push({ tag, label: labelTrim, sortOrder: next });
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageFlowsModal(container, tag);
    });
  }

  // v0.6 — Show/hide toggle (👁) on each row
  panel.querySelectorAll('.ofp-mgr-row__visible[data-flow-tag]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tag = btn.dataset.flowTag;
      const f = model.ofpFlows.find(x => x.tag === tag);
      if (!f) return;
      f.hidden = !f.hidden;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageFlowsModal(container, tag);
    });
  });

  // v0.5 — Up/Down buttons (flows)
  panel.querySelectorAll('.ofp-mgr-row__move[data-flow-tag]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tag = btn.dataset.flowTag;
      const dir = btn.dataset.move;
      if (dir === 'up') _ofpMoveFlowUp(tag);
      else _ofpMoveFlowDown(tag);
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageFlowsModal(container, tag);
    });
  });

  // v0.5 — Drag-handle drag/drop reorder (flows)
  let flowRowDragTag = null;
  panel.querySelectorAll('.ofp-mgr-row__grip[data-flow-tag]').forEach(grip => {
    grip.addEventListener('dragstart', (e) => {
      flowRowDragTag = grip.dataset.flowTag;
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', flowRowDragTag); } catch (_) {}
      const row = grip.closest('tr');
      if (row) row.classList.add('ofp-mgr-row--dragging');
    });
    grip.addEventListener('dragend', () => {
      flowRowDragTag = null;
      panel.querySelectorAll('.ofp-mgr-row--dragging').forEach(r => r.classList.remove('ofp-mgr-row--dragging'));
      panel.querySelectorAll('.ofp-mgr-row--drop-above, .ofp-mgr-row--drop-below').forEach(r =>
        r.classList.remove('ofp-mgr-row--drop-above', 'ofp-mgr-row--drop-below'));
    });
  });
  panel.querySelectorAll('tr.ofp-mgr-row[data-flow-row-tag]').forEach(row => {
    row.addEventListener('dragover', (e) => {
      if (!flowRowDragTag) return;
      const tgtTag = row.dataset.flowRowTag;
      if (tgtTag === flowRowDragTag) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
      const rect = row.getBoundingClientRect();
      const above = e.clientY < rect.top + rect.height / 2;
      row.classList.toggle('ofp-mgr-row--drop-above', above);
      row.classList.toggle('ofp-mgr-row--drop-below', !above);
    });
    row.addEventListener('dragleave', (e) => {
      if (e.target === row || row.contains(e.target) === false) {
        row.classList.remove('ofp-mgr-row--drop-above', 'ofp-mgr-row--drop-below');
      }
    });
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      const tgtTag = row.dataset.flowRowTag;
      const above = row.classList.contains('ofp-mgr-row--drop-above');
      row.classList.remove('ofp-mgr-row--drop-above', 'ofp-mgr-row--drop-below');
      if (!flowRowDragTag || flowRowDragTag === tgtTag) return;
      _ofpReorderFlow(flowRowDragTag, tgtTag, above ? 'before' : 'after');
      const moved = flowRowDragTag;
      flowRowDragTag = null;
      _markCmDirty();
      if (!userHasInteracted) { userHasInteracted = true; updateValidation(); }
      renderSection();
      _ofpOpenManageFlowsModal(container, moved);
    });
  });
}

/** Inline OFP styles. Scoped via .ofp- prefix so they don't bleed. */

function renderTimeline() {
  const flagOn = typeof window !== 'undefined' && window.COST_MODEL_MONTHLY_ENGINE !== false;
  const frozenBanner = renderFrozenBanner();

  if (!flagOn) {
    return `
      ${frozenBanner}
      <div class="cm-section">
        <h2 class="cm-section-title">Cashflow &amp; P&amp;L <span style="font-size:11px;color:var(--ies-gray-400);font-weight:500;margin-left:8px;">Legacy mode</span></h2>
        <div class="hub-card" style="background:var(--c-warn-bg);border:1px solid #fcd34d;color:var(--c-warn-ink);padding:16px;">
          <strong>Monthly engine is disabled.</strong> Re-enable it in the browser console to view the cashflow projection:
          <code style="display:block;margin-top:8px;background:#fff;padding:8px;border-radius:4px;font-family:monospace;">window.COST_MODEL_MONTHLY_ENGINE = true;</code>
        </div>
      </div>
    `;
  }

  // Build the bundle on demand so Timeline works without a Summary round-trip.
  const bundle = ensureMonthlyBundle();

  if (!bundle || !bundle.cashflow || bundle.cashflow.length === 0) {
    return `
      <div class="cm-section">
        <h2 class="cm-section-title">Cashflow &amp; P&amp;L</h2>
        <div class="hub-card" style="padding:24px;text-align:center;color:var(--ies-gray-400);">
          Add labor, equipment, and pricing inputs to generate the monthly cashflow & P&L. Empty models have no data to render.
        </div>
      </div>
    `;
  }

  // Aggregate monthly cashflow for the Timeline table
  const periods = bundle.periods;
  const byId = new Map(periods.map(p => [p.id, p]));
  const rows = bundle.cashflow.map(cf => {
    const p = byId.get(cf.period_id);
    return {
      label: p?.label || '',
      period_index: p?.period_index ?? 0,
      is_pre_go_live: p?.is_pre_go_live ?? false,
      revenue: cf.revenue,
      opex: cf.opex,
      ebitda: cf.ebitda,
      net_income: cf.net_income,
      capex: cf.capex,
      ocf: cf.operating_cash_flow,
      fcf: cf.free_cash_flow,
      cum_fcf: cf.cumulative_cash_flow,
    };
  }).sort((a, b) => a.period_index - b.period_index);

  // Year-over-year totals for a quick summary strip
  const yearly = {};
  for (const r of rows) {
    if (r.is_pre_go_live) continue;
    const yr = Math.floor(r.period_index / 12) + 1;
    if (!yearly[yr]) yearly[yr] = { revenue: 0, opex: 0, net_income: 0, fcf: 0 };
    yearly[yr].revenue    += r.revenue;
    yearly[yr].opex       += r.opex;
    yearly[yr].net_income += r.net_income;
    yearly[yr].fcf        += r.fcf;
  }

  const fmt = (n) => {
    const a = Math.abs(n);
    if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return n.toFixed(0);
  };

  // Cumulative-cash-flow trend colors
  const payback = rows.find(r => r.cum_fcf >= 0 && !r.is_pre_go_live);

  const lastCumFcf = rows[rows.length - 1].cum_fcf;

  return `
    ${frozenBanner}
    <div class="cm-section">
      <div class="cm-timeline-meta">
        <h2 class="cm-timeline-meta__title">Cashflow &amp; P&amp;L</h2>
        <span class="cm-timeline-meta__hint">${rows.length} months · Phase 1 monthly engine</span>
      </div>

      <!-- KPI strip (primitives kit) — hover any tile for breakdown -->
      <div class="hub-kpi-strip mb-4">
        <div class="hub-kpi-tile" data-cm-disclose="cf-total-revenue" title="Hover for breakdown · Sum of all monthly revenue">
          <div class="hub-kpi-tile__label">Total Revenue</div>
          <div class="hub-kpi-tile__value hub-kpi-tile__value--brand">$${fmt(rows.reduce((s, r) => s + r.revenue, 0))}</div>
        </div>
        <div class="hub-kpi-tile" data-cm-disclose="cf-total-opex" title="Hover for breakdown · Sum of all monthly opex">
          <div class="hub-kpi-tile__label">Total Opex</div>
          <div class="hub-kpi-tile__value">$${fmt(rows.reduce((s, r) => s + r.opex, 0))}</div>
        </div>
        <div class="hub-kpi-tile" data-cm-disclose="cf-cum-fcf" title="Hover for breakdown · Cumulative free cash flow at end of contract">
          <div class="hub-kpi-tile__label">Cumulative FCF</div>
          <div class="hub-kpi-tile__value" style="color:${lastCumFcf >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'};">$${fmt(lastCumFcf)}</div>
        </div>
        <div class="hub-kpi-tile" data-cm-disclose="cf-payback" title="Hover for breakdown · First month cumulative FCF turns positive">
          <div class="hub-kpi-tile__label">Payback Month</div>
          <div class="hub-kpi-tile__value">${payback ? payback.label : '—'}</div>
        </div>
      </div>

      <!-- Year summary -->
      <div class="hub-card mb-4">
        <h3 class="hub-section-heading">Annual Roll-Up</h3>
        <table class="hub-datatable hub-datatable--dense">
          <thead><tr><th>Year</th><th class="hub-num">Revenue</th><th class="hub-num">Opex</th><th class="hub-num">Net Income</th><th class="hub-num">FCF</th></tr></thead>
          <tbody>
            ${Object.entries(yearly).map(([yr, y]) => `
              <tr>
                <td>Y${yr}</td>
                <td class="hub-num">$${fmt(y.revenue)}</td>
                <td class="hub-num">$${fmt(y.opex)}</td>
                <td class="hub-num">$${fmt(y.net_income)}</td>
                <td class="hub-num" style="color:${y.fcf >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'};">$${fmt(y.fcf)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <!-- Monthly cashflow table (first 24 months + cumulative) -->
      <div class="hub-card">
        <h3 class="hub-section-heading">Monthly Cashflow (first 24 months)</h3>
        <div class="cm-timeline-monthly-scroll">
          <table class="hub-datatable hub-datatable--dense">
            <thead>
              <tr>
                <th>Month</th>
                <th class="hub-num">Revenue</th>
                <th class="hub-num">Opex</th>
                <th class="hub-num">EBITDA</th>
                <th class="hub-num">Net Income</th>
                <th class="hub-num">CapEx</th>
                <th class="hub-num">FCF</th>
                <th class="hub-num">Cum FCF</th>
              </tr>
            </thead>
            <tbody>
              ${rows.slice(0, 24).map(r => `
                <tr class="${r.is_pre_go_live ? 'cm-timeline-pre-go-live' : ''}">
                  <td class="u-semibold">${r.label}${r.is_pre_go_live ? ' <span class="cm-timeline-pre-go-live-tag">pre-live</span>' : ''}</td>
                  <td class="hub-num">$${fmt(r.revenue)}</td>
                  <td class="hub-num">$${fmt(r.opex)}</td>
                  <td class="hub-num">$${fmt(r.ebitda)}</td>
                  <td class="hub-num">$${fmt(r.net_income)}</td>
                  <td class="hub-num">${r.capex > 0 ? '$' + fmt(r.capex) : '—'}</td>
                  <td class="hub-num" style="color:${r.fcf >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'};">$${fmt(r.fcf)}</td>
                  <td class="hub-num" style="font-weight:700;color:${r.cum_fcf >= 0 ? 'var(--ies-green)' : 'var(--ies-red)'};">$${fmt(r.cum_fcf)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ${rows.length > 24 ? `<div class="hub-field__hint mt-2">…${rows.length - 24} more months (full 60-month view coming in the Phase 5 assumption studio)</div>` : ''}
      </div>
    </div>
  `;
}

// ============================================================
// SECTION 15: ASSUMPTIONS (Phase 3 — design heuristics catalog + overrides)
// ============================================================

/**
 * Lazy-load the heuristics catalog + override jsonb. Called from bindSectionEvents
 * when the Assumptions section is first opened so mount() stays fast.
 */
// 2026-07-14 — bumped on every LOCAL override edit (Assumptions inputs,
// resets, Labor Factors Workforce Strategy). ensureHeuristicsLoaded's
// override re-fetch is skipped when the epoch moved while it awaited:
// walked live, a load kicked off on first section render resolved AFTER
// the user's first edit and clobbered it with the pre-save row.
let _heurEditEpoch = 0;

async function ensureHeuristicsLoaded() {
  const epoch = _heurEditEpoch;
  if (heuristicsCatalog.length === 0) {
    try { heuristicsCatalog = await api.fetchDesignHeuristics(); }
    catch (e) { console.warn('[CM] ensureHeuristicsLoaded:', e); heuristicsCatalog = []; }
  }
  // Overrides come from the project jsonb; re-fetch from the active model on
  // each call — UNLESS the user edited overrides while we were fetching.
  const projectId = model?.id;
  if (projectId) {
    try {
      const p = await api.getModel(projectId);
      if (epoch === _heurEditEpoch) heuristicOverrides = setHeuristicOverrides(p?.heuristic_overrides || {});
    } catch (_) { if (epoch === _heurEditEpoch) heuristicOverrides = {}; }
  } else {
    // Unsaved model — keep local overrides in the model itself
    if (epoch === _heurEditEpoch) heuristicOverrides = setHeuristicOverrides(model?.heuristicOverrides || {});
  }
}

const HEURISTIC_CATEGORY_LABELS = {
  financial: 'Financial',
  working_capital: 'Working Capital',
  labor: 'Labor',
  ramp_seasonality: 'Ramp & Seasonality',
  ops_escalation: 'Operations & Escalation',
};

/**
 * Phase 6 — load the planning-ratios catalog + categories + per-project
 * overrides. Mirrors ensureHeuristicsLoaded(). Guarded against re-entry.
 */
async function ensurePlanningRatiosLoaded() {
  if (_planningRatiosLoadInFlight) return;
  _planningRatiosLoadInFlight = true;
  try {
    if (planningRatiosCatalog.length === 0 || planningRatioCategories.length === 0) {
      const [cats, rows] = await Promise.all([
        api.fetchPlanningRatioCategories().catch(() => []),
        api.fetchPlanningRatios().catch(() => []),
      ]);
      planningRatioCategories = cats || [];
      planningRatiosCatalog = rows || [];
    }
    const projectId = model?.id;
    if (projectId) {
      try {
        const p = await api.getModel(projectId);
        planningRatioOverrides = (p && p.planning_ratio_overrides) || {};
      } catch (_) { planningRatioOverrides = {}; }
    } else {
      planningRatioOverrides = (model && model.planningRatioOverrides) || {};
    }
  } finally {
    _planningRatiosLoadInFlight = false;
  }
}

/**
 * Feature flag — default ON. Set `window.COST_MODEL_PLANNING_RATIOS = false`
 * in console to hide the Planning Ratios sub-section without touching code.
 */
function isPlanningRatiosFlagOn() {
  return typeof window === 'undefined' || window.COST_MODEL_PLANNING_RATIOS !== false;
}

/**
 * Format a ratio's effective value for display. Coerces percent to "%" and
 * respects value_unit hints. Structured types (array/lookup/tiered) render
 * as a terse summary.
 */
function formatRatioValue(resolved) {
  if (!resolved || resolved.value === null || resolved.value === undefined) return '—';
  const { value, def } = resolved;
  if (def && (def.value_type === 'array' || def.value_type === 'lookup' || def.value_type === 'tiered')) {
    if (Array.isArray(value)) return `[${value.length} values]`;
    if (typeof value === 'object') return `{${Object.keys(value).length} keys}`;
    return String(value);
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (def && def.value_type === 'percent') return `${(n * 100).toFixed(n >= 0.1 ? 1 : 2)}%`;
  if (def && def.value_type === 'psf') return `$${n.toFixed(3)}`;
  if (def && def.value_type === 'per_unit') return `$${n.toLocaleString()}`;
  return n % 1 === 0 ? String(n) : n.toFixed(2);
}

/** Returns { value, isStructured } for editor rendering. */
function ratioEditorValue(code, def) {
  const ov = planningRatioOverrides[code];
  if (ov && ov.value !== null && ov.value !== undefined && ov.value !== '') return { value: ov.value, isStructured: false };
  if (!def) return { value: '', isStructured: false };
  if (def.value_type === 'array' || def.value_type === 'lookup' || def.value_type === 'tiered') {
    return { value: null, isStructured: true };
  }
  return { value: '', isStructured: false };
}

function renderAssumptions() {
  const cat = heuristicsCatalog;
  if (!cat || cat.length === 0) {
    return `
      <div class="cm-section-header">
        <h2>Assumptions</h2>
        <div class="cm-section-header__intro">
          <p class="cm-subtle">All design heuristics that shape this scenario's math.</p>
        </div>
      </div>
      <div class="cm-empty-state">Loading heuristics catalog…</div>
    `;
  }

  const overrideCount = scenarios.countOverrideChanges(cat, heuristicOverrides);
  const grouped = new Map();
  for (const h of cat) {
    if (!grouped.has(h.category)) grouped.set(h.category, []);
    grouped.get(h.category).push(h);
  }
  // 2026-07-14 (Brock): most impactful tables first — labor is the dominant
  // 3PL cost driver, working capital the least-touched. Unknown categories
  // sort after the known set, in catalog order.
  const CAT_ORDER = ['labor', 'financial', 'ops_escalation', 'ramp_seasonality', 'working_capital'];
  const orderedGroups = Array.from(grouped.entries()).sort((a, b) => {
    const ia = CAT_ORDER.indexOf(a[0]), ib = CAT_ORDER.indexOf(b[0]);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const fmtEffective = (h) => {
    const eff = scenarios.heuristicEffective(h, heuristicOverrides);
    if (eff === null || eff === undefined || eff === '') return '—';
    return String(eff);
  };
  const fmtDefault = (h) => {
    if (h.data_type === 'enum') return h.default_enum || '—';
    return h.default_value !== null && h.default_value !== undefined ? String(h.default_value) : '—';
  };
  const isOverride = (h) => {
    if (!Object.prototype.hasOwnProperty.call(heuristicOverrides, h.key)) return false;
    const v = heuristicOverrides[h.key];
    if (v === null || v === undefined || v === '') return false;
    const def_val = h.data_type === 'enum' ? h.default_enum : h.default_value;
    return String(v) !== String(def_val);
  };

  return `
    <div class="cm-section-header">
      <h2>Assumptions
        ${overrideCount > 0
          ? `<span class="hub-status-chip cm-chip-warn">${overrideCount} override${overrideCount === 1 ? '' : 's'}</span>`
          : `<span class="hub-status-chip cm-chip-info">all standard values</span>`}
      </h2>
      <div class="cm-section-header__intro">
        <p class="cm-subtle">Design heuristics drive the calc engine beyond the external rate cards. Defaults come from GXO/IES standards. Overrides are captured per scenario and frozen at approval time.</p>
        <div class="cm-section-header__actions">
          <button class="hub-btn hub-btn-sm" data-cm-action="reset-all-heuristics">↺ Reset all to defaults</button>
        </div>
      </div>
    </div>

    <div class="cm-assumptions-grid">
    ${orderedGroups.map(([category, items]) => `
      <div class="cm-card">
        <h3>${HEURISTIC_CATEGORY_LABELS[category] || category}</h3>
        <table class="cm-table">
          <thead>
            <tr>
              <th>Heuristic</th>
              <th style="width:30%;">Description</th>
              <th class="cm-th-num" style="width:90px;">Default</th>
              <th class="cm-th-num" style="width:140px;">Your Value</th>
              <th class="cm-th-center" style="width:70px;">Reset</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(h => `
              <tr data-heuristic-key="${h.key}"${isOverride(h) ? ' class="cm-row--override"' : ''}>
                <td>
                  <div class="cm-cell-title">${h.label}</div>
                  <div class="cm-cell-meta">${h.key}${h.unit ? ` · ${h.unit}` : ''}</div>
                </td>
                <td class="cm-cell-notes">${h.description || ''}</td>
                <td class="cm-num">${fmtDefault(h)}</td>
                <td class="cm-num">
                  ${h.data_type === 'enum'
                    ? `<select class="hub-input" data-heuristic-input="${h.key}" style="width:130px;">
                         ${(Array.isArray(h.allowed_enums) ? h.allowed_enums : []).map(opt => `<option value="${opt}" ${String(heuristicOverrides[h.key] || h.default_enum) === String(opt) ? 'selected' : ''}>${opt}</option>`).join('')}
                       </select>`
                    : `<input class="hub-input" type="number" step="any" data-heuristic-input="${h.key}" value="${heuristicOverrides[h.key] !== undefined && heuristicOverrides[h.key] !== null ? heuristicOverrides[h.key] : ''}" placeholder="${fmtDefault(h)}" style="width:120px;text-align:right;" />`
                  }
                </td>
                <td class="u-center">
                  ${isOverride(h)
                    ? `<button class="hub-btn hub-btn-sm" data-cm-action="reset-heuristic" data-heuristic-key="${h.key}" title="Reset to standard value (${fmtDefault(h)})">↺</button>`
                    : `<button class="hub-btn hub-btn-sm" disabled title="At standard value — edit Your Value to override; this button then reverts it" style="opacity:.35;cursor:default;">↺</button>`}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `).join('')}
    </div>

    ${renderHouseAssumptionsCard()}

    ${renderPlanningRatios()}
  `;
}

/**
 * Phase 6 — render the 142-rule Planning Ratios catalog as a collapsible
 * library below the 26-row Assumptions. Each category card expands to show
 * its rules with source + applicability + override. Feature-flagged.
 */
function renderPlanningRatios() {
  if (!isPlanningRatiosFlagOn()) return '';
  if (!planningRatiosCatalog.length) {
    return `
      <div class="cm-section-divider"></div>
      <div class="cm-card">
        <h3>Planning Ratios <span class="hub-status-chip cm-chip-info">Loading…</span></h3>
        <p class="cm-subtle">Engineering defaults catalog (spans of control, facility ratios, storage PSF, seasonality, …).</p>
      </div>
    `;
  }

  const ctx = {
    // R12 — vertical from new dedicated field with legacy fallback
    vertical: (model && model.projectDetails && (model.projectDetails.vertical || _legacyEnvToVertical(model.projectDetails.environment))) || null,
    // R12 — environment_type now means storage climate (was conflated)
    environment_type: (model && model.projectDetails && (model.projectDetails.storageEnvironment || _legacyEnvToStorage(model.projectDetails.environment))) || null,
    automation_level: null,
    market_tier: null,
  };
  const grouped = planningRatios.groupByCategory(planningRatiosCatalog, planningRatioCategories);
  const overrideCount = planningRatios.countRatioOverrides(planningRatioOverrides);
  // 2026-04-21 PM: count stale-unreviewed across all categories for the audit
  // banner. Once a row is marked reviewed on this project, it's excluded from
  // this count (even if the catalog source_date is still pre-2022).
  const staleUnreviewedCount = planningRatios.countStaleUnreviewed(planningRatiosCatalog, planningRatioOverrides);

  return `
    <div class="cm-section-divider"></div>
    <div class="cm-section-header">
      <h2>Planning Ratios
        ${overrideCount > 0
          ? `<span class="hub-status-chip cm-chip-warn">${overrideCount} override${overrideCount === 1 ? '' : 's'}</span>`
          : `<span class="hub-status-chip cm-chip-info">${planningRatiosCatalog.length} rules · ${planningRatioCategories.length} categories</span>`}
        ${staleUnreviewedCount > 0
          ? `<span class="hub-status-chip cm-chip-stale" title="${staleUnreviewedCount} rule${staleUnreviewedCount === 1 ? '' : 's'} with pre-2022 catalog source that haven't been audited on this project">${staleUnreviewedCount} need${staleUnreviewedCount === 1 ? 's' : ''} audit</span>`
          : ''}
      </h2>
      <div class="cm-section-header__intro">
        <p class="cm-subtle">Engineering defaults extracted from the reference 3PL cost model. Spans of control, space ratios, storage $/SF components, seasonality by vertical, asset loaded-cost factors. Override per-scenario; defaults apply to all projects otherwise.</p>
      </div>
      ${staleUnreviewedCount > 0 ? `
        <div class="cm-audit-banner">
          <div class="cm-audit-banner-label">
            <strong>${staleUnreviewedCount}</strong> rule${staleUnreviewedCount === 1 ? '' : 's'} cite a source dated before 2022. Audit the values for this deal, then click "Mark reviewed" on each row (or use the bulk action) to clear the flag.
          </div>
          <div class="cm-audit-banner-actions">
            <button class="hub-btn hub-btn-sm" data-cm-action="expand-all-stale-categories" title="Expand every category that contains a stale rule so you can review them inline.">Show all stale</button>
            <button class="hub-btn hub-btn-sm" data-cm-action="mark-all-stale-reviewed" title="Stamp every stale rule on this project as reviewed. Doesn't change any values; just clears the audit banner so the page reads clean once you've actually checked the numbers.">Mark all reviewed</button>
          </div>
        </div>
      ` : ''}
    </div>

    ${grouped.map(({ category, rows }) => {
      if (!rows.length) return '';
      const isOpen = _planningRatioOpenCategory === category.code;
      const resolvedList = rows.map(r => ({
        row: r,
        resolved: planningRatios.lookupRatio(r.ratio_code, ctx, planningRatiosCatalog, planningRatioOverrides),
      }));
      const overridesInCategory = resolvedList.filter(x => x.resolved.source === 'override').length;
      const staleCount = rows.filter(r => planningRatios.isStale(r)).length;
      return `
        <div class="cm-card cm-card--collapsible" data-open="${isOpen ? 'true' : 'false'}">
          <button class="cm-card-toggle" data-pr-toggle-category="${category.code}">
            <span class="cm-card-toggle__title">${escapeHtml(category.display_name)}</span>
            ${overridesInCategory > 0 ? `<span class="hub-status-chip cm-chip-warn">${overridesInCategory} override${overridesInCategory === 1 ? '' : 's'}</span>` : ''}
            ${staleCount > 0 ? `<span class="hub-status-chip cm-chip-stale" title="${staleCount} row(s) with pre-2022 source — audit recommended">${staleCount} stale</span>` : ''}
            <span class="cm-card-toggle__count">${rows.length} rule${rows.length === 1 ? '' : 's'}</span>
            <span class="cm-card-toggle__caret">${isOpen ? '▾' : '▸'}</span>
          </button>
          ${isOpen ? `
            ${category.description ? `<p class="cm-card-body__hint" style="padding:10px 16px 0;">${escapeHtml(category.description)}</p>` : ''}
            <table class="cm-table">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th style="width:28%;">Notes</th>
                  <th class="cm-th-num" style="width:110px;">Default</th>
                  <th class="cm-th-num" style="width:150px;">Your Value</th>
                  <th style="width:160px;">Source</th>
                  <th class="cm-th-center" style="width:50px;">Reset</th>
                </tr>
              </thead>
              <tbody>
                ${resolvedList.map(({ row: r, resolved }) => {
                  const structured = r.value_type === 'array' || r.value_type === 'lookup' || r.value_type === 'tiered';
                  const isOver = resolved.source === 'override';
                  // Per-project stale check — the user can "Mark reviewed" to
                  // quiet the chip on this project without changing the value
                  // (stored as `reviewed_at` on the override payload).
                  const stale = planningRatios.isStaleForProject(r, planningRatioOverrides);
                  const staleInCatalog = planningRatios.isStale(r);
                  const ov = planningRatioOverrides[r.ratio_code];
                  const reviewedAt = ov && ov.reviewed_at ? ov.reviewed_at : null;
                  const filters = [];
                  if (r.vertical) filters.push(`v: ${r.vertical}`);
                  if (r.environment_type) filters.push(`env: ${r.environment_type}`);
                  if (r.automation_level) filters.push(`auto: ${r.automation_level}`);
                  if (r.market_tier) filters.push(`tier: ${r.market_tier}`);
                  return `
                    <tr data-pr-row="${r.ratio_code}"${isOver ? ' class="cm-row--override"' : ''}>
                      <td>
                        <div class="cm-cell-title">${escapeHtml(r.display_name)}</div>
                        <div class="cm-cell-meta">${escapeHtml(r.ratio_code)}${r.value_unit ? ` · ${escapeHtml(r.value_unit)}` : ''}</div>
                        ${filters.length ? `<div class="cm-cell-filters">${filters.map(f => `<span>${escapeHtml(f)}</span>`).join('')}</div>` : ''}
                      </td>
                      <td class="cm-cell-notes">${escapeHtml(r.notes || '')}</td>
                      <td class="cm-num">${formatRatioValue({ value: r.value_type === 'array' || r.value_type === 'lookup' || r.value_type === 'tiered' ? r.value_jsonb : r.numeric_value, def: r })}</td>
                      <td class="cm-num">
                        ${structured
                          ? `<span class="u-cap u-faint">(structured)</span>`
                          : `<input class="hub-input" type="number" step="any" data-pr-input="${escapeHtml(r.ratio_code)}" value="${ov && ov.value !== undefined && ov.value !== null ? escapeHtml(String(ov.value)) : ''}" placeholder="${r.numeric_value != null ? r.numeric_value : ''}" style="width:130px;text-align:right;" />`}
                      </td>
                      <td class="cm-cell-source">
                        <div>${escapeHtml(r.source || '')}</div>
                        ${r.source_detail ? `<div class="cm-cell-source__detail">${escapeHtml(r.source_detail)}</div>` : ''}
                        ${stale
                          ? `<div class="u-mt-1"><span class="hub-status-chip cm-chip-stale cm-chip-xs" title="Source pre-2022 — recommend audit before trusting">needs refresh</span></div>`
                          : (staleInCatalog && reviewedAt ? `<div class="u-mt-1"><span class="hub-status-chip cm-chip-success cm-chip-xs" title="Pre-2022 catalog source, but marked reviewed on this project on ${escapeHtml(reviewedAt.slice(0,10))}">✓ audited</span></div>` : '')}
                      </td>
                      <td class="u-center">
                        <div class="cm-row-actions">
                          ${isOver
                            ? `<button class="hub-btn hub-btn-sm" data-cm-action="reset-planning-ratio" data-pr-code="${escapeHtml(r.ratio_code)}" title="Reset to default">↺</button>`
                            : (structured ? '' : `<button class="hub-btn hub-btn-sm" disabled title="At standard value" style="opacity:.35;cursor:default;">↺</button>`)}
                          ${stale ? `<button class="hub-btn hub-btn-sm" data-cm-action="mark-ratio-reviewed" data-pr-code="${escapeHtml(r.ratio_code)}" title="Confirm you've audited this pre-2022 value for this deal." style="background:#d1fae5;color:#065f46;border-color:#a7f3d0;">✓ Mark reviewed</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          ` : ''}
        </div>
      `;
    }).join('')}
  `;
}



// ============================================================
// SECTION 16: SCENARIOS (Phase 3 — status + clone + approve + compare)
// ============================================================

/**
 * Phase 4c: fetch the market labor profile for the active market so the
 * monthly engine can apply per-market OT/absence defaults when a labor
 * line has no per-line profile set.
 *
 * @returns {Promise<boolean>} true if a FRESH fetch happened (caller may re-render)
 */
async function ensureMarketLaborProfileLoaded() {
  const marketId = model?.projectDetails?.market;
  if (!marketId) { currentMarketLaborProfile = null; return false; }
  if (currentMarketLaborProfile && currentMarketLaborProfile.market_id === marketId) return false;
  try {
    currentMarketLaborProfile = setCurrentMarketLaborProfile(await api.fetchLaborMarketProfile(marketId));
    return true;
  } catch (_) { currentMarketLaborProfile = null; return false; }
}

async function ensureScenariosLoaded() {
  const projectId = model?.id;
  const dealId = model?.projectDetails?.dealId || model?.deal_deals_id;
  if (projectId) {
    try { currentScenario = await api.getScenarioByProject(projectId); }
    catch (_) { currentScenario = null; }
    if (currentScenario) {
      try { currentRevisions = await api.listRevisions(currentScenario.id); }
      catch (_) { currentRevisions = []; }
      // Phase 3 close-the-loop: pull snapshots so approved scenarios re-run
      // against their frozen heuristics/rates instead of the live ref_* tables.
      if (currentScenario.status === 'approved') {
        try {
          const grouped = await api.fetchSnapshots(currentScenario.id);
          currentScenarioSnapshots = setCurrentScenarioSnapshots(grouped || null);
        } catch (_) { currentScenarioSnapshots = null; }
      } else {
        currentScenarioSnapshots = setCurrentScenarioSnapshots(null);
      }
    } else {
      currentScenarioSnapshots = setCurrentScenarioSnapshots(null);
    }
  }
  if (dealId) {
    try { dealScenarios = await api.listScenarios(dealId); }
    catch (_) { dealScenarios = []; }
  } else {
    dealScenarios = [];
  }
}

/** Returns HTML for the "Reading frozen rates" banner, or empty string. */
function renderFrozenBanner() {
  if (!currentScenario || currentScenario.status !== 'approved') return '';
  if (!currentScenarioSnapshots) return '';
  const ts = currentScenario.approved_at ? new Date(currentScenario.approved_at).toLocaleDateString() : '';
  const counts = Object.fromEntries(Object.entries(currentScenarioSnapshots).map(([k, v]) => [k, (v || []).length]));
  return `
    <div class="cm-card" style="background:#ecfdf5;border-left:4px solid #059669;margin-bottom:12px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <strong style="color:#065f46;">Reading frozen rates</strong>
        <span style="font-size:12px;color:#065f46;">
          Approved ${ts}${currentScenario.approved_by ? ` · by ${currentScenario.approved_by}` : ''}
          · ${counts.labor || 0} labor · ${counts.facility || 0} facility · ${counts.heuristics || 0} heuristics frozen
        </span>
      </div>
      <div style="font-size:11px;color:#065f46;margin-top:4px;">
        Edits on this scenario spawn a child. To unfreeze, create a child scenario.
      </div>
    </div>
  `;
}

const STATUS_COLORS = {
  draft: '#6b7280',
  review: '#2563eb',
  approved: '#059669',
  archived: '#9ca3af',
};

function renderScenarios() {
  const s = currentScenario;
  const others = dealScenarios.filter(x => !s || x.id !== s.id);
  const statusColor = s ? (STATUS_COLORS[s.status] || '#6b7280') : '#6b7280';

  return `
    <div class="cm-section-header">
      <h2>Scenarios
        ${s ? `<span class="hub-status-chip" style="margin-left:8px;background:${statusColor};color:white;">${s.status}</span>` : ''}
      </h2>
      <p class="cm-subtle">Group alternative designs under one deal. Approve a scenario to freeze its rate cards + heuristics for reproducibility. Edits on approved scenarios create a child.</p>
    </div>

    ${s ? `
      <div class="cm-card u-mt-3">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
          <div style="flex:1;">
            <label class="u-cap u-muted">SCENARIO LABEL</label>
            <input class="hub-input" data-scenario-field="label" value="${s.scenario_label || 'Baseline'}" style="font-size:16px;font-weight:600;margin-top:2px;" ${s.status === 'approved' ? 'disabled' : ''} />
            <div style="margin-top:6px;">
              <label class="u-cap u-muted">DESCRIPTION</label>
              <textarea class="hub-input" data-scenario-field="description" rows="2" style="margin-top:2px;width:100%;" ${s.status === 'approved' ? 'disabled' : ''}>${s.scenario_description || ''}</textarea>
            </div>
            ${s.is_baseline ? '<div style="margin-top:6px;font-size:11px;color:var(--ies-green);">' + icon('star') + ' Baseline scenario</div>' : ''}
            ${s.parent_scenario_id ? `<div class="u-cap u-muted">Child of scenario #${s.parent_scenario_id}</div>` : ''}
            ${s.approved_at ? `<div class="u-cap u-muted u-mt-1">Approved ${new Date(s.approved_at).toLocaleString()} · by ${s.approved_by || 'system'}</div>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;min-width:180px;">
            ${s.status === 'draft' ? `
              <button class="hub-btn hub-btn-primary" data-cm-action="scenario-save-header">Save</button>
              <button class="hub-btn" data-cm-action="scenario-to-review">Move to Review</button>
              <button class="hub-btn hub-btn-success" data-cm-action="scenario-approve">Approve + Freeze Rates</button>
            ` : ''}
            ${s.status === 'review' ? `
              <button class="hub-btn hub-btn-success" data-cm-action="scenario-approve">Approve + Freeze Rates</button>
              <button class="hub-btn" data-cm-action="scenario-to-draft">Back to Draft</button>
            ` : ''}
            ${s.status === 'approved' ? `
              <button class="hub-btn hub-btn-primary" data-cm-action="scenario-clone">Edit → Spawn Child</button>
              <button class="hub-btn" data-cm-action="scenario-archive">Archive</button>
            ` : ''}
            ${s.status === 'archived' ? `
              <button class="hub-btn" data-cm-action="scenario-clone">Clone</button>
            ` : ''}
          </div>
        </div>
      </div>
    ` : `
      <div class="cm-card" style="margin-top:12px;background:var(--c-warn-bg);">
        <div class="u-between">
          <div>
            <strong>No scenarios yet.</strong> ${model.id ? 'Click <em>Initialize scenario</em> to create a baseline scenario you can branch from.' : 'Save the cost model first — scenarios attach to a saved model.'}
          </div>
          <button class="hub-btn hub-btn-primary" data-cm-action="scenario-init" ${!model.id ? 'disabled title="Save the cost model first to enable this"' : ''}>Initialize scenario</button>
        </div>
      </div>
    `}

    ${dealScenarios.length > 0 ? `
      <div class="cm-card u-mt-4">
        <div class="u-between">
          <h3 class="u-m0">Sibling scenarios on this deal (${dealScenarios.length})</h3>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="hub-btn" data-cm-action="scenario-add-sibling" title="Clone the current scenario as a new sibling — independent project + scenario you can edit (e.g., Peak-Volume, Automation-Heavy, Labor-Stress)">+ Add sibling</button>
            <button class="hub-btn hub-btn-primary" data-cm-action="scenarios-compare-picker" ${dealScenarios.length < 2 ? 'disabled title="Need at least 2 scenarios"' : ''} title="Side-by-side compare 2–4 scenarios — KPIs, pricing, inputs">⇄ Compare scenarios →</button>
          </div>
        </div>
        <table class="cm-table" style="margin-top:12px;width:100%;">
          <thead>
            <tr>
              <th class="u-left">Label</th>
              <th style="text-align:left;width:100px;">Status</th>
              <th style="text-align:left;width:120px;">Approved</th>
              <th style="text-align:right;width:90px;">Project #</th>
              <th style="width:100px;"></th>
            </tr>
          </thead>
          <tbody>
            ${dealScenarios.map(sc => `
              <tr>
                <td style="padding:6px 8px;">${sc.scenario_label}${sc.is_baseline ? ' ' + icon('star') : ''}${s && sc.id === s.id ? ' <em class="u-muted">(current)</em>' : ''}</td>
                <td><span class="hub-status-chip" style="background:${STATUS_COLORS[sc.status] || 'var(--c-muted)'};color:white;">${sc.status}</span></td>
                <td class="u-cap u-muted">${sc.approved_at ? new Date(sc.approved_at).toLocaleDateString() : '—'}</td>
                <td class="cm-num">${sc.project_id || '—'}</td>
                <td>${s && sc.id !== s.id ? `<button class="hub-btn" style="padding:2px 8px;font-size:11px;" data-cm-action="scenario-open" data-scenario-id="${sc.id}" data-project-id="${sc.project_id}">Open</button>` : ''}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : ''}

    ${currentRevisions.length > 0 ? `
      <div class="cm-card u-mt-4">
        <h3 style="margin-top:0;">Revision log (${currentRevisions.length})</h3>
        <table class="cm-table" style="width:100%;">
          <thead>
            <tr>
              <th style="text-align:left;width:60px;">Rev</th>
              <th style="text-align:left;width:160px;">When</th>
              <th style="text-align:left;width:160px;">Who</th>
              <th class="u-left">Summary</th>
            </tr>
          </thead>
          <tbody>
            ${currentRevisions.slice(0, 20).map(r => `
              <tr>
                <td><strong>#${r.revision_number}</strong></td>
                <td class="u-cap">${new Date(r.changed_at).toLocaleString()}</td>
                <td class="u-cap">${r.changed_by || '(anonymous)'}</td>
                <td>${r.change_summary || '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : ''}
  `;
}

