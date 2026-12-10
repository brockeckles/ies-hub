/**
 * ORBIT — Leaflet maps (demand preview + results). Every coordinate is
 * checked before it reaches Leaflet: one null lat/lng throws inside Leaflet
 * and silently aborts the whole draw (the 2026-06-01 "invisible markers"
 * root cause), so `_ok()` guards each layer.
 * @module tools/center-of-gravity/ui-map
 */
import { FERRY_ROUTES, toDisplayDistance, distanceUnit } from './region.js?v=20261210-o1';

export const SITE_COLORS = ['#ff3a00', '#2563eb', '#059669', '#7c3aed', '#d97706', '#db2777', '#0891b2', '#4d7c0f', '#b91c1c', '#4338ca', '#0f766e', '#a16207', '#be185d', '#1d4ed8', '#15803d'];
export const siteColor = (i) => SITE_COLORS[i % SITE_COLORS.length];

const DEFAULT_BASEMAPS = {
  voyager: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', attr: '&copy; Esri · HERE · Garmin · OpenStreetMap contributors' },
  positron: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: '&copy; Esri · HERE · Garmin · OpenStreetMap contributors' },
  satellite: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: '&copy; Esri · Maxar · Earthstar Geographics' },
};
let _basemapOverrides = null;
/** Host-supplied tile servers (standalone module: mountOrbit({basemaps})). */
export function setBasemaps(map) { _basemapOverrides = map || null; }

const _ok = (p) => p && Number.isFinite(+p.lat) && Number.isFinite(+p.lng);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function _base(map, key) {
  const all = { ...DEFAULT_BASEMAPS, ...(_basemapOverrides || {}) };
  const bm = all[key] || all.positron;
  window.L.tileLayer(bm.url, { maxZoom: 18, attribution: bm.attr, subdomains: bm.sub || 'abc' }).addTo(map);
}

function _newMap(container, basemap) {
  const L = window.L;
  if (!L || !container) return null;
  if (container._orbMap) { try { container._orbMap.remove(); } catch (_) { /* already gone */ } container._orbMap = null; }
  const map = L.map(container, { zoomControl: true, attributionControl: true, preferCanvas: true, worldCopyJump: false });
  _base(map, basemap);
  L.control.scale({ imperial: true, metric: true, position: 'bottomleft' }).addTo(map);
  container._orbMap = map;
  return map;
}

function _fit(map, latlngs, fallback) {
  const L = window.L;
  const pts = latlngs.filter(_ok).map(p => [+p.lat, +p.lng]);
  if (pts.length >= 2) map.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 9 });
  else if (pts.length === 1) map.setView(pts[0], 7);
  else map.setView(fallback.center, fallback.zoom);
}

const FALLBACK = { us: { center: [39.5, -97], zoom: 4 }, uk_ie: { center: [54.0, -4.0], zoom: 5 } };

/** Demand preview: points sized by volume; supply points as dark squares. */
export function drawDemandMap(container, points, cfg, opts = {}) {
  const L = window.L;
  if (!L) { if (container) container.innerHTML = '<div class="orb-empty">Map library not loaded.</div>'; return null; }
  const map = _newMap(container, opts.basemap || 'positron');
  if (!map) return null;
  const live = (points || []).filter(p => p.type !== 'excluded' && _ok(p));
  const maxW = Math.max(1, ...live.map(p => +p.weight || 0));
  for (const p of live) {
    const r = 3 + 12 * Math.sqrt((+p.weight || 0) / maxW);
    const supply = p.type === 'supply';
    const m = L.circleMarker([+p.lat, +p.lng], {
      radius: supply ? Math.max(6, r) : r, color: supply ? '#047857' : '#171717', weight: supply ? 2 : 0.8,
      fillColor: supply ? '#10b981' : '#525252', fillOpacity: supply ? 0.85 : 0.45,
    }).addTo(map);
    m.bindTooltip(`${esc(p.name)} · ${Math.round(+p.weight || 0).toLocaleString()}${supply ? ' · inbound' : ''}`, { className: 'orb-tip' });
  }
  _fit(map, live, FALLBACK[cfg.region] || FALLBACK.us);
  setTimeout(() => map.invalidateSize(), 50);
  return map;
}

/**
 * Results map: demand coloured by serving site, numbered site markers,
 * existing sites as squares, optional assignment lines (ferry legs drawn
 * through their ports, the sea crossing dashed) and service-radius rings.
 */
export function drawResultsMap(container, points, solved, cfg, opts = {}) {
  const L = window.L;
  if (!L) { if (container) container.innerHTML = '<div class="orb-empty">Map library not loaded.</div>'; return null; }
  const res = solved?.result;
  const map = _newMap(container, opts.basemap || 'voyager');
  if (!map || !res) return map;
  const byId = new Map((points || []).filter(_ok).map(p => [p.id, p]));
  const maxW = Math.max(1, ...[...byId.values()].map(p => +p.weight || 0));
  const centers = (res.centers || []).filter(_ok);

  if (opts.rings && +cfg.maxServiceMiles > 0) {
    const radiusM = (+cfg.maxServiceMiles / Math.max(1, +cfg.roadFactor || 1.2)) * 1609.344;
    res.centers.forEach((c, i) => {
      if (!_ok(c)) return;
      L.circle([c.lat, c.lng], { radius: radiusM, color: siteColor(i), weight: 1, fillColor: siteColor(i), fillOpacity: 0.06, dashArray: '4 4' }).addTo(map);
    });
  }

  if (opts.lines) {
    for (const a of res.assignments || []) {
      const p = byId.get(a.pointId), c = res.centers[a.clusterId];
      if (!_ok(p) || !_ok(c)) continue;
      const col = siteColor(a.clusterId);
      if (a.ferry) {
        const r = FERRY_ROUTES.find(x => x.id === a.ferry);
        if (r) {
          const near = (c.land || 'GB') === 'GB' ? r.gb : r.irl, far = (c.land || 'GB') === 'GB' ? r.irl : r.gb;
          L.polyline([[c.lat, c.lng], [near.lat, near.lng]], { color: col, weight: 1, opacity: 0.45 }).addTo(map);
          L.polyline([[near.lat, near.lng], [far.lat, far.lng]], { color: '#0f172a', weight: 2, opacity: 0.8, dashArray: '6 5' })
            .bindTooltip(`Ferry ${esc(r.gb.name)}–${esc(r.irl.name)} · ${r.hours} h`, { className: 'orb-tip' }).addTo(map);
          L.polyline([[far.lat, far.lng], [p.lat, p.lng]], { color: col, weight: 1, opacity: 0.45 }).addTo(map);
          continue;
        }
      }
      L.polyline([[c.lat, c.lng], [p.lat, p.lng]], { color: col, weight: 1, opacity: 0.35 }).addTo(map);
    }
  }

  for (const a of res.assignments || []) {
    const p = byId.get(a.pointId);
    if (!_ok(p)) continue;
    const r = 3 + 11 * Math.sqrt((+p.weight || 0) / maxW);
    const out = a.outOfService;
    L.circleMarker([+p.lat, +p.lng], {
      radius: r, color: out ? '#b91c1c' : '#ffffff', weight: out ? 1.6 : 0.6,
      fillColor: siteColor(a.clusterId), fillOpacity: 0.7,
    }).bindTooltip(`${esc(p.name)} · ${Math.round(+p.weight || 0).toLocaleString()} · ${Math.round(toDisplayDistance(a.landMi ?? a.distanceToCenter, cfg)).toLocaleString()} ${distanceUnit(cfg)} to site ${a.clusterId + 1}${a.ferry ? ' (ferry)' : ''}${out ? ' · outside service limit' : ''}`, { className: 'orb-tip' }).addTo(map);
  }

  for (const d of solved.current?.centers || []) {
    if (!_ok(d)) continue;
    L.marker([d.lat, d.lng], { icon: L.divIcon({ className: '', html: '<div class="orb-site-marker orb-site-marker--cur">■</div>', iconSize: [30, 30], iconAnchor: [15, 15] }) })
      .bindTooltip(`Existing: ${esc(d.nearestCity || d.candidateLabel || '')}`, { className: 'orb-tip' }).addTo(map);
  }
  res.centers.forEach((c, i) => {
    if (!_ok(c)) return;
    L.marker([c.lat, c.lng], { zIndexOffset: 1000, icon: L.divIcon({ className: '', html: `<div class="orb-site-marker" style="background:${siteColor(i)}">${i + 1}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) })
      .bindTooltip(`Site ${i + 1}: ${esc(c.candidateLabel || c.nearestCity || '')}`, { className: 'orb-tip', permanent: !!opts.labels, direction: 'top', offset: [0, -14] }).addTo(map);
  });

  _fit(map, [...byId.values(), ...centers], FALLBACK[cfg.region] || FALLBACK.us);
  setTimeout(() => map.invalidateSize(), 50);
  return map;
}
