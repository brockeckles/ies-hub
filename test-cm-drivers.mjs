// test-cm-drivers.mjs — volume driver register + audited overrides (2026-12-08)
//
// Brock ruling 2026-12-08: one centralized set of volume drivers feeds
// labor and billing; labor links live; overrides are audited exceptions
// (required reason, who, when, stale flag). Engine layer only — the pages
// don't read it yet.
//
// Run: node test-cm-drivers.mjs

import * as D from './tools/cost-model/calc.drivers.js?v=20261208-v5w';
import { HEARTHWOOD } from './run_offline_v2_standards.mjs';
import * as C from './tools/cost-model/calc.js?v=20261208-v5w';
import * as M from './tools/cost-model/calc.monthly.js?v=20261208-v5w';
import * as Ch from './tools/cost-model/calc.channels.js?v=20261208-v5w';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(c, m = 'assertion failed') { if (!c) throw new Error(m); }
const near = (a, b, tol = 0.5) => Math.abs(a - b) <= tol;

const reg = D.buildDriverRegister(HEARTHWOOD);
const v = (id) => reg.byId[id]?.value;

t('register: Hearthwood drivers per channel and site-wide', () => {
  assert(near(v('outbound:orders'), 1400000), 'DTC orders');
  assert(near(v('outbound:eachesPicked'), 2800000), 'DTC each-picks = 2 units/order (default pick mix: eaches)');
  assert(v('outbound:casesPicked') === 0, 'DTC picks no cases');
  assert(near(v('b2b-retail:casesPicked'), 1200000), 'B2B ships full cases: 600K orders × 24 units ÷ 12');
  assert(v('b2b-retail:eachesPicked') === 0, 'B2B picks no eaches');
  assert(near(v('outbound:ordersPacked'), 1400000) && v('b2b-retail:ordersPacked') === 0, 'only each-picking channels pack');
  assert(near(v('__all__:returnsHandled'), 528000), 'returns in handling units = the 2026-12-08 engine fix');
  assert(near(v('__all__:orders'), 2000000), 'site-wide orders');
});

t('register: every driver carries a label, formula and inputs', () => {
  for (const d of reg.drivers) {
    assert(d.label && d.formula && d.inputs && Number.isFinite(d.value), d.id);
  }
  assert(reg.byId['outbound:eachesPicked'].label === 'DTC e-commerce · eaches picked', 'readable label');
});

t('pick mix: explicit shares split units; defaults follow the case rule', () => {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  m.channels[0].pickMix = { each: 0.7, case: 0.3, pallet: 0 };
  const r = D.buildDriverRegister(m);
  assert(near(r.byId['outbound:eachesPicked'].value, 1960000), '70% eaches');
  assert(near(r.byId['outbound:casesPicked'].value, 70000), '30% of 2.8M units ÷ 12');
  assert(D.channelPickMix(HEARTHWOOD.channels[1]).source === 'default', 'default flagged as default');
});

t('inbound profile: palletized vs floor-loaded receipts', () => {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  m.channels[1].inboundProfile = { palletizedShare: 0.5, unitsPerCase: 12, casesPerPallet: 36 };
  const r = D.buildDriverRegister(m);
  const unitsIn = 14400000 * 1.02;
  assert(near(r.byId['b2b-retail:palletsReceived'].value, unitsIn * 0.5 / 432, 1), 'half palletized');
  assert(near(r.byId['b2b-retail:casesReceived'].value, unitsIn * 0.5 / 12, 1), 'half floor-loaded cases');
});

t('lines link live: volume follows the driver', () => {
  const line = { line_id: 'L1', activity_name: 'DTC Each Pick', driver: 'outbound:eachesPicked', volume: 999 };
  const r = D.resolveLineVolume(line, reg, []);
  assert(r.source === 'driver' && near(r.value, 2800000), 'live value, typed 999 ignored');
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  m.channels[0].primary.value = 1600000;
  const r2 = D.resolveLineVolume(line, D.buildDriverRegister(m), []);
  assert(near(r2.value, 3200000), 'more orders → more picks, no re-sync');
});

t('override: reason required; other needs a note; one live per target', () => {
  const target = { kind: 'line', key: 'L1', field: 'volume' };
  let threw = false; try { D.addOverride([], { target, value: 3e6, driverValue: 2.8e6, by: 'b', at: 't1' }); } catch (_) { threw = true; }
  assert(threw, 'no reason → refused');
  threw = false; try { D.addOverride([], { target, value: 3e6, driverValue: 2.8e6, reason: 'other', by: 'b', at: 't1' }); } catch (_) { threw = true; }
  assert(threw, 'other without note → refused');
  let ovs = D.addOverride([], { target, value: 3e6, driverValue: 2.8e6, reason: 'client_data', note: 'client forecast v2', by: 'brock', at: 't1' });
  ovs = D.addOverride(ovs, { target, value: 3.1e6, driverValue: 2.8e6, reason: 'client_data', by: 'brock', at: 't2' });
  assert(ovs.length === 2 && ovs[0].supersededAt === 't2', 'history kept, first superseded');
  assert(D.liveOverride(ovs, target).value === 3.1e6, 'latest is live');
});

t('override: resolves with gap, who, why; stale when the driver moves', () => {
  const line = { line_id: 'L1', activity_name: 'DTC Each Pick', driver: 'outbound:eachesPicked' };
  const ovs = D.addOverride([], { target: { kind: 'line', key: 'L1', field: 'volume' }, value: 3e6, driverValue: 2.8e6, reason: 'site_observation', by: 'brock', at: 't1' });
  const r = D.resolveLineVolume(line, reg, ovs);
  assert(r.source === 'override' && r.value === 3e6 && !r.stale, 'override value, not stale');
  assert(near(r.gapPct, 7.142857, 0.001), 'gap vs driver');
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  m.channels[0].primary.value = 1600000;
  assert(D.resolveLineVolume(line, D.buildDriverRegister(m), ovs).stale, 'driver moved → stale');
  const cleared = D.clearOverride(ovs, { kind: 'line', key: 'L1', field: 'volume' }, { by: 'brock', at: 't3' });
  assert(D.resolveLineVolume(line, reg, cleared).source === 'driver' && cleared[0].clearedBy === 'brock', 'clear → live again, history kept');
});

t('exceptions: overrides and unlinked lines are listed; linked lines are not', () => {
  const m = { ...HEARTHWOOD, laborLines: [
    { line_id: 'A', activity_name: 'DTC Each Pick', driver: 'outbound:eachesPicked' },
    { line_id: 'B', activity_name: 'Returns Processing', driver: '__all__:returnsHandled' },
    { line_id: 'C', activity_name: 'Forward Replen', volume: 1400000 },
  ], volumeOverrides: D.addOverride([], { target: { kind: 'line', key: 'B', field: 'volume' }, value: 600000, driverValue: 528000, reason: 'contract_term', by: 'brock', at: 't1' }) };
  const rows = D.exceptionRows(m);
  assert(rows.length === 2, 'override + unlinked');
  assert(rows.find(r => r.kind === 'override').reason === 'contract_term', 'reason carried');
  assert(rows.find(r => r.kind === 'unlinked').line === 'Forward Replen', 'unlinked flagged');
});

t('migration: Columbus typed lines vs their suggested drivers', () => {
  const s = D.suggestLineDrivers(HEARTHWOOD);
  const by = Object.fromEntries(s.map(x => [x.line, x]));
  assert(by['DTC Each Pick'].driver === 'outbound:eachesPicked' && near(by['DTC Each Pick'].gapPct, 0, 0.01), 'DTC pick matches');
  assert(by['DTC Pack & Ship'].driver === 'outbound:ordersPacked' && near(by['DTC Pack & Ship'].gapPct, 0, 0.01), 'pack matches');
  assert(by['B2B Case Pick'].driver === 'b2b-retail:casesPicked' && by['B2B Case Pick'].gapPct > 100, 'B2B case pick 3.0M vs 1.2M flagged');
  assert(by['Returns Processing'].driver === '__all__:returnsHandled' && near(by['Returns Processing'].gapPct, 0, 0.01), 'returns match');
  assert(by['Inbound Receiving'].driver === '__all__:palletsReceived' && by['Inbound Receiving'].gapPct > 20, 'receiving 55K vs ~40K flagged');
  assert(by['Forward Replen'].driver === '__all__:replenMoves' && by['Forward Replen'].gapPct > 100, 'replen 1.4M vs 233K cases flagged');
  assert(by['B2B Stage & Load'].driver === 'b2b-retail:palletsShipped' && by['B2B Stage & Load'].gapPct > 50, 'stage & load 60K vs 33K pallets flagged');
});

t('replen and pallets-shipped figures', () => {
  assert(near(v('outbound:replenMoves'), 2800000 / 12), 'DTC replen = eaches ÷ units per case');
  assert(near(v('b2b-retail:replenMoves'), 0), 'case-pick channel needs no each replen');
  assert(near(v('b2b-retail:palletsShipped'), 1200000 / 36), 'B2B pallets = cases ÷ 36');
  assert(near(v('__all__:palletsShipped'), v('outbound:palletsShipped') + v('b2b-retail:palletsShipped')), 'sum');
  const rx = D.suggestLineDrivers({ ...HEARTHWOOD, laborLines: [{ activity_name: 'Trailer Unload', volume: 1 }] })[0];
  assert(rx.driver === '__all__:palletsReceived', 'unload is receiving, not shipping');
});

t('sync: linked lines take the driver volume and keep their hours allowance', () => {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  m.laborLines = [
    { line_id: 'A', activity_name: 'DTC Each Pick', driver: 'outbound:eachesPicked', volume: 2800000, base_uph: 110, annual_hours: 2800000 / 110 * 1.15 },
    { line_id: 'C', activity_name: 'Forward Replen', volume: 1400000, base_uph: 60, annual_hours: 23333.33 },
  ];
  m.channels[0].primary.value = 1600000;
  const r = D.syncLinkedLines(m);
  assert(r.changed, 'changed');
  assert(near(r.laborLines[0].volume, 3200000), 'volume follows');
  assert(near(r.laborLines[0].annual_hours, 3200000 / 110 * 1.15, 0.01), '15% allowance kept');
  assert(r.laborLines[1] === m.laborLines[1], 'unlinked line untouched');
  assert(!D.syncLinkedLines({ ...m, laborLines: r.laborLines }).changed, 'idempotent');
});

t('driver overrides: one audited record moves the register, linked lines, generators and Review', () => {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  const base = D.buildDriverRegister(m);
  const derived = base.byId['__all__:palletsReceived'].value;
  const b2bId = 'b2b-retail:palletsReceived';
  const before = base.byId[b2bId].value;
  m.volumeOverrides = D.addOverride([], { target: { kind: 'driver', key: b2bId }, value: 30000, driverValue: before, reason: 'client_data', by: 'test', at: '2026-12-08' });
  const reg = D.buildDriverRegister(m);
  assert(reg.byId[b2bId].value === 30000 && near(reg.byId[b2bId].derivedValue, before), 'driver takes the override, keeps derived');
  assert(near(reg.byId['__all__:palletsReceived'].value, derived - before + 30000), 'all-channels sum uses the override');
  // generators read the same figure
  assert(near(Ch.getAggregateInbound(m, 'pallets'), reg.byId['__all__:palletsReceived'].value), 'getAggregateInbound(pallets) = register');
  // linked line follows
  m.laborLines = [{ line_id: 'R', activity_name: 'Inbound Receiving', driver: '__all__:palletsReceived', volume: derived, base_uph: 12, annual_hours: derived / 12 }];
  const sy = D.syncLinkedLines(m);
  assert(near(sy.laborLines[0].volume, reg.byId['__all__:palletsReceived'].value), 'linked receiving line follows the override');
  // Review lists it
  const ex = D.exceptionRows(m);
  assert(ex.some(r => r.kind === 'driver' && r.driverId === b2bId && r.reason === 'client_data'), 'Review exception row');
  // stale when the derived figure moves
  m.channels.find(c => c.key === 'b2b-retail').primary.value *= 1.2;
  assert(D.buildDriverRegister(m).byId[b2bId].stale, 'stale after volume moves');
});

t('returns: register, getTotalReturns and getChannelDerived agree (handling units)', () => {
  const reg = D.buildDriverRegister(HEARTHWOOD);
  assert(near(reg.byId['__all__:returnsHandled'].value, Ch.getTotalReturns(HEARTHWOOD, 'units')), 'total returns');
  for (const c of Ch.getOutboundChannels(HEARTHWOOD)) assert(near(reg.byId[c.key + ':returnsHandled'].value, Ch.getChannelDerived(HEARTHWOOD, c, 'returns').value), 'per channel ' + c.key);
});

const BUCKETS = [
  { id: 'each_pick', type: 'variable', uom: 'each' },
  { id: 'pick_pack', type: 'variable', uom: 'order' },
  { id: 'outbound', type: 'variable', uom: 'order' },
  { id: 'storage', type: 'variable', uom: 'pallet' },
  { id: 'mgmt_fee', type: 'fixed', uom: 'month' },
];
function billed() {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  m.id = 116;
  m.pricingBuckets = BUCKETS;
  m.laborLines = [
    { line_id: 'a', activity_name: 'DTC Each Pick', pricing_bucket: 'each_pick', driver: 'outbound:eachesPicked', volume: 2800000, base_uph: 110, annual_hours: 2800000 / 110 },
    { line_id: 'b', activity_name: 'DTC Pack', pricing_bucket: 'pick_pack', driver: 'outbound:ordersPacked', volume: 1400000, base_uph: 50, annual_hours: 28000 },
    { line_id: 'c', activity_name: 'B2B Stage & Load', pricing_bucket: 'outbound', driver: 'b2b-retail:palletsShipped', volume: 33333, base_uph: 12, annual_hours: 2778 },
  ];
  return m;
}
const COSTS = { each_pick: 700000, pick_pack: 900000, outbound: 100000, storage: 300000, mgmt_fee: 1200000 };

t('billing: each rate bills on its lines\' drivers (unit-matched), else the lines\' channels, else all channels', () => {
  const m = billed();
  const r = C.computeBucketRates({ buckets: m.pricingBuckets, bucketCosts: COSTS, marginPct: 0.12, model: m });
  assert(near(r.each_pick.annualVolume, 2800000) && r.each_pick.billingBasis.kind === 'driver', 'each pick on DTC eaches picked, not all units');
  assert(near(r.pick_pack.annualVolume, 1400000), 'pick & pack on DTC orders packed');
  assert(near(r.outbound.annualVolume, 600000) && r.outbound.billingBasis.kind === 'channel', 'outbound per order -> B2B orders (line runs on pallets)');
  assert(r.storage.billingBasis.kind === 'all', 'no linked lines -> all channels');
  assert(near(r.each_pick.rate * r.each_pick.annualVolume, 700000 / 0.88, 0.01), 'revenue still = cost grossed up');
  const ex = { ...m, pricingBuckets: m.pricingBuckets.map(b => b.id === 'outbound' ? { ...b, billingDriver: 'b2b-retail:palletsShipped' } : b) };
  const r2 = C.computeBucketRates({ buckets: ex.pricingBuckets, bucketCosts: COSTS, marginPct: 0.12, model: ex });
  assert(near(r2.outbound.annualVolume, 1200000 / 36) && r2.outbound.billingBasis.explicit, 'explicit billing driver wins');
});

t('lock at approval: revenue = locked rate x current driver volume; clones re-derive', () => {
  const m = billed();
  const en = C.enrichBucketsWithDerivedRates({ buckets: m.pricingBuckets, bucketCosts: COSTS, marginPct: 0.12, model: m });
  m.pricingLock = D.buildPricingLock(m, en, { by: 'test', at: '2026-12-08' });
  const rate0 = en.find(b => b.id === 'each_pick').rate;
  // volume +20% on DTC; costs would also move, but the LOCKED rate holds
  m.channels.find(c => c.key === 'outbound').primary.value *= 1.2;
  const en2 = C.enrichBucketsWithDerivedRates({ buckets: m.pricingBuckets, bucketCosts: { ...COSTS, each_pick: 800000 }, marginPct: 0.12, model: m });
  const ep = en2.find(b => b.id === 'each_pick');
  assert(ep._rateSource === 'locked' && near(ep.rate, rate0, 1e-9), 'rate stays locked');
  assert(near(ep.rate * ep.annualVolume, rate0 * 2800000 * 1.2, 1), 'revenue follows the driver');
  assert(near(en2.find(b => b.id === 'mgmt_fee').rate, en.find(b => b.id === 'mgmt_fee').rate, 1e-9), 'fixed fee locked too');
  const clone = { ...m, id: 999 };
  const en3 = C.enrichBucketsWithDerivedRates({ buckets: m.pricingBuckets, bucketCosts: COSTS, marginPct: 0.12, model: clone });
  assert(en3.every(b => b._rateSource === 'recommended'), 'a clone (another project row) re-derives');
  const ov = { ...m, pricingBuckets: m.pricingBuckets.map(b => b.id === 'each_pick' ? { ...b, rate: 0.5 } : b) };
  const en4 = C.enrichBucketsWithDerivedRates({ buckets: ov.pricingBuckets, bucketCosts: COSTS, marginPct: 0.12, model: ov });
  assert(en4.find(b => b.id === 'each_pick')._rateSource === 'override', 'a designer override still wins over the lock');
});

t('seasonality: each linked line works to its driver channel curve; annual hours unchanged', () => {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  const dtc = m.channels.find(c => c.key === 'outbound');
  dtc.seasonality = { monthly_shares: [0.07,0.068,0.072,0.07,0.072,0.07,0.08,0.08,0.084,0.1,0.12,0.114] };
  m.channels.find(c => c.key === 'b2b-retail').seasonality = { monthly_shares: Array(12).fill(1/12) };
  const pick = { activity_name: 'DTC Each Pick', driver: 'outbound:eachesPicked', annual_hours: 12000, hourly_rate: 20 };
  const recv = { activity_name: 'Receiving', driver: '__all__:palletsReceived', annual_hours: 12000, hourly_rate: 20 };
  const lines = D.withLineSeasonality(m, [pick, recv, { activity_name: 'Unlinked', annual_hours: 12000, hourly_rate: 20 }]);
  assert(near(lines[0]._season[10], 0.12 / dtc.seasonality.monthly_shares.reduce((a, b) => a + b, 0), 1e-9), 'DTC pick peaks in November');
  assert(lines[1]._season[10] < lines[0]._season[10] && lines[1]._season[10] > 1/12, 'receiving blends by pallets received');
  assert(!lines[2]._season, 'unlinked line keeps the deal curve');
  const month = (mi, ls) => M.computeMonthlyLaborFromLines(ls, { calendarMonth: mi + 1, seasonalShare: 1/12, escLaborMult: 1, volMult: 1, rampLaborMult: 1, calcHeur: {} });
  const nov = month(10, [lines[0]]), feb = month(1, [lines[0]]);
  assert(nov > feb * 1.5, 'November labor well above February for DTC pick');
  let yr = 0, flat = 0;
  for (let mi = 0; mi < 12; mi++) { yr += month(mi, [lines[0]]); flat += month(mi, [{ ...pick }]); }
  assert(Math.abs(yr - flat) / flat < 1e-9, 'annual labor unchanged by the curve');
});

t('balance checks: flag uncovered work, unlinked lines and returns mismatch', () => {
  const m = JSON.parse(JSON.stringify(HEARTHWOOD));
  const reg = D.buildDriverRegister(m);
  const sug = D.suggestLineDrivers(m, reg);
  m.laborLines = m.laborLines.map((l, i) => ({ ...l, driver: sug[i].driver }));
  assert(D.balanceChecks(m).every(r => r.ok), 'linked fixture passes');
  const noPack = { ...m, laborLines: m.laborLines.filter(l => !/pack/i.test(l.activity_name || '')) };
  const r = D.balanceChecks(noPack).find(x => x.key === 'cover:outbound');
  assert(r && !r.ok && /packing/.test(r.detail), 'missing pack line flagged on DTC');
  const typed = { ...m, laborLines: m.laborLines.map((l, i) => i === 0 ? { ...l, driver: null } : l) };
  assert(!D.balanceChecks(typed).find(x => x.key === 'linked').ok, 'typed line flagged');
});

console.log('\n');
if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(f); }
console.log(`test-cm-drivers: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
