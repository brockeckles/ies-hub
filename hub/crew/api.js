/**
 * IES Hub — CREW api. The only CREW layer that talks to Supabase.
 * Tables (migration 20261209030000_crew_pulse_schema.sql): crew_members,
 * crew_projects, crew_project_members, crew_hours. RLS: everyone signed-in
 * reads; hours are writable by the member themself (crew_members.user_id)
 * or an admin. Hours writes are idempotent upserts on the unique key
 * (member_id, project_id, week_start, category) — the DOS duplicate guard.
 *
 * @module hub/crew/api
 */
import { db } from '../../shared/supabase.js?v=20260703-hw1';
import { auth } from '../../shared/auth.js?v=20260705-u1a';

const ok = ({ data, error }) => { if (error) throw error; return data || []; };

export async function listMembers() {
  return ok(await db.from('crew_members').select('*').order('name'));
}

export async function listProjects() {
  return ok(await db.from('crew_projects').select('*').order('name'));
}

export async function listMemberships() {
  return ok(await db.from('crew_project_members').select('project_id,member_id'));
}

/** Hours between two Mondays inclusive. Pages past the 1000-row API cap. */
export async function listHours(fromWeek, toWeek) {
  const out = [];
  const page = 1000;
  for (let off = 0; ; off += page) {
    const rows = ok(await db.from('crew_hours')
      .select('member_id,project_id,week_start,category,hours')
      .gte('week_start', fromWeek).lte('week_start', toWeek)
      .order('id').range(off, off + page - 1));
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

/** Upsert one cell. Returns the saved row. */
export async function saveHours({ member_id, project_id, week_start, category, hours }) {
  const rows = await db.upsert('crew_hours', [{ member_id, project_id, week_start, category, hours }],
    { onConflict: 'member_id,project_id,week_start,category' });
  return rows[0] || null;
}

/** Weekly project updates on or after a Monday (DOS Deal Updates). */
export async function listUpdates(fromWeek) {
  return ok(await db.from('crew_project_updates')
    .select('project_id,week_start,updates,next_steps,no_change,author_id,updated_at')
    .gte('week_start', fromWeek).order('week_start', { ascending: false }).limit(2000));
}

/** Upsert the update for (project, week). author_id = the saver's crew member row. */
export async function saveUpdate({ project_id, week_start, updates, next_steps, no_change, author_id }) {
  const rows = await db.upsert('crew_project_updates', [{ project_id, week_start,
    updates: no_change ? null : (updates || null), next_steps: no_change ? null : (next_steps || null),
    no_change: !!no_change, author_id }], { onConflict: 'project_id,week_start' });
  return rows[0] || null;
}

/** The signed-in user's identity + admin flag, via the auth seam. */
export function whoAmI() {
  const u = auth.getUser();
  return { id: u?.id || null, email: u?.email || null, isAdmin: auth.isAdmin() };
}

/** Everything the CREW screens need for a week window. */
export async function loadAll(fromWeek, toWeek) {
  const [members, projects, memberships, hours, updates] = await Promise.all([
    listMembers(), listProjects(), listMemberships(), listHours(fromWeek, toWeek),
    listUpdates(fromWeek).catch(() => [])]);
  return { members, projects, memberships, hours, updates };
}
