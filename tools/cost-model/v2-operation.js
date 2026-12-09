/**
 * COST v2 — the Operation page (2026-12-09). Moved out of ui.js, same pattern
 * as v2-volumes.js: PURE RENDER, returns HTML. ui.js passes its live state and
 * the few ui-owned renderers it still needs (driver panel/editor, labor detail
 * pane) through `ctx` on every render, and keeps all event wiring.
 *
 * Output is byte-identical to the pre-move ui.js functions
 * (_v2OperationFace / _v2OpCanvasExtras / _v2IndirectBasis / _opDrawerHtml).
 */
import * as calc from './calc.js?v=20261209-c7';
import * as stationOp from './station-operation.js?v=20261209-q1';
import { escapeHtml, escapeAttr } from '../../shared/escape.js?v=20260702-sec2';

/** How a support role is sized, in words, from its generator heuristic. */
export function indirectBasis(l) {
  const h = l && l._heuristic;
  const v = Number(h?.value);
  const n = (x) => x >= 1000 ? (x >= 1e6 ? (x / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : Math.round(x / 1000) + 'K') : String(x);
  switch (h?.code) {
    case 'indirect.team_lead.span':
    case 'salary.operations_supervisor.span':
    case 'salary.operations_manager.span':
    case 'salary.inventory_manager.span': return v ? '1 per ' + v + ' direct FTE' : 'span of control';
    case 'indirect.customer_service.per_500k_orders': return v ? '1 per ' + n(v) + ' orders' : 'order volume';
    case 'indirect.wms_lms_support.span': return v ? '1 per ' + v + ' operators' : 'operators';
    case 'indirect.maintenance.per_100k_sqft': return v ? '1 per ' + n(v) + ' SF' : 'building size';
    case 'indirect.janitorial.per_150k_sqft': return 'building size';
    case 'indirect.account_manager.tier': return 'one per account';
    case 'indirect.general_manager.threshold': return 'site leader';
    case 'indirect.returns_processor.per_100k_return_orders': return v ? '1 per ' + n(v) + ' return orders' : 'returns';
    default: break;
  }
  if (/clerk/i.test(l?.role_name || '')) return '1 per shift';
  if (/tier/i.test(h?.label || '')) return 'by site size';
  return h?.label ? String(h.label).replace(/\s*\(.*\)\s*$/, '') : 'set by designer';
}

/** Operation canvas (2026-12-08, review doc Phase 2, Brock: "do it now"):
 *  each flow-band card also carries the equipment that serves its area, and
 *  the Support card becomes the Site column (people + overhead + start-up +
 *  site-wide kit). Equipment lines carry no area, so it is mapped from the
 *  item; per-line costs are scaled to the steady-state equipment total so
 *  the cards tie to the strip and the P&L. (After Thursday: record the area
 *  in autoGenerateEquipment instead of mapping by name.) */
export const EQ_AREA_RULES = [
  ['returnsVas', /return/i],
  ['inbound', /counterbalance|sit-?down|dock (leveler|lock|seal|plate)|yard|clamp/i],
  ['storage', /reach|rack|shelv|turret|vna|very narrow|mezz|asrs|as\/rs|shuttle|carousel/i],
  ['outbound', /order picker|walkie|pallet jack|cart|tote|conveyor|sort|pack|scale|label printer|stretch|wrap|cartoni|put wall|pick/i],
];

/** Area for one equipment line, by name ('site' when nothing matches). */
export function equipmentArea(line) {
  const name = String(line?.equipment_name || line?.name || '');
  const hit = EQ_AREA_RULES.find(([, re]) => re.test(name));
  return hit ? hit[0] : 'site';
}

/** Group equipment lines by area. Costs scale so they sum to `equipTotal`
 *  (the summary's steady-state equipment cost) when that is positive. */
export function equipmentByArea(eqLines, equipTotal) {
  const eq = eqLines || [];
  const raw = eq.map(l => Number(calc.equipLineAnnual(l, null)) || 0);
  const rawTot = raw.reduce((a, b) => a + b, 0);
  const scale = rawTot > 0 && Number(equipTotal) > 0 ? Number(equipTotal) / rawTot : 1;
  const equip = {};
  eq.forEach((l, i) => {
    const name = String(l.equipment_name || l.name || '');
    const k = equipmentArea(l);
    const e = equip[k] || (equip[k] = { units: 0, cost: 0, items: [] });
    const mhe = /mhe/i.test(String(l.category || ''));
    if (mhe) e.units += Number(l.quantity) || 0;
    e.cost += raw[i] * scale;
    e.items.push(name);
  });
  return equip;
}

/** Flow-band extras: equipment per area + the Site column. `summary` is
 *  computeAll().summary (ui.js computes it; this module never calls the seam). */
export function canvasExtras(model, summary) {
  try {
    const S = summary || {};
    const equip = equipmentByArea(model.equipmentLines, S.equipmentCost);
    const yrs = Math.max(1, Number(model.projectDetails?.contractTerm) || 5);
    const startup = (model.startupLines || []).reduce((a, l) => a + (Number(l.one_time_cost) || 0), 0) / yrs;
    return { equip, site: { overhead: Number(S.overheadCost) || 0, startup, equip: equip.site || null } };
  } catch (_) { return {}; }
}

/**
 * Render the page. ctx = { model, opDrawer, driversOn, summary (thunk),
 *   driverLinkPanel, driverStyles, driverEditor(idx), laborDetailPane(lines, opHrs, lc), v2Pref }.
 */
export function renderOperationFace(ctx, { lines, indirects, opHrs, lc, entries, agg }) {
  const { model, opDrawer } = ctx;
  const s = model.shifts || {};
  const rates = lines.map(l => Number(l.hourly_rate) || 0).filter(Boolean);
  const lo = rates.length ? Math.min(...rates) : 0, hi = rates.length ? Math.max(...rates) : 0;
  const benefit = Number(lc?.defaultBurdenPct ?? calc.DEFAULT_WAGE_LOAD_PCT);
  const util = Number(s.directUtilization ?? 85);
  const dot = '<span class="cmop-dot">·</span>';
  const factors = '<div class="cmop-factors">'
    + 'Wages <b>' + (rates.length ? (lo === hi ? '$' + lo : '$' + lo + '–' + hi) + '/hr' : '—') + '</b>' + dot
    + '<b>' + benefit.toFixed(0) + '%</b> benefits' + dot
    + '<b>' + util.toFixed(0) + '%</b> utilization' + dot
    + '<b>' + (Number(s.shiftsPerDay) || 1) + ' × ' + (Number(s.hoursPerShift) || 8) + 'h, ' + (Number(s.daysPerWeek) || 5) + ' days</b>'
    + ' <button type="button" class="cmop-link" data-tc-section="shifts">Edit workforce →</button></div>';
  const on = !!ctx.driversOn;
  const more = '<details class="cmop-more"><summary class="hub-btn hub-btn-secondary hub-btn-sm" title="More labor tools">More ▾</summary>'
    + '<div class="cmop-more-menu">'
    + '<button type="button" data-action="apply-pfd-haircut">Apply PF&amp;D allowance<small>Recompute hours at effective UPH (adds ~15%)</small></button>'
    + '<button type="button" data-action="add-indirect">Add support role<small>Blank role at the end of the support table</small></button>'
    + '<button type="button" data-action="toggle-drivers">' + (on ? 'Turn off volume drivers' : 'Turn on volume drivers') + '<small>' + (on ? 'Show typed line volumes instead, this browser only' : 'Lines follow their volume drivers live') + '</small></button>'
    + '</div></details>';
  const actions = '<button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="add-labor" title="Add a direct labor line">+ Line</button>' + more;
  const steady = 'Steady-state staffing. The Year 1 P&L adds ramp-up and learning curve on top.';
  const indRows = indirects.map((l, i) => ({
    idx: i, name: l.role_name, hc: Number(l.headcount) || 0, basis: indirectBasis(l),
    cost: calc.indirectLineAnnualBreakdown(l, opHrs, lc).total,
  }));
  const tables = stationOp.renderAllLinesTable(agg, entries, { selected: opDrawer, title: 'Direct labor', hint: 'click a line to edit · UPH edits live' })
    + stationOp.renderIndirectTable(indRows, { selected: opDrawer });
  let summary = null;
  try { summary = ctx.summary(); } catch (_) { summary = null; }
  return `
    ${factors}
    <div class="cmop-top">
      <span class="cmop-pill cmop-pill--most" title="Share of direct labor cost driven by a MOST engineered standard (cost-weighted)">MOST-backed ${(agg.mostBackedPct ?? 0).toFixed(0)}%</span>
      <span class="cmop-actions">${actions}</span>
    </div>
    ${stationOp.renderFlowBand(agg, { note: steady + ' Equipment is the kit serving each area (count = vehicles); Overhead and Start-up open their detail.', ...(summary ? canvasExtras(model, summary) : {}) })}
    ${ctx.driverLinkPanel()}${ctx.driverStyles()}
    <div class="cmop-split${opDrawer ? ' cmop-split--open' : ''}">
      <div class="cmop-main">${tables}</div>
      ${opDrawer ? renderDrawer(ctx, lines, indirects, opHrs, lc) : ''}
    </div>
    ${stationOp.operationStyles()}
  `;
}

/** Side-panel editor for one line (direct: the full line editor; indirect: role fields). */
export function renderDrawer(ctx, lines, indirects, opHrs, lc) {
  const { model, opDrawer } = ctx;
  if (!opDrawer) return '';
  if (opDrawer.kind === 'direct') {
    const l = lines[opDrawer.idx];
    return `<aside class="cmop-drawer" aria-label="Edit activity">
      <div class="cmop-drawer-hd"><h3>${escapeHtml(l.activity_name || 'New activity')}</h3>
        <button type="button" class="cmop-x" data-op-drawer-close aria-label="Close">×</button></div>
      ${ctx.driverEditor(opDrawer.idx)}
      <div class="hub-master-detail">${ctx.laborDetailPane(lines, opHrs, lc)}</div>
    </aside>`;
  }
  const i = opDrawer.idx;
  const l = indirects[i];
  const buckets = model.pricingBuckets || [];
  const bd = calc.indirectLineAnnualBreakdown(l, opHrs, lc);
  const num = (field, label, attrs = '') => `<div class="hub-field"><label class="hub-field__label">${label}</label>
    <input class="hub-input hub-num" type="number" ${attrs} value="${escapeAttr(String(l[field] || 0))}" data-array="indirectLaborLines" data-idx="${i}" data-field="${field}" data-type="number" data-field-commit="change" /></div>`;
  return `<aside class="cmop-drawer" aria-label="Edit role">
    <div class="cmop-drawer-hd"><h3>${escapeHtml(l.role_name || 'Indirect role')}</h3>
      <button type="button" class="cmop-x" data-op-drawer-close aria-label="Close">×</button></div>
    <div class="cmop-ind">
      <div class="hub-field cmop-ind-wide"><label class="hub-field__label">Role</label>
        <input class="hub-input" value="${escapeAttr(l.role_name || '')}" data-array="indirectLaborLines" data-idx="${i}" data-field="role_name" data-field-commit="change" /></div>
      ${num('headcount', 'Headcount', 'min="0" step="1"')}
      ${l.position_id
        ? `<div class="hub-field"><label class="hub-field__label">Hourly rate</label><div class="hub-detail-readonly hub-num" title="Wage flows from the position — edit it in Labor Factors.">$${(l.hourly_rate || 0).toFixed(2)}</div></div>`
        : num('hourly_rate', 'Hourly rate ($)', 'min="0" step="0.5"')}
      <div class="hub-field cmop-ind-wide"><label class="hub-field__label">Pricing bucket</label>
        <select class="hub-input" data-array="indirectLaborLines" data-idx="${i}" data-field="pricing_bucket">
          <option value=""${!l.pricing_bucket ? ' selected' : ''}>— Unassigned —</option>
          ${buckets.map(b => `<option value="${escapeAttr(b.id)}"${l.pricing_bucket === b.id ? ' selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}
        </select></div>
      ${num('peak_only_hc', 'Peak-only HC', 'min="0" step="1"')}
      ${num('peak_months', 'Peak months', 'min="0" max="12" step="1"')}
      ${num('peak_markup_pct', 'Peak markup %', 'min="0" max="100" step="1"')}
      <div class="hub-field"><label class="hub-field__label">Annual cost</label>
        <div class="hub-detail-readonly hub-num"><b>${calc.formatCurrency(bd.total)}</b>${bd.seasonal > 0 ? ` <span class="u-cap" style="color:var(--ies-orange,#ff3a00);">incl. +${calc.formatCurrency(bd.seasonal, { compact: true })} peak</span>` : ''}</div></div>
      ${ctx.v2Pref
        ? `<div class="cmop-ind-wide u-cap u-muted">Sized by: ${escapeHtml(indirectBasis(l))}</div>
           <div class="cmop-ind-wide"><button type="button" class="hub-btn hub-btn-secondary hub-btn-sm" data-action="delete-indirect" data-idx="${i}">Remove role</button></div>`
        : `<div class="cmop-ind-wide u-cap u-muted">All roles, Regenerate and delete: Table view → Indirect / Management Labor.</div>`}
    </div>
  </aside>`;
}
