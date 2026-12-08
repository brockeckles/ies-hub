// Tests for COST v2 (beta) navigation layer — tools/cost-model/shell-v2.js.
//
// 2026-12-08 (Brock): v2 is a four-page front end over the SAME sections and
// engine. These tests pin the contract that keeps it safe to ship alongside
// COST: every section the D shell can show has a v2 page, every page home is
// a real section, and the renderers emit the shared data-tc-section nav hook.
//
// Pure module. ?v= pin MUST match ui.js's import.
import { readFileSync } from 'node:fs';

const v2 = await import('./tools/cost-model/shell-v2.js?v=20261208-v5f');
const shellD = await import('./tools/cost-model/shell-d.js?v=20261208-v5f');

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }

const allDSections = shellD.D_STATIONS.flatMap(st => st.sections);

t('pages: five, in working order (Volumes is its own page)', () => {
  assert(v2.V2_PAGES.map(p => p.key).join(',') === 'brief,volumes,operation,price,review', 'page order');
  assert(v2.V2_PAGES.map(p => p.num).join(',') === '1,2,3,4,5', 'numbered in order');
  assert(v2.pageForSection('orderProfile').key === 'volumes', 'order profile lives on Volumes');
});

t('coverage: every D-shell section belongs to exactly one v2 page', () => {
  for (const k of allDSections) {
    const owners = v2.V2_PAGES.filter(p => p.sections.includes(k));
    assert(owners.length === 1, `section ${k} owned by ${owners.length} pages`);
  }
});

t('homes: each page home is a real section of that page', () => {
  for (const p of v2.V2_PAGES) {
    assert(p.sections.includes(p.home), `${p.key} home not in its sections`);
    assert(allDSections.includes(p.home), `${p.key} home ${p.home} is not a D-shell section`);
  }
});

t('spine: one button per page route through data-tc-section to page homes', () => {
  const html = v2.renderV2Spine({ chrome: { activeSection: 'equipment' }, v2Subs: { operation: '98 FTE' } });
  for (const p of v2.V2_PAGES) assert(html.includes(`data-tc-section="${p.home}"`), `spine link for ${p.key}`);
  assert(/cmd-station--on[^>]*data-tc-section="labor"/.test(html), 'equipment lights the Operation page');
  assert(html.includes('98 FTE'), 'page summary line');
});

t('header: page title on a home, breadcrumb back on a detail section', () => {
  const home = v2.renderV2Header({ chrome: { activeSection: 'pricing' } });
  assert(home.includes('Price') && !home.includes('cmv2-back'), 'home shows title, no back');
  const det = v2.renderV2Header({ chrome: { activeSection: 'overhead' } });
  assert(/cmv2-back" data-tc-section="labor"/.test(det), 'detail breadcrumbs to Operation');
  assert(det.includes('Site overhead'), 'friendly detail name');
});

t('cards: each card opens its section; null cards skipped; text escaped', () => {
  const html = v2.renderV2Cards([
    { section: 'facility', title: 'Building', value: '158K SF', tone: 'linked' },
    null,
    { section: 'overhead', title: '<b>x</b>', value: '$732K' },
  ], 'The site');
  assert(html.includes('data-tc-section="facility"') && html.includes('data-tc-section="overhead"'), 'nav hooks');
  assert(html.includes('cmss-tag--linked'), 'status tag');
  assert(!html.includes('<b>x</b>') && html.includes('&lt;b&gt;x&lt;/b&gt;'), 'escaped');
  assert(v2.renderV2Cards([]) === '', 'empty → nothing');
});

t('shell-d delegates spine + sub-nav to v2 only when opts.v2', () => {
  const opts = { chrome: { activeSection: 'labor', sections: [], sectionCompleteness: () => 'empty' }, v2: true };
  assert(shellD.renderDSpine(opts).includes('Classic layout'), 'v2 spine');
  assert(shellD.renderDSubnav(opts).includes('cmv2-head'), 'v2 header');
  const off = { ...opts, v2: false, completeness: { complete: 0, total: 1 } };
  assert(!shellD.renderDSpine(off).includes('Classic layout'), 'classic spine when off');
});

t('standards panel: build vs rebuild, rides the v2-build-standards action', () => {
  const empty = v2.renderV2Standards({ lines: {}, empty: true });
  assert(empty.includes('data-action="v2-build-standards"') && empty.includes('Build from house standards'), 'build state');
  const full = v2.renderV2Standards({ lines: { indirect: 11, equipment: 17, overhead: 12, startup: 7 }, empty: false });
  assert(full.includes('Rebuild') && full.includes('11 roles') && full.includes('replaces'), 'rebuild warns it replaces edits');
});

t('deviations: one row per difference, each linking to its section; empty state', () => {
  const html = v2.renderV2Deviations([
    { area: 'Indirect staff', deal: '19 people', standard: '23 people', section: 'labor' },
    { area: 'Storage rate', deal: '$40.00/pallet', standard: '$45.39/pallet', section: 'pricing' },
  ]);
  assert(html.includes('2 differences'), 'count');
  assert(html.includes('data-tc-section="labor"') && html.includes('data-tc-section="pricing"'), 'links');
  assert(v2.renderV2Deviations([]).includes('matches house standards'), 'empty state');
});

t('ui.js: Brief build action and Review deviations are wired', () => {
  const ui = readFileSync('./tools/cost-model/ui.js', 'utf8');
  assert(ui.includes("case 'v2-build-standards':"), 'build action handled');
  assert(/function _v2Standard\(\)[\s\S]{0,400}const m = \{ \.\.\.model \}/.test(ui), 'standard build runs on a copy');
  assert(ui.includes('shellV2.renderV2Deviations(devs)'), 'Review renders deviations');
});

t('diff card: every cost group, differences tagged, totals, editor toggle', () => {
  const html = v2.renderV2DiffCard({ title: 'Site overhead', rows: [
    { name: 'Supplies', deal: '$48K / yr', standard: '$200K / yr', status: 'changed' },
    { name: 'Utilities', deal: '$180K / yr', standard: '—', status: 'added' },
    { name: 'Insurance', deal: '$22K / yr', standard: '$22K / yr', status: 'same' },
  ], lineCount: 12, dealTotal: '$732K / yr', stdTotal: '$824K / yr', editorOpen: false });
  assert(html.includes('by cost group') && html.includes('2 of 3 groups differ'), 'header');
  assert(html.includes('Insurance') && html.includes('✓ matches'), 'matching groups still listed (2026-12-08)');
  assert(html.includes('data-v2-editor') && html.includes('Edit all 12 lines'), 'editor toggle');
  assert(html.includes('added for this deal'), 'status tag');
  assert(v2.renderV2DiffCard({ rows: [], editorOpen: true }).includes('Hide line editor'), 'open state');
});

t('strip: a section with no target is static, never a dead button', () => {
  const html = v2.renderStrip([{ title: 'Clear height', value: '36 ft' }, { title: 'Go', value: 'x', section: 'labor' }]);
  assert(/<div class="cmss-sec cmss-sec--static"/.test(html), 'static div');
  assert((html.match(/<button/g) || []).length === 1, 'only the linked section is a button');
});

t('pref: v2 is the default layout; no localStorage never throws', () => {
  assert(v2.getV2Pref() === true, 'default on (promoted 2026-12-08)');
  assert(v2.renderV2Toggle(true) === '' && v2.renderV2Toggle(false).includes('data-cm-v2toggle'), 'switch only in classic');
  assert(v2.setV2Pref(true) === true, 'set returns value');
});

t('ui.js wires the toggle, the cards and the import pin', () => {
  const ui = readFileSync('./tools/cost-model/ui.js', 'utf8');
  assert(ui.includes("import * as shellV2 from './shell-v2.js?v=20261208-v5f'"), 'import pin matches');
  assert(ui.includes("closest('[data-cm-v2toggle]')"), 'toggle delegation');
  assert(ui.includes('_v2CardsHtml()'), 'page cards rendered');
});

t('cross-page jump: breadcrumb returns to the page you came from', () => {
  const h = v2.renderV2Header({ chrome: { activeSection: 'overhead' }, v2Return: 'summary' });
  assert(h.includes('Back to Review') && h.includes('data-tc-section="summary"'), 'back to Review');
  const plain = v2.renderV2Header({ chrome: { activeSection: 'overhead' } });
  assert(plain.includes('data-tc-section="labor"') && !plain.includes('Back to'), 'default crumb to page home');
});

t('ui.js: section changes reset scroll; hero money tiles inspect, not navigate', () => {
  const ui = readFileSync('./tools/cost-model/ui.js', 'utf8');
  assert(ui.includes('if (changed) _scrollEditorTop();'), 'scroll reset');
  assert(ui.includes("tile('kpi:y1Revenue'") && ui.includes("tile('kpi:contractValue'"), 'hero money tiles use rail cells');
  for (const k of ['kpi:targetMargin', 'kpi:termMargin', 'kpi:contractValue']) assert(ui.includes("case '" + k + "'"), k + ' provenance');
});

console.log('\n');
if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(f); }
console.log(`test-cm-shell-v2: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
