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
  channelReturnsHandled, liveDriverOverride,
} from './calc.channels.js?v=20261208-v5g';

const DEFAULT_CONV = { unitsPerCase: 12, casesPerPallet: 40, linesPerOrder: 2, unitsPerLine: 5 };

export const DRIVER_FIGURES = [
  'orders', 'lines', 'units',
  'eachesPicked', 'casesPicked', 'palletsPicked', 'ordersPacked',
  'returnsHandled', 'replenMoves', 'palletsShipped',
  'unitsReceived', 'palletsReceived', 'casesReceived',
];

export const DRIVER_LABELS = {
  orders: 'orders shipped', lines: 'order lines', units: 'units shipped',
  eachesPicked: 'eaches picked', casesPicked: 'cases picked', palletsPicked: 'pallets picked',
  ordersPacked: 'orders packed', returnsHandled: 'returns handled',
  replenMoves: 'cases replenished to forward pick', palletsShipped: 'pallets shipped',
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

function channelDrivers(channel) {
  const conv = { ...DEFAULT_CONV, ...(channel.conversions || {}) };
  const a = channel.assumptions || {};
  const upc = num(conv.unitsPerCase) || 12;
  const cpp = num(conv.casesPerPallet) || 40;
  const units = getChannelPrimaryIn(channel, 'units');
  const orders = getChannelPrimaryIn(channel, 'orders');
  const lines = getChannelPrimaryIn(channel, 'lines');
  const mix = channelPickMix(channel);
  const eaches = units * mix.each;
  const cases = units * mix.case / upc;
  const pallets = units * mix.pallet / (upc * cpp);
  const ret = num(a.returnsPercent) / 100;
  const ib = channelInboundProfile(channel);
  const unitsIn = units * (num(a.inboundOutboundRatio) || 1);
  const name = channel.name || channel.key;
  const f = (figure, value, formula, inputs) => ({
    id: channel.key + ':' + figure, channelKey: channel.key, channelName: name, figure,
    label: name + ' · ' + DRIVER_LABELS[figure], value, formula, inputs,
  });
  return [
    f('orders', orders, 'primary volume in orders', { orders }),
    f('lines', lines, 'orders × lines per order', { orders, linesPerOrder: num(conv.linesPerOrder) }),
    f('units', units, 'orders × lines per order × units per line', { orders, unitsPerLine: num(conv.unitsPerLine) }),
    f('eachesPicked', eaches, 'units × each share', { units, eachShare: mix.each }),
    f('casesPicked', cases, 'units × case share ÷ units per case', { units, caseShare: mix.case, unitsPerCase: upc }),
    f('palletsPicked', pallets, 'units × pallet share ÷ units per pallet', { units, palletShare: mix.pallet, unitsPerPallet: upc * cpp }),
    f('ordersPacked', mix.each > 0 ? orders : 0, 'orders, when the channel each-picks', { orders, eachShare: mix.each }),
    f('returnsHandled', channelReturnsHandled(channel), '(eaches + cases + pallets picked) × returns %', { eaches, cases, pallets, returnsPct: ret * 100 }),
    f('replenMoves', eaches / upc, 'eaches picked ÷ units per case', { eaches, unitsPerCase: upc }),
    f('palletsShipped', cases / cpp + pallets, 'cases picked ÷ cases per pallet + pallets picked', { cases, casesPerPallet: cpp, pallets }),
    f('unitsReceived', unitsIn, 'units × inbound:outbound ratio', { units, ratio: num(a.inboundOutboundRatio) || 1 }),
    f('palletsReceived', unitsIn * ib.palletizedShare / (ib.unitsPerCase * ib.casesPerPallet), 'units received × palletized share ÷ units per inbound pallet', { unitsIn, palletizedShare: ib.palletizedShare, unitsPerPallet: ib.unitsPerCase * ib.casesPerPallet }),
    f('casesReceived', unitsIn * (1 - ib.palletizedShare) / ib.unitsPerCase, 'units received × floor-loaded share ÷ units per inbound case', { unitsIn, floorShare: 1 - ib.palletizedShare, unitsPerCase: ib.unitsPerCase }),
  ];
}

/**
 * The register: every driver per outbound channel plus `__all__` sums.
 * @returns {{ drivers: Array, byId: Object<string, Object> }}
 */
export function buildDriverRegister(model) {
  const outbound = getOutboundChannels(model || {});
  const drivers = [];
  for (const ch of outbound) drivers.push(...channelDrivers(ch));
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
  for (const fig of DRIVER_FIGURES) {
    const parts = drivers.filter(d => d.figure === fig);
    drivers.push({
      id: ALL + ':' + fig, channelKey: ALL, channelName: 'All channels', figure: fig,
      label: 'All channels · ' + DRIVER_LABELS[fig],
      value: parts.reduce((s, d) => s + d.value, 0),
      formula: 'sum across channels', inputs: Object.fromEntries(parts.map(d => [d.channelKey, d.value])),
      derivedValue: parts.reduce((s, d) => s + d.derivedValue, 0),
    });
  }
  const byId = Object.fromEntries(drivers.map(d => [d.id, d]));
  return { drivers, byId };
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
  return (model?.laborLines || []).map((l, i) => {
    const rule = LINE_RULES.find(([re]) => re.test(l.activity_name || ''));
    if (!rule) return { lineIndex: i, line: l.activity_name, driver: null, driverValue: null, typed: num(l.volume), gapPct: null };
    const figure = rule[1];
    // Receiving/returns are site-wide; picks and packs follow the channel named on the line.
    const ck = (figure === 'returnsHandled' || figure === 'palletsReceived') ? ALL : channelFor(l.activity_name);
    let id = ck + ':' + figure;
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
  palletsPicked: 'pallets', palletsReceived: 'pallets', palletsShipped: 'pallets',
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
  const allFigs = new Set(ids.filter(id => id.startsWith(ALL + ':')).map(id => id.split(':')[1]));
  const kept = ids.filter(id => id.startsWith(ALL + ':') || !allFigs.has(id.split(':').pop()));
  if (kept.every(id => FIGURE_UNIT[reg.byId[id].figure] === unit)) {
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
