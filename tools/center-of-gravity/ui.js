/**
 * IES Hub — ORBIT (Center of Gravity) UI.
 *
 * 2026-12-10 overhaul (assessment Tier 3): one guided flow in the Hub's new
 * page layout (COST v2 / Gateway look) — Demand → Costs → Service → Results —
 * with a live network summary rail. Replaces the Quick/Engineering split, the
 * phase stepper and the five result tabs. The engine runs in a Web Worker via
 * calc.solveScenario (one pipeline for UI, worker and tests); this file only
 * renders its output and edits points/config. Region aware: US (imperial, $)
 * or UK & Ireland (metric, £/€, Irish Sea ferries).
 *
 * @module tools/center-of-gravity/ui
 */

import { renderScenarioLanding } from '../../shared/scenario-landing.js?v=20261207-g8';
import { showToast } from '../../shared/toast.js?v=20260705-u1a';
import { showConfirm, showPrompt } from '../../shared/confirm-modal.js?v=20260705-u1a';
import { markDirty as guardMarkDirty, markClean as guardMarkClean } from '../../shared/unsaved-guard.js?v=20260703-p34';
import { escapeHtml } from '../../shared/escape.js?v=20260702-sec2';
import * as calc from './calc.js?v=20261210-o1';
import * as ingest from './ingest.js?v=20261210-o1';
import * as bridge from './hub-bridge.js?v=20261210-o1';
import { orbitStyles } from './ui-styles.js?v=20261210-o1';
import { tradeoffChart, coverageChart } from './ui-charts.js?v=20261210-o1';
import { drawDemandMap, drawResultsMap, siteColor, setBasemaps as _setMapBasemaps } from './ui-map.js?v=20261210-o1';
import { buildAnalysisCsv, buildPerShipmentCsv, buildGeoJson, buildPptxDeck, buildPrintHtml } from './export.js?v=20261210-o1';

const esc = escapeHtml;
const GUARD_ID = 'cog';

// ------------------------------------------------------------------ state
let rootEl = null;
let points = [];
let config = { ...calc.DEFAULT_CONFIG };
let solved = null;          // last solveScenario output
let solvedFor = '';         // fingerprint of inputs the solve used
let solving = false;
let page = 'demand';
let activeScenarioId = null;
let activeParentCmId = null;
let scenarioName = '';
let isDirty = false;
let pendingUpload = null;
let showAllRows = false;
let mapPrefs = { lines: false, rings: true, labels: true, basemap: 'voyager' };
let _solveTimer = null;
let _saveTimer = null;
let _worker = null;
let _workerBroken = false;
let _solveSeq = 0;
let _zip5 = null;           // lazily loaded ZCTA resolver (US uploads)
let _defaultRegion = 'us';
let _savedCache = null;     // compare: saved scenario summaries

/** Standalone module hook: default region for NEW scenarios ('us' | 'uk_ie'). */
export function setDefaultRegion(r) { if (calc.REGIONS[r]) _defaultRegion = r; }
/** Standalone module hook: tile servers. */
export function setBasemaps(map) { _setMapBasemaps(map); }

const PAGES = [
  { key: 'demand', num: 1, name: 'Demand', blurb: 'Where your customers are and how much each one takes. Inbound suppliers or ports can be added too.' },
  { key: 'costs', num: 2, name: 'Costs', blurb: 'What moving freight and running a site cost. These set where sites go and how many pay their way.' },
  { key: 'service', num: 3, name: 'Service', blurb: 'How many sites, the service you need to hit, and the sites you already have or could use.' },
  { key: 'results', num: 4, name: 'Results', blurb: 'The recommended network, what it costs, the service it gives and how robust it is.' },
];

// ------------------------------------------------------------------ units & money
const R = () => calc.regionOf(config);
const metric = () => calc.isMetric(config);
const dUnit = () => calc.distanceUnit(config);
const money = (v, o) => calc.formatMoney(v, config, o);
const dist = (mi, o) => calc.formatDistance(mi, config, o);
const wUnit = () => calc.getWeightUnitMeta(config.weightUnit).short;
const fmt = (v, dp = 0) => (Number.isFinite(+v) ? (+v).toLocaleString(calc.currencyOf(config).locale, { maximumFractionDigits: dp, minimumFractionDigits: dp }) : '—');
const round = (v, dp) => { const f = Math.pow(10, dp); return Math.round((+v || 0) * f) / f; };

/** Config value shown in an input, converted to display units. */
function shown(key, conv) {
  const v = key.split('.').reduce((o, k) => (o == null ? o : o[k]), config);
  switch (conv) {
    case 'rate': return round(calc.toDisplayRate(+v || 0, config), 2);
    case 'dist': return round(calc.toDisplayDistance(+v || 0, config), 0);
    case 'speed': return round(calc.toDisplaySpeed(+v || 0, config), 0);
    case 'co2': return round(metric() ? (+v || 0) / calc.KM_PER_MI : (+v || 0), 3);
    case 'kg': return round((+v || 0) / calc.LB_PER_KG, 1);
    default: return v ?? '';
  }
}
/** Display value from an input → internal value. */
function internal(raw, conv) {
  if (conv === 'str' || conv === 'select') return raw;
  if (conv === 'bool') return !!raw;
  const n = parseFloat(String(raw).replace(/[,£$€\s]/g, ''));
  if (!Number.isFinite(n)) return null;
  switch (conv) {
    case 'rate': return calc.fromDisplayRate(n, config);
    case 'dist': return calc.fromDisplayDistance(n, config);
    case 'speed': return calc.fromDisplaySpeed(n, config);
    case 'co2': return metric() ? n * calc.KM_PER_MI : n;
    case 'kg': return n * calc.LB_PER_KG;
    case 'int': return Math.round(n);
    default: return n;
  }
}
function setCfg(key, value) {
  const parts = key.split('.');
  let o = config;
  for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = { ...(o[parts[i]] || {}) }; o = o[parts[i]]; }
  o[parts[parts.length - 1]] = value;
}

// ------------------------------------------------------------------ lifecycle
/**
 * Mount ORBIT.
 * @param {HTMLElement} el
 */
export async function mount(el) {
  rootEl = el;
  await renderLanding();
}

/** Cleanup. */
export function unmount() {
  clearTimeout(_solveTimer); clearTimeout(_saveTimer);
  if (_worker) { try { _worker.terminate(); } catch (_) { /* gone */ } _worker = null; }
  rootEl?.querySelectorAll('.orb-map').forEach(m => { try { m._orbMap?.remove(); } catch (_) { /* gone */ } });
  rootEl = null;
}

async function renderLanding() {
  if (!rootEl) return;
  _savedCache = null;
  await renderScenarioLanding(rootEl, {
    toolName: 'Center of Gravity',
    toolCode: 'ORBIT',
    toolKey: 'cog',
    list: () => bridge.listScenarios(),
    getId: (r) => r.id,
    getName: (r) => r.name || 'Untitled ORBIT scenario',
    getUpdated: (r) => r.updated_at || r.created_at,
    getParent: (r) => ({ cmId: r.parent_cost_model_id, dealId: r.parent_deal_id }),
    getSubtitle: (r) => {
      const d = r.scenario_data || {};
      const s = d.result?.summary;
      const n = (d.points || []).filter(p => p.type !== 'excluded').length;
      const reg = calc.REGIONS[d.config?.region]?.label || 'United States';
      return [reg, n ? `${n} demand points` : null, s ? `${s.k} site${s.k === 1 ? '' : 's'} · ${calc.formatMoney(s.networkCost, d.config || {}, { compact: true })}/yr` : null].filter(Boolean).join(' · ');
    },
    onNew: () => openEditor(null),
    onOpen: (row) => openEditor(row),
    onDelete: async (row) => { await bridge.deleteScenario(row.id); },
    onCopy: async (row) => { await bridge.duplicateScenario(row.id); },
    ...(bridge.HUB ? {
      onLink: async (row, cmId) => { await bridge.linkToCm(row.id, cmId); },
      onUnlink: async (row) => { await bridge.unlinkFromCm(row.id); },
    } : {}),
    emptyStateHint: 'Find where distribution sites should go: weighted demand in, a cost-minimizing network out — with the service it gives, what it costs and how robust it is.',
  });
}

/** Bring a saved (or new) scenario's config up to the current model. */
function migrateConfig(saved, isNew) {
  const region = saved?.region || (isNew ? _defaultRegion : 'us');
  const base = { ...calc.DEFAULT_CONFIG, ...calc.regionDefaults(region, saved?.currency) };
  const c = { ...base, ...(saved || {}) };
  c.region = region;
  if (!saved?.currency) c.currency = calc.regionOf(c).defaultCurrency;
  // Pre-2026-12-10 scenarios had no rate basis and a ×2.0 round trip on a
  // per-mile rate: keep their numbers by reading them as a fleet cost.
  if (!isNew && !saved?.rateBasis) {
    c.rateBasis = (+saved?.roundTripFactor || 2) > 1 ? 'private_fleet' : 'for_hire';
    c._migratedRateBasis = true;
  }
  if (!c.solveMode) c.solveMode = c.kAuto === false ? 'fixed' : 'cost';
  return c;
}

function openEditor(row) {
  if (!rootEl) return;
  const d = row?.scenario_data || {};
  points = Array.isArray(d.points) ? d.points.map(p => ({ ...p })) : [];
  config = migrateConfig(d.config, !row);
  solved = null; solvedFor = '';
  activeScenarioId = row?.id || null;
  activeParentCmId = row?.parent_cost_model_id || null;
  scenarioName = row?.name || '';
  isDirty = false; pendingUpload = null; showAllRows = false;
  page = points.length ? 'results' : 'demand';
  rootEl.innerHTML = renderApp();
  bindOnce();
  renderPage();
  if (points.length) solveNow();
}

// ------------------------------------------------------------------ dirty / save
function markDirty() {
  if (!isDirty) { isDirty = true; guardMarkDirty(GUARD_ID); }
  refreshTop();
  scheduleSolve();
  if (activeScenarioId) scheduleAutoSave();
}
function markClean() { isDirty = false; guardMarkClean(GUARD_ID); refreshTop(); }

function scheduleAutoSave() {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => { if (isDirty && activeScenarioId) handleSave(true); }, 2500);
}

async function handleSave(silent = false) {
  try {
    let name = scenarioName;
    if (!activeScenarioId) {
      const entered = await showPrompt('Name this scenario:', name || `ORBIT ${new Date().toLocaleDateString()}`);
      if (entered === null) return;
      name = (entered || '').trim() || `ORBIT ${new Date().toLocaleDateString()}`;
    }
    const result = solved?.ok ? { ...solved.result, summary: summaryOf(solved) } : null;
    const saved = await bridge.saveScenario({ id: activeScenarioId || undefined, name, points, config: { ...config, _migratedRateBasis: undefined }, result });
    activeScenarioId = saved?.id || activeScenarioId;
    scenarioName = saved?.name || name;
    markClean();
    if (!silent) showToast(`Saved "${scenarioName}".`, 'success');
    if (activeParentCmId && solved?.ok) {
      try {
        const facts = calc.buildCostModelFacts(solved, config, { scenarioId: activeScenarioId, scenarioName });
        if (await bridge.writebackToCostModel(activeParentCmId, facts)) showToast(`Network summary sent to Cost Model #${activeParentCmId}.`, 'info');
      } catch (err) {
        console.warn('[ORBIT] Cost Model writeback failed (non-blocking):', err);
        showToast('Saved, but the Cost Model update failed — see console.', 'warning');
      }
    }
  } catch (err) {
    console.error('[ORBIT] save failed:', err);
    showToast(`Save failed: ${err.message || err}`, 'error');
  }
}

function summaryOf(s) {
  const r = s.result;
  return { k: r.centers.length, networkCost: r.networkCost, transportCost: r.totalCost, coveragePct: r.serviceStats?.maxMiles > 0 ? r.serviceStats.coveragePct : null, co2Tons: r.co2Tons, region: config.region, currency: calc.currencyOf(config).code };
}

// ------------------------------------------------------------------ solve
function fingerprint() {
  return JSON.stringify([points.length, points.reduce((a, p) => a + (+p.weight || 0) + (+p.lat || 0) * 7 + (+p.lng || 0) * 13, 0), config]);
}
function scheduleSolve() {
  clearTimeout(_solveTimer);
  if (!points.some(p => p.type !== 'excluded')) { solved = null; refreshRail(); return; }
  refreshRail(true);
  _solveTimer = setTimeout(solveNow, 650);
}
function _getWorker() {
  if (_workerBroken || typeof Worker === 'undefined') return null;
  if (_worker) return _worker;
  try {
    _worker = new Worker(new URL('./worker.js?v=20261210-o1', import.meta.url), { type: 'module' });
    _worker.onerror = () => { _workerBroken = true; _worker = null; };
  } catch (_) { _workerBroken = true; _worker = null; }
  return _worker;
}
function solveNow() {
  clearTimeout(_solveTimer);
  if (!rootEl) return;
  if (!points.some(p => p.type !== 'excluded' && p.lat != null)) { solved = null; refreshRail(); renderPageIf('results'); return; }
  const seq = ++_solveSeq;
  const fp = fingerprint();
  solving = true; refreshRail(); refreshTop();
  const done = (res) => {
    if (seq !== _solveSeq || !rootEl) return;
    solving = false;
    if (!res.ok) { solved = null; showToast(res.error || 'Solve failed.', 'warning'); }
    else { solved = res.solved?.ok === false ? null : res.solved; solvedFor = fp; if (res.solved?.ok === false) showToast(res.solved.error, 'warning'); }
    refreshRail(); refreshTop(); refreshSpine();
    if (page === 'results') renderPage();
  };
  const payload = { id: seq, points, config: { ...config, _migratedRateBasis: undefined } };
  const w = _getWorker();
  if (w) {
    const onMsg = (e) => { if (e.data?.id !== seq) return; w.removeEventListener('message', onMsg); done(e.data); };
    w.addEventListener('message', onMsg);
    try { w.postMessage(payload); return; } catch (_) { w.removeEventListener('message', onMsg); _workerBroken = true; }
  }
  // Fallback: same pipeline on the main thread (file://, strict CSP).
  setTimeout(() => {
    try { done({ ok: true, solved: calc.solveScenario(points, payload.config) }); }
    catch (err) { done({ ok: false, error: String(err.message || err) }); }
  }, 20);
}
const isStale = () => !!solved && solvedFor !== fingerprint();

// ------------------------------------------------------------------ shell
function renderApp() {
  return `${orbitStyles()}
  <div class="orb-app" id="orb-app">
    <div class="orb-top" id="orb-top">${renderTop()}</div>
    <nav class="orb-spine" id="orb-spine">${renderSpine()}</nav>
    <main class="orb-center" id="orb-center"></main>
    <aside class="orb-rail" id="orb-rail">${renderRail()}</aside>
  </div>`;
}

function renderTop() {
  const chip = !activeScenarioId ? '<span class="orb-chip orb-chip--draft">Draft</span>' : isDirty ? '<span class="orb-chip orb-chip--mod">Unsaved</span>' : '<span class="orb-chip orb-chip--ok">Saved</span>';
  const r = R();
  return `
    <button class="orb-back" data-orb-act="back" title="Back to scenarios">←</button>
    <span class="orb-mark" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4.5"/></svg></span>
    <b class="orb-title">ORBIT</b>
    <span class="orb-crumb">Center of Gravity · <b>${esc(scenarioName || 'New scenario')}</b></span>${chip}
    <span class="orb-region" title="Region sets units, currency, geography and default rates">
      <select data-orb-region aria-label="Region">${Object.values(calc.REGIONS).map(x => `<option value="${x.key}"${x.key === r.key ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select>
      ${r.currencies.length > 1 ? `<select data-orb-currency aria-label="Currency">${r.currencies.map(c => `<option value="${c}"${c === calc.currencyOf(config).code ? ' selected' : ''}>${calc.CURRENCIES[c].symbol} ${c}</option>`).join('')}</select>` : ''}
    </span>
    <span class="orb-spacer"></span>
    <button class="orb-btn" data-orb-act="save" title="Save (Ctrl/Cmd+S)">Save</button>
    <button class="orb-btn orb-btn--primary" data-orb-act="solve" title="Re-solve now (Ctrl/Cmd+Enter)"${solving ? ' disabled' : ''}>${solving ? 'Solving…' : '▶ Solve'}</button>`;
}
function refreshTop() { const t = rootEl?.querySelector('#orb-top'); if (t) t.innerHTML = renderTop(); }

function pageSub(key) {
  const act = points.filter(p => p.type !== 'excluded');
  if (key === 'demand') {
    if (!act.length) return 'Add demand';
    const tot = act.filter(p => p.type !== 'supply').reduce((a, p) => a + (+p.weight || 0), 0);
    return `${act.length} points · ${fmtCompact(tot)} ${wUnit()}`;
  }
  if (key === 'costs') return `${config.rateBasis === 'private_fleet' ? 'Own fleet' : 'For-hire'} ${money(calc.toDisplayRate(config.transportCostPerMile, config), { decimals: 2 })}/${dUnit()}`;
  if (key === 'service') {
    if (config.solveMode === 'service' && config.maxServiceMiles > 0) return `${config.serviceTargetPct}% within ${limitText()}`;
    if (config.solveMode === 'fixed') return `${config.numCenters} site${config.numCenters === 1 ? '' : 's'} (fixed)`;
    return 'Lowest total cost';
  }
  if (key === 'results') return solved?.ok ? `${solved.k} site${solved.k === 1 ? '' : 's'} · ${money(solved.result.networkCost, { compact: true })}/yr` : (solving ? 'Solving…' : '—');
  return '';
}
function fmtCompact(v) { return Math.abs(v) >= 1e6 ? fmt(v / 1e6, 1) + 'M' : Math.abs(v) >= 1e3 ? fmt(v / 1e3, 0) + 'K' : fmt(v, 0); }
function limitText() {
  if (config.serviceLimitUnit === 'hours') return `${fmt(config.serviceLimitHours || 0, 1)} h driving`;
  return dist(config.maxServiceMiles);
}

function renderSpine() {
  const act = points.some(p => p.type !== 'excluded');
  return `<div class="orb-label">NETWORK</div>` + PAGES.map(p => {
    const done = p.key === 'demand' ? act : p.key === 'results' ? !!solved?.ok : act;
    return `<button class="orb-page${p.key === page ? ' orb-page--on' : ''}" data-orb-page="${p.key}">
      <span class="orb-num${done && p.key !== page ? ' orb-num--done' : ''}">${p.num}</span>
      <span class="orb-pmeta"><span class="orb-pname">${p.name}</span><span class="orb-psub">${esc(pageSub(p.key))}</span></span></button>`;
  }).join('') + `<div class="orb-spinefoot">${esc(R().label)} · ${metric() ? 'km' : 'miles'}, ${esc(wUnit())} · ${calc.currencyOf(config).symbol}<br>Changes re-solve automatically.</div>`;
}
function refreshSpine() { const s = rootEl?.querySelector('#orb-spine'); if (s) s.innerHTML = renderSpine(); }

function renderRail() {
  const busy = solving || (_solveTimer && !solved);
  const stale = isStale();
  const state = busy ? '<span class="orb-live orb-live--busy">SOLVING</span>' : stale ? '<span class="orb-live orb-live--stale">UPDATING</span>' : solved?.ok ? '<span class="orb-live">LIVE</span>' : '';
  if (!solved?.ok) {
    return `<h2>Network ${state}</h2><p class="orb-railnote">${points.some(p => p.type !== 'excluded') ? (busy ? 'Solving the network…' : 'No result yet.') : 'Add demand on page 1 and the network solves as you go.'}</p>`;
  }
  const r = solved.result;
  const totW = r.centers.reduce((a, c) => a + (c.totalWeight || 0), 0);
  const avgMi = totW > 0 ? r.totalWeightedDistance / totW : 0;
  const cov = r.serviceStats?.maxMiles > 0 ? `${fmt(r.serviceStats.coveragePct, 1)}%` : '—';
  return `<h2>Network ${state}</h2>
    <div class="orb-rrow"><span>Sites</span><b>${solved.k} <small style="font-weight:500;color:#737373">${esc(basisShort(solved.kBasis))}</small></b></div>
    <div class="orb-rrow"><span>Transport / yr</span><b>${money(r.totalCost)}</b></div>
    ${r.parcelCost > 0 ? `<div class="orb-rrow"><span>&nbsp;&nbsp;of which parcel</span><b>${money(r.parcelCost)}</b></div>` : ''}
    <div class="orb-rrow"><span>Sites / yr</span><b>${money(r.facilityCost)}</b></div>
    <div class="orb-total">
      <div class="orb-rrow orb-big"><span>Network cost / yr</span><b>${money(r.networkCost)}</b></div>
      <div class="orb-rrow"><span>Per ${esc(wUnit())}</span><b>${money(totW > 0 ? r.networkCost / totW : 0, { decimals: 3 })}</b></div>
    </div>
    <div class="orb-rrow"><span>Avg distance to customer</span><b>${dist(avgMi)}</b></div>
    <div class="orb-rrow"><span>Within service limit</span><b>${cov}</b></div>
    <div class="orb-rrow"><span>CO₂e / yr</span><b>${fmt(r.co2Tons, 0)} t</b></div>
    ${r.capacityStats?.capacityPerDC > 0 ? `<div class="orb-rrow"><span>Peak site utilization</span><b>${fmt(r.capacityStats.peakUtilization, 0)}%</b></div>` : ''}
    ${(solved.warnings || []).map(w => `<div class="orb-banner orb-banner--warn" style="margin-top:10px">${esc(w)}</div>`).join('')}
    <p class="orb-railnote">${esc(basisSentence())}</p>`;
}
function refreshRail(pendingOnly) {
  const el = rootEl?.querySelector('#orb-rail');
  if (!el) return;
  if (pendingOnly && solved) { const l = el.querySelector('.orb-live'); if (l) { l.className = 'orb-live orb-live--stale'; l.textContent = 'UPDATING'; } return; }
  el.innerHTML = renderRail();
}

function basisShort(b) {
  return ({ 'min-total': 'lowest total cost', knee: 'curve flattens', service: 'meets service', manual: 'fixed' })[b] || '';
}
function basisSentence() {
  if (!solved?.ok) return '';
  const k = solved.k, s = k === 1 ? '' : 's';
  switch (solved.kBasis) {
    case 'min-total': return `${k} site${s} gives the lowest total cost (transport + site cost) of the 1–${solved.sweep.length} site networks tested.`;
    case 'knee': return `With no site cost entered, transport keeps falling as sites are added; ${k} site${s} is where the savings flatten. Enter a cost per site on Costs for a true lowest-cost answer.`;
    case 'service': return `${k} site${s} is the fewest that serves ${config.serviceTargetPct}% of demand within ${limitText()}.`;
    default: return `${k} site${s}, as set on Service.`;
  }
}

// ------------------------------------------------------------------ pages
function renderPageIf(key) { if (page === key) renderPage(); }
function renderPage() {
  const c = rootEl?.querySelector('#orb-center');
  if (!c) return;
  const p = PAGES.find(x => x.key === page) || PAGES[0];
  const body = page === 'demand' ? pageDemand() : page === 'costs' ? pageCosts() : page === 'service' ? pageService() : pageResults();
  c.innerHTML = `<div class="orb-head"><h1 class="orb-head__t">${p.num} · ${p.name}</h1><p class="orb-head__b">${esc(p.blurb)}</p></div>${body}`;
  c.scrollTop = 0;
  afterRender();
}
function afterRender() {
  if (page === 'demand') {
    const m = rootEl.querySelector('#orb-demand-map');
    if (m && points.some(p => p.type !== 'excluded')) drawDemandMap(m, points, config);
    if (pendingUpload) renderWizard();
  }
  if (page === 'results' && solved?.ok) {
    const m = rootEl.querySelector('#orb-results-map');
    if (m) drawResultsMap(m, calc.pointsForSolve(points, config), solved, config, mapPrefs);
  }
}

// ---------- 1 · Demand
function pageDemand() {
  const r = R();
  const arch = calc.archetypesFor(r.key);
  const act = points.filter(p => p.type !== 'excluded');
  const exc = points.filter(p => p.type === 'excluded');
  const sup = act.filter(p => p.type === 'supply');
  const placeHint = r.key === 'uk_ie' ? 'Postcode, Eircode, town or "lat, lng"' : 'City, ST · ZIP · or "lat, lng"';
  const rows = showAllRows ? points : points.slice(0, 100);
  return `
  <div class="orb-card">
    <h3 class="orb-card__t">Add demand</h3>
    <p class="orb-card__h">Upload a file with one row per customer (a location column and an annual volume), add points one at a time, or start from a profile.</p>
    <div class="orb-row">
      <button class="orb-sbtn orb-sbtn--accent" data-orb-act="upload">Upload file (XLSX / CSV)</button>
      <input type="file" id="orb-file" accept=".xlsx,.xls,.csv" hidden>
      <span class="orb-unit">${r.key === 'uk_ie' ? 'UK postcodes (district level), Eircodes (routing area), towns, or lat/lng' : '5-digit ZIPs (exact centroid), ZIP3, City + State, or lat/lng'}</span>
    </div>
    <div class="orb-row">
      <input class="orb-in" id="orb-add-loc" placeholder="${esc(placeHint)}" style="flex:1;min-width:220px">
      <input class="orb-in orb-in--num" id="orb-add-w" placeholder="Volume" inputmode="decimal">
      <select class="orb-sel" id="orb-add-type"><option value="demand">Customer</option><option value="supply">Inbound (supplier / port)</option></select>
      <button class="orb-sbtn orb-sbtn--primary" data-orb-act="add-point">Add</button>
    </div>
    <div class="orb-row">
      <select class="orb-sel" id="orb-arch" style="min-width:260px"><option value="">Start from a demand profile…</option>${Object.entries(arch).map(([k, a]) => `<option value="${k}">${esc(a.name)}</option>`).join('')}</select>
      <input class="orb-in orb-in--num" id="orb-arch-total" placeholder="Total volume">
      <button class="orb-sbtn" data-orb-act="archetype">Apply</button>
      <span class="orb-unit">or</span>
      <button class="orb-sbtn" data-orb-act="demo">Load demo</button>
      ${points.length ? '<button class="orb-sbtn orb-sbtn--danger" data-orb-act="clear">Clear all</button>' : ''}
    </div>
    <div id="orb-wiz"></div>
    <p class="orb-src">Profiles spread volume over ${r.key === 'uk_ie' ? 'UK population (ONS mid-year estimates by local authority) and Ireland (CSO Census 2022)' : 'U.S. population (Census Vintage 2024 county estimates)'}.</p>
  </div>
  <div class="orb-card">
    <div class="orb-row" style="justify-content:space-between;margin-bottom:6px">
      <h3 class="orb-card__t" style="margin:0">Demand points</h3>
      <span class="orb-unit">Volumes are in
        <select class="orb-sel" data-orb-cfg="weightUnit" data-orb-conv="select" data-orb-rerender="1" style="padding:3px 6px">${calc.WEIGHT_UNIT_OPTIONS.map(u => `<option value="${u.value}"${u.value === config.weightUnit ? ' selected' : ''}>${esc(u.label)}</option>`).join('')}</select> per year</span>
    </div>
    ${act.length ? `<p class="orb-card__h">${act.length - sup.length} customers${sup.length ? ` · ${sup.length} inbound` : ''} · ${fmt(act.filter(p => p.type !== 'supply').reduce((a, p) => a + (+p.weight || 0), 0))} ${esc(wUnit())}${exc.length ? ` · <b style="color:#b91c1c">${exc.length} excluded</b> (shown greyed; fix the location or volume to include them)` : ''}</p>
    <div class="orb-map" id="orb-demand-map"></div>` : '<div class="orb-empty">No demand yet.</div>'}
    ${points.length ? `<div style="overflow-x:auto;margin-top:12px"><table class="orb-table">
      <thead><tr><th>Name</th><th>Location</th><th>Type</th><th class="n">Volume (${esc(wUnit())})</th><th></th></tr></thead>
      <tbody>${rows.map(p => `<tr class="${p.type === 'excluded' ? 'orb-x' : ''}">
        <td>${esc(p.name || '')}</td>
        <td>${p.type === 'excluded' ? `<span class="orb-tag orb-tag--x">excluded</span> ${esc(p.excludedReason || 'no location')}` : `${esc(p.postcode || '')} ${fmt(p.lat, 3)}, ${fmt(p.lng, 3)}${p.precision === 'eircode-area' ? ' <span class="orb-tag">routing area</span>' : ''}`}</td>
        <td>${p.type === 'supply' ? '<span class="orb-tag orb-tag--supply">inbound</span>' : p.type === 'excluded' ? '' : 'customer'}</td>
        <td class="n"><input class="orb-in orb-in--num" style="width:110px;padding:3px 6px" data-orb-pt-w="${esc(p.id)}" value="${round(p.weight, 2)}"></td>
        <td class="n"><button class="orb-link" data-orb-act="del-point" data-id="${esc(p.id)}" title="Remove">✕</button></td></tr>`).join('')}</tbody></table>
      ${points.length > rows.length ? `<p style="margin-top:8px"><button class="orb-link" data-orb-act="show-all">Show all ${points.length} rows</button></p>` : ''}</div>` : ''}
  </div>`;
}

function renderWizard() {
  const box = rootEl.querySelector('#orb-wiz');
  if (!box || !pendingUpload) return;
  const pu = pendingUpload;
  const roles = ingest.columnRoles(config.region);
  const ncol = Math.max(0, ...pu.aoa.slice(0, 8).map(r => (r ? r.length : 0)));
  const prev = pu.aoa.slice(pu.hasHeader ? 1 : 0).slice(0, 5);
  const valid = ingest.mappingIsValid(pu.mapping);
  box.innerHTML = `<div class="orb-wiz">
    <div class="orb-row" style="justify-content:space-between">
      <b style="font-size:12.5px">Columns in "${esc(pu.fileName)}" · ${pu.aoa.length - (pu.hasHeader ? 1 : 0)} rows</b>
      <label style="font-size:12px"><input type="checkbox" data-orb-wiz-header ${pu.hasHeader ? 'checked' : ''}> First row is a header</label>
    </div>
    <div style="overflow-x:auto"><table><thead><tr>${Array.from({ length: ncol }, (_, i) => `<th><div style="font-size:10px;color:#92400e">${esc(pu.hasHeader ? String(pu.aoa[0]?.[i] ?? '') : 'Column ' + (i + 1))}</div>
      <select data-orb-wiz-col="${i}" class="orb-sel" style="padding:3px 5px;font-size:11.5px">${roles.map(r => `<option value="${r.value}"${(pu.mapping[i] || '') === r.value ? ' selected' : ''}>${esc(r.label)}</option>`).join('')}</select></th>`).join('')}</tr></thead>
      <tbody>${prev.map(row => `<tr>${Array.from({ length: ncol }, (_, i) => `<td>${esc(row?.[i] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="orb-row" style="margin:10px 0 0">
      <span style="font-size:12px">Volumes in this file are</span>
      <select class="orb-sel" data-orb-wiz-unit style="padding:3px 6px">${calc.WEIGHT_UNIT_OPTIONS.map(u => `<option value="${u.value}"${u.value === pu.unit ? ' selected' : ''}>${esc(u.label)}</option>`).join('')}</select>
      <span class="orb-unit">per year${pu.unitGuessed ? ' (from the column heading)' : ''}${points.length && pu.unit !== config.weightUnit ? ` — the scenario is in ${esc(calc.getWeightUnitMeta(config.weightUnit).short)}; adding converts nothing, so use the same unit or replace` : ''}</span>
    </div>
    <div class="orb-row" style="margin:10px 0 0;justify-content:space-between">
      <span style="font-size:12px;font-weight:600;color:${valid ? '#047857' : '#b91c1c'}">${valid ? '✓ Ready to load' : 'Choose a volume column and a location column (postcode, place, or latitude + longitude).'}</span>
      <span class="orb-row" style="margin:0">
        <button class="orb-sbtn" data-orb-act="wiz-cancel">Cancel</button>
        ${points.length ? `<button class="orb-sbtn" data-orb-act="wiz-append"${valid ? '' : ' disabled'}>Add to existing</button>` : ''}
        <button class="orb-sbtn orb-sbtn--accent" data-orb-act="wiz-load"${valid ? '' : ' disabled'}>${points.length ? 'Replace demand' : 'Load'}</button>
      </span>
    </div></div>`;
}

// ---------- 2 · Costs
function cfgInput(key, conv, opts = {}) {
  return `<input class="orb-in orb-in--num" data-orb-cfg="${key}" data-orb-conv="${conv}"${opts.rerender ? ' data-orb-rerender="1"' : ''} value="${esc(shown(key, conv))}" inputmode="decimal"${opts.placeholder ? ` placeholder="${esc(opts.placeholder)}"` : ''}${opts.w ? ` style="width:${opts.w}px"` : ''}>`;
}
function pageCosts() {
  const r = R();
  const cur = calc.currencyOf(config).symbol;
  const per = `${cur}/${dUnit()}`;
  const fh = config.rateBasis !== 'private_fleet';
  const src = r.sources || {};
  const migrated = config._migratedRateBasis ? `<div class="orb-banner orb-banner--info">This scenario was saved before the rate basis existed. Its rate is read as an own-fleet cost per ${dUnit()} driven, with the ×${fmt(config.roundTripFactor, 1)} return trip it used, so its numbers are unchanged. Switch to <b>For-hire</b> if the rate is a carrier quote.</div>` : '';
  const parcel = config.modeMixEnabled && (+config.modeMix?.parcelPct || 0) > 0;
  return `${migrated}
  <div class="orb-grid2">
    <div class="orb-card">
      <h3 class="orb-card__t">Truckload rate (outbound)</h3>
      <p class="orb-card__h">The rate that moves full loads from a site to customers. It drives where sites go.</p>
      <div class="orb-seg" style="margin-bottom:12px">
        <button class="${fh ? 'on' : ''}" data-orb-act="basis" data-v="for_hire">For-hire carrier</button>
        <button class="${!fh ? 'on' : ''}" data-orb-act="basis" data-v="private_fleet">Own fleet</button>
      </div>
      <div class="orb-row">
        <div class="orb-field"><label>${fh ? `Rate per loaded ${dUnit()}` : `Cost per ${dUnit()} driven`}</label><span>${cfgInput('transportCostPerMile', 'rate')} <span class="orb-unit">${per}</span></span></div>
        ${!fh ? `<div class="orb-field"><label>Return trip factor</label><span>${cfgInput('roundTripFactor', 'num', { w: 80 })} <span class="orb-unit">× (2.0 = always empty back)</span></span></div>` : ''}
        <div class="orb-field"><label>Load size</label><span>${cfgInput('unitsPerTruck', 'num')} <span class="orb-unit">${esc(wUnit())} per truck</span></span></div>
      </div>
      <p class="orb-src">${fh ? 'A carrier rate per loaded ' + dUnit() + ' already covers the empty return, so no round trip is added.' : 'Own-fleet cost counts every ' + dUnit() + ' driven, so the empty return is added.'} Default: ${esc(fh ? src.transportCostPerMile || '' : src.privateFleetCostPerMile || src.transportCostPerMile || '')}.</p>
    </div>
    <div class="orb-card">
      <h3 class="orb-card__t">Cost per site</h3>
      <p class="orb-card__h">Yearly fixed cost of running one site (rent, management, systems). Without it, more sites always look cheaper.</p>
      <div class="orb-row"><div class="orb-field"><label>Fixed cost per site per year</label><span>${cfgInput('fixedCostPerDC', 'num', { w: 140 })} <span class="orb-unit">${cur}</span></span></div></div>
      <p class="orb-src">${+config.fixedCostPerDC > 0 ? 'The recommended number of sites is the lowest total of transport + site cost.' : 'Set this to get a lowest-total-cost answer; until then ORBIT recommends where transport savings flatten.'}</p>
    </div>
    <div class="orb-card">
      <h3 class="orb-card__t">Inbound freight</h3>
      <p class="orb-card__h">Applies to points marked <b>Inbound</b> (suppliers, plants, ports). Inbound full loads pull a site toward them in proportion to their rate.</p>
      <div class="orb-row"><div class="orb-field"><label>Inbound rate per loaded ${dUnit()}</label><span>${cfgInput('inboundCostPerMile', 'rate', { placeholder: 'same as outbound' })} <span class="orb-unit">${per}</span></span></div></div>
      <p class="orb-src">${points.some(p => p.type === 'supply') ? `${points.filter(p => p.type === 'supply').length} inbound point(s) in this scenario.` : 'No inbound points yet — add them on Demand as "Inbound".'}</p>
    </div>
    ${r.key === 'uk_ie' ? `<div class="orb-card">
      <h3 class="orb-card__t">Irish Sea crossings</h3>
      <p class="orb-card__h">Freight between Great Britain and the island of Ireland goes by road to a port, by ferry, and on by road. ORBIT picks the cheapest route for each customer.</p>
      <div class="orb-row">
        <div class="orb-field"><label>Short-sea fare per truck</label><span>${cfgInput('ferryFareShort', 'num', { w: 100 })} <span class="orb-unit">${cur}</span></span></div>
        <div class="orb-field"><label>Long-sea fare per truck</label><span>${cfgInput('ferryFareLong', 'num', { w: 100 })} <span class="orb-unit">${cur}</span></span></div>
      </div>
      <table class="orb-table"><thead><tr><th>Route</th><th class="n">Crossing</th><th>Fare</th></tr></thead><tbody>
      ${calc.FERRY_ROUTES.map(f => `<tr><td>${esc(f.gb.name)} – ${esc(f.irl.name)}</td><td class="n">${f.hours} h</td><td>${f.long ? 'long-sea' : 'short-sea'}</td></tr>`).join('')}</tbody></table>
      <p class="orb-src">${esc(src.ferry || '')}</p>
    </div>` : ''}
  </div>
  <div class="orb-card">
    <h3 class="orb-card__t"><label style="display:flex;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" data-orb-cfg="modeMixEnabled" data-orb-conv="bool" data-orb-rerender="1" ${config.modeMixEnabled ? 'checked' : ''}> Mode mix (part loads and parcel)</label></h3>
    <p class="orb-card__h">Turn on when not everything moves in full loads. Shares apply to outbound volume.</p>
    ${R().key === 'us' ? `<div class="orb-row"><select class="orb-sel" id="cog-freight-preset" data-orb-preset style="min-width:280px"><option value="">Start from a freight profile…</option>${Object.entries(calc.FREIGHT_PROFILE_PRESETS).map(([k, p]) => `<option value="${k}"${config.freightPreset === k ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
      ${config.freightPreset && calc.FREIGHT_PROFILE_PRESETS[config.freightPreset] ? `<span class="orb-unit">${esc(calc.FREIGHT_PROFILE_PRESETS[config.freightPreset].summary)}</span>` : ''}</div>` : ''}
    ${config.modeMixEnabled ? `<div class="orb-row">
      <div class="orb-field"><label>Full loads</label><span>${cfgInput('modeMix.tlPct', 'num', { w: 70 })} <span class="orb-unit">%</span></span></div>
      <div class="orb-field"><label>Part loads / pallets</label><span>${cfgInput('modeMix.ltlPct', 'num', { w: 70 })} <span class="orb-unit">% at</span> ${cfgInput('modeRates.ltlPerMile', 'rate', { w: 90 })} <span class="orb-unit">${per} load-equivalent</span></span></div>
      <div class="orb-field"><label>Parcel</label><span>${cfgInput('modeMix.parcelPct', 'num', { w: 70, rerender: true })} <span class="orb-unit">%</span></span></div>
    </div>
    ${parcel ? (r.key === 'uk_ie' ? parcelUkie() : parcelUs()) : ''}` : ''}
  </div>
  <div class="orb-card">
    <h3 class="orb-card__t">Planning horizon</h3>
    <p class="orb-card__h">Project transport cost forward with volume growth and rate inflation. One year = today's cost only.</p>
    <div class="orb-row">
      <div class="orb-field"><label>Years</label><input class="orb-in orb-in--num" id="cog-horizon-years" style="width:70px" data-orb-cfg="analysisHorizonYears" data-orb-conv="int" value="${esc(config.analysisHorizonYears ?? 1)}"></div>
      <div class="orb-field"><label>Volume growth / yr</label><span><input class="orb-in orb-in--num" id="cog-annual-growth" style="width:70px" data-orb-cfg="annualGrowthPct" data-orb-conv="num" value="${esc(config.annualGrowthPct ?? 0)}"> <span class="orb-unit">%</span></span></div>
      <div class="orb-field"><label>Rate inflation / yr</label><span><input class="orb-in orb-in--num" id="cog-annual-escalation" style="width:70px" data-orb-cfg="annualEscalationPct" data-orb-conv="num" value="${esc(config.annualEscalationPct ?? 0)}"> <span class="orb-unit">%</span></span></div>
      <div class="orb-field"><label>Discount rate</label><span><input class="orb-in orb-in--num" id="cog-discount-rate" style="width:70px" data-orb-cfg="discountRatePct" data-orb-conv="num" value="${esc(config.discountRatePct ?? 0)}"> <span class="orb-unit">%</span></span></div>
    </div>
  </div>
  <details class="orb-card orb-adv"><summary>Advanced settings</summary>
    <div class="orb-row" style="margin-top:12px">
      <div class="orb-field"><label>Road factor</label><span>${cfgInput('roadFactor', 'num', { w: 80 })} <span class="orb-unit">× straight line</span></span></div>
      <div class="orb-field"><label>CO₂e per truck-${dUnit()}</label><span>${cfgInput('co2KgPerTruckMile', 'co2', { w: 90 })} <span class="orb-unit">kg</span></span></div>
      <div class="orb-field"><label>Demand scale</label><span>${cfgInput('demandScaleFactor', 'num', { w: 80 })} <span class="orb-unit">× all volumes</span></span></div>
      <div class="orb-field"><label>Largest network tested</label><span>${cfgInput('sensitivityMaxK', 'int', { w: 70 })} <span class="orb-unit">sites</span></span></div>
      <div class="orb-field"><label>Solver restarts</label><span>${cfgInput('kmeansRestarts', 'int', { w: 70 })}</span></div>
    </div>
    <div class="orb-row">
      <label style="font-size:12.5px"><input type="checkbox" data-orb-cfg="outlierCapEnabled" data-orb-conv="bool" ${config.outlierCapEnabled ? 'checked' : ''}> Limit the pull of very large customers on site location (cap at the ${cfgInput('outlierCapPercentile', 'int', { w: 56 })}th percentile). Cost still uses full volumes.</label>
    </div>
    ${r.key === 'us' ? `<div class="orb-row"><label style="font-size:12.5px"><input type="checkbox" data-orb-cfg="excludeOffshore" data-orb-conv="bool" ${config.excludeOffshore ? 'checked' : ''}> Leave Alaska, Hawaii and Puerto Rico out of the solve</label></div>` : ''}
    <p class="orb-src">Road factor default: ${esc(src.roadFactor || '')}. ${src.co2KgPerTruckMile ? 'CO₂e: ' + esc(src.co2KgPerTruckMile) + '.' : ''}</p>
  </details>`;
}
function parcelUs() {
  return `<div class="orb-row" style="margin-top:6px">
    <div class="orb-field"><label>Carrier</label><select class="orb-sel" data-orb-cfg="parcelCarrier" data-orb-conv="select">${Object.entries(calc.PARCEL_CARRIER_LABELS).map(([k, v]) => `<option value="${k}"${k === config.parcelCarrier ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
    <div class="orb-field"><label>Avg package weight</label><span>${cfgInput('parcelAvgPackageWeightLb', 'num', { w: 70 })} <span class="orb-unit">lb</span></span></div>
    <div class="orb-field"><label>Contract discount</label><span>${cfgInput('parcelContractDiscountPct', 'num', { w: 70 })} <span class="orb-unit">%</span></span></div>
    <div class="orb-field"><label>Fuel surcharge</label><span>${cfgInput('parcelFuelPct', 'num', { w: 70 })} <span class="orb-unit">%</span></span></div>
  </div><p class="orb-src">Priced per package from 2026 list rates by distance zone.</p>`;
}
function parcelUkie() {
  const pr = config.parcelRates || calc.defaultUkieParcelRates(calc.currencyOf(config).code);
  const cur = calc.currencyOf(config).symbol;
  return `<div class="orb-row" style="margin-top:6px"><div class="orb-field"><label>Avg parcel weight</label><span>${cfgInput('parcelAvgPackageWeightLb', 'kg', { w: 70 })} <span class="orb-unit">kg</span></span></div></div>
  <div class="orb-grid2">
    <div><div class="orb-flabel" style="margin-bottom:4px">Price per parcel (your contract card)</div><table class="orb-table"><thead><tr><th>Up to</th><th class="n">Price</th></tr></thead><tbody>
      ${pr.bands.map((b, i) => `<tr><td>${b.maxKg} kg</td><td class="n">${cur} <input class="orb-in orb-in--num" style="width:80px;padding:3px 6px" data-orb-cfg="parcelRates.bands.${i}.price" data-orb-conv="num" value="${round(b.price, 2)}"></td></tr>`).join('')}</tbody></table></div>
    <div><div class="orb-flabel" style="margin-bottom:4px">Destination surcharge (× base)</div><table class="orb-table"><thead><tr><th>Destination</th><th class="n">From GB</th><th class="n">From Ireland</th></tr></thead><tbody>
      ${[['mainland', 'GB mainland'], ['highlands_islands', 'Highlands & Islands'], ['ni_offshore', 'NI, Isle of Man, Scilly'], ['roi', 'Republic of Ireland']].map(([k, n]) => `<tr><td>${n}</td>
        <td class="n"><input class="orb-in orb-in--num" style="width:64px;padding:3px 6px" data-orb-cfg="parcelRates.zoneMultiplier.${k}" data-orb-conv="num" value="${round(pr.zoneMultiplier[k], 2)}"></td>
        <td class="n"><input class="orb-in orb-in--num" style="width:64px;padding:3px 6px" data-orb-cfg="parcelRates.irlZoneMultiplier.${k}" data-orb-conv="num" value="${round(pr.irlZoneMultiplier[k], 2)}"></td></tr>`).join('')}</tbody></table></div>
  </div>
  <p class="orb-src">Zones follow carrier postcode lists (Highlands & Islands: IV, KW, HS, ZE, parts of AB/FK/KA/PA/PH). Default multipliers follow Parcelforce's published surcharges; base prices are placeholders — enter your contract card.</p>`;
}

// ---------- 3 · Service
function listEditor(kind, list, hint, withLock) {
  return `<div class="orb-row" style="margin:0">
      <input class="orb-in" id="orb-${kind}-in" placeholder="${esc(hint)}" style="flex:1;min-width:200px">
      <button class="orb-sbtn" data-orb-act="list-add" data-kind="${kind}">Add</button></div>
    <div class="orb-list">${(list || []).map((d, i) => `<div class="orb-litem"><span class="l">${esc(d.label || `${fmt(d.lat, 3)}, ${fmt(d.lng, 3)}`)}</span>
      ${withLock ? `<label style="font-size:11.5px"><input type="checkbox" data-orb-lock="${i}" ${d.locked ? 'checked' : ''}> must use</label>` : ''}
      <button class="orb-link" data-orb-act="list-del" data-kind="${kind}" data-i="${i}">✕</button></div>`).join('') || '<span class="orb-unit">None yet.</span>'}</div>`;
}
function pageService() {
  const r = R();
  const mode = config.solveMode || 'cost';
  const hint = r.key === 'uk_ie' ? 'Postcode, Eircode, town, or "lat, lng"' : 'City, ST · ZIP · or "lat, lng"';
  const hrs = config.serviceLimitUnit === 'hours';
  return `
  <div class="orb-card">
    <h3 class="orb-card__t">How many sites</h3>
    <div class="orb-seg" style="margin:6px 0 10px">
      <button class="${mode === 'cost' ? 'on' : ''}" data-orb-act="mode" data-v="cost">Lowest total cost</button>
      <button class="${mode === 'service' ? 'on' : ''}" data-orb-act="mode" data-v="service">Fewest sites that meet the service target</button>
      <button class="${mode === 'fixed' ? 'on' : ''}" data-orb-act="mode" data-v="fixed">A set number</button>
    </div>
    ${mode === 'fixed' ? `<div class="orb-row"><div class="orb-field"><label>Number of sites</label>${cfgInput('numCenters', 'int', { w: 80 })}</div></div>` : ''}
    <p class="orb-card__h" style="margin:0">${mode === 'cost' ? 'Tests networks of 1 to ' + (config.sensitivityMaxK || 8) + ' sites and takes the lowest transport + site cost.' : mode === 'service' ? 'Adds sites until the service target below is met, placing them where they cover the most demand.' : 'Places exactly this many sites at their lowest-cost locations.'}</p>
  </div>
  <div class="orb-card">
    <h3 class="orb-card__t">Service target</h3>
    <p class="orb-card__h">The share of demand that must be within reach of its site. ${mode === 'service' ? 'This drives the number of sites.' : 'Reported on Results; switch to "Fewest sites that meet the service target" to solve for it.'}</p>
    <div class="orb-row">
      <div class="orb-field"><label>Share of demand</label><span>${cfgInput('serviceTargetPct', 'num', { w: 70 })} <span class="orb-unit">%</span></span></div>
      <div class="orb-field"><label>Within</label><span class="orb-seg"><button class="${!hrs ? 'on' : ''}" data-orb-act="limit-unit" data-v="distance">Distance</button><button class="${hrs ? 'on' : ''}" data-orb-act="limit-unit" data-v="hours">Driving time</button></span></div>
      ${hrs ? `<div class="orb-field"><label>Driving time</label><span><input class="orb-in orb-in--num" style="width:80px" data-orb-hours value="${esc(config.serviceLimitHours ?? '')}"> <span class="orb-unit">hours</span></span></div>`
        : `<div class="orb-field"><label>Road distance</label><span>${cfgInput('maxServiceMiles', 'dist', { w: 100 })} <span class="orb-unit">${dUnit()} (0 = no limit)</span></span></div>`}
      <div class="orb-field"><label>Average truck speed</label><span>${cfgInput('avgTruckSpeedMph', 'speed', { w: 70, rerender: hrs })} <span class="orb-unit">${calc.speedUnit(config)}</span></span></div>
    </div>
    <p class="orb-src">${+config.maxServiceMiles > 0 ? `= ${dist(config.maxServiceMiles)} of road, or ${fmt(calc.driveHours(config.maxServiceMiles, config.avgTruckSpeedMph), 1)} h at the average speed.` : 'No service limit set.'}${r.key === 'uk_ie' ? ' A ferry crossing counts as the driving time it takes.' : ''}</p>
  </div>
  <div class="orb-grid2">
    <div class="orb-card">
      <h3 class="orb-card__t">Existing sites</h3>
      <p class="orb-card__h">Today's network, for a side-by-side comparison on Results.</p>
      ${listEditor('current', config.currentStateDCs, hint, false)}
    </div>
    <div class="orb-card">
      <h3 class="orb-card__t">Candidate sites</h3>
      <p class="orb-card__h">Available buildings or preferred towns. Tick "must use" for sites the network has to keep.</p>
      ${listEditor('cand', config.candidateFacilities, hint, true)}
      <label style="font-size:12.5px;display:block;margin-top:10px"><input type="checkbox" data-orb-cfg="snapToCandidates" data-orb-conv="bool" ${config.snapToCandidates ? 'checked' : ''}> Place sites only at candidate sites</label>
    </div>
  </div>
  <div class="orb-card">
    <h3 class="orb-card__t">Site capacity</h3>
    <p class="orb-card__h">The most volume one site can handle in a year. Demand beyond it moves to the next-cheapest site with room.</p>
    <div class="orb-row"><div class="orb-field"><label>Capacity per site</label><span>${cfgInput('capacityPerDC', 'num', { w: 140 })} <span class="orb-unit">${esc(wUnit())} / yr (0 = unlimited)</span></span></div></div>
  </div>`;
}

// ---------- 4 · Results
function pageResults() {
  if (!points.some(p => p.type !== 'excluded')) return '<div class="orb-card orb-empty">Add demand on page 1 to see a network.</div>';
  if (!solved?.ok) return `<div class="orb-card orb-empty">${solving ? 'Solving the network…' : 'No result yet — press Solve.'}</div>`;
  const r = solved.result;
  const totW = r.centers.reduce((a, c) => a + (c.totalWeight || 0), 0);
  const cov = r.serviceStats?.maxMiles > 0 ? r.serviceStats.coveragePct : null;
  const stab = new Map((solved.stability || []).map(s => [s.site, s]));
  const cur = solved.current;
  const curK = solved.k;
  return `
  ${(solved.warnings || []).map(w => `<div class="orb-banner orb-banner--warn">${esc(w)}</div>`).join('')}
  <div class="orb-card">
    <div class="orb-hero">
      <div><div class="orb-hero__k">Sites</div><div class="orb-hero__v">${curK}</div></div>
      <div><div class="orb-hero__k">Network cost / yr</div><div class="orb-hero__v">${money(r.networkCost)}</div><div class="orb-hero__s">transport ${money(r.totalCost, { compact: true })} · sites ${money(r.facilityCost, { compact: true })}</div></div>
      <div><div class="orb-hero__k">Within service limit</div><div class="orb-hero__v">${cov != null ? fmt(cov, 1) + '%' : '—'}</div><div class="orb-hero__s">${cov != null ? 'within ' + esc(limitText()) : 'set a limit on Service'}</div></div>
      <div><div class="orb-hero__k">Avg distance</div><div class="orb-hero__v">${dist(totW > 0 ? r.totalWeightedDistance / totW : 0)}</div></div>
      <div><div class="orb-hero__k">CO₂e / yr</div><div class="orb-hero__v">${fmt(r.co2Tons, 0)} t</div></div>
    </div>
    <p class="orb-why">${esc(basisSentence())}</p>
    <div class="orb-map orb-map--big" id="orb-results-map"></div>
    <div class="orb-mapbar">
      <label><input type="checkbox" data-orb-mapopt="lines" ${mapPrefs.lines ? 'checked' : ''}> Assignment lines</label>
      <label><input type="checkbox" data-orb-mapopt="rings" ${mapPrefs.rings ? 'checked' : ''}> Service radius</label>
      <label><input type="checkbox" data-orb-mapopt="labels" ${mapPrefs.labels ? 'checked' : ''}> Site labels</label>
      <label>Map <select class="orb-sel" data-orb-mapopt="basemap" style="padding:2px 6px">${[['voyager', 'Streets'], ['positron', 'Light'], ['satellite', 'Satellite']].map(([k, n]) => `<option value="${k}"${mapPrefs.basemap === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <span>Circles = customers (size = volume), coloured by serving site${cur ? ' · ■ = existing site' : ''}${R().key === 'uk_ie' ? ' · dashed = ferry crossing' : ''}. Red outline = outside the service limit.</span>
    </div>
  </div>
  <div class="orb-grid2">
    <div class="orb-card">
      <h3 class="orb-card__t">Cost and service by number of sites</h3>
      <p class="orb-card__h">Bars: network cost per year (dark = transport, light = site cost). ${solved.sweep.some(x => x.coveragePct != null) ? 'Dashed line: share of demand within the service limit. ' : ''}Click a bar to use that many sites.</p>
      ${tradeoffChart(solved.sweep, curK, config)}
    </div>
    <div class="orb-card">
      <h3 class="orb-card__t">How far demand is from its site</h3>
      <p class="orb-card__h">Share of demand served within each distance${cur ? ' — proposed (orange) vs existing network (dashed)' : ''}. Half of demand is within ${dist(solved.coverage.milesFor[50] || 0)}; 95% within ${dist(solved.coverage.milesFor[95] || 0)}.</p>
      ${coverageChart(solved.coverage, cur?.coverage, +config.maxServiceMiles || 0, config)}
    </div>
  </div>
  <div class="orb-card">
    <h3 class="orb-card__t">Sites</h3>
    <p class="orb-card__h">Stability: how far each site moves when every customer's volume varies ±20% (8 trials). Stable sites are a safe bet; sensitive ones depend on the forecast.</p>
    <div style="overflow-x:auto"><table class="orb-table"><thead><tr><th>Site</th><th>Near</th>${R().key === 'uk_ie' ? '<th>Side</th>' : ''}<th class="n">Demand share</th><th class="n">Avg distance</th><th class="n">Furthest</th><th class="n">Transport / yr</th>${r.capacityStats?.capacityPerDC > 0 ? '<th class="n">Utilization</th>' : ''}<th>Stability</th></tr></thead><tbody>
    ${r.centers.map((c, i) => {
      const s = stab.get(i);
      const lim = metric() ? 40 / calc.KM_PER_MI : 25;
      const tag = !s ? '' : s.maxMi <= lim ? `<span class="orb-tag orb-tag--good">stable</span> <span class="orb-unit">≤ ${dist(s.maxMi)}</span>` : s.maxMi <= lim * 3 ? `<span class="orb-tag">moderate</span> <span class="orb-unit">up to ${dist(s.maxMi)}</span>` : `<span class="orb-tag orb-tag--warn">sensitive</span> <span class="orb-unit">up to ${dist(s.maxMi)}</span>`;
      return `<tr><td><span class="orb-dot" style="background:${siteColor(i)}"></span>${i + 1}</td>
        <td>${esc(c.candidateLabel || c.nearestCity || '')}<div class="orb-unit">${fmt(c.lat, 3)}, ${fmt(c.lng, 3)}</div></td>
        ${R().key === 'uk_ie' ? `<td>${c.land === 'IRL' ? 'Island of Ireland' : 'Great Britain'}</td>` : ''}
        <td class="n">${fmt(totW > 0 ? (c.totalWeight || 0) / totW * 100 : 0, 1)}%</td>
        <td class="n">${dist(c.avgWeightedDistance)}</td><td class="n">${dist(c.maxDistance)}</td>
        <td class="n">${money(r.costByCluster?.[i] || 0)}</td>
        ${r.capacityStats?.capacityPerDC > 0 ? `<td class="n">${fmt(r.capacityStats.perCluster[i]?.utilization, 0)}%</td>` : ''}
        <td>${tag}</td></tr>`;
    }).join('')}</tbody></table></div>
  </div>
  ${cur ? currentVsProposed(cur, r) : ''}
  ${horizonCard(r)}
  ${r.ferrySummary?.length ? `<div class="orb-card"><h3 class="orb-card__t">Irish Sea crossings</h3><p class="orb-card__h">Loads per year that cross by ferry in this network, and their fares.</p>
    <table class="orb-table"><thead><tr><th>Route</th><th class="n">Loads / yr</th><th class="n">Fares / yr</th></tr></thead><tbody>
    ${r.ferrySummary.map(f => { const rt = calc.FERRY_ROUTES.find(x => x.id === f.route); return `<tr><td>${esc(rt ? rt.gb.name + ' – ' + rt.irl.name : f.route)}</td><td class="n">${fmt(f.loads, 0)}</td><td class="n">${money(f.fareCost)}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
  <div class="orb-card">
    <h3 class="orb-card__t">Export</h3>
    <div class="orb-row" style="margin:0">
      <button class="orb-sbtn orb-sbtn--accent" data-orb-act="exp-pptx">PowerPoint</button>
      <button class="orb-sbtn" data-orb-act="exp-print">Print / PDF</button>
      <button class="orb-sbtn" data-orb-act="exp-csv">Sites & demand (CSV)</button>
      <button class="orb-sbtn" data-orb-act="exp-ship">Per-customer costs (CSV)</button>
      <button class="orb-sbtn" data-orb-act="exp-geo">GeoJSON</button>
    </div>
  </div>
  <details class="orb-card orb-adv" id="orb-compare"><summary>Compare with saved scenarios</summary><div id="orb-compare-body" style="margin-top:10px"><span class="orb-unit">Loading…</span></div></details>`;
}

function horizonCard(r) {
  const h = Math.max(1, +config.analysisHorizonYears || 1);
  if (h <= 1) return '';
  const p = calc.multiYearCostProjection(r.totalCost || 0, config);
  return `<div class="orb-card"><h3 class="orb-card__t">Transport cost over ${h} years</h3>
    <p class="orb-card__h">${fmt(config.annualGrowthPct, 1)}% volume growth and ${fmt(config.annualEscalationPct, 1)}% rate inflation a year; present value at ${fmt(config.discountRatePct, 1)}%.</p>
    <div class="orb-hero" style="margin-bottom:10px">
      <div><div class="orb-hero__k">${h}-year total</div><div class="orb-hero__v">${money(p.totalCost)}</div></div>
      <div><div class="orb-hero__k">Present value</div><div class="orb-hero__v">${money(p.totalNpv)}</div></div>
      <div><div class="orb-hero__k">Year ${h}</div><div class="orb-hero__v">${money(p.years[p.years.length - 1].cost)}</div></div>
    </div></div>`;
}

function currentVsProposed(cur, r) {
  const row = (label, a, b, f, better = 'lower') => {
    const d = b - a;
    const good = better === 'lower' ? d < 0 : d > 0;
    return `<tr><td>${label}</td><td class="n">${f(a)}</td><td class="n">${f(b)}</td><td class="n" style="color:${Math.abs(d) < 1e-9 ? '#737373' : good ? '#047857' : '#b91c1c'};font-weight:600">${d > 0 ? '+' : ''}${f(d)}</td></tr>`;
  };
  const cc = cur.serviceStats?.maxMiles > 0 ? cur.serviceStats.coveragePct : null;
  const pc = r.serviceStats?.maxMiles > 0 ? r.serviceStats.coveragePct : null;
  return `<div class="orb-card"><h3 class="orb-card__t">Existing vs proposed</h3><p class="orb-card__h">Same demand and rates, costed through both networks.</p>
  <table class="orb-table"><thead><tr><th></th><th class="n">Existing (${cur.centers.length})</th><th class="n">Proposed (${r.centers.length})</th><th class="n">Change</th></tr></thead><tbody>
  ${row('Network cost / yr', cur.totalCost + cur.facilityCost, r.networkCost, (v) => money(v))}
  ${row('Transport / yr', cur.totalCost, r.totalCost, (v) => money(v))}
  ${cc != null && pc != null ? row('Within service limit', cc, pc, (v) => fmt(v, 1) + '%', 'higher') : ''}
  ${row('CO₂e / yr', cur.co2Tons, r.co2Tons, (v) => fmt(v, 0) + ' t')}
  </tbody></table></div>`;
}

async function renderCompare() {
  const body = rootEl?.querySelector('#orb-compare-body');
  if (!body) return;
  try {
    if (!_savedCache) _savedCache = await bridge.listScenarios();
    const rows = (_savedCache || []).filter(x => x.scenario_data?.result?.summary);
    const mine = solved?.ok ? { name: (scenarioName || 'This scenario') + ' (open)', s: summaryOf(solved), cfg: config } : null;
    const all = [...(mine ? [mine] : []), ...rows.filter(x => x.id !== activeScenarioId).map(x => ({ name: x.name, s: x.scenario_data.result.summary, cfg: x.scenario_data.config || {} }))];
    if (all.length < 2) { body.innerHTML = '<span class="orb-unit">Save another scenario to compare it here.</span>'; return; }
    body.innerHTML = `<table class="orb-table"><thead><tr><th>Scenario</th><th>Region</th><th class="n">Sites</th><th class="n">Network cost / yr</th><th class="n">Within limit</th><th class="n">CO₂e / yr</th></tr></thead><tbody>
      ${all.map(a => `<tr><td>${esc(a.name)}</td><td>${esc(calc.REGIONS[a.s.region]?.label || 'United States')}</td><td class="n">${a.s.k}</td><td class="n">${calc.formatMoney(a.s.networkCost, a.cfg)}</td><td class="n">${a.s.coveragePct != null ? fmt(a.s.coveragePct, 1) + '%' : '—'}</td><td class="n">${fmt(a.s.co2Tons, 0)} t</td></tr>`).join('')}</tbody></table>
      <p class="orb-src">Figures as last saved. Different regions are in different currencies — compare like with like.</p>`;
  } catch (err) {
    body.innerHTML = `<span class="orb-unit">Could not load saved scenarios: ${esc(err.message || err)}</span>`;
  }
}

// ------------------------------------------------------------------ actions
async function ensureZip5() {
  if (_zip5 || config.region !== 'us') return _zip5;
  try { const m = await import('./geo-zip5.js?v=20261210-o1'); _zip5 = m.zip5Centroid; } catch (_) { _zip5 = null; }
  return _zip5;
}
function geocode(text) {
  const s = String(text || '').trim();
  const ll = s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (ll) return { name: `${(+ll[1]).toFixed(3)}, ${(+ll[2]).toFixed(3)}`, lat: +ll[1], lng: +ll[2] };
  return calc.lookupLocation(s, { region: config.region, zip5: _zip5 || undefined });
}

async function onAct(act, el) {
  switch (act) {
    case 'back': return onBack();
    case 'save': return handleSave(false);
    case 'solve': return solveNow();
    case 'upload': rootEl.querySelector('#orb-file')?.click(); return;
    case 'add-point': {
      await ensureZip5();
      const loc = rootEl.querySelector('#orb-add-loc'), w = rootEl.querySelector('#orb-add-w'), t = rootEl.querySelector('#orb-add-type');
      const hit = geocode(loc?.value);
      const vol = parseFloat(String(w?.value || '').replace(/[,\s]/g, ''));
      if (!hit) { showToast(`Couldn't find "${loc?.value || ''}". Try a ${config.region === 'uk_ie' ? 'postcode, Eircode or town' : 'ZIP or "City, ST"'}, or "lat, lng".`, 'warning'); return; }
      if (!(vol > 0)) { showToast('Enter an annual volume greater than zero.', 'warning'); return; }
      points = [...points, { id: 'p' + Date.now().toString(36), name: hit.name, lat: hit.lat, lng: hit.lng, weight: vol, type: t?.value === 'supply' ? 'supply' : 'demand', ...(hit.land ? { land: hit.land } : {}), ...(hit.country ? { country: hit.country } : {}), ...(hit.postcode ? { postcode: hit.postcode } : {}) }];
      markDirty(); renderPage(); refreshSpine();
      return;
    }
    case 'archetype': {
      const key = rootEl.querySelector('#orb-arch')?.value;
      if (!key) { showToast('Pick a demand profile first.', 'warning'); return; }
      const tot = parseFloat(String(rootEl.querySelector('#orb-arch-total')?.value || '').replace(/[,\s]/g, ''));
      if (points.length && !(await showConfirm(`Replace the ${points.length} current points with this profile?`))) return;
      points = calc.generateArchetypeFor(config.region, key, tot > 0 ? tot : undefined);
      markDirty(); renderPage(); refreshSpine();
      showToast(`Loaded ${points.length} demand points.`, 'success');
      return;
    }
    case 'demo': {
      if (points.length && !(await showConfirm(`Replace the ${points.length} current points with the demo?`))) return;
      points = calc.demoPointsFor(config.region).map(p => ({ ...p }));
      if (config.region === 'uk_ie') config.weightUnit = 'kg';
      markDirty(); renderPage(); refreshSpine();
      showToast(`Demo loaded: ${points.length} demand points (${config.region === 'uk_ie' ? 'national retail, 250,000 t/yr' : 'national retail, 300M lb/yr'}).`, 'success');
      return;
    }
    case 'clear':
      if (!(await showConfirm(`Remove all ${points.length} points?`))) return;
      points = []; solved = null; markDirty(); renderPage(); refreshSpine(); refreshRail();
      return;
    case 'del-point':
      points = points.filter(p => p.id !== el.dataset.id); markDirty(); renderPage(); refreshSpine();
      return;
    case 'show-all': showAllRows = true; renderPage(); return;
    case 'wiz-cancel': pendingUpload = null; rootEl.querySelector('#orb-wiz').innerHTML = ''; return;
    case 'wiz-load': case 'wiz-append': {
      if (!pendingUpload || !ingest.mappingIsValid(pendingUpload.mapping)) return;
      await ensureZip5();
      const r = ingest.rowsToPoints(pendingUpload.aoa, pendingUpload.mapping, { hasHeader: pendingUpload.hasHeader, region: config.region, zip5: _zip5 || undefined });
      if (act === 'wiz-load' && points.length && !(await showConfirm(`Replace ${points.length} current points with ${r.loaded} from "${pendingUpload.fileName}"?`))) return;
      points = act === 'wiz-append' ? [...points, ...r.points] : r.points;
      if (act === 'wiz-load' && pendingUpload.unit && pendingUpload.unit !== config.weightUnit) {
        config.weightUnit = pendingUpload.unit;
        config.unitsPerTruck = calc.getWeightUnitMeta(pendingUpload.unit).defaultCap;
      }
      const fname = pendingUpload.fileName;
      pendingUpload = null;
      markDirty(); renderPage(); refreshSpine();
      showToast(`${act === 'wiz-append' ? 'Added' : 'Loaded'} ${r.loaded} points (${calc.getWeightUnitMeta(config.weightUnit).short}/yr) from ${fname}${r.excluded ? ` — ${r.excluded} excluded (listed with the reason)` : ''}.`, r.excluded ? 'warning' : 'success');
      return;
    }
    case 'basis': {
      const v = el.dataset.v;
      if (v === config.rateBasis) return;
      const d = calc.regionDefaults(config.region, calc.currencyOf(config).code);
      config.rateBasis = v;
      config._migratedRateBasis = false;
      if (v === 'private_fleet') { config.transportCostPerMile = d.privateFleetCostPerMile; config.roundTripFactor = 2.0; }
      else { config.transportCostPerMile = d.transportCostPerMile; config.roundTripFactor = 1.0; }
      config.modeRates = { ...(config.modeRates || {}), tlPerMile: config.transportCostPerMile };
      markDirty(); renderPage(); refreshSpine();
      showToast(`Rate set to the ${v === 'private_fleet' ? 'own-fleet' : 'for-hire'} default — edit it to your own figure.`, 'info');
      return;
    }
    case 'mode': {
      config.solveMode = el.dataset.v;
      config.kAuto = config.solveMode !== 'fixed';
      if (config.solveMode === 'service' && !(+config.maxServiceMiles > 0)) {
        config.maxServiceMiles = config.region === 'uk_ie' ? 300 / calc.KM_PER_MI : 500;
        showToast(`Service limit set to ${dist(config.maxServiceMiles)} — adjust it below.`, 'info');
      }
      markDirty(); renderPage(); refreshSpine();
      return;
    }
    case 'limit-unit': {
      config.serviceLimitUnit = el.dataset.v;
      if (config.serviceLimitUnit === 'hours' && !(config.serviceLimitHours > 0)) config.serviceLimitHours = round(calc.driveHours(config.maxServiceMiles || 0, config.avgTruckSpeedMph), 1) || 6;
      if (config.serviceLimitUnit === 'hours') config.maxServiceMiles = config.serviceLimitHours * config.avgTruckSpeedMph;
      markDirty(); renderPage();
      return;
    }
    case 'list-add': {
      await ensureZip5();
      const kind = el.dataset.kind;
      const inp = rootEl.querySelector(`#orb-${kind}-in`);
      const hit = geocode(inp?.value);
      if (!hit) { showToast(`Couldn't find "${inp?.value || ''}".`, 'warning'); return; }
      const key = kind === 'current' ? 'currentStateDCs' : 'candidateFacilities';
      config[key] = [...(config[key] || []), { label: hit.name, lat: hit.lat, lng: hit.lng }];
      markDirty(); renderPage();
      return;
    }
    case 'list-del': {
      const key = el.dataset.kind === 'current' ? 'currentStateDCs' : 'candidateFacilities';
      config[key] = (config[key] || []).filter((_, i) => i !== +el.dataset.i);
      markDirty(); renderPage();
      return;
    }
    case 'exp-csv': return exportCsv('analysis');
    case 'exp-ship': return exportCsv('shipment');
    case 'exp-geo': return exportGeo();
    case 'exp-print': return exportPrint();
    case 'exp-pptx': return exportPptx();
    default: return;
  }
}

// 2026-12-10: same contract as before — leaving with unsaved changes asks first.
const onBack = async () => {
  if (isDirty && !(await showConfirm('You have unsaved changes. Leave anyway?'))) return;
  guardMarkClean(GUARD_ID);
  await renderLanding();
};

async function onRegion(newRegion) {
  if (newRegion === config.region) return;
  const label = calc.REGIONS[newRegion].label;
  if (points.length && !(await showConfirm(`Switch this scenario to ${label}? Units, currency, rates and geography change to ${label} defaults. Points stay where they are — remove any outside ${label}.`))) { refreshTop(); return; }
  const keep = { solveMode: config.solveMode, serviceTargetPct: config.serviceTargetPct, numCenters: config.numCenters, kAuto: config.kAuto, customerName: config.customerName, notes: config.notes };
  config = { ...calc.DEFAULT_CONFIG, ...calc.regionDefaults(newRegion), ...keep, rateBasis: 'for_hire', roundTripFactor: 1.0 };
  config.maxServiceMiles = 0; config.serviceLimitUnit = 'distance';
  markDirty(); refreshTop(); refreshSpine(); renderPage();
  showToast(`Now ${label}: ${calc.isMetric(config) ? 'km, kg' : 'miles, lb'}, ${calc.currencyOf(config).code}.`, 'info');
}

async function onCurrency(cur) {
  const from = calc.currencyOf(config).code;
  if (cur === from) return;
  const fx = cur === 'EUR' ? calc.EUR_PER_GBP_DEFAULT : 1 / calc.EUR_PER_GBP_DEFAULT;
  for (const k of ['transportCostPerMile', 'inboundCostPerMile', 'fixedCostPerDC', 'ferryFareShort', 'ferryFareLong']) if (+config[k] > 0) config[k] = +config[k] * fx;
  if (config.modeRates) config.modeRates = { ...config.modeRates, tlPerMile: (+config.modeRates.tlPerMile || 0) * fx, ltlPerMile: (+config.modeRates.ltlPerMile || 0) * fx };
  if (config.parcelRates?.bands) config.parcelRates = { ...config.parcelRates, bands: config.parcelRates.bands.map(b => ({ ...b, price: b.price * fx })) };
  config.currency = cur;
  markDirty(); refreshTop(); refreshSpine(); renderPage();
  showToast(`Money values converted to ${cur} at €${calc.EUR_PER_GBP_DEFAULT} per £ (HMRC, Dec 2026). Check your rates.`, 'info');
}

function _guessUploadUnit() {
  const pu = pendingUpload;
  const col = Object.entries(pu.mapping).find(([, r]) => r === 'units')?.[0];
  const g = pu.hasHeader && col != null ? ingest.detectVolumeUnit(pu.aoa[0]?.[+col]) : null;
  pu.unit = g || config.weightUnit; pu.unitGuessed = !!g;
}

async function onFile(file) {
  if (!file) return;
  const XLSX = /** @type {any} */ (window).XLSX;
  try {
    let aoa;
    if (/\.csv$/i.test(file.name) || !XLSX) {
      const text = await file.text();
      aoa = text.split(/\r?\n/).filter(l => l.trim()).map(l => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')).filter((_, i, a) => i < a.length - (a[a.length - 1] === '' ? 1 : 0)));
    } else {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', blankrows: false });
    }
    if (!aoa?.length) { showToast('That file has no rows.', 'warning'); return; }
    const looksHeader = (aoa[0] || []).some(v => typeof v === 'string' && /[a-z]/i.test(v) && !/^\d/.test(v)) && (aoa[1] || []).some(v => Number.isFinite(+v));
    pendingUpload = { fileName: file.name, aoa, hasHeader: looksHeader, mapping: {} };
    pendingUpload.mapping = ingest.autoDetectMapping(aoa, looksHeader ? aoa[0] : null, config.region);
    _guessUploadUnit();
    renderWizard();
  } catch (err) {
    console.error('[ORBIT] upload failed', err);
    showToast(`Couldn't read ${file.name}: ${err.message || err}`, 'error');
  }
}

// ------------------------------------------------------------------ exports
function exportArgs() {
  return { cogResult: solved.result, points: points.filter(p => p.type !== 'excluded'), solvePoints: calc.pointsForSolve(points, config), sensitivityData: solved.sweep, config, scenarioName: scenarioName || 'ORBIT scenario', cpm: calc.outboundCpm(config), solved };
}
function slug() { return (scenarioName || 'orbit').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'orbit'; }
function _download(text, filename, mime) {
  const blob = new Blob([mime === 'text/csv' ? '\ufeff' + text : text], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCsv(kind) {
  if (!solved?.ok) return;
  const a = exportArgs();
  const out = kind === 'analysis' ? buildAnalysisCsv(a) : buildPerShipmentCsv(a);
  _download(out.csv, `${slug()}-${kind === 'analysis' ? 'sites-demand' : 'per-customer'}.csv`, 'text/csv');
}
function exportGeo() {
  if (!solved?.ok) return;
  const out = buildGeoJson(exportArgs());
  _download(out.text, `${slug()}.geojson`, 'application/geo+json');
}
function exportPrint() {
  if (!solved?.ok) return;
  const w = window.open('', '_blank');
  if (!w) { showToast('Allow pop-ups to open the print view.', 'warning'); return; }
  w.document.open(); w.document.write(buildPrintHtml(exportArgs())); w.document.close();
}
let _pptxPromise = null;
function _loadPptx() {
  const W = /** @type {any} */ (window);
  if (W.PptxGenJS || W.pptxgen) return Promise.resolve();
  if (_pptxPromise) return _pptxPromise;
  _pptxPromise = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = bridge.PPTX_SRC || 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load the PowerPoint library'));
    document.head.appendChild(s);
  });
  return _pptxPromise;
}
async function exportPptx() {
  if (!solved?.ok) return;
  showToast('Building the PowerPoint deck…', 'info');
  try {
    await _loadPptx();
    const W = /** @type {any} */ (window);
    const { pres } = buildPptxDeck({ PptxGenJSCtor: W.PptxGenJS || W.pptxgen, ...exportArgs() });
    await pres.writeFile({ fileName: `${slug()}-${new Date().toISOString().slice(0, 10)}.pptx` });
  } catch (err) {
    console.error('[ORBIT] deck failed', err);
    showToast(`Deck failed: ${err.message || err}`, 'error');
  }
}

// ------------------------------------------------------------------ events
function bindOnce() {
  if (!rootEl || rootEl.__orbBound) return;
  rootEl.__orbBound = true;
  rootEl.addEventListener('click', (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    const pg = t.closest('[data-orb-page]');
    if (pg) { page = pg.dataset.orbPage; refreshSpine(); renderPage(); return; }
    const kb = t.closest('[data-orb-k]');
    if (kb && solved?.ok) { config.solveMode = 'fixed'; config.kAuto = false; config.numCenters = +kb.dataset.orbK; markDirty(); solveNow(); return; }
    const a = t.closest('[data-orb-act]');
    if (a) { e.preventDefault(); onAct(a.dataset.orbAct, a); }
  });
  rootEl.addEventListener('toggle', (e) => {
    if (/** @type {HTMLElement} */ (e.target).id === 'orb-compare' && /** @type {any} */ (e.target).open) renderCompare();
  }, true);
  rootEl.addEventListener('change', (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (t.matches('[data-orb-region]')) return onRegion(t.value);
    if (t.matches('[data-orb-currency]')) return onCurrency(t.value);
    if (t.id === 'orb-file') { onFile(t.files?.[0]); t.value = ''; return; }
    if (t.matches('[data-orb-wiz-col]') && pendingUpload) { pendingUpload.mapping[+t.dataset.orbWizCol] = t.value; if (t.value === 'units') _guessUploadUnit(); renderWizard(); return; }
    if (t.matches('[data-orb-wiz-unit]') && pendingUpload) { pendingUpload.unit = t.value; pendingUpload.unitGuessed = false; renderWizard(); return; }
    if (t.matches('[data-orb-wiz-header]') && pendingUpload) {
      pendingUpload.hasHeader = t.checked;
      pendingUpload.mapping = ingest.autoDetectMapping(pendingUpload.aoa, t.checked ? pendingUpload.aoa[0] : null, config.region);
      _guessUploadUnit(); renderWizard(); return;
    }
    if (t.matches('[data-orb-mapopt]')) {
      const k = t.dataset.orbMapopt;
      mapPrefs[k] = k === 'basemap' ? t.value : t.checked;
      const m = rootEl.querySelector('#orb-results-map');
      if (m && solved?.ok) drawResultsMap(m, calc.pointsForSolve(points, config), solved, config, mapPrefs);
      return;
    }
    if (t.matches('[data-orb-preset]')) {
      if (!t.value) return;
      config = calc.applyFreightPreset(config, t.value); // pure helper; patches DEFAULT_CONFIG keys only
      markDirty(); refreshSpine(); renderPage();
      return;
    }
    if (t.matches('[data-orb-lock]')) {
      const i = +t.dataset.orbLock;
      config.candidateFacilities = (config.candidateFacilities || []).map((c, j) => j === i ? { ...c, locked: t.checked } : c);
      markDirty(); return;
    }
    if (t.matches('[data-orb-pt-w]')) {
      const v = parseFloat(String(t.value).replace(/[,\s]/g, ''));
      const p = points.find(x => x.id === t.dataset.orbPtW);
      if (p && v >= 0) { p.weight = v; if (p.type === 'excluded' && v > 0 && p.lat != null) p.type = 'demand'; markDirty(); refreshSpine(); }
      return;
    }
    if (t.matches('[data-orb-hours]')) {
      const h = parseFloat(t.value);
      if (h > 0) { config.serviceLimitHours = h; config.maxServiceMiles = h * (config.avgTruckSpeedMph || 50); markDirty(); refreshSpine(); }
      return;
    }
    if (t.matches('[data-orb-cfg]')) {
      const key = t.dataset.orbCfg, conv = t.dataset.orbConv || 'num';
      const v = conv === 'bool' ? t.checked : internal(t.value, conv);
      if (v == null && conv !== 'str') { if (key === 'inboundCostPerMile') { setCfg(key, 0); markDirty(); } return; }
      setCfg(key, v);
      if (key === 'transportCostPerMile') config.modeRates = { ...(config.modeRates || {}), tlPerMile: v };
      if (key === 'weightUnit') { config.unitsPerTruck = calc.getWeightUnitMeta(v).defaultCap; showToast(`Load size set to ${fmt(config.unitsPerTruck)} ${calc.getWeightUnitMeta(v).short} per truck — check it on Costs.`, 'info'); }
      if (key === 'avgTruckSpeedMph' && config.serviceLimitUnit === 'hours') config.maxServiceMiles = (config.serviceLimitHours || 0) * v;
      if (key.startsWith('parcelRates') && !config.parcelRates) config.parcelRates = calc.defaultUkieParcelRates(calc.currencyOf(config).code);
      if (key === 'numCenters') { config.solveMode = 'fixed'; config.kAuto = false; } // manual k pins the count (auto-k lives in calc.solveScenario)
      markDirty(); refreshSpine();
      if (t.dataset.orbRerender) renderPage();
    }
  });
  rootEl.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); solveNow(); }
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); handleSave(false); }
    const t = /** @type {HTMLElement} */ (e.target);
    if (e.key === 'Enter' && t.id === 'orb-add-loc') { e.preventDefault(); onAct('add-point', t); }
  });
}
