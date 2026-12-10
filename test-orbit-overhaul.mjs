// test-orbit-overhaul.mjs — 2026-12-10 ORBIT overhaul (assessment Tiers 1–3 + UK & IE).
//
// Pins the engine behaviours the overhaul introduced:
//   · k-median (Weber) placement beats the weighted centroid on Σ w·distance
//   · rate basis: for-hire = ×1.0, own fleet = ×round-trip, legacy preserved
//   · inbound points pull a site by their rate ratio
//   · outlier cap changes placement weight only, never cost weight
//   · capacity: infeasible is reported honestly
//   · service-constrained solve meets its target with the fewest sites
//   · UK & IE: postcode/Eircode lookup, landmass, ferry legs, parcel zones,
//     metric/currency display conversions, cost-model facts carry units
//   · ingest: column auto-detect + row parsing for both regions
//
// Run: node test-orbit-overhaul.mjs

import * as calc from './tools/center-of-gravity/calc.js';
import * as ingest from './tools/center-of-gravity/ingest.js';

let passed = 0, failed = 0;
const failures = [];
function t(name, fn) {
  try { fn(); passed++; process.stdout.write('.'); }
  catch (e) { failed++; failures.push(`✗ ${name}\n    ${e.message}`); process.stdout.write('F'); }
}
function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const US = [
  { id: 'a', lat: 40.71, lng: -74.0, weight: 900000 },   // New York
  { id: 'b', lat: 41.88, lng: -87.63, weight: 300000 },  // Chicago
  { id: 'c', lat: 33.75, lng: -84.39, weight: 300000 },  // Atlanta
  { id: 'd', lat: 34.05, lng: -118.24, weight: 100000 }, // Los Angeles
];
const obj = (c, pts) => pts.reduce((s, p) => s + (p.weight || 0) * calc.haversine(c.lat, c.lng, p.lat, p.lng), 0);

// ---- placement ----
t('Weber point is never worse than the weighted centroid', () => {
  const cen = calc.weightedCentroid(US);
  const web = calc.computeCog(US);
  assert(obj(web, US) <= obj(cen, US) + 1e-6, `weber ${obj(web, US)} > centroid ${obj(cen, US)}`);
  assert(obj(web, US) < obj(cen, US) * 0.99, 'expected a material improvement on a skewed set');
});

t('dominant point (weight ≥ half) is its own optimum (vertex optimality)', () => {
  const pts = [{ id: 'x', lat: 40, lng: -90, weight: 600 }, { id: 'y', lat: 35, lng: -80, weight: 200 }, { id: 'z', lat: 45, lng: -100, weight: 200 }];
  const w = calc.computeCog(pts);
  assert(calc.haversine(w.lat, w.lng, 40, -90) < 1, `expected the site on the dominant point, got ${w.lat},${w.lng}`);
});

t('k-median result reports its solver and a finite objective', () => {
  const r = calc.kMeansCog(US, 2, 100, 4);
  assert(r.solver === 'k-median', `solver ${r.solver}`);
  assert(Number.isFinite(r.objective) && r.objective > 0, 'objective missing');
});

// ---- rate basis ----
t('roundTripFor: for-hire 1.0, own fleet uses its factor', () => {
  assert(calc.roundTripFor({ rateBasis: 'for_hire', roundTripFactor: 2 }) === 1);
  assert(calc.roundTripFor({ rateBasis: 'private_fleet', roundTripFactor: 1.8 }) === 1.8);
});

t('for-hire cost is half of a ×2 own-fleet cost at the same rate', () => {
  const base = { ...calc.DEFAULT_CONFIG, fixedCostPerDC: 0, numCenters: 1, kAuto: false, sensitivityMaxK: 2 };
  const a = calc.solveScenario(US, { ...base, rateBasis: 'for_hire' }, { stability: false });
  const b = calc.solveScenario(US, { ...base, rateBasis: 'private_fleet', roundTripFactor: 2 }, { stability: false });
  assert(near(b.result.totalCost / a.result.totalCost, 2, 0.001), `ratio ${b.result.totalCost / a.result.totalCost}`);
});

// ---- inbound + outlier cap ----
t('inbound point with a higher rate pulls the site toward it', () => {
  const dem = [{ id: 'd1', lat: 40, lng: -100, weight: 1000 }, { id: 'd2', lat: 40, lng: -80, weight: 1000 }];
  const sup = { id: 's1', lat: 40, lng: -82, weight: 1000, type: 'supply' };
  const cfg = { ...calc.DEFAULT_CONFIG, inboundCostPerMile: calc.DEFAULT_CONFIG.transportCostPerMile * 3 };
  const pts = calc.pointsForSolve([...dem, sup], cfg);
  const c = calc.computeCog(pts);
  assert(c.lng > -85, `site should sit near the expensive inbound point, got lng ${c.lng}`);
});

t('outlier cap sets placementWeight and leaves weight (cost) intact', () => {
  const pts = [...US, { id: 'big', lat: 29.76, lng: -95.37, weight: 50000000 }];
  const out = calc.pointsForSolve(pts, { ...calc.DEFAULT_CONFIG, outlierCapEnabled: true, outlierCapPercentile: 80 });
  const big = out.find(p => p.id === 'big');
  assert(big.weight === 50000000, 'cost weight changed');
  assert(big.placementWeight < big.weight, 'placement weight not capped');
});

t('a dominant site cost recommends one site (lowest total, boundary included)', () => {
  const s = calc.solveScenario(US, { ...calc.DEFAULT_CONFIG, fixedCostPerDC: 5e8, sensitivityMaxK: 4 }, { stability: false });
  assert(s.k === 1 && s.kBasis === 'min-total', `k=${s.k} basis=${s.kBasis}`);
});

// ---- capacity ----
t('capacity below total demand is reported infeasible', () => {
  const s = calc.solveScenario(US, { ...calc.DEFAULT_CONFIG, numCenters: 2, kAuto: false, capacityPerDC: 400000, sensitivityMaxK: 2 }, { stability: false });
  assert(s.result.capacityStats.infeasible === true, 'infeasible flag missing');
  assert(s.warnings.some(w => /exceeds the combined capacity/.test(w)), 'warning missing');
});

// ---- service ----
t('service-constrained solve meets its target', () => {
  const pts = calc.generateArchetypePoints('retail_bigbox', 1e8);
  const cfg = { ...calc.DEFAULT_CONFIG, solveMode: 'service', maxServiceMiles: 600, serviceTargetPct: 90, sensitivityMaxK: 6 };
  const s = calc.solveScenario(pts, cfg, { stability: false });
  assert(s.ok && s.kBasis === 'service', `basis ${s.kBasis}`);
  assert(s.result.serviceStats.coveragePct >= 90 - 1e-6, `coverage ${s.result.serviceStats.coveragePct}`);
});

t('coverage curve is monotone and reaches 100%', () => {
  const s = calc.solveScenario(US, { ...calc.DEFAULT_CONFIG, numCenters: 2, kAuto: false, sensitivityMaxK: 2 }, { stability: false });
  const c = s.coverage.curve;
  for (let i = 1; i < c.length; i++) assert(c[i].pct >= c[i - 1].pct - 1e-9, 'not monotone');
  assert(near(c[c.length - 1].pct, 100, 1e-6), 'does not reach 100%');
});

// ---- UK & IE ----
const UKCFG = { ...calc.DEFAULT_CONFIG, ...calc.regionDefaults('uk_ie'), region: 'uk_ie' };

t('UK & IE lookups: postcode district, full postcode, Eircode, town, W12 → London', () => {
  const mk = calc.lookupLocation('MK10 0AA', { region: 'uk_ie' });
  assert(mk && mk.land === 'GB' && mk.postcode === 'MK10', 'MK10 0AA');
  const d = calc.lookupLocation('D01 F5P2', { region: 'uk_ie' });
  assert(d && d.land === 'IRL' && d.country === 'IE', 'Eircode D01');
  const bt = calc.lookupLocation('BT1', { region: 'uk_ie' });
  assert(bt && bt.land === 'IRL' && bt.country === 'GB', 'BT1 is NI: island of Ireland, UK');
  const cork = calc.lookupLocation('Cork', { region: 'uk_ie' });
  assert(cork && cork.land === 'IRL', 'Cork');
  const w12 = calc.lookupLocation('W12', { region: 'uk_ie' });
  assert(w12 && w12.land === 'GB', 'W12 resolves to London (UK wins the ambiguity)');
});

t('landOf splits Great Britain and the island of Ireland', () => {
  assert(calc.landOf(53.35, -6.26) === 'IRL', 'Dublin');
  assert(calc.landOf(54.6, -5.93) === 'IRL', 'Belfast');
  assert(calc.landOf(53.48, -2.24) === 'GB', 'Manchester');
  assert(calc.landOf(55.95, -3.19) === 'GB', 'Edinburgh');
});

t('a GB site serves Dublin by ferry; the crossing is costed and counted', () => {
  const pts = [
    { id: 'gb', name: 'Birmingham', lat: 52.48, lng: -1.90, weight: 5e6, land: 'GB', country: 'GB' },
    { id: 'ie', name: 'Dublin', lat: 53.35, lng: -6.26, weight: 1e6, land: 'IRL', country: 'IE' },
  ];
  const s = calc.solveScenario(pts, { ...UKCFG, numCenters: 1, kAuto: false, sensitivityMaxK: 1 }, { stability: false });
  const a = s.result.assignments.find(x => x.pointId === 'ie');
  assert(a.ferry, 'Dublin assignment has no ferry route');
  assert(s.result.ferrySummary.length === 1 && s.result.ferrySummary[0].fareCost > 0, 'ferry summary missing');
  assert(s.result.centers[0].land === 'GB', 'site should stay in GB');
});

t('parcel zones: Highlands, NI, mainland, ROI', () => {
  assert(calc.parcelZoneOf({ postcode: 'IV1', country: 'GB' }) === 'highlands_islands');
  assert(calc.parcelZoneOf({ postcode: 'BT1', country: 'GB' }) === 'ni_offshore');
  assert(calc.parcelZoneOf({ postcode: 'MK10', country: 'GB' }) === 'mainland');
  assert(calc.parcelZoneOf({ postcode: 'D01', country: 'IE' }) === 'roi');
});

t('metric display conversions round-trip', () => {
  assert(near(calc.toDisplayDistance(100, UKCFG), 160.9344, 1e-6), 'mi→km');
  assert(near(calc.fromDisplayDistance(160.9344, UKCFG), 100, 1e-6), 'km→mi');
  assert(near(calc.fromDisplayRate(calc.toDisplayRate(3.5, UKCFG), UKCFG), 3.5, 1e-9), 'rate');
  assert(calc.distanceUnit(UKCFG) === 'km' && calc.currencyOf(UKCFG).code === 'GBP', 'units');
  assert(calc.currencyOf({ ...UKCFG, currency: 'EUR' }).code === 'EUR', 'EUR selectable');
});

t('UK & IE demo solves end to end with ferry legs', () => {
  const s = calc.solveScenario(calc.demoPointsFor('uk_ie'), UKCFG, { stability: false });
  assert(s.ok && s.k >= 1, 'solve failed');
  assert(s.result.ferrySummary.length >= 1, 'no ferry legs in an all-island demo');
});

t('Cost Model facts carry region, currency and internal unit', () => {
  const s = calc.solveScenario(calc.demoPointsFor('uk_ie'), UKCFG, { stability: false });
  const f = calc.buildCostModelFacts(s, UKCFG, { scenarioId: 1, scenarioName: 'x' });
  assert(f.region === 'uk_ie' && f.currency === 'GBP' && f.distanceUnitInternal === 'mi', 'units missing');
  assert(f.nCenters === s.k && f.networkCost === s.result.networkCost, 'totals mismatch');
});

// ---- ingest ----
t('ingest UK: auto-detects postcode + volume, excludes unresolvable rows with a reason', () => {
  const aoa = [['Customer', 'Postcode', 'Tonnes'], ['A', 'MK10 0AA', 10], ['B', 'D01 F5P2', 5], ['C', 'ZZ99 9ZZ', 4], ['D', 'BT1 1AA', 0]];
  const m = ingest.autoDetectMapping(aoa, aoa[0], 'uk_ie');
  assert(ingest.mappingIsValid(m), 'mapping invalid');
  const r = ingest.rowsToPoints(aoa, m, { hasHeader: true, region: 'uk_ie' });
  assert(r.loaded === 2, `loaded ${r.loaded}`);
  const ex = r.points.filter(p => p.type === 'excluded');
  assert(ex.length === 2 && ex.every(p => p.excludedReason), 'excluded rows need a reason');
});

t('ingest US: lat/lng columns load without a lookup', () => {
  const aoa = [['name', 'latitude', 'longitude', 'lbs'], ['X', 40.7, -74, 1000], ['Y', 34.05, -118.2, 500]];
  const m = ingest.autoDetectMapping(aoa, aoa[0], 'us');
  const r = ingest.rowsToPoints(aoa, m, { hasHeader: true, region: 'us' });
  assert(r.loaded === 2 && r.excluded === 0, `loaded ${r.loaded} excluded ${r.excluded}`);
});

console.log('');
if (failures.length) console.error(failures.join('\n'));
console.log(`test-orbit-overhaul: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
