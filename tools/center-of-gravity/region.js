/**
 * ORBIT — region profiles (US · UK & Ireland). PURE: no DOM, no clock, no network.
 *
 * The engine always works internally in MILES and in the scenario's currency.
 * A region profile supplies: display units (imperial/metric), currencies, the
 * defaults a new scenario starts from (with their sources), landmass rules
 * (Great Britain vs the island of Ireland), Irish Sea ferry routes, parcel
 * surcharge zones and a postcode/Eircode reader. UI code converts to and from
 * display units with the helpers below — never inline.
 *
 * @module tools/center-of-gravity/region
 */

export const KM_PER_MI = 1.609344;
export const LB_PER_KG = 2.2046226218;

/** Currency display: symbol + Intl code. No FX happens in the engine. */
export const CURRENCIES = {
  USD: { code: 'USD', symbol: '$', locale: 'en-US' },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB' },
  EUR: { code: 'EUR', symbol: '€', locale: 'en-IE' },
};

/** € per £ used only to convert DEFAULTS when a UK & IE scenario switches to euros. */
export const EUR_PER_GBP_DEFAULT = 1.2003; // HMRC monthly exchange rate, December 2026

/**
 * Region profiles. Every number in `defaults` is stored the way the engine
 * stores it: money per MILE, speed in MPH, CO₂ per truck-MILE, in the
 * region's default currency. `sources` says where each default comes from.
 */
export const REGIONS = {
  us: {
    key: 'us',
    label: 'United States',
    units: 'imperial',
    currencies: ['USD'],
    defaultCurrency: 'USD',
    defaults: {
      transportCostPerMile: 3.28,     // for-hire, per loaded mile
      privateFleetCostPerMile: 2.40,  // used when rate basis = private fleet
      roadFactor: 1.22,
      avgTruckSpeedMph: 50,
      unitsPerTruck: 25000,
      weightUnit: 'lb',
      co2KgPerTruckMile: 1.62,
      parcelModel: 'us_zone',
    },
    sources: {
      transportCostPerMile: 'DAT contract dry-van rate incl. fuel, Oct 2026 ($3.28/mi)',
      roadFactor: 'Road-network circuity ≈ 1.2 (Newell 1980, via Huang & Levinson)',
    },
  },
  uk_ie: {
    key: 'uk_ie',
    label: 'UK & Ireland',
    units: 'metric',
    currencies: ['GBP', 'EUR'],
    defaultCurrency: 'GBP',
    defaults: {
      transportCostPerMile: 2.15 * KM_PER_MI,     // £2.15 per loaded km, for-hire
      privateFleetCostPerMile: 1.75 * KM_PER_MI,  // £1.75 per km driven, own fleet
      roadFactor: 1.20,
      avgTruckSpeedMph: 65 / KM_PER_MI,           // 65 km/h door-to-door average (HGVs limited to 90 km/h)
      unitsPerTruck: 22000,                        // kg per 44 t artic load (cubes out before 29 t payload)
      weightUnit: 'kg',
      co2KgPerTruckMile: 1.06921 * KM_PER_MI,     // 1.069 kg CO₂e per km
      parcelModel: 'ukie_zone',
      ferryFareShort: 450,   // per truck, short-sea (≈2–4 h) — editable assumption
      ferryFareLong: 650,    // per truck, long-sea (≈8 h+) — editable assumption
    },
    sources: {
      transportCostPerMile: 'RHA Cost Tables 2026: rate-quotation example, 44 t artic, £2.15/km',
      privateFleetCostPerMile: 'RHA Cost Tables 2026: 44 t artic all-in cost £211,180/yr at 75,000 mi ≈ £1.75/km',
      roadFactor: 'Road-network circuity ≈ 1.2 (Newell 1980, via Huang & Levinson)',
      co2KgPerTruckMile: 'DESNZ 2025 conversion factors: HGV articulated >33 t, 100% laden, 1.069 kg CO₂e/km',
      ferry: 'Crossing times: Stena Line Freight / Freightlink route pages. Freight fares are not published — set your contract fares.',
      eurPerGbp: 'HMRC monthly exchange rate, December 2026: €1.2003 per £',
    },
  },
};

export function regionOf(cfg) { return REGIONS[cfg?.region] || REGIONS.us; }
export function isMetric(cfg) { return regionOf(cfg).units === 'metric'; }

// ---------- display-unit conversion (UI uses these, never inline math) ----------
/** Internal miles → display distance (km when metric). */
export function toDisplayDistance(mi, cfg) { return isMetric(cfg) ? mi * KM_PER_MI : mi; }
/** Display distance → internal miles. */
export function fromDisplayDistance(v, cfg) { return isMetric(cfg) ? v / KM_PER_MI : v; }
/** Internal money per mile → display money per km/mi. */
export function toDisplayRate(perMile, cfg) { return isMetric(cfg) ? perMile / KM_PER_MI : perMile; }
export function fromDisplayRate(v, cfg) { return isMetric(cfg) ? v * KM_PER_MI : v; }
export function toDisplaySpeed(mph, cfg) { return isMetric(cfg) ? mph * KM_PER_MI : mph; }
export function fromDisplaySpeed(v, cfg) { return isMetric(cfg) ? v / KM_PER_MI : v; }
export function distanceUnit(cfg) { return isMetric(cfg) ? 'km' : 'mi'; }
export function speedUnit(cfg) { return isMetric(cfg) ? 'km/h' : 'mph'; }

export function currencyOf(cfg) {
  const r = regionOf(cfg);
  const c = cfg?.currency && r.currencies.includes(cfg.currency) ? cfg.currency : r.defaultCurrency;
  return CURRENCIES[c];
}

/** Format money in the scenario currency. */
export function formatMoney(val, cfg, opts = {}) {
  const c = currencyOf(cfg);
  const v = +val || 0;
  if (opts.compact) {
    if (Math.abs(v) >= 1e6) return c.symbol + (v / 1e6).toFixed(1) + 'M';
    if (Math.abs(v) >= 1e3) return c.symbol + (v / 1e3).toFixed(0) + 'K';
  }
  return c.symbol + v.toLocaleString(c.locale, { maximumFractionDigits: opts.decimals ?? 0, minimumFractionDigits: opts.decimals ?? 0 });
}

/** Format an internal-miles distance in display units. */
export function formatDistance(mi, cfg, opts = {}) {
  const v = toDisplayDistance(+mi || 0, cfg);
  return v.toLocaleString(currencyOf(cfg).locale, { maximumFractionDigits: opts.decimals ?? 0 }) + ' ' + distanceUnit(cfg);
}

/**
 * The defaults a scenario takes when it switches region or currency. Money
 * defaults are converted at EUR_PER_GBP_DEFAULT for a euro UK & IE scenario.
 * @param {string} regionKey
 * @param {string} [currency]
 * @returns {Object} config fields
 */
export function regionDefaults(regionKey, currency) {
  const r = REGIONS[regionKey] || REGIONS.us;
  const d = { ...r.defaults };
  const cur = currency && r.currencies.includes(currency) ? currency : r.defaultCurrency;
  const fx = (r.key === 'uk_ie' && cur === 'EUR') ? EUR_PER_GBP_DEFAULT : 1;
  for (const k of ['transportCostPerMile', 'privateFleetCostPerMile', 'ferryFareShort', 'ferryFareLong']) {
    if (d[k] != null) d[k] = d[k] * fx;
  }
  return {
    region: r.key,
    currency: cur,
    transportCostPerMile: d.transportCostPerMile,
    privateFleetCostPerMile: d.privateFleetCostPerMile,
    roadFactor: d.roadFactor,
    avgTruckSpeedMph: d.avgTruckSpeedMph,
    unitsPerTruck: d.unitsPerTruck,
    weightUnit: d.weightUnit,
    co2KgPerTruckMile: d.co2KgPerTruckMile,
    modeRates: { tlPerMile: d.transportCostPerMile, ltlPerMile: d.transportCostPerMile * 1.47, parcelPerMile: 0 },
    ...(r.key === 'uk_ie' ? { ferryFareShort: d.ferryFareShort, ferryFareLong: d.ferryFareLong, parcelRates: defaultUkieParcelRates(cur) } : {}),
  };
}

// ============================================================
// LANDMASS + IRISH SEA FERRIES (UK & Ireland)
// ============================================================

/** Coarse outline of the island of Ireland (lat, lng), clear of Kintyre and the Ards peninsula. */
const IRELAND_POLY = [
  [55.45, -7.50], [55.25, -6.00], [54.65, -5.30], [54.20, -5.45], [53.95, -5.95], [53.30, -5.95],
  [52.85, -5.95], [52.15, -6.25], [51.95, -7.40], [51.40, -9.60], [51.60, -10.70], [52.30, -10.70],
  [53.20, -10.60], [54.15, -10.40], [54.70, -8.90], [55.30, -8.50],
];
function _inPoly(lat, lng, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
/** 'IRL' for the island of Ireland (Republic + Northern Ireland), else 'GB'. */
export function landOf(lat, lng) {
  return _inPoly(+lat, +lng, IRELAND_POLY) ? 'IRL' : 'GB';
}

/**
 * Freight ferry routes between Great Britain and the island of Ireland.
 * `long` routes take the long-sea fare. Crossing hours from operator freight pages.
 */
export const FERRY_ROUTES = [
  { id: 'holyhead-dublin',     gb: { name: 'Holyhead',  lat: 53.310, lng: -4.630 }, irl: { name: 'Dublin',    lat: 53.346, lng: -6.200 }, hours: 3.25, long: false },
  { id: 'liverpool-dublin',    gb: { name: 'Liverpool', lat: 53.405, lng: -3.010 }, irl: { name: 'Dublin',    lat: 53.346, lng: -6.200 }, hours: 8.0,  long: true },
  { id: 'liverpool-belfast',   gb: { name: 'Liverpool', lat: 53.405, lng: -3.010 }, irl: { name: 'Belfast',   lat: 54.620, lng: -5.890 }, hours: 8.0,  long: true },
  { id: 'cairnryan-belfast',   gb: { name: 'Cairnryan', lat: 54.970, lng: -5.020 }, irl: { name: 'Belfast',   lat: 54.620, lng: -5.890 }, hours: 2.25, long: false },
  { id: 'cairnryan-larne',     gb: { name: 'Cairnryan', lat: 54.970, lng: -5.020 }, irl: { name: 'Larne',     lat: 54.850, lng: -5.800 }, hours: 2.0,  long: false },
  { id: 'fishguard-rosslare',  gb: { name: 'Fishguard', lat: 52.012, lng: -4.985 }, irl: { name: 'Rosslare',  lat: 52.252, lng: -6.338 }, hours: 3.5,  long: false },
  { id: 'pembroke-rosslare',   gb: { name: 'Pembroke Dock', lat: 51.692, lng: -4.940 }, irl: { name: 'Rosslare', lat: 52.252, lng: -6.338 }, hours: 4.0, long: false },
];

/**
 * Geo context for a scenario: null for the US. For UK & IE it carries the
 * ferry fares in the scenario currency and the cost per truck-mile used to
 * turn a fare into "fare-equivalent miles" for the solver.
 * @param {Object} cfg
 * @param {number} costPerTruckMile currency per great-circle mile per truckload (rate × road × round trip)
 */
export function geoContext(cfg, costPerTruckMile) {
  if (regionOf(cfg).key !== 'uk_ie') return null;
  const d = regionDefaults('uk_ie', currencyOf(cfg).code);
  const short = cfg.ferryFareShort != null ? +cfg.ferryFareShort : d.ferryFareShort;
  const long = cfg.ferryFareLong != null ? +cfg.ferryFareLong : d.ferryFareLong;
  return { short, long, cpm: Math.max(1e-6, +costPerTruckMile || 1), road: Math.max(1, +cfg.roadFactor || 1.2) };
}

// ============================================================
// POSTCODES / EIRCODES / PARCEL ZONES (UK & Ireland)
// ============================================================

/** Normalise a UK postcode or Eircode: returns {kind, outward|key} or null. */
export function parseUkieCode(raw) {
  const s = String(raw || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!s) return null;
  // Eircode: routing key (A65, D6W) + optional 4-char unique id.
  const eir = s.replace(/\s/g, '').match(/^([AC-FHKNPRTV-Y]\d{2}|D6W)([AC-FHKNPRTV-Y0-9]{4})?$/);
  if (eir) return { kind: 'eircode', key: eir[1] };
  // UK postcode: outward code (+ optional inward part).
  const uk = s.match(/^([A-Z]{1,2}\d[A-Z\d]?)(?:\s*(\d[A-Z]{2}))?$/);
  if (uk) return { kind: 'uk', outward: uk[1] };
  return null;
}

function _num(outward) { const m = outward.match(/^[A-Z]+(\d+)/); return m ? +m[1] : NaN; }
function _area(outward) { const m = outward.match(/^[A-Z]+/); return m ? m[0] : ''; }
const _inRanges = (n, ranges) => ranges.some(([a, b]) => n >= a && n <= b);

/**
 * Parcel surcharge zone for a destination. Zones follow the common carrier
 * convention (e.g. Parcelforce): Highlands & Islands; Northern Ireland, Isle
 * of Man and Scilly; plus Republic of Ireland.
 * @param {{postcode?:string, land?:string, country?:string}} p
 * @returns {'mainland'|'highlands_islands'|'ni_offshore'|'roi'}
 */
export function parcelZoneOf(p) {
  if (p?.country === 'IE') return 'roi';
  let code = parseUkieCode(p?.postcode);
  // A bare 3-character code can read as either (W12 is London and an Eircode key):
  // a point the geocoder placed in the UK is a UK postcode.
  if (code?.kind === 'eircode' && p?.country === 'GB') {
    const m = String(p.postcode).toUpperCase().match(/^([A-Z]{1,2}\d[A-Z\d]?)/);
    code = m ? { kind: 'uk', outward: m[1] } : null;
  }
  if (code?.kind === 'eircode') return 'roi';
  if (code?.kind === 'uk') {
    const a = _area(code.outward), n = _num(code.outward);
    if (a === 'BT' || a === 'IM' || (a === 'TR' && _inRanges(n, [[21, 25]]))) return 'ni_offshore';
    if (['HS', 'ZE', 'KW', 'IV'].includes(a)) return 'highlands_islands';
    if (a === 'AB' && _inRanges(n, [[37, 38], [54, 56]])) return 'highlands_islands';
    if (a === 'FK' && _inRanges(n, [[17, 21]])) return 'highlands_islands';
    if (a === 'KA' && _inRanges(n, [[27, 28]])) return 'highlands_islands';
    if (a === 'PA' && _inRanges(n, [[20, 49], [60, 78]])) return 'highlands_islands';
    if (a === 'PH' && _inRanges(n, [[17, 26], [30, 44], [49, 50]])) return 'highlands_islands';
    return 'mainland';
  }
  if (p?.land === 'IRL' && p?.country !== 'GB') return 'roi';
  return 'mainland';
}

/**
 * Default UK & IE parcel price card (editable). Base price per parcel by
 * weight band on the sender's own landmass, then multipliers by destination
 * zone. Multipliers follow Parcelforce's published surcharges (+120% to
 * Highlands & Islands, +165% to NI / Isle of Man / Scilly); base prices are
 * placeholders to replace with your contract card.
 * @param {string} currency
 */
export function defaultUkieParcelRates(currency = 'GBP') {
  const fx = currency === 'EUR' ? EUR_PER_GBP_DEFAULT : 1;
  return {
    bands: [
      { maxKg: 2, price: 3.20 * fx },
      { maxKg: 5, price: 3.85 * fx },
      { maxKg: 10, price: 4.70 * fx },
      { maxKg: 20, price: 6.40 * fx },
      { maxKg: 30, price: 8.90 * fx },
    ],
    zoneMultiplier: { mainland: 1.0, highlands_islands: 2.2, ni_offshore: 2.65, roi: 2.65 },
    // Shipping within the island of Ireland (DC in IRL): NI and ROI are domestic-rate.
    irlZoneMultiplier: { mainland: 2.65, highlands_islands: 3.0, ni_offshore: 1.0, roi: 1.0 },
    fuelPct: 0,
  };
}

/**
 * UK & IE parcel cost for one destination. Location only matters through the
 * DC's landmass (a GB DC pays the cross-sea multiplier to Ireland and vice versa).
 * @param {{pkgCount:number, avgWeightKg:number, zone:string, dcLand:'GB'|'IRL', rates?:Object}} o
 */
export function ukieParcelCost(o) {
  const r = o.rates || defaultUkieParcelRates();
  const w = Math.max(0.01, +o.avgWeightKg || 1);
  const band = r.bands.find(b => w <= b.maxKg) || r.bands[r.bands.length - 1];
  const mult = (o.dcLand === 'IRL' ? r.irlZoneMultiplier : r.zoneMultiplier)[o.zone] ?? 1;
  const perPkg = band.price * mult * (1 + (+r.fuelPct || 0) / 100);
  return { perPkg, totalCost: perPkg * Math.max(0, +o.pkgCount || 0), zone: o.zone };
}
