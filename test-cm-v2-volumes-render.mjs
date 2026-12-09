// test-cm-v2-volumes-render.mjs — the Volumes page renders without a DOM
// (2026-12-08: moved out of ui.js into v2-volumes.js, a pure render module).
// Smoke-renders Hearthwood with and without SKU families + services and
// checks every section and the demo's step-3 binding are present.
//
// Run: node test-cm-v2-volumes-render.mjs

import * as V from './tools/cost-model/v2-volumes.js?v=20261208-v6e';
import * as D from './tools/cost-model/calc.drivers.js?v=20261208-v6b';
import { escapeHtml, escapeAttr } from './shared/escape.js';
import { HEARTHWOOD } from './run_offline_v2_standards.mjs';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }
const ctxFor = (model) => ({ model, driverReg: () => D.buildDriverRegister(model), driverStyles: () => '', drvVolEditing: null,
  big: (v) => String(Math.round(v)), money: (v) => '$' + Math.round(v), escapeHtml, escapeAttr });
const render = (model, key = 'outbound') => V.renderVolumesPage(ctxFor(model), model.channels, model.channels.findIndex(c => c.key === key), []);

t('Hearthwood renders every section; step 3 edits DTC orders in the channel table', () => {
  const html = render(HEARTHWOOD);
  for (const k of ['Channels', 'SKU families', 'Services', 'Orders and lines', 'How it is picked', 'Inbound and returns', 'Timing', 'Monthly curve', 'Volume drivers'])
    assert(html.includes(k), 'missing ' + k);
  const i = HEARTHWOOD.channels.findIndex(c => c.key === 'outbound');
  assert(html.includes('data-field="channels.' + i + '.primary.value"'), 'DTC orders input bound');
});

t('families and services render their rows and drivers', () => {
  const m = { ...HEARTHWOOD, skuFamilies: [{ key: 'a', name: 'Apparel', unitsPerCase: 24, shares: { outbound: 60 } }],
    services: [{ key: 'g', name: 'Gift wrap', channelKey: 'outbound', basis: 'orders', rate: 8, costPerUnit: 0.5 }] };
  const html = render(m);
  assert(html.includes('Apparel') && html.includes('Gift wrap'), 'rows');
  assert(html.includes('112,000'), 'gift wrap volume 8% of 1.4M');
  assert(html.includes('skuFamilies.0.shares.outbound') && html.includes('services.0.costPerUnit'), 'bindings');
});

t('reverse channel selected: no crash, reverse card', () => {
  const rev = HEARTHWOOD.channels.find(c => c.archetypeId === 'reverse' || c.primary?.activity === 'returns');
  if (!rev) return;
  const html = render(HEARTHWOOD, rev.key);
  assert(/handling units/.test(html), 'reverse card');
});

console.log('\n');
if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(f); }
console.log(`test-cm-v2-volumes-render: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
