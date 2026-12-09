/**
 * IES Hub — PULSE calc (pure). Pipeline + delivery + capacity aggregations
 * for the landing dashboard. Reads Salesforce-shaped opportunity rows
 * (sf_opportunities) and CREW projects/hours. No DOM, clock or network:
 * "today" is passed in.
 *
 * @module hub/pulse/calc
 */

/** Salesforce stage order. Open stages first, then closed. */
export const SF_STAGES = ['Prospecting', 'Qualification', 'Solution Design', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost'];
export const OPEN_STAGES = SF_STAGES.slice(0, 5);
export const isOpen = (o) => OPEN_STAGES.includes(o.stage);
export const isWon = (o) => o.stage === 'Closed Won';
export const isLost = (o) => o.stage === 'Closed Lost';

const DAY = 86400000;
const ms = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const amt = (o) => Number(o.amount) || 0;
const weighted = (o) => amt(o) * (Number(o.probability) || 0) / 100;

/** Filter opportunities by division ('all' or a division name). */
export function filterByDivision(opps, division) {
  return !division || division === 'all' ? (opps || []) : (opps || []).filter(o => o.division === division);
}

/** Divisions present, ordered by open pipeline (largest first). */
export function divisions(opps) {
  const t = {};
  for (const o of opps || []) if (o.division) t[o.division] = (t[o.division] || 0) + (isOpen(o) ? amt(o) : 0);
  return Object.keys(t).sort((a, b) => t[b] - t[a]);
}

/** Headline figures. Won/lost look back `lookbackDays` from today by close date. */
export function kpis(opps, todayIso, { lookbackDays = 120 } = {}) {
  const today = ms(todayIso);
  const open = (opps || []).filter(isOpen);
  const recent = (o) => o.close_date && ms(o.close_date) <= today && ms(o.close_date) >= today - lookbackDays * DAY;
  const won = (opps || []).filter(o => isWon(o) && recent(o));
  const lost = (opps || []).filter(o => isLost(o) && recent(o));
  const openAmount = open.reduce((s, o) => s + amt(o), 0);
  return {
    openCount: open.length,
    openAmount,
    weightedAmount: open.reduce((s, o) => s + weighted(o), 0),
    openTcv: open.reduce((s, o) => s + amt(o) * (Number(o.contract_term_years) || 1), 0),
    avgDeal: open.length ? openAmount / open.length : 0,
    wonCount: won.length,
    wonAmount: won.reduce((s, o) => s + amt(o), 0),
    lostCount: lost.length,
    winRate: won.length + lost.length ? (won.length / (won.length + lost.length)) * 100 : null,
    lookbackDays,
  };
}

/** Pipeline by Salesforce stage (count, amount, weighted). */
export function byStage(opps, stages = SF_STAGES) {
  return stages.map(stage => {
    const xs = (opps || []).filter(o => o.stage === stage);
    return { stage, count: xs.length, amount: xs.reduce((s, o) => s + amt(o), 0),
      weighted: xs.reduce((s, o) => s + weighted(o), 0) };
  });
}

/** Open pipeline by division, split by open stage. */
export function byDivision(opps) {
  return divisions(opps).map(division => {
    const xs = (opps || []).filter(o => o.division === division && isOpen(o));
    const stages = {};
    for (const s of OPEN_STAGES) stages[s] = xs.filter(o => o.stage === s).reduce((t, o) => t + amt(o), 0);
    return { division, stages, total: xs.reduce((t, o) => t + amt(o), 0), count: xs.length,
      weighted: xs.reduce((t, o) => t + weighted(o), 0) };
  }).filter(d => d.count > 0);
}

/** Open pipeline (weighted and unweighted) by expected close month, `months` ahead of today. */
export function closingByMonth(opps, todayIso, months = 6) {
  const t = new Date(ms(todayIso));
  const out = [];
  for (let i = 0; i < months; i++) {
    const y = t.getUTCFullYear(), m = t.getUTCMonth() + i;
    const start = Date.UTC(y, m, 1), end = Date.UTC(y, m + 1, 1);
    const xs = (opps || []).filter(o => isOpen(o) && o.close_date && ms(o.close_date) >= start && ms(o.close_date) < end);
    out.push({ key: new Date(start).toISOString().slice(0, 7),
      label: new Date(start).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      count: xs.length, amount: xs.reduce((s, o) => s + amt(o), 0), weighted: xs.reduce((s, o) => s + weighted(o), 0) });
  }
  return out;
}

/**
 * Deals in flight: open opportunities with an IES project, joined to the
 * project's stage, leads and hours. Sorted by IES due date.
 */
export function dealsInFlight(opps, projectsById, membersById, actualsByProject, forecastByProject, todayIso) {
  const today = ms(todayIso);
  return (opps || []).filter(o => isOpen(o) && o.crew_project_id && projectsById[o.crew_project_id])
    .map(o => {
      const p = projectsById[o.crew_project_id];
      const due = p.due_date || null;
      const daysToDue = due ? Math.round((ms(due) - today) / DAY) : null;
      return {
        opp: o, project: p,
        iesStage: p.ies_stage || null,
        solutionsLead: membersById[p.solutions_lead_id]?.name || null,
        engineeringLead: membersById[p.engineering_lead_id]?.name || null,
        hoursToDate: actualsByProject[p.id] || 0,
        hoursAhead: forecastByProject[p.id] || 0,
        due, daysToDue,
        liveInHub: !!(o.deal_id || p.deal_id),
        dealId: o.deal_id || p.deal_id || null,
      };
    })
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
}

/** Count of in-flight deals per IES stage (1..6). */
export function byIesStage(rows) {
  const out = [0, 0, 0, 0, 0, 0];
  for (const r of rows || []) if (r.iesStage >= 1 && r.iesStage <= 6) out[r.iesStage - 1]++;
  return out;
}

/** Compact money: $12.6M, $850K. */
export function money(v) {
  const n = Number(v) || 0;
  const a = Math.abs(n);
  if (a >= 1e9) return '$' + (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (a >= 1e6) return '$' + (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
  return '$' + Math.round(n);
}
