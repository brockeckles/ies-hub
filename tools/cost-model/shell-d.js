/**
 * cost-model/shell-d.js — M3: Concept D shell, behind an opt-in flag (2026-07-10).
 *
 * The blended chrome Brock signed off 2026-07-10: A's chassis (dark 5-station
 * spine with progress rings + station canvas + live P&L rail) + B's scenario
 * tab row with lifecycle chips. This module renders CHROME ONLY — it hosts
 * the EXISTING section renderers unchanged by emitting the same
 * data-tc-section / data-tc-action / data-tc-back attributes the shared
 * tool-chrome delegation (bindToolChromeEvents) already listens for, and by
 * providing the same #cm-section-content mount node renderSection() writes to.
 *
 * FLAG: tier-service pattern (Brock decision, M3 kickoff). Per-user
 * localStorage preference, classic chrome stays the default. Node-safe
 * in-memory fallback mirrors shared/tier.js so the pure suite can exercise it.
 *
 * M4 (2026-07-13) — the rail inspector is LIVE: the inspector zone under the
 * P&L hosts the CM-PROV-1 provenance content (ui.js routes
 * refreshProvenancePanel into #cmd-izbody under this shell), plus a
 * per-object quick what-if section (WHATIF_BY_CELL maps each P&L line to its
 * relevant What-If Studio levers, riding the same whatIfTransient overlay),
 * plus the compare-vs-baseline toggle (inline Δ vs the family's ★ baseline
 * on every rail row — ui.js computes the baseline Y1 via
 * computeWhatIfPreview and passes it as data.compare to updateDRail).
 *
 * Deferred by design: Review / Client-safe mode pills are INERT (M7 document
 * face). This module stays render-only — no event binding here; all events
 * ride ui.js's existing rootEl delegation (bind-once guarded).
 *
 * @module tools/cost-model/shell-d
 */

import { renderV2Spine, renderV2Header, renderV2Toggle, v2Styles } from './shell-v2.js?v=20261208-v4c';
import { escapeHtml, escapeAttr } from '../../shared/escape.js?v=20260702-sec2';

// ─── Shell preference (tier-service pattern) ──────────────────────────────

const STORAGE_KEY = 'ies_cm_shell';
// M8b (2026-07-22, Brock GO): classic is DELETED. 'd' is the only shell;
// a stored 'classic' pref from a pre-M8b session fails the membership
// check in getShellPref and silently coerces to the default.
export const SHELLS = ['d'];
const DEFAULT_SHELL = 'd';

/** In-memory fallback so the module works under node (pure suite). */
const _mem = new Map();

function _store() {
  try {
    // Feature-probe, not mere presence (see shared/tier.js for the history:
    // node's experimental Web Storage stub exposes undefined methods).
    if (typeof localStorage !== 'undefined' && localStorage
        && typeof localStorage.getItem === 'function'
        && typeof localStorage.setItem === 'function') return localStorage;
  } catch { /* SecurityError in sandboxed embeds — fall through */ }
  return {
    getItem: (k) => (_mem.has(k) ? _mem.get(k) : null),
    setItem: (k, v) => { _mem.set(k, String(v)); },
  };
}

/** @returns {'classic'|'d'} current CM shell preference. */
export function getShellPref() {
  try {
    const v = _store().getItem(STORAGE_KEY);
    return SHELLS.includes(v) ? v : DEFAULT_SHELL;
  } catch { return DEFAULT_SHELL; }
}

/** Set the CM shell preference. Invalid values are ignored. */
export function setShellPref(shell) {
  if (!SHELLS.includes(shell)) return getShellPref();
  try { _store().setItem(STORAGE_KEY, shell); } catch {}
  return shell;
}

// ─── S7 (2026-07-28): collapse prefs — rail + spine ───────────────────────
// Same tier-service pattern as the shell pref: per-user localStorage with
// the node-safe in-memory fallback. Rail collapses to a slim vertical strip
// (GM% + LIVE pulse survive); spine collapses to icon-only rings. Toggles
// ride ui.js's bind-once rootEl delegation via data-cmd-railtoggle /
// data-cmd-spinetoggle — this module stays render-only.

const RAIL_MIN_KEY = 'ies_cm_rail_min';
const SPINE_MIN_KEY = 'ies_cm_spine_min';

/** @returns {boolean} whether the P&L rail is collapsed to the strip. */
export function getRailCollapsed() {
  try { return _store().getItem(RAIL_MIN_KEY) === '1'; } catch { return false; }
}

export function setRailCollapsed(v) {
  try { _store().setItem(RAIL_MIN_KEY, v ? '1' : '0'); } catch {}
  return !!v;
}

/** @returns {boolean} whether the station spine is collapsed to icons. */
export function getSpineCollapsed() {
  try { return _store().getItem(SPINE_MIN_KEY) === '1'; } catch { return false; }
}

export function setSpineCollapsed(v) {
  try { _store().setItem(SPINE_MIN_KEY, v ? '1' : '0'); } catch {}
  return !!v;
}

// ─── Station map: 21 Engineering sections → 5 causal stations ────────────
// Deal → Volume → Operation → Economics → Price. Every SECTIONS key must
// appear exactly once (test-cm-shell-d pins this against ui.js SECTIONS).

export const D_STATIONS = [
  // G2 (2026-12-07): `group` drives the Gateway-style spine headings
  // (BUILD = what the operation is; PRICE = what it costs and sells for).
  { key: 'deal',      num: 1, name: 'Deal',      group: 'Build', sections: ['setup', 'linked'] },
  { key: 'volume',    num: 2, name: 'Volume',    group: 'Build', sections: ['volumes'] },
  // 2026-07-16 (Brock): 'facility' rides Operation, not Economics — the
  // building the operation runs in belongs with the people and equipment
  // that run it (the Operation sub already summarizes its areas).
  // 2026-07-22 (Brock): facility pill sits DIRECTLY AFTER FLOW — the
  // building reads as flow's closest neighbor, ahead of the labor and
  // equipment resources that occupy it.
  { key: 'operation', num: 3, name: 'Operation', group: 'Build',
    sections: ['flow', 'facility', 'labor', 'shiftPlanning', 'shifts', 'equipment', 'vas', 'implementation'] },
  { key: 'economics', num: 4, name: 'Economics', group: 'Price',
    sections: ['summary', 'overhead', 'startup', 'financial', 'assumptions', 'timeline', 'whatif'] }, // 2026-12-08: Summary first — the station opens on the story
  { key: 'price',     num: 5, name: 'Price',     group: 'Price', sections: ['pricing', 'pricingBuckets', 'scenarios'] }, // 2026-12-07: rate card first; bucket structure second
];

/** @returns {Object|null} the station containing the given section key. */
export function stationForSection(sectionKey) {
  return D_STATIONS.find(st => st.sections.includes(sectionKey)) || null;
}

// ─── M6: progressive disclosure — Essentials per station ─────────────────
//
// The concept-d depth pill (Essentials | Engineering) replaces the old
// Quick-tier std-* spine UNDER THE D SHELL: depth 'essentials' curates each
// station's sub-nav down to the sections the retired 6-step Standard spine
// covered (setup / volumes / labor / facility / financial / summary — plus
// pricing, which Standard never surfaced but the Price station needs).
// Everything else stays reachable: the active section is ALWAYS shown even
// when it isn't an essential (union rule — deep links, strip links, and
// drillbacks never strand the user), and Engineering shows the full set.
// The classic shell keeps the std spine untouched until M8 cleanup.
export const ESSENTIALS_BY_STATION = {
  deal:      ['setup'],
  volume:    ['volumes'],
  // 2026-07-16 — facility moved here from economics (Brock); stays an
  // essential (retired Standard spine's 'Building' step coverage).
  operation: ['labor', 'facility'],
  // 2026-07-14 (Brock): 'assumptions' is an essential — without it the pill
  // only survived via the union rule while ACTIVE, so it vanished the moment
  // the user clicked any other economics pill.
  economics: ['summary', 'financial', 'assumptions'],
  price:     ['pricing'],
};

/** Sections to show in the sub-nav for a station at the given depth. */
export function sectionsForDepth(station, depth, activeSection) {
  if (!station) return [];
  // 2026-12-08: 'flow' merged into 'labor' (Flow & Labor, Map view) — its
  // pill hides unless something lands the user on it directly.
  if (depth !== 'essentials') return station.sections.filter(k => k !== 'flow' || k === activeSection);
  const ess = ESSENTIALS_BY_STATION[station.key] || station.sections;
  return station.sections.filter(k => ess.includes(k) || k === activeSection);
}

// ─── Chrome renderers ─────────────────────────────────────────────────────
//
// opts contract (assembled by ui.js _buildDShellOpts):
// {
//   chrome:        _buildCmChromeOpts() result (sections, actions, saveState, activeSection, sectionCompleteness fn)
//   modelName:     string
//   scenarioLabel: string, isBaseline: bool, scenarioStatus: string|null
//   stationSubs:   { deal, volume, operation, economics, price } one-line summaries
//   lastVisited:   { [stationKey]: sectionKey } — station click returns where you were
//   scenarioFamily: rows from listScenarioFamilyForProject (may be [])
//   activeProjectId: number|null
//   completeness:  { complete, total } — confidence card rollup
// }

const RING_CIRC = 78.5; // 2πr, r=12.5 — matches the signed-off mockup

function _stationProgress(st, completenessFn) {
  let score = 0;
  for (const key of st.sections) {
    const c = completenessFn ? completenessFn(key) : 'empty';
    if (c === 'complete') score += 1;
    else if (c === 'partial') score += 0.5;
  }
  return st.sections.length ? score / st.sections.length : 0;
}

function _statusChip(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'approved') return '<span class="cmd-st cmd-st--a">APPROVED</span>';
  if (s === 'review')   return '<span class="cmd-st cmd-st--r">REVIEW</span>';
  if (s === 'archived') return '<span class="cmd-st cmd-st--d">ARCHIVED</span>';
  return '<span class="cmd-st cmd-st--d">DRAFT</span>';
}

/** Scenario tab row (B). Real family rows; falls back to a single tab. */
export function renderDScenarioRow(opts) {
  const fam = Array.isArray(opts.scenarioFamily) ? opts.scenarioFamily : [];
  let tabs = '';
  if (fam.length) {
    tabs = fam.map(row => {
      const pid = row.project_id;
      const on = pid === opts.activeProjectId;
      const label = escapeHtml(row.scenario_label || (row.is_baseline ? 'Baseline' : 'Scenario'));
      const star = row.is_baseline ? '<span class="cmd-star">★</span> ' : '';
      return '<button class="cmd-stab' + (on ? ' cmd-stab--on' : '') + '" data-cmd-scen="' + escapeAttr(String(pid)) + '"'
        + ' title="' + (on ? 'Currently open' : 'Switch to this scenario') + '">'
        + star + label + ' ' + _statusChip(row.status) + '</button>';
    }).join('');
  } else {
    const label = escapeHtml(opts.scenarioLabel || 'Baseline');
    const star = opts.isBaseline ? '<span class="cmd-star">★</span> ' : '';
    tabs = '<button class="cmd-stab cmd-stab--on">' + star + label + ' '
      + _statusChip(opts.scenarioStatus) + '</button>';
  }
  // M4 — live compare-vs-baseline toggle. Available only when the family has
  // a ★ baseline AND the open project is a child (comparing baseline to
  // itself is a zero row). Click handling rides ui.js's scenario-row
  // delegation via data-cmd-cmp.
  const baseRow = fam.find(r => r.is_baseline);
  const baseLabel = escapeAttr(String(baseRow?.scenario_label || 'Baseline'));
  const canCompare = !!(baseRow && baseRow.project_id !== opts.activeProjectId);
  const cmp = canCompare
    ? '<button type="button" class="cmd-cmp cmd-cmp--live" data-cmd-cmp aria-pressed="' + (opts.compareOn ? 'true' : 'false') + '"'
      + ' title="' + (opts.compareOn
        ? 'Comparing against ★ ' + baseLabel + ' — click to turn off'
        : 'Show inline Δ vs ★ ' + baseLabel + ' on the P&L rail') + '">'
      + 'Compare vs baseline <span class="cmd-toggle' + (opts.compareOn ? ' cmd-toggle--on' : '') + '"></span></button>'
    : '<span class="cmd-cmp" title="' + (baseRow
        ? 'This is the ★ baseline — open a child scenario to compare against it'
        : 'No baseline scenario in this family yet') + '">'
      + 'Compare vs baseline <span class="cmd-toggle" aria-disabled="true"></span></span>';
  return tabs
    + '<button class="cmd-stab cmd-stab--add" data-tc-section="scenarios" title="Scenario lifecycle — clone, review, approve">+</button>'
    + cmp;
}

/** Spine (A): 5 stations with progress rings + one-line subs. */
export function renderDSpine(opts) {
  if (opts.v2) return renderV2Spine(opts); // 2026-12-08 COST v2 (beta) — four pages
  const activeStation = stationForSection(opts.chrome.activeSection);
  const rows = D_STATIONS.map((st, i) => {
    const on = activeStation && activeStation.key === st.key;
    const grpHead = (i > 0 && st.group && st.group !== D_STATIONS[i - 1].group)
      ? '<div class="cmd-grp">' + escapeHtml(st.group) + '</div>' : '';
    const prog = _stationProgress(st, opts.chrome.sectionCompleteness);
    const dash = (prog * RING_CIRC).toFixed(1) + ' ' + RING_CIRC;
    // M6 — at Essentials depth a station click lands on its first
    // ESSENTIAL section (Price's raw sections[0] is the buckets editor,
    // which Essentials curates away). lastVisited still wins.
    const firstVisible = (opts.depth === 'essentials'
      ? (ESSENTIALS_BY_STATION[st.key] || st.sections)[0] : st.sections[0]);
    const target = (opts.lastVisited && opts.lastVisited[st.key]) || firstVisible || st.sections[0];
    const sub = escapeHtml((opts.stationSubs && opts.stationSubs[st.key]) || '');
    return grpHead + '<button class="cmd-station' + (on ? ' cmd-station--on' : '') + '" data-tc-section="' + escapeAttr(target) + '" title="' + escapeAttr(st.name) + '">'
      + '<span class="cmd-num"><svg viewBox="0 0 31 31" aria-hidden="true">'
      + '<circle class="cmd-track" cx="15.5" cy="15.5" r="12.5"></circle>'
      + '<circle class="cmd-prog" cx="15.5" cy="15.5" r="12.5" stroke-dasharray="' + dash + '"></circle>'
      + '</svg>' + st.num + '</span>'
      + '<span class="cmd-stmeta"><span class="cmd-stname">' + escapeHtml(st.name) + '</span>'
      + (sub ? '<span class="cmd-stsub">' + sub + '</span>' : '') + '</span>'
      + '</button>';
  }).join('');
  const c = opts.completeness || { complete: 0, total: 21 };
  const pct = c.total ? Math.round((c.complete / c.total) * 100) : 0;
  const conf = '<button class="cmd-conf" data-tc-section="assumptions" title="Open the assumptions register — build ' + pct + '%, ' + c.complete + '/' + c.total + ' sections complete">'
    + '<span class="cmd-confring" style="background:conic-gradient(var(--c-success-ink,#15803d) 0 ' + pct + '%, var(--ies-gray-200,#e5e5e5) ' + pct + '% 100%)"><b>' + pct + '</b></span>'
    + '<span class="cmd-confmeta"><span class="cmd-conft">Build ' + pct + '%</span><span class="cmd-confs">' + c.complete + '/' + c.total + ' sections complete</span></span>'
    + '</button>';
  // S7 — spine collapse toggle rides the label row; glyph pair swaps by
  // .cmd-app--spinemin scope (no re-render needed on toggle).
  const label = '<div class="cmd-label"><span class="cmd-label__txt">' + escapeHtml((D_STATIONS[0].group || 'Model').toUpperCase()) + '</span>'
    + '<button type="button" class="cmd-spinetgl" data-cmd-spinetoggle title="Collapse / expand the model spine">'
    + '<span class="cmd-tgl--open">«</span><span class="cmd-tgl--min">»</span></button></div>';
  return label + rows + conf;
}

/** Center sub-nav: the active station's section pills, curated by depth
 *  (M6), plus the Essentials|Engineering depth toggle at the row end. */
export function renderDSubnav(opts) {
  if (opts.v2) return renderV2Header(opts); // v2: page title or breadcrumb, no pills / depth
  const activeStation = stationForSection(opts.chrome.activeSection) || D_STATIONS[0];
  const depth = opts.depth === 'essentials' ? 'essentials' : 'engineering';
  const visible = sectionsForDepth(activeStation, depth, opts.chrome.activeSection);
  // 2026-07-22 (Brock facility-after-Flow ruling surfaced this): pills must
  // follow the STATION's declared section order (D_STATIONS), not the legacy
  // ui.js SECTIONS array order — otherwise reordering a station is invisible.
  const secs = visible
    .map(k => opts.chrome.sections.find(s => s.key === k))
    .filter(Boolean);
  const pills = secs.map(s => {
    const on = s.key === opts.chrome.activeSection;
    const c = opts.chrome.sectionCompleteness ? opts.chrome.sectionCompleteness(s.key) : 'empty';
    const dot = c === 'complete' ? 'cmd-dot--g' : (c === 'partial' ? 'cmd-dot--w' : '');
    return '<button class="cmd-pill' + (on ? ' cmd-pill--on' : '') + '" data-tc-section="' + escapeAttr(s.key) + '">'
      + '<span class="cmd-dot ' + dot + '"></span>' + escapeHtml(s.label) + '</button>';
  }).join('');
  const hiddenCount = activeStation.sections.length - visible.length;
  // M6 — depth toggle (concept-d "depth" pill). Rides ui.js's bind-once
  // rootEl delegation via data-cmd-depth; ONE preference (the CM tier
  // service) backs both this and classic's Quick/Engineering button.
  const depthPill = '<span class="cmd-depth" role="group" aria-label="Detail depth">'
    + '<button class="cmd-depth__opt' + (depth === 'essentials' ? ' cmd-depth__opt--on' : '') + '"'
    + ' data-cmd-depth="essentials" title="Essentials — the handful of sections most deals need'
    + (hiddenCount > 0 && depth === 'essentials' ? ' (' + hiddenCount + ' engineering section' + (hiddenCount === 1 ? '' : 's') + ' hidden in this station)' : '')
    + '. Everything else stays on catalog defaults.">Essentials</button>'
    + '<button class="cmd-depth__opt' + (depth === 'engineering' ? ' cmd-depth__opt--on' : '') + '"'
    + ' data-cmd-depth="engineering" title="Engineering — every section and knob">Engineering</button>'
    + '</span>';
  return pills + depthPill;
}

/** Top-bar save-state chip + crumb (dark-friendly). */
export function renderDTopMeta(opts) {
  const name = escapeHtml(opts.modelName || 'Untitled Model');
  const scen = opts.scenarioLabel
    ? '<span class="cmd-crumbscen">' + (opts.isBaseline ? '★ ' : '') + escapeHtml(opts.scenarioLabel) + '</span>'
    : '';
  const ss = opts.chrome.saveState || {};
  const chipCls = ss.state === 'saved' ? 'cmd-save--ok' : (ss.state === 'modified' ? 'cmd-save--mod' : 'cmd-save--draft');
  const chipLabel = ss.state === 'saved' ? 'Saved' : (ss.state === 'modified' ? 'Modified' : 'Draft');
  return '<span class="cmd-crumb"><b>' + name + '</b>' + scen + '</span>'
    + '<span class="cmd-savechip ' + chipCls + '" title="' + escapeAttr(ss.title || '') + '">● ' + chipLabel
    + (ss.when ? ' · ' + escapeHtml(ss.when) : '') + '</span>';
}

/** The 7 rail P&L line keys, in render order. Exported so tests can pin
 *  WHATIF_BY_CELL coverage against the actual rows. */
export const RAIL_ROW_KEYS = ['revenue', 'labor', 'facility', 'equipment', 'overhead', 'vas', 'startup'];

/** Rail P&L rows — values filled by updateDRail (surgical, no re-render).
 *  M4: each row carries a compare-delta slot (data-cmd-railc) that
 *  updateDRail fills when compare-vs-baseline is on. */
function _railRows() {
  const line = (key, label) =>
    '<div class="cmd-pl" data-cm-cell="' + key + '" data-cm-year="1" title="Click for provenance">'
    + '<span class="cmd-plnm">' + label + '</span>'
    + '<span class="cmd-plv"><span class="cmd-plval" data-cmd-rail="' + key + '">—</span>'
    + '<small class="cmd-plc" data-cmd-railc="' + key + '"></small></span></div>';
  return line('revenue', 'Revenue')
    + line('labor', 'Direct + indirect labor')
    + line('facility', 'Facility & occupancy')
    + line('equipment', 'Equipment & automation')
    + line('overhead', 'Overhead')
    + line('vas', 'VAS')
    + line('startup', 'Start-up amort.');
}

/** Full D chrome. ui.js appends _cmExtraStyles() (provenance panel + form CSS). */
export function renderShellD(opts) {
  const actions = (opts.chrome.actions || []).map(a =>
    '<button class="cmd-btn' + (a.primary ? ' cmd-btn--primary' : '') + '" data-tc-action="' + escapeAttr(a.id) + '" title="' + escapeAttr(a.title || '') + '">'
    + escapeHtml(a.label) + '</button>').join('');

  // S7 — collapse classes render from stored prefs so the layout is right
  // on first paint (no flash); toggles flip the class surgically after.
  const appCls = 'cmd-app'
    + (getRailCollapsed() ? ' cmd-app--railmin' : '')
    + (getSpineCollapsed() ? ' cmd-app--spinemin' : '');

  return '' +
  '<div class="' + appCls + '" id="cmd-app">' +
    '<div class="cmd-top">' +
      '<button class="cmd-back" data-tc-back title="' + escapeAttr(opts.chrome.backTitle || 'Back') + '">←</button>' +
      '<span class="cmd-mark" title="Cost Model"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 4 6-6"/></svg></span><b class="cmd-title" title="Cost Model">COST</b>' +
      '<span id="cmd-topmeta">' + renderDTopMeta(opts) + '</span>' +
      // M7 — Review / Client-safe are LIVE: they open the print-grade
      // document (concept-C face, WSC N6 popup pattern) via ui.js's
      // data-cmd-mode delegation. Model stays the active workspace.
      '<span class="cmd-mode"><span class="cmd-mode--on">Model</span>' +
      '<button type="button" class="cmd-mode--doc" data-cmd-mode="review" title="Review document — P&amp;L Y1/Y3/Y5, rate card, assumptions register (print-grade)">Review</button>' +
      '<button type="button" class="cmd-mode--doc" data-cmd-mode="clientsafe" title="Client-safe document — rate card only; internal economics never render">Client-safe</button></span>' +
      renderV2Toggle(!!opts.v2) +
      '<span class="cmd-spacer"></span>' +
      actions +
    '</div>' +
    '<div class="cmd-scen" id="cmd-scen">' + renderDScenarioRow(opts) + '</div>' +
    '<div class="cmd-spine" id="cmd-spine">' + renderDSpine(opts) + '</div>' +
    '<div class="cmd-center">' +
      '<div class="cmd-subnav" id="cmd-subnav">' + renderDSubnav(opts) + '</div>' +
      '<div class="hub-builder-form" id="cm-section-content"></div>' +
    '</div>' +
    '<aside class="cmd-rail" id="cmd-rail">' +
      // S7 — collapsed-state strip: whole-height click target to re-expand.
      // GM% slot (gmStrip) is fed by updateDRail; LIVE pulse survives collapse.
      '<button type="button" class="cmd-railstrip" data-cmd-railtoggle title="Expand the P&amp;L rail">' +
        '<span class="cmd-railstrip__live"></span>' +
        '<span class="cmd-railstrip__k">P&amp;L</span>' +
        '<b class="cmd-railstrip__gm" data-cmd-rail="gmStrip">—</b>' +
      '</button>' +
      '<div class="cmd-plz">' +
        '<div class="cmd-rt"><h2>P&amp;L — Year 1</h2><span class="cmd-cmpbadge" data-cmd-rail="cmpBadge"></span><span class="cmd-live">LIVE</span>' +
        '<button type="button" class="cmd-railtgl" data-cmd-railtoggle title="Collapse the P&amp;L rail to a strip">»</button></div>' +
        _railRows() +
        '<div class="cmd-pltotal">' +
          '<div class="cmd-plr"><span>Total cost</span><b><span data-cmd-rail="totalCost">—</span><small class="cmd-plc" data-cmd-railc="totalCost"></small></b></div>' +
          '<div class="cmd-plr"><span data-cmd-rail="cpuLabel">Cost / unit</span><b data-cmd-rail="costPerUnit">—</b></div>' +
          '<div class="cmd-plr cmd-plr--big"><span>Gross margin</span><b><span data-cmd-rail="gm">—</span><small class="cmd-plc" data-cmd-railc="gmPct"></small></b></div>' +
          // 2026-12-07: the margin target is a contract-life price target;
          // Year 1 carries the learning curve and ramp, so the target check
          // rides the contract-term margin, not Y1.
          '<div class="cmd-plr cmd-plr--term"><span data-cmd-rail="termLabel">Contract margin</span><b><span data-cmd-rail="termGm">—</span> <small data-cmd-rail="gmDelta"></small></b></div>' +
        '</div>' +
      '</div>' +
      '<div class="cmd-iz">' +
        '<div class="cmd-izk">INSPECTOR</div>' +
        // M4 — ui.js refreshProvenancePanel() routes the CM-PROV-1 content
        // (plus the per-object quick what-if) into this body under the D
        // shell. The hint below is the empty-selection state.
        '<div id="cmd-izbody">' +
        '<p class="cmd-izhint">Click any P&amp;L line for how it was built and quick what-if levers.</p>' +
        '</div>' +
      '</div>' +
    '</aside>' +
  '</div>' +
  _dStyles() + v2Styles();
}

/**
 * Surgical chrome refresh — spine, sub-nav, scenario row, top meta. Never
 * touches #cm-section-content (focus-loss class) or the rail values.
 */
export function refreshShellD(rootEl, opts) {
  if (!rootEl) return;
  const spine = rootEl.querySelector('#cmd-spine');
  if (spine) spine.innerHTML = renderDSpine(opts);
  const subnav = rootEl.querySelector('#cmd-subnav');
  if (subnav) subnav.innerHTML = renderDSubnav(opts);
  const scen = rootEl.querySelector('#cmd-scen');
  if (scen) scen.innerHTML = renderDScenarioRow(opts);
  const meta = rootEl.querySelector('#cmd-topmeta');
  if (meta) meta.innerHTML = renderDTopMeta(opts);
}

/**
 * Live P&L rail update. data is a plain values bag (ui.js derives it from
 * computeAll's memoized result — Y1 projection row + summary):
 * { revenue, labor, facility, equipment, overhead, vas, startup,
 *   totalCost, costPerUnit, uomLabel, gmPct, targetPct, ready }
 *
 * M4 — optional data.compare = the ★ baseline's Y1 bag
 * ({ label, revenue…startup, totalCost, gmPct }, computed once by ui.js via
 * computeWhatIfPreview on the baseline project). When present, every row's
 * data-cmd-railc slot gets an inline Δ (current − baseline), colored by
 * whether the delta is favorable: revenue/GM up = good, costs up = bad.
 */
export function updateDRail(rootEl, data) {
  if (!rootEl) return;
  const rail = rootEl.querySelector('#cmd-rail');
  if (!rail) return;
  const fmt = (v) => {
    if (!Number.isFinite(v)) return '—';
    const abs = Math.abs(v);
    if (abs >= 1e6) return '$' + (v / 1e6).toFixed(abs >= 1e7 ? 1 : 2) + 'M';
    if (abs >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
    return '$' + Math.round(v);
  };
  const set = (key, text) => {
    const el = rail.querySelector('[data-cmd-rail="' + key + '"]');
    if (el) el.textContent = text;
  };
  // M4 — compare-delta slots. Sets text + favorability class together so a
  // cleared slot never keeps a stale color.
  const setCmp = (key, text, cls) => {
    const el = rail.querySelector('[data-cmd-railc="' + key + '"]');
    if (!el) return;
    el.textContent = text;
    el.className = 'cmd-plc' + (cls ? ' ' + cls : '');
  };
  const clearCmp = () => {
    ['revenue','labor','facility','equipment','overhead','vas','startup','totalCost','gmPct'].forEach(k => setCmp(k, ''));
    set('cmpBadge', '');
  };
  if (!data || !data.ready) {
    ['revenue','labor','facility','equipment','overhead','vas','startup','totalCost','costPerUnit'].forEach(k => set(k, '—'));
    set('gm', '—'); set('gmDelta', ''); set('gmStrip', '—'); set('termGm', '—');
    clearCmp();
    return;
  }
  set('revenue', fmt(data.revenue));
  set('labor', fmt(data.labor));
  set('facility', fmt(data.facility));
  set('equipment', fmt(data.equipment));
  set('overhead', fmt(data.overhead));
  set('vas', fmt(data.vas));
  set('startup', fmt(data.startup));
  set('totalCost', fmt(data.totalCost));
  set('cpuLabel', 'Cost / ' + (data.uomLabel || 'unit'));
  set('costPerUnit', Number.isFinite(data.costPerUnit)
    ? '$' + data.costPerUnit.toFixed(data.costPerUnit < 10 ? 2 : 0) : '—');
  set('gm', Number.isFinite(data.gmPct) ? data.gmPct.toFixed(1) + '%' : '—');
  set('gmStrip', Number.isFinite(data.gmPct) ? 'GM ' + data.gmPct.toFixed(1) + '%' : '—'); // S7 — collapsed-strip slot
  set('termLabel', (Number.isFinite(data.termYears) && data.termYears > 0 ? data.termYears + '-yr' : 'Contract') + ' margin');
  set('termGm', Number.isFinite(data.termGmPct) ? data.termGmPct.toFixed(1) + '%' : '—');
  const d = (Number.isFinite(data.termGmPct) && Number.isFinite(data.targetPct))
    ? data.termGmPct - data.targetPct : null;
  set('gmDelta', d == null ? ''
    : (d >= -0.05 ? '✓ ' + data.targetPct.toFixed(0) + '% target' : d.toFixed(1) + 'pp vs target'));

  // M4 — inline compare deltas vs the ★ baseline. dir: +1 = higher is
  // favorable (revenue), −1 = lower is favorable (every cost row).
  const cmp = data.compare;
  if (!cmp) { clearCmp(); return; }
  set('cmpBadge', 'Δ vs ★ ' + (cmp.label || 'Baseline'));
  const CMP_DIR = [['revenue', 1], ['labor', -1], ['facility', -1], ['equipment', -1],
    ['overhead', -1], ['vas', -1], ['startup', -1], ['totalCost', -1]];
  for (const [k, dir] of CMP_DIR) {
    const cur = data[k], base = cmp[k];
    if (!Number.isFinite(cur) || !Number.isFinite(base)) { setCmp(k, ''); continue; }
    const dd = cur - base;
    if (Math.abs(dd) < 500) { setCmp(k, '= base', 'cmd-plc--eq'); continue; }
    setCmp(k, (dd > 0 ? '▲ +' : '▼ −') + fmt(Math.abs(dd)),
      (dd * dir > 0) ? 'cmd-plc--good' : 'cmd-plc--bad');
  }
  if (Number.isFinite(data.gmPct) && Number.isFinite(cmp.gmPct)) {
    const gd = data.gmPct - cmp.gmPct;
    setCmp('gmPct', (gd >= 0 ? '+' : '−') + Math.abs(gd).toFixed(1) + 'pp vs base',
      gd >= 0 ? 'cmd-plc--good' : 'cmd-plc--bad');
  } else { setCmp('gmPct', ''); }
}

// ─── M4: per-object quick what-if (rail inspector) ────────────────────────
//
// Maps every provenance cell key to the What-If Studio levers that actually
// move that line, so the rail inspector can offer "the sliders for THIS
// selection" instead of the full 17-lever studio. Keys must exist in ui.js
// WHATIF_SLIDERS — test-cm-shell-d pins this against drift. Escalation
// levers move years 2+ (the Y1 rail line holds still) — their feedback
// surface is the per-lever Δ NI chip, which is horizon-total.
export const WHATIF_BY_CELL = {
  // Rail rows (Y1 P&L)
  revenue:   ['pricing_discount_pct', 'annual_volume_growth_pct', 'target_margin_pct'],
  labor:     ['direct_labor_productivity_pct', 'overtime_pct', 'absence_allowance_pct', 'temp_share_delta_pp'],
  facility:  ['facility_escalation_pct'],
  equipment: ['equipment_escalation_pct'],
  overhead:  ['cost_escalation_pct'],
  vas:       ['annual_volume_growth_pct'],
  startup:   [],
  // Summary P&L rows (same inspector, clicked from the Summary table)
  orders:    ['annual_volume_growth_pct'],
  cogs:      ['direct_labor_productivity_pct', 'annual_volume_growth_pct'],
  grossProfit: ['pricing_discount_pct', 'target_margin_pct', 'direct_labor_productivity_pct'],
  sga:       ['cost_escalation_pct'],
  ebitda:    ['pricing_discount_pct', 'annual_volume_growth_pct', 'labor_escalation_pct'],
  depreciation: [],
  ebit:      ['pricing_discount_pct', 'equipment_escalation_pct'],
  taxes:     ['tax_rate_pct'],
  netIncome: ['tax_rate_pct', 'pricing_discount_pct', 'target_margin_pct'],
  capex:     [],
  workingCapitalChange: ['dso_days', 'dpo_days'],
  freeCashFlow: ['dso_days', 'dpo_days', 'tax_rate_pct'],
  cumFcf:    ['dso_days', 'dpo_days', 'discount_rate_pct'],
};

/**
 * M5-Operation — resolve the quick what-if levers for ANY inspector cell,
 * including the Operation face's prefixed keys: dl:<idx> (labor-line
 * drill-in) and oparea:<key> (flow area) inherit the labor levers, since
 * every one of those objects is a labor-cost object. Static keys fall
 * through to WHATIF_BY_CELL.
 */
export function whatIfKeysForCell(rowKey) {
  if (typeof rowKey !== 'string') return [];
  if (rowKey.startsWith('dl:') || rowKey.startsWith('oparea:')) return WHATIF_BY_CELL.labor;
  // M5-Price — bucket cells are revenue atoms: pricing levers.
  if (rowKey.startsWith('pb:')) return WHATIF_BY_CELL.revenue;
  return WHATIF_BY_CELL[rowKey] || [];
}

/**
 * Per-object quick what-if section for the rail inspector. Pure render —
 * ui.js assembles the rows (current values via whatIfCurrentValue, source
 * via whatIfSource, isolated Δ NI impact via computeWhatIfPreview) and
 * wires the inputs after mount.
 *
 * @param {Array<{key,label,min,max,step,unit,value,src,impact:{good,text}|null}>} rows
 * @param {{anyLive?:boolean}} [opts] — anyLive shows the reset action
 * @returns {string} HTML ('' when no rows — startup amort has no lever)
 */
export function railWhatIfSection(rows, opts = {}) {
  if (!Array.isArray(rows) || !rows.length) return '';
  const items = rows.map(r => {
    const badge = r.src === 'transient'
      ? '<span class="cmd-wisrc cmd-wisrc--live">live</span>'
      : (r.src === 'override' ? '<span class="cmd-wisrc">override</span>' : '');
    const chip = r.impact
      ? '<span class="cmd-wichip ' + (r.impact.good ? 'cmd-wichip--good' : 'cmd-wichip--bad') + '">'
        + escapeHtml(r.impact.text) + '</span>'
      : '';
    const k = escapeAttr(String(r.key));
    return '<div class="cmd-wirow">'
      + '<div class="cmd-wihead">'
      + '<span class="cmd-wilabel">' + escapeHtml(r.label) + '</span>' + badge + chip
      + '<span class="cmd-wival"><input type="number" step="' + escapeAttr(String(r.step)) + '" min="' + escapeAttr(String(r.min)) + '" max="' + escapeAttr(String(r.max)) + '"'
      + ' value="' + escapeAttr(String(r.value)) + '" data-cmd-izn="' + k + '">'
      + '<span class="cmd-wiunit">' + escapeHtml(r.unit) + '</span></span>'
      + '</div>'
      + '<input type="range" min="' + escapeAttr(String(r.min)) + '" max="' + escapeAttr(String(r.max)) + '" step="' + escapeAttr(String(r.step)) + '"'
      + ' value="' + escapeAttr(String(r.value)) + '" data-cmd-izs="' + k + '">'
      + '</div>';
  }).join('');
  return '<div class="cmd-wiz">'
    + '<div class="cmd-wik">QUICK WHAT-IF — THIS LINE</div>'
    + items
    + '<div class="cmd-winote">Transient preview — nothing saves. '
    + '<button type="button" class="cmd-wilink" data-tc-section="whatif">Open What-If Studio</button>'
    + (opts.anyLive ? ' · <button type="button" class="cmd-wilink" data-cmd-izreset>Reset all levers</button>' : '')
    + '</div></div>';
}

// ─── Styles (scoped .cmd-*) ───────────────────────────────────────────────

// S7 — collapsed-state rule emitters. Each set of rules is needed under TWO
// prefixes: the user-toggled class (.cmd-app--railmin / --spinemin) and the
// <1180px media query (which used to display:none the rail with no way
// back). Emitting from one source keeps the two in lockstep.
function _railMinRules(p) {
  return p + ' .cmd-plz,' + p + ' .cmd-iz{display:none;}' +
    p + ' .cmd-railstrip{display:flex;}';
}
function _spineMinRules(p) {
  return p + ' .cmd-stmeta,' + p + ' .cmd-label__txt,' + p + ' .cmd-confmeta{display:none;}' +
    p + ' .cmd-grp{font-size:0;height:1px;padding:0;margin:8px 6px;background:var(--ies-gray-200,#e5e5e5);}' +
    p + ' .cmd-spine{padding:13px 5px;}' +
    p + ' .cmd-station{justify-content:center;padding:9px 4px;gap:0;border-left-width:2px;}' +
    p + ' .cmd-conf{justify-content:center;padding:10px 4px;}' +
    p + ' .cmd-label{justify-content:center;padding:0 0 7px;}' +
    p + ' .cmd-tgl--min{display:inline;}' + p + ' .cmd-tgl--open{display:none;}';
}

function _dStyles() {
  return '<style>' +
  /* G2 (2026-12-07) — Gateway alignment: dark tool bar + orange rule,
     light scenario tabs, light grouped spine on the gray page. */
  '.cmd-app{--cmdspw:212px;--cmdrlw:318px;display:grid;grid-template-columns:var(--cmdspw) minmax(0,1fr) var(--cmdrlw);grid-template-rows:56px 40px minmax(0,1fr);height:calc(100vh - 56px);background:var(--gw-page,#f4f4f4);}' +
  /* G5: Gateway palette inside COST — every var(--ies-blue|--c-info*) under
     .cmd-app resolves to near-black/neutral; orange stays the only accent.
     Scoped here (not hub.css) so the rest of the hub keeps blue for now. */
  '.cmd-app{--ies-blue:#171717;--c-info:#404040;--c-info-strong:#262626;--c-info-deep:#171717;--c-info-ink:#262626;--c-info-bg:#ececec;--c-info-soft:#f4f4f4;--c-info-border:#e5e5e5;}' +
  '.cmd-app--spinemin{--cmdspw:58px;}' +
  '.cmd-app--railmin{--cmdrlw:42px;}' +
  /* top bar — Gateway tool header */
  '.cmd-top{grid-column:1/4;display:flex;align-items:center;gap:12px;background:var(--gw-toolbar,#1f1f1f);color:#e5e5e5;padding:0 16px;min-width:0;border-bottom:var(--gw-rule,3px) solid var(--ies-orange,#ff3a00);}' +
  '.cmd-back{background:transparent;border:1px solid #3f3f3f;color:#e5e5e5;border-radius:7px;padding:5px 10px;cursor:pointer;font-size:13px;}' +
  '.cmd-back:hover{border-color:#737373;}' +
  '.cmd-mark{width:30px;height:30px;border-radius:7px;background:transparent;border:1.5px solid #e5e5e5;display:grid;place-items:center;color:#fff;font-weight:800;font-size:10.5px;letter-spacing:.02em;flex:none;}' +
  '.cmd-title{color:#fff;font-size:15px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;padding-right:12px;border-right:1px solid #3f3f3f;}' +
  '.cmd-crumb{font-size:12.5px;color:#a3a3a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px;}' +
  '.cmd-crumb b{color:#f5f5f5;font-weight:600;}' +
  '.cmd-crumbscen{margin-left:8px;font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;background:#2b2b2b;border:1px solid #3f3f3f;border-radius:6px;padding:2px 7px;color:#e5e5e5;}' +
  '.cmd-savechip{font-size:10.5px;font-weight:600;border-radius:99px;padding:3px 9px;margin-left:6px;white-space:nowrap;}' +
  '.cmd-save--ok{background:rgba(21,128,61,.2);color:#4ade80;}' +
  '.cmd-save--mod{background:rgba(180,83,9,.24);color:#fbbf24;}' +
  '.cmd-save--draft{background:#2b2b2b;color:#a3a3a3;}' +
  '.cmd-mode{display:flex;background:#2b2b2b;border:1px solid #3f3f3f;border-radius:8px;padding:3px;margin-left:4px;flex:none;}' +
  '.cmd-mode span{font-size:11px;font-weight:600;padding:4px 11px;border-radius:6px;}' +
  '.cmd-mode--on{background:#fff;color:#171717;}' +
  '.cmd-mode--off{color:#737373;cursor:not-allowed;}' +
  '.cmd-mode--doc{background:transparent;border:none;font-size:11px;font-weight:600;padding:4px 11px;border-radius:6px;color:#d4d4d4;cursor:pointer;}' +
  '.cmd-mode--doc:hover{color:#fff;background:#383838;}' +
  '.cmd-spacer{flex:1;}' +
  '.cmd-btn{font-size:12.5px;font-weight:600;border-radius:7px;border:1px solid #4a4a4a;background:transparent;color:#f5f5f5;padding:7px 14px;cursor:pointer;white-space:nowrap;}' +
  '.cmd-btn:hover{border-color:#8a8a8a;}' +
  '.cmd-btn--primary{background:var(--ies-orange,#ff3a00);border-color:var(--ies-orange,#ff3a00);color:#fff;}' +
  '.cmd-btn--primary:hover{background:var(--accent-primary-strong,#e63400);border-color:var(--accent-primary-strong,#e63400);}' +
  /* scenario row — light tabs, orange underline on the active one (GRID) */
  '.cmd-scen{grid-column:1/4;display:flex;align-items:stretch;gap:2px;background:#fff;padding:0 16px;border-bottom:1px solid var(--gw-card-border,#e5e5e5);overflow-x:auto;}' +
  '.cmd-stab{display:flex;align-items:center;gap:7px;background:transparent;color:var(--ies-gray-600,#525252);border:none;border-radius:0;padding:0 14px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;box-shadow:inset 0 -2px 0 transparent;}' +
  '.cmd-stab:hover{color:var(--ies-gray-900,#171717);}' +
  '.cmd-stab--on{color:var(--ies-gray-900,#171717);font-weight:700;box-shadow:inset 0 -2px 0 var(--ies-orange,#ff3a00);}' +
  '.cmd-stab--add{color:var(--ies-gray-500,#737373);font-size:15px;padding:0 10px;}' +
  '.cmd-star{color:var(--ies-orange,#ff3a00);}' +
  '.cmd-st{font-size:8.5px;font-weight:700;letter-spacing:.06em;border-radius:99px;padding:1.5px 6px;}' +
  '.cmd-st--d{background:var(--ies-gray-100,#f4f4f4);color:var(--ies-gray-600,#525252);}' +
  '.cmd-st--r{background:#fffbeb;color:#b45309;}' +
  '.cmd-st--a{background:#f0fdf4;color:#15803d;}' +
  '.cmd-cmp{margin-left:auto;display:flex;align-items:center;gap:7px;color:var(--ies-gray-400,#a3a3a3);font-size:11.5px;font-weight:600;padding:0 4px;white-space:nowrap;cursor:not-allowed;background:none;border:none;}' +
  '.cmd-cmp--live{cursor:pointer;color:var(--ies-gray-700,#404040);}' +
  '.cmd-cmp--live:hover{color:var(--ies-gray-900,#171717);}' +
  '.cmd-toggle{width:30px;height:17px;border-radius:99px;background:var(--ies-gray-300,#d4d4d4);position:relative;display:inline-block;transition:background .15s ease;}' +
  '.cmd-toggle::after{content:"";position:absolute;width:13px;height:13px;border-radius:50%;background:#fff;top:2px;left:2px;transition:left .15s ease,background .15s ease;box-shadow:0 1px 2px rgba(0,0,0,.2);}' +
  '.cmd-toggle--on{background:var(--ies-orange,#ff3a00);}' +
  '.cmd-toggle--on::after{left:15px;background:#fff;}' +
  /* spine — light, grouped (Gateway MOTION sidebar) */
  '.cmd-spine{background:#fff;color:var(--ies-gray-800,#262626);border-right:1px solid var(--gw-card-border,#e5e5e5);padding:16px 10px;display:flex;flex-direction:column;gap:2px;overflow-y:auto;}' +
  '.cmd-label{font-size:10.5px;font-weight:700;letter-spacing:.1em;color:var(--ies-gray-500,#737373);padding:0 10px 8px;display:flex;align-items:center;justify-content:space-between;gap:4px;}' +
  '.cmd-grp{font-size:10.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--ies-gray-500,#737373);padding:16px 10px 8px;}' +
  /* S7 — spine collapse toggle (glyph pair swapped by _spineMinRules) */
  '.cmd-spinetgl{background:transparent;border:none;color:var(--ies-gray-400,#a3a3a3);cursor:pointer;font-size:13px;line-height:1;padding:0 3px;flex:none;}' +
  '.cmd-spinetgl:hover{color:var(--ies-gray-900,#171717);}' +
  '.cmd-tgl--min{display:none;}' +
  '.cmd-station{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:0 8px 8px 0;cursor:pointer;border:none;border-left:3px solid transparent;background:transparent;color:var(--ies-gray-800,#262626);text-align:left;width:100%;}' +
  '.cmd-station:hover{background:var(--ies-gray-100,#f4f4f4);}' +
  '.cmd-station--on{background:#fff1ec;border-left-color:var(--ies-orange,#ff3a00);}' +
  '.cmd-station--on .cmd-stname{color:var(--ies-gray-900,#171717);font-weight:700;}' +
  '.cmd-num{width:25px;height:25px;border-radius:50%;display:grid;place-items:center;font-size:10.5px;font-weight:700;flex:none;position:relative;color:var(--ies-gray-700,#404040);}' +
  '.cmd-num svg{position:absolute;inset:-3px;width:31px;height:31px;transform:rotate(-90deg);}' +
  '.cmd-num circle{fill:none;stroke-width:2.5;}' +
  '.cmd-track{stroke:var(--ies-gray-200,#e5e5e5);}' +
  '.cmd-prog{stroke:var(--c-success-ink,#15803d);stroke-linecap:round;}' +
  '.cmd-station--on .cmd-prog{stroke:var(--ies-orange,#ff3a00);}' +
  '.cmd-stmeta{display:flex;flex-direction:column;min-width:0;}' +
  '.cmd-stname{font-size:13.5px;font-weight:600;color:var(--ies-gray-800,#262626);}' +
  '.cmd-stsub{font-size:10.5px;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px;}' +
  '.cmd-conf{margin-top:auto;background:var(--ies-gray-100,#f4f4f4);border:1px solid var(--gw-card-border,#e5e5e5);border-radius:10px;padding:10px 12px;font-size:11px;color:var(--ies-gray-600,#525252);cursor:pointer;display:flex;align-items:center;gap:8px;text-align:left;width:100%;}' +
  '.cmd-conf:hover{border-color:var(--ies-gray-300,#d4d4d4);}' +
  '.cmd-confring{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;flex:none;position:relative;}' +
  '.cmd-confring::after{content:"";width:18px;height:18px;background:var(--ies-gray-100,#f4f4f4);border-radius:50%;position:absolute;}' +
  '.cmd-confring b{position:relative;z-index:1;font-size:8px;color:var(--ies-gray-900,#171717);}' +
  '.cmd-conft{display:block;color:var(--ies-gray-900,#171717);font-weight:700;font-size:11.5px;}' +
  '.cmd-confs{display:block;font-size:10px;color:var(--ies-gray-500,#737373);}' +
  /* center */
  '.cmd-center{overflow-y:auto;padding:18px 26px 60px;min-width:0;}' +
  '.cmd-subnav{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:14px;}' +
  '.cmd-pill{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;border:1px solid var(--ies-gray-200,#e7e5e4);background:#fff;color:var(--ies-gray-600,#57534e);border-radius:999px;padding:4.5px 12px;cursor:pointer;}' +
  '.cmd-pill:hover{border-color:var(--ies-orange,#ff3a00);}' +
  '.cmd-pill--on{background:var(--ies-gray-900,#1c1917);border-color:var(--ies-gray-900,#1c1917);color:#fff;}' +
  '.cmd-dot{width:6px;height:6px;border-radius:50%;background:var(--ies-gray-300,#d6d3d1);flex:none;}' +
  '.cmd-dot--g{background:var(--c-success-ink,#15803d);}' +
  '.cmd-dot--w{background:var(--c-warn-ink,#b45309);}' +
  '.cmd-pill--on .cmd-dot{background:rgba(255,255,255,.55);}' +
  '.cmd-pill--on .cmd-dot--g{background:#4ade80;}.cmd-pill--on .cmd-dot--w{background:#fbbf24;}' +
  /* M6 — depth toggle */
  '.cmd-depth{margin-left:auto;display:inline-flex;background:var(--ies-gray-100,#f5f5f4);border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:999px;padding:3px;flex:none;}' +
  '.cmd-depth__opt{font-size:10px;font-weight:600;padding:3px 10px;border-radius:999px;border:none;background:transparent;color:var(--ies-gray-600,#57534e);cursor:pointer;}' +
  '.cmd-depth__opt--on{background:#fff;color:var(--ies-gray-900,#1c1917);box-shadow:0 1px 3px rgba(28,25,23,.12);}' +
  /* rail */
  '.cmd-rail{background:#fff;border-left:1px solid var(--ies-gray-200,#e7e5e4);display:flex;flex-direction:column;overflow:hidden;}' +
  /* S7 — rail collapse toggle + collapsed strip */
  '.cmd-railtgl{margin-left:6px;background:transparent;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:6px;color:var(--ies-gray-500,#78716c);cursor:pointer;font-size:11px;line-height:1;padding:2px 6px;flex:none;}' +
  '.cmd-railtgl:hover{border-color:var(--ies-orange,#ff3a00);color:var(--ies-orange,#ff3a00);}' +
  '.cmd-railstrip{display:none;flex-direction:column;align-items:center;gap:11px;background:#fff;border:none;cursor:pointer;padding:13px 0;height:100%;width:100%;}' +
  '.cmd-railstrip:hover{background:var(--ies-gray-50,#fafaf9);}' +
  '.cmd-railstrip__k{font-size:9.5px;font-weight:700;letter-spacing:.08em;color:var(--ies-gray-500,#78716c);writing-mode:vertical-rl;}' +
  '.cmd-railstrip__gm{font-size:10.5px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ies-gray-900,#1c1917);writing-mode:vertical-rl;}' +
  '.cmd-railstrip__live{width:6px;height:6px;border-radius:50%;background:var(--c-success-ink,#15803d);animation:cmdpulse 2s infinite;flex:none;}' +
  '.cmd-railstrip:hover .cmd-railstrip__k{color:var(--ies-orange,#ff3a00);}' +
  '.cmd-plz{padding:13px 15px 10px;overflow-y:auto;flex:none;max-height:62%;}' +
  '.cmd-rt{display:flex;align-items:baseline;gap:8px;margin-bottom:6px;}' +
  '.cmd-rt h2{font-family:var(--font-display,Georgia,serif);font-size:14.5px;font-weight:700;margin:0;color:var(--ies-gray-900,#1c1917);}' +
  '.cmd-live{margin-left:auto;font-size:9.5px;color:var(--c-success-ink,#15803d);font-weight:600;display:flex;align-items:center;gap:4px;}' +
  '.cmd-live::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--c-success-ink,#15803d);animation:cmdpulse 2s infinite;}' +
  '@keyframes cmdpulse{50%{opacity:.35}}' +
  '.cmd-pl{display:flex;justify-content:space-between;gap:8px;padding:5.5px 7px;border-radius:7px;cursor:pointer;align-items:center;}' +
  '.cmd-pl:hover{background:var(--ies-gray-50,#fafaf9);}' +
  '.cmd-plnm{font-size:11.5px;color:var(--ies-gray-600,#57534e);}' +
  '.cmd-plv{display:flex;flex-direction:column;align-items:flex-end;}' +
  '.cmd-plval{font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--ies-gray-900,#1c1917);}' +
  /* M4 — compare-vs-baseline delta slots + badge */
  '.cmd-plc{display:block;font-size:9.5px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.3;}' +
  '.cmd-plc:empty{display:none;}' +
  '.cmd-plc--good{color:var(--c-success-ink,#15803d);}' +
  '.cmd-pltotal .cmd-plc--good{color:#4ade80;}' +
  '.cmd-plc--bad{color:#dc2626;}' +
  '.cmd-pltotal .cmd-plc--bad{color:#f87171;}' +
  '.cmd-plc--eq{color:var(--ies-gray-400,#a8a29e);}' +
  '.cmd-cmpbadge{font-size:9px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:1.5px 7px;}' +
  '.cmd-cmpbadge:empty{display:none;}' +
  '.cmd-pltotal .cmd-plr b{text-align:right;}' +
  '.cmd-pltotal{margin:7px 0 4px;padding:9px 10px;border-radius:10px;background:var(--ies-gray-900,#1c1917);color:#fff;}' +
  '.cmd-plr{display:flex;justify-content:space-between;font-size:11.5px;padding:2px 0;color:#d4d4d4;}' +
  '.cmd-plr b{color:#fff;font-variant-numeric:tabular-nums;}' +
  '.cmd-plr--big b{font-family:var(--font-display,Georgia,serif);font-size:15px;}' +
  '.cmd-plr--big small{font-size:10px;color:#fbbf24;font-family:inherit;}' +
  '.cmd-plr--term{border-top:1px solid rgba(255,255,255,.12);margin-top:4px;padding-top:5px;}' +
  '.cmd-plr--term small{font-size:10px;color:#fbbf24;}' +
  '.cmd-iz{border-top:1px solid var(--ies-gray-200,#e7e5e4);flex:1;overflow-y:auto;background:var(--ies-gray-50,#fafaf9);padding:11px 15px;}' +
  '.cmd-izk{font-size:9.5px;font-weight:700;letter-spacing:.08em;color:var(--ies-gray-400,#a8a29e);margin-bottom:5px;}' +
  '.cmd-izhint{font-size:11.5px;color:var(--ies-gray-600,#57534e);line-height:1.55;margin:0;}' +
  /* 2026-12-07 demo-prep: at laptop heights (~650px) the empty inspector took
     half the rail and pushed Total cost / Gross margin below the fold. With
     nothing selected the P&L zone now takes the height and the inspector
     shrinks to a one-line hint; the dark totals card is sticky so margin
     stays visible even when compare deltas lengthen the rows. */
  '.cmd-pltotal{position:sticky;bottom:0;z-index:1;box-shadow:0 -6px 10px -4px rgba(255,255,255,.9);}' +
  '.cmd-rail:has(#cmd-izbody>.cmd-izhint:only-child) .cmd-plz{max-height:none;flex:1 1 auto;}' +
  '.cmd-rail:has(#cmd-izbody>.cmd-izhint:only-child) .cmd-iz{flex:none;padding:8px 15px 9px;}' +
  '.cmd-rail:has(#cmd-izbody>.cmd-izhint:only-child) .cmd-izhint{font-size:10.5px;color:var(--ies-gray-500,#78716c);line-height:1.4;}' +
  '.cmd-app input[type=range]{accent-color:var(--ies-orange,#ff3a00);}' +
  /* M4 — inspector body hosts the CM-PROV-1 content (its own inline styles)
     inside the rail; trim the panel-sized paddings down to rail scale. */
  '#cmd-izbody{margin:0 -15px;}' +
  '#cmd-izbody>p.cmd-izhint{margin:0 15px;}' +
  /* per-object quick what-if */
  '.cmd-wiz{padding:12px 16px;border-top:1px solid var(--ies-gray-200,#e7e5e4);background:#fff;}' +
  '.cmd-wik{font-size:9.5px;font-weight:700;letter-spacing:.08em;color:var(--ies-gray-500,#78716c);margin-bottom:8px;}' +
  '.cmd-wirow{margin-bottom:10px;}' +
  '.cmd-wihead{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}' +
  '.cmd-wilabel{font-size:11.5px;font-weight:600;color:var(--ies-gray-800,#292524);}' +
  '.cmd-wisrc{font-size:8.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;border-radius:8px;padding:1px 6px;background:var(--ies-gray-100,#f5f5f4);color:var(--ies-gray-600,#57534e);}' +
  '.cmd-wisrc--live{background:var(--c-info-soft,#eff6ff);color:var(--c-info-ink,#1d4ed8);}' +
  '.cmd-wichip{font-size:10px;font-weight:700;font-variant-numeric:tabular-nums;}' +
  '.cmd-wichip--good{color:var(--c-success-ink,#15803d);}' +
  '.cmd-wichip--bad{color:#dc2626;}' +
  '.cmd-wival{margin-left:auto;display:flex;align-items:center;gap:3px;}' +
  '.cmd-wival input{width:52px;font-size:11.5px;text-align:right;padding:1px 4px;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:5px;}' +
  '.cmd-wiunit{font-size:10px;color:var(--ies-gray-400,#a8a29e);min-width:18px;}' +
  '.cmd-wirow input[type=range]{width:100%;margin-top:3px;accent-color:var(--ies-orange,#ff3a00);}' +
  '.cmd-winote{font-size:10px;color:var(--ies-gray-500,#78716c);margin-top:2px;}' +
  '.cmd-wilink{background:none;border:none;padding:0;font-size:10px;color:var(--c-info-ink,#1d4ed8);cursor:pointer;text-decoration:underline;}' +
  /* S7 — user-toggled collapsed states */
  _railMinRules('.cmd-app--railmin') +
  _spineMinRules('.cmd-app--spinemin') +
  /* narrow screens: force BOTH collapsed. Pre-S7 this display:none'd the
     rail with no affordance to recover it — now it collapses to the strip
     (same rules as the toggle, emitted from the same source). Media rules
     sit later in the sheet, so they win at <1180px regardless of class. */
  '@media (max-width:1180px){.cmd-app{--cmdspw:58px;--cmdrlw:42px;}' +
  _railMinRules('.cmd-app') + _spineMinRules('.cmd-app') + '}' +
  '</style>';
}
