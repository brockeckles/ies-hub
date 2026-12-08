/**
 * cost-model/station-price.js — M5-Price: rate-card strip (2026-07-13).
 *
 * The Price station's orienting face under the Concept-D shell, completing
 * the M5 causal walk (Volume → Operation → Economics → Price). One card
 * per pricing bucket — effective rate, Y1 revenue, derived/override source
 * — plus the revenue/margin frame. Heads all three Price sections
 * (pricingBuckets / pricing / scenarios).
 *
 * Same zero-new-wiring contract as the Economics strip: every card carries
 * data-tc-section (tool-chrome navigates to the Pricing Schedule) and
 * data-cm-cell="pb:<id>" (CM-PROV-1 opens bucket-level provenance in the
 * rail — new in M5-Price; buckets are the revenue atoms under
 * CM-authoritative pricing and never had cells before).
 *
 * PURE RENDER. ui.js assembles the bag from the memoized computeAll seam
 * (pricingSnapshot.buckets — enriched effective/recommended/override rates).
 *
 * @module tools/cost-model/station-price
 */

import { escapeHtml, escapeAttr } from '../../shared/escape.js?v=20260702-sec2';
import { renderStrip } from './shell-v2.js?v=20261208-v5f';


function fmtMoney(v) {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1e6) return '$' + (v / 1e6).toFixed(abs >= 1e7 ? 1 : 2) + 'M';
  if (abs >= 1e3) return '$' + (abs >= 1e5 ? Math.round(v / 1e3) : (v / 1e3).toFixed(1)) + 'K';
  return '$' + (abs >= 100 ? Math.round(v) : v.toFixed(2));
}

function fmtRate(rate, uom) {
  if (!Number.isFinite(rate)) return '—';
  const unit = uom === 'month' ? 'mo' : (uom || 'unit');
  return fmtMoney(rate) + '/' + unit;
}

/**
 * 2026-12-08 (Brock): the Price face is now the shared summary strip
 * (shell-v2 renderStrip) — Year 1 revenue · Year 1 margin · target ·
 * contract margin · rates. The per-bucket cards are gone: the rate-card
 * table directly below already lists every bucket, and capping the cards
 * at six forced a dead "+N more" tile.
 *
 * @param {Object} bag — assembled by ui.js:
 *   { buckets, revenue: Y1 revenue, gmPct: Y1 GM %, targetPct,
 *     termPct: contract-life GM %, termYears }
 */
export function renderPriceStrip(bag) {
  const buckets = Array.isArray(bag.buckets) ? bag.buckets : [];
  const nOvr = buckets.filter(b => b._rateSource === 'override' || b.overrideRate != null).length;
  const pct = (v) => Number.isFinite(v) ? v.toFixed(1) + '%' : '—';
  const meets = Number.isFinite(bag.gmPct) && Number.isFinite(bag.targetPct) && bag.gmPct >= bag.targetPct;
  const items = [
    { cell: 'revenue', title: 'Year 1 revenue', value: fmtMoney(bag.revenue), sub: buckets.length + ' rate' + (buckets.length === 1 ? '' : 's'), hero: true,
      hint: 'Y1 revenue — click for provenance and pricing levers' },
    { cell: 'kpi:y1Margin', title: 'Year 1 margin', value: pct(bag.gmPct), sub: meets ? 'meets target' : 'ramp-up year', hint: 'Year 1 margin — click to see how it is built' },
    { cell: 'kpi:targetMargin', title: 'Target margin', value: pct(bag.targetPct), sub: 'priced at steady state', hint: 'Target margin — click to see how prices use it' },
    { cell: 'kpi:termMargin', title: (Number(bag.termYears) || 5) + '-yr margin', value: pct(bag.termPct), sub: 'over the contract', hint: 'Contract margin — click for the year-by-year build' },
    buckets.length
      ? { cell: 'pb:_all', title: 'Rate structure', value: nOvr ? nOvr + ' override' + (nOvr === 1 ? '' : 's') : 'All derived', sub: nOvr ? 'of ' + buckets.length + ' rates' : 'from cost + target', tone: nOvr ? 'changed' : null, hint: 'Rate structure — click to see where each rate comes from' }
      : { section: 'pricingBuckets', title: 'Rate structure', value: 'No buckets yet', sub: 'start with the 5-bucket template', tone: 'estimate' },
  ];
  return '<div data-price-strip>' + renderStrip(items) + '</div>';
}

/** Scoped styles (.cmpr-*). */
export function priceStyles() {
  return '<style>' +
  '.cmpr-strip{background:#fff;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:12px;margin-bottom:14px;}' +
  '.cmpr-hd{display:flex;align-items:center;gap:8px;padding:9px 15px;border-bottom:1px solid var(--ies-gray-100,#f5f5f4);}' +
  '.cmpr-k{font-size:9.5px;font-weight:700;letter-spacing:.08em;color:var(--ies-gray-400,#a8a29e);}' +
  '.cmpr-hint{color:var(--ies-gray-400,#a8a29e);font-size:11px;}' +
  '.cmpr-link{margin-left:auto;background:none;border:none;padding:0;font-size:11px;font-weight:600;color:var(--c-info-ink,#1d4ed8);cursor:pointer;}' +
  '.cmpr-link:hover{text-decoration:underline;}' +
  '.cmpr-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;padding:11px 15px;}' +
  '.cmpr-card{min-width:0;border:1.5px solid var(--ies-gray-200,#e7e5e4);border-radius:10px;padding:8px 11px;background:var(--ies-gray-50,#fafaf9);cursor:pointer;text-align:left;}' +
  '.cmpr-card:hover{border-color:var(--ies-orange,#ff3a00);background:var(--c-brand-soft,#fff1ec);}' +
  '.cmpr-card--frame{border-top:3px solid var(--ies-orange,#ff3a00);}' +
  '.cmpr-card--more{display:grid;place-items:center;font-size:11.5px;font-weight:700;color:var(--ies-gray-600,#57534e);}' +
  '.cmpr-card--empty{grid-column:span 3;}' +
  '.cmpr-lb{display:flex;align-items:center;justify-content:space-between;gap:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;font-weight:700;color:var(--ies-gray-800,#292524);}' +
  '.cmpr-v{display:block;font-family:var(--font-display,Georgia,serif);font-size:15px;font-weight:700;margin:1px 0;color:var(--ies-gray-900,#1c1917);font-variant-numeric:tabular-nums;}' +
  '.cmpr-s{display:block;font-size:10px;color:var(--ies-gray-600,#57534e);font-variant-numeric:tabular-nums;}' +
  '.cmpr-pill{font-size:8.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;border-radius:8px;padding:1px 6px;background:var(--c-info-soft,#eff6ff);color:var(--c-info-ink,#1d4ed8);}' +
  '.cmpr-pill--ovr{background:var(--c-warn-soft,#fffbeb);color:var(--c-warn-ink,#b45309);}' +
  '</style>';
}
