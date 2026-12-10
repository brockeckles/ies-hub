/**
 * ORBIT — demand-file ingestion. PURE: turns a parsed sheet (array of rows)
 * plus a column mapping into points. The UI parses the file (SheetJS) and
 * renders the mapping wizard; everything else happens here so it is testable.
 *
 * @module tools/center-of-gravity/ingest
 */

import { lookupLocation } from './calc.js?v=20261210-o1';

/** Column roles offered by the mapping wizard, per region. */
export function columnRoles(region) {
  const common = [
    { value: '', label: 'Ignore' },
    { value: 'name', label: 'Name / label' },
    { value: 'units', label: 'Demand (volume)' },
    { value: 'lat', label: 'Latitude' },
    { value: 'lng', label: 'Longitude' },
    { value: 'type', label: 'Type (demand / supply)' },
    { value: 'parcelShare', label: 'Parcel share %' },
  ];
  if (region === 'uk_ie') {
    return [...common.slice(0, 3),
      { value: 'postcode', label: 'Postcode / Eircode' },
      { value: 'place', label: 'Town / local authority / county' },
      ...common.slice(3),
      { value: 'avgPkgWeight', label: 'Avg parcel weight (kg)' }];
  }
  return [...common.slice(0, 3),
    { value: 'zip5', label: 'ZIP (5-digit)' },
    { value: 'zip3', label: 'ZIP (3-digit)' },
    { value: 'city', label: 'City' },
    { value: 'state', label: 'State' },
    { value: 'cityState', label: 'City, State (combined)' },
    ...common.slice(3),
    { value: 'avgPkgWeight', label: 'Avg pkg weight (lb)' }];
}

const UK_PC = /^[A-Z]{1,2}\d[A-Z\d]?\s*(\d[A-Z]{2})?$/i;
const EIR = /^([AC-FHKNPRTV-Y]\d{2}|D6W)\s*[AC-FHKNPRTV-Y0-9]{4}$/i;

/** Guess column roles from a header row and the first data rows. */
export function autoDetectMapping(aoa, headerRow, region = 'us') {
  const mapping = {};
  if (!aoa || aoa.length === 0) return mapping;
  const dataRows = aoa.slice(headerRow ? 1 : 0).slice(0, 25);
  const ncol = Math.max(0, ...dataRows.map(r => (r ? r.length : 0)));
  const used = () => new Set(Object.values(mapping));
  const hint = (i) => {
    const h = String(headerRow?.[i] || '').toLowerCase();
    if (!h) return null;
    if (/eircode|post ?code|postal/.test(h)) return region === 'uk_ie' ? 'postcode' : 'zip5';
    if (/(^|\W)zip/.test(h)) return region === 'uk_ie' ? 'postcode' : (/3/.test(h) ? 'zip3' : 'zip5');
    if (/^(lat|latitude)$/.test(h.trim())) return 'lat';
    if (/^(lng|lon|long|longitude)$/.test(h.trim())) return 'lng';
    if (/^(town|city|place|county|local authority|district)$/.test(h.trim())) return region === 'uk_ie' ? 'place' : 'city';
    if (/^state$/.test(h.trim())) return 'state';
    if (/units|volume|demand|qty|quantity|annual|weight|tonnes|kg|lbs?$/.test(h) && !/avg|pkg|parcel/.test(h)) return 'units';
    if (/name|label|customer|store|site|location/.test(h)) return 'name';
    if (/(pkg|package|parcel).*(weight|wt|kg|lb)/.test(h)) return 'avgPkgWeight';
    if (/parcel.*(share|pct|%)/.test(h)) return 'parcelShare';
    if (/^type$/.test(h.trim())) return 'type';
    return null;
  };
  for (let i = 0; i < ncol; i++) { const h = hint(i); if (h && !used().has(h)) mapping[i] = h; }
  for (let i = 0; i < ncol; i++) {
    if (mapping[i]) continue;
    let n = 0, zip5 = 0, zip3 = 0, pc = 0, lat = 0, lng = 0;
    for (const r of dataRows) {
      const v = r?.[i]; if (v == null || v === '') continue; n++;
      const s = String(v).trim();
      if (/^\d{5}$/.test(s)) zip5++; else if (/^\d{3}$/.test(s)) zip3++;
      if (UK_PC.test(s) || EIR.test(s)) pc++;
      const f = parseFloat(s);
      if (/\./.test(s) && Number.isFinite(f)) { if (f >= -90 && f <= 90) lat++; if (f >= -180 && f <= 180) lng++; }
    }
    if (!n) continue;
    const u = used();
    if (region === 'uk_ie' && pc / n > 0.7 && !u.has('postcode')) mapping[i] = 'postcode';
    else if (region !== 'uk_ie' && zip5 / n > 0.7 && !u.has('zip5')) mapping[i] = 'zip5';
    else if (region !== 'uk_ie' && zip3 / n > 0.7 && !u.has('zip3') && !u.has('zip5')) mapping[i] = 'zip3';
    else if (lat / n > 0.7 && !u.has('lat')) mapping[i] = 'lat';
    else if (lng / n > 0.7 && !u.has('lng')) mapping[i] = 'lng';
  }
  if (!used().has('units')) {
    for (let i = ncol - 1; i >= 0; i--) {
      if (mapping[i]) continue;
      const nums = dataRows.filter(r => r?.[i] != null && r[i] !== '' && Number.isFinite(Number(String(r[i]).replace(/[,£$€\s]/g, '')))).length;
      if (nums / Math.max(1, dataRows.length) > 0.7) { mapping[i] = 'units'; break; }
    }
  }
  return mapping;
}

/** True when the mapping has a demand column and at least one way to locate a row. */
export function mappingIsValid(mapping) {
  const r = new Set(Object.values(mapping || {}));
  const loc = (r.has('lat') && r.has('lng')) || r.has('zip5') || r.has('zip3') || r.has('cityState')
    || (r.has('city')) || r.has('postcode') || r.has('place');
  return r.has('units') && loc;
}

const num = (v) => Number(String(v ?? '').replace(/[,£$€%\s]/g, ''));

/**
 * Convert rows into points. Rows that cannot be located, or carry no
 * positive demand, come back as type 'excluded' so the user can see them.
 * @param {any[][]} aoa sheet rows
 * @param {Object<number,string>} mapping column index → role
 * @param {{hasHeader?:boolean, region?:string, zip5?:Function, idPrefix?:string, weightUnit?:string}} opts
 * @returns {{points:Object[], loaded:number, excluded:number}}
 */
export function rowsToPoints(aoa, mapping, opts = {}) {
  const region = opts.region || 'us';
  const col = {};
  for (const [ci, role] of Object.entries(mapping || {})) if (role) col[role] = +ci;
  const rows = (aoa || []).slice(opts.hasHeader ? 1 : 0);
  const prefix = opts.idPrefix || ('p' + Date.now().toString(36));
  const out = [];
  let loaded = 0, excluded = 0;
  const kgToLb = 2.2046226218;
  rows.forEach((row, ri) => {
    if (!row || row.every(c => c === '' || c == null)) return;
    let hit = null, desc = '';
    if ('lat' in col && 'lng' in col) {
      const la = num(row[col.lat]), ln = num(row[col.lng]);
      if (Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) {
        hit = { name: `${la.toFixed(3)}, ${ln.toFixed(3)}`, lat: la, lng: ln };
      }
      desc = `${row[col.lat]}, ${row[col.lng]}`;
    }
    if (region === 'uk_ie') {
      if (!hit && 'postcode' in col) { desc = String(row[col.postcode] ?? '').trim(); if (desc) hit = lookupLocation(desc, { region }); }
      if (!hit && 'place' in col) { desc = String(row[col.place] ?? '').trim(); if (desc) hit = lookupLocation(desc, { region }); }
    } else {
      if (!hit && 'zip5' in col) {
        const z = String(row[col.zip5] ?? '').replace(/\D/g, '').padStart(5, '0').slice(-5);
        desc = `ZIP ${z}`; if (/^\d{5}$/.test(z)) hit = lookupLocation(z, { zip5: opts.zip5 });
      }
      if (!hit && 'zip3' in col) {
        const z = String(row[col.zip3] ?? '').replace(/\D/g, '').padStart(3, '0').slice(-3);
        desc = `ZIP3 ${z}`; if (/^\d{3}$/.test(z)) hit = lookupLocation(z);
      }
      if (!hit && 'cityState' in col) { desc = String(row[col.cityState] ?? '').trim(); if (desc) hit = lookupLocation(desc); }
      if (!hit && 'city' in col) {
        const c = String(row[col.city] ?? '').trim(), s = 'state' in col ? String(row[col.state] ?? '').trim() : '';
        desc = s ? `${c}, ${s}` : c; if (c) hit = lookupLocation(desc);
      }
    }
    const units = num(row[col.units]);
    const okUnits = Number.isFinite(units) && units > 0;
    const name = 'name' in col ? String(row[col.name] ?? '').trim() : '';
    const id = `${prefix}_${ri}`;
    if (!hit || !okUnits) {
      excluded++;
      out.push({ id, name: name || desc || `Row ${ri + 1}`, lat: null, lng: null, weight: okUnits ? units : 0, type: 'excluded',
        excludedReason: !hit ? `location not found${desc ? ` (${desc})` : ''}` : 'missing or zero demand' });
      return;
    }
    const type = 'type' in col && /^s/i.test(String(row[col.type] ?? '')) ? 'supply' : 'demand';
    const p = { id, name: name || hit.name, lat: hit.lat, lng: hit.lng, weight: units, type };
    if (hit.land) p.land = hit.land;
    if (hit.country) p.country = hit.country;
    if (hit.postcode) p.postcode = hit.postcode;
    if (hit.precision) p.precision = hit.precision;
    if ('avgPkgWeight' in col) {
      const w = num(row[col.avgPkgWeight]);
      if (Number.isFinite(w) && w > 0) p.avgPackageWeightLb = region === 'uk_ie' ? w * kgToLb : w;
    }
    if ('parcelShare' in col) {
      const s = num(row[col.parcelShare]);
      if (Number.isFinite(s)) p.parcelSharePct = Math.max(0, Math.min(100, s));
    }
    loaded++;
    out.push(p);
  });
  return { points: out, loaded, excluded };
}

/**
 * Guess the volume unit from a column header ("Tonnes", "Weight (kg)",
 * "lbs", "Pallets"…). Returns a WEIGHT_UNIT_OPTIONS value or null.
 * @param {unknown} header
 * @returns {string|null}
 */
export function detectVolumeUnit(header) {
  const h = String(header ?? '').toLowerCase();
  if (!h) return null;
  if (/\b(tonnes?|tons?|metric ?tons?|mt|t)\b/.test(h)) return 'tonnes';
  if (/\b(kgs?|kilo(gram)?s?)\b/.test(h)) return 'kg';
  if (/\b(lbs?|pounds?)\b/.test(h)) return 'lb';
  if (/\b(cwt|hundredweight)\b/.test(h)) return 'cwt';
  if (/\bpallets?\b/.test(h)) return 'pallets';
  if (/\bcases?\b|\bcartons?\b/.test(h)) return 'cases';
  if (/\borders?\b/.test(h)) return 'orders';
  if (/\bunits?\b|\beaches\b|\bqty\b/.test(h)) return 'units';
  return null;
}
