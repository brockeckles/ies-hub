/**
 * cost-model/calc.drivers.js — the volume driver register (2026-12-08).
 *
 * Brock ruling 2026-12-08 (doc "COST volume flow — trace and redesign"):
 * one centralized set of volume drivers feeds labor AND billing. Labor
 * lines link to a driver LIVE (reverses the July copy-at-selection ruling);
 * a value that departs from its driver is an OVERRIDE — an audited
 * exception with a required reason, who and when, flagged stale when the
 * driver moves after it was made.
 *
 * PURE. No DOM, no model mutation (helpers return new arrays). Phase 1
 * engine layer: nothing in the pages reads this yet.
 *
 * Driver ids: `<channelKey>:<figure>`, plus `__all__:<figure>` sums across
 * outbound channels. Figures:
 *   orders, lines, units                     — shipped
 *   eachesPicked, casesPicked, palletsPicked — by the channel's pick mix
 *   ordersPacked                             — orders carrying each picks
 *   returnsHandled                           — handling units (eaches back as
 *                                              eaches, cases as cases)
 *   replenMoves                              — cases replenished to forward
 *                                              pick (eaches picked ÷ units per case)
 *   palletsShipped                           — outbound pallets (cases picked ÷
 *                                              cases per pallet + pallets picked)
 *   unitsReceived, palletsReceived, casesReceived — by the inbound profile
 *
 * New optional channel fields (defaults keep every existing model valid):
 *   channel.pickMix = { each, case, pallet }   shares of UNITS, sum 1
 *     default: full-case channels (units per line ≥ units per case) pick
 *     cases, everything else picks eaches — the same rule as the returns fix.
 *   channel.inboundProfile = { palletizedShare, unitsPerCase, casesPerPallet }
 *     default: 100% palletized at the channel's own case/pallet factors.
 *
 * @module tools/cost-model/calc.drivers
 */

import {
  getChannels, getOutboundChannels, getChannelPrimaryIn,
  channelPickMix as _pickMix, channelInboundProfile as _inboundProfile,
  liveDriverOverride, channelFamilySlices, sliceFigures, channelFigureFromSlices,
  FAMILY_FIGURES, FAMILY_OTHER, FAMILY_SEP,
} from './calc.channels.js?v=20261208-v5w';

const DEFAULT_CONV = { unitsPerCase: 12, casesPerPallet: 40, linesPerOrder: 2, unitsPerLine: 5 };

export const DRIVER_FIGURES = [
  'orders', 'lines', 'units',
  'eachesPicked', 'casesPicked', 'palletsPicked', 'ordersPacked',
  'returnsHandled', 'replenMoves', 'palletDrops', 'palletsShipped',
  'unitsReceived', 'palletsReceived', 'casesReceived',
];

export const DRIVER_LABELS = {
  orders: 'orders shipped', lines: 'order lines', units: 'units shipped',
  eachesPicked: 'eaches picked', casesPicked: 'cases picked', palletsPicked: 'pallets picked',
  ordersPacked: 'orders packed', returnsHandled: 'returns handled',
  replenMoves: 'cases replenished to forward pick', palletDrops: 'pallet drops to case pick', palletsShipped: 'pallets shipped',
  serviceUnits: 'service volume', components: 'kit components picked',
  storageLocations: 'storage locations (CUBE)', locationsCounted: 'locations cycle-counted',
  unitsReceived: 'units received', palletsReceived: 'pallets received', casesReceived: 'cases received (floor-loaded)',
};

export const ALL = '__all__';

/** Reasons an override may carry. `other` requires a note. */
export const OVERRIDE_REASONS = [
  'client_data',        // client supplied a different figure
  'site_observation',   // measured on site / time study
  'contract_term',      // fixed by contract (minimums, caps)
  'phased_volume',      // volume phased in differently from the profile
  'other',
];

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Pick mix and inbound profile — defined in calc.channels so every
 *  consumer (generators, returns, inbound) reads the same rule. */
export const channelPickMix = _pickMix;
export const channelInboundProfile = _inboundProfile;

export { FAMILY_FIGURES, FAMILY_OTHER, FAMILY_SEP };

function channelDrivers(model, channel) {
  const conv = { ...DEFAULT_CONV, ...(channel.conversions || {}) };
  const a = channel.assumptions || {};
  const upc = num(conv.unitsPerCase) || 12;
  const cpp = num(conv.casesPerPallet) || 40;
  const units = getChannelPrimaryIn(channel, 'units');
  const orders = getChannelPrimaryIn(channel, 'orders');
  const lines = getChannelPrimaryIn(channel, 'lines');
  const mix = channelPickMix(channel);
  const ret = num(a.returnsPercent) / 100;
  const ib = channelInboundProfile(channel);
  const unitsIn = units * (num(a.inboundOutboundRatio) || 1);
  const slices = channelFamilySlices(model, channel);
  const split = slices.length > 1 || !!slices[0].familyKey;
  // Pack-dependent figures sum the family slices (each at its own case
  // pack); without families this is the channel's own profile, unchanged.
  const S = (fig) => channelFigureFromSlices(model, channel, fig);
  const eaches = units * mix.each;
  const cases = S('casesPicked');
  const pallets = S('palletsPicked');
  const name = channel.name || channel.key;
  const f = (figure, value, formula, inputs) => ({
    id: channel.key + ':' + figure, channelKey: channel.key, channelName: name, familyKey: null, figure,
    label: name + ' · ' + DRIVER_LABELS[figure], value, formula: split && FAMILY_FIGURES.includes(figure) && !['units', 'lines', 'eachesPicked', 'unitsReceived'].includes(figure) ? 'sum of the SKU families (each at its own pack and returns rate)' : formula, inputs,
  });
  const out = [
    f('orders', orders, 'primary volume in orders', { orders }),
    f('lines', lines, 'orders × lines per order', { orders, linesPerOrder: num(conv.linesPerOrder) }),
    f('units', units, 'orders × lines per order × units per line', { orders, unitsPerLine: num(conv.unitsPerLine) }),
    f('eachesPicked', eaches, 'units × each share', { units, eachShare: mix.each }),
    f('casesPicked', cases, 'units × case share ÷ units per case', { units, caseShare: mix.case, unitsPerCase: upc }),
    f('palletsPicked', pallets, 'units × pallet share ÷ units per pallet', { units, palletShare: mix.pallet, unitsPerPallet: upc * cpp }),
    f('ordersPacked', mix.each > 0 ? orders : 0, 'orders, when the channel each-picks', { orders, eachShare: mix.each }),
    f('returnsHandled', S('returnsHandled'), '(eaches + cases + pallets picked) × returns %', { eaches, cases, pallets, returnsPct: ret * 100 }),
    f('replenMoves', S('replenMoves'), 'eaches picked ÷ units per case', { eaches, unitsPerCase: upc }),
    f('palletDrops', S('palletDrops'), 'cases picked ÷ cases per pallet', { cases, casesPerPallet: cpp }),
    f('palletsShipped', S('palletsShipped'), 'cases picked ÷ cases per pallet + pallets picked', { cases, casesPerPallet: cpp, pallets }),
    f('unitsReceived', unitsIn, 'units × inbound:outbound ratio', { units, ratio: num(a.inboundOutboundRatio) || 1 }),
    f('palletsReceived', S('palletsReceived'), 'units received × palletized share ÷ units per inbound pallet', { unitsIn, palletizedShare: ib.palletizedShare, unitsPerPallet: ib.unitsPerCase * ib.casesPerPallet }),
    f('casesReceived', S('casesReceived'), 'units received × floor-loaded share ÷ units per inbound case', { unitsIn, floorShare: 1 - ib.palletizedShare, unitsPerCase: ib.unitsPerCase }),
  ];
  if (split) {
    for (const sl of slices) {
      const v = sliceFigures(channel, sl);
      const fam = sl.familyName;
      for (const fig of FAMILY_FIGURES) {
        out.push({
          id: channel.key + FAMILY_SEP + sl.familyKey + ':' + fig, channelKey: channel.key, channelName: name,
          familyKey: sl.familyKey, familyName: fam, figure: fig,
          label: name + ' · ' + fam + ' · ' + DRIVER_LABELS[fig], value: v[fig],
          formula: fig === 'units' ? 'channel units × family share' : 'this family’s share of ' + DRIVER_LABELS[fig] + ' at its own pack',
          inputs: { share: sl.share, unitsPerCase: sl.unitsPerCase, casesPerPallet: sl.casesPerPallet, returnsPct: sl.returnsPct },
        });
      }
    }
  }
  return out;
}

/**
 * The register: every driver per outbound channel plus `__all__` sums.
 * @returns {{ drivers: Array, byId: Object<string, Object> }}
 */
export function buildDriverRegister(model) {
  const outbound = getOutboundChannels(model || {});
  const drivers = [];
  for (const ch of outbound) drivers.push(...channelDrivers(model, ch));
  // Audited driver overrides (Volumes page) replace the derived value; the
  // derived figure rides along so the gap and staleness stay visible.
  for (const d of drivers) {
    d.derivedValue = d.value;
    const ov = liveDriverOverride(model, d.id);
    if (ov && Number.isFinite(Number(ov.value))) {
      d.value = Number(ov.value);
      d.override = ov;
      d.stale = Number(ov.driverValue) > 0 && Math.abs(d.derivedValue - Number(ov.driverValue)) / Number(ov.driverValue) > STALE_TOLERANCE;
    }
  }
  // A channel with families: its pack-dependent figures already sum the
  // slices (calc.channels honors family overrides); keep derivedValue as the
  // un-overridden sum so the gap stays visible.
  for (const d of drivers) {
    if (d.familyKey || d.override) continue;
    const fams = drivers.filter(x => x.familyKey && x.channelKey === d.channelKey && x.figure === d.figure);
    if (fams.length && fams.some(x => x.override)) d.derivedValue = fams.reduce((s, x) => s + x.derivedValue, 0);
  }
  const chanParts = (fig) => drivers.filter(d => d.figure === fig && !d.familyKey);
  for (const fig of DRIVER_FIGURES) {
    const parts = chanParts(fig);
    drivers.push({
      id: ALL + ':' + fig, channelKey: ALL, channelName: 'All channels', familyKey: null, figure: fig,
      label: 'All channels · ' + DRIVER_LABELS[fig],
      value: parts.reduce((s, d) => s + d.value, 0),
      formula: 'sum across channels', inputs: Object.fromEntries(parts.map(d => [d.channelKey, d.value])),
      derivedValue: parts.reduce((s, d) => s + d.derivedValue, 0),
    });
  }
  // A family across every channel it ships through (Brock: families cut
  // across channels) — e.g. "All channels · Apparel · eaches picked".
  const famKeys = [...new Set(drivers.filter(d => d.familyKey).map(d => d.familyKey))];
  for (const fk of famKeys) {
    for (const fig of FAMILY_FIGURES) {
      const parts = drivers.filter(d => d.familyKey === fk && d.figure === fig && d.channelKey !== ALL);
      if (!parts.length) continue;
      drivers.push({
        id: ALL + FAMILY_SEP + fk + ':' + fig, channelKey: ALL, channelName: 'All channels', familyKey: fk,
        familyName: parts[0].familyName, figure: fig,
        label: 'All channels · ' + parts[0].familyName + ' · ' + DRIVER_LABELS[fig],
        value: parts.reduce((s, d) => s + d.value, 0),
        formula: 'sum across channels', inputs: Object.fromEntries(parts.map(d => [d.channelKey, d.value])),
        derivedValue: parts.reduce((s, d) => s + d.derivedValue, 0),
      });
    }
  }
  drivers.push(...inventoryDrivers(model));
  drivers.push(...serviceDrivers(model, Object.fromEntries(drivers.map(d => [d.id, d]))));
  const byId = Object.fromEntries(drivers.map(d => [d.id, d]));
  return { drivers, byId };
}

/**
 * VAS / service materials (2026-12-08, Brock: "keep working the backlog" —
 * the old VAS section and Services modelled the same work). A service with a
 * materials cost per unit owns one VAS cost line whose volume IS the
 * service driver, so the summary, monthly P&L and pricing buckets (which all
 * read `vasLines`) follow the service. Hand-made VAS lines (no `_svc`) are
 * left untouched. Pure: returns { vasLines, changed }.
 */
export function syncServiceCostLines(model, reg) {
  reg = reg || buildDriverRegister(model);
  const cur = Array.isArray(model?.vasLines) ? model.vasLines : [];
  const svcs = Array.isArray(model?.services) ? model.services : [];
  const manual = cur.filter(l => !l || !l._svc);
  const owned = [];
  for (const sv of svcs) {
    const cpu = num(sv?.costPerUnit);
    const d = sv && reg.byId['svc:' + sv.key];
    if (!d || !(cpu > 0)) continue;
    const prev = cur.find(l => l && l._svc === sv.key) || {};
    owned.push({ ...prev, service: (sv.name || 'Service') + ' — materials', rate: cpu, volume: Math.round(d.value), _svc: sv.key,
      pricing_bucket: sv.pricing_bucket || prev.pricing_bucket || null });
  }
  const next = manual.concat(owned);
  const changed = JSON.stringify(next) !== JSON.stringify(cur);
  return { vasLines: changed ? next : cur, changed };
}

/**
 * Answer-first bucket assignment (2026-12-08, review doc: "buckets are
 * assigned automatically"). Only lines WITHOUT a pricing_bucket are touched.
 * A labor line on a driver goes to the variable bucket that bills in the
 * driver's unit (name match on the work preferred); everything else uses
 * calc.suggestBucket via the injected `suggest` fn (calc.js stays the owner
 * of the keyword rules). Pure: returns { model, assigned }.
 */
export function autoBucketUnassigned(model, suggest, reg) {
  const buckets = Array.isArray(model?.pricingBuckets) ? model.pricingBuckets : [];
  if (!buckets.length) return { model, assigned: 0 };
  reg = reg || buildDriverRegister(model);
  let assigned = 0;
  const out = { ...model };
  const byUnit = (unit, name) => {
    const cands = buckets.filter(b => b && b.type !== 'fixed' && _bucketUnit(b.uom) === unit);
    if (!cands.length) return null;
    const n = String(name || '').toLowerCase();
    const hit = cands.find(b => String(b.name || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 4).some(w => n.includes(w)));
    return (hit || (cands.length === 1 ? cands[0] : null))?.id || null;
  };
  const sweep = (key, type) => {
    const arr = Array.isArray(model?.[key]) ? model[key] : null;
    if (!arr || !arr.some(l => l && !l.pricing_bucket)) return;
    out[key] = arr.map(l => {
      if (!l || l.pricing_bucket) return l;
      let id = null;
      const d = l.driver ? reg.byId[l.driver] : null;
      if (d) id = byUnit(d.unit || FIGURE_UNIT[d.figure], (l.activity_name || '') + ' ' + (d.label || ''));
      if (!id && typeof suggest === 'function') id = suggest(l, type, buckets);
      if (!id) return l;
      assigned++;
      return { ...l, pricing_bucket: id };
    });
  };
  sweep('laborLines', 'labor');
  sweep('indirectLaborLines', 'indirectLabor');
  sweep('equipmentLines', 'equipment');
  sweep('overheadLines', 'overhead');
  sweep('vasLines', 'vas');
  sweep('startupLines', 'startup');
  return { model: assigned ? out : model, assigned };
}

// ─── Inventory work: cycle counts from CUBE (2026-12-08) ───────────────
// Brock: inventory-driven work scales with locations, not throughput. A
// linked CUBE design supplies storage positions (+ shelving locations);
// counts per year is a deal input (model.inventory.cycleCountsPerYear,
// default 4). Site-level drivers, no channel split.
export const DEFAULT_CYCLE_COUNTS_PER_YEAR = 4;
function inventoryDrivers(model) {
  const f = model?.linkedWscFacts || {};
  const locs = num(f.positions?.grossPositions) + num(f.shelving?.locationsRequired);
  if (!(locs > 0)) return [];
  const per = model?.inventory?.cycleCountsPerYear != null && model.inventory.cycleCountsPerYear !== '' ? num(model.inventory.cycleCountsPerYear) : DEFAULT_CYCLE_COUNTS_PER_YEAR;
  const mk = (figure, value, formula, inputs) => {
    const id = ALL + ':' + figure;
    const d = { id, channelKey: ALL, channelName: 'Inventory', familyKey: null, figure, label: 'Inventory · ' + DRIVER_LABELS[figure], value, derivedValue: value, formula, inputs };
    const ov = liveDriverOverride(model, id);
    if (ov && Number.isFinite(Number(ov.value))) {
      d.value = Number(ov.value); d.override = ov;
      d.stale = Number(ov.driverValue) > 0 && Math.abs(d.derivedValue - Number(ov.driverValue)) / Number(ov.driverValue) > STALE_TOLERANCE;
    }
    return d;
  };
  return [
    mk('storageLocations', locs, 'storage positions + shelving locations in the linked CUBE design', { positions: num(f.positions?.grossPositions), shelving: num(f.shelving?.locationsRequired) }),
    mk('locationsCounted', locs * per, 'storage locations × cycle counts per year', { locations: locs, countsPerYear: per }),
  ];
}

// ─── Services: VAS, kitting and other rate-based work (2026-12-08) ───────
//
// Brock: "what about replenishing a pick line, kitting, VAS?" A service is
// its own driver, defined as a rate on a figure the model already has, or
// as a fixed annual count the client supplied:
//   model.services = [{ key, name,
//     channelKey: '<channel>' | '__all__', familyKey?: '<family>',
//     basis: 'orders' | 'units' | 'cases' | 'lines' | 'fixed',
//     rate:  % of the basis (basis ≠ fixed) | annual count (basis = fixed),
//     componentsPerKit?: n }]          // a kit: also emits components picked
// Driver ids: `svc:<key>` (service volume) and `svc:<key>:components`.

export const SERVICE_BASES = ['orders', 'units', 'cases', 'lines', 'fixed'];
const BASIS_FIGURE = { orders: 'orders', units: 'units', cases: 'casesPicked', lines: 'lines' };
const BASIS_UNIT = { orders: 'orders', units: 'units', cases: 'cases', lines: 'lines', fixed: 'units' };

function serviceDrivers(model, byId) {
  const list = Array.isArray(model?.services) ? model.services : [];
  const out = [];
  const chans = getOutboundChannels(model || {});
  for (const sv of list) {
    if (!sv || !sv.key) continue;
    const ck = sv.channelKey && sv.channelKey !== ALL && chans.some(c => c.key === sv.channelKey) ? sv.channelKey : ALL;
    const fk = sv.familyKey || null;
    const basis = SERVICE_BASES.includes(sv.basis) ? sv.basis : 'orders';
    const rate = num(sv.rate);
    let baseVal = 0, baseLabel = '', baseId = null;
    if (basis !== 'fixed') {
      const fig = BASIS_FIGURE[basis];
      // Orders don't split by family: a family-scoped order service takes
      // the family's share of units as its share of orders.
      const fid = fk ? ck + FAMILY_SEP + fk + ':' + fig : null;
      if (fid && byId[fid]) baseId = fid;
      else if (fk && basis === 'orders' && byId[ck + FAMILY_SEP + fk + ':units'] && byId[ck + ':units']?.value > 0) {
        baseVal = byId[ck + ':orders'].value * byId[ck + FAMILY_SEP + fk + ':units'].value / byId[ck + ':units'].value;
        baseLabel = byId[ck + FAMILY_SEP + fk + ':units'].label.replace(/ · units shipped$/, '') + ' · orders (by unit share)';
      } else baseId = ck + ':' + fig;
      if (baseId && byId[baseId]) { baseVal = byId[baseId].value; baseLabel = byId[baseId].label; }
    }
    const derived = basis === 'fixed' ? rate : baseVal * rate / 100;
    const name = sv.name || 'Service';
    const mk = (id, figure, value, formula, inputs, unit) => {
      const d = { id, channelKey: ck, channelName: 'Services', familyKey: fk, serviceKey: sv.key, figure, unit,
        label: name + (figure === 'components' ? ' · components picked' : ''), value, derivedValue: value, formula, inputs };
      const ov = liveDriverOverride(model, id);
      if (ov && Number.isFinite(Number(ov.value))) {
        d.value = Number(ov.value); d.override = ov;
        d.stale = Number(ov.driverValue) > 0 && Math.abs(d.derivedValue - Number(ov.driverValue)) / Number(ov.driverValue) > STALE_TOLERANCE;
      }
      return d;
    };
    const svd = mk('svc:' + sv.key, 'serviceUnits', derived,
      basis === 'fixed' ? 'fixed annual volume (client figure)' : rate + '% of ' + baseLabel,
      basis === 'fixed' ? { annual: rate } : { base: baseVal, ratePct: rate }, BASIS_UNIT[basis]);
    out.push(svd);
    const cpk = num(sv.componentsPerKit);
    if (cpk > 0) out.push(mk('svc:' + sv.key + ':components', 'components', svd.value * cpk, 'kits × components per kit', { kits: svd.value, componentsPerKit: cpk }, 'units'));
  }
  return out;
}

// ─── Overrides: audited exceptions ──────────────────────────────────────

const STALE_TOLERANCE = 0.005; // driver moved > 0.5% since the override was made

/**
 * Record an override. Returns a NEW overrides array; throws on a missing
 * reason (or `other` without a note) — exceptions must be explained.
 * target = { kind: 'line', key: <line_id>, field: 'volume' } |
 *          { kind: 'driver', key: <driver id> }
 */
export function addOverride(overrides, { target, value, driverValue, reason, note = '', by, at }) {
  if (!target || !target.kind || !target.key) throw new Error('override needs a target');
  if (!OVERRIDE_REASONS.includes(reason)) throw new Error('override needs a reason');
  if (reason === 'other' && !String(note).trim()) throw new Error('override reason "other" needs a note');
  if (!Number.isFinite(Number(value))) throw new Error('override value must be a number');
  const list = Array.isArray(overrides) ? overrides : [];
  const prior = list.map(o => (sameTarget(o.target, target) && !o.clearedAt ? { ...o, supersededAt: at } : o));
  return prior.concat([{
    id: 'ovr_' + (list.length + 1) + '_' + String(at || ''),
    target: { ...target }, value: Number(value), driverValue: Number(driverValue) || 0,
    reason, note: String(note || ''), by: by || 'unknown', at: at || null,
  }]);
}

/** Clear the live override on a target (history is kept). */
export function clearOverride(overrides, target, { by, at } = {}) {
  return (overrides || []).map(o => (sameTarget(o.target, target) && !o.clearedAt && !o.supersededAt
    ? { ...o, clearedAt: at || null, clearedBy: by || 'unknown' } : o));
}

function sameTarget(a, b) {
  return a && b && a.kind === b.kind && a.key === b.key && (a.field || '') === (b.field || '');
}

/** The one live override on a target, or null. */
export function liveOverride(overrides, target) {
  return (overrides || []).find(o => sameTarget(o.target, target) && !o.clearedAt && !o.supersededAt) || null;
}

/**
 * A labor line's volume, resolved against the register.
 * line.driver = driver id (live link). Returns
 *   { value, source: 'driver' | 'override' | 'unlinked', driverValue,
 *     gapPct, override, stale }
 * 'unlinked' = no driver chosen yet (legacy typed volume) — Review lists it.
 */
export function resolveLineVolume(line, register, overrides) {
  const d = line && line.driver ? register.byId[line.driver] : null;
  const driverValue = d ? d.value : null;
  const ov = line && line.line_id ? liveOverride(overrides, { kind: 'line', key: line.line_id, field: 'volume' }) : null;
  if (ov) {
    const stale = driverValue != null && ov.driverValue > 0
      && Math.abs(driverValue - ov.driverValue) / ov.driverValue > STALE_TOLERANCE;
    return { value: ov.value, source: 'override', driverValue, gapPct: gap(ov.value, driverValue), override: ov, stale };
  }
  if (d) return { value: driverValue, source: 'driver', driverValue, gapPct: 0, override: null, stale: false };
  return { value: num(line && line.volume), source: 'unlinked', driverValue: null, gapPct: null, override: null, stale: false };
}

function gap(v, d) { return d ? (v - d) / d * 100 : null; }

/** Rows for Review's Exceptions table: every live override + every unlinked line. */
export function exceptionRows(model, register) {
  const reg = register || buildDriverRegister(model);
  const rows = [];
  // Driver overrides (Volumes page) first: they move every line on the driver.
  for (const d of reg.drivers) {
    if (!d.override) continue;
    const o = d.override;
    rows.push({
      kind: 'driver', line: d.label, driverId: d.id, lineIndex: null,
      value: d.value, driverValue: d.derivedValue, gapPct: gap(d.value, d.derivedValue), stale: !!d.stale,
      reason: o.reason || null, note: o.note || '', by: o.by || null, at: o.at || null,
    });
  }
  (model?.laborLines || []).forEach((l, i) => {
    const r = resolveLineVolume(l, reg, model?.volumeOverrides);
    if (r.source === 'driver') return;
    rows.push({
      kind: r.source, line: l.activity_name || 'line ' + (i + 1), lineIndex: i,
      value: r.value, driverValue: r.driverValue, gapPct: r.gapPct, stale: r.stale,
      reason: r.override?.reason || null, note: r.override?.note || '', by: r.override?.by || null, at: r.override?.at || null,
    });
  });
  return rows;
}

// ─── Migration: existing typed lines → nearest driver ───────────────────

const LINE_RULES = [
  [/each pick|piece pick|unit pick/i, 'eachesPicked'],
  [/case pick/i, 'casesPicked'],
  [/pallet pick|full pallet/i, 'palletsPicked'],
  [/pack/i, 'ordersPacked'],
  [/cycle ?count|inventory count|physical count/i, 'locationsCounted'],
  [/case.*replen|replen.*case pick|pallet drop|let.?down/i, 'palletDrops'],
  [/replen/i, 'replenMoves'],
  [/return/i, 'returnsHandled'],
  [/receiv|unload/i, 'palletsReceived'],
  [/stage|load/i, 'palletsShipped'],
  [/putaway|put-away/i, 'palletsReceived'],
];

/**
 * Suggest a driver for each existing line from its name and the channel
 * words in it (DTC / B2B / retail…), and report the gap between the typed
 * volume and the driver. Nothing is changed — the migration UI shows this
 * and the designer confirms, overrides (with a reason) or picks another.
 */
export function suggestLineDrivers(model, register) {
  const reg = register || buildDriverRegister(model);
  const chans = getChannels(model || {}).filter(c => c.primary?.activity !== 'returns');
  const channelFor = (name) => {
    const n = String(name || '').toLowerCase();
    const hit = chans.find(c => {
      const words = String(c.name || c.key).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3);
      return words.some(w => n.includes(w));
    });
    return hit ? hit.key : ALL;
  };
  const fams = Array.isArray(model?.skuFamilies) ? model.skuFamilies.filter(f => f && f.key && f.name) : [];
  const familyFor = (name) => {
    const n = String(name || '').toLowerCase();
    const hit = fams.find(f => String(f.name).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3).some(w => n.includes(w)));
    return hit ? hit.key : null;
  };
  const svcs = Array.isArray(model?.services) ? model.services.filter(x => x && x.key && x.name) : [];
  const serviceFor = (name) => {
    const n = String(name || '').toLowerCase();
    const hit = svcs.find(x => String(x.name).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4).some(w => n.includes(w)));
    return hit && reg.byId['svc:' + hit.key] ? 'svc:' + hit.key : null;
  };
  return (model?.laborLines || []).map((l, i) => {
    const sid = serviceFor(l.activity_name);
    if (sid) { const d = reg.byId[sid]; return { lineIndex: i, line: l.activity_name, driver: sid, driverLabel: d.label, driverValue: d.value, typed: num(l.volume), gapPct: gap(num(l.volume), d.value) }; }
    const rule = LINE_RULES.find(([re]) => re.test(l.activity_name || ''));
    if (!rule) return { lineIndex: i, line: l.activity_name, driver: null, driverValue: null, typed: num(l.volume), gapPct: null };
    const figure = rule[1];
    // Receiving/returns are site-wide; picks and packs follow the channel named on the line.
    const ck = (figure === 'returnsHandled' || figure === 'palletsReceived') ? ALL : channelFor(l.activity_name);
    // A family named on the line ("Each Pick — Fragrance") narrows it.
    const fk = familyFor(l.activity_name);
    let id = ck + (fk ? FAMILY_SEP + fk : '') + ':' + figure;
    if (!reg.byId[id]) id = ck + ':' + figure;
    if (!reg.byId[id]) id = ALL + ':' + figure;
    const d = reg.byId[id];
    return { lineIndex: i, line: l.activity_name, driver: id, driverLabel: d.label, driverValue: d.value, typed: num(l.volume), gapPct: gap(num(l.volume), d.value) };
  });
}

// ─── Sync: keep linked lines in step with their drivers ─────────────────

/**
 * Returns { laborLines, changed } — a NEW array where every linked line
 * (driver set, or a live override) carries its resolved volume, with
 * annual_hours rescaled by the same ratio so any allowance already baked
 * into the hours (PF&D haircut, manual tweak) is kept. Unlinked lines are
 * returned untouched. Pure: the caller decides whether to adopt the array.
 */
export function syncLinkedLines(model, register) {
  const reg = register || buildDriverRegister(model);
  const ovs = model?.volumeOverrides || [];
  let changed = false;
  const laborLines = (model?.laborLines || []).map((l) => {
    const r = resolveLineVolume(l, reg, ovs);
    if (r.source === 'unlinked') return l;
    const oldVol = num(l.volume);
    const newVol = r.value;
    if (Math.abs(newVol - oldVol) < 0.5) return l;
    changed = true;
    const uph = num(l.base_uph);
    const oldHrs = num(l.annual_hours);
    const hrs = oldVol > 0 && oldHrs > 0 ? oldHrs * (newVol / oldVol) : (uph > 0 ? newVol / uph : 0);
    return { ...l, volume: newVol, annual_hours: hrs };
  });
  return { laborLines, changed };
}

// ─── Phase 2: billing on drivers ───────────────────────────────────────

/** The unit each driver figure counts, in bucket-UOM vocabulary. */
export const FIGURE_UNIT = {
  orders: 'orders', ordersPacked: 'orders', lines: 'lines',
  units: 'units', eachesPicked: 'units', unitsReceived: 'units', returnsHandled: 'units',
  casesPicked: 'cases', replenMoves: 'cases', casesReceived: 'cases',
  palletsPicked: 'pallets', palletsReceived: 'pallets', palletsShipped: 'pallets', palletDrops: 'pallets',
  components: 'units', storageLocations: 'locations', locationsCounted: 'locations',
};

function _bucketUnit(uom) {
  const u = String(uom || '').toLowerCase().trim();
  if (!u || u === 'each' || u === 'eaches' || u === 'unit' || u === 'units') return 'units';
  if (u === 'case' || u === 'cases') return 'cases';
  if (u === 'pallet' || u === 'pallets') return 'pallets';
  if (u === 'order' || u === 'orders') return 'orders';
  if (u === 'line' || u === 'lines') return 'lines';
  return u;
}

/**
 * The volume a variable pricing bucket bills on (2026-12-08, Brock — "rates
 * bill on their lines' drivers"). In order:
 *   1. bucket.billingDriver — an explicit driver id the designer chose;
 *   2. 'driver'  — the drivers of the labor lines routed to the bucket, when
 *      every one counts the bucket's unit (unique drivers summed; an
 *      all-channels driver absorbs its per-channel siblings);
 *   3. 'channel' — the bucket's unit from the channels those lines run on
 *      (e.g. Outbound bills per ORDER but its line runs on pallets shipped);
 *   4. 'all'     — every outbound channel in the bucket's unit (the
 *      pre-Phase-2 rule; buckets with no linked labor, e.g. Storage).
 * Returns { volume, kind, label, driverIds }.
 */
export function bucketBillingVolume(model, bucket, register) {
  const reg = register || buildDriverRegister(model);
  const unit = _bucketUnit(bucket?.uom);
  const allChannels = () => getOutboundChannels(model || {}).reduce((s, c) => s + getChannelPrimaryIn(c, unit), 0);
  if (bucket?.billingDriver && reg.byId[bucket.billingDriver]) {
    const d = reg.byId[bucket.billingDriver];
    return { volume: d.value, kind: 'driver', label: d.label, driverIds: [d.id], explicit: true };
  }
  const ids = [...new Set((model?.laborLines || [])
    .filter(l => l && l.pricing_bucket === bucket?.id && l.driver && reg.byId[l.driver])
    .map(l => l.driver))];
  if (!ids.length) return { volume: allChannels(), kind: 'all', label: 'all channels · ' + unit, driverIds: [] };
  // An all-channels driver absorbs its per-channel siblings (same figure;
  // a whole-figure one absorbs every family of it too).
  const allDs = ids.map(id => reg.byId[id]).filter(d => d.channelKey === ALL);
  const absorbed = (d) => (d.channelKey !== ALL && allDs.some(x => x.figure === d.figure && (!x.familyKey || x.familyKey === d.familyKey)))
    || (!!d.familyKey && ids.includes(d.channelKey + ':' + d.figure));
  const kept = ids.filter(id => !absorbed(reg.byId[id]));
  if (kept.every(id => (reg.byId[id].unit || FIGURE_UNIT[reg.byId[id].figure]) === unit)) {
    return {
      volume: kept.reduce((s, id) => s + reg.byId[id].value, 0), kind: 'driver',
      label: kept.map(id => reg.byId[id].label).join(' + '), driverIds: kept,
    };
  }
  const chKeys = new Set();
  let all = false;
  for (const id of kept) { const ck = reg.byId[id].channelKey; if (ck === ALL) all = true; else chKeys.add(ck); }
  if (all) return { volume: allChannels(), kind: 'all', label: 'all channels · ' + unit, driverIds: kept };
  const chans = getOutboundChannels(model || {}).filter(c => chKeys.has(c.key));
  return {
    volume: chans.reduce((s, c) => s + getChannelPrimaryIn(c, unit), 0), kind: 'channel',
    label: chans.map(c => (c.name || c.key) + ' · ' + unit).join(' + '), driverIds: kept,
  };
}

/** A pricing lock is live only on the model it was taken on (a clone is a
 *  new project row, so it re-derives until it is approved itself). */
export function livePricingLock(model) {
  const lk = model?.pricingLock;
  if (!lk || !lk.rates || typeof lk.rates !== 'object') return null;
  if (lk.projectId != null && model?.id != null && String(lk.projectId) !== String(model.id)) return null;
  return lk;
}

/** Build the lock record at approval from the enriched buckets in force. */
export function buildPricingLock(model, enrichedBuckets, { by, at } = {}) {
  const rates = {};
  const basis = {};
  for (const b of enrichedBuckets || []) {
    if (!b || !b.id) continue;
    rates[b.id] = Number(b.rate) || 0;
    basis[b.id] = { annualVolume: Number(b.annualVolume) || 0, label: b.billingBasis?.label || null };
  }
  return { projectId: model?.id ?? null, at: at || null, by: by || null, rates, basis };
}

/** For an all-channels driver, the matching per-channel driver id
 *  (same family, if any). */
export function channelSiblingId(d, channelKey) {
  return channelKey + (d.familyKey ? FAMILY_SEP + d.familyKey : '') + ':' + d.figure;
}

// ─── Phase 3: per-line seasonality ─────────────────────────────────────

function _shares(ch) {
  const s = ch?.seasonality?.monthly_shares;
  const arr = Array.isArray(s) && s.length === 12 ? s.map(v => Math.max(0, Number(v) || 0)) : Array(12).fill(1 / 12);
  const sum = arr.reduce((a, b) => a + b, 0);
  return sum > 0 ? arr.map(v => v / sum) : Array(12).fill(1 / 12);
}

/**
 * The monthly curve a labor line works to (2026-12-08, Brock — "seasonality
 * per channel"): its driver's channel curve, or for an all-channels driver
 * the channels' curves weighted by each channel's share of THAT driver
 * (e.g. receiving weights by pallets received, not by units shipped).
 * null for an unlinked line — it keeps the blended deal curve.
 */
export function lineSeasonShares(model, line, register) {
  if (!line || !line.driver) return null;
  const reg = register || buildDriverRegister(model);
  const d = reg.byId[line.driver];
  if (!d) return null;
  // 2026-12-08 (Brock): a SKU family can carry its own monthly curve; lines
  // on that family's drivers (and family-scoped services) staff to it.
  const fam = d.familyKey ? (model?.skuFamilies || []).find(f => f && f.key === d.familyKey) : null;
  const fsh = fam?.seasonality?.monthly_shares;
  if (Array.isArray(fsh) && fsh.length === 12) {
    const t = fsh.reduce((a, v) => a + (Number(v) || 0), 0);
    if (t > 0) return fsh.map(v => (Number(v) || 0) / t);
  }
  const chans = getOutboundChannels(model || {});
  if (d.channelKey !== ALL) {
    const ch = chans.find(c => c.key === d.channelKey);
    return ch ? _shares(ch) : null;
  }
  const parts = chans.map(c => ({ ch: c, w: Math.max(0, reg.byId[channelSiblingId(d, c.key)]?.derivedValue || 0) }));
  const W = parts.reduce((s, p) => s + p.w, 0);
  if (!(W > 0)) return null;
  const out = Array(12).fill(0);
  for (const p of parts) { const sh = _shares(p.ch); for (let m = 0; m < 12; m++) out[m] += sh[m] * p.w / W; }
  return out;
}

/** New array of lines, each linked line carrying `_season` (12 shares). */
export function withLineSeasonality(model, lines, register) {
  const src = Array.isArray(lines) ? lines : (model?.laborLines || []);
  if (!src.some(l => l && l.driver)) return src;
  const reg = register || buildDriverRegister(model);
  return src.map(l => {
    const s = lineSeasonShares(model, l, reg);
    return s ? { ...l, _season: s } : l;
  });
}

// ─── Phase 3: balance checks (Review) ──────────────────────────────────

/**
 * Does the operation cover the volume? Each row: { key, label, ok, detail }.
 * Coverage checks look for at least one labor line on the work a channel
 * generates (directly or via an all-channels driver).
 */
export function balanceChecks(model, register) {
  const reg = register || buildDriverRegister(model);
  const lines = model?.laborLines || [];
  const fmt = (v) => Math.round(v).toLocaleString('en-US');
  const covered = (ck, fig) => lines.some(l => { const d = l.driver ? reg.byId[l.driver] : null; return !!d && d.figure === fig && (d.channelKey === ck || d.channelKey === ALL); });
  const out = [];
  // 1. every line on a driver (or an explained override)
  const unlinked = lines.filter(l => !l.driver && !(l.line_id && liveOverride(model?.volumeOverrides, { kind: 'line', key: l.line_id, field: 'volume' })));
  out.push({ key: 'linked', label: 'Every labor line follows a volume driver', ok: unlinked.length === 0,
    detail: unlinked.length ? unlinked.length + ' typed: ' + unlinked.map(l => l.activity_name).join(', ') : lines.length + ' of ' + lines.length + ' linked' });
  // 2. overrides current
  const stale = reg.drivers.filter(d => d.override && d.stale).map(d => d.label)
    .concat(lines.filter(l => { const r = resolveLineVolume(l, reg, model?.volumeOverrides); return r.source === 'override' && r.stale; }).map(l => l.activity_name));
  out.push({ key: 'stale', label: 'No override has gone stale', ok: stale.length === 0, detail: stale.length ? 'Re-confirm: ' + stale.join(', ') : 'all overrides current' });
  // 3. coverage per channel
  for (const ch of getOutboundChannels(model || {})) {
    const name = ch.name || ch.key;
    const need = [['eachesPicked', 'each picking'], ['casesPicked', 'case picking'], ['palletsPicked', 'pallet picking'], ['ordersPacked', 'packing'], ['palletsReceived', 'receiving'], ['casesReceived', 'floor-loaded receiving']];
    const gaps = need.filter(([fig]) => (reg.byId[ch.key + ':' + fig]?.value || 0) > 0.5 && !covered(ch.key, fig))
      .map(([fig, what]) => what + ' (' + fmt(reg.byId[ch.key + ':' + fig].value) + ' ' + DRIVER_LABELS[fig] + ')');
    out.push({ key: 'cover:' + ch.key, label: name + ': every kind of work has a labor line', ok: gaps.length === 0, detail: gaps.length ? 'No line for ' + gaps.join('; ') : 'picking, packing and receiving covered' });
  }
  // 4. returns: reverse channel = returns generated
  const rev = getChannels(model || {}).find(c => c?.primary?.activity === 'returns');
  const gen = reg.byId[ALL + ':returnsHandled']?.value || 0;
  if (gen > 0.5) {
    const lineOn = covered(ALL, 'returnsHandled') || getOutboundChannels(model || {}).some(c => covered(c.key, 'returnsHandled'));
    const revVal = rev ? Number(rev.primary?.value) || 0 : null;
    const match = revVal == null || Math.abs(revVal - gen) / gen <= 0.01;
    out.push({ key: 'returns', label: 'Returns generated are processed', ok: lineOn && match,
      detail: (lineOn ? '' : 'no labor line on returns handled; ') + (match ? fmt(gen) + ' handling units' : 'reverse channel ' + fmt(revVal) + ' vs ' + fmt(gen) + ' generated') });
  }
  // 5. billing: every variable rate has a volume to bill on
  const vb = (model?.pricingBuckets || []).filter(b => b && b.type !== 'fixed').map(b => ({ b, bv: Number(b.annualVolume) > 0 ? { volume: Number(b.annualVolume), kind: 'typed' } : bucketBillingVolume(model, b, reg) }));
  const zero = vb.filter(x => !(x.bv.volume > 0));
  const onDrivers = vb.filter(x => x.bv.kind === 'driver' || x.bv.kind === 'channel').length;
  if (vb.length) out.push({ key: 'billing', label: 'Every rate has a volume to bill on', ok: zero.length === 0,
    detail: zero.length ? 'No volume: ' + zero.map(x => x.b.name || x.b.id).join(', ') : onDrivers + ' of ' + vb.length + ' variable rates bill on their labor lines\' drivers or channel' });
  return out;
}
