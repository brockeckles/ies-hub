/**
 * IES Hub — COST v2 (beta) navigation layer.
 *
 * 2026-12-08 (Brock): an alternative front end that sits alongside COST.
 * Same engine, same saved models, same section renderers — only the way the
 * tool is organized changes. Four pages in the order a designer works
 * (Brief → Operation → Price → Review) replace the five stations, the 21
 * section pills and the Essentials/Engineering depth toggle. Each page has a
 * home section plus summary cards that open the detail sections; a detail
 * section shows a breadcrumb back to its page instead of sub-tabs.
 *
 * Pure: no DOM, no state. ui.js passes values bags in and gets HTML out;
 * shell-d.js delegates its spine + sub-nav here when opts.v2 is on. The only
 * side effect is the per-browser on/off preference (localStorage, guarded).
 *
 * @module tools/cost-model/shell-v2
 */

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The four pages. `home` = the section the page opens on; `sections` = every
 *  section that belongs to the page (detail views breadcrumb back to it). */
export const V2_PAGES = [
  { key: 'brief',     num: 1, name: 'Brief',     home: 'setup',
    blurb: 'The deal in a few facts. Everything else starts from house standards.',
    sections: ['setup', 'volumes', 'orderProfile', 'financial', 'linked'] },
  { key: 'operation', num: 2, name: 'Operation', home: 'labor',
    blurb: 'How the site runs: the flow, the people, the building and the kit.',
    sections: ['labor', 'flow', 'facility', 'shifts', 'shiftPlanning', 'equipment', 'vas', 'overhead', 'startup', 'implementation'] },
  { key: 'price',     num: 3, name: 'Price',     home: 'pricing',
    blurb: 'What we charge, and the margin it earns.',
    sections: ['pricing', 'pricingBuckets'] },
  { key: 'review',    num: 4, name: 'Review',    home: 'summary',
    blurb: 'Is it right? Checks, the five-year P&L, scenarios and what differs from standard.',
    sections: ['summary', 'timeline', 'whatif', 'scenarios', 'assumptions'] },
];

/** Friendly names for detail views (breadcrumb + card titles). */
export const V2_SECTION_NAMES = {
  setup: 'Brief', volumes: 'Volumes', orderProfile: 'Volumes', financial: 'Commercial terms', linked: 'Linked designs',
  labor: 'Flow & labor', flow: 'Flow & labor', facility: 'Building', shifts: 'Workforce',
  shiftPlanning: 'Shift plan', equipment: 'Equipment', vas: 'Value-added services', overhead: 'Site overhead',
  startup: 'Start-up costs', implementation: 'Go-live & ramp',
  pricing: 'Rate card', pricingBuckets: 'Bucket structure',
  summary: 'Review', timeline: 'Five-year cash flow', whatif: 'What-if', scenarios: 'Scenarios', assumptions: 'Assumptions',
};

/** @returns the page a section belongs to (Brief when unknown). */
export function pageForSection(key) {
  return V2_PAGES.find(p => p.sections.includes(key)) || V2_PAGES[0];
}

const PREF_KEY = 'ies.cm.v2';
/** Per-browser preference — v2 is opt-in. Never throws. */
export function getV2Pref() {
  try { return globalThis.localStorage?.getItem(PREF_KEY) === '1'; } catch (_) { return false; }
}
export function setV2Pref(on) {
  try { globalThis.localStorage?.setItem(PREF_KEY, on ? '1' : '0'); } catch (_) { /* private mode */ }
  return !!on;
}

/** Top-bar switch between COST and COST v2. */
export function renderV2Toggle(on) {
  return '<button type="button" class="cmv2-switch' + (on ? ' cmv2-switch--on' : '') + '" data-cm-v2toggle'
    + ' title="' + (on ? 'Back to the full COST layout' : 'Try COST v2: four pages, same model and numbers') + '">'
    + '<span class="cmv2-switch__dot"></span>' + (on ? 'v2 beta · on' : 'Try v2') + '</button>';
}

/**
 * Spine: four pages. opts.v2Subs = { brief, operation, price, review } one-line
 * summaries; opts.chrome.activeSection picks the active page. A page click
 * goes to its home section (data-tc-section, the shared nav contract).
 */
export function renderV2Spine(opts) {
  const active = pageForSection(opts.chrome.activeSection);
  const subs = opts.v2Subs || {};
  const rows = V2_PAGES.map(p => {
    const on = p.key === active.key;
    const sub = subs[p.key] || '';
    return '<button class="cmd-station cmv2-page' + (on ? ' cmd-station--on' : '') + '" data-tc-section="' + esc(p.home) + '" title="' + esc(p.name) + '">'
      + '<span class="cmv2-num">' + p.num + '</span>'
      + '<span class="cmd-stmeta"><span class="cmd-stname">' + esc(p.name) + '</span>'
      + (sub ? '<span class="cmd-stsub">' + esc(sub) + '</span>' : '') + '</span></button>';
  }).join('');
  const label = '<div class="cmd-label"><span class="cmd-label__txt">COST v2 · BETA</span>'
    + '<button type="button" class="cmd-spinetgl" data-cmd-spinetoggle title="Collapse / expand the page list">'
    + '<span class="cmd-tgl--open">«</span><span class="cmd-tgl--min">»</span></button></div>';
  const note = '<div class="cmv2-note">Same model, same numbers as COST. Switch back any time from the top bar.</div>';
  return label + rows + note;
}

/**
 * Sub-nav replacement: on a page's home section, the page title + one line;
 * on a detail section, a breadcrumb back to the page.
 */
export function renderV2Header(opts) {
  const key = opts.chrome.activeSection;
  const page = pageForSection(key);
  if (key === page.home) {
    return '<div class="cmv2-head"><span class="cmv2-head__t">' + esc(page.name) + '</span>'
      + '<span class="cmv2-head__b">' + esc(page.blurb) + '</span></div>';
  }
  return '<div class="cmv2-head">'
    + '<button type="button" class="cmv2-back" data-tc-section="' + esc(page.home) + '">← ' + esc(page.name) + '</button>'
    + '<span class="cmv2-head__sep">/</span>'
    + '<span class="cmv2-head__t">' + esc(V2_SECTION_NAMES[key] || key) + '</span></div>';
}

/**
 * Summary cards at the top of a page's home section. cards = [{ section,
 * title, value, sub, tone? }] — each opens its detail section. tone:
 * 'linked' | 'estimate' | 'standard' | 'changed' adds a small status tag.
 */
export function renderV2Cards(cards, title) {
  const list = (cards || []).filter(Boolean);
  if (!list.length) return '';
  const TONE = { linked: 'linked', estimate: 'estimate', standard: 'house standard', changed: 'changed' };
  return '<div class="cmv2-cards-wrap">'
    + (title ? '<div class="cmv2-cards-title">' + esc(title) + '</div>' : '')
    + '<div class="cmv2-cards">' + list.map(c =>
      '<button type="button" class="cmv2-card" data-tc-section="' + esc(c.section) + '" title="Open ' + esc(c.title) + '">'
      + '<span class="cmv2-card__top"><span class="cmv2-card__t">' + esc(c.title) + '</span>'
      + (c.tone && TONE[c.tone] ? '<span class="cmv2-tag cmv2-tag--' + esc(c.tone) + '">' + esc(TONE[c.tone]) + '</span>' : '')
      + '</span>'
      + '<span class="cmv2-card__v">' + esc(c.value) + '</span>'
      + (c.sub ? '<span class="cmv2-card__s">' + esc(c.sub) + '</span>' : '')
      + '<span class="cmv2-card__go">Open →</span>'
      + '</button>').join('')
    + '</div></div>';
}

/**
 * Brief: the "answer first" panel. bag = { lines: { indirect, equipment,
 * overhead, startup } line counts, empty: bool }. The button rides the
 * section's data-action delegation (ui.js handleAction 'v2-build-standards').
 */
export function renderV2Standards(bag) {
  const L = (bag && bag.lines) || {};
  const empty = !!(bag && bag.empty);
  const n = (k) => Number(L[k]) || 0;
  return '<div class="cmv2-std">'
    + '<div class="cmv2-std__txt"><div class="cmv2-std__t">' + (empty ? 'Build the rest from house standards' : 'Built from house standards') + '</div>'
    + '<div class="cmv2-std__s">' + (empty
      ? 'One click sizes indirect staff, equipment, site overhead and start-up for these facts. Direct labor comes from the flow on the Operation page.'
      : 'Indirect staff ' + n('indirect') + ' roles · equipment ' + n('equipment') + ' lines · overhead ' + n('overhead') + ' lines · start-up ' + n('startup') + ' items. Rebuilding replaces them, including your edits.')
    + '</div></div>'
    + '<button type="button" class="cmv2-std__btn' + (empty ? ' cmv2-std__btn--go' : '') + '" data-action="v2-build-standards">'
    + (empty ? 'Build from house standards' : '↻ Rebuild from standards') + '</button></div>';
}

/**
 * Review: what differs from house standard. rows = [{ area, deal, standard,
 * section }] — each row links to the section where it was changed.
 */
export function renderV2Deviations(rows) {
  const list = (rows || []).filter(Boolean);
  const head = '<div class="cmv2-dev__hd"><span class="cmv2-dev__t">What differs from house standard</span>'
    + '<span class="cmv2-dev__n">' + (list.length ? list.length + ' difference' + (list.length === 1 ? '' : 's') : 'none') + '</span></div>';
  if (!list.length) {
    return '<div class="cmv2-dev">' + head + '<div class="cmv2-dev__empty">This model matches house standards everywhere it can be compared.</div></div>';
  }
  return '<div class="cmv2-dev">' + head
    + '<table class="cmv2-dev__tbl"><thead><tr><th>Area</th><th>This deal</th><th>House standard</th><th></th></tr></thead><tbody>'
    + list.map(r => '<tr><td class="cmv2-dev__area">' + esc(r.area) + '</td><td class="cmv2-dev__deal">' + esc(r.deal) + '</td>'
      + '<td class="cmv2-dev__std">' + esc(r.standard) + '</td>'
      + '<td class="cmv2-dev__go"><button type="button" class="cmv2-dev__link" data-tc-section="' + esc(r.section) + '">Open →</button></td></tr>').join('')
    + '</tbody></table></div>';
}

/**
 * Detail view header in v2: this deal's lines vs what house standards would
 * build, showing ONLY the differences. bag = { title, unit, rows: [{ name,
 * deal, standard, status: 'changed'|'added'|'removed' }], sameCount,
 * dealTotal, stdTotal, editorOpen, lineCount }. The full line editor sits
 * behind the toggle (data-v2-editor), so the page leads with what matters.
 */
export function renderV2DiffCard(bag) {
  const b = bag || {};
  const rows = (b.rows || []).filter(Boolean);
  const TAG = { changed: 'changed', added: 'added for this deal', removed: 'in standard, not here' };
  const head = '<div class="cmv2-diff__hd"><div><div class="cmv2-diff__t">' + esc(b.title || 'Lines') + ' vs house standard</div>'
    + '<div class="cmv2-diff__s">This deal <b>' + esc(b.dealTotal) + '</b> · standard <b>' + esc(b.stdTotal) + '</b>'
    + (b.sameCount ? ' · ' + b.sameCount + ' cost group' + (b.sameCount === 1 ? '' : 's') + ' match standard' : '') + '</div></div>'
    + '<button type="button" class="cmv2-diff__edit" data-v2-editor>' + (b.editorOpen ? 'Hide line editor' : 'Edit all ' + (Number(b.lineCount) || 0) + ' lines') + '</button></div>';
  const body = rows.length
    ? '<table class="cmv2-dev__tbl"><thead><tr><th>Cost group</th><th>This deal</th><th>House standard</th><th></th></tr></thead><tbody>'
      + rows.map(r => '<tr><td class="cmv2-dev__area">' + esc(r.name) + '</td>'
        + '<td class="cmv2-dev__deal">' + esc(r.deal) + '</td><td class="cmv2-dev__std">' + esc(r.standard) + '</td>'
        + '<td><span class="cmv2-tag cmv2-tag--' + (r.status === 'removed' ? 'standard' : 'changed') + '">' + esc(TAG[r.status] || r.status) + '</span></td></tr>').join('')
      + '</tbody></table>'
    : '<div class="cmv2-dev__empty">Every cost group matches house standard.</div>';
  return '<div class="cmv2-dev cmv2-diff">' + head + body + '</div>';
}

/** Scoped styles (.cmv2-*). Rides the D-shell tokens. */
export function v2Styles() {
  return '<style id="cmv2-styles">'
  + '.cmv2-switch{display:inline-flex;align-items:center;gap:6px;margin-left:10px;padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:transparent;color:#d4d4d4;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;}'
  + '.cmv2-switch:hover{border-color:#ff3a00;color:#fff;}'
  + '.cmv2-switch__dot{width:7px;height:7px;border-radius:50%;background:#737373;}'
  + '.cmv2-switch--on{background:#ff3a00;border-color:#ff3a00;color:#fff;}'
  + '.cmv2-switch--on .cmv2-switch__dot{background:#fff;}'
  + '.cmv2-page .cmv2-num{flex-shrink:0;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:700;background:var(--ies-gray-100,#f5f5f5);color:var(--ies-gray-700,#404040);}'
  + '.cmv2-page.cmd-station--on .cmv2-num{background:#ff3a00;color:#fff;}'
  + '.cmv2-note{margin:14px 12px 0;font-size:11px;line-height:1.4;color:var(--ies-gray-500,#737373);}'
  + '.cmd-app--spinemin .cmv2-note{display:none;}'
  + '.cmv2-head{display:flex;align-items:baseline;gap:10px;min-width:0;padding:2px 2px;}'
  + '.cmv2-head__t{font-size:16px;font-weight:700;color:var(--ies-gray-900,#171717);white-space:nowrap;}'
  + '.cmv2-head__b{font-size:12.5px;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
  + '.cmv2-head__sep{color:var(--ies-gray-300,#d4d4d4);}'
  + '.cmv2-back{background:none;border:1px solid var(--ies-gray-200,#e5e5e5);border-radius:999px;padding:3px 11px;font-size:12px;font-weight:600;color:var(--ies-gray-700,#404040);cursor:pointer;}'
  + '.cmv2-back:hover{border-color:#ff3a00;color:#ff3a00;}'
  + '.cmv2-cards-wrap{margin:0 0 16px;}'
  + '.cmv2-cards-title{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ies-gray-500,#737373);margin:0 0 8px 2px;}'
  + '.cmv2-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:10px;}'
  + '.cmv2-card{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:3px;padding:12px 14px;border:1px solid var(--ies-gray-200,#e5e5e5);border-radius:12px;background:#fff;transition:border-color .15s,box-shadow .15s;min-width:0;}'
  + '.cmv2-card:hover,.cmv2-card:focus-visible{border-color:#ff3a00;box-shadow:0 1px 0 rgba(255,58,0,.25);}'
  + '.cmv2-card__top{display:flex;align-items:center;justify-content:space-between;gap:6px;}'
  + '.cmv2-card__t{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
  + '.cmv2-card__v{font-size:19px;font-weight:700;color:var(--ies-gray-900,#171717);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
  + '.cmv2-card__s{font-size:11.5px;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
  + '.cmv2-card__go{margin-top:4px;font-size:11px;font-weight:600;color:var(--ies-gray-400,#a3a3a3);}'
  + '.cmv2-card:hover .cmv2-card__go{color:#ff3a00;}'
  + '.cmv2-tag{flex-shrink:0;font-size:9.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;border-radius:6px;padding:1px 6px;}'
  + '.cmv2-tag--linked{background:#e5f4e4;color:#166534;}'
  + '.cmv2-tag--estimate{background:#f9eeda;color:#92400e;}'
  + '.cmv2-tag--standard{background:var(--ies-gray-100,#f5f5f5);color:var(--ies-gray-600,#525252);}'
  + '.cmv2-tag--changed{background:#fff1ec;color:#c2410c;}'
  + '.cmv2-std{display:flex;align-items:center;gap:16px;justify-content:space-between;margin:0 0 16px;padding:14px 16px;border:1px dashed var(--ies-gray-300,#d4d4d4);border-radius:12px;background:var(--ies-gray-50,#fafafa);}'
  + '.cmv2-std__t{font-size:13.5px;font-weight:700;color:var(--ies-gray-900,#171717);}'
  + '.cmv2-std__s{font-size:12px;color:var(--ies-gray-500,#737373);margin-top:2px;line-height:1.4;}'
  + '.cmv2-std__btn{flex-shrink:0;padding:8px 14px;border-radius:8px;border:1px solid var(--ies-gray-300,#d4d4d4);background:#fff;font-size:12.5px;font-weight:600;color:var(--ies-gray-700,#404040);cursor:pointer;white-space:nowrap;}'
  + '.cmv2-std__btn:hover{border-color:#ff3a00;color:#ff3a00;}'
  + '.cmv2-std__btn--go{background:#ff3a00;border-color:#ff3a00;color:#fff;}'
  + '.cmv2-std__btn--go:hover{color:#fff;filter:brightness(.95);}'
  + '.cmv2-dev{margin:0 0 16px;border:1px solid var(--ies-gray-200,#e5e5e5);border-radius:12px;background:#fff;overflow:hidden;}'
  + '.cmv2-dev__hd{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--ies-gray-100,#f5f5f5);}'
  + '.cmv2-dev__t{font-size:13.5px;font-weight:700;color:var(--ies-gray-900,#171717);}'
  + '.cmv2-dev__n{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#c2410c;background:#fff1ec;border-radius:6px;padding:2px 8px;}'
  + '.cmv2-dev__empty{padding:14px 16px;font-size:12.5px;color:var(--ies-gray-500,#737373);}'
  + '.cmv2-dev__tbl{width:100%;border-collapse:collapse;font-size:12.5px;}'
  + '.cmv2-dev__tbl th{text-align:left;padding:8px 16px;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ies-gray-500,#737373);background:var(--ies-gray-50,#fafafa);}'
  + '.cmv2-dev__tbl td{padding:9px 16px;border-top:1px solid var(--ies-gray-100,#f5f5f5);vertical-align:top;}'
  + '.cmv2-dev__area{font-weight:600;color:var(--ies-gray-900,#171717);}'
  + '.cmv2-dev__deal{color:#c2410c;font-weight:600;font-variant-numeric:tabular-nums;}'
  + '.cmv2-dev__std{color:var(--ies-gray-500,#737373);font-variant-numeric:tabular-nums;}'
  + '.cmv2-dev__go{text-align:right;width:84px;white-space:nowrap;}'
  + '.cmv2-dev__link{background:none;border:none;padding:0;font-size:12px;font-weight:600;color:var(--ies-gray-500,#737373);cursor:pointer;}'
  + '.cmv2-dev__link:hover{color:#ff3a00;}'
  + '.cmv2-diff__hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--ies-gray-100,#f5f5f5);}'
  + '.cmv2-diff__t{font-size:13.5px;font-weight:700;color:var(--ies-gray-900,#171717);}'
  + '.cmv2-diff__s{font-size:12px;color:var(--ies-gray-500,#737373);margin-top:2px;}'
  + '.cmv2-diff__s b{color:var(--ies-gray-800,#262626);font-variant-numeric:tabular-nums;}'
  + '.cmv2-diff__edit{flex-shrink:0;padding:7px 12px;border-radius:8px;border:1px solid var(--ies-gray-300,#d4d4d4);background:#fff;font-size:12px;font-weight:600;color:var(--ies-gray-700,#404040);cursor:pointer;white-space:nowrap;}'
  + '.cmv2-diff__edit:hover{border-color:#ff3a00;color:#ff3a00;}'
  + '</style>';
}
