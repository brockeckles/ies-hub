// test-cm-station-price.mjs — M5-Price: rate-card strip (2026-07-13)
//
// Locks the Price-face contract:
//   1. renderPriceStrip — one card per bucket carrying data-tc-section
//      ("pricing") + data-cm-cell="pb:<id>"; derived vs override pills;
//      +N overflow past 6; revenue frame card on the EXISTING 'revenue'
//      cell; empty state routes to the buckets editor; escaping.
//   2. ui.js integration pins — strip prepends for the three Price
//      sections under the D shell only; pb: provenance case reads the
//      seam's pricingSnapshot; pb: bypasses the projections guard.
//
// Pure module. ?v= pin MUST match ui.js's import
// (feedback_test_cache_bust_match).
//
// Run: node test-cm-station-price.mjs

import { readFileSync } from 'node:fs';

const stationPrice = await import('./tools/cost-model/station-price.js?v=20261208-v3c');
const { renderPriceStrip, priceStyles } = stationPrice;

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }

const BUCKET = (id, name, over = {}) => ({
  id, name, type: 'variable', uom: 'each', rate: 0.42, annualVolume: 1400000,
  recommendedRate: 0.42, overrideRate: null, _rateSource: 'recommended', ...over,
});
const BAG = {
  buckets: [
    BUCKET('each_pick', 'Each Pick'),
    BUCKET('mgmt_fee', 'Management Fee', { type: 'fixed', uom: 'month', rate: 47348.48, annualVolume: 12, recommendedRate: 47348.48 }),
    BUCKET('storage', 'Storage', { rate: 1.5, recommendedRate: 1.2, overrideRate: 1.5, _rateSource: 'override', overrideReason: 'client cap' }),
  ],
  revenue: 11000000, gmPct: 29.2, targetPct: 12,
};

t('strip: one-row summary — revenue cell, margins, rate structure (2026-12-08)', () => {
  const html = renderPriceStrip({ ...BAG, termPct: 15.1, termYears: 5 });
  assert(html.includes('data-price-strip') && html.includes('class="cmss"'), 'shared summary strip');
  assert(/data-cm-cell="revenue"[^>]*data-cm-year="1"/.test(html), 'lead section rides the EXISTING revenue cell');
  assert(html.includes('$11.0M') && html.includes('29.2%') && html.includes('12.0%') && html.includes('15.1%'), 'revenue + three margins');
  assert(html.includes('5-yr margin') && html.includes('meets target'), 'labels');
  assert(html.includes('data-tc-section="pricingBuckets"') && html.includes('1 override'), 'rate structure routes to the buckets editor');
  assert(!html.includes('data-cm-cell="pb:'), 'no per-bucket cards — the rate table carries them');
  // 2026-12-08: no strip section leaves the Price page — margins explain
  // themselves in the rail; only Rate structure navigates (within Price).
  for (const k of ['kpi:y1Margin', 'kpi:targetMargin', 'kpi:termMargin']) assert(html.includes('data-cm-cell="' + k + '"'), k + ' opens the rail');
  const navs = [...html.matchAll(/data-tc-section="([^"]+)"/g)].map(m => m[1]);
  assert(navs.length === 1 && navs[0] === 'pricingBuckets', 'only navigation is to the buckets editor: ' + navs);
});

t('strip: never wraps, never a +N card', () => {
  const many = { ...BAG, buckets: Array.from({ length: 9 }, (_, i) => BUCKET('b' + i, 'B' + i)) };
  const html = renderPriceStrip(many);
  assert(!/\+\d+ more/.test(html), 'no overflow tile');
  assert(html.includes('repeat(5,minmax(0,1fr))'), 'five equal sections in one row');
  assert(html.includes('All derived'), 'no overrides');
});

t('strip: empty state routes to the buckets editor', () => {
  const html = renderPriceStrip({ buckets: [], revenue: 0, gmPct: NaN, targetPct: 12 });
  assert(html.includes('No buckets yet'), 'guidance');
  assert(/data-tc-section="pricingBuckets"/.test(html), 'routes to structure editor');
});

t('strip: escapes hostile bucket names/ids', () => {
  const hostile = { ...BAG, buckets: [BUCKET('x"><img src=x onerror=alert(1)>', '<script>y</script>')] };
  const html = renderPriceStrip(hostile);
  assert(!html.includes('<img src=x') && !html.includes('<script>y'), 'name + id escaped');
});

t('priceStyles emits scoped .cmpr-* css', () => {
  const css = priceStyles();
  assert(css.startsWith('<style>') && css.includes('.cmpr-card') && css.includes('.cmpr-strip'), 'scoped styles');
});

// ---- ui.js integration pins ----
const uiSrc = readFileSync('./tools/cost-model/ui.js', 'utf8');

t('ui.js: strip prepends for the three Price sections, D shell only', () => {
  assert(/const PRICE_STRIP_SECTIONS = \['pricingBuckets', 'pricing', 'scenarios'\]/.test(uiSrc), 'section list pinned');
  assert(/_useDShell\(\) && PRICE_STRIP_SECTIONS\.includes\(activeSection\)/.test(uiSrc), 'D-shell gate');
  assert(uiSrc.includes('container.innerHTML = v2cards + v2diff + eco + price + body'), 'strip prepends the section body');
  assert(uiSrc.includes('stationPrice.renderPriceStrip({'), 'values bag feeds the pure renderer');
});

t('ui.js: pb: provenance reads the seam snapshot; bypasses the projections guard', () => {
  const anchor = "if (rowKey && rowKey.startsWith('pb:'))";
  assert(uiSrc.includes(anchor), 'pb: branch exists');
  const fn = uiSrc.slice(uiSrc.indexOf(anchor), uiSrc.indexOf(anchor) + 1800);
  assert(fn.includes('c.pricingSnapshot?.buckets'), 'reads enriched buckets from the seam');
  assert(fn.includes('frozen rate-card snapshot'), 'snapshot honesty note present');
  assert(/const isOpKey = [^\n]*'pb:'[^\n]*/.test(uiSrc), 'pb: in the guard bypass');
});

// ---- Summary ----
console.log('\n');
if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(f); }
console.log(`test-cm-station-price: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
