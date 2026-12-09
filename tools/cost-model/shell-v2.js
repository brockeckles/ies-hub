/**
 * IES Hub — COST v2 (beta) navigation layer.
 *
 * 2026-12-08 (Brock): built as an alternative front end; promoted to the
 * default layout the same day (classic stays behind a footer link).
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

/** The five pages (Volumes became its own page 2026-12-08: it is the root
 *  input — every labor line follows a volume driver). `home` = the section the page opens on; `sections` = every
 *  section that belongs to the page (detail views breadcrumb back to it). */
export const V2_PAGES = [
  { key: 'brief',     num: 1, name: 'Brief',     home: 'setup',
    blurb: 'The deal in a few facts. Everything else starts from house standards.',
    sections: ['setup', 'financial', 'linked'] },
  { key: 'volumes',   num: 2, name: 'Volumes',   home: 'volumes',
    blurb: 'How much flows through the site, by channel. Every labor line follows these drivers.',
    sections: ['volumes', 'orderProfile'] },
  { key: 'operation', num: 3, name: 'Operation', home: 'labor',
    blurb: 'How the site runs: the flow, the people, the building and the kit.',
    sections: ['labor', 'flow', 'facility', 'shifts', 'shiftPlanning', 'equipment', 'vas', 'overhead', 'startup', 'implementation'] },
  { key: 'price',     num: 4, name: 'Price',     home: 'pricing',
    blurb: 'What we charge, and the margin it earns.',
    sections: ['pricing', 'pricingBuckets'] },
  { key: 'review',    num: 5, name: 'Review',    home: 'summary',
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

// 2026-12-08 (Brock): v2 is the DEFAULT layout; the classic station layout
// stays one click away ("Classic layout" in the page list footer) as a
// fallback. New key so earlier opt-in/opt-out flags don't carry over.
const PREF_KEY = 'ies.cm.layout';
/** true = four-page layout (default). Never throws. */
export function getV2Pref() {
  try { return globalThis.localStorage?.getItem(PREF_KEY) !== 'classic'; } catch (_) { return true; }
}
export function setV2Pref(on) {
  try { globalThis.localStorage?.setItem(PREF_KEY, on ? 'v2' : 'classic'); } catch (_) { /* private mode */ }
  return !!on;
}

/** Top-bar switch — only shown in the classic layout, to get back. */
export function renderV2Toggle(on) {
  if (on) return '';
  return '<button type="button" class="cmv2-switch" data-cm-v2toggle title="Back to the four-page layout">'
    + '<span class="cmv2-switch__dot"></span>New layout</button>';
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
  const label = '<div class="cmd-label"><span class="cmd-label__txt">DEAL</span>'
    + '<button type="button" class="cmd-spinetgl" data-cmd-spinetoggle title="Collapse / expand the page list">'
    + '<span class="cmd-tgl--open">«</span><span class="cmd-tgl--min">»</span></button></div>';
  const note = '<div class="cmv2-note"><button type="button" class="cmv2-classic" data-cm-v2toggle title="Same model and numbers in the station layout">Classic layout</button></div>';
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
  // 2026-12-08: a deliberate cross-page jump (e.g. Review's "what differs"
  // Open →) remembers where it came from; the breadcrumb goes back there.
  const ret = opts.v2Return && opts.v2Return !== page.home ? opts.v2Return : null;
  const back = ret
    ? '<button type="button" class="cmv2-back" data-tc-section="' + esc(ret) + '">← Back to ' + esc(pageForSection(ret).name) + '</button>'
      + '<span class="cmv2-head__sep">·</span><span class="cmv2-head__b">' + esc(page.name) + '</span>'
    : '<button type="button" class="cmv2-back" data-tc-section="' + esc(page.home) + '">← ' + esc(page.name) + '</button>';
  return '<div class="cmv2-head">' + back
    + '<span class="cmv2-head__sep">/</span>'
    + '<span class="cmv2-head__t">' + esc(V2_SECTION_NAMES[key] || key) + '</span></div>';
}

/**
 * The summary strip — ONE component for every page's headline figures
 * (2026-12-08, Brock: the card grids were chunky, wrapped to two rows and
 * differed page to page). One row inside one container, equal sections
 * split by hairlines; a whole section is the click target (data-tc-section
 * and/or data-cm-cell ride the shared delegation). Never wraps: up to 7
 * sections share the row.
 *
 * items = [{ section?, cell?, title, value, sub?, tone?, hero?, attrs? }]
 *   tone: 'linked' | 'estimate' | 'standard' | 'changed' → small tag
 *   hero: accent bar on the lead section
 *   attrs: extra pre-escaped attribute string (e.g. data-cm-disclose)
 */
export function renderStrip(items, title) {
  const list = (items || []).filter(Boolean).slice(0, 7);
  if (!list.length) return '';
  const TONE = { linked: 'linked', estimate: 'estimate', standard: 'standard', changed: 'changed' };
  const cell = (c) => {
    const nav = (c.section ? ' data-tc-section="' + esc(c.section) + '"' : '')
      + (c.cell ? ' data-cm-cell="' + esc(c.cell) + '" data-cm-year="1"' : '');
    const tag = c.tone && TONE[c.tone] ? '<span class="cmss-tag cmss-tag--' + esc(c.tone) + '">' + esc(TONE[c.tone]) + '</span>' : '';
    // 2026-12-08: a section with no target renders static — nothing in a
    // strip may look clickable and do nothing.
    // Hover-only sections (attrs such as data-cm-disclose) show a help
    // cursor, not a pointer.
    const live = !!(c.section || c.cell);
    const tagName = live ? 'button' : 'div';
    const kind = live ? '' : (c.attrs ? ' cmss-sec--hover' : ' cmss-sec--static');
    return '<' + tagName + (live ? ' type="button"' : '') + ' class="cmss-sec' + (c.hero ? ' cmss-sec--hero' : '') + kind + '"' + nav + (c.attrs || '')
      + ((live || c.attrs || c.hint) ? ' title="' + esc(c.hint || ('Open ' + c.title)) + '"' : '') + '>'
      + '<span class="cmss-lb"><span class="cmss-lbt">' + esc(c.title) + '</span>' + tag + '</span>'
      + '<span class="cmss-v">' + esc(c.value) + '</span>'
      + (c.sub ? '<span class="cmss-s">' + esc(c.sub) + '</span>' : '')
      + '</' + tagName + '>';
  };
  return '<div class="cmss-wrap">'
    + (title ? '<div class="cmss-title">' + esc(title) + '</div>' : '')
    + '<div class="cmss" style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))">'
    + list.map(cell).join('') + '</div></div>';
}

/** v2 page strips — same component (kept as a named export for ui.js). */
export function renderV2Cards(cards, title) { return renderStrip(cards, title); }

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
    + '<span class="cmv2-dev__n' + (list.length ? '' : ' cmv2-dev__n--ok') + '">' + (list.length ? list.length + ' difference' + (list.length === 1 ? '' : 's') : 'none') + '</span></div>';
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
  const TAG = { changed: 'differs', added: 'added for this deal', removed: 'in standard, not here', same: 'matches' };
  const nDiff = rows.filter(r => r.status !== 'same').length;
  const head = '<div class="cmv2-diff__hd"><div><div class="cmv2-diff__t">' + esc(b.title || 'Lines') + ' by cost group</div>'
    + '<div class="cmv2-diff__s">This deal <b>' + esc(b.dealTotal) + '</b> · house standard <b>' + esc(b.stdTotal) + '</b> · '
    + (nDiff ? nDiff + ' of ' + rows.length + ' group' + (rows.length === 1 ? '' : 's') + ' differ' : 'every group matches the standard') + '</div></div>'
    + '<button type="button" class="cmv2-diff__edit" data-v2-editor>' + (b.editorOpen ? 'Hide line editor' : 'Edit all ' + (Number(b.lineCount) || 0) + ' lines') + '</button></div>';
  const body = rows.length
    ? '<table class="cmv2-dev__tbl"><thead><tr><th>Cost group</th><th>This deal</th><th>House standard</th><th></th></tr></thead><tbody>'
      + rows.map(r => '<tr class="' + (r.status === 'same' ? 'cmv2-diff__same' : 'cmv2-diff__chg') + '"><td class="cmv2-dev__area">' + esc(r.name) + '</td>'
        + '<td class="cmv2-dev__deal">' + esc(r.deal) + '</td><td class="cmv2-dev__std">' + esc(r.standard) + '</td>'
        + '<td>' + (r.status === 'same'
          ? '<span class="cmv2-diff__ok">✓ matches</span>'
          : '<span class="cmv2-tag cmv2-tag--' + (r.status === 'removed' ? 'standard' : 'changed') + '">' + esc(TAG[r.status] || r.status) + '</span>') + '</td></tr>').join('')
      + '</tbody></table>'
    : '<div class="cmv2-dev__empty">No lines yet.</div>';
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
  + '.cmv2-classic{background:none;border:none;padding:0;font-size:11px;color:var(--ies-gray-400,#a3a3a3);cursor:pointer;text-decoration:underline;text-underline-offset:2px;}'
  + '.cmv2-classic:hover{color:var(--ies-gray-600,#525252);}'
  + '.cmv2-head{display:flex;align-items:baseline;gap:10px;min-width:0;padding:2px 2px;}'
  + '.cmv2-head__t{font-size:16px;font-weight:700;color:var(--ies-gray-900,#171717);white-space:nowrap;}'
  + '.cmv2-head__b{font-size:12.5px;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
  + '.cmv2-head__sep{color:var(--ies-gray-300,#d4d4d4);}'
  + '.cmv2-diff__same td{color:var(--ies-gray-600,#525252);}.cmv2-diff__same .cmv2-dev__deal{font-weight:500;}.cmv2-diff__ok{font-size:11px;color:#15803d;font-weight:600;white-space:nowrap;}.cmv2-diff__chg td{background:#fffaf7;}'
  + '.cmv2-back{background:none;border:1px solid var(--ies-gray-200,#e5e5e5);border-radius:999px;padding:3px 11px;font-size:12px;font-weight:600;color:var(--ies-gray-700,#404040);cursor:pointer;}'
  + '.cmv2-back:hover{border-color:#ff3a00;color:#ff3a00;}'
  + '.cmss-wrap{margin:0 0 16px;}'
  + '.cmss-title{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ies-gray-500,#737373);margin:0 0 6px 2px;}'
  + '.cmss{display:grid;border:1px solid var(--ies-gray-200,#e5e5e5);border-radius:12px;background:#fff;overflow:hidden;}'
  + '.cmss-sec{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:1px;padding:10px 14px;min-width:0;border-left:1px solid var(--ies-gray-100,#f0f0f0);transition:background .12s;}'
  + '.cmss-sec:first-child{border-left:none;}'
  + '.cmss-sec--static{cursor:default;}.cmss-sec--static:hover{background:transparent;}.cmss-sec--hover{cursor:help;}'
  + '.cmss-sec:hover,.cmss-sec:focus-visible{background:var(--ies-gray-50,#fafafa);}'
  + '.cmss-sec--hero{box-shadow:inset 3px 0 0 #ff3a00;}'
  + '.cmss-lb{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;column-gap:6px;row-gap:2px;min-width:0;}'
  + '.cmss-lbt{font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
  + '.cmss-v{font-size:18px;font-weight:700;color:var(--ies-gray-900,#171717);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25;}'
  + '.cmss-s{font-size:11.5px;color:var(--ies-gray-500,#737373);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
  + '.cmss-tag{flex-shrink:0;font-size:9px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;border-radius:5px;padding:1px 5px;}'
  + '.cmss-tag--linked{background:#e5f4e4;color:#166534;}'
  + '.cmss-tag--estimate{background:#f9eeda;color:#92400e;}'
  + '.cmss-tag--standard{background:var(--ies-gray-100,#f5f5f5);color:var(--ies-gray-600,#525252);}'
  + '.cmss-tag--changed{background:#fff1ec;color:#c2410c;}'
  + '@media (max-width:900px){.cmss{grid-template-columns:repeat(3,minmax(0,1fr)) !important;}.cmss-sec:nth-child(3n+1){border-left:none;}.cmss-sec:nth-child(n+4){border-top:1px solid var(--ies-gray-100,#f0f0f0);}}'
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
  + '.cmv2-dev__n--ok{color:#166534;background:#e5f4e4;}'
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
