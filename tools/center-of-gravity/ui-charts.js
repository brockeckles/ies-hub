/**
 * ORBIT — SVG charts (pure string builders; no DOM).
 *  - tradeoffChart: network cost by number of sites (transport + facility),
 *    coverage % within the service limit as a line; current k in the accent.
 *  - coverageChart: share of demand served within each distance, proposed
 *    vs current network, with the service limit marked.
 * @module tools/center-of-gravity/ui-charts
 */
import { formatMoney, toDisplayDistance, distanceUnit } from './region.js?v=20261210-o1';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ACCENT = 'var(--ies-orange,#ff3a00)';
const INK = '#171717', GRID = '#ececec', MUTED = '#c9c9c9', MUTED2 = '#8f8f8f', TXT = '#525252';

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * @param {Array<{k:number,transportCost:number,facilityCost:number,totalCost:number,coveragePct:number|null,isRecommended?:boolean}>} sweep
 * @param {number} currentK
 * @param {Object} cfg
 */
export function tradeoffChart(sweep, currentK, cfg) {
  if (!Array.isArray(sweep) || !sweep.length) return '';
  const W = 440, H = 270, L = 56, R = 38, T = 18, B = 38;
  const pw = W - L - R, ph = H - T - B;
  const ymax = niceMax(Math.max(...sweep.map(r => r.totalCost)));
  const band = pw / sweep.length, bw = Math.min(42, band * 0.56);
  const y = (v) => T + ph - (v / ymax) * ph;
  const hasCov = sweep.some(r => r.coveragePct != null);
  const yc = (p) => T + ph - (p / 100) * ph;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * ymax);
  let s = `<svg class="orb-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Network cost by number of sites">`;
  for (const t of ticks) {
    s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="${t === 0 ? '#bdbdbd' : GRID}"/>`;
    s += `<text x="${L - 8}" y="${y(t) + 4}" text-anchor="end" font-size="10.5" fill="${TXT}">${esc(formatMoney(t, cfg, { compact: true }))}</text>`;
  }
  if (hasCov) {
    for (const p of [0, 50, 100]) s += `<text x="${W - R + 8}" y="${yc(p) + 4}" font-size="10.5" fill="${TXT}">${p}%</text>`;
  }
  sweep.forEach((r, i) => {
    const cx = L + band * (i + 0.5), x = cx - bw / 2;
    const on = r.k === currentK;
    const tH = (r.transportCost / ymax) * ph, fH = (r.facilityCost / ymax) * ph;
    const fill = on ? ACCENT : MUTED2, fill2 = on ? 'rgba(255,58,0,.45)' : MUTED;
    s += `<g class="orb-kbar" data-orb-k="${r.k}" style="cursor:pointer">`;
    s += `<rect x="${cx - band / 2}" y="${T}" width="${band}" height="${ph}" fill="transparent"/>`;
    s += `<rect x="${x}" y="${T + ph - tH}" width="${bw}" height="${Math.max(0, tH)}" fill="${fill}" rx="2"><title>k = ${r.k}: transport ${esc(formatMoney(r.transportCost, cfg))}</title></rect>`;
    if (fH > 0) s += `<rect x="${x}" y="${T + ph - tH - fH}" width="${bw}" height="${fH}" fill="${fill2}" rx="2"><title>k = ${r.k}: sites ${esc(formatMoney(r.facilityCost, cfg))}</title></rect>`;
    s += `<text x="${cx}" y="${y(r.totalCost) - 6}" text-anchor="middle" font-size="10.5" font-weight="${on ? 700 : 500}" fill="${on ? INK : TXT}">${esc(formatMoney(r.totalCost, cfg, { compact: true }))}</text>`;
    s += `<text x="${cx}" y="${H - B + 16}" text-anchor="middle" font-size="11" font-weight="${on ? 700 : 500}" fill="${INK}">${r.k}${r.isRecommended ? '★' : ''}</text>`;
    s += `</g>`;
  });
  if (hasCov) {
    const pts = sweep.map((r, i) => `${L + band * (i + 0.5)},${yc(r.coveragePct ?? 0)}`).join(' ');
    s += `<polyline points="${pts}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-dasharray="4 3"/>`;
    sweep.forEach((r, i) => { s += `<circle cx="${L + band * (i + 0.5)}" cy="${yc(r.coveragePct ?? 0)}" r="3" fill="#fff" stroke="${INK}" stroke-width="1.4"><title>k = ${r.k}: ${(r.coveragePct ?? 0).toFixed(0)}% of demand within the service limit</title></circle>`; });
  }
  s += `<text x="${L + pw / 2}" y="${H - 4}" text-anchor="middle" font-size="10.5" fill="${TXT}">Number of sites (★ = recommended)</text>`;
  s += `</svg>`;
  return s;
}

/**
 * @param {{curve:Array<{miles:number,pct:number}>}} cov proposed
 * @param {{curve:Array<{miles:number,pct:number}>}|null} cur current network
 * @param {number} serviceMi service limit (internal miles; 0 = none)
 * @param {Object} cfg
 */
export function coverageChart(cov, cur, serviceMi, cfg) {
  if (!cov?.curve?.length) return '';
  const W = 440, H = 250, L = 40, R = 14, T = 16, B = 36;
  const pw = W - L - R, ph = H - T - B;
  const allMi = [...cov.curve, ...(cur?.curve || [])].map(p => p.miles);
  const xmaxMi = Math.max(...allMi, serviceMi || 0) || 1;
  const xmaxD = niceMax(toDisplayDistance(xmaxMi, cfg));
  const x = (mi) => L + (toDisplayDistance(mi, cfg) / xmaxD) * pw;
  const y = (p) => T + ph - (p / 100) * ph;
  let s = `<svg class="orb-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of demand served within each distance">`;
  for (const p of [0, 25, 50, 75, 100]) {
    s += `<line x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}" stroke="${p === 0 ? '#bdbdbd' : GRID}"/>`;
    s += `<text x="${L - 6}" y="${y(p) + 4}" text-anchor="end" font-size="10.5" fill="${TXT}">${p}%</text>`;
  }
  for (let i = 0; i <= 4; i++) {
    const d = (xmaxD / 4) * i;
    s += `<text x="${L + (d / xmaxD) * pw}" y="${H - B + 15}" text-anchor="middle" font-size="10.5" fill="${TXT}">${Math.round(d).toLocaleString()}</text>`;
  }
  const path = (curve) => curve.map((p, i) => `${i ? 'L' : 'M'}${x(p.miles).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ');
  if (cur?.curve?.length) s += `<path d="${path(cur.curve)}" fill="none" stroke="${MUTED2}" stroke-width="1.8" stroke-dasharray="5 4"><title>Current network</title></path>`;
  s += `<path d="${path(cov.curve)}" fill="none" stroke="${ACCENT}" stroke-width="2.4"><title>Proposed network</title></path>`;
  if (serviceMi > 0) {
    s += `<line x1="${x(serviceMi)}" x2="${x(serviceMi)}" y1="${T}" y2="${T + ph}" stroke="${INK}" stroke-width="1" stroke-dasharray="2 3"/>`;
    s += `<text x="${x(serviceMi) + 4}" y="${T + 11}" font-size="10.5" fill="${INK}">service limit</text>`;
  }
  s += `<text x="${L + pw / 2}" y="${H - 3}" text-anchor="middle" font-size="10.5" fill="${TXT}">Road ${distanceUnit(cfg)} to serving site${cfg.region === "uk_ie" ? " (ferry = driving time)" : ""}</text>`;
  s += `</svg>`;
  return s;
}
