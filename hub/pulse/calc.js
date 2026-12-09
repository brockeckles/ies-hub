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
      label: monthLabel(start),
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

/** Open opportunities with an IES design project (PULSE "In design"). */
export function countInDesign(opps) {
  return (opps || []).filter(o => isOpen(o) && o.crew_project_id).length;
}

/** Count of in-flight deals per IES stage (1..6). */
export function byIesStage(rows) {
  const out = [0, 0, 0, 0, 0, 0];
  for (const r of rows || []) if (r.iesStage >= 1 && r.iesStage <= 6) out[r.iesStage - 1]++;
  return out;
}

/** "Jan '27" — month + apostrophe year, so it never reads as a day of the month. */
export function monthLabel(utcMs) {
  const d = new Date(utcMs);
  return d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) + " '" + String(d.getUTCFullYear()).slice(2);
}

/** Largest open opportunities expected to close within `days` of today. */
export function closingSoon(opps, todayIso, { days = 90, n = 4 } = {}) {
  const today = ms(todayIso);
  return (opps || []).filter(o => isOpen(o) && o.close_date && ms(o.close_date) >= today && ms(o.close_date) <= today + days * DAY)
    .sort((x, y) => amt(y) - amt(x)).slice(0, n)
    .map(o => ({ opp: o, daysToClose: Math.round((ms(o.close_date) - today) / DAY), weighted: weighted(o) }));
}

/**
 * "What matters this week" — up to four computed callouts for the PULSE
 * signals strip, most urgent first. Each: {key, tone:'alert'|'watch'|'good',
 * value, title, detail, href}. Inputs are already-joined view rows:
 *   flight   dealsInFlight() rows, each with .update (latest) or null
 *   outlook  crew.subTeamOutlook() rows (sorted lowest utilization first)
 *   currentWeek  Monday ISO of this week
 */
export function signals({ flight = [], outlook = [], currentWeek = '', ceiling = 80 } = {}) {
  const out = [];
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const dueSoon = flight.filter(f => f.daysToDue != null && f.daysToDue >= 0 && f.daysToDue <= 14);
  if (dueSoon.length) {
    const first = dueSoon[0];
    out.push({ key: 'due', tone: 'alert', value: String(dueSoon.length),
      title: `${plural(dueSoon.length, 'design')} due in the next 14 days`,
      detail: `First: ${shortName(first.opp.name)} in ${first.daysToDue} days`, href: '#crew?tab=projects' });
  }
  // Over-utilized = forecast project utilization above the 80% ceiling (CREW).
  const tight = outlook.filter(r => r.projectPct > ceiling).sort((x, y) => y.projectPct - x.projectPct)[0];
  // Hours available only count for a sub-team that is itself under the ceiling.
  const room = outlook.filter(r => r.openHours > 0 && !(r.projectPct > ceiling)).sort((x, y) => y.openHours - x.openHours)[0];
  if (tight || room) {
    out.push({ key: 'capacity', tone: tight ? 'watch' : 'good',
      value: tight ? Math.round(tight.projectPct) + '%' : Math.round(room.openHours) + ' h',
      title: tight ? `${tight.group} is over-utilized` : `${room.group} has hours available`,
      detail: room && room !== tight ? `${room.group} has ${Math.round(room.openHours)} h available under 80%`
        : tight ? `${outlook.filter(r => r.projectPct > ceiling).length} of ${outlook.length} sub-teams over 80%, next 4 weeks` : 'Forecast project time, next 4 weeks',
      href: '#crew?tab=team' });
  }
  const noUpdate = flight.filter(f => !f.update || (currentWeek && f.update.week_start < currentWeek));
  const noForecast = flight.filter(f => !f.hoursAhead);
  if (noUpdate.length) {
    out.push({ key: 'updates', tone: 'watch', value: String(noUpdate.length),
      title: `${plural(noUpdate.length, 'deal')} without an update this week`,
      detail: noForecast.length ? `${noForecast.length} also have no forecast hours` : `${flight.length - noUpdate.length} of ${flight.length} updated`,
      href: '#crew?tab=projects' });
  }
  const live = flight.filter(f => f.liveInHub);
  if (live.length) {
    const f = live[0];
    out.push({ key: 'live', tone: 'good', value: String(live.length),
      title: live.length === 1 ? `${shortName(f.opp.name)} is built in the Hub` : `${live.length} deals built in the Hub`,
      detail: 'Costed, scenario-tested and priced in COST', href: f.dealId ? '#deals?deal=' + encodeURIComponent(f.dealId) : '#deals',
      dealId: f.dealId || null, dealName: f.opp.name });
  }
  return out.slice(0, 4);
}

/**
 * The demand-vs-capacity line that heads PULSE's pairing of "Expected to
 * close" with "Team utilization". months = closingByMonth() rows; utilNow =
 * project utilization, last 4 weeks; utilForecast = next 4 weeks (both % of
 * time worked, crew calc). Returns {weighted, count, over, headline, detail}.
 */
export function demandVsCapacity(months, { utilNow = 0, utilForecast = 0, ceiling = 80 } = {}) {
  const weighted = (months || []).reduce((s, m) => s + (m.weighted || 0), 0);
  const count = (months || []).reduce((s, m) => s + (m.count || 0), 0);
  const over = utilNow > ceiling || utilForecast > ceiling;
  const n = (months || []).length;
  const headline = over ? 'Demand is outrunning design capacity' : 'Design capacity is keeping pace with demand';
  const detail = `${money(weighted)} weighted across ${count} deal${count === 1 ? '' : 's'} is expected to close in the next ${n} month${n === 1 ? '' : 's'}. ` +
    `The team is at ${Math.round(utilNow)}% project time${utilNow > ceiling ? `, above the ${ceiling}% ceiling` : ''}, ` +
    `with ${Math.round(utilForecast)}% forecast for the next 4 weeks.`;
  return { weighted, count, over, headline, detail };
}

/** "Hearthwood Home — Omnichannel FC (Columbus…)" → "Hearthwood Home". */
export function shortName(name) {
  return String(name || '').split(' — ')[0].trim();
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
