/**
 * IES Hub — CREW (resourcing). Ported from the DOS Coda build:
 *   Planning  — enter Actual + 4 forecast weeks per project (one-click cells,
 *               idempotent upsert, ❌/✅ warnings for <40 h actual / 0 h forecast)
 *   Team      — rolling utilization matrix grouped by manager
 *   Projects  — IES projects with stage, leads, hours burned and ahead
 * Engine in calc.js (pure); persistence in api.js.
 *
 * @module hub/crew/ui
 */
import * as calc from './calc.js?v=20261209-q5';
import * as api from './api.js?v=20261209-p6';
import * as charts from './charts.js?v=20261209-q5';
import { DOS_STAGES } from '../../tools/deal-manager/calc.js?v=20261207-g8';
import { showToast } from '../../shared/toast.js?v=20260705-u1a';
import { escapeHtml as h, escapeAttr as a } from '../../shared/escape.js?v=20260702-sec2';
import { pageHeader, kpiBand, segmented, hubPageStyles, bindTips, animateIn } from '../../shared/hub-page.js?v=20261209-q1';

/** Pure clock read lives here (UI layer), never in calc. */
const todayIso = () => new Date().toISOString().slice(0, 10);

let root = null;
let state = null;

function freshState() {
  const cur = calc.mondayOf(todayIso());
  return {
    tab: 'team', week: cur, currentWeek: cur, personId: null,
    team: 'all', projAttr: 'Pursuit', metric: 'project',
    data: null, loading: true, saving: 0, me: api.whoAmI(), drafts: {}, updSaving: {},
  };
}

export async function mount(el) {
  root = el;
  state = freshState();
  const q = new URLSearchParams((location.hash.split('?')[1]) || '');
  if (['planning', 'team', 'projects'].includes(q.get('tab'))) state.tab = q.get('tab');
  render();
  bind();
  bindTips(root);
  await load();
  animateIn(root);
}

export function unmount() { root = null; state = null; }

async function load() {
  try {
    const from = calc.addWeeks(state.currentWeek, -8);
    const to = calc.addWeeks(state.currentWeek, 8);
    state.data = await api.loadAll(from, to);
    state.window = { from, to };
    const mine = state.data.members.find(m => m.user_id && m.user_id === state.me.id);
    state.myMemberId = mine?.id || null;
    if (!state.personId) state.personId = mine?.id || (state.data.members.find(m => m.is_leader) || state.data.members[0])?.id || null;
  } catch (err) {
    console.error('[crew] load failed', err);
    showToast('Could not load CREW data: ' + (err?.message || err), 'error');
    state.data = { members: [], projects: [], memberships: [], hours: [], updates: [] };
  }
  state.loading = false;
  render();
}

async function ensureWindow(week) {
  if (!state.window || (week >= state.window.from && calc.addWeeks(week, 4) <= state.window.to)) return;
  const from = calc.addWeeks(week, -8), to = calc.addWeeks(week, 8);
  const more = await api.listHours(from, to);
  const seen = new Set(state.data.hours.map(r => [r.member_id, r.project_id, r.week_start, r.category].join('|')));
  for (const r of more) if (!seen.has([r.member_id, r.project_id, r.week_start, r.category].join('|'))) state.data.hours.push(r);
  state.window = { from: from < state.window.from ? from : state.window.from, to: to > state.window.to ? to : state.window.to };
}

// ── Render ──────────────────────────────────────────────────────────────────
function render() {
  if (!root || !state) return;
  root.innerHTML = `${styles()}${hubPageStyles()}
  <div class="crw">
    ${pageHeader({ kicker: 'Team', title: 'CREW',
      sub: 'Hours, utilization and capacity for the solutions design team. Weekly, Monday-start; forecasts four weeks out.',
      right: segmented([{ key: 'planning', label: 'Enter hours' }, { key: 'team', label: 'Team utilization' }, { key: 'projects', label: 'Projects' }],
        { attr: 'data-crw-tab', active: state.tab, label: 'CREW views' }) })}
    ${state.loading ? '<div class="crw-empty">Loading team and hours…</div>'
      : state.tab === 'planning' ? planningView()
      : state.tab === 'team' ? teamView() : projectsView()}
  </div>${charts.chartStyles()}`;
  charts.bindUtilCharts(root);
}


function byId(list) { return Object.fromEntries((list || []).map(x => [x.id, x])); }

function canEdit(memberId) {
  return state.me.isAdmin || (state.myMemberId && state.myMemberId === memberId);
}

function planningView() {
  const d = state.data;
  const members = calc.managerTree(d.members);
  const person = d.members.find(m => m.id === state.personId);
  if (!person) return '<div class="crw-empty">No team members yet.</div>';
  const cols = calc.planningWeeks(state.week);
  const idx = calc.indexHours(d.hours);
  const groups = calc.visibleProjects(d.projects, d.memberships, person.id);
  const cap = Number(person.weekly_capacity) || 40;
  const warn = calc.planningWarnings(idx, person.id, cols, cap);
  const editable = canEdit(person.id);
  const roleOf = (p) => p.solutions_lead_id === person.id ? 'Solutions lead' : p.engineering_lead_id === person.id ? 'Engineering lead' : p.attribute === 'Admin' ? '' : 'Resource';
  const stage = (p) => p.ies_stage ? `<span class="crw-stage" title="${a(DOS_STAGES[p.ies_stage - 1]?.name || '')}">S${p.ies_stage} · ${h(DOS_STAGES[p.ies_stage - 1]?.name || '')}</span>` : '';
  const cell = (p, c) => {
    const v = idx.cell(person.id, p.id, c.week, c.category);
    const shown = v ? String(v) : '';
    return `<td class="crw-num${c.category === 'Forecast' ? ' is-fc' : ''}">${editable
      ? `<input class="crw-in" inputmode="decimal" aria-label="${a(p.name + ' · ' + c.label + ' ' + calc.weekLabel(c.week))}" value="${a(shown)}" placeholder="–" data-p="${a(p.id)}" data-w="${c.week}" data-c="${c.category}">`
      : `<span class="crw-ro">${shown || '–'}</span>`}</td>`;
  };
  const rows = groups.map(g => {
    const sub = cols.map(c => g.projects.reduce((s, p) => s + idx.cell(person.id, p.id, c.week, c.category), 0));
    return `<tr class="crw-grp"><th colspan="2">${g.attribute}<span class="crw-count">${g.projects.length}</span></th>${sub.map((v, i) => `<td class="crw-num${cols[i].category === 'Forecast' ? ' is-fc' : ''}">${v ? fmtH(v) : ''}</td>`).join('')}</tr>`
      + g.projects.map(p => `<tr><td class="crw-proj"><div class="crw-pname">${h(p.name)}</div><div class="crw-pmeta">${stage(p)}${roleOf(p) ? `<span>${roleOf(p)}</span>` : ''}${p.due_date ? `<span>due ${calc.weekLabel(p.due_date)}</span>` : ''}</div></td><td></td>${cols.map(c => cell(p, c)).join('')}</tr>`).join('');
  }).join('');
  const totals = cols.map(c => {
    const w = warn.byWeek[c.week];
    const label = c.category === 'Actual' ? (w.ok ? 'At or above 40 h' : 'Under 40 h') : (w.ok ? 'Forecast entered' : 'No forecast');
    return `<td class="crw-num crw-tot${c.category === 'Forecast' ? ' is-fc' : ''}"><span class="crw-flag ${w.ok ? 'ok' : 'bad'}" title="${label}" aria-label="${label}">${w.ok ? '✓' : '!'}</span>${fmtH(w.hours)}</td>`;
  }).join('');
  const issues = [];
  if (warn.actualShort) issues.push(`Actual hours for the week of ${calc.weekLabel(state.week)} are under ${cap}.`);
  if (warn.forecastZero.length) issues.push(`No forecast for ${warn.forecastZero.map(calc.weekLabel).join(', ')}.`);
  const isCur = state.week === state.currentWeek;
  return `
  <div class="crw-bar hp-reveal" style="--i:1">
    <label class="crw-field"><span>Person</span>
      <select class="crw-sel" data-crw-person>${members.map(m => `<option value="${a(m.id)}"${m.id === person.id ? ' selected' : ''}>${' '.repeat(m.depth)}${h(m.name)}${m.id === state.myMemberId ? ' (you)' : ''}</option>`).join('')}</select>
    </label>
    <div class="crw-weeknav">
      <button type="button" class="crw-btn" data-crw-week="-1" aria-label="Previous week">‹</button>
      <div class="crw-weeklbl"><b>Week of ${calc.weekLabel(state.week)}</b>${isCur ? '<span>this week</span>' : ''}</div>
      <button type="button" class="crw-btn" data-crw-week="1" aria-label="Next week">›</button>
      ${isCur ? '' : '<button type="button" class="crw-btn crw-btn--txt" data-crw-week="0">This week</button>'}
    </div>
    <div class="crw-who">${h(person.title || '')}${person.sols_team ? ' · ' + h(person.sols_team) : ''}${editable ? '' : ' · <em>view only</em>'}</div>
    <div class="crw-saving" aria-live="polite">${state.saving ? 'Saving…' : ''}</div>
  </div>
  ${issues.length ? `<div class="crw-alert" role="status"><span class="crw-flag bad">!</span>${issues.map(h).join(' ')}</div>` : `<div class="crw-alert ok" role="status"><span class="crw-flag ok">✓</span>Actuals complete and all four forecast weeks entered.</div>`}
  <div class="crw-card crw-scroll hp-reveal" style="--i:2">
    <table class="crw-grid">
      <thead><tr><th class="crw-proj">Project</th><th></th>${cols.map(c => `<th class="crw-num${c.category === 'Forecast' ? ' is-fc' : ''}"><div>${c.label}</div><small>${calc.weekLabel(c.week)}</small></th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th class="crw-proj">Total hours</th><th></th>${totals}</tr></tfoot>
    </table>
  </div>
  <p class="crw-foot">Type hours and tab away; each cell saves on its own. Admin projects (PTO, Holiday, Training…) are visible to everyone.</p>
  ${updatesSection(person, groups, editable)}`;
}

/** Weekly project updates for the person's Pursuit/Billable projects (DOS Deal Updates). */
function updatesSection(person, groups, editable) {
  const d = state.data;
  const week = state.week, prev = calc.addWeeks(week, -1);
  const projects = groups.filter(g => g.attribute !== 'Admin').flatMap(g => g.projects);
  if (!projects.length) return '';
  const membersById = byId(d.members);
  const done = projects.filter(p => calc.updateStatus(d.updates, p.id, week) === 'done').length;
  const card = (p) => {
    const key = p.id + '|' + week;
    const saved = calc.updateFor(d.updates, p.id, week);
    const draft = state.drafts[key] || { updates: saved?.updates || '', next_steps: saved?.next_steps || '', no_change: !!saved?.no_change };
    const dirty = !!state.drafts[key];
    const last = calc.updateFor(d.updates, p.id, prev);
    const who = saved ? `${saved.no_change ? 'No updates' : 'Updated'} by ${h(membersById[saved.author_id]?.name || 'someone')}${saved.updated_at ? ' · ' + new Date(saved.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''}` : '';
    const busy = state.updSaving[key];
    return `<article class="crw-upd${saved ? ' is-done' : ''}" data-upd="${a(p.id)}">
      <header><div><b>${h(p.name)}</b>${p.ies_stage ? `<span class="crw-stage">S${p.ies_stage} · ${h(DOS_STAGES[p.ies_stage - 1]?.name || '')}</span>` : ''}</div>
        <span class="crw-upd-st ${saved ? 'ok' : 'bad'}">${saved ? '✓ ' + who : 'Needs an update'}</span></header>
      ${last && !last.no_change ? `<p class="crw-upd-last"><span>Last week</span>${h(last.updates || '')}${last.next_steps ? ` <em>Next: ${h(last.next_steps)}</em>` : ''}</p>` : ''}
      ${editable ? `<div class="crw-upd-f${draft.no_change ? ' is-off' : ''}">
        <label><span>What happened this week</span><textarea rows="2" data-upd-f="updates" data-k="${a(key)}" ${draft.no_change ? 'disabled' : ''}>${h(draft.updates || '')}</textarea></label>
        <label><span>Next steps</span><textarea rows="2" data-upd-f="next_steps" data-k="${a(key)}" ${draft.no_change ? 'disabled' : ''}>${h(draft.next_steps || '')}</textarea></label>
      </div>
      <footer><label class="crw-check"><input type="checkbox" data-upd-f="no_change" data-k="${a(key)}" ${draft.no_change ? 'checked' : ''}> No updates this week</label>
        <button type="button" class="crw-upd-save" data-upd-save="${a(key)}" ${busy || (!dirty && saved) ? 'disabled' : ''}>${busy ? 'Saving…' : saved && !dirty ? 'Saved' : 'Save update'}</button></footer>`
      : saved ? `<p class="crw-upd-ro">${saved.no_change ? '<em>No updates this week.</em>' : h(saved.updates || '')}${saved.next_steps ? `<br><em>Next: ${h(saved.next_steps)}</em>` : ''}</p>` : ''}
    </article>`;
  };
  return `<section class="crw-upds" aria-label="Project updates">
    <div class="crw-upds-h"><div><h3>Project updates · week of ${calc.weekLabel(week)}</h3><span>One short update per project each week; your team sees the latest next step on PULSE.</span></div>
      <span class="crw-upds-n ${done === projects.length ? 'ok' : ''}">${done} of ${projects.length} done</span></div>
    <div class="crw-upds-g">${projects.map(card).join('')}</div>
  </section>`;
}

async function saveUpdate(key) {
  const [projectId, week] = key.split('|');
  const saved = calc.updateFor(state.data.updates, projectId, week);
  const draft = state.drafts[key] || { updates: saved?.updates || '', next_steps: saved?.next_steps || '', no_change: !!saved?.no_change };
  const err = calc.updateError(draft);
  if (err) { showToast(err, 'warning'); return; }
  state.updSaving[key] = true; render();
  try {
    const row = await api.saveUpdate({ project_id: projectId, week_start: week, ...draft, author_id: state.myMemberId });
    if (!state) return;
    state.data.updates = calc.applyUpdate(state.data.updates, row || { project_id: projectId, week_start: week, ...draft, author_id: state.myMemberId, updated_at: new Date().toISOString() });
    delete state.drafts[key];
    showToast('Update saved', 'success');
  } catch (e) {
    console.error('[crew] update save failed', e);
    showToast('Update not saved: ' + (e?.message || e), 'error');
  } finally {
    if (state) { delete state.updSaving[key]; render(); }
  }
}

function fmtH(v) { return (Math.round(v * 10) / 10).toLocaleString(); }
function pct(v) { return v == null ? '–' : Math.round(v) + '%'; }

function teamView() {
  const d = state.data;
  const projectsById = byId(d.projects);
  const weeks = calc.rollingWeeks(todayIso(), 5, 4);
  // GXO solutions design uses no contractors (Brock, 2026-12-09): no toggle.
  const pool = d.members;
  const tree = calc.managerTree(pool)
    .filter(m => state.team === 'all' || m.team === state.team || m.depth === 0);
  const matrix = calc.utilizationMatrix(tree, d.hours, weeks, projectsById);
  const trend = calc.teamTrend(pool, d.hours, weeks, projectsById, { team: state.team === 'all' ? null : state.team });
  const outlook = calc.subTeamOutlook(pool.filter(m => state.team === 'all' || m.team === state.team), d.hours, weeks, projectsById);
  const past = trend.filter(t => t.offset < 0 && t.offset >= -4);
  const ahead = trend.filter(t => t.offset > 0);
  const avg = (xs, k) => xs.length ? xs.reduce((s, x) => s + x[k], 0) / xs.length : 0;
  const cur = trend.find(t => t.current);
  // Over-utilized = project time above 80% of time worked, last 4 actual weeks.
  const pastIdx = weeks.map((w, i) => (w.offset < 0 && w.offset >= -4 ? i : -1)).filter(i => i >= 0);
  const memberUtil = (r) => calc.projectUtil(pastIdx.reduce((s2, i) => s2 + r.cells[i].projectHours, 0), pastIdx.reduce((s2, i) => s2 + r.cells[i].worked, 0));
  // Utilization counts designers; team leads are left out (2026-12-09).
  const people = matrix.filter(r => !r.member.is_leader && (state.team === 'all' || r.member.team === state.team));
  const overNames = people.filter(r => (memberUtil(r) ?? 0) > calc.PROJECT_CEILING).map(r => r.member.name);
  const pastWorked = past.reduce((s2, t) => s2 + t.hours - t.timeOff, 0), pastProj = past.reduce((s2, t) => s2 + t.projectHours, 0);
  const aheadWorked = ahead.reduce((s2, t) => s2 + t.hours - t.timeOff, 0), aheadProj = ahead.reduce((s2, t) => s2 + t.projectHours, 0);
  const util4 = calc.projectUtil(pastProj, pastWorked) ?? 0, utilFc = calc.projectUtil(aheadProj, aheadWorked) ?? 0;
  // "Hours in" is about who has entered hours, so it counts everyone, leads included.
  const curAll = calc.teamTrend(pool, d.hours, weeks.filter(w => w.current), projectsById, { team: state.team === 'all' ? null : state.team, includeLeaders: true })[0];
  const missing = (curAll?.headcount || 0) - (curAll?.reported || 0);
  const room = calc.whoHasRoom(pool, d.hours, weeks, projectsById, { team: state.team === 'all' ? null : state.team, memberships: d.memberships, n: 5 });
  const openTotal = calc.whoHasRoom(pool, d.hours, weeks, projectsById, { team: state.team === 'all' ? null : state.team, n: 999 }).reduce((s2, r) => s2 + r.openHours, 0);
  const band = kpiBand([
    { label: 'Project utilization', value: pct(util4), count: util4, fmt: 'pct', sub: 'of time worked, last 4 wks · ceiling 80%', accent: util4 > calc.PROJECT_CEILING,
      tip: 'Project utilization\nProject hours ÷ time worked (hours logged minus holiday and PTO)\nAbove 80% = over-utilized\nDesigners only; team leads excluded' },
    { label: 'Next 4 weeks', value: pct(utilFc), count: utilFc, fmt: 'pct', sub: 'forecast project utilization', accent: utilFc > calc.PROJECT_CEILING },
    { label: 'Over-utilized', value: `${overNames.length} / ${people.length}`, sub: 'designers above 80%, last 4 weeks', accent: overNames.length > 0,
      tip: overNames.length ? 'Over 80% project time, last 4 weeks\n' + overNames.join('\n') : 'Nobody is over 80%' },
    { label: 'Available under 80%', value: Math.round(openTotal) + ' h', sub: 'project hours, next 4 weeks', accent: openTotal < 1,
      tip: 'Project hours designers can take on in the next 4 weeks and stay at or under 80% of time worked\nTeam leads excluded' },
    { label: 'Hours vs capacity', value: pct(avg(past, 'pct')), count: avg(past, 'pct'), fmt: 'pct', sub: 'all hours ÷ 40 h, last 4 weeks' },
    { label: 'Hours in', value: `${curAll?.reported || 0} / ${curAll?.headcount || 0}`, sub: missing ? `${missing} still to enter this week` : 'everyone has entered this week' },
  ]);
  const key = state.metric === 'project' ? 'projectPct' : 'pct';
  const mode = state.metric === 'project' ? 'project' : 'all';
  const head = weeks.map(w => `<th class="crw-num${w.category === 'Forecast' ? ' is-fc' : ''}${w.current ? ' is-cur' : ''}"><div>${w.current ? 'This week' : w.category === 'Forecast' ? 'FW ' + w.offset : calc.weekLabel(w.week)}</div><small>${w.current || w.category === 'Forecast' ? calc.weekLabel(w.week) : (-w.offset) + ' wk ago'}</small></th>`).join('');
  const body = matrix.map(r => {
    const m = r.member;
    const depth = tree.find(x => x.id === m.id)?.depth || 0;
    const tip = (c) => a(`${m.name} · week of ${calc.weekLabel(c.week)}${c.category === 'Forecast' ? ' (forecast)' : ''}\n${pct(c.projectPct)} project utilization (${fmtH(c.projectHours)} of ${fmtH(c.worked)} h worked)${c.projectPct > calc.PROJECT_CEILING ? ' · over 80%' : ''}\n${fmtH(c.hours)} h logged · ${pct(c.pct)} of capacity`);
    return `<tr class="${m.is_leader ? 'is-lead' : ''}"><td class="crw-person" style="padding-left:${14 + depth * 16}px">
      <button type="button" class="crw-link" data-crw-open="${a(m.id)}" title="Open ${a(m.name)}'s hours">${h(m.name)}</button>
      <span class="crw-pmeta"><span>${h(m.title || '')}</span></span></td>
      <td class="crw-sparkcell">${charts.sparkline(r.cells, mode === 'all' ? { key: 'pct', guide: 100, overAt: 115 } : {})}</td>
      ${r.cells.map(c => charts.loadCell(c[key], { mode, forecast: c.category === 'Forecast', missing: c.missing, title: c.missing ? a(m.name + '\nNo hours entered for the week of ' + calc.weekLabel(c.week)) : tip(c) })).join('')}</tr>`;
  }).join('');
  const teamCells = trend.map(t => charts.loadCell(t.current && t.reported < t.headcount ? (key === 'pct' ? t.reportedPct : t.reportedProjectPct) : t[key],
    { mode, forecast: t.category === 'Forecast', title: a(`Team · week of ${calc.weekLabel(t.week)}\n${pct(t.projectPct)} project utilization · ${pct(t.pct)} of capacity` + (t.current ? `\n${t.reported} of ${t.headcount} people have entered hours` : '')) })).join('');
  return `
  <div class="crw-bar hp-reveal" style="--i:1">
    ${segmented([{ key: 'all', label: 'Everyone' }, { key: 'Solutions', label: 'Solutions' }, { key: 'Engineering', label: 'Engineering' }], { attr: 'data-crw-team', active: state.team, label: 'Team' })}
  </div>
  ${band}
  <div class="crw-two">
    <section class="crw-card crw-pad hp-reveal" style="--i:2">
      <div class="crw-chart-h"><div><h3>Utilization by week</h3><span>Project time as a share of time worked; above 80% is over-utilized. Hover a week for detail.</span></div></div>
      ${charts.utilChart(trend, { id: 'crw-ut' })}
      <div class="crw-sub2"><div class="crw-chart-h"><div><h3>Next 4 weeks by sub-team</h3><span>Forecast project utilization, lowest first; team leads excluded. Tick = 80% ceiling.</span></div></div>
      ${charts.outlook(outlook)}</div>
    </section>
    <section class="crw-card crw-pad crw-room hp-reveal" style="--i:3">
      <div class="crw-chart-h"><div><h3>Who can take the next deal?</h3><span>Project hours available under the 80% ceiling, next 4 weeks, then closest to the ceiling. Team leads excluded.</span></div></div>
      ${roomList(room, openTotal)}
    </section>
  </div>
  <section class="crw-card hp-reveal" style="--i:4">
    <div class="crw-chart-h crw-mh"><div><h3>By person</h3><span>${mode === 'project' ? 'Project utilization by week; tick = 80% ceiling, orange = over-utilized.' : 'Hours against capacity; tick = 100%, orange over 105%, gray under 80%.'} A dash = no hours entered.</span></div>
      ${segmented([{ key: 'project', label: 'Project utilization' }, { key: 'all', label: 'Hours vs capacity' }], { attr: 'data-crw-metric', active: state.metric, label: 'Measure', size: 'sm' })}</div>
    <div class="crw-scroll"><table class="crw-grid crw-matrix"><thead><tr><th class="crw-person">Person</th><th>Trend</th>${head}</tr></thead>
    <tbody><tr class="crw-teamrow"><td class="crw-person"><b>Team</b><span class="crw-pmeta"><span>${trend[0]?.headcount || 0} designers · leads excluded</span></span></td><td class="crw-sparkcell">${charts.sparkline(trend, mode === 'all' ? { key: 'pct', guide: 100, overAt: 115 } : {})}</td>${teamCells}</tr>${body}</tbody></table></div>
  </section>
  <p class="crw-foot">Capacity is 40 h a week per person. Past weeks are actuals; FW columns are forecasts. Click a name to open their hours.</p>`;
}

/** "Who can take the next deal?" rows: open hours, 4-week mini bars, current pursuits. */
function roomList(rows, total = 0) {
  if (!rows.length) return '<div class="crw-empty crw-empty--sm">No designers in this view.</div>';
  const max = Math.max(...rows.map(r => r.openHours), 1);
  return `<ol class="crw-roomlist">${rows.map((r, i) => {
    const m = r.member;
    return `<li><span class="crw-rk">${i + 1}</span>
      <span class="crw-rp"><button type="button" class="crw-link" data-crw-open="${a(m.id)}">${h(m.name)}</button><small>${h(m.title || '')} · ${h(r.group)}</small></span>
      <span class="crw-rw" data-tip="${a(m.name + ' · next 4 weeks\n' + r.cells.map(c => calc.weekLabel(c.week) + ': ' + pct(c.projectPct) + ' project (' + fmtH(c.projectHours) + ' h)').join('\n') + '\nOn ' + r.pursuits + ' active pursuit' + (r.pursuits === 1 ? '' : 's'))}">${r.cells.map(c => `<i style="height:${Math.max(8, Math.min(100, c.projectPct || 0))}%" class="${(c.projectPct || 0) > calc.PROJECT_CEILING ? 'over' : ''}"></i>`).join('')}</span>
      <span class="crw-rv"><b>${Math.round(r.openHours)} h</b><small>available</small><small class="${r.pct > calc.PROJECT_CEILING ? 'o' : ''}">${Math.round(r.pct)}% project</small></span>
      <span class="crw-rbar"><i class="hp-grow-x" style="width:${(r.openHours / max) * 100}%"></i></span></li>`;
  }).join('')}</ol>
  <p class="crw-roomtotal">${Math.round(total) < 1
    ? `<b>0 h available.</b> Every designer is over 80% for the next 4 weeks, so the next deal means stretching someone.`
    : `<b>${Math.round(total)} h</b> available across the team in the next 4 weeks${total < 32 * 4 ? `, less than one designer's month at 80%` : `, about ${(total / (32 * 4)).toFixed(1)} designer-months at 80%`}.`}</p>
  <p class="crw-roomfoot">${Math.round(total) < 1 ? `The ${rows.length} closest to the ceiling.` : `The ${rows.length} with the most hours available.`} Click a name to see their hours.</p>`;
}

function projectsView() {
  const d = state.data;
  const members = byId(d.members);
  const weeks = calc.rollingWeeks(todayIso(), 4, 4);
  const past = new Set(weeks.filter(w => w.offset < 0 || w.current).map(w => w.week));
  const ahead = new Set(weeks.filter(w => w.offset > 0).map(w => w.week));
  const burned = {}, coming = {}, people = {};
  for (const r of d.hours) {
    if (r.category === 'Actual' && past.has(r.week_start)) burned[r.project_id] = (burned[r.project_id] || 0) + Number(r.hours);
    if (r.category === 'Forecast' && ahead.has(r.week_start)) coming[r.project_id] = (coming[r.project_id] || 0) + Number(r.hours);
  }
  for (const m of d.memberships) (people[m.project_id] ||= new Set()).add(m.member_id);
  const list = d.projects.filter(p => p.attribute === state.projAttr && calc.VISIBLE_STATUSES.includes(p.ies_status))
    .sort((x, y) => (x.due_date || '9999').localeCompare(y.due_date || '9999'));
  const counts = Object.fromEntries(calc.ATTRIBUTE_ORDER.map(k => [k, d.projects.filter(p => p.attribute === k && calc.VISIBLE_STATUSES.includes(p.ies_status)).length]));
  const stageCell = (p) => p.ies_stage ? `<div class="crw-steps" title="${a(DOS_STAGES[p.ies_stage - 1]?.name || '')}">${DOS_STAGES.map(s => `<i class="${s.number < p.ies_stage ? 'done' : s.number === p.ies_stage ? 'now' : ''}"></i>`).join('')}<span>${h(DOS_STAGES[p.ies_stage - 1]?.name || '')}</span></div>` : '<span class="crw-muted">–</span>';
  return `
  <div class="crw-bar hp-reveal" style="--i:1">
    ${segmented(calc.ATTRIBUTE_ORDER.map(k => ({ key: k, label: k, count: counts[k] })), { attr: 'data-crw-attr', active: state.projAttr, label: 'Project type' })}
  </div>
  <div class="crw-card crw-scroll hp-reveal" style="--i:2">
    <table class="crw-grid crw-ptable"><thead><tr><th>Project</th><th>IES stage</th><th>Leads</th><th class="crw-num">Team</th><th class="crw-num">Last 4 wks</th><th class="crw-num">Next 4 wks</th><th class="crw-num">Due</th><th>Latest update</th></tr></thead>
    <tbody>${list.map(p => `<tr>
      <td class="crw-proj"><div class="crw-pname">${h(p.name)}</div><div class="crw-pmeta"><span>${h(p.division || '')}</span>${p.ies_status !== 'Active' ? `<span>${h(p.ies_status)}</span>` : ''}${p.deal_id ? `<a class="crw-live" href="#deals?deal=${a(p.deal_id)}">Live in Hub →</a>` : ''}</div></td>
      <td>${stageCell(p)}</td>
      <td class="crw-leads">${h(members[p.solutions_lead_id]?.name || '–')}<small>${h(members[p.engineering_lead_id]?.name || '')}</small></td>
      <td class="crw-num">${people[p.id]?.size || 0}</td>
      <td class="crw-num">${burned[p.id] ? fmtH(burned[p.id]) + ' h' : '–'}</td>
      <td class="crw-num">${coming[p.id] ? fmtH(coming[p.id]) + ' h' : '–'}</td>
      <td class="crw-num">${p.due_date ? calc.weekLabel(p.due_date) : '–'}</td>
      <td class="crw-latest">${latestCell(p)}</td></tr>`).join('')}</tbody></table>
  </div>`;
}

function latestCell(p) {
  const hist = (state.data.updates || []).filter(u => u.project_id === p.id).sort((x, y) => y.week_start.localeCompare(x.week_start));
  if (!hist.length) return '<span class="crw-muted">No updates yet</span>';
  const u = hist[0];
  const stale = u.week_start < state.currentWeek;
  const line = (x) => x.no_change ? '<em>No updates</em>' : `${h(x.updates || '')}${x.next_steps ? ` <b>Next:</b> ${h(x.next_steps)}` : ''}`;
  const latest = hist.find(x => !x.no_change) || u;
  return `<details class="crw-hist"><summary><span class="crw-uwk${stale ? ' is-stale' : ''}">${calc.weekLabel(u.week_start)}${stale ? ' · none this week' : ''}</span>${latest.next_steps ? h(latest.next_steps) : line(latest)}</summary>
    <ol>${hist.slice(0, 6).map(x => `<li><span>${calc.weekLabel(x.week_start)}</span>${line(x)}</li>`).join('')}</ol></details>`;
}

// ── Events ──────────────────────────────────────────────────────────────────
function bind() {
  root.addEventListener('click', async (e) => {
    const sv = e.target.closest('[data-upd-save]');
    if (sv && state) { await saveUpdate(sv.dataset.updSave); return; }
    const t = e.target.closest('[data-crw-tab],[data-crw-week],[data-crw-team],[data-crw-attr],[data-crw-open],[data-crw-metric]');
    if (!t || !state) return;
    if (t.dataset.crwTab) { state.tab = t.dataset.crwTab; render(); return; }
    if (t.dataset.crwTeam) { state.team = t.dataset.crwTeam; render(); return; }
    if (t.dataset.crwMetric) { state.metric = t.dataset.crwMetric; render(); return; }
    if (t.dataset.crwAttr) { state.projAttr = t.dataset.crwAttr; render(); return; }
    if (t.dataset.crwOpen) { state.personId = t.dataset.crwOpen; state.tab = 'planning'; state.week = state.currentWeek; render(); return; }
    if (t.dataset.crwWeek != null) {
      const n = Number(t.dataset.crwWeek);
      state.week = n === 0 ? state.currentWeek : calc.addWeeks(state.week, n);
      try { await ensureWindow(state.week); } catch (err) { showToast('Could not load that week: ' + (err?.message || err), 'error'); }
      render();
    }
  });
  root.addEventListener('change', async (e) => {
    const t = e.target;
    if (!state) return;
    if (t.matches('[data-crw-person]')) { state.personId = t.value; render(); return; }
    if (t.matches('.crw-in')) await saveCell(t);
    if (t.matches('[data-upd-f="no_change"]')) { draftField(t); render(); }
  });
  root.addEventListener('input', (e) => {
    if (state && e.target.matches && e.target.matches('textarea[data-upd-f]')) {
      draftField(e.target);
      const btn = root.querySelector(`[data-upd-save="${CSS.escape(e.target.dataset.k)}"]`);
      if (btn) { btn.disabled = false; btn.textContent = 'Save update'; }
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('.crw-in')) e.target.blur();
  });
}

function draftField(el) {
  const key = el.dataset.k;
  const [projectId, week] = key.split('|');
  const saved = calc.updateFor(state.data.updates, projectId, week);
  const cur = state.drafts[key] || { updates: saved?.updates || '', next_steps: saved?.next_steps || '', no_change: !!saved?.no_change };
  cur[el.dataset.updF] = el.type === 'checkbox' ? el.checked : el.value;
  state.drafts[key] = cur;
}

async function saveCell(input) {
  const hours = calc.cleanHours(input.value);
  if (hours == null) { showToast('Hours must be a number from 0 to 80.', 'warning'); input.value = ''; return; }
  const edit = { member_id: state.personId, project_id: input.dataset.p, week_start: input.dataset.w, category: input.dataset.c, hours };
  const before = state.data.hours;
  state.data.hours = calc.applyEdit(before, edit);
  state.saving++;
  const focusKey = [edit.project_id, edit.week_start, edit.category].join('|');
  rerenderKeepFocus(focusKey);
  try {
    await api.saveHours(edit);
  } catch (err) {
    console.error('[crew] save failed', err);
    state.data.hours = before;
    showToast('Not saved: ' + (err?.message || err), 'error');
  } finally {
    if (state) { state.saving--; rerenderKeepFocus(focusKey); }
  }
}

/** Re-render without losing the user's place: focus moves to whatever cell they tabbed into. */
function rerenderKeepFocus() {
  const active = document.activeElement;
  const next = active && active.matches && active.matches('.crw-in')
    ? [active.dataset.p, active.dataset.w, active.dataset.c, active.selectionStart] : null;
  render();
  if (next) {
    const el = root?.querySelector(`.crw-in[data-p="${CSS.escape(next[0])}"][data-w="${next[1]}"][data-c="${next[2]}"]`);
    if (el) { el.focus(); try { el.select(); } catch (_) {} }
  }
}

function styles() {
  return `<style>
  .crw{--crw-ink:#171717;--crw-line:#e5e5e5;--crw-muted:#737373;--crw-acc:#ff3a00;padding:28px 32px 48px;max-width:1440px;color:var(--crw-ink)}
  .crw-bar{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:12px}
  .crw-field{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--crw-muted)}
  .crw-sel{font-weight:500;font-size:13px;font-family:inherit;padding:7px 10px;border:1px solid var(--crw-line);border-radius:8px;background:#fff;min-width:220px}
  .crw-weeknav{display:flex;align-items:center;gap:6px}
  .crw-btn{border:1px solid var(--crw-line);background:#fff;border-radius:8px;min-width:32px;height:32px;font-weight:600;font-size:15px;font-family:inherit;cursor:pointer}
  .crw-btn--txt{font-size:12px;padding:0 10px}
  .crw-btn:hover{border-color:#a3a3a3}
  .crw-weeklbl{display:flex;flex-direction:column;align-items:center;min-width:130px;font-size:13px}
  .crw-weeklbl span{font-size:11px;color:var(--crw-acc);font-weight:600}
  .crw-who{font-size:12px;color:var(--crw-muted)}
  .crw-saving{margin-left:auto;font-size:12px;color:var(--crw-muted);min-width:60px;text-align:right}
  .crw-alert{display:flex;align-items:center;gap:10px;padding:10px 14px;border:1px solid #ffc2a8;background:#fff4ef;border-radius:10px;font-size:13px;margin-bottom:12px}
  .crw-alert.ok{border-color:var(--crw-line);background:#fafafa}
  .crw-flag{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;font-size:11px;font-weight:800;margin-right:6px;flex:none}
  .crw-flag.ok{background:#171717;color:#fff}.crw-flag.bad{background:var(--crw-acc);color:#fff}
  .crw-card{background:#fff;border:1px solid var(--crw-line);border-radius:12px;padding:4px 0;margin-bottom:14px}
  .crw-scroll{overflow-x:auto}
  .crw-grid{width:100%;border-collapse:collapse;font-size:13px}
  .crw-grid th,.crw-grid td{padding:8px 12px;border-bottom:1px solid #f0f0f0;text-align:left;white-space:nowrap}
  .crw-grid thead th{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--crw-muted);font-weight:700;background:#fafafa}
  .crw-grid thead th small{display:block;font-size:11px;text-transform:none;letter-spacing:0;font-weight:500;color:#a3a3a3}
  .crw-num{text-align:right!important;font-variant-numeric:tabular-nums}
  .is-fc{background:#fcfcfc}
  thead .is-fc{background:#f6f6f6}
  .crw-grp th{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#525252;background:#fafafa;padding-top:12px}
  .crw-grp td{background:#fafafa;color:#525252;font-weight:600}
  .crw-count{display:inline-block;margin-left:6px;font-size:11px;color:#a3a3a3;font-weight:600}
  .crw-proj{white-space:normal!important;min-width:240px}
  .crw-pname{font-weight:600}
  .crw-pmeta{display:flex;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--crw-muted);margin-top:2px}
  .crw-stage{color:#404040}
  .crw-in{width:64px;padding:6px 8px;border:1px solid transparent;border-radius:6px;background:#f4f4f4;text-align:right;font-weight:500;font-size:13px;font-family:inherit;font-variant-numeric:tabular-nums}
  .crw-in:hover{border-color:#d4d4d4}.crw-in:focus{outline:none;border-color:var(--crw-ink);background:#fff}
  .crw-ro{color:#525252}
  tfoot th,tfoot td{border-top:2px solid var(--crw-ink);font-weight:700}
  .crw-tot{white-space:nowrap}
  .crw-foot{font-size:12px;color:var(--crw-muted);margin:6px 2px}
  .crw-empty{padding:60px;text-align:center;color:var(--crw-muted)}
  .crw-check{font-size:12px;color:#525252;display:flex;gap:6px;align-items:center}
  .crw-legend{display:flex;gap:12px;font-size:11px;color:var(--crw-muted);margin-left:auto}
  .crw-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-2px;border:1px solid #e5e5e5}
  .b-low{background:#f4f4f4;color:#737373}.b-target{background:#fff}.b-stretched{background:#ffe3d6}.b-over{background:#ffb899}
  .crw-chart-h{display:flex;justify-content:space-between;align-items:baseline;padding:12px 16px 0;gap:12px;flex-wrap:wrap}
  .crw-chart-h h3{margin:0;font-size:14px}.crw-chart-h span{font-size:11px;color:var(--crw-muted)}
  .crw-svg{width:100%;height:auto;display:block;padding:0 8px 6px}
  .crw-ax{font-size:10px;fill:#737373}.crw-val{fill:#171717;font-weight:700}
  .crw-grid-l{stroke:#f0f0f0}.crw-ref{stroke:var(--crw-acc);stroke-width:1.5;stroke-dasharray:4 3}
  .crw-bar-g rect:hover{opacity:.8}
  .crw-matrix td.crw-heat{text-align:center;font-variant-numeric:tabular-nums;font-size:12px;border-left:2px solid #fff;min-width:62px}
  .crw-matrix tr:hover td{filter:brightness(.98)}
  .crw-person{min-width:240px;white-space:normal!important}
  .crw-person .crw-pmeta{margin-top:0}
  .crw-link{border:0;background:none;padding:0;font-weight:600;font-size:13px;font-family:inherit;color:var(--crw-ink);cursor:pointer;text-align:left}
  .crw-link:hover{text-decoration:underline;text-decoration-color:var(--crw-acc)}
  .is-lead .crw-link{font-weight:800}
  .crw-teamrow td{border-bottom:2px solid var(--crw-ink)}
  .crw-miss{color:var(--crw-acc);font-weight:800}
  .is-cur{box-shadow:inset 0 -3px 0 var(--crw-acc)}
  .crw-steps{display:flex;align-items:center;gap:3px}
  .crw-steps i{width:14px;height:6px;border-radius:3px;background:#e5e5e5}
  .crw-steps i.done{background:#525252}.crw-steps i.now{background:var(--crw-acc)}
  .crw-steps span{margin-left:8px;font-size:12px;color:#404040}
  .crw-muted{color:#a3a3a3}
  .crw-live{color:var(--crw-acc);font-weight:700;text-decoration:none}
  .crw-upds{margin-top:20px}
  .crw-upds-h{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:10px}
  .crw-upds-h h3{margin:0;font-size:15px}.crw-upds-h span{font-size:12px;color:var(--crw-muted)}
  .crw-upds-n{font-weight:700;font-size:12px;padding:4px 10px;border-radius:999px;background:#fff1ec;color:#c22c00}.crw-upds-n.ok{background:#f0f0f0;color:#171717}
  .crw-upds-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:12px}
  .crw-upd{background:#fff;border:1px solid var(--crw-line);border-left:3px solid var(--crw-acc);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}
  .crw-upd.is-done{border-left-color:#171717}
  .crw-upd header{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
  .crw-upd header>div{display:flex;flex-direction:column;gap:3px}.crw-upd header b{font-size:13px}
  .crw-upd-st{font-size:11px;font-weight:600;white-space:nowrap}.crw-upd-st.bad{color:#c22c00}.crw-upd-st.ok{color:var(--crw-muted)}
  .crw-upd-last{margin:0;font-size:12px;color:#525252;background:#fafafa;border-radius:6px;padding:6px 8px}
  .crw-upd-last span{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#a3a3a3;margin-right:6px}
  .crw-upd-f{display:grid;grid-template-columns:1fr 1fr;gap:8px}.crw-upd-f.is-off{opacity:.45}
  .crw-upd-f label{display:flex;flex-direction:column;gap:4px;font-size:11px;font-weight:600;color:var(--crw-muted)}
  .crw-upd-f textarea{font:inherit;font-size:13px;color:var(--crw-ink);border:1px solid var(--crw-line);border-radius:8px;padding:7px 9px;resize:vertical;min-height:52px}
  .crw-upd-f textarea:focus{outline:2px solid var(--crw-acc);outline-offset:-1px;border-color:transparent}
  .crw-upd footer{display:flex;justify-content:space-between;align-items:center}
  .crw-upd-save{border:0;background:#171717;color:#fff;font:inherit;font-size:12px;font-weight:700;padding:7px 14px;border-radius:999px;cursor:pointer}
  .crw-upd-save:disabled{background:#e5e5e5;color:#737373;cursor:default}
  .crw-upd-ro{margin:0;font-size:13px}
  .crw-latest{min-width:220px;max-width:320px;font-size:12px;white-space:normal!important}
  .crw-hist summary{cursor:pointer;list-style:none;display:flex;flex-direction:column;gap:2px}
  .crw-hist summary::-webkit-details-marker{display:none}
  .crw-uwk{font-size:10.5px;font-weight:700;color:#8a8a8a}.crw-uwk.is-stale{color:#c22c00}
  .crw-hist ol{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
  .crw-hist li span{display:block;font-size:10.5px;font-weight:700;color:#8a8a8a}
  @media (max-width:900px){.crw-upds-g{grid-template-columns:1fr}.crw-upd-f{grid-template-columns:1fr}}
  .crw-two{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(320px,1fr);gap:14px}
  .crw-sub2{margin-top:14px;border-top:1px solid #f0f0f0}
  .crw-empty--sm{padding:24px;font-size:12px}
  .crw-leads small{display:block;font-size:11px;color:var(--crw-muted)}
  .crw-roomlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
  .crw-roomlist li{display:grid;grid-template-columns:22px minmax(0,1fr) 46px 92px;grid-template-rows:auto 4px;column-gap:12px;row-gap:6px;align-items:center;padding:11px 0;border-bottom:1px solid #f2f2f2}
  .crw-roomlist li:last-child{border-bottom:0}
  .crw-rk{grid-row:span 2;width:22px;height:22px;border-radius:50%;background:#171717;color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center}
  .crw-roomlist li:first-child .crw-rk{background:#ff3a00}
  .crw-rp{display:flex;flex-direction:column;min-width:0}.crw-rp small{font-size:11px;color:var(--crw-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .crw-rw{display:flex;align-items:flex-end;gap:3px;height:26px}
  .crw-rw i{flex:1;background:#171717;border-radius:2px 2px 0 0;min-height:2px}.crw-rw i.under{background:#bdbdbd}.crw-rw i.over{background:#ff3a00}
  .crw-rv{display:flex;flex-direction:column;align-items:flex-end}.crw-rv b{font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}.crw-rv small{font-size:10.5px;line-height:1.3;color:var(--crw-muted);white-space:nowrap}.crw-rv small.o{color:#c22c00;font-weight:600}
  .crw-rbar{grid-column:2 / 5;height:4px;background:#f2f2f2;border-radius:2px;overflow:hidden}.crw-rbar i{display:block;height:100%;background:#171717;border-radius:2px}.crw-roomlist li:first-child .crw-rbar i{background:#ff3a00}
  .crw-roomfoot{font-size:11px;color:#a3a3a3;margin:6px 0 0}
  .crw-roomtotal{margin:12px 0 0;padding:10px 12px;background:#f7f7f7;border-radius:10px;font-size:12.5px;color:#404040}.crw-roomtotal b{color:#171717}
  .crw-pad{padding:4px 16px 16px}
  .crw-pad .crw-chart-h{padding:14px 0 10px}
  .crw-mh{padding:14px 16px 10px;align-items:center}
  .crw-chart-h>div:first-child{display:flex;flex-direction:column;gap:2px}
  .crw-sparkcell{padding:4px 10px!important;width:110px}
  .crw-matrix th:first-child,.crw-matrix td:first-child{position:sticky;left:0;background:#fff;z-index:1}
  .crw-matrix thead th:first-child{background:#fafafa}
  .crw-matrix tbody tr:hover td{background:#fcfcfc}
  .crw-matrix td.is-fc{background:#fbfbfb}
  @media (max-width:1100px){.crw-two{grid-template-columns:1fr}}
  @media (max-width:900px){.crw{padding:16px}.crw-strip{grid-template-columns:repeat(2,1fr)}}
  </style>`;
}
