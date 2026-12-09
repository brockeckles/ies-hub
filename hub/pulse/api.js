/**
 * IES Hub — PULSE api. Reads the Salesforce mirror (sf_opportunities,
 * sf_accounts — seeded demo data until the SF sync lands), CREW projects,
 * members and hours, and Hub progress for linked deals (cost models per
 * deal via cost_model_projects.deal_deals_id — see shared/deal-fk.js).
 *
 * @module hub/pulse/api
 */
import { db } from '../../shared/supabase.js?v=20260703-hw1';
import * as crewApi from '../crew/api.js?v=20261209-p6';

const ok = ({ data, error }) => { if (error) throw error; return data || []; };

export async function listOpportunities() {
  return ok(await db.from('sf_opportunities').select('*').order('close_date'));
}

/** Stage + IES-project link only — enough for PURSUIT's "1 of N in design" line. */
export async function listOppStages() {
  return ok(await db.from('sf_opportunities').select('stage,crew_project_id'));
}

/** Cost-model counts per linked deal (Hub progress). */
export async function costModelsByDeal(dealIds) {
  const ids = [...new Set((dealIds || []).filter(Boolean))];
  if (!ids.length) return {};
  const rows = ok(await db.from('cost_model_projects').select('id,deal_deals_id').in('deal_deals_id', ids));
  const out = {};
  for (const r of rows) out[r.deal_deals_id] = (out[r.deal_deals_id] || 0) + 1;
  return out;
}

/** Everything PULSE needs. Hours window: `fromWeek`..`toWeek`. */
export async function loadAll(fromWeek, toWeek) {
  const [opps, members, projects, hours, updates, memberships] = await Promise.all([
    listOpportunities(), crewApi.listMembers(), crewApi.listProjects(), crewApi.listHours(fromWeek, toWeek),
    crewApi.listUpdates(fromWeek).catch(() => []), crewApi.listMemberships().catch(() => [])]);
  let hubModels = {};
  try { hubModels = await costModelsByDeal(opps.map(o => o.deal_id)); } catch (_) { hubModels = {}; }
  return { opps, members, projects, hours, updates, memberships, hubModels, me: crewApi.whoAmI() };
}
