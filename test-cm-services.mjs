// test-cm-services.mjs — services (VAS, kitting) + case-pick replen (2026-12-08)
//
// Brock 2026-12-08: replenishing a pick line, kitting, VAS — each needs a
// volume of its own that labor lines (and VAS rates) follow. A service is a
// driver: a rate on a figure the model already has (orders / units / cases /
// lines, per channel and optionally per SKU family) or a fixed client count.
// Kits also emit components picked. Case-pick faces replenish by the pallet.
//
// Run: node test-cm-services.mjs

import * as D from './tools/cost-model/calc.drivers.js?v=20261209-c5';
import { HEARTHWOOD } from './run_offline_v2_standards.mjs';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }
const near = (a, b, tol = 0.5) => Math.abs(a - b) <= tol;

t('case-pick replen: pallet drops = cases picked ÷ cases per pallet', () => {
  const r = D.buildDriverRegister(HEARTHWOOD);
  const b2b = r.byId['b2b-retail:casesPicked'].value;
  const cpp = Number(HEARTHWOOD.channels.find(c => c.key === 'b2b-retail').conversions?.casesPerPallet) || 40;
  assert(near(r.byId['b2b-retail:palletDrops'].value, b2b / cpp), 'B2B drops ' + r.byId['b2b-retail:palletDrops'].value);
  assert(r.byId['outbound:palletDrops'].value === 0, 'DTC each-picks: no drops');
  assert(near(r.byId['__all__:palletDrops'].value, b2b / cpp), 'site total');
});

t('no services: no service drivers; Hearthwood other drivers untouched', () => {
  const r = D.buildDriverRegister(HEARTHWOOD);
  assert(!r.drivers.some(d => d.serviceKey), 'none');
  assert(near(r.byId['__all__:returnsHandled'].value, 528000), 'returns unchanged');
});

const SV = [
  { key: 'gw', name: 'Gift wrap', channelKey: 'outbound', basis: 'orders', rate: 8 },
  { key: 'lbl', name: 'Compliance labels', channelKey: 'b2b-retail', basis: 'cases', rate: 100 },
  { key: 'kit', name: 'Kit build', channelKey: 'b2b-retail', basis: 'fixed', rate: 50000, componentsPerKit: 4 },
  { key: 'tix', name: 'Ticketing', channelKey: '__all__', familyKey: 'app', basis: 'units', rate: 100 },
];
const FAM = [{ key: 'app', name: 'Apparel', shares: { outbound: 60, 'b2b-retail': 50 } }];

t('services: rate on a basis, fixed counts, kit components', () => {
  const m = { ...HEARTHWOOD, services: SV, skuFamilies: FAM };
  const r = D.buildDriverRegister(m);
  assert(near(r.byId['svc:gw'].value, 1400000 * 0.08), 'gift wrap 8% of DTC orders');
  assert(near(r.byId['svc:lbl'].value, r.byId['b2b-retail:casesPicked'].value), 'one label per B2B case');
  assert(r.byId['svc:kit'].value === 50000 && r.byId['svc:kit:components'].value === 200000, 'kits + components');
  assert(near(r.byId['svc:tix'].value, r.byId['__all__~app:units'].value), 'ticketing follows Apparel units across channels');
  assert(r.byId['svc:gw'].channelName === 'Services' && r.byId['svc:gw'].channelKey === 'outbound', 'grouped as Services, seasoned by DTC');
});

t('services move with volume', () => {
  const m = { ...HEARTHWOOD, services: SV, skuFamilies: FAM };
  const m2 = JSON.parse(JSON.stringify(m));
  m2.channels.find(c => c.key === 'outbound').primary.value *= 2;
  const a = D.buildDriverRegister(m), b = D.buildDriverRegister(m2);
  assert(near(b.byId['svc:gw'].value, 2 * a.byId['svc:gw'].value), 'gift wrap doubles');
  assert(b.byId['svc:kit'].value === a.byId['svc:kit'].value, 'fixed count stays');
});

t('a line named after a service links to it; billing in the service unit', () => {
  const m = { ...HEARTHWOOD, services: SV, skuFamilies: FAM, laborLines: [{ activity_name: 'Gift Wrap Station', pricing_bucket: 'vas' }] };
  const r = D.buildDriverRegister(m);
  const s = D.suggestLineDrivers(m, r);
  assert(s[0].driver === 'svc:gw', 'suggested ' + s[0].driver);
  m.laborLines[0].driver = 'svc:gw';
  const bv = D.bucketBillingVolume(m, { id: 'vas', uom: 'order' }, r);
  assert(bv.kind === 'driver' && near(bv.volume, 112000), 'bills per wrapped order: ' + bv.volume + ' ' + bv.kind);
  assert(D.balanceChecks(m, r).find(x => x.key === 'linked').ok, 'service line counts as linked');
});

t('family-scoped order service uses the family unit share', () => {
  const m = { ...HEARTHWOOD, skuFamilies: FAM, services: [{ key: 'x', name: 'Apparel inserts', channelKey: 'outbound', familyKey: 'app', basis: 'orders', rate: 100 }] };
  const r = D.buildDriverRegister(m);
  assert(near(r.byId['svc:x'].value, 1400000 * 0.6), 'DTC orders × 60% apparel share: ' + r.byId['svc:x'].value);
});


t('service materials become a VAS cost line that follows the service', () => {
  const m = { ...HEARTHWOOD, services: [{ key: 'gw', name: 'Gift wrap', channelKey: 'outbound', basis: 'orders', rate: 8, costPerUnit: 0.75 }],
    vasLines: [{ service: 'Hand-made line', rate: 1, volume: 100 }] };
  const r = D.syncServiceCostLines(m);
  assert(r.changed && r.vasLines.length === 2, 'adds one owned line, keeps manual');
  const own = r.vasLines.find(l => l._svc === 'gw');
  assert(own.volume === 112000 && own.rate === 0.75, 'volume follows the service: ' + own.volume);
  m.vasLines = r.vasLines;
  assert(!D.syncServiceCostLines(m).changed, 'idempotent');
  m.services[0].costPerUnit = 0;
  const r2 = D.syncServiceCostLines(m);
  assert(r2.vasLines.length === 1 && r2.vasLines[0].service === 'Hand-made line', 'removed when materials cleared');
  assert(!D.syncServiceCostLines({ ...HEARTHWOOD }).changed, 'no services: no change');
});


t('auto bucket: unassigned driver lines go to the bucket billing their unit; assigned lines untouched', () => {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  m.pricingBuckets = [{ id: 'mgmt', name: 'Management Fee', type: 'fixed' }, { id: 'ep', name: 'Each Pick', type: 'variable', uom: 'each' },
    { id: 'pp', name: 'Pick & Pack', type: 'variable', uom: 'order' }, { id: 'vas', name: 'VAS', type: 'variable', uom: 'each' }];
  m.laborLines = [{ activity_name: 'New Each Pick', driver: 'outbound:eachesPicked' }, { activity_name: 'Packing', driver: 'outbound:ordersPacked' },
    { activity_name: 'Kept', driver: 'outbound:eachesPicked', pricing_bucket: 'mgmt' }];
  m.vasLines = [{ service: 'Gift wrap — materials', rate: 1, volume: 10, _svc: 'gw' }];
  const r = D.autoBucketUnassigned(m, (l, type) => type === 'vas' ? 'vas' : null);
  assert(r.model.laborLines[0].pricing_bucket === 'ep', 'each pick → each bucket: ' + r.model.laborLines[0].pricing_bucket);
  assert(r.model.laborLines[1].pricing_bucket === 'pp', 'packing → order bucket');
  assert(r.model.laborLines[2].pricing_bucket === 'mgmt', 'existing kept');
  assert(r.model.vasLines[0].pricing_bucket === 'vas', 'vas via suggest');
  assert(D.autoBucketUnassigned(r.model, () => null).assigned === 0, 'idempotent');
});


t('inventory: CUBE locations × counts per year; a "Cycle Count" line links to it', () => {
  const m = { ...HEARTHWOOD, linkedWscFacts: { positions: { grossPositions: 15842 }, shelving: { locationsRequired: 0 } } };
  const r = D.buildDriverRegister(m);
  assert(r.byId['__all__:storageLocations'].value === 15842, 'locations');
  assert(r.byId['__all__:locationsCounted'].value === 15842 * 4, 'default 4 counts/yr');
  m.inventory = { cycleCountsPerYear: 12 };
  assert(D.buildDriverRegister(m).byId['__all__:locationsCounted'].value === 15842 * 12, 'monthly counts');
  m.laborLines = [{ activity_name: 'Cycle Count' }];
  assert(D.suggestLineDrivers(m)[0].driver === '__all__:locationsCounted', 'suggestion');
  assert(!D.buildDriverRegister({ ...HEARTHWOOD, linkedWscFacts: null }).byId['__all__:storageLocations'], 'no CUBE link: no driver');
});

console.log('\n');
if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(f); }
console.log(`test-cm-services: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
