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
import * as calc from './calc.js?v=20261209-q5';
import * as crew from '../crew/calc.js?v=20261209-q5';
import * as api from './api.js?v=20261209-p7';
import * as charts from '../crew/charts.js?v=20261209-q5';
import { DOS_STAGES } from '../../tools/deal-manager/calc.js?v=20261207-g8';
import { setActive as setDealContext } from '../../shared/deal-context.js?v=20260722-s1a';
import { showToast } from '../../shared/toast.js?v=20260705-u1a';
import { escapeHtml as h, escapeAttr as a } from '../../shared/escape.js?v=20260702-sec2';
import { pageHeader, kpiBand, segmented, hubPageStyles, bindTips, animateIn } from '../../shared/hub-page.js?v=20261209-q1';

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
  bindTips(root);
  try {
    const cur = crew.mondayOf(todayIso());
    st.data = await api.loadAll(crew.addWeeks(cur, -8), crew.addWeeks(cur, 4));
  } catch (err) {
    console.error('[pulse] load failed', err);
    showToast('Could not load PULSE data: ' + (err?.message || err), 'error');
    st.data = { opps: [], members: [], projects: [], hours: [], updates: [], memberships: [], hubModels: {} };
  }
  st.loading = false;
  render();
  animateIn(root);
}

/** The signed-in person's week: hours entered this week and forecast coverage ahead. */
function yourWeek(d, today) {
  const me = d.me && (d.members.find(m => m.user_id && m.user_id === d.me.id)
    || d.members.find(m => d.me.email && (m.email || '').toLowerCase() === d.me.email.toLowerCase()));
  if (!me) return '';
  const cur = crew.mondayOf(today);
  const mine = d.hours.filter(r => r.member_id === me.id);
  const sum = (wk, cat) => mine.filter(r => r.week_start === wk && r.category === cat).reduce((s, r) => s + (Number(r.hours) || 0), 0);
  const cap = Number(me.weekly_capacity) || 40;
  const thisWk = sum(cur, 'Actual');
  const ahead = [1, 2, 3, 4].map(i => crew.addWeeks(cur, i));
  const fcDone = ahead.filter(w => sum(w, 'Forecast') > 0).length;
  const lastWk = sum(crew.addWeeks(cur, -1), 'Actual');
  const fh = (v) => (Math.round(v * 10) / 10).toLocaleString();
  const todo = [thisWk < cap ? `${fh(cap - thisWk)} h left to log this week` : null,
    fcDone < 4 ? `${4 - fcDone} forecast week${4 - fcDone === 1 ? '' : 's'} blank` : null,
    lastWk === 0 ? 'last week is empty' : null].filter(Boolean);
  const myProjects = crew.visibleProjects(d.projects, d.memberships || [], me.id).filter(g => g.attribute !== 'Admin').flatMap(g => g.projects);
  const updDue = myProjects.filter(p => crew.updateStatus(d.updates || [], p.id, cur) === 'missing').length;
  if (updDue) todo.push(`${updDue} project update${updDue === 1 ? '' : 's'} due`);
  // Compact chip in the PULSE header: personal, one click from CREW → Enter hours.
  const pctDone = Math.min(100, (thisWk / cap) * 100);
  const tip = `Your week · ${me.name}\n${fh(thisWk)} of ${cap} h logged\nForecast: ${fcDone} of 4 weeks entered` + (todo.length ? '\n' + todo.join('\n') : '\nAll caught up');
  return `<a class="pls-chip${todo.length ? ' is-due' : ''}" href="#crew?tab=planning" data-tip="${a(tip)}" aria-label="Your week: ${a(fh(thisWk))} of ${cap} hours logged. Enter hours">
    <span class="pls-ring" style="--p:${pctDone.toFixed(0)}"><i></i></span>
    <span class="pls-chip-t"><b>${fh(thisWk)} / ${cap} h</b><small>${updDue ? `${updDue} update${updDue === 1 ? '' : 's'} due` : todo.length ? h(todo[0]) : 'Your week · all set'}</small></span>
    <em>${updDue ? 'Enter hours &amp; updates' : 'Enter hours'} →</em></a>`;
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
  if (st.loading) { root.innerHTML = `${css()}${hubPageStyles()}<div class="pls"><div class="pls-loading">Loading pipeline and team…</div></div>`; return; }
  const d = st.data;
  const today = todayIso();
  const allDivs = calc.divisions(d.opps);
  const opps = calc.filterByDivision(d.opps, st.division);
  const k = calc.kpis(opps, today);
  const stages = calc.byStage(opps, calc.OPEN_STAGES);
  const divs = calc.byDivision(d.opps);
  const months = calc.closingByMonth(opps, today, 6);
  const soon = calc.closingSoon(opps, today, { days: 90, n: 4 });

  const projectsById = Object.fromEntries(d.projects.map(p => [p.id, p]));
  const membersById = Object.fromEntries(d.members.map(m => [m.id, m]));
  const cur = crew.mondayOf(today);
  const ahead = new Set([1, 2, 3, 4].map(i => crew.addWeeks(cur, i)));
  const flight = calc.dealsInFlight(opps, projectsById, membersById,
    crew.projectActuals(d.hours, { through: cur }), crew.projectForecast(d.hours, ahead), today);
  const latest = crew.latestUpdates(d.updates || []);
  for (const f of flight) f.update = latest[f.project?.id] || null;
  const iesMix = calc.byIesStage(flight);
  const weeks = crew.rollingWeeks(today, 7, 4);
  const trend = crew.teamTrend(d.members, d.hours, weeks, projectsById);
  const past4 = trend.filter(t => t.offset < 0 && t.offset >= -4);
  const util = crew.projectUtil(past4.reduce((s, t) => s + t.projectHours, 0), past4.reduce((s, t) => s + t.hours - t.timeOff, 0)) ?? 0;
  const load = past4.length ? past4.reduce((s, t) => s + t.pct, 0) / past4.length : 0;
  const outlook = crew.subTeamOutlook(d.members, d.hours, weeks, projectsById);
  const fc4 = trend.filter(t => t.offset > 0);
  const utilFc = crew.projectUtil(fc4.reduce((s, t) => s + t.projectHours, 0), fc4.reduce((s, t) => s + t.hours - t.timeOff, 0)) ?? 0;
  const dvc = calc.demandVsCapacity(months, { utilNow: util, utilForecast: utilFc, ceiling: crew.PROJECT_CEILING });
  const live = flight.filter(f => f.liveInHub).length;
  const sig = calc.signals({ flight, outlook, currentWeek: cur });
  const isDemo = d.opps.some(o => o.is_demo);
  const now = new Date();
  const greet = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const divSeg = segmented([{ key: 'all', label: 'All divisions' }, ...allDivs.map(v => ({ key: v, label: v }))],
    { attr: 'data-pls-div', active: st.division, label: 'Filter by division' }).replace('class="hp-seg"', 'class="hp-seg is-wrap"');

  root.innerHTML = `${css()}${hubPageStyles()}
  <div class="pls">
    ${pageHeader({ kicker: `${greet} · ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`, title: 'PULSE', live: true,
      sub: `Pipeline, deals in design and team capacity, in one view. <span class="pls-src">${isDemo ? '<i></i>Salesforce · demo data' : '<i class="on"></i>Salesforce · live'}</span>`,
      right: yourWeek(d, today) })}
    <div class="pls-divbar hp-reveal" style="--i:1">${divSeg}</div>

    ${kpiBand([
      { label: 'Open pipeline', value: calc.money(k.openAmount), count: k.openAmount, fmt: 'money', sub: `${k.openCount} opportunities · annual revenue` },
      { label: 'Weighted', value: calc.money(k.weightedAmount), count: k.weightedAmount, fmt: 'money', sub: 'by stage probability' },
      { label: 'Contract value', value: calc.money(k.openTcv), count: k.openTcv, fmt: 'money', sub: 'open pipeline × term' },
      { label: 'Won', value: calc.money(k.wonAmount), count: k.wonAmount, fmt: 'money', sub: `${k.wonCount} deals · last ${k.lookbackDays} days` },
      { label: 'Win rate', value: k.winRate == null ? '–' : Math.round(k.winRate) + '%', count: k.winRate == null ? undefined : k.winRate, fmt: 'pct', sub: `${k.wonCount} won · ${k.lostCount} lost` },
      { label: 'In design', value: String(flight.length), count: flight.length, fmt: 'int', sub: `${live} built in the Hub`, accent: true, tip: 'Deals in design\nOpen opportunities with an IES design project' },
      { label: 'Utilization', value: Math.round(util) + '%', count: util, fmt: 'pct', sub: `of time worked · ceiling 80%`, href: '#crew?tab=team', accent: util > crew.PROJECT_CEILING,
        tip: `Project utilization\nProject hours ÷ time worked; above 80% = over-utilized\nDesigners only; team leads excluded\nHours vs capacity: ${Math.round(load)}%` },
    ])}
    ${sig.length ? `<section class="pls-sig hp-reveal" style="--i:2" aria-label="This week's signals">
      <div class="pls-sig-h"><b>This week</b><span>What needs attention, computed from the pipeline and CREW.</span></div>
      <div class="pls-sig-g" style="grid-template-columns:repeat(${sig.length},minmax(0,1fr))">${sig.map(signalCard).join('')}</div>
    </section>` : ''}
    <section class="pls-dvc hp-reveal${dvc.over ? ' is-over' : ''}" style="--i:3" aria-label="Demand versus capacity">
      <div class="pls-dvc-h"><span class="pls-dvc-k">Demand vs capacity</span><h2>${h(dvc.headline)}</h2><p>${h(dvc.detail)}</p></div>
      <div class="pls-row">
        <section class="pls-card pls-span5">
          ${cardHead('Expected to close', 'Demand: open pipeline by expected close month.', `<span class="pls-key"><i class="k-w"></i>Weighted<i class="k-t"></i>Total</span>`)}
          ${closeChart(months)}
          <div class="pls-sub2">${cardHead('Largest deals closing in the next 90 days', 'Open opportunities by annual revenue.')}${soonList(soon)}</div>
        </section>
        <section class="pls-card pls-span7">
          ${cardHead('Team utilization', 'Capacity: project time as a share of time worked; above 80% is over-utilized.', '<a class="pls-more" href="#crew?tab=team">Open CREW →</a>')}
          ${charts.utilChart(trend, { id: 'pls-ut', height: 260 })}
          <div class="pls-sub2">${cardHead('Next 4 weeks by sub-team', 'Forecast project utilization, lowest first; team leads excluded. Tick = 80% ceiling.')}${charts.outlook(outlook)}</div>
        </section>
      </div>
    </section>

    <div class="pls-row">
      <section class="pls-card pls-span7 hp-reveal" style="--i:4">
        ${cardHead('Pipeline by stage', 'Bar length = annual revenue. Dark = probability-weighted.', `<span class="pls-key"><i class="k-w"></i>Weighted<i class="k-t"></i>Total</span>`)}
        ${funnel(stages)}
      </section>
      <section class="pls-card pls-span5 hp-reveal" style="--i:5">
        ${cardHead('Open pipeline by division', 'Click a division to filter the page.')}
        ${divisionChart(divs)}
        <div class="pls-legend">${calc.OPEN_STAGES.map(s => `<span><i style="background:${STAGE_TINT[s]}"></i>${s}</span>`).join('')}</div>
      </section>
    </div>

    <section class="pls-card hp-reveal" style="--i:6" id="pls-flight">
      ${cardHead('Deals in design', `${flight.length} open opportunities with an IES project, by due date${flight.length > 10 && !st.showAll ? ' (next 10 shown)' : ''}. Stage = the IES design gate the team is in.`,
        `<div class="pls-mix" aria-label="Deals by IES stage">${DOS_STAGES.map((s, i) => `<span data-tip="${a(s.name + '\n' + iesMix[i] + ' deal' + (iesMix[i] === 1 ? '' : 's') + ' at this gate')}"><b>${iesMix[i]}</b>${h(s.name)}</span>`).join('')}</div>`)}
      ${flightTable(flight, d.hubModels)}
    </section>
    ${charts.chartStyles()}
    <p class="pls-foot">${isDemo ? 'Pipeline figures are demo data shaped like Salesforce opportunities; the Salesforce sync replaces them in place. ' : ''}Team figures come from CREW hours.</p>
  </div>`;
  charts.bindUtilCharts(root);
}

function signalCard(s) {
  const deal = s.dealId ? ` data-pls-deal="${a(s.dealId)}" data-pls-name="${a(s.dealName || '')}"` : '';
  return `<a class="pls-sg t-${s.tone}" href="${a(s.href)}"${deal}>
    <b>${h(s.value)}</b><span><strong>${h(s.title)}</strong><small>${h(s.detail)}</small></span><em aria-hidden="true">→</em></a>`;
}

function soonList(rows) {
  if (!rows.length) return '<div class="pls-empty pls-empty--sm">Nothing expected to close in the next 90 days.</div>';
  return `<ol class="pls-soon">${rows.map(r => `<li data-tip="${a(`${r.opp.name}\n${r.opp.stage} · ${r.opp.probability || 0}% probability\n${calc.money(r.weighted)} weighted · closes ${r.opp.close_date}`)}">
    <span><b>${h(calc.shortName(r.opp.name))}</b><small>${h((r.opp.name.split(' — ')[1] || '').trim())}${r.opp.division ? ' · ' + h(r.opp.division) : ''}</small></span>
    <span class="pls-sf"><i style="background:${STAGE_TINT[r.opp.stage] || '#e5e5e5'}"></i>${h(r.opp.stage)}</span>
    <span class="pls-soon-v"><b>${calc.money(r.opp.amount)}</b><small>in ${r.daysToClose}d</small></span></li>`).join('')}</ol>`;
}

const cardHead = (title, sub, right = '') =>
  `<div class="pls-ch"><div><h2>${title}</h2><p>${sub}</p></div>${right}</div>`;

function funnel(stages) {
  const max = Math.max(1, ...stages.map(s => s.amount));
  return `<div class="pls-funnel" role="table" aria-label="Pipeline by stage">
    ${stages.map(s => `<div class="pls-frow" role="row" data-tip="${a(`${s.stage}\n${s.count} deals · ${calc.money(s.amount)} total\n${calc.money(s.weighted)} probability-weighted`)}">
      <span class="pls-fl" role="cell">${s.stage}</span>
      <span class="pls-ftrack" role="cell"><i class="t hp-grow-x" style="width:${(s.amount / max) * 100}%"></i><i class="w hp-grow-x" style="width:${(s.weighted / max) * 100}%"></i></span>
      <span class="pls-fv" role="cell"><b>${calc.money(s.amount)}</b><small>${s.count} · ${calc.money(s.weighted)} wtd</small></span>
    </div>`).join('')}
  </div>`;
}

function divisionChart(divs) {
  const max = Math.max(1, ...divs.map(d => d.total));
  return `<div class="pls-divchart">${divs.map(d => `
    <button type="button" class="pls-drow${st.division === d.division ? ' is-on' : ''}${st.division !== 'all' && st.division !== d.division ? ' is-dim' : ''}" data-pls-div="${a(d.division)}">
      <span class="pls-dl">${h(d.division)}</span>
      <span class="pls-dtrack"><span class="hp-grow-x" style="width:${(d.total / max) * 100}%">${calc.OPEN_STAGES.filter(s => d.stages[s] > 0).map(s =>
        `<i style="flex:${d.stages[s]};background:${STAGE_TINT[s]}" data-tip="${a(`${d.division} · ${s}\n${calc.money(d.stages[s])} open`)}"></i>`).join('')}</span></span>
      <span class="pls-dv"><b>${calc.money(d.total)}</b><small>${d.count} deals</small></span>
    </button>`).join('')}</div>`;
}

function nextLine(r) {
  const u = r.update;
  const cur = crew.mondayOf(todayIso());
  if (!u) return '<span class="pls-next is-miss">No updates yet</span>';
  const stale = u.week_start < cur;
  const shown = (r.update && !u.no_change ? u : null);
  const text = shown?.next_steps || shown?.updates || (u.no_change ? 'No change this week' : '');
  return `<span class="pls-next${stale ? ' is-stale' : ''}" data-tip="${a('Latest update · week of ' + crew.weekLabel(u.week_start) + '\n' + (u.updates || '') + (u.next_steps ? '\nNext: ' + u.next_steps : ''))}"><i>${stale ? 'No update this week · last ' + crew.weekLabel(u.week_start) : 'Next'}</i>${h(text)}</span>`;
}

function flightTable(rows, hubModels) {
  if (!rows.length) return '<div class="pls-empty">No open deals with an IES project in this division.</div>';
  const total = rows.length;
  if (!st.showAll) rows = rows.slice(0, 10);
  const due = (r) => r.due == null ? '–' : `${crew.weekLabel(r.due)}<small class="${r.daysToDue != null && r.daysToDue <= 14 ? 'soon' : ''}">${r.daysToDue < 0 ? Math.abs(r.daysToDue) + 'd overdue' : 'in ' + r.daysToDue + 'd'}</small>`;
  return `<div class="pls-scroll"><table class="pls-table">
    <thead><tr><th>Deal</th><th>SF stage</th><th>IES stage</th><th>Leads</th><th class="n">Annual rev.</th><th class="n">Hours to date</th><th class="n">Next 4 wks</th><th class="n">Due</th><th>Hub</th></tr></thead>
    <tbody>${rows.map(r => {
      const models = r.dealId ? (hubModels[r.dealId] || 0) : 0;
      const stage = r.iesStage ? DOS_STAGES[r.iesStage - 1] : null;
      return `<tr class="${r.liveInHub ? 'is-live' : ''}">
        <td class="pls-deal"><b>${h(r.opp.name)}</b><small>${h(r.opp.division || '')}${r.opp.request_type ? ' · ' + h(r.opp.request_type) : ''}${r.opp.facility_type ? ' · ' + h(r.opp.facility_type) : ''}${r.opp.sqft ? ' · ' + (r.opp.sqft >= 1e6 ? (r.opp.sqft / 1e6).toFixed(1) + 'M SF' : Math.round(r.opp.sqft / 1000) + 'K SF') : ''}</small>${nextLine(r)}</td>
        <td><span class="pls-sf"><i style="background:${STAGE_TINT[r.opp.stage] || '#e5e5e5'}"></i>${h(r.opp.stage)}</span></td>
        <td>${stage ? `<div class="pls-steps" data-tip="${a(`IES stage ${stage.number} of 6\n${stage.name}`)}">${DOS_STAGES.map(s => `<i class="${s.number < r.iesStage ? 'done' : s.number === r.iesStage ? 'now' : ''}"></i>`).join('')}</div><small class="pls-sname">${h(stage.name)}</small>` : '–'}</td>
        <td class="pls-leads">${h(r.solutionsLead || '–')}<small>${h(r.engineeringLead || '')}</small></td>
        <td class="n">${calc.money(r.opp.amount)}</td>
        <td class="n">${Math.round(r.hoursToDate).toLocaleString()} h</td>
        <td class="n">${r.hoursAhead ? Math.round(r.hoursAhead) + ' h' : '<span class="pls-warn" data-tip="No forecast hours\nNobody has forecast time on this deal for the next 4 weeks">0 h</span>'}</td>
        <td class="n pls-due">${due(r)}</td>
        <td>${r.liveInHub
          ? `<button type="button" class="pls-open" data-pls-deal="${a(r.dealId)}" data-pls-name="${a(r.opp.name)}">Open${models ? ` · ${models} COST` : ''} →</button>`
          : '<span class="pls-nohub">Not in Hub yet</span>'}</td>
      </tr>`;
    }).join('')}</tbody></table></div>
    ${total > 10 ? `<button type="button" class="pls-toggle" data-pls-more>${st.showAll ? 'Show the next 10 only' : `Show all ${total} deals`}</button>` : ''}`;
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
    return `<g class="pls-cbar" data-tip="${a(`${m.label}\n${m.count} deals · ${calc.money(m.amount)} total\n${calc.money(m.weighted)} probability-weighted`)}"><rect x="${x - 4}" y="${P.t}" width="${w + 8}" height="${H - P.t - P.b}" fill="transparent"/>
      <rect x="${x}" y="${y(m.amount)}" width="${w}" height="${y(0) - y(m.amount)}" rx="4" fill="#e5e5e5" class="hp-grow-y"/>
      <rect x="${x}" y="${y(m.weighted)}" width="${w}" height="${y(0) - y(m.weighted)}" rx="4" fill="#171717" class="hp-grow-y"/>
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
  .pls-next{display:block;margin-top:5px;font-size:12px;color:#404040;max-width:420px;line-height:1.35;white-space:normal}
  .pls-next i{font-style:normal;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#8a8a8a;margin-right:6px}
  .pls-next.is-stale i,.pls-next.is-miss{color:#c22c00}
  .pls-sub2{margin-top:18px;padding-top:4px;border-top:1px solid #f0f0f0}
  .pls{--ink:#171717;--line:#e5e5e5;--muted:#737373;--acc:#ff3a00;padding:28px 32px 48px;max-width:1480px;color:var(--ink)}
  .pls-loading,.pls-empty{padding:60px;text-align:center;color:var(--muted)}.pls-empty--sm{padding:20px;font-size:12px}
  .pls-src{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#525252;background:#f0f0f0;border-radius:999px;padding:3px 10px}
  .pls-src i{width:7px;height:7px;border-radius:50%;background:#a3a3a3}.pls-src i.on{background:#28a745}
  .pls-divbar{margin:-4px 0 16px}
  .hp-seg.is-wrap{flex-wrap:wrap;border-radius:18px}
  .pls-sig{margin:0 0 16px}
  .pls-chip{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:8px 14px 8px 10px;text-decoration:none;color:var(--ink);transition:border-color .15s,box-shadow .15s}
  .pls-chip:hover{border-color:#171717;box-shadow:0 6px 18px rgba(0,0,0,.06)}
  .pls-ring{--p:0;width:36px;height:36px;border-radius:50%;background:conic-gradient(#171717 calc(var(--p) * 1%),#ececec 0);display:grid;place-items:center;flex:none}
  .pls-ring i{width:26px;height:26px;border-radius:50%;background:#fff}
  .pls-chip-t{display:flex;flex-direction:column;line-height:1.2}.pls-chip-t b{font-size:14px;font-variant-numeric:tabular-nums}.pls-chip-t small{font-size:11.5px;color:var(--muted)}
  .pls-chip.is-due .pls-chip-t small{color:#c22c00;font-weight:600}
  .pls-chip em{font-style:normal;font-size:12px;font-weight:700;color:#fff;background:#ff3a00;border-radius:999px;padding:6px 12px;white-space:nowrap}
  .pls-dvc{margin:0 0 16px;padding:18px 18px 4px;background:#f4f4f4;border-radius:18px}
  .pls-dvc-h{margin:0 4px 14px;max-width:980px}
  .pls-dvc-k{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#737373}
  .pls-dvc.is-over .pls-dvc-k{color:#ff3a00}
  .pls-dvc-h h2{font-size:22px;font-weight:800;letter-spacing:-.02em;margin:4px 0 4px}
  .pls-dvc-h p{margin:0;font-size:13.5px;color:#404040;line-height:1.45}
  .pls-dvc .pls-row{margin-bottom:14px}.pls-dvc .pls-card{margin-bottom:0}
  .pls-sig-h{display:flex;align-items:baseline;gap:10px;margin:0 2px 8px}
  .pls-sig-h b{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--ink)}.pls-sig-h span{font-size:12px;color:var(--muted)}
  .pls-sig-g{display:grid;gap:12px}
  .pls-sg{position:relative;display:flex;align-items:center;gap:14px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 40px 14px 16px;text-decoration:none;color:var(--ink);transition:border-color .15s,box-shadow .15s,transform .15s;min-width:0}
  .pls-sg:hover{border-color:#171717;box-shadow:0 6px 18px rgba(0,0,0,.06);transform:translateY(-1px)}
  .pls-sg>b{flex:none;min-width:58px;height:58px;padding:0 10px;border-radius:12px;display:grid;place-items:center;font-size:22px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
  .pls-sg.t-alert>b{background:#ff3a00;color:#fff}.pls-sg.t-watch>b{background:#171717;color:#fff}.pls-sg.t-good>b{background:#f0f0f0;color:#171717}
  .pls-sg>span{display:flex;flex-direction:column;gap:3px;min-width:0}
  .pls-sg strong{font-size:13.5px;font-weight:700;line-height:1.25}
  .pls-sg small{font-size:12px;color:var(--muted);line-height:1.3}
  .pls-sg em{position:absolute;right:14px;top:50%;transform:translateY(-50%);font-style:normal;color:#bdbdbd;font-weight:700;transition:color .15s,right .15s}
  .pls-sg:hover em{color:var(--acc);right:11px}
  .pls-soon{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
  .pls-soon li{display:grid;grid-template-columns:minmax(0,1fr) auto 76px;gap:12px;align-items:center;padding:9px 0;border-bottom:1px solid #f2f2f2}
  .pls-soon li:last-child{border-bottom:0}
  .pls-soon li>span:first-child{display:flex;flex-direction:column;min-width:0}
  .pls-soon b{font-size:13px}.pls-soon small{font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pls-soon .pls-sf{font-size:12px;color:#404040}
  .pls-soon-v{display:flex;flex-direction:column;align-items:flex-end}.pls-soon-v b{font-variant-numeric:tabular-nums}
  .pls-cbar{cursor:default}.pls-cbar:hover rect[fill="#171717"]{fill:#ff3a00}
  @media (max-width:1200px){.pls-sig-g{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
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
  .pls-drow{display:grid;grid-template-columns:minmax(120px,170px) 1fr 70px;align-items:center;gap:10px;border:0;background:none;padding:4px 6px;margin:0 -6px;border-radius:8px;cursor:pointer;font-family:inherit;text-align:left}
  .pls-drow:hover{background:#fafafa}.pls-drow.is-on{background:#f4f4f4}.pls-drow.is-dim{opacity:.45}
  .pls-dl{font-size:12.5px;font-weight:600;color:var(--ink);line-height:1.25}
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
  .pls-deal{white-space:normal!important;min-width:280px;max-width:420px}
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
  @media (max-width:900px){.pls{padding:16px}.pls-row{grid-template-columns:1fr}.pls-span7,.pls-span5{grid-column:auto}}
  </style>`;
}
