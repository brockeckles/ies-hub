/**
 * IES Hub — PULSE, the Hub's landing dashboard. One screen for the
 * AMAPAC solutions pipeline (Salesforce mirror; demo data until the SF sync
 * lands), the IES projects behind the deals in flight, and team capacity
 * from CREW. Division filter applies to every panel.
 *
 * Engine: ./calc.js (pure) + ../crew/calc.js. Data: ./api.js.
 *
 * @module hub/pulse/ui
 */
import * as calc from './calc.js?v=20261209-p1';
import * as crew from '../crew/calc.js?v=20261209-p1';
import * as api from './api.js?v=20261209-p1';
import { DOS_STAGES } from '../../tools/deal-manager/calc.js?v=20261207-g8';
import { setActive as setDealContext } from '../../shared/deal-context.js?v=20260722-s1a';
import { showToast } from '../../shared/toast.js?v=20260705-u1a';
import { escapeHtml as h, escapeAttr as a } from '../../shared/escape.js?v=20260702-sec2';

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Sequential single-hue ramp for the five open stages (light → dark), ordered with the funnel. */
const STAGE_TINT = { 'Prospecting': '#ffd9cc', 'Qualification': '#ffb399', 'Solution Design': '#ff8a63', 'Proposal': '#ff5a24', 'Negotiation': '#c22c00' };

let root = null;
let st = null;

export async function mount(el) {
  root = el;
  st = { division: 'all', data: null, loading: true, showAll: false };
  render();
  root.addEventListener('click', onClick);
  try {
    const cur = crew.mondayOf(todayIso());
    st.data = await api.loadAll(crew.addWeeks(cur, -8), crew.addWeeks(cur, 4));
  } catch (err) {
    console.error('[pulse] load failed', err);
    showToast('Could not load PULSE data: ' + (err?.message || err), 'error');
    st.data = { opps: [], members: [], projects: [], hours: [], hubModels: {} };
  }
  st.loading = false;
  render();
}

export function unmount() { root = null; st = null; }

function onClick(e) {
  if (!st) return;
  if (e.target.closest('[data-pls-more]')) { st.showAll = !st.showAll; render(); return; }
  const div = e.target.closest('[data-pls-div]');
  if (div) { st.division = div.dataset.plsDiv === st.division && div.dataset.plsDiv !== 'all' ? 'all' : div.dataset.plsDiv; render(); return; }
  const open = e.target.closest('[data-pls-deal]');
  if (open) {
    setDealContext({ id: open.dataset.plsDeal, name: open.dataset.plsName || null });
    location.hash = 'deals?deal=' + encodeURIComponent(open.dataset.plsDeal);
  }
}

function render() {
  if (!root || !st) return;
  if (st.loading) { root.innerHTML = `${css()}<div class="pls"><div class="pls-loading">Loading pipeline and team…</div></div>`; return; }
  const d = st.data;
  const today = todayIso();
  const allDivs = calc.divisions(d.opps);
  const opps = calc.filterByDivision(d.opps, st.division);
  const k = calc.kpis(opps, today);
  const stages = calc.byStage(opps, calc.OPEN_STAGES);
  const divs = calc.byDivision(d.opps);
  const months = calc.closingByMonth(opps, today, 6);

  const projectsById = Object.fromEntries(d.projects.map(p => [p.id, p]));
  const membersById = Object.fromEntries(d.members.map(m => [m.id, m]));
  const cur = crew.mondayOf(today);
  const ahead = new Set([1, 2, 3, 4].map(i => crew.addWeeks(cur, i)));
  const flight = calc.dealsInFlight(opps, projectsById, membersById,
    crew.projectActuals(d.hours, { through: cur }), crew.projectForecast(d.hours, ahead), today);
  const iesMix = calc.byIesStage(flight);
  const weeks = crew.rollingWeeks(today, 7, 4);
  const trend = crew.teamTrend(d.members, d.hours, weeks, projectsById);
  const past4 = trend.filter(t => t.offset < 0 && t.offset >= -4);
  const util = past4.length ? past4.reduce((s, t) => s + t.projectPct, 0) / past4.length : 0;
  const next4 = trend.filter(t => t.offset > 0);
  const fcUtil = next4.length ? next4.reduce((s, t) => s + t.projectPct, 0) / next4.length : 0;
  const live = flight.filter(f => f.liveInHub).length;
  const isDemo = d.opps.some(o => o.is_demo);
  const now = new Date();
  const greet = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';

  root.innerHTML = `${css()}
  <div class="pls">
    <header class="pls-hero">
      <div>
        <div class="pls-kicker">${greet} · ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h1 class="pls-title">PULSE</h1>
        <p class="pls-sub">Pipeline, deals in design and team capacity, in one view.
          <span class="pls-src">${isDemo ? '<i></i>Salesforce · demo data' : '<i class="on"></i>Salesforce · live'}</span></p>
      </div>
      <div class="pls-divs" role="group" aria-label="Filter by division">
        <button type="button" class="${st.division === 'all' ? 'is-on' : ''}" data-pls-div="all">All divisions</button>
        ${allDivs.map(v => `<button type="button" class="${st.division === v ? 'is-on' : ''}" data-pls-div="${a(v)}">${h(v)}</button>`).join('')}
      </div>
    </header>

    <section class="pls-kpis" aria-label="Headline figures">
      ${kpi('Open pipeline', calc.money(k.openAmount), `${k.openCount} opportunities · annual revenue`)}
      ${kpi('Weighted', calc.money(k.weightedAmount), 'by stage probability')}
      ${kpi('Contract value', calc.money(k.openTcv), 'open pipeline × term')}
      ${kpi('Won', calc.money(k.wonAmount), `${k.wonCount} deals · last ${k.lookbackDays} days`)}
      ${kpi('Win rate', k.winRate == null ? '–' : Math.round(k.winRate) + '%', `${k.wonCount} won · ${k.lostCount} lost`)}
      ${kpi('In design', String(flight.length), `${live} live in the Hub`, true)}
      ${kpi('Project load', Math.round(util) + '%', `of capacity, last 4 wks · ${Math.round(fcUtil)}% ahead`)}
    </section>

    <div class="pls-row">
      <section class="pls-card pls-span7">
        ${cardHead('Pipeline by stage', 'Bar length = annual revenue. Dark = probability-weighted.', `<span class="pls-key"><i class="k-w"></i>Weighted<i class="k-t"></i>Total</span>`)}
        ${funnel(stages)}
      </section>
      <section class="pls-card pls-span5">
        ${cardHead('Open pipeline by division', 'Click a division to filter the page.')}
        ${divisionChart(divs)}
        <div class="pls-legend">${calc.OPEN_STAGES.map(s => `<span><i style="background:${STAGE_TINT[s]}"></i>${s}</span>`).join('')}</div>
      </section>
    </div>

    <section class="pls-card">
      ${cardHead('Deals in design', `${flight.length} open opportunities with an IES project, by due date${flight.length > 10 && !st.showAll ? ' (next 10 shown)' : ''}. Stage = the IES design gate the team is in.`,
        `<div class="pls-mix" aria-label="Deals by IES stage">${DOS_STAGES.map((s, i) => `<span title="${a(s.name)}: ${iesMix[i]}"><b>${iesMix[i]}</b>${h(s.name)}</span>`).join('')}</div>`)}
      ${flightTable(flight, d.hubModels)}
    </section>

    <div class="pls-row">
      <section class="pls-card pls-span7">
        ${cardHead('Team project utilization', 'Project hours ÷ capacity, per week (admin, PTO and holiday excluded). Solid = actual, hatched = forecast.', '<a class="pls-more" href="#crew?tab=team">Open CREW →</a>')}
        ${utilChart(trend)}
      </section>
      <section class="pls-card pls-span5">
        ${cardHead('Expected to close', 'Open pipeline by expected close month.', `<span class="pls-key"><i class="k-w"></i>Weighted<i class="k-t"></i>Total</span>`)}
        ${closeChart(months)}
      </section>
    </div>
    <p class="pls-foot">${isDemo ? 'Pipeline figures are demo data shaped like Salesforce opportunities; the Salesforce sync replaces them in place. ' : ''}Team figures come from CREW hours.</p>
  </div>`;
}

const kpi = (label, value, sub, accent = false) =>
  `<div class="pls-kpi${accent ? ' is-acc' : ''}"><span>${label}</span><b>${value}</b><small>${sub}</small></div>`;

const cardHead = (title, sub, right = '') =>
  `<div class="pls-ch"><div><h2>${title}</h2><p>${sub}</p></div>${right}</div>`;

function funnel(stages) {
  const max = Math.max(1, ...stages.map(s => s.amount));
  return `<div class="pls-funnel" role="table" aria-label="Pipeline by stage">
    ${stages.map(s => `<div class="pls-frow" role="row" title="${a(`${s.stage}: ${s.count} deals · ${calc.money(s.amount)} total · ${calc.money(s.weighted)} weighted`)}">
      <span class="pls-fl" role="cell">${s.stage}</span>
      <span class="pls-ftrack" role="cell"><i class="t" style="width:${(s.amount / max) * 100}%"></i><i class="w" style="width:${(s.weighted / max) * 100}%"></i></span>
      <span class="pls-fv" role="cell"><b>${calc.money(s.amount)}</b><small>${s.count} · ${calc.money(s.weighted)} wtd</small></span>
    </div>`).join('')}
  </div>`;
}

function divisionChart(divs) {
  const max = Math.max(1, ...divs.map(d => d.total));
  return `<div class="pls-divchart">${divs.map(d => `
    <button type="button" class="pls-drow${st.division === d.division ? ' is-on' : ''}${st.division !== 'all' && st.division !== d.division ? ' is-dim' : ''}" data-pls-div="${a(d.division)}" title="${a(`${d.division}: ${d.count} deals · ${calc.money(d.total)} · ${calc.money(d.weighted)} weighted`)}">
      <span class="pls-dl">${h(d.division)}</span>
      <span class="pls-dtrack"><span style="width:${(d.total / max) * 100}%">${calc.OPEN_STAGES.filter(s => d.stages[s] > 0).map(s =>
        `<i style="flex:${d.stages[s]};background:${STAGE_TINT[s]}" title="${a(`${d.division} · ${s}: ${calc.money(d.stages[s])}`)}"></i>`).join('')}</span></span>
      <span class="pls-dv"><b>${calc.money(d.total)}</b><small>${d.count}</small></span>
    </button>`).join('')}</div>`;
}

function flightTable(rows, hubModels) {
  if (!rows.length) return '<div class="pls-empty">No open deals with an IES project in this division.</div>';
  const total = rows.length;
  if (!st.showAll) rows = rows.slice(0, 10);
  const due = (r) => r.due == null ? '–' : `${crew.weekLabel(r.due)}<small class="${r.daysToDue != null && r.daysToDue <= 14 ? 'soon' : ''}">${r.daysToDue < 0 ? Math.abs(r.daysToDue) + 'd overdue' : 'in ' + r.daysToDue + 'd'}</small>`;
  return `<div class="pls-scroll"><table class="pls-table">
    <thead><tr><th>Deal</th><th>Division</th><th>SF stage</th><th>IES stage</th><th>Leads</th><th class="n">Annual rev.</th><th class="n">Hours to date</th><th class="n">Next 4 wks</th><th class="n">Due</th><th>Hub</th></tr></thead>
    <tbody>${rows.map(r => {
      const models = r.dealId ? (hubModels[r.dealId] || 0) : 0;
      const stage = r.iesStage ? DOS_STAGES[r.iesStage - 1] : null;
      return `<tr class="${r.liveInHub ? 'is-live' : ''}">
        <td class="pls-deal"><b>${h(r.opp.name)}</b><small>${h(r.opp.request_type || '')}${r.opp.facility_type ? ' · ' + h(r.opp.facility_type) : ''}${r.opp.sqft ? ' · ' + Math.round(r.opp.sqft / 1000) + 'K SF' : ''}</small></td>
        <td>${h(r.opp.division || '')}</td>
        <td><span class="pls-sf"><i style="background:${STAGE_TINT[r.opp.stage] || '#e5e5e5'}"></i>${h(r.opp.stage)}</span></td>
        <td>${stage ? `<div class="pls-steps" title="${a(stage.name)}">${DOS_STAGES.map(s => `<i class="${s.number < r.iesStage ? 'done' : s.number === r.iesStage ? 'now' : ''}"></i>`).join('')}</div><small class="pls-sname">${h(stage.name)}</small>` : '–'}</td>
        <td class="pls-leads">${h(r.solutionsLead || '–')}<small>${h(r.engineeringLead || '')}</small></td>
        <td class="n">${calc.money(r.opp.amount)}</td>
        <td class="n">${Math.round(r.hoursToDate).toLocaleString()} h</td>
        <td class="n">${r.hoursAhead ? Math.round(r.hoursAhead) + ' h' : '<span class="pls-warn" title="No forecast hours">0 h</span>'}</td>
        <td class="n pls-due">${due(r)}</td>
        <td>${r.liveInHub
          ? `<button type="button" class="pls-open" data-pls-deal="${a(r.dealId)}" data-pls-name="${a(r.opp.name)}">Open${models ? ` · ${models} COST` : ''} →</button>`
          : '<span class="pls-nohub">Not in Hub yet</span>'}</td>
      </tr>`;
    }).join('')}</tbody></table></div>
    ${total > 10 ? `<button type="button" class="pls-toggle" data-pls-more>${st.showAll ? 'Show the next 10 only' : `Show all ${total} deals`}</button>` : ''}`;
}

function utilChart(trend) {
  const W = 720, H = 200, P = { l: 40, r: 12, t: 20, b: 28 };
  const max = Math.max(120, ...trend.map(t => t.projectPct));
  const bw = (W - P.l - P.r) / trend.length;
  const y = (v) => P.t + (H - P.t - P.b) * (1 - v / max);
  const ticks = [0, 50, 100].map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="${v === 100 ? 'pls-ref' : 'pls-gl'}"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" class="pls-ax">${v}%</text>`).join('');
  const bars = trend.map((t, i) => {
    const x = P.l + i * bw + 5, w = bw - 10, top = y(t.projectPct), base = y(0);
    const fc = t.category === 'Forecast';
    return `<g><rect x="${x}" y="${top}" width="${w}" height="${Math.max(0, base - top)}" rx="4" fill="${fc ? 'url(#plsHatch)' : '#171717'}" ${fc ? 'stroke="#171717" stroke-width="1.5"' : ''}><title>${crew.weekLabel(t.week)} · ${t.category}: ${Math.round(t.projectPct)}% project time (${Math.round(t.projectHours)} of ${Math.round(t.capacity)} h; ${Math.round(t.pct)}% incl. admin, PTO, holiday)${t.current ? ' · ' + t.reported + ' of ' + t.headcount + ' people have entered hours' : ''}</title></rect>
      ${t.current ? `<text x="${x + w / 2}" y="${top - 6}" text-anchor="middle" class="pls-ax pls-val">${Math.round(t.projectPct)}%</text>` : ''}
      <text x="${x + w / 2}" y="${H - 10}" text-anchor="middle" class="pls-ax${t.current ? ' pls-cur' : ''}">${t.current ? 'This wk' : crew.weekLabel(t.week)}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="pls-svg" role="img" aria-label="Team utilization by week">
    <defs><pattern id="plsHatch" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#171717" stroke-width="2"/></pattern></defs>
    ${ticks}${bars}<text x="${W - P.r}" y="${y(100) - 5}" text-anchor="end" class="pls-ax pls-refl">capacity</text></svg>`;
}

function closeChart(months) {
  const W = 480, H = 200, P = { l: 44, r: 8, t: 20, b: 28 };
  const max = Math.max(1, ...months.map(m => m.amount));
  const bw = (W - P.l - P.r) / months.length;
  const y = (v) => P.t + (H - P.t - P.b) * (1 - v / max);
  const step = niceStep(max);
  const ticks = [0, step, step * 2, step * 3].filter(v => v <= max).map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="pls-gl"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" class="pls-ax">${calc.money(v)}</text>`).join('');
  const bars = months.map((m, i) => {
    const x = P.l + i * bw + 8, w = bw - 16;
    return `<g><rect x="${x}" y="${y(m.amount)}" width="${w}" height="${y(0) - y(m.amount)}" rx="4" fill="#e5e5e5"/>
      <rect x="${x}" y="${y(m.weighted)}" width="${w}" height="${y(0) - y(m.weighted)}" rx="4" fill="#171717"><title>${m.label}: ${m.count} deals · ${calc.money(m.amount)} total · ${calc.money(m.weighted)} weighted</title></rect>
      ${m.amount ? `<text x="${x + w / 2}" y="${y(m.amount) - 6}" text-anchor="middle" class="pls-ax pls-val">${calc.money(m.amount)}</text>` : ''}
      <text x="${x + w / 2}" y="${H - 10}" text-anchor="middle" class="pls-ax">${m.label}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="pls-svg" role="img" aria-label="Pipeline by expected close month">${ticks}${bars}</svg>`;
}

function niceStep(max) {
  const raw = max / 3;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || raw;
}

function css() {
  return `<style>
  .pls{--ink:#171717;--line:#e5e5e5;--muted:#737373;--acc:#ff3a00;padding:28px 32px 48px;max-width:1480px;color:var(--ink)}
  .pls-loading,.pls-empty{padding:60px;text-align:center;color:var(--muted)}
  .pls-hero{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap;margin-bottom:20px}
  .pls-kicker{font-size:12px;color:var(--muted);font-weight:600}
  .pls-title{font-size:44px;font-weight:800;letter-spacing:-.03em;margin:2px 0 2px;line-height:1}
  .pls-title::after{content:'';display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--acc);margin-left:6px;vertical-align:4px;animation:plsBeat 2.4s ease-in-out infinite}
  @keyframes plsBeat{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.35);opacity:.6}}
  @media (prefers-reduced-motion:reduce){.pls-title::after{animation:none}}
  .pls-sub{margin:6px 0 0;color:#525252;font-size:14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  .pls-src{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#525252;background:#f4f4f4;border-radius:999px;padding:3px 10px}
  .pls-src i{width:7px;height:7px;border-radius:50%;background:#a3a3a3}.pls-src i.on{background:#28a745}
  .pls-divs{display:flex;flex-wrap:wrap;gap:6px}
  .pls-divs button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 14px;font-weight:600;font-size:12px;font-family:inherit;color:#404040;cursor:pointer}
  .pls-divs button:hover{border-color:#a3a3a3}.pls-divs button.is-on{background:var(--ink);border-color:var(--ink);color:#fff}
  .pls-kpis{display:grid;grid-template-columns:repeat(7,1fr);background:var(--ink);color:#fff;border-radius:16px;margin-bottom:16px;overflow:hidden}
  .pls-kpi{padding:18px 18px 16px;border-right:1px solid #2e2e2e;display:flex;flex-direction:column;gap:4px;min-width:0}
  .pls-kpi:last-child{border-right:0}
  .pls-kpi span{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#a3a3a3}
  .pls-kpi b{font-size:28px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}
  .pls-kpi small{font-size:11px;color:#a3a3a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pls-kpi.is-acc b{color:var(--acc)}
  .pls-row{display:grid;grid-template-columns:repeat(12,1fr);gap:16px}
  .pls-span7{grid-column:span 7}.pls-span5{grid-column:span 5}
  .pls-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin-bottom:16px;min-width:0}
  .pls-ch{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:14px;flex-wrap:wrap}
  .pls-ch h2{font-size:15px;font-weight:800;margin:0}
  .pls-ch p{font-size:12px;color:var(--muted);margin:3px 0 0}
  .pls-key{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--muted)}
  .pls-key i{width:12px;height:12px;border-radius:3px;display:inline-block}.k-w{background:#171717}.k-t{background:#e5e5e5;margin-left:8px}
  .pls-more{font-size:12px;font-weight:700;color:var(--acc);text-decoration:none}
  .pls-funnel{display:flex;flex-direction:column;gap:10px}
  .pls-frow{display:grid;grid-template-columns:120px 1fr 120px;align-items:center;gap:12px}
  .pls-fl{font-size:13px;font-weight:600}
  .pls-ftrack{position:relative;height:26px}
  .pls-ftrack i{position:absolute;left:0;top:0;bottom:0;border-radius:0 4px 4px 0;min-width:2px}
  .pls-ftrack .t{background:#e5e5e5}.pls-ftrack .w{background:#171717}
  .pls-fv{display:flex;flex-direction:column;align-items:flex-end}
  .pls-fv b{font-size:14px;font-variant-numeric:tabular-nums}.pls-fv small{font-size:11px;color:var(--muted)}
  .pls-divchart{display:flex;flex-direction:column;gap:8px}
  .pls-drow{display:grid;grid-template-columns:90px 1fr 70px;align-items:center;gap:10px;border:0;background:none;padding:4px 6px;margin:0 -6px;border-radius:8px;cursor:pointer;font-family:inherit;text-align:left}
  .pls-drow:hover{background:#fafafa}.pls-drow.is-on{background:#f4f4f4}.pls-drow.is-dim{opacity:.45}
  .pls-dl{font-size:13px;font-weight:600;color:var(--ink)}
  .pls-dtrack{height:22px}
  .pls-dtrack>span{display:flex;height:100%;gap:2px;min-width:4px}
  .pls-dtrack i{height:100%;min-width:2px}.pls-dtrack i:last-child{border-radius:0 4px 4px 0}
  .pls-dv{display:flex;flex-direction:column;align-items:flex-end;color:var(--ink)}
  .pls-dv b{font-size:13px;font-variant-numeric:tabular-nums}.pls-dv small{font-size:11px;color:var(--muted)}
  .pls-legend{display:flex;flex-wrap:wrap;gap:12px;margin-top:14px;font-size:11px;color:var(--muted)}
  .pls-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
  .pls-mix{display:flex;gap:2px;border-radius:8px;overflow:hidden}
  .pls-mix span{display:flex;flex-direction:column;align-items:center;background:#f4f4f4;padding:5px 10px;font-size:10px;color:var(--muted);min-width:76px;text-align:center;line-height:1.2}
  .pls-mix b{font-size:16px;color:var(--ink)}
  .pls-scroll{overflow-x:auto}
  .pls-table{width:100%;border-collapse:collapse;font-size:13px}
  .pls-table th{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
  .pls-table td{padding:10px;border-bottom:1px solid #f2f2f2;vertical-align:middle;white-space:nowrap}
  .pls-table .n{text-align:right;font-variant-numeric:tabular-nums}
  .pls-table tr:hover td{background:#fafafa}
  .pls-table tr.is-live td{background:#fff7f3}
  .pls-table tr.is-live td:first-child{box-shadow:inset 3px 0 0 var(--acc)}
  .pls-deal{white-space:normal!important;min-width:260px}
  .pls-deal b{display:block;font-weight:700}.pls-deal small,.pls-leads small,.pls-due small{display:block;font-size:11px;color:var(--muted)}
  .pls-due small.soon{color:var(--acc);font-weight:700}
  .pls-sf{display:inline-flex;align-items:center;gap:6px}.pls-sf i{width:10px;height:10px;border-radius:2px}
  .pls-steps{display:flex;gap:3px}.pls-steps i{width:14px;height:6px;border-radius:3px;background:#e5e5e5}
  .pls-steps i.done{background:#525252}.pls-steps i.now{background:var(--acc)}
  .pls-sname{font-size:11px;color:#525252}
  .pls-open{border:0;background:var(--ink);color:#fff;border-radius:8px;padding:6px 12px;font-weight:700;font-size:12px;font-family:inherit;cursor:pointer}
  .pls-open:hover{background:var(--acc)}
  .pls-nohub{font-size:11px;color:#a3a3a3}
  .pls-warn{color:var(--acc);font-weight:700}
  .pls-svg{width:100%;height:auto;display:block}
  .pls-ax{font-size:10px;fill:#737373}.pls-val{fill:#171717;font-weight:700;font-size:11px}.pls-cur{fill:var(--acc);font-weight:700}
  .pls-gl{stroke:#f0f0f0}.pls-ref{stroke:var(--acc);stroke-width:1.5;stroke-dasharray:4 3}.pls-refl{fill:var(--acc)}
  .pls-toggle{margin-top:10px;border:1px solid var(--line);background:#fff;border-radius:8px;padding:7px 14px;font-weight:700;font-size:12px;font-family:inherit;cursor:pointer}
  .pls-toggle:hover{border-color:#a3a3a3}
  .pls-foot{font-size:11px;color:#a3a3a3;margin:4px 2px}
  @media (max-width:1200px){.pls-kpis{grid-template-columns:repeat(4,1fr)}.pls-kpi{border-bottom:1px solid #2e2e2e}}
  @media (max-width:900px){.pls{padding:16px}.pls-row{grid-template-columns:1fr}.pls-span7,.pls-span5{grid-column:auto}.pls-kpis{grid-template-columns:repeat(2,1fr)}}
  </style>`;
}
