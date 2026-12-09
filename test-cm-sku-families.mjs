// test-cm-sku-families.mjs — SKU families across channels (2026-12-08)
//
// Brock 2026-12-08: customers carry different SKU families (apparel vs
// fragrance) whose picks differ, and a family "cuts across channels".
// A family = product profile (case pack, pallet, returns rate, how it
// arrives) + a share of each channel's units. Channel totals = sum of the
// family slices; a model with no families computes exactly as before.
//
// Run: node test-cm-sku-families.mjs

import * as D from './tools/cost-model/calc.drivers.js?v=20261209-c4';
import * as Ch from './tools/cost-model/calc.channels.js?v=20261208-v5w';
import { HEARTHWOOD } from './run_offline_v2_standards.mjs';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }
const near = (a, b, tol = 0.5) => Math.abs(a - b) <= tol;

const withFams = (fams) => ({ ...HEARTHWOOD, skuFamilies: fams });
const FAMS = [
  { key: 'app', name: 'Apparel', unitsPerCase: 24, returnsPercent: 25, shares: { outbound: 60, 'b2b-retail': 50 } },
  { key: 'fra', name: 'Fragrance', unitsPerCase: 6, returnsPercent: 3, palletizedPct: 50, shares: { outbound: 40 } },
];

t('no families: register identical to the pre-family engine', () => {
  const a = D.buildDriverRegister(HEARTHWOOD);
  const b = D.buildDriverRegister({ ...HEARTHWOOD, skuFamilies: [] });
  assert(a.drivers.length === b.drivers.length, 'same driver count');
  for (const d of a.drivers) assert(near(d.value, b.byId[d.id].value, 1e-6), d.id);
  assert(!a.drivers.some(d => d.familyKey), 'no family drivers');
  assert(near(a.byId['__all__:returnsHandled'].value, 528000), 'returns unchanged');
});

t('family slices split units by share; remainder is "Other products"', () => {
  const m = withFams(FAMS);
  const r = D.buildDriverRegister(m);
  const u = r.byId['outbound:units'].value;
  assert(near(r.byId['outbound~app:units'].value, u * 0.6) && near(r.byId['outbound~fra:units'].value, u * 0.4), 'DTC split 60/40');
  assert(!r.byId['outbound~__other:units'], 'no remainder at 100%');
  assert(near(r.byId['b2b-retail~__other:units'].value, r.byId['b2b-retail:units'].value * 0.5), 'B2B half unassigned → Other');
});

t('pack-dependent figures use each family’s case pack; channel = Σ families', () => {
  const r = D.buildDriverRegister(withFams(FAMS));
  const u = r.byId['outbound:eachesPicked'].value;
  assert(near(r.byId['outbound~app:replenMoves'].value, u * 0.6 / 24), 'apparel replen at 24/case');
  assert(near(r.byId['outbound~fra:replenMoves'].value, u * 0.4 / 6), 'fragrance replen at 6/case');
  assert(near(r.byId['outbound:replenMoves'].value, r.byId['outbound~app:replenMoves'].value + r.byId['outbound~fra:replenMoves'].value), 'channel = sum');
  assert(near(r.byId['outbound:returnsHandled'].value, u * 0.6 * 0.25 + u * 0.4 * 0.03), 'returns at each family rate');
});

t('calc.channels returns / inbound pallets read the same family split', () => {
  const m = withFams(FAMS);
  const r = D.buildDriverRegister(m);
  const ch = Ch.getOutboundChannels(m).find(c => c.key === 'outbound');
  assert(near(Ch.getChannelDerived(m, ch, 'returns').value, r.byId['outbound:returnsHandled'].value), 'returns agree');
  assert(near(Ch.getChannelDerived(m, ch, 'inboundPallets').value, r.byId['outbound:palletsReceived'].value), 'inbound pallets agree');
  assert(near(Ch.getTotalReturns(m, 'units'), r.byId['__all__:returnsHandled'].value, 1), 'site returns agree');
});

t('a family across channels: all-channels family drivers sum its channel slices', () => {
  const r = D.buildDriverRegister(withFams(FAMS));
  const all = r.byId['__all__~app:units'].value;
  assert(near(all, r.byId['outbound~app:units'].value + r.byId['b2b-retail~app:units'].value), 'apparel across DTC + B2B');
  assert(near(r.byId['__all__:units'].value, r.byId['outbound:units'].value + r.byId['b2b-retail:units'].value), 'site totals exclude family rows');
});

t('line suggestions narrow to a family named on the line', () => {
  const m = withFams(FAMS);
  m.laborLines = [{ activity_name: 'Each Pick — Fragrance' }, { activity_name: 'Each Pick DTC' }];
  const s = D.suggestLineDrivers(m);
  assert(s[0].driver === '__all__~fra:eachesPicked', 'fragrance pick → fragrance driver: ' + s[0].driver);
  assert(s[1].driver === 'outbound:eachesPicked' || s[1].driver === '__all__:eachesPicked', 'plain pick unchanged: ' + s[1].driver);
});

t('coverage: a family line covers its channel; billing does not double count', () => {
  const m = withFams(FAMS);
  const r = D.buildDriverRegister(m);
  m.laborLines = [
    { activity_name: 'Pick app', driver: 'outbound~app:eachesPicked', pricing_bucket: 'b1' },
    { activity_name: 'Pick all', driver: 'outbound:eachesPicked', pricing_bucket: 'b1' },
  ];
  const bv = D.bucketBillingVolume(m, { id: 'b1', uom: 'each' }, r);
  assert(near(bv.volume, r.byId['outbound:eachesPicked'].value), 'family absorbed by its channel driver: ' + bv.volume);
  const cov = D.balanceChecks(m, r).find(x => x.key === 'cover:outbound');
  assert(cov && !/each picking/.test(cov.detail), 'each picking covered');
});

t('family override rolls into the channel figure', () => {
  const m = withFams(FAMS);
  const base = D.buildDriverRegister(m);
  m.volumeOverrides = [{ target: { kind: 'driver', key: 'outbound~fra:returnsHandled' }, value: 50000, driverValue: base.byId['outbound~fra:returnsHandled'].value, reason: 'client_data', by: 't', at: 'x' }];
  const r = D.buildDriverRegister(m);
  assert(near(r.byId['outbound:returnsHandled'].value, base.byId['outbound~app:returnsHandled'].value + 50000), 'channel = apparel + overridden fragrance');
  const ch = Ch.getOutboundChannels(m).find(c => c.key === 'outbound');
  assert(near(Ch.getChannelDerived(m, ch, 'returns').value, r.byId['outbound:returnsHandled'].value), 'calc.channels agrees');
});


t('a family with its own curve: its lines staff to it; others keep the channel curve', () => {
  const pk = Array(12).fill(0.05); pk[10] = 0.25; pk[11] = 0.2;
  const m = withFams([{ ...FAMS[0], seasonality: { preset: 'x', monthly_shares: pk } }, FAMS[1]]);
  const r = D.buildDriverRegister(m);
  const a = D.lineSeasonShares(m, { driver: 'outbound~app:eachesPicked' }, r);
  const tot = pk.reduce((x, y) => x + y, 0);
  assert(a && Math.abs(a[10] - pk[10] / tot) < 1e-9, 'apparel follows its own curve');
  const f = D.lineSeasonShares(m, { driver: 'outbound~fra:eachesPicked' }, r);
  const c = D.lineSeasonShares(m, { driver: 'outbound:eachesPicked' }, r);
  assert(JSON.stringify(f) === JSON.stringify(c), 'fragrance (no curve) = channel curve');
});

console.log('\n');
if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(f); }
console.log(`test-cm-sku-families: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
