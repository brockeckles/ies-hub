/**
 * cost-model/station-operation.js — M5-Operation: flow-as-face (2026-07-13).
 *
 * The Operation station's face under the Concept-D shell: the operational
 * flow IS the labor model. Area cards (direct labor lines binned by the
 * OFP registry classifier + indirect forced to 'support') → a labor-lines
 * table for the selected area (MOST pills, inline UPH edit that rides the
 * existing data-array commit machinery → live rail) → drill-in detail via
 * the existing Labor V2 detail pane. Signed-off design authority:
 * Desktop/cm-ux-concepts/concept-d-blended.html (Operation canvas).
 *
 * PURE RENDER + AGGREGATION. No DOM, no events, no cmState import — ui.js
 * assembles entry bags (idx, areaKey, fte, cost, mostLabel, …) from calc
 * helpers and the OFP classifier, this module aggregates + renders HTML.
 * All events ride ui.js's existing container delegation (data-labor-select,
 * data-op-area, data-array commits). Classic shell renders the untouched
 * Labor V2 master-detail — this face is D-shell only.
 *
 * @module tools/cost-model/station-operation
 */

import { escapeHtml, escapeAttr } from '../../shared/escape.js?v=20260702-sec2';

// ─── Formatting (module-local; node-safe) ─────────────────────────────────

function fmtMoney(v) {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1e6) return '$' + (v / 1e6).toFixed(abs >= 1e7 ? 1 : 2) + 'M';
  if (abs >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
  return '$' + Math.round(v);
}

function fmtCount(v) {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (abs >= 1e3) return Math.round(v / 1e3) + 'K';
  return String(Math.round(v));
}

function fmtFte(v) {
  if (!Number.isFinite(v)) return '—';
  return v >= 10 ? v.toFixed(0) : v.toFixed(1);
}

// ─── Aggregation ──────────────────────────────────────────────────────────

/**
 * Bin labor entries into flow areas, in flow order.
 *
 * @param {Array} entries — one bag per labor line:
 *   { idx, areaKey, isIndirect?, fte, cost, hasStandard }
 *   (direct: areaKey from ofpClassifyAreaFromLine; indirect: 'support')
 * @param {Array} registry — ordered area metas from ofpRegistry():
 *   { key, label, color, displayMode, sortOrder, hidden? }
 * @returns {{ areas: Array, mostBackedPct: number|null,
 *             totalFte: number, totalCost: number, directCount: number }}
 *   areas: non-empty areas in flow order (main by sortOrder, then wide),
 *   each { key, label, color, displayMode, fte, cost, count, mostCount,
 *          manualCount, isIndirect }.
 *   mostBackedPct: cost-weighted share of DIRECT labor cost on a MOST
 *   standard (null when there is no direct cost yet).
 */
export function aggregateAreas(entries, registry) {
  const byKey = new Map();
  for (const a of registry || []) {
    byKey.set(a.key, {
      key: a.key, label: a.label, color: a.color || '#64748B',
      displayMode: a.displayMode || 'main', sortOrder: a.sortOrder || 0,
      fte: 0, cost: 0, count: 0, mostCount: 0, manualCount: 0, isIndirect: false,
    });
  }
  let directCost = 0, mostCost = 0, totalFte = 0, totalCost = 0, directCount = 0;
  for (const e of entries || []) {
    const slot = byKey.get(e.areaKey) || byKey.get('unclassified');
    if (!slot) continue;
    slot.fte += e.fte || 0;
    slot.cost += e.cost || 0;
    slot.count += 1;
    totalFte += e.fte || 0;
    totalCost += e.cost || 0;
    if (e.isIndirect) {
      slot.isIndirect = true;
    } else {
      directCount += 1;
      directCost += e.cost || 0;
      if (e.hasStandard) { slot.mostCount += 1; mostCost += e.cost || 0; }
      else slot.manualCount += 1;
    }
  }
  const areas = [...byKey.values()]
    .filter(a => a.count > 0)
    .sort((a, b) => {
      const am = a.displayMode === 'main' ? 0 : 1;
      const bm = b.displayMode === 'main' ? 0 : 1;
      return am !== bm ? am - bm : (a.sortOrder - b.sortOrder);
    });
  return {
    areas,
    mostBackedPct: directCost > 0 ? (mostCost / directCost) * 100 : null,
    totalFte, totalCost, directCount,
  };
}

// ─── Renderers ────────────────────────────────────────────────────────────

/**
 * The Operational Flow strip: one card per non-empty area, arrows between
 * main-flow areas, MOST-backed pill in the card header. Cards carry
 * data-op-area for ui.js's selection delegation.
 */
export function renderFlowStrip(agg, selectedKey) {
  const { areas, mostBackedPct } = agg;
  if (!areas.length) {
    return '<div class="hub-card cmop-card"><div class="cmop-hd"><h3>Operational Flow</h3></div>'
      + '<div class="cmop-empty">No labor lines yet — add one below, or pull volumes in first. '
      + 'Lines bin into flow areas automatically by activity name.</div></div>';
  }
  const cards = areas.map((a, i) => {
    const sel = a.key === selectedKey;
    const prevMain = i > 0 && areas[i - 1].displayMode === 'main';
    const conn = (a.displayMode === 'main' && prevMain)
      ? '<div class="cmop-conn" aria-hidden="true">→</div>' : '';
    const dot = a.isIndirect ? ''
      : '<span class="cmop-std ' + (a.manualCount === 0 ? 'cmop-std--g' : 'cmop-std--w') + '"'
        + ' title="' + (a.manualCount === 0
          ? 'All ' + a.mostCount + ' line(s) on a MOST standard'
          : a.manualCount + ' of ' + a.count + ' line(s) manual estimate') + '"></span>';
    return conn
      + '<button type="button" class="cmop-area' + (sel ? ' cmop-area--sel' : '') + '"'
      + ' data-op-area="' + escapeAttr(a.key) + '" style="--cmop-accent:' + escapeAttr(a.color) + '"'
      + ' title="' + escapeAttr(a.label + ' — ' + a.count + ' line(s). Click to open; the inspector follows.') + '">'
      + '<span class="cmop-an">' + escapeHtml(a.label) + '</span>'
      + '<span class="cmop-fte">' + fmtFte(a.fte) + ' <small>' + (a.isIndirect ? 'HC' : 'FTE') + '</small></span>'
      + '<span class="cmop-cost">' + fmtMoney(a.cost) + '/yr</span>'
      + dot + '</button>';
  }).join('');
  const pill = mostBackedPct == null ? ''
    : '<span class="cmop-pill cmop-pill--most" title="Share of direct labor cost driven by a MOST engineered standard (cost-weighted)">'
      + 'MOST-backed ' + mostBackedPct.toFixed(0) + '%</span>';
  return '<div class="hub-card cmop-card">'
    + '<div class="cmop-hd"><h3>Operational Flow</h3>'
    + '<span class="cmop-hint">click an area — the inspector follows</span>'
    + '<span class="cmop-hdright">' + pill + '</span></div>'
    + '<div class="cmop-flow">' + cards + '</div></div>';
}

/**
 * Labor-lines table for the selected area (direct areas only — indirect
 * keeps its dense editable table). Rows carry data-labor-select so the
 * existing selection delegation works; the UPH cell is a live input on
 * the existing data-array commit machinery (edit → model → recompute →
 * rail). headerActions: HTML injected into the card header (ui.js passes
 * the existing + Add / PF&D buttons).
 */
export function renderLinesTable(entries, selectedIdx, opts = {}) {
  const areaLabel = opts.areaLabel || 'Area';
  const rows = (entries || []).map(e => {
    const sel = e.idx === selectedIdx;
    const std = e.mostLabel
      ? '<span class="cmop-pill cmop-pill--most">' + escapeHtml(e.mostLabel) + '</span>'
      : '<span class="cmop-pill cmop-pill--manual" title="No MOST standard — UPH is a manual estimate">Manual est.</span>';
    return '<tr class="' + (sel ? 'cmop-row--sel' : '') + '" data-labor-select="' + escapeAttr(String(e.idx)) + '" title="Click to drill in">'
      + '<td><b>' + escapeHtml(e.name || '(unnamed activity)') + '</b></td>'
      + '<td>' + std + '</td>'
      + '<td class="hub-num"><input class="hub-input hub-num cmop-uph" type="number" step="1" min="0"'
      + ' value="' + escapeAttr(String(e.uph || 0)) + '"'
      + ' data-array="laborLines" data-idx="' + escapeAttr(String(e.idx)) + '" data-field="base_uph" data-type="number" data-field-commit="change"'
      + ' title="Base UPH — edit and watch the rail" /></td>'
      + '<td class="hub-num">' + fmtCount(e.volume) + '</td>'
      + '<td class="hub-num">' + fmtFte(e.fte) + '</td>'
      + '<td class="hub-num">' + fmtMoney(e.cost) + '</td></tr>';
  }).join('');
  const totFte = (entries || []).reduce((s, e) => s + (e.fte || 0), 0);
  const totCost = (entries || []).reduce((s, e) => s + (e.cost || 0), 0);
  const body = rows || '<tr><td colspan="6" class="cmop-empty">No lines in this area yet. '
    + 'Click <b>+ Line</b> to add one — it lands here when its activity name matches this area.</td></tr>';
  return '<div class="hub-card cmop-card">'
    + '<div class="cmop-hd"><h3>' + escapeHtml(areaLabel) + ' — labor lines</h3>'
    + '<span class="cmop-hint">edit UPH · watch the rail</span>'
    + '<span class="cmop-hdright">' + (opts.headerActions || '') + '</span></div>'
    + '<table class="cmop-lines"><thead><tr>'
    + '<th>Line</th><th>Standard</th><th class="hub-num">UPH</th>'
    + '<th class="hub-num">Volume</th><th class="hub-num">FTE</th><th class="hub-num">$/yr</th>'
    + '</tr></thead><tbody>' + body + '</tbody>'
    + (rows ? '<tfoot><tr><td colspan="4">Total — ' + escapeHtml(areaLabel) + '</td>'
      + '<td class="hub-num">' + fmtFte(totFte) + '</td>'
      + '<td class="hub-num">' + fmtMoney(totCost) + '</td></tr></tfoot>' : '')
    + '</table></div>';
}

/**
 * 2026-12-08 — Flow & Labor merge: ONE table of every direct line, grouped
 * by flow area (area header row + subtotal), in flow order. Rows carry
 * data-op-line="direct:<idx>" so ui.js opens the shared line editor. The
 * UPH cell stays a live input on the data-array commit path. Indirect is
 * rendered by ui.js's own editable table under this one.
 */
export function renderAllLinesTable(agg, entries, opts = {}) {
  const sel = opts.selected || null; // { kind, idx }
  const direct = (entries || []).filter(e => !e.isIndirect);
  const groups = (agg.areas || []).filter(a => !a.isIndirect)
    .map(a => ({ area: a, rows: direct.filter(e => e.areaKey === a.key) }))
    .filter(g => g.rows.length);
  const body = groups.map(g => {
    const hd = '<tr class="cmop-grp"><td colspan="6" style="--cmop-accent:' + escapeAttr(g.area.color) + '">'
      + '<span class="cmop-grp-dot"></span>' + escapeHtml(g.area.label)
      + '<span class="cmop-grp-tot">' + fmtFte(g.area.fte) + ' FTE · ' + fmtMoney(g.area.cost) + '/yr</span></td></tr>';
    const rows = g.rows.map(e => {
      const isSel = sel && sel.kind === 'direct' && sel.idx === e.idx;
      const std = e.mostLabel
        ? '<span class="cmop-pill cmop-pill--most" title="' + escapeAttr(e.mostLabel) + '">' + escapeHtml(e.mostLabel) + '</span>'
        : '<span class="cmop-pill cmop-pill--manual" title="No MOST standard — UPH is a manual estimate">Manual est.</span>';
      return '<tr class="' + (isSel ? 'cmop-row--sel' : '') + '" data-op-line="direct:' + escapeAttr(String(e.idx)) + '" title="Click to edit this line">'
        + '<td><b>' + escapeHtml(e.name || '(unnamed activity)') + '</b></td>'
        + '<td>' + std + '</td>'
        + '<td class="hub-num">' + fmtCount(e.volume) + volTag(e.volTag) + '</td>'
        + '<td class="hub-num"><input class="hub-input hub-num cmop-uph" type="number" step="1" min="0"'
        + ' value="' + escapeAttr(String(e.uph || 0)) + '"'
        + ' data-array="laborLines" data-idx="' + escapeAttr(String(e.idx)) + '" data-field="base_uph" data-type="number" data-field-commit="change"'
        + ' title="Base UPH — edit and watch the P&L" /></td>'
        + '<td class="hub-num">' + fmtFte(e.fte) + '</td>'
        + '<td class="hub-num">' + fmtMoney(e.cost) + '</td></tr>';
    }).join('');
    return hd + rows;
  }).join('');
  const totFte = direct.reduce((s, e) => s + (e.fte || 0), 0);
  const totCost = direct.reduce((s, e) => s + (e.cost || 0), 0);
  return '<div class="hub-card cmop-card">'
    + '<div class="cmop-hd"><h3>' + escapeHtml(opts.title || 'Direct labor') + '</h3>'
    + '<span class="cmop-hint">' + escapeHtml(opts.hint || 'click a line to edit · UPH edits live') + '</span>'
    + '<span class="cmop-hdright">' + (opts.headerActions || '') + '</span></div>'
    + '<table class="cmop-lines"><thead><tr>'
    + '<th>Activity</th><th>Standard</th><th class="hub-num">Volume</th><th class="hub-num">UPH</th>'
    + '<th class="hub-num">FTE</th><th class="hub-num">$/yr</th>'
    + '</tr></thead><tbody>'
    + (body || '<tr><td colspan="6" class="cmop-empty">No direct labor lines yet — click <b>+ Line</b>.</td></tr>')
    + '</tbody>'
    + (body ? '<tfoot><tr><td colspan="4">Total direct</td><td class="hub-num">' + fmtFte(totFte) + '</td>'
      + '<td class="hub-num">' + fmtMoney(totCost) + '</td></tr></tfoot>' : '')
    + '</table></div>';
}

/**
 * 2026-12-08 (Brock, Operation review) — four-page layout: a static flow
 * band (area → area, FTE, $/yr, share of labor) replaces the card map as
 * the page's story; the table below is the working surface. Not
 * clickable on purpose — nothing here pretends to be a control.
 */
export function renderFlowBand(agg, opts = {}) {
  const areas = (agg && agg.areas) || [];
  if (!areas.length) return '';
  const total = areas.reduce((s, a) => s + (a.cost || 0), 0) || 1;
  const main = areas.filter(a => !a.isIndirect && a.displayMode === 'main');
  const side = areas.filter(a => !(!a.isIndirect && a.displayMode === 'main'));
  // 2026-12-08 canvas: optional equipment per area (opts.equip[key] =
  // {units, cost, items}) and a Site column (opts.site = {overhead,
  // startup, equip}). Cards are links: area → its labor, Site → support.
  const eq = opts.equip || null;
  const site = opts.site || null;
  const eqLine = (e, label) => e && e.cost > 0
    ? '<span class="cmop-fb-x" title="' + escapeAttr((e.items || []).join(', ')) + '"><i>' + label + '</i>' + (e.units ? e.units + ' MHE · ' : '') + fmtMoney(e.cost) + '</span>' : '';
  const block = (a) => {
    const isSite = a.isIndirect && site;
    const key = a.key || '';
    return '<div class="cmop-fb-a' + (eq ? ' cmop-fb-a--canvas' : '') + '" style="--cmop-accent:' + escapeAttr(a.color) + '">'
      + '<span class="cmop-fb-l">' + escapeHtml(a.isIndirect ? (site ? 'Site' : 'Support') : a.label) + '</span>'
      + '<span class="cmop-fb-v">' + fmtFte(a.fte) + ' <small>' + (a.isIndirect ? 'people' : 'FTE') + '</small></span>'
      + '<span class="cmop-fb-s">' + fmtMoney(a.cost) + '/yr labor · ' + Math.round((a.cost || 0) / total * 100) + '%</span>'
      + (eq && !a.isIndirect ? (eqLine(eq[key], 'Equipment') || '<span class="cmop-fb-x cmop-fb-x--none"><i>Equipment</i>none</span>') : '')
      + (isSite ? eqLine(site.equip, 'Site kit') + (site.overhead ? '<span class="cmop-fb-x" data-tc-section="overhead" title="Open site overhead"><i>Overhead</i>' + fmtMoney(site.overhead) + '</span>' : '')
        + (site.startup ? '<span class="cmop-fb-x" data-tc-section="startup" title="Open start-up costs"><i>Start-up</i>' + fmtMoney(site.startup) + '/yr</span>' : '') : '')
      + '</div>';
  };
  const arrow = '<div class="cmop-fb-ar" aria-hidden="true">→</div>';
  return '<div class="cmop-fb" role="img" aria-label="Operation flow with staff and cost by area">'
    + main.map(block).join(arrow)
    + (side.length ? '<div class="cmop-fb-sep" aria-hidden="true"></div>' + side.map(block).join('') : '')
    + '</div>'
    + (opts.note ? '<div class="cmop-fb-note">' + escapeHtml(opts.note) + '</div>' : '');
}

/**
 * Indirect staff in the same shape as the direct table: Role · People ·
 * Basis · $/yr. Pay, pricing bucket and peak staffing live in the side
 * editor (row click → data-op-line="indirect:i").
 * rows = [{ idx, name, hc, basis, cost }]
 */
export function renderIndirectTable(rows, opts = {}) {
  const sel = opts.selected || null;
  const list = rows || [];
  const totHc = list.reduce((s, r) => s + (Number(r.hc) || 0), 0);
  const totCost = list.reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const body = list.map(r => {
    const isSel = sel && sel.kind === 'indirect' && sel.idx === r.idx;
    return '<tr class="' + (isSel ? 'cmop-row--sel' : '') + '" data-op-line="indirect:' + escapeAttr(String(r.idx)) + '" title="Click to edit this role">'
      + '<td><b>' + escapeHtml(r.name || '(unnamed role)') + '</b></td>'
      + '<td class="cmop-basis">' + escapeHtml(r.basis || 'set by designer') + '</td>'
      + '<td class="hub-num">' + (Number.isInteger(Number(r.hc)) ? String(r.hc) : fmtFte(r.hc)) + '</td>'
      + '<td class="hub-num">' + fmtMoney(r.cost) + '</td></tr>';
  }).join('');
  return '<div class="hub-card cmop-card">'
    + '<div class="cmop-hd"><h3>Support &amp; management</h3>'
    + '<span class="cmop-hint">click a role to edit pay, bucket or peak staffing</span>'
    + '<span class="cmop-hdright">' + (opts.headerActions || '') + '</span></div>'
    + '<table class="cmop-lines"><thead><tr><th>Role</th><th>Sized by</th><th class="hub-num">People</th><th class="hub-num">$/yr</th></tr></thead><tbody>'
    + (body || '<tr><td colspan="4" class="cmop-empty">No support roles yet.</td></tr>')
    + '</tbody>'
    + (body ? '<tfoot><tr><td colspan="2">Total support &amp; management</td><td class="hub-num">' + (Number.isInteger(totHc) ? String(totHc) : fmtFte(totHc)) + '</td><td class="hub-num">' + fmtMoney(totCost) + '</td></tr></tfoot>' : '')
    + '</table></div>';
}

/**
 * 2026-12-08 driver register (behind the drivers preview switch): the
 * volume cell says where the number comes from. tag = { kind:
 * 'driver'|'override'|'stale'|'unlinked', label, title }.
 */
function volTag(tag) {
  if (!tag) return '';
  return '<span class="cmop-vt-tag cmop-vt-tag--' + escapeAttr(tag.kind) + '" title="' + escapeAttr(tag.title || '') + '">'
    + escapeHtml(tag.label || tag.kind) + '</span>';
}

/** Map / Table toggle + MOST pill for the merged Flow & Labor page header. */
export function renderViewToggle(view, mostBackedPct) {
  const b = (v, label) => '<button type="button" class="cmop-vt' + (view === v ? ' cmop-vt--on' : '') + '" data-op-view="' + v + '"'
    + (view === v ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + label + '</button>';
  const pill = mostBackedPct == null ? ''
    : '<span class="cmop-pill cmop-pill--most" title="Share of direct labor cost driven by a MOST engineered standard (cost-weighted)">'
      + 'MOST-backed ' + mostBackedPct.toFixed(0) + '%</span>';
  return '<div class="cmop-vtwrap" role="group" aria-label="View">' + b('map', 'Map') + b('table', 'Table') + '</div>' + pill;
}

/** Scoped styles for the Operation face (.cmop-*). */
export function operationStyles() {
  return '<style>' +
  '.cmop-card{margin-bottom:14px;}' +
  '.cmop-hd{display:flex;align-items:center;gap:8px;padding:11px 15px;border-bottom:1px solid var(--ies-gray-100,#f5f5f4);}' +
  '.cmop-hd h3{font-size:12.5px;font-weight:600;margin:0;}' +
  '.cmop-hint{color:var(--ies-gray-400,#a8a29e);font-size:11px;}' +
  '.cmop-hdright{margin-left:auto;display:flex;gap:6px;align-items:center;}' +
  '.cmop-flow{display:flex;align-items:stretch;overflow-x:auto;padding:13px 15px;gap:0;}' +
  '.cmop-area{min-width:118px;border:1.5px solid var(--ies-gray-200,#e7e5e4);border-radius:10px;padding:8px 11px;background:var(--ies-gray-50,#fafaf9);position:relative;cursor:pointer;text-align:left;flex:none;border-top:3px solid var(--cmop-accent,#64748B);}' +
  '.cmop-area:hover{border-color:var(--ies-orange,#ff3a00);background:var(--c-brand-soft,#fff1ec);}' +
  '.cmop-area--sel{border-color:var(--ies-orange,#ff3a00);background:var(--c-brand-soft,#fff1ec);box-shadow:0 0 0 3px rgba(255,58,0,.1);}' +
  '.cmop-an{display:block;font-size:11px;font-weight:700;color:var(--ies-gray-800,#292524);}' +
  '.cmop-fte{display:block;font-family:var(--font-display,Georgia,serif);font-size:16px;font-weight:700;margin:1px 0;color:var(--ies-gray-900,#1c1917);}' +
  '.cmop-fte small{font-family:inherit;font-size:9px;font-weight:600;color:var(--ies-gray-400,#a8a29e);}' +
  '.cmop-cost{display:block;font-size:10px;color:var(--ies-gray-600,#57534e);font-variant-numeric:tabular-nums;}' +
  '.cmop-std{position:absolute;bottom:8px;right:8px;width:6px;height:6px;border-radius:50%;}' +
  '.cmop-std--g{background:var(--c-success-ink,#15803d);}' +
  '.cmop-std--w{background:var(--c-warn-ink,#b45309);}' +
  '.cmop-conn{display:grid;place-items:center;color:var(--ies-gray-300,#d6d3d1);padding:0 4px;font-size:13px;flex:none;}' +
  '.cmop-pill{font-size:10px;font-weight:600;border-radius:999px;padding:2px 8px;white-space:nowrap;}' +
  '.cmop-pill--most{background:var(--c-info-soft,#eff6ff);color:var(--c-info-ink,#1d4ed8);}' +
  '.cmop-pill--manual{background:var(--c-warn-soft,#fffbeb);color:var(--c-warn-ink,#b45309);}' +
  '.cmop-lines{width:100%;border-collapse:collapse;font-size:12.5px;}' +
  '.cmop-lines th{text-align:left;font-size:10px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--ies-gray-400,#a8a29e);padding:6px 12px;border-bottom:1px solid var(--ies-gray-200,#e7e5e4);}' +
  '.cmop-lines th.hub-num{text-align:right;}' +
  '.cmop-lines td{padding:7.5px 12px;border-bottom:1px solid var(--ies-gray-100,#f5f5f4);font-variant-numeric:tabular-nums;}' +
  '.cmop-lines td.hub-num{text-align:right;}' +
  '.cmop-lines tbody tr{cursor:pointer;}' +
  '.cmop-lines tbody tr:hover td{background:var(--ies-gray-50,#fafaf9);}' +
  '.cmop-lines tr.cmop-row--sel td{background:var(--c-brand-soft,#fff1ec);}' +
  '.cmop-lines tfoot td{font-weight:700;border-bottom:none;border-top:1px solid var(--ies-gray-200,#e7e5e4);}' +
  '.cmop-uph{width:64px;text-align:right;font-weight:600;}' +
  '.cmop-empty{padding:18px 15px;color:var(--ies-gray-400,#a8a29e);font-size:12px;}' +
  '.cmop-drill{margin-bottom:14px;grid-template-columns:1fr;}' + /* lone detail pane: kill the 300px master column; keeping .hub-master-detail preserves the :has() wide-layout opt-out */
  '.cmop-drill .hub-master-detail__detail{width:100%;max-width:none;}' +
  /* 2026-12-08 Flow & Labor merge */
  '.cmop-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;}' +
  '.cmop-top .cmop-actions{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;align-items:center;}' +
  '.cmop-vtwrap{display:inline-flex;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:8px;overflow:hidden;}' +
  '.cmop-vt{border:0;background:#fff;padding:5px 14px;font:inherit;font-size:12px;font-weight:600;color:var(--ies-gray-600,#57534e);cursor:pointer;}' +
  '.cmop-vt+.cmop-vt{border-left:1px solid var(--ies-gray-200,#e7e5e4);}' +
  '.cmop-vt--on{background:var(--ies-gray-900,#1c1917);color:#fff;}' +
  '.cmop-grp td{background:var(--ies-gray-50,#fafaf9);font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ies-gray-700,#44403c);cursor:default;}' +
  '.cmop-grp-dot{display:inline-block;width:8px;height:8px;border-radius:2px;background:var(--cmop-accent,#64748B);margin-right:8px;vertical-align:1px;}' +
  '.cmop-grp-tot{float:right;font-weight:600;letter-spacing:0;text-transform:none;color:var(--ies-gray-500,#78716c);}' +
  '.cmop-split{display:block;}' +
  '.cmop-split--open{display:grid;grid-template-columns:minmax(0,1fr) minmax(380px,440px);gap:14px;align-items:start;}' +
  '.cmop-drawer{position:sticky;top:8px;max-height:calc(100vh - 120px);overflow:auto;background:#fff;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:12px;box-shadow:0 8px 24px rgba(28,25,23,.08);}' +
  '.cmop-drawer-hd{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;padding:10px 14px;background:#fff;border-bottom:1px solid var(--ies-gray-100,#f5f5f4);}' +
  '.cmop-drawer-hd h3{margin:0;font-size:13px;font-weight:700;}' +
  '.cmop-drawer-hd .cmop-x{margin-left:auto;border:0;background:none;font-size:20px;line-height:1;cursor:pointer;color:var(--ies-gray-500,#78716c);}' +
  '.cmop-drawer .hub-master-detail{display:block;margin:0;}' +
  '.cmop-drawer .hub-master-detail__detail{width:100%;max-width:none;border:0;box-shadow:none;}' +
  '.cmop-drawer .cmop-ind{padding:12px 14px;display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;}' +
  '.cmop-drawer .cmop-ind .hub-field{margin:0;}' +
  '.cmop-drawer .cmop-ind .cmop-ind-wide{grid-column:1 / -1;}' +
  /* 2026-12-08 flow band + one-line factors (four-page layout) */
  '.cmop-fb{display:flex;align-items:stretch;gap:0;background:#fff;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:12px;padding:10px 12px;margin-bottom:6px;overflow-x:auto;}' +
  '.cmop-fb-a{flex:1 1 0;min-width:104px;display:flex;flex-direction:column;gap:1px;padding:4px 10px;border-left:3px solid var(--cmop-accent,#64748B);}' +
  '.cmop-fb-l{font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
  '.cmop-fb-v{font-size:18px;font-weight:700;color:var(--ies-gray-900,#171717);font-variant-numeric:tabular-nums;line-height:1.25;}' +
  '.cmop-fb-v small{font-size:10.5px;font-weight:600;color:var(--ies-gray-400,#a3a3a3);}' +
  '.cmop-fb-s{font-size:11.5px;color:var(--ies-gray-500,#737373);font-variant-numeric:tabular-nums;white-space:nowrap;}' +
  '.cmop-fb-x{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:8px;row-gap:0;font-size:11.5px;color:var(--ies-gray-700,#404040);font-variant-numeric:tabular-nums;white-space:nowrap;border-top:1px dashed var(--ies-gray-200,#e5e5e5);padding-top:4px;margin-top:4px;}' +
  '.cmop-fb-x i{font-style:normal;color:var(--ies-gray-500,#737373);}' +
  '.cmop-fb-x[data-tc-section]{cursor:pointer;}.cmop-fb-x[data-tc-section]:hover{color:var(--ies-orange,#ea580c);}' +
  '.cmop-fb-x--none{color:var(--ies-gray-400,#a3a3a3);}' +
  '.cmop-fb-x + .cmop-fb-x{border-top:0;margin-top:0;padding-top:1px;}' +
  '.cmop-fb-ar{display:grid;place-items:center;color:var(--ies-gray-300,#d4d4d4);padding:0 2px;font-size:14px;flex:none;}' +
  '.cmop-fb-sep{width:1px;background:var(--ies-gray-200,#e7e5e4);margin:0 10px;flex:none;}' +
  '.cmop-fb-note{font-size:11.5px;color:var(--ies-gray-500,#737373);margin:0 2px 12px;}' +
  '.cmop-basis{color:var(--ies-gray-500,#737373);font-size:12px;}' +
  '.cmop-vt-tag{display:block;margin-top:2px;font-size:10px;font-weight:600;white-space:nowrap;text-align:right;}' +
  '.cmop-vt-tag--driver{color:#15803d;}' +
  '.cmop-vt-tag--override{color:#b45309;}' +
  '.cmop-vt-tag--stale{color:#b91c1c;}' +
  '.cmop-vt-tag--unlinked{color:var(--ies-gray-400,#a3a3a3);}' +
  '.cmop-factors{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;color:var(--ies-gray-600,#525252);margin:0 2px 10px;}' +
  '.cmop-factors b{color:var(--ies-gray-900,#171717);font-weight:600;}' +
  '.cmop-factors .cmop-dot{color:var(--ies-gray-300,#d4d4d4);}' +
  '.cmop-link{background:none;border:0;padding:0;font:inherit;font-size:12px;font-weight:600;color:var(--c-info-ink,#1d4ed8);cursor:pointer;}' +
  '.cmop-link:hover{text-decoration:underline;}' +
  '.cmop-more{position:relative;}' +
  '.cmop-more>summary{list-style:none;cursor:pointer;}' +
  '.cmop-more>summary::-webkit-details-marker{display:none;}' +
  '.cmop-more-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:5;min-width:240px;background:#fff;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:10px;box-shadow:0 8px 24px rgba(28,25,23,.1);padding:6px;display:flex;flex-direction:column;}' +
  '.cmop-more-menu button{all:unset;cursor:pointer;padding:7px 10px;border-radius:6px;font-size:12.5px;color:var(--ies-gray-800,#292524);}' +
  '.cmop-more-menu button:hover{background:var(--ies-gray-50,#fafaf9);}' +
  '.cmop-more-menu small{display:block;font-size:11px;color:var(--ies-gray-500,#737373);}' +
  '.cmop-main{min-width:0;}' +
  '.cmop-main > .hub-card, .cmop-main > div > .hub-card{overflow-x:auto;}' +
  '.cmop-main .cmop-lines{min-width:620px;}' +
  '.cmop-main .cmop-lines td:first-child{white-space:nowrap;}' +
  /* 2026-12-09 demo-eve: long MOST labels ellipsize (full label on hover) so FTE + $/yr stay in view at 1400px with the P&L rail open */
  '.cmop-main .cmop-lines .cmop-pill--most{display:inline-block;max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle;}' +
  '.cmop-main .ofp-canvas-card{overflow-x:auto;}' +
  '.cmop-main .ofp-row--main > .ofp-area{min-width:210px;}' + /* columns keep a readable width; the canvas scrolls sideways when the editor is open */
  '</style>';
}
