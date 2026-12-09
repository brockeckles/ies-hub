/**
 * IES Hub — CREW calc (pure). Resourcing: weekly hours, planning grid,
 * rolling utilization, manager roll-up. Ported from DOS (Coda) behavior:
 *   - weeks are Mondays; hours are per member x project x week x Actual/Forecast
 *   - a member sees projects where they are Solutions Lead, Engineering Lead or
 *     an assigned resource; Admin projects are visible to every member
 *   - load = hours / weekly capacity (40 by default)
 *   - project utilization = project hours / time worked (hours logged minus
 *     Holiday + PTO). GXO keeps it under PROJECT_CEILING (80%); above it a
 *     person or team is over-utilized (Brock, 2026-12-09)
 *   - warnings: an actual week under 40 h, a forecast week with 0 h
 * No DOM, no clock, no network: "today" is always passed in.
 *
 * @module hub/crew/calc
 */

export const ATTRIBUTE_ORDER = ['Pursuit', 'Billable', 'Admin'];
export const VISIBLE_STATUSES = ['Active', 'On Hold', 'Won'];
export const FORECAST_WEEKS = 4;
/** Admin projects that are time away, not work (holiday weeks are annotated on charts). */
export const TIME_OFF = ['Holiday', 'PTO'];
/** Project time above this share of time worked = over-utilized. */
export const PROJECT_CEILING = 80;
/** Project utilization (%) from project hours and time worked; null when nothing worked. */
export const projectUtil = (projectHours, worked) => (worked > 0 ? (projectHours / worked) * 100 : null);
/** Project-hour room before crossing the ceiling, for `available` hours of time worked. */
export const roomUnderCeiling = (projectHours, available) => Math.max(0, available * PROJECT_CEILING / 100 - projectHours);
/**
 * Project hours available under the ceiling, on the SAME basis as
 * utilization (project ÷ time worked): 80% of time worked minus project
 * hours, floored at 0. Positive only when utilization is under 80%, so a
 * person or team can never read "over-utilized" and "hours available" at
 * once (Brock, 2026-12-09; the old capacity basis showed 6 h at 82%).
 * Apply it to a window's totals, not week by week.
 */
export const availableHours = (projectHours, worked) => Math.max(0, (Number(worked) || 0) * PROJECT_CEILING / 100 - (Number(projectHours) || 0));
/** People who take deals: active, not a team lead. Utilization everywhere is measured on them (Brock, 2026-12-09). */
export const designers = (members) => (members || []).filter(m => m.employment_status !== 'Inactive' && !m.is_leader);

const DAY = 86400000;
const parse = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fmt = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Monday (ISO week start) of the given date, as YYYY-MM-DD. */
export function mondayOf(iso) {
  const ms = parse(iso);
  const dow = new Date(ms).getUTCDay(); // 0 Sun .. 6 Sat
  return fmt(ms - ((dow + 6) % 7) * DAY);
}

/** Add n weeks to a Monday. */
export function addWeeks(iso, n) { return fmt(parse(iso) + n * 7 * DAY); }

/** Planning columns: the actual week being viewed plus the next 4 forecast weeks. */
export function planningWeeks(actualMonday) {
  const cols = [{ key: 'actual', label: 'Actual', week: actualMonday, category: 'Actual' }];
  for (let i = 1; i <= FORECAST_WEEKS; i++) {
    cols.push({ key: 'fw' + i, label: 'FW ' + i, week: addWeeks(actualMonday, i), category: 'Forecast' });
  }
  return cols;
}

/** Rolling window: `past` actual weeks before today's week, today's week (actual), then `ahead` forecast weeks. */
export function rollingWeeks(todayIso, past = 5, ahead = FORECAST_WEEKS) {
  const cur = mondayOf(todayIso);
  const out = [];
  for (let i = -past; i <= ahead; i++) {
    out.push({ week: addWeeks(cur, i), offset: i, category: i <= 0 ? 'Actual' : 'Forecast', current: i === 0 });
  }
  return out;
}

/** Short label "Dec 7". */
export function weekLabel(iso) {
  const d = new Date(parse(iso));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** Projects a member sees on Planning, grouped Pursuit / Billable / Admin. */
export function visibleProjects(projects, memberships, memberId) {
  const mine = new Set((memberships || []).filter(m => m.member_id === memberId).map(m => m.project_id));
  const list = (projects || []).filter(p =>
    VISIBLE_STATUSES.includes(p.ies_status) && (
      p.attribute === 'Admin' ||
      p.solutions_lead_id === memberId || p.engineering_lead_id === memberId || mine.has(p.id)));
  const groups = ATTRIBUTE_ORDER.map(attr => ({
    attribute: attr,
    projects: list.filter(p => p.attribute === attr).sort((a, b) => a.name.localeCompare(b.name)),
  }));
  return groups.filter(g => g.projects.length);
}

const key = (m, p, w, c) => m + '|' + p + '|' + w + '|' + c;

/** Index hour rows for O(1) lookups. */
export function indexHours(rows) {
  const cell = new Map();
  const total = new Map(); // member|week|category -> hours
  for (const r of rows || []) {
    const h = Number(r.hours) || 0;
    cell.set(key(r.member_id, r.project_id, r.week_start, r.category), h);
    const t = r.member_id + '|' + r.week_start + '|' + r.category;
    total.set(t, (total.get(t) || 0) + h);
  }
  return {
    cell: (m, p, w, c) => cell.get(key(m, p, w, c)) || 0,
    has: (m, p, w, c) => cell.has(key(m, p, w, c)),
    total: (m, w, c) => total.get(m + '|' + w + '|' + c) || 0,
  };
}

/** Apply one edit to a row list (idempotent upsert on the unique key). Returns a new list. */
export function applyEdit(rows, edit) {
  const k = key(edit.member_id, edit.project_id, edit.week_start, edit.category);
  let found = false;
  const out = (rows || []).map(r => {
    if (key(r.member_id, r.project_id, r.week_start, r.category) !== k) return r;
    found = true; return { ...r, hours: edit.hours };
  });
  if (!found) out.push({ ...edit });
  return out;
}

/** Validate a typed hours value: number in [0, 80], half-hour steps. */
export function cleanHours(v) {
  if (v === '' || v == null) return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(80, Math.round(n * 2) / 2);
}

/**
 * Planning warnings (DOS ❌/✅): actual week under capacity, forecast week at 0.
 * @returns {{ actualShort: boolean, forecastZero: string[], byWeek: Object<string,{hours:number, ok:boolean}> }}
 */
export function planningWarnings(idx, memberId, cols, capacity = 40) {
  const byWeek = {};
  const forecastZero = [];
  let actualShort = false;
  for (const c of cols) {
    const h = idx.total(memberId, c.week, c.category);
    const ok = c.category === 'Actual' ? h >= capacity : h > 0;
    byWeek[c.week] = { hours: h, ok };
    if (c.category === 'Actual' && !ok) actualShort = true;
    if (c.category === 'Forecast' && h <= 0) forecastZero.push(c.week);
  }
  return { actualShort, forecastZero, byWeek };
}

/** Utilization band for a percent of capacity. */
export function utilBand(pct) {
  if (pct == null || !Number.isFinite(pct)) return 'none';
  if (pct < 80) return 'low';
  if (pct <= 105) return 'target';
  if (pct <= 115) return 'stretched';
  return 'over';
}

/**
 * Members ordered as a manager tree (depth-first), with depth for indenting.
 * Inactive members are dropped; contractors kept unless excluded.
 */
export function managerTree(members, { includeContractors = true } = {}) {
  const list = (members || []).filter(m => m.employment_status !== 'Inactive' &&
    (includeContractors || m.employment_status !== 'Contractor'));
  const ids = new Set(list.map(m => m.id));
  const kids = new Map();
  for (const m of list) {
    const parent = m.manager_id && ids.has(m.manager_id) ? m.manager_id : null;
    if (!kids.has(parent)) kids.set(parent, []);
    kids.get(parent).push(m);
  }
  for (const arr of kids.values()) arr.sort((a, b) => (b.is_leader - a.is_leader) || a.name.localeCompare(b.name));
  const out = [];
  const walk = (parent, depth) => {
    for (const m of kids.get(parent) || []) { out.push({ ...m, depth }); walk(m.id, depth + 1); }
  };
  walk(null, 0);
  return out;
}

/**
 * Rolling utilization matrix (DOS Rolling 8-Week): one row per member, one
 * cell per week. pct = total hours / capacity; projectPct excludes Admin.
 */
export function utilizationMatrix(members, rows, weeks, projectsById) {
  const idx = indexHours(rows);
  const adminIds = new Set(Object.values(projectsById || {}).filter(p => p.attribute === 'Admin').map(p => p.id));
  const offIds = new Set(Object.values(projectsById || {}).filter(p => p.attribute === 'Admin' && TIME_OFF.includes(p.name)).map(p => p.id));
  const adminHours = new Map(), offHours = new Map();
  for (const r of rows || []) {
    if (!adminIds.has(r.project_id)) continue;
    const k = r.member_id + '|' + r.week_start + '|' + r.category;
    adminHours.set(k, (adminHours.get(k) || 0) + (Number(r.hours) || 0));
    if (offIds.has(r.project_id)) offHours.set(k, (offHours.get(k) || 0) + (Number(r.hours) || 0));
  }
  return members.map(m => {
    const cap = Number(m.weekly_capacity) || 40;
    const cells = weeks.map(w => {
      const hours = idx.total(m.id, w.week, w.category);
      const admin = adminHours.get(m.id + '|' + w.week + '|' + w.category) || 0;
      const off = offHours.get(m.id + '|' + w.week + '|' + w.category) || 0;
      return { week: w.week, category: w.category, hours, projectHours: hours - admin, timeOff: off, worked: hours - off,
        available: Math.max(0, cap - off),
        pct: cap ? (hours / cap) * 100 : null, projectPct: projectUtil(hours - admin, hours - off),
        band: utilBand(cap ? (hours / cap) * 100 : null), missing: hours === 0 };
    });
    return { member: m, cells };
  });
}

/**
 * Team trend per week: total hours, capacity, utilization (all hours) and
 * project utilization (excluding Admin). Optional filter by team.
 */
export function teamTrend(members, rows, weeks, projectsById, { team = null, includeLeaders = false } = {}) {
  // Team leads are left out of utilization by default (2026-12-09); pass
  // includeLeaders for headcount-style figures such as "hours in".
  const ms = members.filter(m => m.employment_status !== 'Inactive' && (includeLeaders || !m.is_leader) && (!team || m.team === team));
  const mat = utilizationMatrix(ms, rows, weeks, projectsById);
  const cap = ms.reduce((s, m) => s + (Number(m.weekly_capacity) || 40), 0);
  const offIds = new Set(Object.values(projectsById || {}).filter(p => p.attribute === 'Admin' && TIME_OFF.includes(p.name)).map(p => p.id));
  const ids = new Set(ms.map(m => m.id));
  return weeks.map((w, i) => {
    const hours = mat.reduce((s, r) => s + r.cells[i].hours, 0);
    const project = mat.reduce((s, r) => s + r.cells[i].projectHours, 0);
    const reportedRows = mat.filter(r => r.cells[i].hours > 0);
    const reported = reportedRows.length;
    const repCap = reportedRows.reduce((s, r) => s + (Number(r.member.weekly_capacity) || 40), 0);
    const timeOff = (rows || []).reduce((s, r) => s + (ids.has(r.member_id) && offIds.has(r.project_id)
      && r.week_start === w.week && r.category === w.category ? Number(r.hours) || 0 : 0), 0);
    const pu = projectUtil(project, hours - timeOff) || 0;
    return { ...w, hours, projectHours: project, capacity: cap, timeOff,
      pct: cap ? (hours / cap) * 100 : 0, projectPct: pu,
      // Partial weeks (people still entering hours): rate among those who reported.
      // Project utilization is already a rate among reporters (worked hours only).
      reportedPct: repCap ? (hours / repCap) * 100 : 0, reportedProjectPct: pu,
      timeOffPct: cap ? (timeOff / cap) * 100 : 0,
      reported, headcount: ms.length };
  });
}

/** Hours to date per project (Actual only), for deal-in-flight views. */
export function projectActuals(rows, { through = null } = {}) {
  const out = {};
  for (const r of rows || []) {
    if (r.category !== 'Actual') continue;
    if (through && r.week_start > through) continue;
    out[r.project_id] = (out[r.project_id] || 0) + (Number(r.hours) || 0);
  }
  return out;
}

/** Forecast hours per project in the given weeks. */
export function projectForecast(rows, weeksSet) {
  const out = {};
  for (const r of rows || []) {
    if (r.category !== 'Forecast' || !weeksSet.has(r.week_start)) continue;
    out[r.project_id] = (out[r.project_id] || 0) + (Number(r.hours) || 0);
  }
  return out;
}

/** Sub-team a member rolls up to: "Engineering" or "Solutions · <sub-team>"; leaders without one = "Leadership". */
export function subTeamOf(m) {
  if (m.team === 'Engineering') return 'Engineering';
  return m.sols_team ? 'Solutions · ' + m.sols_team : 'Leadership';
}

/**
 * Forecast per sub-team over the given forecast weeks, designers only
 * (team leads excluded): project utilization (vs the 80% ceiling),
 * all-hours load, and project hours available under the ceiling
 * (Σ per person of availableHours on the window's totals).
 * Sorted lowest forecast project utilization first.
 */
export function subTeamOutlook(members, rows, weeks, projectsById) {
  const fw = weeks.filter(w => w.category === 'Forecast');
  const active = designers(members);
  const groups = [...new Set(active.map(subTeamOf))].filter(g => g !== 'Leadership');
  return groups.map(g => {
    const ms = active.filter(m => subTeamOf(m) === g);
    const t = teamTrend(ms, rows, fw, projectsById);
    const pct = t.length ? t.reduce((s, x) => s + x.pct, 0) / t.length : 0;
    const projectPct = t.length ? t.reduce((s, x) => s + x.projectPct, 0) / t.length : 0;
    const worked = t.reduce((s, x) => s + x.hours - x.timeOff, 0);
    const proj = t.reduce((s, x) => s + x.projectHours, 0);
    // Available = Σ per person of availableHours over the window, the same
    // pool and basis as whoHasRoom, so sub-team rows add up to the team figure.
    const mat = utilizationMatrix(ms, rows, fw, projectsById);
    const room = mat.reduce((s, r) => s + availableHours(r.cells.reduce((a, c) => a + c.projectHours, 0), r.cells.reduce((a, c) => a + c.worked, 0)), 0);
    return { group: g, people: ms.length, pct, projectPct: projectUtil(proj, worked) ?? projectPct, openHours: room,
      over: (projectUtil(proj, worked) ?? 0) > PROJECT_CEILING, band: utilBand(pct) };
  }).sort((a, b) => a.projectPct - b.projectPct);
}

/**
 * Who can take the next deal: every designer ranked by project hours
 * available under the 80% ceiling over the forecast weeks in `weeks`
 * (availableHours on the window's totals), then by lowest project
 * utilization, so when nobody is under 80% the list reads "closest to the
 * ceiling first". Leaders (is_leader) are left out: they run the team,
 * they don't take deals. `memberships` + `projects` add the count of
 * active Pursuit projects each person is on.
 */
export function whoHasRoom(members, rows, weeks, projectsById, { team = null, memberships = [], n = 5 } = {}) {
  const fw = (weeks || []).filter(w => w.category === 'Forecast');
  if (!fw.length) return [];
  const pool = designers(members).filter(m => !team || m.team === team);
  const mat = utilizationMatrix(pool, rows, fw, projectsById);
  const active = Object.values(projectsById || {}).filter(p => p.attribute === 'Pursuit' && p.ies_status === 'Active');
  const onCount = (id) => {
    const set = new Set(active.filter(p => p.solutions_lead_id === id || p.engineering_lead_id === id).map(p => p.id));
    for (const x of memberships || []) if (x.member_id === id && active.some(p => p.id === x.project_id)) set.add(x.project_id);
    return set.size;
  };
  return mat.map(r => {
    const worked = r.cells.reduce((s, c) => s + c.worked, 0);
    const proj = r.cells.reduce((s, c) => s + c.projectHours, 0);
    const pct = projectUtil(proj, worked) ?? 0;
    return { member: r.member, openHours: availableHours(proj, worked), pct, cells: r.cells, pursuits: onCount(r.member.id), group: subTeamOf(r.member) };
  }).sort((x, y) => y.openHours - x.openHours || x.pct - y.pct)
    .slice(0, n);
}

/** Latest weekly update per project (max week_start), as { [projectId]: row }. */
export function latestUpdates(updates) {
  const out = {};
  for (const u of updates || []) {
    const cur = out[u.project_id];
    if (!cur || u.week_start > cur.week_start) out[u.project_id] = u;
  }
  return out;
}

/**
 * Update status for a project in a given week: 'done' (an update or a
 * "no updates this week" for that week), 'missing' (none for that week).
 */
export function updateStatus(updates, projectId, week) {
  return (updates || []).some(u => u.project_id === projectId && u.week_start === week) ? 'done' : 'missing';
}

/** The update for one project and week, or null. */
export function updateFor(updates, projectId, week) {
  return (updates || []).find(u => u.project_id === projectId && u.week_start === week) || null;
}

/** Validate an update draft; returns an error string or null. */
export function updateError({ updates, next_steps, no_change }) {
  if (no_change) return null;
  if (!String(updates || '').trim() && !String(next_steps || '').trim()) return 'Write an update or next steps, or tick "No updates this week".';
  if (String(updates || '').length > 4000 || String(next_steps || '').length > 4000) return 'Keep each field under 4,000 characters.';
  return null;
}

/** Apply a saved update to the list (upsert on project + week), pure. */
export function applyUpdate(list, row) {
  const rest = (list || []).filter(u => !(u.project_id === row.project_id && u.week_start === row.week_start));
  return [...rest, row];
}
