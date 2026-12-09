/**
 * IES Hub — CREW utilization visuals, shared by CREW and PULSE.
 * Render functions return HTML/SVG strings; bindUtilChart() wires hover.
 * Gateway palette: ink lines, one orange accent (this week, over the 80%
 * project ceiling). One y-scale (percent) — never dual-axis: project
 * utilization is % of time worked, hours-vs-capacity is % of 40 h.
 *
 * @module hub/crew/charts
 */
import { weekLabel, PROJECT_CEILING } from './calc.js?v=20261209-q5';

/** Project utilization ceiling line (GXO: keep project time under 80% of time worked). */
export const CEILING = PROJECT_CEILING;
const INK = '#171717', MUTED = '#a3a3a3', ACC = '#ff3a00';
const pctTxt = (v) => (v == null || !Number.isFinite(v) ? '–' : Math.round(v) + '%');

/**
 * Weekly utilization line chart: project utilization (ink, primary; % of
 * time worked) and hours vs capacity (gray), solid for actuals, dashed for
 * forecast; the current week plots the rate among people who have entered
 * hours; holiday weeks are labeled; dashed orange ceiling at 80% — project
 * points above it turn orange (over-utilized).
 *
 * @param {Array} trend  crew.teamTrend output (needs pct, projectPct, reported*, timeOffPct)
 * @param {{id:string, height?:number}} opts
 */
export function utilChart(trend, { id, height = 250 } = {}) {
  if (!trend || !trend.length) return '<div class="ut-empty">No hours yet.</div>';
  const W = 860, H = height, P = { l: 44, r: 118, t: 26, b: 52 };
  const pw = W - P.l - P.r, ph = H - P.t - P.b;
  const vals = trend.map(t => {
    const partial = t.current && t.reported < t.headcount;
    return { ...t, partial,
      proj: partial ? t.reportedProjectPct : t.projectPct,
      all: partial ? t.reportedPct : t.pct };
  });
  const max = Math.max(110, Math.ceil(Math.max(...vals.map(v => v.all)) / 10) * 10 + 5);
  // Dynamic floor (Brock, 2026-12-09): start 10 points under the lowest
  // value, rounded down to 10, so the weekly swing around the 80% ceiling
  // reads. Never above 60, so the ceiling always has air under it.
  const lo = Math.min(...vals.flatMap(v => [v.proj, v.all]).filter(Number.isFinite));
  const min = Math.max(0, Math.min(60, Math.floor((lo - 10) / 10) * 10));
  const x = (i) => P.l + (trend.length === 1 ? pw / 2 : (i * pw) / (trend.length - 1));
  const y = (v) => P.t + ph * (1 - (Math.min(max, Math.max(min, v)) - min) / (max - min));
  const fcStart = vals.findIndex(v => v.category === 'Forecast');
  const curIdx = vals.findIndex(v => v.current);
  const path = (key, from, to) => vals.slice(from, to + 1).map((v, k) => `${k ? 'L' : 'M'}${x(from + k).toFixed(1)},${y(v[key]).toFixed(1)}`).join('');
  const lastAct = fcStart < 0 ? vals.length - 1 : Math.max(0, fcStart - 1);
  const area = `M${x(0)},${y(min)} ` + vals.slice(0, lastAct + 1).map((v, i) => `L${x(i).toFixed(1)},${y(v.proj).toFixed(1)}`).join(' ') + ` L${x(lastAct)},${y(min)} Z`;

  const ticks = [...new Set([min, ...[20, 40, 60].filter(v => v > min + 8 && v < CEILING - 8), 100])];
  const grid = ticks.map(v => `<line x1="${P.l}" x2="${P.l + pw}" y1="${y(v)}" y2="${y(v)}" class="ut-gl${v === 100 ? ' ut-gl--cap' : ''}"/>
    <text x="${P.l - 8}" y="${y(v) + 3.5}" text-anchor="end" class="ut-ax">${v}%</text>`).join('');
  const band = `<rect x="${P.l}" y="${y(max)}" width="${pw}" height="${y(CEILING) - y(max)}" class="ut-band"/>
    <line x1="${P.l}" x2="${P.l + pw}" y1="${y(CEILING)}" y2="${y(CEILING)}" class="ut-ceil"/>
    <text x="${P.l - 8}" y="${y(CEILING) + 3.5}" text-anchor="end" class="ut-ax ut-ax--ceil">${CEILING}%</text>`;
  const fcShade = fcStart > 0 ? `<rect x="${(x(fcStart - 1) + x(fcStart)) / 2}" y="${P.t - 18}" width="${P.l + pw - (x(fcStart - 1) + x(fcStart)) / 2 + 8}" height="${ph + 18}" class="ut-fc"/>
    <text x="${(x(fcStart - 1) + x(fcStart)) / 2 + 8}" y="${P.t - 6}" class="ut-fc-l">Forecast</text>` : '';
  const lines = `
    <path d="${area}" fill="url(#${id}-g)"/>
    <path d="${path('all', 0, lastAct)}" class="ut-l ut-l--all"/>
    ${fcStart > 0 ? `<path d="${path('all', lastAct, vals.length - 1)}" class="ut-l ut-l--all ut-dash"/>` : ''}
    <path d="${path('proj', 0, lastAct)}" class="ut-l ut-l--proj"/>
    ${fcStart > 0 ? `<path d="${path('proj', lastAct, vals.length - 1)}" class="ut-l ut-l--proj ut-dash"/>` : ''}`;
  const pts = vals.map((v, i) => {
    const cur = i === curIdx;
    return `<circle cx="${x(i)}" cy="${y(v.proj)}" r="${cur ? 5.5 : 3.5}" class="ut-pt${v.proj > CEILING ? ' ut-pt--over' : ''}${cur ? ' ut-pt--cur' : ''}${v.partial ? ' ut-pt--partial' : ''}${v.category === 'Forecast' ? ' ut-pt--fc' : ''}"/>`;
  }).join('');
  const xl = vals.map((v, i) => `<text x="${x(i)}" y="${H - P.b + 18}" text-anchor="middle" class="ut-ax${v.current ? ' ut-ax--cur' : ''}">${v.current ? 'This week' : weekLabel(v.week)}</text>
    ${v.timeOffPct >= 15 ? `<text x="${x(i)}" y="${H - P.b + 33}" text-anchor="middle" class="ut-note">Holiday</text>` : ''}`).join('');
  const last = vals[vals.length - 1];
  let ly1 = y(last.proj), ly2 = y(last.all);
  if (Math.abs(ly1 - ly2) < 30) { if (ly1 >= ly2) ly1 = ly2 + 30; else ly2 = ly1 + 30; }
  const endLabels = `
    <text x="${x(vals.length - 1) + 12}" y="${ly2 - 2}" class="ut-end ut-end--all">${last.category === 'Forecast' ? 'Hours · ' + weekLabel(last.week) + ' fcst' : 'Hours vs capacity'}</text>
    <text x="${x(vals.length - 1) + 12}" y="${ly2 + 11}" class="ut-end-v ut-end--all">${pctTxt(last.all)}</text>
    <text x="${x(vals.length - 1) + 12}" y="${ly1 - 2}" class="ut-end">${last.category === 'Forecast' ? 'Project · ' + weekLabel(last.week) + ' fcst' : 'Project utilization'}</text>
    <text x="${x(vals.length - 1) + 12}" y="${ly1 + 11}" class="ut-end-v${last.proj > CEILING ? ' is-over' : ''}">${pctTxt(last.proj)}</text>`;
  const step = trend.length > 1 ? pw / (trend.length - 1) : pw;
  const hits = vals.map((v, i) => `<rect class="ut-hit" x="${x(i) - step / 2}" y="${P.t - 18}" width="${step}" height="${ph + 18}"
    data-i="${i}" data-x="${x(i)}" data-y="${y(v.proj)}"
    data-ut="${encodeURIComponent(JSON.stringify({
      wk: (v.current ? 'This week · ' : '') + 'Week of ' + weekLabel(v.week) + (v.category === 'Forecast' ? ' · forecast' : ''),
      proj: pctTxt(v.proj), all: pctTxt(v.all), hrs: Math.round(v.projectHours) + ' of ' + Math.round(v.hours - v.timeOff) + ' h worked' + (v.partial ? ' so far' : ''),
      over: v.proj > CEILING,
      off: v.timeOff ? Math.round(v.timeOff) + ' h holiday / PTO' : '',
      note: v.partial ? `${v.reported} of ${v.headcount} people have entered hours; rates are among them` : '' }))}"/>`).join('');
  return `<div class="ut-chart" id="${id}">
    <div class="ut-key"><span><i class="k-p"></i>Project utilization (% of time worked)</span><span><i class="k-a"></i>Hours vs capacity</span><span><i class="k-d"></i>Forecast</span><span><i class="k-c"></i>Over-utilized above ${CEILING}%</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Team utilization by week: project utilization against the 80% ceiling, and hours against capacity">
      <defs><linearGradient id="${id}-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity=".10"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></linearGradient></defs>
      ${fcShade}${band}${grid}<g class="ut-draw">${lines}${pts}${endLabels}</g>${xl}
      <line class="ut-cross" x1="0" x2="0" y1="${P.t - 18}" y2="${P.t + ph}" style="display:none"/>
      ${hits}
    </svg>
    <div class="ut-tip" role="status" aria-live="polite"></div>
  </div>`;
}

/** Hover crosshair + tooltip for every .ut-chart inside root. */
export function bindUtilCharts(root) {
  root.querySelectorAll('.ut-chart').forEach(ch => {
    if (ch.__utBound) return; ch.__utBound = true;
    const svg = ch.querySelector('svg'), tip = ch.querySelector('.ut-tip'), cross = ch.querySelector('.ut-cross');
    const hide = () => { tip.style.opacity = '0'; cross.style.display = 'none'; };
    ch.addEventListener('mouseleave', hide);
    ch.querySelectorAll('.ut-hit').forEach(r => r.addEventListener('mouseenter', () => {
      const d = JSON.parse(decodeURIComponent(r.dataset.ut));
      tip.innerHTML = `<b>${d.wk}</b><div><i class="k-p"></i>Project utilization <span${d.over ? ' class="o"' : ''}>${d.proj}</span></div><div><i class="k-a"></i>Hours vs capacity <span>${d.all}</span></div><small>${d.hrs} on projects${d.off ? ' · ' + d.off : ''}${d.over ? ' · over the 80% ceiling' : ''}</small>${d.note ? `<small class="n">${d.note}</small>` : ''}`;
      const box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = box.width / vb.width;
      const px = Number(r.dataset.x) * k, py = Number(r.dataset.y) * k;
      cross.setAttribute('x1', r.dataset.x); cross.setAttribute('x2', r.dataset.x); cross.style.display = '';
      tip.style.left = Math.min(Math.max(px - 90, 0), box.width - 190) + 'px';
      tip.style.top = Math.max(py - 118, 0) + 'px';
      tip.style.opacity = '1';
    }));
  });
}

/** Tiny per-person trend by week (default: project utilization vs the 80% guide), forecast dashed. */
export function sparkline(cells, { w = 96, h = 26, key = 'projectPct', guide = CEILING, overAt = CEILING } = {}) {
  const max = 130;
  const xs = (i) => 2 + (i * (w - 4)) / Math.max(1, cells.length - 1);
  const ys = (v) => 2 + (h - 4) * (1 - Math.min(max, Math.max(0, v || 0)) / max);
  const fc = cells.findIndex(c => c.category === 'Forecast');
  const lastA = fc < 0 ? cells.length - 1 : fc - 1;
  const seg = (a, b) => cells.slice(a, b + 1).map((c, k) => `${k ? 'L' : 'M'}${xs(a + k).toFixed(1)},${ys(c[key]).toFixed(1)}`).join('');
  // Orange only when the last 4 actual weeks average over the line (same test as the KPI), not when any one week does.
  const act = cells.filter(c => c.category === 'Actual' && Number.isFinite(c[key])).slice(-4);
  const over = act.length > 0 && act.reduce((s, c) => s + c[key], 0) / act.length > overAt;
  return `<svg class="ut-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
    <line x1="0" x2="${w}" y1="${ys(guide)}" y2="${ys(guide)}" class="ut-spark-cap"/>
    <path d="${seg(0, Math.max(0, lastA))}" class="ut-spark-l${over ? ' is-over' : ''}"/>
    ${fc > 0 ? `<path d="${seg(lastA, cells.length - 1)}" class="ut-spark-l ut-dash${over ? ' is-over' : ''}"/>` : ''}
  </svg>`;
}

/**
 * One matrix cell: number + a slim bar against a tick. mode 'project'
 * (default): tick at the 80% ceiling, orange above it. mode 'all': tick at
 * 100% of capacity, orange over 105%, gray under 80%.
 */
export function loadCell(pct, { forecast = false, missing = false, title = '', mode = 'project' } = {}) {
  if (missing || pct == null) return `<td class="ut-cell${forecast ? ' is-fc' : ''} is-missing" data-tip="${title}"><span class="ut-v">–</span></td>`;
  const tick = mode === 'all' ? 100 : CEILING;
  const tone = mode === 'all' ? (pct > 105 ? 'over' : pct < 80 ? 'under' : 'ok') : (pct > CEILING ? 'over' : 'ok');
  const wpct = Math.min(100, (pct / 130) * 100);
  return `<td class="ut-cell${forecast ? ' is-fc' : ''} t-${tone}" data-tip="${title}"><span class="ut-v">${Math.round(pct)}<small>%</small></span><span class="ut-bar"><i style="width:${wpct}%"></i><b style="left:${(tick / 130) * 100}%"></b></span></td>`;
}

/** Outlook rows: forecast project utilization by sub-team vs the 80% tick (lowest first). */
export function outlook(rows) {
  if (!rows.length) return '';
  return `<div class="ut-out">${rows.map(r => {
    const tone = r.projectPct > CEILING ? 'over' : 'ok';
    return `<div class="ut-orow" data-tip="${r.group}\n${Math.round(r.projectPct)}% project utilization forecast, next 4 weeks${r.projectPct > CEILING ? ' (over the 80% ceiling)' : ''}\n${Math.round(r.openHours)} project hours available under 80%\n${Math.round(r.pct)}% of capacity booked">
      <span class="ut-og">${r.group}<small>${r.people} people</small></span>
      <span class="ut-otrack"><i class="t-${tone} hp-grow-x" style="width:${Math.min(100, (r.projectPct / 130) * 100)}%"></i><b style="left:${(CEILING / 130) * 100}%"></b></span>
      <span class="ut-ov"><b${tone === 'over' ? ' class="o"' : ''}>${Math.round(r.projectPct)}%</b><small>${Math.round(r.openHours)} h available</small></span></div>`;
  }).join('')}</div>`;
}

export function chartStyles() {
  return `<style>
  .ut-chart{position:relative}
  .ut-key{display:flex;gap:16px;flex-wrap:wrap;font-size:11.5px;color:#525252;margin:0 0 4px}
  .ut-key span{display:inline-flex;align-items:center;gap:6px}
  .ut-key i{display:inline-block;width:16px;height:0;border-top:2.5px solid ${INK}}
  .ut-key i.k-a{border-top:2px solid ${MUTED}}.ut-key i.k-d{border-top:2px dashed #737373}
  .ut-key i.k-c{border-top:2px dashed ${ACC}}
  .ut-chart svg{width:100%;height:auto;display:block;overflow:visible}
  .ut-gl{stroke:#efefef}.ut-gl--cap{stroke:#d4d4d4;stroke-dasharray:3 3}
  .ut-ax{font-size:10.5px;fill:#8a8a8a;font-variant-numeric:tabular-nums}.ut-ax--cur{fill:${INK};font-weight:700}
  .ut-note{font-size:9.5px;fill:#a3a3a3;font-style:italic}
  .ut-band{fill:${ACC};opacity:.045}.ut-ceil{stroke:${ACC};stroke-width:1.5;stroke-dasharray:5 4}.ut-band-l{font-size:10px;fill:#c22c00;font-weight:600;opacity:.8}
  .ut-fc{fill:#f7f7f7}.ut-fc-l{font-size:10px;fill:#8a8a8a;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
  .ut-l{fill:none;stroke-linejoin:round;stroke-linecap:round}
  .ut-l--proj{stroke:${INK};stroke-width:2.5}.ut-l--all{stroke:${MUTED};stroke-width:1.75}
  .ut-dash{stroke-dasharray:5 4}
  .ut-pt{fill:#fff;stroke:${INK};stroke-width:2}.ut-pt--fc{stroke:#737373}
  .ut-pt--over{fill:${ACC}}.ut-pt--cur{stroke:#fff;stroke-width:2}.ut-pt--partial{fill:#fff;stroke:${INK};stroke-width:2.5}.ut-pt--partial.ut-pt--over{stroke:${ACC}}
  .ut-end{font-size:10.5px;fill:${INK};font-weight:600}.ut-end-v{font-size:13px;fill:${INK};font-weight:800}.ut-end-v.is-over{fill:${ACC}}
  .ut-end,.ut-end-v,.ut-fc-l,.ut-ax--ceil{paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}
  .ut-ax--ceil{fill:${ACC};font-weight:700}
  .ut-end--all{fill:#8a8a8a}
  .ut-cross{stroke:#171717;stroke-width:1;opacity:.25}
  .ut-hit{fill:transparent;cursor:crosshair}
  .ut-tip{position:absolute;pointer-events:none;opacity:0;transition:opacity .08s;background:#171717;color:#fff;border-radius:10px;padding:10px 12px;font-size:12px;min-width:180px;box-shadow:0 8px 24px rgba(0,0,0,.18);z-index:2}
  .ut-tip b{display:block;margin-bottom:6px;font-size:12px}
  .ut-tip div{display:flex;align-items:center;gap:6px;margin:2px 0}.ut-tip div span{margin-left:auto;font-weight:800;font-variant-numeric:tabular-nums}
  .ut-tip i{width:10px;height:3px;border-radius:2px;display:inline-block}.ut-tip .k-p{background:#fff}.ut-tip .k-a{background:#a3a3a3}
  .ut-tip small{display:block;color:#bdbdbd;margin-top:4px;font-size:11px}.ut-tip small.n{color:#ffb399}
  .ut-empty{padding:40px;text-align:center;color:#a3a3a3}
  .ut-spark{display:block}.ut-spark-cap{stroke:#e0e0e0;stroke-dasharray:2 2}
  .ut-spark-l{fill:none;stroke:${INK};stroke-width:1.5;stroke-linejoin:round}.ut-spark-l.is-over{stroke:${ACC}}
  .ut-cell{padding:6px 8px!important;min-width:64px;vertical-align:middle}
  .ut-cell .ut-v{display:block;text-align:right;font-weight:700;font-size:13px;font-variant-numeric:tabular-nums;color:${INK}}
  .ut-cell .ut-v small{font-size:10px;font-weight:600;color:#a3a3a3;margin-left:1px}
  .ut-bar{position:relative;display:block;height:4px;background:#f0f0f0;border-radius:2px;margin-top:4px}
  .ut-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:${INK}}
  .ut-bar b{position:absolute;top:-2px;bottom:-2px;width:1px;background:#bdbdbd}
  .ut-cell.t-over .ut-bar i{background:${ACC}}.ut-cell.t-over .ut-v{color:${ACC}}
  .ut-cell.t-under .ut-bar i{background:#bdbdbd}.ut-cell.t-under .ut-v{color:#8a8a8a}
  .ut-cell.is-missing .ut-v{color:#bdbdbd}
  .ut-out{display:flex;flex-direction:column;gap:10px}
  .ut-orow{display:grid;grid-template-columns:minmax(120px,150px) 1fr 84px;align-items:center;gap:12px}
  .ut-og{font-size:13px;font-weight:600;display:flex;flex-direction:column}.ut-og small{font-size:11px;color:#8a8a8a;font-weight:500}
  .ut-otrack{position:relative;height:10px;background:#f2f2f2;border-radius:5px}
  .ut-otrack i{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:${INK}}
  .ut-otrack i.t-over{background:${ACC}}.ut-otrack i.t-under{background:#bdbdbd}
  .ut-otrack b{position:absolute;top:-3px;bottom:-3px;width:2px;background:#737373;border-radius:1px}
  .ut-ov{display:flex;flex-direction:column;align-items:flex-end}.ut-ov b{font-size:14px;font-variant-numeric:tabular-nums}.ut-ov b.o,.ut-tip span.o{color:${ACC}}.ut-ov small{font-size:11px;color:#8a8a8a}
  </style>`;
}
