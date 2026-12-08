/**
 * IES Hub v3 — Cost Model Channel Accessors
 *
 * Phase 1 of the volumes-as-nucleus redesign (2026-04-29). See
 * `project_volumes_nucleus_redesign.md` in auto-memory for the architecture.
 *
 * These accessors are the canonical way to read volume data going forward.
 * Phase 3 will migrate every consumer of `model.volumeLines` and
 * `model.orderProfile` to call into here. Phase 1 is silent — accessors
 * exist but nothing calls them yet, so behavior is unchanged.
 *
 * Robust-to-either-shape: accessors work on a model with `channels[]`
 * already populated (post-migration) OR on a legacy model with `volumeLines`
 * + `orderProfile` + `seasonalityProfile` (synthesizes one channel on read).
 *
 * @module tools/cost-model/calc.channels
 */

// ────────────────────────────────────────────────────────────────
// Defaults — used when a channel is missing structural fields. These
// are lower-fidelity than the master_channel_archetypes seed defaults;
// they exist so accessors return sensible numbers on partial data.
// ────────────────────────────────────────────────────────────────

const DEFAULT_CONVERSIONS = {
  unitsPerCase: 12,
  casesPerPallet: 40,
  linesPerOrder: 2,
  unitsPerLine: 5,
  weightPerUnit: 1,
  weightUnit: 'lbs',
};

const DEFAULT_ASSUMPTIONS = {
  returnsPercent: 5,
  inboundOutboundRatio: 1.0,
  peakSurgeFactor: 1.5,
};

const DEFAULT_FLAT_SEASONALITY = {
  preset: 'flat',
  monthly_shares: Array.from({ length: 12 }, () => 1 / 12),
};

// Conversion factors between UOMs, derived from the conversion table.
// Returns multiplier `value_in_toUom = value_in_fromUom × multiplier`.
function uomMultiplier(fromUom, toUom, conv) {
  if (fromUom === toUom) return 1;
  const c = { ...DEFAULT_CONVERSIONS, ...(conv || {}) };
  // Express everything in units, then convert to toUom.
  const toUnits = {
    units: 1,
    each: 1,
    eaches: 1,
    case: c.unitsPerCase,
    cases: c.unitsPerCase,
    pallet: c.unitsPerCase * c.casesPerPallet,
    pallets: c.unitsPerCase * c.casesPerPallet,
    line: c.unitsPerLine,
    lines: c.unitsPerLine,
    order: c.unitsPerLine * c.linesPerOrder,
    orders: c.unitsPerLine * c.linesPerOrder,
  };
  const fromMult = toUnits[fromUom];
  const toMult = toUnits[toUom];
  if (!fromMult || !toMult) return NaN;
  return fromMult / toMult;
}

/**
 * Convert a numeric value from one UOM to another using channel conversions.
 * @param {number} value
 * @param {string} fromUom
 * @param {string} toUom
 * @param {Object} [conversions]
 * @returns {number}
 */
export function convertUom(value, fromUom, toUom, conversions) {
  const v = Number(value) || 0;
  return v * uomMultiplier(fromUom, toUom, conversions);
}

// ────────────────────────────────────────────────────────────────
// Synthesis from legacy shape — when channels[] is absent, derive a
// single-channel view from volumeLines + orderProfile + seasonalityProfile.
// Used internally by getChannels() so callers never see legacy shape.
// ────────────────────────────────────────────────────────────────

function synthesizeChannelFromLegacy(model) {
  const volumeLines = Array.isArray(model.volumeLines) ? model.volumeLines : [];
  const orderProfile = model.orderProfile || {};
  const seasonality = model.seasonalityProfile || DEFAULT_FLAT_SEASONALITY;

  // Pick the primary row: starred, else first row, else null.
  const primaryRow = volumeLines.find(v => v.isOutboundPrimary) || volumeLines[0] || null;

  const primary = primaryRow
    ? {
        value: Number(primaryRow.volume) || 0,
        uom: normalizeUom(primaryRow.uom),
        activity: 'outbound',
        source: 'manual',
      }
    : { value: 0, uom: 'units', activity: 'outbound', source: 'manual' };

  // Conversions: orderProfile carries lines/order + units/line. Other
  // fields fall to defaults — designer can edit on first walkthrough of
  // the new page in Phase 2.
  const conversions = {
    unitsPerCase: DEFAULT_CONVERSIONS.unitsPerCase,
    casesPerPallet: DEFAULT_CONVERSIONS.casesPerPallet,
    linesPerOrder: Number(orderProfile.linesPerOrder) || DEFAULT_CONVERSIONS.linesPerOrder,
    unitsPerLine: Number(orderProfile.unitsPerLine) || DEFAULT_CONVERSIONS.unitsPerLine,
    weightPerUnit: Number(orderProfile.avgOrderWeight) || DEFAULT_CONVERSIONS.weightPerUnit,
    weightUnit: orderProfile.weightUnit || DEFAULT_CONVERSIONS.weightUnit,
  };

  return {
    key: 'outbound',
    name: 'Outbound',
    archetypeId: null,
    sortOrder: 10,
    primary,
    conversions,
    assumptions: { ...DEFAULT_ASSUMPTIONS },
    seasonality: {
      preset: seasonality.preset || 'flat',
      monthly_shares: Array.isArray(seasonality.monthly_shares) && seasonality.monthly_shares.length === 12
        ? seasonality.monthly_shares.slice()
        : DEFAULT_FLAT_SEASONALITY.monthly_shares.slice(),
    },
    overrides: [],
  };
}

function normalizeUom(uom) {
  const u = (uom || '').toLowerCase().trim();
  if (!u || u === 'each' || u === 'eaches' || u === 'unit') return 'units';
  if (u === 'case') return 'cases';
  if (u === 'pallet') return 'pallets';
  if (u === 'order') return 'orders';
  if (u === 'line') return 'lines';
  return u;
}

// ────────────────────────────────────────────────────────────────
// Channel accessors
// ────────────────────────────────────────────────────────────────

/**
 * Return the channels array for a model. If channels[] is populated, returns
 * it directly; otherwise synthesizes a single channel from legacy fields so
 * callers never have to branch on shape.
 *
 * @param {Object} model
 * @returns {Array<Object>}
 */
export function getChannels(model) {
  if (!model) return [];
  if (Array.isArray(model.channels) && model.channels.length > 0) {
    return model.channels;
  }
  // Legacy fallback — synthesize on every call. Phase 1.4 migration runs
  // at load time so this branch typically only hits on raw / test models.
  return [synthesizeChannelFromLegacy(model)];
}

/**
 * Look up a channel by its stable key. Returns null if not found.
 *
 * @param {Object} model
 * @param {string} channelKey
 * @returns {Object|null}
 */
export function getChannel(model, channelKey) {
  if (!channelKey) return null;
  return getChannels(model).find(c => c.key === channelKey) || null;
}

/**
 * The primary outbound channel — first non-reverse, non-hidden channel.
 * Used by single-channel-aware callers in Phase 1; Phase 3 callers should
 * usually iterate getChannels() and aggregate explicitly.
 *
 * @param {Object} model
 * @returns {Object|null}
 */
export function getPrimaryChannel(model) {
  const channels = getChannels(model);
  return channels.find(c => !c.hidden && (!c.archetypeId || c.archetypeId !== 'reverse'))
    || channels[0]
    || null;
}

/**
 * Channels representing real outbound demand (excludes reverse-logistics).
 * Reverse channel is derived from these and shouldn't double-count when
 * summing outbound activity.
 *
 * @param {Object} model
 * @returns {Array<Object>}
 */
export function getOutboundChannels(model) {
  return getChannels(model).filter(c =>
    !c.hidden &&
    c.primary &&
    c.primary.activity !== 'returns'
  );
}

// ────────────────────────────────────────────────────────────────
// Override resolution — designer-pinned values take precedence over
// pure-derived. Returns { value, isOverride, derivedValue, variancePct }.
// ────────────────────────────────────────────────────────────────

function resolveOverride(channel, key, derivedValue) {
  const override = (channel.overrides || []).find(o => o.key === key);
  if (override && Number.isFinite(Number(override.pinnedValue))) {
    const pinned = Number(override.pinnedValue);
    const variancePct = derivedValue > 0 ? ((pinned - derivedValue) / derivedValue) * 100 : 0;
    return { value: pinned, isOverride: true, derivedValue, variancePct };
  }
  return { value: derivedValue, isOverride: false, derivedValue, variancePct: 0 };
}

// ────────────────────────────────────────────────────────────────
// 2026-12-08 (Brock — one set of volume drivers): the pick-mix and
// inbound-profile rules live HERE so the driver register
// (calc.drivers.js), the house-standard generators, returns and inbound
// all read the same figures. Overrides are audited records in
// model.volumeOverrides ({ target: { kind: 'driver', key:
// '<channelKey>:<figure>' }, value, driverValue, reason, by, at });
// a driver override wins over the legacy per-channel pin.
// ────────────────────────────────────────────────────────────────

const _num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Effective pick mix for a channel (shares of UNITS, summing to 1). */
export function channelPickMix(channel) {
  const conv = { ...DEFAULT_CONVERSIONS, ...(channel?.conversions || {}) };
  const pm = channel?.pickMix;
  if (pm && typeof pm === 'object') {
    const e = Math.max(0, _num(pm.each)), c = Math.max(0, _num(pm.case)), p = Math.max(0, _num(pm.pallet));
    const sum = e + c + p;
    if (sum > 0) return { each: e / sum, case: c / sum, pallet: p / sum, source: 'set' };
  }
  const shipsCases = _num(conv.unitsPerLine) >= _num(conv.unitsPerCase) && _num(conv.unitsPerCase) > 1;
  return shipsCases
    ? { each: 0, case: 1, pallet: 0, source: 'default' }
    : { each: 1, case: 0, pallet: 0, source: 'default' };
}

/** Effective inbound profile for a channel. */
export function channelInboundProfile(channel) {
  const conv = { ...DEFAULT_CONVERSIONS, ...(channel?.conversions || {}) };
  const ip = channel?.inboundProfile || {};
  const hasShare = ip.palletizedShare != null;
  const hasPct = ip.palletizedPct != null && ip.palletizedPct !== '';
  const raw = hasShare ? _num(ip.palletizedShare) : (hasPct ? _num(ip.palletizedPct) / 100 : 1);
  return {
    palletizedShare: Math.min(1, Math.max(0, raw)),
    unitsPerCase: _num(ip.unitsPerCase) || _num(conv.unitsPerCase) || 12,
    casesPerPallet: _num(ip.casesPerPallet) || _num(conv.casesPerPallet) || 40,
    source: (hasShare || hasPct) ? 'set' : 'default',
  };
}

// ────────────────────────────────────────────────────────────────
// SKU families (2026-12-08, Brock: "it cuts across channels"). A family is
// defined once on the model with its own product profile and, per channel,
// a share of that channel's UNITS:
//   model.skuFamilies = [{ key, name, color,
//     unitsPerCase?, casesPerPallet?, returnsPercent?, palletizedPct?,
//     shares: { <channelKey>: pct } }]
// Pick mix, lines per order and units per line stay CHANNEL attributes
// (an order is a channel thing); case/pallet pack, returns rate and how it
// arrives are PRODUCT attributes. Shares under 100% leave an "Other
// products" slice on the channel's own profile; over 100% is scaled down.
// A channel with no shares is one slice on its own profile, so models
// without families compute exactly as before.
// ────────────────────────────────────────────────────────────────

export const FAMILY_OTHER = '__other';
export const FAMILY_SEP = '~';

/** The slices a channel's units split into. Each slice carries the
 *  effective profile its drivers use. */
export function channelFamilySlices(model, channel) {
  const conv = { ...DEFAULT_CONVERSIONS, ...(channel?.conversions || {}) };
  const a = { ...DEFAULT_ASSUMPTIONS, ...(channel?.assumptions || {}) };
  const ib = channelInboundProfile(channel);
  const base = {
    unitsPerCase: _num(conv.unitsPerCase) || 12,
    casesPerPallet: _num(conv.casesPerPallet) || 40,
    returnsPct: _num(a.returnsPercent),
    palletizedShare: ib.palletizedShare,
    ibUnitsPerCase: ib.unitsPerCase,
    ibCasesPerPallet: ib.casesPerPallet,
  };
  const fams = (Array.isArray(model?.skuFamilies) ? model.skuFamilies : [])
    .filter(f => f && f.key && _num(f.shares && f.shares[channel?.key]) > 0);
  if (!channel || !fams.length) return [{ familyKey: null, familyName: null, share: 1, ...base }];
  const raw = fams.map(f => _num(f.shares[channel.key]) / 100);
  const tot = raw.reduce((x, y) => x + y, 0);
  const scale = tot > 1 ? 1 / tot : 1;
  const out = fams.map((f, i) => {
    const upc = _num(f.unitsPerCase) || base.unitsPerCase;
    const cpp = _num(f.casesPerPallet) || base.casesPerPallet;
    const hasPal = f.palletizedPct != null && f.palletizedPct !== '';
    return {
      familyKey: f.key, familyName: f.name || f.key, color: f.color || null, share: raw[i] * scale,
      unitsPerCase: upc, casesPerPallet: cpp,
      returnsPct: (f.returnsPercent != null && f.returnsPercent !== '') ? _num(f.returnsPercent) : base.returnsPct,
      palletizedShare: hasPal ? Math.min(1, Math.max(0, _num(f.palletizedPct) / 100)) : base.palletizedShare,
      // A family's own case pack is also how it arrives.
      ibUnitsPerCase: _num(f.unitsPerCase) || base.ibUnitsPerCase,
      ibCasesPerPallet: _num(f.casesPerPallet) || base.ibCasesPerPallet,
    };
  });
  const rest = 1 - tot * scale;
  if (rest > 1e-6) out.push({ familyKey: FAMILY_OTHER, familyName: 'Other products', share: rest, ...base });
  return out;
}

/** Slice-level figures (before overrides). units = channel units × share. */
export function sliceFigures(channel, slice) {
  const a = { ...DEFAULT_ASSUMPTIONS, ...(channel?.assumptions || {}) };
  const units = getChannelPrimaryIn(channel, 'units') * slice.share;
  const lines = getChannelPrimaryIn(channel, 'lines') * slice.share;
  const mix = channelPickMix(channel);
  const eaches = units * mix.each;
  const cases = units * mix.case / slice.unitsPerCase;
  const pallets = units * mix.pallet / (slice.unitsPerCase * slice.casesPerPallet);
  const unitsIn = units * (_num(a.inboundOutboundRatio) || 1);
  return {
    units, lines, eachesPicked: eaches, casesPicked: cases, palletsPicked: pallets,
    returnsHandled: (eaches + cases + pallets) * slice.returnsPct / 100,
    replenMoves: eaches / slice.unitsPerCase,
    // 2026-12-08: case-pick faces are replenished by the pallet — one drop
    // per pallet's worth of cases picked.
    palletDrops: cases / slice.casesPerPallet,
    palletsShipped: cases / slice.casesPerPallet + pallets,
    unitsReceived: unitsIn,
    palletsReceived: unitsIn * slice.palletizedShare / (slice.ibUnitsPerCase * slice.ibCasesPerPallet),
    casesReceived: unitsIn * (1 - slice.palletizedShare) / slice.ibUnitsPerCase,
  };
}

/** Figures a family slice carries (orders and orders packed stay per channel:
 *  one order can hold several families). */
export const FAMILY_FIGURES = ['units', 'lines', 'eachesPicked', 'casesPicked', 'palletsPicked',
  'returnsHandled', 'replenMoves', 'palletDrops', 'palletsShipped', 'unitsReceived', 'palletsReceived', 'casesReceived'];

/** Channel figure = Σ its slices, each slice honoring an audited driver
 *  override on `<channel>~<family>:<figure>`. */
export function channelFigureFromSlices(model, channel, figure) {
  const slices = channelFamilySlices(model, channel);
  let sum = 0;
  for (const sl of slices) {
    const v = sliceFigures(channel, sl)[figure] || 0;
    if (sl.familyKey) {
      const ov = liveDriverOverride(model, channel.key + FAMILY_SEP + sl.familyKey + ':' + figure);
      sum += ov && Number.isFinite(Number(ov.value)) ? Number(ov.value) : v;
    } else sum += v;
  }
  return sum;
}

/** Handling units returned by a channel: each picks come back as eaches,
 *  case picks as cases, pallet picks as pallets. With SKU families, each
 *  family's own case pack and returns rate apply (pass the model). */
export function channelReturnsHandled(channel, model) {
  return channelFigureFromSlices(model, channel, 'returnsHandled');
}

/** The live audited override on a driver id, or null. */
export function liveDriverOverride(model, driverId) {
  const list = Array.isArray(model?.volumeOverrides) ? model.volumeOverrides : [];
  return list.find(o => o && o.target && o.target.kind === 'driver' && o.target.key === driverId
    && !o.clearedAt && !o.supersededAt) || null;
}

function _withDriverOverride(model, channel, figure, derived) {
  const ov = channel && channel.key ? liveDriverOverride(model, channel.key + ':' + figure) : null;
  if (ov && Number.isFinite(Number(ov.value))) {
    const v = Number(ov.value);
    return { value: v, isOverride: true, derivedValue: derived, variancePct: derived > 0 ? ((v - derived) / derived) * 100 : 0, audited: ov };
  }
  return resolveOverride(channel, figure === 'returnsHandled' ? 'returns' : figure === 'unitsReceived' ? 'inbound' : figure, derived);
}

// ────────────────────────────────────────────────────────────────
// Per-channel derived volumes
// ────────────────────────────────────────────────────────────────

/**
 * The channel's primary annual volume, expressed in any requested UOM.
 *
 * @param {Object} channel
 * @param {string} [toUom='units']
 * @returns {number}
 */
export function getChannelPrimaryIn(channel, toUom = 'units') {
  if (!channel || !channel.primary) return 0;
  const v = Number(channel.primary.value) || 0;
  if (!v) return 0;
  return convertUom(v, normalizeUom(channel.primary.uom), normalizeUom(toUom), channel.conversions);
}

/**
 * Per-channel derived figure with override resolution.
 * Keys: 'cases' | 'pallets' | 'orders' | 'lines' | 'dailyAvg' | 'peakDay' | 'returns' | 'inbound'.
 * Returns { value, isOverride, derivedValue, variancePct }.
 *
 * @param {Object} model
 * @param {Object} channel
 * @param {string} key
 * @returns {{value: number, isOverride: boolean, derivedValue: number, variancePct: number}}
 */
export function getChannelDerived(model, channel, key) {
  if (!channel) return { value: 0, isOverride: false, derivedValue: 0, variancePct: 0 };
  const opDays = Number(model?.facility?.opDaysPerYear) || 250;
  const assumptions = { ...DEFAULT_ASSUMPTIONS, ...(channel.assumptions || {}) };

  let derived = 0;
  switch (key) {
    case 'cases':
      derived = getChannelPrimaryIn(channel, 'cases');
      break;
    case 'pallets':
      derived = getChannelPrimaryIn(channel, 'pallets');
      break;
    case 'orders':
      return _withDriverOverride(model, channel, 'orders', getChannelPrimaryIn(channel, 'orders'));
    case 'lines':
      return _withDriverOverride(model, channel, 'lines', getChannelPrimaryIn(channel, 'lines'));
    case 'dailyAvg': {
      const annualUnits = getChannelPrimaryIn(channel, 'units');
      derived = opDays > 0 ? annualUnits / opDays : 0;
      break;
    }
    case 'peakDay': {
      const annualUnits = getChannelPrimaryIn(channel, 'units');
      const dailyAvg = opDays > 0 ? annualUnits / opDays : 0;
      derived = dailyAvg * (Number(assumptions.peakSurgeFactor) || 1);
      break;
    }
    case 'returns':
      // 2026-12-08: handling units (eaches/cases/pallets by pick mix) — the
      // same figure as the driver register's returnsHandled.
      return _withDriverOverride(model, channel, 'returnsHandled', channelReturnsHandled(channel, model));
    case 'inboundPallets':
      return _withDriverOverride(model, channel, 'palletsReceived', channelFigureFromSlices(model, channel, 'palletsReceived'));
    case 'returnOrders': {
      // 2026-04-30 (G9) — for labor-sizing heuristics (Returns Processor),
      // returns measured in ORDERS is more accurate than in UNITS. A
      // returns processor handles return shipments (typically 30-50/hr,
      // ~100K/yr per FTE), not individual items. On a multi-channel deal
      // mixing DTC (high units/order) and B2B (very high units/order),
      // counting returns in units massively over-sizes the role.
      const annualOrders = getChannelPrimaryIn(channel, 'orders');
      derived = annualOrders * ((Number(assumptions.returnsPercent) || 0) / 100);
      break;
    }
    case 'inbound': {
      const annualUnits = getChannelPrimaryIn(channel, 'units');
      return _withDriverOverride(model, channel, 'unitsReceived', annualUnits * (Number(assumptions.inboundOutboundRatio) || 1));
    }
    default:
      derived = 0;
  }

  return resolveOverride(channel, key, derived);
}

// ────────────────────────────────────────────────────────────────
// Aggregate accessors — sum/aggregate across channels. Most calc
// consumers call these. Channel-specific consumers iterate getChannels()
// directly.
// ────────────────────────────────────────────────────────────────

/**
 * Total annual volume across all (non-reverse) channels in a target UOM.
 *
 * @param {Object} model
 * @param {string} [toUom='units']
 * @param {Object} [opts]
 * @param {boolean} [opts.includeReverse=false] — include reverse-logistics channel
 * @returns {number}
 */
export function getAnnualVolume(model, toUom = 'units', opts = {}) {
  const { includeReverse = false } = opts;
  const channels = includeReverse ? getChannels(model) : getOutboundChannels(model);
  return channels.reduce((sum, c) => sum + getChannelPrimaryIn(c, toUom), 0);
}

/**
 * Total derived volume for a key across all (non-reverse) channels.
 * Aggregates each channel's resolved value (override-aware).
 *
 * @param {Object} model
 * @param {string} key
 * @param {Object} [opts]
 * @param {boolean} [opts.includeReverse=false]
 * @returns {number}
 */
export function getAggregateDerived(model, key, opts = {}) {
  const { includeReverse = false } = opts;
  const channels = includeReverse ? getChannels(model) : getOutboundChannels(model);
  return channels.reduce((sum, c) => sum + getChannelDerived(model, c, key).value, 0);
}

/**
 * Total returns volume across non-reverse channels — used by reverse-logistics
 * channel auto-derive to populate its primary.
 *
 * @param {Object} model
 * @param {string} [toUom='units']
 * @returns {number}
 */
export function getTotalReturns(model, toUom = 'units') {
  // 2026-12-08: handling units per channel (pick-mix aware, override-aware)
  // — one figure with the driver register's returnsHandled. Cases-shipping
  // channels return cases, not loose units (the Columbus 28-FTE fix).
  const channels = getOutboundChannels(model);
  return channels.reduce((sum, c) => {
    const handled = getChannelDerived(model, c, 'returns').value;
    if (toUom === 'units') return sum + handled;
    return sum + convertUom(handled, 'units', toUom, c.conversions);
  }, 0);
}

/**
 * Total inbound volume across non-reverse channels in a target UOM.
 * Each channel's inbound = primary (units) x inboundOutboundRatio, then
 * converted to the target UOM using that channel's conversion factors.
 *
 * Used by Phase 3 calc consumers that previously read pallet-UOM
 * volumeLines directly (equipment auto-gen, racking startup capital,
 * facility-size heuristic). The legacy "annualPalletsIn" was simply
 * volumeLines.filter(v => v.uom === 'pallet').sum; the channel-aware
 * equivalent honors each channel's inbound:outbound ratio + conversions.
 *
 * @param {Object} model
 * @param {string} [toUom='units']
 * @returns {number}
 */
export function getAggregateInbound(model, toUom = 'units') {
  const channels = getOutboundChannels(model);
  return channels.reduce((sum, c) => {
    // 2026-12-08: pallets received follow the inbound profile (palletized
    // share, inbound case/pallet factors) — the driver register's figure.
    if (toUom === 'pallets' || toUom === 'pallet') return sum + getChannelDerived(model, c, 'inboundPallets').value;
    const derivedUnits = getChannelDerived(model, c, 'inbound').value;
    if (toUom === 'units') return sum + derivedUnits;
    return sum + convertUom(derivedUnits, 'units', toUom, c.conversions);
  }, 0);
}

/**
 * Channel mix (% of total annual outbound volume per channel, in units).
 * Returns [{channelKey, name, pct, annualUnits}, ...]. Excludes reverse.
 *
 * @param {Object} model
 * @returns {Array<{channelKey: string, name: string, pct: number, annualUnits: number}>}
 */
export function getChannelMix(model) {
  const channels = getOutboundChannels(model);
  const totals = channels.map(c => ({
    channelKey: c.key,
    name: c.name,
    annualUnits: getChannelPrimaryIn(c, 'units'),
  }));
  const grand = totals.reduce((s, t) => s + t.annualUnits, 0);
  return totals.map(t => ({
    ...t,
    pct: grand > 0 ? (t.annualUnits / grand) * 100 : 0,
  }));
}

/**
 * S7 (2026-07-28) — Blended seasonality across outbound channels.
 *
 * Closes the per-channel-seasonality gap: the monthly engine previously read
 * legacy `model.seasonalityProfile`, which the dual-write mirrored from
 * channels[0] ONLY — so a non-primary channel's seasonal curve never reached
 * monthly phasing. This accessor is the canonical seasonality read for every
 * monthly consumer (compute-all, buildProjectionParams).
 *
 * Semantics:
 * - Outbound channels only (reverse/hidden excluded — reverse units are
 *   derived from outbound, blending them would double-weight).
 * - Single outbound channel → passthrough of its profile (preset preserved),
 *   so single-channel models see byte-identical behavior to the legacy sync.
 * - Multi-channel → volume-weighted blend of monthly_shares (weights =
 *   annual primary in units). All-zero volumes → equal weights. A channel
 *   with a malformed shares array contributes flat 1/12.
 * - Result normalized to sum to 1. Returns null when no outbound channels
 *   exist (caller falls back to legacy/flat).
 *
 * @param {Object} model
 * @returns {{preset: string, monthly_shares: number[]}|null}
 */
export function getBlendedSeasonality(model) {
  const channels = getOutboundChannels(model);
  if (!channels.length) return null;

  const sharesOf = (c) => {
    const s = c.seasonality;
    return (s && Array.isArray(s.monthly_shares) && s.monthly_shares.length === 12)
      ? s.monthly_shares.map(v => Number(v) || 0)
      : DEFAULT_FLAT_SEASONALITY.monthly_shares.slice();
  };

  if (channels.length === 1) {
    const only = channels[0];
    return {
      preset: (only.seasonality && only.seasonality.preset) || 'flat',
      monthly_shares: sharesOf(only),
    };
  }

  const weights = channels.map(c => Math.max(0, getChannelPrimaryIn(c, 'units')));
  const totalW = weights.reduce((s, w) => s + w, 0);
  const effWeights = totalW > 0 ? weights : channels.map(() => 1);
  const effTotal = totalW > 0 ? totalW : channels.length;

  const blended = new Array(12).fill(0);
  channels.forEach((c, i) => {
    const shares = sharesOf(c);
    for (let m = 0; m < 12; m++) blended[m] += shares[m] * effWeights[i];
  });
  for (let m = 0; m < 12; m++) blended[m] /= effTotal;

  // Normalize defensively — per-channel shares should each sum to ~1, but
  // hand-edited customs can drift; the monthly engine renormalizes too, this
  // just keeps the accessor's contract clean.
  const sum = blended.reduce((s, v) => s + v, 0);
  const monthly_shares = sum > 0
    ? blended.map(v => v / sum)
    : DEFAULT_FLAT_SEASONALITY.monthly_shares.slice();

  return { preset: 'blended', monthly_shares };
}

/**
 * S7 (2026-07-28) — By-mix allocation validation + normalization helpers.
 *
 * `channelMix.allocations` percentages are free inputs with per-field 0–100
 * clamps but historically NO sum constraint — allocations totaling 90% would
 * silently produce primaries summing to 90% of the entered total volume.
 *
 * checkMixAllocations: pure validation. Sums the pcts of the given
 * allocations (only for channels that exist and are non-returns) and reports
 * drift beyond a 0.5pp tolerance.
 *
 * normalizeMixAllocations: proportionally rescale pcts to sum to exactly
 * 100. All-zero allocations get an equal split. Returns a NEW array.
 *
 * @param {Object} model
 * @returns {{sum: number, valid: boolean, driftPp: number}}
 */
export function checkMixAllocations(model) {
  const mix = model?.channelMix;
  const allocs = Array.isArray(mix?.allocations) ? mix.allocations : [];
  const liveKeys = new Set(
    getChannels(model)
      .filter(c => c.primary?.activity !== 'returns')
      .map(c => c.key)
  );
  const sum = allocs
    .filter(a => liveKeys.has(a.channelKey))
    .reduce((s, a) => s + (Number(a.pct) || 0), 0);
  const driftPp = sum - 100;
  return { sum, valid: Math.abs(driftPp) <= 0.5, driftPp };
}

/**
 * @param {Array<{channelKey: string, pct: number}>} allocations
 * @returns {Array<{channelKey: string, pct: number}>}
 */
export function normalizeMixAllocations(allocations) {
  const allocs = Array.isArray(allocations) ? allocations : [];
  if (!allocs.length) return [];
  const sum = allocs.reduce((s, a) => s + Math.max(0, Number(a.pct) || 0), 0);
  if (sum <= 0) {
    const eq = 100 / allocs.length;
    return allocs.map(a => ({ ...a, pct: Number(eq.toFixed(2)) }));
  }
  const scaled = allocs.map(a => ({
    ...a,
    pct: Number(((Math.max(0, Number(a.pct) || 0) / sum) * 100).toFixed(2)),
  }));
  // Absorb rounding residue into the largest allocation so the sum is exact.
  const total = scaled.reduce((s, a) => s + a.pct, 0);
  const residue = Number((100 - total).toFixed(2));
  if (residue !== 0 && scaled.length) {
    const largest = scaled.reduce((best, a) => (a.pct > best.pct ? a : best), scaled[0]);
    largest.pct = Number((largest.pct + residue).toFixed(2));
  }
  return scaled;
}

// ────────────────────────────────────────────────────────────────
// S7d (2026-07-28) — Labor volume sourcing: channel-key references.
//
// Replaces the retired volume_source_idx (index into legacy volumeLines).
// A labor line's volume source is { channelKey, figure } where channelKey
// is a channel's stable key or '__all__' (Σ outbound channels) and figure
// is one of VOLUME_SOURCE_FIGURES. Semantics per Brock's S7d ruling:
// COPY-AT-SELECTION — resolving is done by the UI at pick/re-sync time,
// the engine only ever sees the copied line.volume. Drift between the
// copied value and the current resolution is surfaced visually (provenance
// grammar) with explicit re-sync; nothing reprices silently, so approved
// scenarios stay reproducible.
// ────────────────────────────────────────────────────────────────

/** Figures a labor line can source. 'units' rides getChannelPrimaryIn;
 *  the rest ride the override-aware derived accessors. */
export const VOLUME_SOURCE_FIGURES = ['units', 'cases', 'pallets', 'orders', 'lines', 'returns', 'inbound'];

/** Sentinel channelKey meaning "Σ across outbound channels". */
export const VOLUME_SOURCE_ALL = '__all__';

/**
 * Resolve a labor-line volume source to its CURRENT value.
 *
 * @param {Object} model
 * @param {{channelKey: string, figure: string}|null|undefined} source
 * @returns {{value: number, label: string}|null} null when the source is
 *   missing/malformed or references a channel that no longer exists —
 *   callers treat null as "custom/manual" and keep the line's saved volume.
 */
export function resolveVolumeSource(model, source) {
  if (!source || typeof source !== 'object') return null;
  const figure = source.figure;
  if (!VOLUME_SOURCE_FIGURES.includes(figure)) return null;

  if (source.channelKey === VOLUME_SOURCE_ALL) {
    const value = figure === 'units'
      ? getAnnualVolume(model, 'units')
      : getAggregateDerived(model, figure);
    return { value, label: `All channels · annual ${figure}` };
  }

  const ch = getChannel(model, source.channelKey);
  if (!ch) return null;
  const value = figure === 'units'
    ? getChannelPrimaryIn(ch, 'units')
    : getChannelDerived(model, ch, figure).value;
  return { value, label: `${ch.name || ch.key} · annual ${figure}` };
}

/**
 * Phase 5.1 — Channels-aware provenance lineage.
 *
 * Pure summary of every channel on the model in the shape the cell-level
 * formula inspector consumes. One row per channel (including reverse +
 * hidden) so the inspector can render per-channel breakdown rows alongside
 * existing aggregate inputs. Single-channel models still get a 1-row
 * lineage; the inspector decides whether to show it based on length.
 *
 * Each row is fully derived — no mutation of the model. Numbers are pulled
 * via the existing per-channel accessors so override resolution is honored.
 *
 * @param {Object} model
 * @returns {Array<{
 *   key: string,
 *   name: string,
 *   archetypeId: string|null,
 *   isReverse: boolean,
 *   isHidden: boolean,
 *   primary: { value: number, uom: string, activity: string },
 *   primaryAsUnits: number,
 *   primaryAsOrders: number,
 *   primaryAsPallets: number,
 *   contributionPctOfTotalUnits: number,
 *   contributionPctOfOutboundUnits: number,
 *   assumptions: Object,
 *   derived: { returns: number, inbound: number, peakDay: number, dailyAvg: number },
 * }>}
 */
export function buildChannelLineage(model) {
  const channels = getChannels(model);
  if (!channels.length) return [];

  const totalUnits = getAnnualVolume(model, 'units');
  const outboundUnits = getOutboundChannels(model)
    .reduce((s, ch) => s + getChannelPrimaryIn(ch, 'units'), 0);

  return channels.map(ch => {
    const isReverse = ch.archetypeId === 'reverse'
      || (ch.primary && ch.primary.activity === 'returns');
    const primaryUnits = getChannelPrimaryIn(ch, 'units');
    const assumptions = { ...DEFAULT_ASSUMPTIONS, ...(ch.assumptions || {}) };

    return {
      key: ch.key,
      name: ch.name || ch.key,
      archetypeId: ch.archetypeId || null,
      isReverse,
      isHidden: !!ch.hidden,
      primary: {
        value: Number(ch.primary?.value) || 0,
        uom: ch.primary?.uom || 'units',
        activity: ch.primary?.activity || 'outbound',
      },
      primaryAsUnits:   primaryUnits,
      primaryAsOrders:  getChannelPrimaryIn(ch, 'orders'),
      primaryAsPallets: getChannelPrimaryIn(ch, 'pallets'),
      contributionPctOfTotalUnits:    totalUnits    > 0 ? (primaryUnits / totalUnits)    * 100 : 0,
      contributionPctOfOutboundUnits: outboundUnits > 0 && !isReverse ? (primaryUnits / outboundUnits) * 100 : 0,
      assumptions,
      derived: {
        returns:  getChannelDerived(model, ch, 'returns').value,
        inbound:  getChannelDerived(model, ch, 'inbound').value,
        peakDay:  getChannelDerived(model, ch, 'peakDay').value,
        dailyAvg: getChannelDerived(model, ch, 'dailyAvg').value,
      },
    };
  });
}

// ────────────────────────────────────────────────────────────────
// Test hook — internals exposed for unit tests only.
// ────────────────────────────────────────────────────────────────
export const _internals = {
  DEFAULT_CONVERSIONS,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_FLAT_SEASONALITY,
  uomMultiplier,
  normalizeUom,
  synthesizeChannelFromLegacy,
  resolveOverride,
};
