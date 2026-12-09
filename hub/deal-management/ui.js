/**
 * IES Hub v3 — Deal Management UI
 * Pipeline view, list view, and deal detail with DOS stage elements.
 * Full event delegation to survive innerHTML re-renders.
 *
 * @module hub/deal-management/ui
 */

import { bus } from '../../shared/event-bus.js?v=20260418-sK';
import * as api from './api.js?v=20261207-g8';
import { showToast } from '../../shared/toast.js?v=20260705-u1a';
// P2-a (2026-07-23): explicit "Mark as submitted" confirms before stamping
// the immutable bid-of-record snapshot.
import { showConfirm } from '../../shared/confirm-modal.js?v=20260705-u1a';
import { escapeAttr, escapeHtml } from '../../shared/escape.js?v=20260702-sec2';
import { setActive as setDealContext, readDealFromUrl } from '../../shared/deal-context.js?v=20260722-s1a';
import { icon } from '../../shared/icons.js?v=20260710-r2';
// UX-1 D1p2 (2026-07-03): the MSA merge — deal tabs reuse the Multi-Site
// Analyzer's pure calc + site mapping instead of duplicating the math.
import * as msaCalc from '../../tools/deal-manager/calc.js?v=20261207-g8';
import * as msaApi from '../../tools/deal-manager/api.js?v=20261207-g8';
// S3-P2-b (2026-07-23): pure bid-binder builder — customer/ELT print docs
// from the SAME buildBidSnapshotPayload output the submit path stamps.
import * as binder from '../../tools/deal-manager/bid-binder.js?v=20260723-s5b';
// S1 (2026-07-22): shared pure Σ★ roll-up (same module api.js computes with).
import * as dmCalc from './calc.js?v=20260722-s3d';

/** @type {HTMLElement|null} */
let rootEl = null;
let viewMode = 'pipeline'; // pipeline | list | customers | hours | detail
let selectedDeal = null;
// UX-1 D1 phase 1: design-tool scenarios per deal (wsc/most/cog), hydrated
// alongside strategy/artifacts/DOS in _hydrateDealDetail.
const _designScenariosByDeal = new Map();
// UX-1 D1p2: latest deal_outcomes row per deal (null = still open) + MSA-shape
// site rows per deal (scenario-level, from msaApi.listSites) + compare slots.
const _outcomeByDeal = new Map();
const _msaSitesByDeal = new Map();
// S3-P1 (2026-07-22): Package station state. _strategyRowByDeal keeps the RAW
// loadStrategy row (snake_case, null = no row yet) — distinct from the
// camelCase editing seed in _strategyByDeal, because the manifest must read
// DB truth, not seeded demo copy. _bidMetaByDeal caches deal_bid_meta rows
// (null = none yet); _bidMetaLoaded marks deals whose meta fetch completed so
// the rail can fail-soft (meta:null) before it lands.
const _strategyRowByDeal = new Map();
const _bidMetaByDeal = new Map();
const _bidMetaLoaded = new Set();
// S3-P2-a (2026-07-23): bid-of-record snapshots per deal, NEWEST FIRST
// (api.listBidSnapshots order). Fetched fail-soft on detail entry (hydrate)
// or lazily on Package-tab entry; the submit handler prepends the inserted
// row so badge/history/header chip update without a refetch.
const _bidSnapshotsByDeal = new Map();
const _bidSnapshotsLoaded = new Set();
let _cmpSiteA = null;
let _cmpSiteB = null;
let detailTab = 'overview'; // overview | sites | dos | financials | sensitivity | compare | strategy | package | artifacts
// S1 (2026-07-22): drilled-in site on the Sites tab (null = card grid).
let selectedSiteId = null;
let dealSearch = '';
let customerFilter = ''; // empty = all

/** DOS stage definitions — GXO Deal Operating System 6-stage framework.
 *  S2 (2026-07-22): SINGLE in-code definition now lives in
 *  tools/deal-manager/calc.js (this was one of two drifting copies);
 *  canonical stage names still load from public.stages at runtime. */
const DOS_STAGES = msaCalc.DOS_STAGES;

/** DOS templates per stage — from v2 38 templates */
const DOS_TEMPLATES = {
  1: [
    { id: 't1-1', name: 'Credit Check', status: 'complete', required: true },
    { id: 't1-2', name: 'NDA Execution', status: 'complete', required: true },
    { id: 't1-3', name: 'SCAN Document', status: 'complete', required: true },
    { id: 't1-4', name: 'Opportunity Qualification', status: 'complete', required: true },
    { id: 't1-5', name: 'Initial Data Request', status: 'complete', required: false },
  ],
  2: [
    { id: 't2-1', name: 'Solution Lead Assignment', status: 'complete', required: true },
    { id: 't2-2', name: 'Qualification Meeting', status: 'complete', required: true },
    { id: 't2-3', name: 'Site Visit Scheduling', status: 'in-progress', required: true },
    { id: 't2-4', name: 'Data Collection Package', status: 'in-progress', required: true },
    { id: 't2-5', name: 'Preliminary Scope Document', status: 'pending', required: false },
    { id: 't2-6', name: 'Competitive Intelligence', status: 'pending', required: false },
  ],
  3: [
    { id: 't3-1', name: 'Kick-Off Meeting', status: 'complete', required: true },
    { id: 't3-2', name: 'Data Analysis & Validation', status: 'in-progress', required: true },
    { id: 't3-3', name: 'Engineering Workbook', status: 'in-progress', required: true },
    { id: 't3-4', name: 'Cost Model Build', status: 'pending', required: true },
    { id: 't3-5', name: 'Warehouse Sizing / Layout', status: 'pending', required: true },
    { id: 't3-6', name: 'Labor Standards (MOST)', status: 'pending', required: true },
    { id: 't3-7', name: 'Technology Assessment', status: 'pending', required: true },
    { id: 't3-8', name: 'Transportation Analysis', status: 'pending', required: false },
    { id: 't3-9', name: 'Automation Feasibility', status: 'pending', required: false },
    { id: 't3-10', name: 'Risk Assessment', status: 'pending', required: true },
    { id: 't3-11', name: 'Start-Up Plan', status: 'pending', required: false },
    { id: 't3-12', name: 'Org Chart & Staffing Plan', status: 'pending', required: true },
    { id: 't3-13', name: 'IT/WMS Requirements', status: 'pending', required: true },
    { id: 't3-14', name: 'SCC Mapping', status: 'pending', required: false },
    { id: 't3-15', name: 'Site Assessment Checklist', status: 'complete', required: true },
  ],
  4: [
    { id: 't4-1', name: 'Operations Review Deck', status: 'pending', required: true },
    { id: 't4-2', name: 'Pricing Presentation', status: 'pending', required: true },
    { id: 't4-3', name: 'P&L Review', status: 'pending', required: true },
    { id: 't4-4', name: 'Peer Review Sign-off', status: 'pending', required: true },
  ],
  5: [
    { id: 't5-1', name: 'ELT Approval Package', status: 'pending', required: true },
    { id: 't5-2', name: 'Customer Presentation', status: 'pending', required: true },
    { id: 't5-3', name: 'Negotiation Strategy', status: 'pending', required: true },
    { id: 't5-4', name: 'Final Pricing', status: 'pending', required: true },
  ],
  6: [
    { id: 't6-1', name: 'Legal Review', status: 'pending', required: true },
    { id: 't6-2', name: 'Implementation Plan (IPS)', status: 'pending', required: true },
    { id: 't6-3', name: 'Joint Project Schedule (JPS)', status: 'pending', required: true },
    { id: 't6-4', name: 'Letter of Intent (LOI)', status: 'pending', required: true },
    { id: 't6-5', name: 'PAF Submission', status: 'pending', required: true },
    { id: 't6-6', name: 'Certificate of Delivery', status: 'pending', required: true },
  ],
};

/**
 * Live deals from deal_deals (real DB rows) get spliced into this list at
 * mount via loadRealDealsAndMerge(). Hardcoded demo deals retired 2026-04-27
 * — `+ New Opportunity` now persists to deal_deals via api.createDeal().
 */
const DEALS = [];

export function mount(el) {
  rootEl = el;
  viewMode = 'pipeline';
  selectedDeal = null;
  detailTab = 'overview';
  render();
  bindDelegatedEvents();

  // Pull live activity templates from stage_element_templates. Falls back to
  // the hardcoded DOS_TEMPLATES if the fetch fails (e.g., offline).
  loadLiveTemplates();

  // 2026-04-27: load real deals from deal_deals + cost_model_projects join.
  // Real deals get merged ahead of the hardcoded DEALS demo set so the user
  // sees their live work first. Deal detail (artifacts / financials / open-cm
  // routing) branches on `selectedDeal.isReal`.
  loadRealDealsAndMerge();
}

const _realDealIds = new Set();
async function loadRealDealsAndMerge() {
  try {
    const live = await api.listRealDeals();
    if (!Array.isArray(live) || live.length === 0) return;
    // Idempotent: drop any previously merged real deals before merging again
    if (_realDealIds.size > 0) {
      for (let i = DEALS.length - 1; i >= 0; i--) {
        if (_realDealIds.has(DEALS[i].id)) DEALS.splice(i, 1);
      }
      _realDealIds.clear();
    }
    // 2026-04-27: invalidate per-deal artifacts cache so the freshly loaded
    // models (could be different than last render) get picked up on next read.
    _artifactsByDeal.clear();
    // Splice real deals at the top
    DEALS.unshift(...live);
    for (const d of live) _realDealIds.add(d.id);
    // 2026-12-09 (PULSE): "#deals?deal=<id>" opens that deal's detail once
    // real deals are loaded — PULSE's deals-in-flight rows link here.
    const linked = readDealFromUrl();
    if (linked && viewMode !== 'detail') {
      const d = DEALS.find(x => String(x.id) === String(linked));
      if (d) {
        selectedDeal = d; viewMode = 'detail'; detailTab = 'overview'; selectedSiteId = null;
        setDealContext({ id: d.id, name: d.name, customer: d.client });
        render();
        _hydrateDealDetail(d.id);
        return;
      }
    }
    // Re-render if visible
    if (viewMode === 'detail' && selectedDeal) {
      const refreshed = DEALS.find(x => x.id === selectedDeal.id);
      if (refreshed) selectedDeal = refreshed;
      renderDetailContent();
    } else {
      render();
    }
  } catch (err) {
    console.warn('[deal-mgmt] loadRealDealsAndMerge failed', err);
  }
}

async function loadLiveTemplates() {
  try {
    const live = await api.fetchActivityTemplates();
    if (!live || !Object.keys(live).length) return;
    // Preserve any progress already made in the hardcoded DOS_TEMPLATES —
    // if a user checked off something during the session we don't want to
    // clobber it. Match by trimmed name.
    const nameMap = new Map();
    for (const [stage, tpls] of Object.entries(DOS_TEMPLATES)) {
      for (const t of tpls) {
        nameMap.set(`${stage}|${(t.name || '').trim().toLowerCase()}`, t.status);
      }
    }
    for (const stageNum of Object.keys(live)) {
      for (const t of live[stageNum]) {
        const key = `${stageNum}|${(t.name || '').trim().toLowerCase()}`;
        t.status = nameMap.get(key) || 'pending';
      }
    }
    // Overwrite in place so existing references pick up new data.
    for (const k of Object.keys(DOS_TEMPLATES)) delete DOS_TEMPLATES[k];
    Object.assign(DOS_TEMPLATES, live);
    // Re-render if we're currently showing DOS data.
    if (viewMode === 'detail' && detailTab === 'dos') renderDetailContent();
    else if (viewMode !== 'detail') render();
  } catch (err) {
    console.warn('[deal-mgmt] live template load failed', err);
  }
}

// ============================================================
// NEW OPPORTUNITY MODAL
// ============================================================

function openNewOppModal() {
  if (!rootEl) return;
  // Remove any existing modal
  rootEl.querySelector('#dm-new-opp-modal')?.remove();

  const modal = document.createElement('div');
  modal.id = 'dm-new-opp-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:1000;';
  modal.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:24px;width:480px;max-width:90vw;box-shadow:0 8px 32px rgba(0,0,0,0.2);">
      <div style="font-size:16px;font-weight:700;margin-bottom:4px;">New Opportunity</div>
      <div style="font-size:12px;color:var(--ies-gray-400);margin-bottom:20px;">Start tracking a new deal in the pipeline.</div>

      <div style="display:flex;flex-direction:column;gap:14px;">
        <div>
          <label class="dm-label">Deal Name *</label>
          <input id="opp-name" class="hub-input u-full" placeholder="e.g., Acme Midwest Expansion">
        </div>
        <div>
          <label class="dm-label">Client *</label>
          <input id="opp-client" class="hub-input u-full" placeholder="e.g., Acme Corp">
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <label class="dm-label">Initial Stage</label>
            <select id="opp-stage" class="hub-select u-full">
              ${DOS_STAGES.map(s => `<option value="${s.id}"${s.id === 1 ? ' selected' : ''}>${s.id}. ${s.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="dm-label">Owner</label>
            <input id="opp-owner" class="hub-input u-full" placeholder="Your name">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <label class="dm-label">Est. Annual Revenue ($M)</label>
            <input id="opp-revenue" class="hub-input u-full" type="number" step="0.1" placeholder="e.g., 12.5">
          </div>
          <div>
            <label class="dm-label">Target Margin (%)</label>
            <input id="opp-margin" class="hub-input u-full" type="number" step="0.1" placeholder="e.g., 11">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
          <div>
            <label class="dm-label">Contract Term (yrs)</label>
            <input id="opp-term" class="hub-input u-full" type="number" step="1" placeholder="5" value="5">
          </div>
          <div>
            <label class="dm-label">Site Count</label>
            <input id="opp-sites" class="hub-input u-full" type="number" step="1" placeholder="1" value="1">
          </div>
          <div>
            <label class="dm-label">Target Go-Live</label>
            <input id="opp-golive" class="hub-input u-full" type="date">
          </div>
        </div>
        <div>
          <label class="dm-label">Industry / Vertical</label>
          <select id="opp-vertical" class="hub-select u-full">
            <option value="">— Select —</option>
            <option value="Retail">Retail</option>
            <option value="E-commerce">E-commerce</option>
            <option value="Omnichannel Retail">Omnichannel Retail</option>
            <option value="Food & Beverage">Food &amp; Beverage</option>
            <option value="Industrial">Industrial</option>
            <option value="Pharmaceutical">Pharmaceutical</option>
            <option value="Automotive">Automotive</option>
            <option value="Consumer Goods">Consumer Goods</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:20px;">
        <button id="opp-cancel" class="hub-btn hub-btn-sm hub-btn-secondary">Cancel</button>
        <button id="opp-create" class="hub-btn hub-btn-sm hub-btn-primary">Create Deal</button>
      </div>
    </div>
  `;
  rootEl.appendChild(modal);

  const close = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelector('#opp-cancel')?.addEventListener('click', close);
  modal.querySelector('#opp-create')?.addEventListener('click', async () => {
    const name   = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-name')).value.trim();
    const client = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-client')).value.trim();
    if (!name || !client) {
      showToast('Deal name and client are required.', 'error');
      return;
    }
    const owner = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-owner')).value.trim() || null;
    const createBtn = /** @type {HTMLButtonElement} */ (modal.querySelector('#opp-create'));
    if (createBtn) { createBtn.disabled = true; createBtn.textContent = 'Creating...'; }
    try {
      const stageVal     = /** @type {HTMLSelectElement} */ (modal.querySelector('#opp-stage')).value;
      const revenueVal   = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-revenue')).value;
      const marginVal    = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-margin')).value;
      const termVal      = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-term'))?.value;
      const sitesVal     = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-sites'))?.value;
      const goliveVal    = /** @type {HTMLInputElement} */ (modal.querySelector('#opp-golive'))?.value;
      const verticalVal  = /** @type {HTMLSelectElement} */ (modal.querySelector('#opp-vertical'))?.value;
      const inserted = await api.createDeal({
        deal_name: name,
        client_name: client,
        deal_owner: owner,
        current_stage_id: stageVal ? Number(stageVal) : null,
        est_annual_revenue: revenueVal,
        target_margin_pct: marginVal,
        contract_term_years: termVal,
        site_count: sitesVal,
        target_go_live: goliveVal || null,
        industry_vertical: verticalVal || null,
      });
      close();
      // Refresh real deals so the new row appears + select it for the user.
      await loadRealDealsAndMerge();
      const created = DEALS.find(x => x.id === inserted?.id);
      if (created) {
        selectedDeal = created;
        viewMode = 'detail';
        detailTab = 'overview';
        render();
        _hydrateDealDetail(created.id);
      } else {
        render();
      }
    } catch (err) {
      if (createBtn) { createBtn.disabled = false; createBtn.textContent = 'Create Deal'; }
      showToast('Failed to create deal: ' + (err?.message || err), 'error');
    }
  });

  // Focus first field
  modal.querySelector('#opp-name')?.focus();
}

export function unmount() { rootEl = null;  }

// ============================================================
// EVENT DELEGATION
// ============================================================

function bindDelegatedEvents() {
  if (!rootEl) return;

  rootEl.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);

    // P2pre F1 — grade ⓘ popover. Toggle on the affordance; any other click
    // outside the open popover dismisses it (fall through to the branches).
    const gradePop = rootEl?.querySelector('#dm-grade-pop');
    if (target.closest('[data-action="toggle-grade-info"]')) {
      if (gradePop) gradePop.style.display = gradePop.style.display === 'none' ? 'block' : 'none';
      return;
    }
    if (gradePop && gradePop.style.display !== 'none' && !target.closest('#dm-grade-pop')) {
      gradePop.style.display = 'none';
    }

    // View toggle
    const viewBtn = target.closest('[data-view]');
    if (viewBtn) { viewMode = /** @type {HTMLElement} */ (viewBtn).dataset.view; selectedDeal = null; render(); return; }

    // Clear filters
    if (target.closest('[data-action="clear-filters"]')) {
      dealSearch = '';
      customerFilter = '';
      render();
      return;
    }

    // Customer row click -> filter to that customer and switch to list view
    const custRow = target.closest('[data-customer]');
    if (custRow) {
      customerFilter = /** @type {HTMLElement} */ (custRow).dataset.customer;
      viewMode = 'list';
      render();
      return;
    }

    // Deal card click -> detail view
    const deal = target.closest('[data-deal]');
    if (deal) {
      const id = /** @type {HTMLElement} */ (deal).dataset.deal;
      selectedDeal = DEALS.find(d => d.id === id) || null;
      if (selectedDeal) {
        viewMode = 'detail';
        detailTab = 'overview';
        selectedSiteId = null; // S1: site drill-in is per-deal
        // UX-1 D2 (2026-07-03): entering a deal's workspace binds the hub-wide
        // deal context — tools launched from here mount pre-bound to this deal.
        setDealContext({ id: selectedDeal.id, name: selectedDeal.name, customer: selectedDeal.client });
        render();
        // Async hydrate for real deals (strategy + artifacts + DOS status).
        _hydrateDealDetail(selectedDeal.id);
      }
      return;
    }

    // Back button
    if (target.closest('[data-action="back"]')) { viewMode = 'pipeline'; selectedDeal = null; selectedSiteId = null; render(); return; }

    // S1 — site drill-in / drill-out on the Sites tab.
    const openSite = target.closest('[data-open-site]');
    if (openSite) {
      selectedSiteId = /** @type {HTMLElement} */ (openSite).dataset.openSite || null;
      renderDetailContent();
      return;
    }
    if (target.closest('[data-action="site-back"]')) { selectedSiteId = null; renderDetailContent(); return; }

    // S1 — edit-site modal.
    const editSite = target.closest('[data-action="edit-site"]');
    if (editSite) {
      const sid = editSite.getAttribute('data-site-id');
      const site = selectedDeal && (selectedDeal.sites || []).find(s => String(s.id) === String(sid));
      if (selectedDeal && site) openSiteModal(selectedDeal.id, site);
      return;
    }

    // S1 — attach a deal-level design to the open site.
    const attachDesign = target.closest('[data-action="attach-design"]');
    if (attachDesign) {
      const tool = attachDesign.getAttribute('data-tool');
      const designId = attachDesign.getAttribute('data-design-id');
      const sid = attachDesign.getAttribute('data-site-id');
      const d = selectedDeal;
      if (!d || !tool || !designId || !sid) return;
      (async () => {
        try {
          await api.assignDesignToSite(tool, designId, sid);
          const ds = _designScenariosByDeal.get(d.id);
          const row = ds && (ds[tool] || []).find(r => String(r.id) === String(designId));
          if (row) row.site_id = sid;
          renderDetailContent();
          showToast('Design attached to site', 'success');
        } catch (err) {
          console.error('[deal-mgmt] attach-design failed', err);
          showToast('Attach failed: ' + (err.message || err), 'error');
        }
      })();
      return;
    }

    // Detail tabs. Tab bar is rendered once in renderDetail() and never
    // re-rendered on click (only the content pane is), so we have to toggle
    // the `active` class on the tab buttons directly. Without this, the
    // clicked tab's text switches but the blue pill stays on "Overview".
    const dtab = target.closest('[data-detail-tab]');
    if (dtab) {
      detailTab = /** @type {HTMLElement} */ (dtab).dataset.detailTab;
      rootEl?.querySelectorAll('[data-detail-tab]').forEach(btn => {
        btn.classList.toggle('active', /** @type {HTMLElement} */ (btn).dataset.detailTab === detailTab);
      });
      renderDetailContent();
      return;
    }

    // DOS element toggle
    const dosEl = target.closest('[data-dos-toggle]');
    if (dosEl) {
      const elemId = /** @type {HTMLElement} */ (dosEl).dataset.dosToggle;
      toggleDosElement(elemId);
      return;
    }

    // New Opportunity button
    if (target.closest('[data-action="new-opp"]')) {
      openNewOppModal();
      return;
    }

    // Open in design tool
    if (target.closest('[data-action="open-cost-model"]')) { window.location.hash = 'designtools/cost-model'; return; }

    // Smart cost-model actions (real deals only — wired by renderCostModelButton/renderCostBreakdownCard)
    const openCmId = target.closest('[data-action="open-cost-model-id"]');
    if (openCmId) {
      const mid = /** @type {HTMLElement} */ (openCmId).dataset.modelId;
      if (mid) openCostModelById(mid);
      return;
    }
    const chooseCm = target.closest('[data-action="choose-cost-model"]');
    if (chooseCm) {
      const did = /** @type {HTMLElement} */ (chooseCm).dataset.dealId;
      if (did) openCostModelChooser(did);
      return;
    }
    const createCm = target.closest('[data-action="create-cost-model"]');
    if (createCm) {
      const did = /** @type {HTMLElement} */ (createCm).dataset.dealId;
      // S1: a site card / site page passes its site so the save lands there.
      if (did) createCostModelForDeal(did, createCm.getAttribute('data-site-id') || null);
      return;
    }

    // UX-1 D1 phase 1 (2026-07-03): generalized 0/1/N tool launch from the
    // workflow rail — re-assert the deal context, then route. The tool's
    // landing (D2-wired) shows the binding chip and sorts this deal first.
    const launchTool = target.closest('[data-action="launch-tool"]');
    if (launchTool) {
      if (selectedDeal) {
        // S1: launches from a Site page bind deal + site; deal-level launches
        // (no data-site-id) explicitly clear any prior site binding.
        const sid = launchTool.getAttribute('data-site-id') || null;
        const site = sid ? (selectedDeal.sites || []).find(s => String(s.id) === String(sid)) : null;
        setDealContext({ id: selectedDeal.id, name: selectedDeal.name, customer: selectedDeal.client, siteId: sid, siteName: site ? site.name : null });
      }
      const route = launchTool.getAttribute('data-tool-route');
      if (route) window.location.hash = route;
      return;
    }

    // UX-1 D1p2-A: terminal lifecycle dialog.
    const outcomeBtn = target.closest('[data-action="deal-outcome"]');
    if (outcomeBtn) {
      _openOutcomeDialog(outcomeBtn.getAttribute('data-outcome') || 'won');
      return;
    }

    // S1 (2026-07-22): ★-in-bid is PER SITE — authority is
    // deal_sites.in_bid_model_id (api.setModelInBid does one UPDATE there;
    // the legacy mirror column was retired in C4).
    const bidBtn = target.closest('[data-action="mark-in-bid"]');
    if (bidBtn) {
      const modelId = bidBtn.getAttribute('data-model-id');
      const d = selectedDeal;
      if (!d || !modelId) return;
      (async () => {
        try {
          await api.setModelInBid(d.id, modelId);
          // Local state sync: the model's site takes this ★; flags follow.
          const t = (d.models || []).find(m => String(m.id) === String(modelId));
          const site = t && t.site_id ? (d.sites || []).find(s => String(s.id) === String(t.site_id)) : null;
          if (site) {
            site.inBidModelId = t.id;
            if (t.facility_sqft) site.sqft = Number(t.facility_sqft) || site.sqft;
          }
          // MSA rows (Financials tab) read inBid per scenario: sync the site group.
          const msaRows = _msaSitesByDeal.get(d.id) || [];
          const groupIds = new Set((d.models || []).filter(m => site && String(m.site_id || '') === String(site.id)).map(m => String(m.id)));
          msaRows.forEach(r => { if (groupIds.has(String(r.costModelId))) r.inBid = String(r.costModelId) === String(modelId); });
          _recomputeDealRollup(d);
          showToast('Marked ★ in bid — site and deal roll-ups now read this scenario.', 'success');
          renderDetail();
        } catch (err) {
          console.error('[deal-mgmt] mark-in-bid failed', err);
          showToast('Could not mark in bid: ' + err.message, 'error');
        }
      })();
      return;
    }
    // S1 (2026-07-22): + Add Site creates a SITE RECORD (pre-S1 this routed
    // to createCostModelForDeal because no Site entity existed).
    const addSite = target.closest('[data-action="add-site-to-deal"]');
    if (addSite) {
      const did = /** @type {HTMLElement} */ (addSite).dataset.dealId;
      if (did) openSiteModal(did, null);
      return;
    }

    // S3-P1 — Package tab: manual review toggle (deal_bid_meta.manual_checks).
    const chk = target.closest('[data-action="toggle-manual-check"]');
    if (chk) {
      const key = chk.getAttribute('data-check-key');
      const d = selectedDeal;
      if (!d || !key) return;
      const checks = { ...((_bidMetaByDeal.get(d.id) || {}).manual_checks || {}) };
      checks[key] = checks[key] !== true;
      _saveBidMetaField({ manualChecks: checks });
      return;
    }

    // P2-a (2026-07-23) — Package tab: explicit "Mark as submitted". Only
    // rendered enabled at manifest 100%; the handler re-checks the gate,
    // confirms (danger), then stamps the immutable bid-of-record snapshot.
    if (target.closest('[data-action="submit-bid"]')) {
      _onSubmitBid();
      return;
    }

    // P2-b (2026-07-23) — Package tab: "Generate binder" (customer/ELT print
    // popup + fail-soft provenance artifact). Always enabled — the pure
    // module handles the DRAFT watermark below manifest 100%.
    const gb = target.closest('[data-action="generate-binder"]');
    if (gb) {
      _openBinderDoc(/** @type {HTMLElement} */ (gb).dataset.variant || 'customer');
      return;
    }

    // Stage auto-advance
    if (target.closest('[data-action="advance-stage"]')) {
      if (selectedDeal && selectedDeal.stage < 6) {
        const prevStage = selectedDeal.stage;
        const prevDays = selectedDeal.daysInStage;
        selectedDeal.stage += 1;
        selectedDeal.daysInStage = 0;
        renderDetail();
        // UX0-3: persist for real deals (optimistic, rollback on failure) —
        // was memory-only, so the pipeline position vanished on reload.
        if (_isRealDealId(selectedDeal.id)) {
          const deal = selectedDeal;
          api.advanceDealStage(deal.id, deal.stage).then(() => {
            bus.emit('toast:show', { message: `Advanced to Stage ${deal.stage}: ${DOS_STAGES.find(s => s.id === deal.stage)?.name || ''}`, level: 'success' });
          }).catch(err => {
            deal.stage = prevStage;
            deal.daysInStage = prevDays;
            if (selectedDeal === deal) renderDetail();
            bus.emit('toast:show', { message: 'Stage advance failed: ' + (err.message || err), level: 'error' });
          });
        } else {
          bus.emit('toast:show', { message: `Advanced to Stage ${selectedDeal.stage}: ${DOS_STAGES.find(s => s.id === selectedDeal.stage)?.name || ''}`, level: 'success' });
        }
      }
      return;
    }

    // Add artifact modal
    if (target.closest('[data-action="add-artifact"]')) {
      openAddArtifactModal();
      return;
    }
    // Open artifact
    const openArt = target.closest('[data-artifact-open]');
    if (openArt) {
      const route = /** @type {HTMLElement} */ (openArt).dataset.artifactOpen;
      if (route) window.location.hash = route;
      return;
    }
    // Unlink artifact
    const unlinkArt = target.closest('[data-artifact-unlink]');
    if (unlinkArt) {
      const artId = /** @type {HTMLElement} */ (unlinkArt).dataset.artifactUnlink;
      if (selectedDeal) {
        const list = getArtifacts(selectedDeal.id);
        const idx = list.findIndex(a => String(a.id) === String(artId));
        if (idx >= 0) {
          const removed = list[idx];
          list.splice(idx, 1);
          renderDetailContent();
          // Persist for real deals; local-only for demo. Restore on failure.
          if (_isRealDealId(selectedDeal.id) && typeof removed.id === 'number') {
            api.deleteArtifact(removed.id).then(() => {
              bus.emit('toast:show', { message: 'Artifact unlinked', level: 'success' });
            }).catch(err => {
              list.splice(idx, 0, removed);
              renderDetailContent();
              bus.emit('toast:show', { message: 'Unlink failed: ' + (err.message || err), level: 'error' });
            });
          } else {
            bus.emit('toast:show', { message: 'Artifact unlinked', level: 'success' });
          }
        }
      }
      return;
    }

    // Strategy list add
    const addBtn = target.closest('[data-strategy-add]');
    if (addBtn) {
      const key = /** @type {HTMLElement} */ (addBtn).dataset.strategyAdd;
      if (selectedDeal) {
        const s = getStrategy(selectedDeal.id);
        if (Array.isArray(s[key])) {
          s[key].push('');
          renderDetailContent();
          _scheduleStrategySave(selectedDeal.id);
        }
      }
      return;
    }
  });

  // Strategy inputs — debounced upsert via _scheduleStrategySave
  // UX-1 D1p2-C: Compare tab slot selects.
  // P2pre F1 — Esc closes the grade ⓘ popover (focus stays inside rootEl
  // after the toggle click, so the delegated keydown sees it).
  rootEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const pop = rootEl?.querySelector('#dm-grade-pop');
    if (pop && pop.style.display !== 'none') pop.style.display = 'none';
  });

  rootEl.addEventListener('change', (e) => {
    // S1 — Unassigned bucket: attach a model to a site.
    const assignSel = /** @type {HTMLElement} */ (e.target).closest?.('[data-assign-model]');
    if (assignSel) {
      const modelId = assignSel.getAttribute('data-assign-model');
      const siteId = /** @type {HTMLSelectElement} */ (assignSel).value;
      const d = selectedDeal;
      if (!d || !modelId || !siteId) return;
      (async () => {
        try {
          await api.assignModelToSite(modelId, siteId);
          const m = (d.models || []).find(x => String(x.id) === String(modelId));
          if (m) m.site_id = siteId;
          const site = (d.sites || []).find(s => String(s.id) === String(siteId));
          if (site) site.modelCount = (d.models || []).filter(x => String(x.site_id || '') === String(site.id)).length;
          _recomputeDealRollup(d);
          renderDetail();
          showToast('Model assigned to ' + (site ? site.name : 'site'), 'success');
        } catch (err) {
          console.error('[deal-mgmt] assign-model failed', err);
          showToast('Assign failed: ' + (err.message || err), 'error');
        }
      })();
      return;
    }
    // S3-P1 — Package tab: submission due (date input) + exec summary
    // (textarea 'change' fires on blur). Optimistic save via _saveBidMetaField.
    const due = /** @type {HTMLElement} */ (e.target).closest?.('[data-bid-due]');
    if (due) {
      _saveBidMetaField({ submissionDue: /** @type {HTMLInputElement} */ (due).value || null });
      return;
    }
    const execTa = /** @type {HTMLElement} */ (e.target).closest?.('[data-bid-exec]');
    if (execTa) {
      _saveBidMetaField({ execSummary: /** @type {HTMLTextAreaElement} */ (execTa).value });
      return;
    }
    const sel = /** @type {HTMLElement} */ (e.target).closest?.('[data-cmp-slot]');
    if (!sel) return;
    const slot = sel.getAttribute('data-cmp-slot');
    if (slot === 'a') _cmpSiteA = /** @type {HTMLSelectElement} */ (sel).value;
    else _cmpSiteB = /** @type {HTMLSelectElement} */ (sel).value;
    renderDetailContent();
  });

  rootEl.addEventListener('input', (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (!selectedDeal) return;
    let edited = false;
    if (t.matches('[data-strategy-field]')) {
      const s = getStrategy(selectedDeal.id);
      s[t.dataset.strategyField] = /** @type {HTMLInputElement} */ (t).value;
      edited = true;
    } else if (t.matches('[data-strategy-list]')) {
      const s = getStrategy(selectedDeal.id);
      const list = s[t.dataset.strategyList];
      const idx = parseInt(t.dataset.strategyIdx, 10);
      if (Array.isArray(list) && !isNaN(idx)) {
        list[idx] = /** @type {HTMLInputElement} */ (t).value;
        edited = true;
      }
    }
    if (edited) _scheduleStrategySave(selectedDeal.id);
  });
}

/** Simple modal for linking a new artifact to the current deal. */
function openAddArtifactModal() {
  if (!selectedDeal) return;
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:9990;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:12px;padding:20px;width:440px;max-width:92vw;box-shadow:0 20px 60px rgba(0,0,0,.3);">
      <div style="font-size:15px;font-weight:800;margin-bottom:12px;">Link artifact to ${escapeAttr(selectedDeal.name)}</div>
      <label style="display:block;font-size:12px;font-weight:700;color:var(--ies-gray-500);margin-bottom:4px;">Type</label>
      <select id="art-kind" style="width:100%;padding:6px 10px;border:1px solid var(--ies-gray-300);border-radius:6px;font-size:13px;margin-bottom:10px;background:#fff;">
        ${Object.entries(ARTIFACT_KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
      </select>
      <label style="display:block;font-size:12px;font-weight:700;color:var(--ies-gray-500);margin-bottom:4px;">Name</label>
      <input type="text" id="art-name" placeholder="e.g. Wayfair Midwest base case" style="width:100%;padding:6px 10px;border:1px solid var(--ies-gray-300);border-radius:6px;font-size:13px;margin-bottom:10px;"/>
      <label style="display:block;font-size:12px;font-weight:700;color:var(--ies-gray-500);margin-bottom:4px;">Reference (e.g. cm:7)</label>
      <input type="text" id="art-ref" placeholder="cm:7 · wsc:11 · cog:4 · fleet:3" style="width:100%;padding:6px 10px;border:1px solid var(--ies-gray-300);border-radius:6px;font-size:13px;margin-bottom:14px;font-family:monospace;"/>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="hub-btn hub-btn-sm hub-btn-secondary" id="art-cancel">Cancel</button>
        <button class="hub-btn hub-btn-sm hub-btn-primary" id="art-save">Link</button>
      </div>
    </div>
  `;
  overlay.dataset.hubOverlay = '1'; // P3-4: swept by the router on navigation (orphaned-overlay class)
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#art-cancel').addEventListener('click', close);
  overlay.querySelector('#art-save').addEventListener('click', async () => {
    const kind = overlay.querySelector('#art-kind').value;
    const name = overlay.querySelector('#art-name').value.trim();
    const ref = overlay.querySelector('#art-ref').value.trim();
    if (!name) { bus.emit('toast:show', { message: 'Name is required', level: 'error' }); return; }
    const list = getArtifacts(selectedDeal.id);
    if (_isRealDealId(selectedDeal.id)) {
      // Real deal — persist to Supabase. Local cache updates on success.
      try {
        const row = await api.createArtifact(selectedDeal.id, { kind, name, ref, model_id: null });
        list.push({
          id: row.id, kind: row.kind, name: row.name, ref: row.ref || '',
          updated: row.updated_at ? String(row.updated_at).slice(0, 10) : new Date().toISOString().slice(0, 10),
        });
      } catch (err) {
        bus.emit('toast:show', { message: 'Save failed: ' + (err.message || err), level: 'error' });
        return;
      }
    } else {
      // Demo deal — local-only.
      list.push({ id: 'a' + Date.now().toString(36), kind, name, ref, updated: new Date().toISOString().slice(0, 10) });
    }
    close();
    renderDetailContent();
    bus.emit('toast:show', { message: `${ARTIFACT_KINDS[kind]?.label || kind} linked`, level: 'success' });
  });
  overlay.querySelector('#art-name').focus();
}

function toggleDosElement(elemId) {
  // Per-deal status overlay — does NOT mutate the global DOS_TEMPLATES catalog.
  // Cycle: pending -> in-progress -> complete -> in-progress (matches old
  // behavior where the catalog default was the seed).
  if (!selectedDeal) return;
  // Locate template by id to confirm it exists (defensive — stale clicks etc.)
  let found = null;
  for (const stageTemplates of Object.values(DOS_TEMPLATES)) {
    const tpl = stageTemplates.find(t => t.id === elemId);
    if (tpl) { found = tpl; break; }
  }
  if (!found) return;
  const dealId = selectedDeal.id;
  const overlay = _dosOverlay(dealId);
  const current = overlay.has(elemId) ? overlay.get(elemId) : (found.status || 'pending');
  let next;
  if (current === 'complete')          next = 'in-progress';
  else if (current === 'in-progress')  next = 'complete';
  else                                 next = 'in-progress';
  overlay.set(elemId, next);
  renderDetailContent();
  // Persist for real deals; demo deals stay in-memory.
  if (_isRealDealId(dealId)) {
    api.setDosElementStatus(dealId, elemId, next).catch(err => {
      // Roll back overlay on persist failure to keep UI honest with DB.
      overlay.set(elemId, current);
      renderDetailContent();
      bus.emit('toast:show', { message: 'DOS save failed: ' + (err.message || err), level: 'error' });
    });
  }
}

// ============================================================
// RENDER
// ============================================================

function render() {
  if (!rootEl) return;

  if (viewMode === 'detail' && selectedDeal) { renderDetail(); return; }

  const totalRevenue = DEALS.reduce((s, d) => s + d.revenue, 0);
  const marginRows = DEALS.filter(d => d.margin > 0);
  const avgMargin = marginRows.length ? (marginRows.reduce((s, d) => s + d.margin, 0) / marginRows.length) : 0;
  const totalSites = DEALS.reduce((s, d) => s + (Array.isArray(d.sites) ? d.sites.length : d.sites), 0);

  // Distinct customers for the filter dropdown.
  const customers = Array.from(new Set(DEALS.map(d => d.client))).sort();

  rootEl.innerHTML = `
    <div class="hub-content-inner" style="padding:24px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:12px;">
        <h2 class="text-page">PURSUIT <span style="font-size:14px;font-weight:600;color:var(--ies-gray-500);letter-spacing:0;margin-left:6px;">Deal management</span></h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="hub-btn hub-btn-sm ${viewMode === 'pipeline' ? '' : 'hub-btn-secondary'}" data-view="pipeline">Pipeline</button>
          <button class="hub-btn hub-btn-sm ${viewMode === 'list' ? '' : 'hub-btn-secondary'}" data-view="list">List</button>
          <button class="hub-btn hub-btn-sm ${viewMode === 'customers' ? '' : 'hub-btn-secondary'}" data-view="customers">Customers</button>
          <button class="hub-btn hub-btn-sm ${viewMode === 'hours' ? '' : 'hub-btn-secondary'}" data-view="hours">My Hours</button>
          <button class="hub-btn hub-btn-sm hub-btn-primary" data-action="new-opp" style="margin-left:8px;">+ New Opportunity</button>
        </div>
      </div>

      <!-- Search + Customer filter (hidden on customers/hours views) -->
      ${(viewMode === 'pipeline' || viewMode === 'list') ? `
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap;">
        <div style="position:relative;flex:1;min-width:240px;max-width:380px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ies-gray-400)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);pointer-events:none;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input class="hub-input" type="text" id="dm-search" placeholder="Search deals by name, customer, or owner…" value="${escapeAttr(dealSearch)}"
            style="padding-left:38px;"/>
        </div>
        <select class="hub-select" id="dm-customer-filter" style="width:auto;min-width:180px;">
          <option value="">All Customers</option>
          ${customers.map(c => `<option value="${escapeAttr(c)}" ${c === customerFilter ? 'selected' : ''}>${escapeAttr(c)}</option>`).join('')}
        </select>
        ${(dealSearch || customerFilter) ? `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="clear-filters">Clear filters</button>` : ''}
        <span style="font-size:11px;color:var(--ies-gray-500);margin-left:auto;">${filteredDeals().length} of ${DEALS.length} deals</span>
      </div>
      ` : ''}

      <!-- KPI Bar -->
      <div class="hub-kpi-strip" style="margin-bottom:20px;">
        ${kpi('Active Deals', DEALS.length)}
        ${kpi('Total Pipeline', '$' + (totalRevenue / 1e6).toFixed(1) + 'M')}
        ${kpi('Avg Margin', avgMargin.toFixed(1) + '%')}
        ${kpi('Total Sites', totalSites)}
      </div>

      <div id="dm-content"></div>
    </div>
  `;

  const content = rootEl.querySelector('#dm-content');
  if (viewMode === 'pipeline') renderPipeline(content);
  else if (viewMode === 'list') renderList(content);
  else if (viewMode === 'customers') renderCustomers(content);
  else if (viewMode === 'hours') renderMyHours(content);

  // Wire search + filter inputs after render.
  const searchInput = rootEl.querySelector('#dm-search');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      dealSearch = e.target.value;
      const c = rootEl.querySelector('#dm-content');
      if (viewMode === 'pipeline') renderPipeline(c);
      else if (viewMode === 'list') renderList(c);
      // Update count without full re-render.
      const counter = rootEl.querySelector('span[style*="margin-left:auto"]');
      if (counter) counter.textContent = `${filteredDeals().length} of ${DEALS.length} deals`;
    });
  }
  const filterSelect = rootEl.querySelector('#dm-customer-filter');
  if (filterSelect) {
    filterSelect.addEventListener('change', (e) => {
      customerFilter = e.target.value;
      render();
    });
  }
}

/** Apply current search + customer filter. */
function filteredDeals() {
  const q = (dealSearch || '').trim().toLowerCase();
  return DEALS.filter(d => {
    if (customerFilter && d.client !== customerFilter) return false;
    if (!q) return true;
    return (
      (d.name || '').toLowerCase().includes(q) ||
      (d.client || '').toLowerCase().includes(q) ||
      (d.owner || '').toLowerCase().includes(q)
    );
  });
}



function renderPipeline(el) {
  const visible = filteredDeals();
  el.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(${DOS_STAGES.length},1fr);gap:10px;overflow-x:auto;">
      ${DOS_STAGES.map(stage => {
        const stageDeals = visible.filter(d => d.stage === stage.id);
        const stageRevenue = stageDeals.reduce((s, d) => s + d.revenue, 0);
        return `
          <div style="min-width:180px;">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;padding-bottom:8px;border-bottom:3px solid ${stage.color};">
              <span style="font-size:12px;font-weight:800;color:${stage.color};">${stage.id}</span>
              <span style="font-size:12px;font-weight:700;flex:1;">${stage.name}</span>
              <span style="font-size:11px;font-weight:700;color:var(--ies-gray-400);">${stageDeals.length}</span>
            </div>
            <div style="font-size:10px;color:var(--ies-gray-400);margin-bottom:8px;">$${(stageRevenue / 1e6).toFixed(1)}M pipeline</div>
            ${stageDeals.map(deal => {
              const siteCount = Array.isArray(deal.sites) ? deal.sites.length : deal.sites;
              return `
              <div class="hub-card" style="padding:10px;margin-bottom:8px;cursor:pointer;border-left:3px solid ${stage.color};" data-deal="${deal.id}">
                <div style="font-size:12px;font-weight:700;margin-bottom:4px;">${escapeHtml(deal.name)}</div>
                <div style="font-size:11px;color:var(--ies-gray-400);margin-bottom:4px;">${escapeHtml(deal.client)} — ${siteCount} site${siteCount > 1 ? 's' : ''}</div>
                <div style="display:flex;justify-content:space-between;font-size:10px;">
                  <span class="u-faint">$${(deal.revenue / 1e6).toFixed(1)}M</span>
                  ${deal.margin > 0 ? `<span style="font-weight:700;color:${deal.margin >= 10 ? 'var(--c-success)' : 'var(--c-warn-strong)'};">${deal.margin}%</span>` : ''}
                  ${deal.score !== '—' ? `<span style="font-weight:800;color:${deal.score.startsWith('A') ? 'var(--c-success)' : 'var(--c-info)'};">${deal.score}</span>` : ''}
                </div>
                <div style="font-size:9px;color:var(--ies-gray-300);margin-top:4px;">${deal.daysInStage}d in stage — ${formatOwnerShort(deal.owner)}</div>
              </div>
            `}).join('') || '<div style="font-size:11px;color:var(--ies-gray-300);padding:8px;">No deals</div>'}
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderList(el) {
  const visible = filteredDeals();
  el.innerHTML = `
    <div class="hub-card" style="padding:0;overflow-x:auto;">
      <table class="u-table">
        <thead>
          <tr style="background:var(--ies-gray-50);">
            <th class="dm-th">Deal</th>
            <th class="dm-th">Client</th>
            <th class="dm-th dm-th--c">Stage</th>
            <th class="dm-th dm-th--c">Sites</th>
            <th class="dm-th dm-th--r">Revenue</th>
            <th class="dm-th dm-th--r">Margin</th>
            <th class="dm-th dm-th--c">Score</th>
            <th class="dm-th">Owner</th>
          </tr>
        </thead>
        <tbody>
          ${visible.length === 0 ? '<tr><td colspan="8" style="padding:20px;text-align:center;color:var(--ies-gray-400);font-size:13px;">No deals match the current filters.</td></tr>' : ''}
          ${visible.map(d => {
            const stage = DOS_STAGES.find(s => s.id === d.stage);
            const siteCount = Array.isArray(d.sites) ? d.sites.length : d.sites;
            return `
              <tr style="border-bottom:1px solid var(--ies-gray-100);cursor:pointer;" data-deal="${d.id}" onmouseover="this.style.background='var(--ies-gray-50)'" onmouseout="this.style.background='transparent'">
                <td style="padding:10px 12px;font-weight:600;">${escapeHtml(d.name)}</td>
                <td style="padding:10px 12px;color:var(--ies-gray-500);">${escapeHtml(d.client)}</td>
                <td style="padding:10px 12px;text-align:center;">
                  <span style="display:inline-block;padding:2px 10px;border-radius:20px;font-size:11px;font-weight:700;color:#fff;background:${stage.color};">${stage.name}</span>
                </td>
                <td style="padding:10px 12px;text-align:center;">${siteCount}</td>
                <td style="padding:10px 12px;text-align:right;font-weight:600;">$${(d.revenue / 1e6).toFixed(1)}M</td>
                <td style="padding:10px 12px;text-align:right;font-weight:700;color:${d.margin >= 10 ? 'var(--c-success)' : d.margin > 0 ? 'var(--c-warn-strong)' : 'var(--ies-gray-300)'};">${d.margin > 0 ? d.margin + '%' : '—'}</td>
                <td style="padding:10px 12px;text-align:center;font-weight:800;color:${d.score.startsWith('A') ? 'var(--c-success)' : d.score !== '—' ? 'var(--c-info)' : 'var(--ies-gray-300)'};">${d.score}</td>
                <td style="padding:10px 12px;color:var(--ies-gray-500);">${formatOwnerFull(d.owner)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================
// CUSTOMERS VIEW — customer-level rollup
// ============================================================

function renderCustomers(el) {
  const byCustomer = new Map();
  for (const d of DEALS) {
    const key = d.client || 'Unknown';
    const entry = byCustomer.get(key) || { client: key, deals: [], revenue: 0, sites: 0, hoursActual: 0, hoursForecast: 0 };
    entry.deals.push(d);
    entry.revenue += d.revenue || 0;
    entry.sites += Array.isArray(d.sites) ? d.sites.length : (d.sites || 0);
    entry.hoursActual += d.hoursActual || 0;
    entry.hoursForecast += d.hoursForecast || 0;
    byCustomer.set(key, entry);
  }
  const rows = Array.from(byCustomer.values()).sort((a, b) => b.revenue - a.revenue);
  el.innerHTML = `
    <div class="hub-card" style="padding:0;overflow-x:auto;">
      <table class="u-table">
        <thead>
          <tr style="background:var(--ies-gray-50);">
            <th class="dm-th">Customer</th>
            <th class="dm-th dm-th--c">Deals</th>
            <th class="dm-th dm-th--c">Sites</th>
            <th class="dm-th dm-th--r">Total Pipeline</th>
            <th class="dm-th">Deal Names</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr style="border-bottom:1px solid var(--ies-gray-100);cursor:pointer;" data-customer="${escapeAttr(r.client)}" onmouseover="this.style.background='var(--ies-gray-50)'" onmouseout="this.style.background='transparent'">
              <td style="padding:10px 12px;font-weight:700;">${escapeAttr(r.client)}</td>
              <td style="padding:10px 12px;text-align:center;">${r.deals.length}</td>
              <td style="padding:10px 12px;text-align:center;">${r.sites}</td>
              <td style="padding:10px 12px;text-align:right;font-weight:600;">$${(r.revenue / 1e6).toFixed(1)}M</td>
              <td style="padding:10px 12px;color:var(--ies-gray-500);font-size:11px;">${r.deals.map(d => escapeAttr(d.name)).join(' · ')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================
// MY HOURS VIEW — forecast vs actual per deal (clearly delineated)
// ============================================================

function renderMyHours(el) {
  // Synth per-deal hours if the deal objects don't carry them yet.
  // Forecast = f(stage, revenue), Actual = partial of forecast.
  const forecastFor = (d) => Math.round(((d.revenue || 0) / 1e6) * 12 + (d.stage || 1) * 8);
  const actualFor = (d) => Math.round(forecastFor(d) * (0.1 + (d.stage || 1) * 0.12));
  const rows = DEALS.map(d => ({
    id: d.id, name: d.name, client: d.client, stage: d.stage, owner: d.owner,
    forecast: d.hoursForecast != null ? d.hoursForecast : forecastFor(d),
    actual:   d.hoursActual   != null ? d.hoursActual   : actualFor(d),
  }));
  const totalForecast = rows.reduce((s, r) => s + r.forecast, 0);
  const totalActual = rows.reduce((s, r) => s + r.actual, 0);
  const pct = totalForecast > 0 ? (totalActual / totalForecast) * 100 : 0;

  // Repo-standard amber "est" pill (matches the financials est badge) — flags
  // that these hours are synthesized, not logged. See banner below.
  const estPill = '<span title="Illustrative estimate — synthesized from revenue and stage, not logged hours." style="font-size:10px;font-weight:700;color:var(--c-warn-deep);background:var(--c-warn-bg);border-radius:8px;padding:1px 6px;vertical-align:middle;margin-left:6px;">est</span>';

  el.innerHTML = `
    <div style="padding:10px 14px;margin-bottom:14px;background:var(--c-warn-bg);border-left:4px solid var(--c-warn-deep);border-radius:6px;font-size:13px;font-weight:600;color:var(--c-warn-deep);">
      Illustrative estimates — hours below are synthesized from deal revenue and stage, not logged time. Real figures will replace these once hours tracking lands.
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:16px;">
      <div class="hub-card" style="padding:14px;">
        <div style="font-size:11px;color:var(--ies-gray-500);font-weight:700;text-transform:uppercase;letter-spacing:.04em;">Forecast Hours</div>
        <div style="font-size:26px;font-weight:800;color:var(--c-info);margin-top:6px;">${totalForecast.toLocaleString()}${estPill}</div>
        <div style="font-size:11px;color:var(--ies-gray-400);margin-top:2px;">planned across ${rows.length} deal${rows.length === 1 ? '' : 's'}</div>
      </div>
      <div class="hub-card" style="padding:14px;">
        <div style="font-size:11px;color:var(--ies-gray-500);font-weight:700;text-transform:uppercase;letter-spacing:.04em;">Actual Hours</div>
        <div style="font-size:26px;font-weight:800;color:var(--c-success);margin-top:6px;">${totalActual.toLocaleString()}${estPill}</div>
        <div style="font-size:11px;color:var(--ies-gray-400);margin-top:2px;">logged to date</div>
      </div>
      <div class="hub-card" style="padding:14px;">
        <div style="font-size:11px;color:var(--ies-gray-500);font-weight:700;text-transform:uppercase;letter-spacing:.04em;">Consumption</div>
        <div style="font-size:26px;font-weight:800;color:${pct < 100 ? 'var(--c-purple)' : 'var(--c-danger)'};margin-top:6px;">${pct.toFixed(0)}%${estPill}</div>
        <div style="font-size:11px;color:var(--ies-gray-400);margin-top:2px;">actual / forecast</div>
      </div>
    </div>

    <div class="hub-card" style="padding:0;overflow-x:auto;">
      <table class="u-table">
        <thead>
          <tr style="background:var(--ies-gray-50);">
            <th class="dm-th">Deal</th>
            <th class="dm-th">Customer</th>
            <th class="dm-th dm-th--c">Stage</th>
            <th style="text-align:right;padding:10px 12px;font-size:11px;font-weight:700;color:var(--c-info);">Forecast</th>
            <th style="text-align:right;padding:10px 12px;font-size:11px;font-weight:700;color:var(--c-success);">Actual</th>
            <th class="dm-th dm-th--r">Δ</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => {
            const delta = r.actual - r.forecast;
            const stage = DOS_STAGES.find(s => s.id === r.stage);
            return `
              <tr style="border-bottom:1px solid var(--ies-gray-100);cursor:pointer;" data-deal="${r.id}" onmouseover="this.style.background='var(--ies-gray-50)'" onmouseout="this.style.background='transparent'">
                <td style="padding:10px 12px;font-weight:600;">${escapeAttr(r.name)}</td>
                <td style="padding:10px 12px;color:var(--ies-gray-500);">${escapeAttr(r.client)}</td>
                <td style="padding:10px 12px;text-align:center;"><span style="display:inline-block;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700;color:#fff;background:${stage?.color || 'var(--c-muted)'};">${stage?.name || ''}</span></td>
                <td style="padding:10px 12px;text-align:right;color:var(--c-info);font-weight:600;">${r.forecast.toLocaleString()}h</td>
                <td style="padding:10px 12px;text-align:right;color:var(--c-success);font-weight:600;">${r.actual.toLocaleString()}h</td>
                <td style="padding:10px 12px;text-align:right;font-weight:700;color:${delta < 0 ? 'var(--c-success)' : delta > 0 ? 'var(--c-danger)' : 'var(--ies-gray-400)'};">${delta > 0 ? '+' : ''}${delta.toLocaleString()}h</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ============================================================
// DEAL DETAIL VIEW
// ============================================================

function renderDetail() {
  if (!rootEl || !selectedDeal) return;
  const d = selectedDeal;
  const stage = DOS_STAGES.find(s => s.id === d.stage);
  const siteCount = Array.isArray(d.sites) ? d.sites.length : d.sites;
  const totalSqft = Array.isArray(d.sites) ? d.sites.reduce((s, site) => s + (site.sqft || 0), 0) : 0;

  // Calculate DOS completion (applies per-deal overlay so real deals show
  // their persisted progress, not the global catalog default).
  const _dosC = _dosCompletionFor(d);
  const dosCompletion = _dosC.pct;

  rootEl.innerHTML = `
    <div class="hub-content-inner" style="padding:24px;">
      <!-- Back + Header -->
      <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="back" style="margin-bottom:16px;">← Back to Pipeline</button>

      <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px;">
        <div style="flex:1;">
          <h2 style="font-size:20px;font-weight:800;margin:0 0 4px 0;">${escapeHtml(d.name)}</h2>
          <div style="display:flex;gap:12px;font-size:12px;color:var(--ies-gray-400);">
            <span>${escapeHtml(d.client)}</span>
            <span>•</span>
            <span>${siteCount} site${siteCount > 1 ? 's' : ''}</span>
            <span>•</span>
            <span>Owner: ${formatOwnerFull(d.owner)}</span>
          </div>
        </div>
        <span style="display:inline-block;padding:6px 16px;border-radius:20px;font-size:12px;font-weight:700;color:#fff;background:${stage.color};">Stage ${d.stage}: ${stage.name}</span>
        <!-- P2-a: tiny bid-of-record chip. The span wrapper is ALWAYS in the
             header (display:contents — zero footprint when empty) so the
             async snapshot fetch can patch it in place with no layout shift. -->
        <span id="dm-submitted-chip" style="display:contents;">${_submittedChipHtml(d)}</span>
        ${d.score !== '—' ? `<span style="position:relative;display:inline-flex;align-items:center;gap:5px;">
          <span title="Deal health ${d.scoreNum != null ? d.scoreNum + '/100' : ''} — ★-basis financials" style="display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;font-size:16px;font-weight:800;color:#fff;background:${d.score.startsWith('A') ? 'var(--c-success)' : 'var(--c-info)'};">${escapeHtml(String(d.score))}</span>
          ${d.scoreDetail ? `<button data-action="toggle-grade-info" title="How this grade is computed" aria-label="How this grade is computed" style="border:none;background:none;cursor:pointer;padding:0;font-size:15px;line-height:1;color:var(--ies-gray-400);">ⓘ</button>
          <div id="dm-grade-pop" class="hub-card" style="display:none;position:absolute;top:46px;right:0;z-index:60;width:320px;padding:14px 16px;text-align:left;box-shadow:0 8px 24px rgba(0,0,0,.14);">${_gradeInfoHtml(d)}</div>` : ''}
        </span>` : ''}
      </div>

      <!-- Quick Action chip group — surfaces most-used workflow actions without
           burying them in tabs. All chips reuse existing handlers (advance-stage,
           add-artifact, open-cost-model). MSA retired 2026-07-04. -->
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:16px;padding:10px 14px;background:var(--ies-gray-50);border:1px solid var(--ies-gray-200);border-radius:10px;">
        <span style="font-size:11px;font-weight:700;color:var(--ies-gray-500);text-transform:uppercase;letter-spacing:0.04em;margin-right:4px;">Quick actions</span>
        ${(() => {
          // UX-1 D1p2-A: terminal lifecycle. A closed deal shows its outcome
          // banner; an open deal gets Advance + Won/Lost/Withdrawn controls.
          const oc = _outcomeByDeal.get(d.id);
          if (oc) {
            const c = oc.outcome === 'won' ? '#16a34a' : oc.outcome === 'lost' ? '#dc2626' : '#6b7280';
            return `<span style="display:inline-flex;align-items:center;gap:8px;padding:5px 14px;border-radius:16px;font-size:12px;font-weight:700;color:#fff;background:${c};">
              ${oc.outcome.toUpperCase()}${oc.reason_category ? ` · ${escapeHtml(oc.reason_category.replace(/_/g, ' '))}` : ''}
              <span style="font-weight:500;opacity:.85;">${oc.recorded_at ? new Date(oc.recorded_at).toLocaleDateString() : ''}</span>
            </span>`;
          }
          return `${d.stage < 6
            ? `<button class="hub-btn hub-btn-sm hub-btn-primary" data-action="advance-stage" title="Move this deal to Stage ${d.stage + 1}">Advance to Stage ${d.stage + 1} →</button>`
            : `<span class="hub-chip" style="font-size:11px;color:var(--ies-gray-500);background:var(--ies-gray-100);padding:4px 10px;border-radius:16px;">Final stage reached</span>`}
          ${d.isReal ? `
          <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="deal-outcome" data-outcome="won" title="Close this deal as Won" style="color:var(--c-success);border-color:#bbe5c8;">Won</button>
          <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="deal-outcome" data-outcome="lost" title="Close this deal as Lost" style="color:var(--c-danger);border-color:#f3c1c1;">Lost</button>
          <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="deal-outcome" data-outcome="withdrawn" title="Close as Withdrawn / No decision">…</button>` : ''}`;
        })()}
        ${renderCostModelButton(d)}
        <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="add-artifact" title="Link a cost model, design scenario, or external file">+ Link Artifact</button>
      </div>

      <!-- Quick Stats — 5-tile strip overrides hub-kpi-strip\'s 4-column default -->
      <div class="hub-kpi-strip" style="grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:20px;">
        ${kpi(d.rollupFromStars ? 'Revenue (Σ★)' : 'Revenue', '$' + (d.revenue / 1e6).toFixed(1) + 'M' + (d.rollupIsEstimate ? _estPill('Some sites have no ★ scenario yet — totals cover the starred sites only' + (_anyHeuristicStar(d) ? '. Also: some ★ scenarios are markup-heuristic priced — no engine-stamped revenue.' : '')) : ''))}
        ${kpi('Margin', d.margin > 0 ? d.margin + '%' : 'TBD', d.margin > 0 && d.margin < 10 ? 'var(--ies-orange)' : null)}
        ${kpi('Total sqft', totalSqft > 0 ? (totalSqft / 1000).toFixed(0) + 'K' + (Array.isArray(d.sites) && d.sites.some(s => (s.sqft || 0) > 0 && _sqftIsEst(s)) ? _estPill(_SQFT_EST_TIP) : '') : '—')}
        ${kpi('Days in Stage', d.daysInStage, d.daysInStage > 14 ? 'var(--ies-red)' : null)}
        ${kpi('DOS Completion', `<span data-dm-dos-kpi style="color:${_dosKpiColor(_dosC)}">${dosCompletion}%</span>`)}
      </div>

      <!-- Detail Tabs -->
      <div class="hub-tab-bar" style="margin-bottom:16px;">
        <button class="hub-tab ${detailTab === 'overview' ? 'active' : ''}" data-detail-tab="overview">Overview</button>
        <button class="hub-tab ${detailTab === 'sites' ? 'active' : ''}" data-detail-tab="sites">Sites</button>
        <button class="hub-tab ${detailTab === 'dos' ? 'active' : ''}" data-detail-tab="dos">DOS Elements</button>
        <button class="hub-tab ${detailTab === 'financials' ? 'active' : ''}" data-detail-tab="financials">Financials</button>
        <button class="hub-tab ${detailTab === 'sensitivity' ? 'active' : ''}" data-detail-tab="sensitivity">Sensitivity</button>
        <button class="hub-tab ${detailTab === 'compare' ? 'active' : ''}" data-detail-tab="compare">Compare</button>
        <button class="hub-tab ${detailTab === 'strategy' ? 'active' : ''}" data-detail-tab="strategy">Win Strategy</button>
        <button class="hub-tab ${detailTab === 'package' ? 'active' : ''}" data-detail-tab="package">Package</button>
        <button class="hub-tab ${detailTab === 'artifacts' ? 'active' : ''}" data-detail-tab="artifacts">Artifacts</button>
      </div>

      <div id="deal-detail-content"></div>
    </div>
  `;

  renderDetailContent();
}

function renderDetailContent() {
  const el = rootEl?.querySelector('#deal-detail-content');
  if (!el || !selectedDeal) return;
  _refreshDosKpi(selectedDeal);

  switch (detailTab) {
    case 'overview': el.innerHTML = renderDealOverview(); break;
    case 'sensitivity': el.innerHTML = renderDealSensitivity(); break;
    case 'compare': el.innerHTML = renderDealCompare(); break;
    case 'sites': el.innerHTML = renderDealSites(); break;
    case 'dos': el.innerHTML = renderDealDos(); break;
    case 'financials': el.innerHTML = renderDealFinancialsMsa(); break;
    case 'strategy': el.innerHTML = renderDealWinStrategy(); break;
    case 'package': el.innerHTML = renderPackageTab(); _ensureBidMeta(); _ensureBidSnapshots(); break;
    case 'artifacts': el.innerHTML = renderDealArtifacts(); break;
  }
}

// ============================================================
// WIN STRATEGY TAB
// ============================================================

/** Per-deal strategy persisted in-memory; in production this lives in
 *  deal_strategy table.  */
const _strategyByDeal = new Map();

function getStrategy(dealId) {
  if (_strategyByDeal.has(dealId)) return _strategyByDeal.get(dealId);
  // Default seed
  const d = DEALS.find(x => x.id === dealId);
  const seeded = {
    valueProp: d ? `Why GXO wins ${d.client}: scale + automation maturity + DOS rigor.` : '',
    risks: ['Customer pricing pressure', 'Implementation timeline tight', 'Internal resource constraint'],
    asks: ['Customer to share 12-mo demand forecast', 'Internal: confirm equipment lead times'],
    differentiators: ['Locus cobot template ready', 'BY WMS reference deployment', 'Tier-1 carrier rate card'],
    competitorThreats: 'DHL SC, Ryder',
  };
  _strategyByDeal.set(dealId, seeded);
  return seeded;
}

function renderDealWinStrategy() {
  const d = selectedDeal;
  if (!d) return '';
  const s = getStrategy(d.id);
  return `
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:16px;">
      <div class="hub-card u-p-4">
        <div style="font-size:13px;font-weight:700;margin-bottom:10px;">Value Proposition</div>
        <textarea data-strategy-field="valueProp" rows="4" style="width:100%;padding:8px;border:1px solid var(--ies-gray-200);border-radius:6px;font-family:var(--font-ui);font-size:13px;line-height:1.5;resize:vertical;">${escapeAttr(s.valueProp)}</textarea>

        <div style="font-size:13px;font-weight:700;margin:18px 0 10px;">Differentiators</div>
        <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ies-gray-700);line-height:1.7;">
          ${s.differentiators.map((x, i) => `<li><input type="text" data-strategy-list="differentiators" data-strategy-idx="${i}" value="${escapeAttr(x)}" style="width:100%;border:none;padding:2px 0;font-family:var(--font-ui);font-size:13px;background:transparent;"/></li>`).join('')}
        </ul>
        <button class="hub-btn hub-btn-sm hub-btn-secondary" data-strategy-add="differentiators" style="font-size:11px;margin-top:6px;">+ Add differentiator</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="hub-card u-p-4">
          <div style="font-size:13px;font-weight:700;margin-bottom:10px;color:var(--c-danger);">Risks</div>
          <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ies-gray-700);line-height:1.7;">
            ${s.risks.map((x, i) => `<li><input type="text" data-strategy-list="risks" data-strategy-idx="${i}" value="${escapeAttr(x)}" style="width:100%;border:none;padding:2px 0;font-family:var(--font-ui);font-size:13px;background:transparent;"/></li>`).join('')}
          </ul>
          <button class="hub-btn hub-btn-sm hub-btn-secondary" data-strategy-add="risks" style="font-size:11px;margin-top:6px;">+ Add risk</button>
        </div>

        <div class="hub-card u-p-4">
          <div style="font-size:13px;font-weight:700;margin-bottom:10px;color:var(--c-warn-strong);">Open Asks</div>
          <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ies-gray-700);line-height:1.7;">
            ${s.asks.map((x, i) => `<li><input type="text" data-strategy-list="asks" data-strategy-idx="${i}" value="${escapeAttr(x)}" style="width:100%;border:none;padding:2px 0;font-family:var(--font-ui);font-size:13px;background:transparent;"/></li>`).join('')}
          </ul>
          <button class="hub-btn hub-btn-sm hub-btn-secondary" data-strategy-add="asks" style="font-size:11px;margin-top:6px;">+ Add ask</button>
        </div>

        <div class="hub-card u-p-4">
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Competitor Threats</div>
          <input type="text" data-strategy-field="competitorThreats" value="${escapeAttr(s.competitorThreats)}" style="width:100%;padding:6px 8px;border:1px solid var(--ies-gray-200);border-radius:6px;font-family:var(--font-ui);font-size:13px;"/>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// ARTIFACTS TAB — link CM/WSC/Fleet/NetOpt scenarios to a deal
// ============================================================

const _artifactsByDeal = new Map();

function getArtifacts(dealId) {
  if (_artifactsByDeal.has(dealId)) return _artifactsByDeal.get(dealId);
  // 2026-04-27: real deals (uuid id, isReal:true on the DEAL object) get
  // their cost models surfaced as Linked Artifacts directly. Demo deals
  // keep the original seeded list so the demo flow still works.
  const dealObj = DEALS.find(x => x.id === dealId);
  let seeded;
  if (dealObj?.isReal && Array.isArray(dealObj.models) && dealObj.models.length) {
    seeded = dealObj.models.map(m => ({
      id: 'cm-' + m.id,
      kind: 'cost_model',
      name: `${m.name || 'Untitled'}${m.scenario_label ? ' — ' + m.scenario_label : ''}`,
      ref: 'cm:' + m.id,
      // 2026-04-30 PM (R3d): keep the full timestamp so formatDate() can
      // render the LOCAL date instead of a UTC-sliced one.
      updated: m.updated_at || null,
      modelId: m.id,
    }));
  } else {
    seeded = [
      { id: 'a1', kind: 'cost_model',       name: 'Wayfair Midwest base case',  ref: 'cm:7',   updated: '2026-04-12' },
      { id: 'a2', kind: 'warehouse_sizing', name: 'Chicago DC sizing v2',       ref: 'wsc:11', updated: '2026-04-15' },
    ];
  }
  _artifactsByDeal.set(dealId, seeded);
  return seeded;
}

// =============================================================
// 2026-04-29 — DM persistence helpers (uuid check / hydrate / debounced save)
// =============================================================
// These functions were referenced by the DM persistence wiring but accidentally
// omitted from commit 864411b. Adding them here closes the circuit:
//   - _isRealDealId: real deals have uuid ids and get registered in
//     `_realDealIds` whenever loadRealDealsAndMerge runs. Demo deals use
//     short string ids ('d1', 'd2', ...) and are never registered.
//   - _hydrateDealDetail: pulls strategy + artifacts + DOS status from
//     Supabase on detail-view entry. Merges into the per-deal Maps so
//     subsequent edits flow through the existing UI paths.
//   - _scheduleStrategySave: debounced upsert (600ms) — the strategy
//     textarea/input handlers fire every keystroke, so we coalesce.
// DOS status overrides live in `_dosStatusByDeal` so we can render per-deal
// progress without mutating the global DOS_TEMPLATES catalog.

/** Map<dealId, Map<elementId, status>> — per-deal overrides on top of
 *  DOS_TEMPLATES defaults. Persisted to deal_dos_status for real deals. */
const _dosStatusByDeal = new Map();

/** Set of dealIds that have already been hydrated, so we don't re-fetch
 *  on every detail-tab switch. Keyed by deal_deals.id (uuid). */
const _hydratedDeals = new Set();

/** True when this deal_id has been merged from deal_deals (real DB row). */
function _isRealDealId(dealId) {
  return _realDealIds.has(dealId);
}

/** 2026-12-07: one DOS-completion computation for the header KPI AND the
 *  workflow rail. The header painted before _hydrateDealDetail loaded the
 *  per-deal overlay and was never refreshed, so it read the catalog default
 *  (Hearthwood: 10%) beside the rail's hydrated 80%. */
function _dosCompletionFor(d) {
  let total = 0, done = 0;
  for (let s = 1; s <= d.stage; s++) {
    const templates = DOS_TEMPLATES[s] || [];
    total += templates.length;
    done += templates.filter(t => _dosStatusFor(d.id, t) === 'complete').length;
  }
  return { total, done, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
}
function _dosKpiColor(c) {
  return (c.total === 0 || c.done === 0) ? 'var(--ies-gray-300)' : c.pct < 50 ? 'var(--ies-red)' : c.pct < 75 ? 'var(--ies-orange)' : '';
}
/** Patch the header DOS KPI in place (no header re-render). */
function _refreshDosKpi(d) {
  const el = rootEl && rootEl.querySelector('[data-dm-dos-kpi]');
  if (!el || !d) return;
  const c = _dosCompletionFor(d);
  el.textContent = c.pct + '%';
  el.style.color = _dosKpiColor(c);
}

/** Get (creating if needed) the per-deal DOS status overlay map. */
function _dosOverlay(dealId) {
  let m = _dosStatusByDeal.get(dealId);
  if (!m) { m = new Map(); _dosStatusByDeal.set(dealId, m); }
  return m;
}

/** Read a DOS template's effective status for a deal, applying overlay. */
function _dosStatusFor(dealId, tpl) {
  const overlay = _dosStatusByDeal.get(dealId);
  if (overlay && overlay.has(tpl.id)) return overlay.get(tpl.id);
  return tpl.status || 'pending';
}

/** Async hydrate strategy + artifacts + DOS status for a real deal. Demo
 *  deals are no-op (their state lives in the seeded Maps already). Idempotent
 *  — second call for the same deal is a quick `_hydratedDeals` membership
 *  check. */
async function _hydrateDealDetail(dealId) {
  if (!dealId) return;
  if (!_isRealDealId(dealId)) return;
  if (_hydratedDeals.has(dealId)) {
    // C2 walk-wart fix (2026-07-22): the designs cache was fetched once per
    // session, so scenarios saved in a design tool didn't reach the workflow
    // rail (or the bid manifest) until hard refresh. Every ENTRY into the
    // detail view now refetches designs; tab switches inside the view don't
    // (hydrate only runs on the entry paths).
    _refreshDesignScenarios(dealId);
    return;
  }
  _hydratedDeals.add(dealId);
  try {
    const [strategy, artifacts, dosStatus, designScenarios, outcome, msaSites, bidMeta, bidSnapshots] = await Promise.all([
      api.loadStrategy(dealId),
      api.listArtifactsByDeal(dealId),
      api.loadDosStatusByDeal(dealId),
      api.listDesignScenariosByDeal(dealId),
      api.getLatestDealOutcome(dealId),
      msaApi.listSites(dealId).catch(() => []),
      // S3-P1: bid-meta rides the hydrate so the rail's manifest pct is
      // exact after first paint (getBidMeta is fail-soft null, never throws).
      api.getBidMeta(dealId),
      // P2-a: bid-of-record snapshots ride the same hydrate (fail-soft [])
      // — the Package tab's submitted state and the header "Submitted" chip
      // both read this cache.
      api.listBidSnapshots(dealId),
    ]);

    // Workflow rail data (UX-1 D1 phase 1).
    _designScenariosByDeal.set(dealId, designScenarios || { wsc: [], most: [], cog: [] });

    // UX-1 D1p2: outcome + MSA-shape scenario rows (Financials/Sensitivity/
    // Compare tabs + ★-in-bid rollups all read these).
    _outcomeByDeal.set(dealId, outcome || null);
    _msaSitesByDeal.set(dealId, Array.isArray(msaSites) ? msaSites : []);

    // S3-P1: raw strategy row + bid meta feed computeBidManifest directly.
    _strategyRowByDeal.set(dealId, strategy || null);
    _bidMetaByDeal.set(dealId, bidMeta || null);
    _bidMetaLoaded.add(dealId);

    // P2-a: snapshot cache + in-place header chip patch (no full header
    // re-render — the chip span is always in the header, so no layout shift).
    _bidSnapshotsByDeal.set(dealId, Array.isArray(bidSnapshots) ? bidSnapshots : []);
    _bidSnapshotsLoaded.add(dealId);

    // Strategy: merge over the seeded defaults so any null-valued columns
    // fall back to the seed; non-null DB values win.
    if (strategy) {
      const seed = getStrategy(dealId); // creates seed if absent
      if (typeof strategy.value_prop === 'string')        seed.valueProp = strategy.value_prop;
      if (Array.isArray(strategy.risks))                   seed.risks = strategy.risks;
      if (Array.isArray(strategy.asks))                    seed.asks = strategy.asks;
      if (Array.isArray(strategy.differentiators))         seed.differentiators = strategy.differentiators;
      if (typeof strategy.competitor_threats === 'string') seed.competitorThreats = strategy.competitor_threats;
    }

    // Artifacts: prefer DB rows when present. Otherwise leave the
    // model-derived seed (real deals seed from cost-model rows in
    // getArtifacts()) so the user still sees their attached scenarios.
    if (Array.isArray(artifacts) && artifacts.length > 0) {
      const list = artifacts.map(r => ({
        id: r.id, kind: r.kind, name: r.name, ref: r.ref || '',
        modelId: r.model_id ?? null,
        // 2026-04-30 PM (R3d): keep raw timestamp; formatDate handles tz.
        updated: r.updated_at || null,
      }));
      _artifactsByDeal.set(dealId, list);
    }

    // DOS status: load overlay map.
    const overlay = _dosOverlay(dealId);
    overlay.clear();
    for (const [elemId, status] of Object.entries(dosStatus || {})) {
      overlay.set(elemId, status);
    }

    // Re-render currently visible detail content if we're still on this deal.
    if (viewMode === 'detail' && selectedDeal && selectedDeal.id === dealId) {
      _refreshSubmittedChip();
      renderDetailContent();
    }
  } catch (err) {
    console.warn('[deal-mgmt] _hydrateDealDetail failed', err);
    // Allow retry on next entry by clearing the membership
    _hydratedDeals.delete(dealId);
  }
}

/** Order-insensitive-enough signature of the per-tool design rows: tool key +
 *  id + site_id + updated_at is exactly what the rail counts / site pages /
 *  bid manifest read from the cache. */
function _designSig(ds) {
  return JSON.stringify(['wsc', 'most', 'cog', 'netopt', 'fleet'].map(k =>
    ((ds && ds[k]) || []).map(r => [String(r.id), r.site_id ?? null, r.updated_at ?? null])));
}

/** In-flight guard so double-entry (e.g. rapid back/forward) doesn't stack
 *  refetches for the same deal. */
const _designRefreshInFlight = new Set();

/** C2 walk-wart fix: async refetch of the per-deal design scenarios on
 *  re-entry into the detail view. Updates _designScenariosByDeal (which the
 *  workflow rail, site pages AND _bidManifestFor all read) and re-renders
 *  the visible detail content only when the rows actually changed and we're
 *  still on this deal — race-safe, no polling. */
async function _refreshDesignScenarios(dealId) {
  if (!dealId || _designRefreshInFlight.has(dealId)) return;
  _designRefreshInFlight.add(dealId);
  try {
    const fresh = await api.listDesignScenariosByDeal(dealId);
    if (!fresh) return;
    const prev = _designScenariosByDeal.get(dealId);
    const changed = !prev || _designSig(prev) !== _designSig(fresh);
    _designScenariosByDeal.set(dealId, fresh);
    if (changed && viewMode === 'detail' && selectedDeal && selectedDeal.id === dealId) {
      renderDetailContent();
    }
  } catch (err) {
    console.warn('[deal-mgmt] _refreshDesignScenarios failed', err);
  } finally {
    _designRefreshInFlight.delete(dealId);
  }
}

/** Debounced strategy upsert — 600ms quiet window. One timer per deal so
 *  switching between deals doesn't drop pending writes. */
const _strategySaveTimers = new Map();
function _scheduleStrategySave(dealId) {
  if (!dealId || !_isRealDealId(dealId)) return;
  const existing = _strategySaveTimers.get(dealId);
  if (existing) clearTimeout(existing);
  const t = setTimeout(async () => {
    _strategySaveTimers.delete(dealId);
    try {
      const s = getStrategy(dealId);
      await api.saveStrategy(dealId, {
        valueProp:         s.valueProp,
        risks:             s.risks,
        asks:              s.asks,
        differentiators:   s.differentiators,
        competitorThreats: s.competitorThreats,
      });
      // S3-P1: a strategy row now exists — mirror it in the raw-row cache so
      // the Package manifest's win-strategy item flips without a refetch.
      _strategyRowByDeal.set(dealId, {
        value_prop: s.valueProp, risks: s.risks, asks: s.asks,
        differentiators: s.differentiators, competitor_threats: s.competitorThreats,
      });
    } catch (err) {
      console.warn('[deal-mgmt] strategy save failed', err);
      bus.emit('toast:show', { message: 'Strategy save failed: ' + (err.message || err), level: 'error' });
    }
  }, 600);
  _strategySaveTimers.set(dealId, t);
}

// =============================================================
// 2026-04-27 — Smart cost-model routing: 0/1/N
// =============================================================

/**
 * Render the Quick Actions "Open Cost Model Builder" button. For real deals
 * with attached cost models, switches the affordance based on count:
 *   0 → "Create cost model" (linked to this deal)
 *   1 → "Open <scenario_label>" (jumps straight into that model)
 *   N → "Compare N scenarios" (opens an in-page chooser modal)
 *
 * Demo deals keep the legacy "Open Cost Model Builder →" behavior so existing
 * demo flows aren't disrupted.
 */
function renderCostModelButton(d) {
  if (!d?.isReal || !Array.isArray(d.models) || d.models.length === 0) {
    if (d?.isReal) {
      return `<button class="hub-btn hub-btn-sm hub-btn-primary u-left" data-action="create-cost-model" data-deal-id="${escapeAttr(d.id)}">+ Create cost model for this deal</button>`;
    }
    return `<button class="hub-btn hub-btn-sm u-left" data-action="open-cost-model">Open Cost Model Builder →</button>`;
  }
  if (d.models.length === 1) {
    const m = d.models[0];
    const lbl = m.scenario_label ? `${m.name || 'Cost model'} — ${m.scenario_label}` : (m.name || 'Cost model');
    return `<button class="hub-btn hub-btn-sm hub-btn-primary u-left" data-action="open-cost-model-id" data-model-id="${m.id}">Open ${escapeAttr(lbl)} →</button>`;
  }
  return `<button class="hub-btn hub-btn-sm hub-btn-primary u-left" data-action="choose-cost-model" data-deal-id="${escapeAttr(d.id)}">Choose from ${d.models.length} cost-model scenarios →</button>`;
}

/**
 * Replacement for the legacy "Cost Breakdown (Placeholder)" card. For real
 * deals, surfaces a small summary of attached models + a smart-routed button
 * (same logic as the Quick Actions button). For demo deals, keeps the legacy
 * placeholder + Open Cost Model Builder behavior so there's no regression.
 */
function renderCostBreakdownCard(d) {
  if (!d?.isReal) {
    return `
      <div class="hub-card u-p-4">
        <div style="font-size:13px;font-weight:700;margin-bottom:12px;">Cost Breakdown (Placeholder)</div>
        <div style="text-align:center;padding:20px;color:var(--ies-gray-400);">
          <div style="font-size:12px;margin-bottom:8px;">Build a cost model to see detailed cost breakdown.</div>
          <button class="hub-btn hub-btn-sm" data-action="open-cost-model">Open Cost Model Builder</button>
        </div>
      </div>
    `;
  }
  const ms = d.models || [];
  const total = ms.length;
  const headerLabel = total === 0 ? 'Cost Models' : `Cost Models · ${total}`;
  if (total === 0) {
    return `
      <div class="hub-card u-p-4">
        <div style="font-size:13px;font-weight:700;margin-bottom:12px;">${headerLabel}</div>
        <div style="text-align:center;padding:20px;color:var(--ies-gray-400);">
          <div style="font-size:12px;margin-bottom:8px;">No cost models linked to this deal yet.</div>
          <button class="hub-btn hub-btn-sm hub-btn-primary" data-action="create-cost-model" data-deal-id="${escapeAttr(d.id)}">+ Create cost model</button>
        </div>
      </div>
    `;
  }
  const rows = ms.map(m => {
    const sqftN = Number(m.facility_sqft);
    const sqft = Number.isFinite(sqftN) && sqftN > 0
      ? (sqftN >= 1000 ? `${(sqftN/1000).toLocaleString(undefined,{maximumFractionDigits:0})}K SF` : sqftN.toLocaleString() + ' SF')
      : '—';
    const marginN = Number(m.target_margin_pct);
    const margin = Number.isFinite(marginN) && marginN > 0 ? `${marginN.toFixed(1)}%` : '—';
    const lbl = m.scenario_label || 'Baseline';
    return `
      <tr style="border-bottom:1px solid var(--ies-gray-100);">
        <td style="padding:8px 6px;font-weight:600;">${escapeAttr(lbl)}</td>
        <td style="padding:8px 6px;color:var(--ies-gray-500);">${sqft}</td>
        <td style="padding:8px 6px;color:var(--ies-gray-500);">${margin}</td>
        <td style="padding:8px 6px;text-align:right;">
          <button class="hub-btn hub-btn-sm hub-btn-secondary u-cap" data-action="open-cost-model-id" data-model-id="${m.id}">Open →</button>
        </td>
      </tr>
    `;
  }).join('');
  return `
    <div class="hub-card u-p-4">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div class="u-13 u-bold">${headerLabel}</div>
        ${total > 1 ? `<button class="hub-btn hub-btn-sm hub-btn-secondary u-cap" data-action="choose-cost-model" data-deal-id="${escapeAttr(d.id)}">Compare ${total} scenarios →</button>` : ''}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead><tr style="background:var(--ies-gray-50);color:var(--ies-gray-400);font-size:10px;font-weight:700;">
          <th style="text-align:left;padding:6px;">Scenario</th>
          <th style="text-align:left;padding:6px;">Facility</th>
          <th style="text-align:left;padding:6px;">Target Margin</th>
          <th></th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

/**
 * Open a specific cost model by id. Uses sessionStorage handoff so the CM
 * mount() can pick it up and skip the landing page.
 */
function openCostModelById(modelId) {
  try {
    sessionStorage.setItem('cm_pending_open', JSON.stringify({ id: Number(modelId), at: Date.now() }));
  } catch {}
  // UX-1 D2: bind persistent deal context too — unlike the 60s relay above,
  // this survives a slow landing so CM stays deal-bound.
  if (selectedDeal) setDealContext({ id: selectedDeal.id, name: selectedDeal.name, customer: selectedDeal.client });
  window.location.hash = 'designtools/cost-model';
}

/**
 * Pop a chooser modal listing all attached scenarios so the user picks one.
 */
function openCostModelChooser(dealId) {
  if (!rootEl) return;
  const d = DEALS.find(x => x.id === dealId);
  if (!d || !Array.isArray(d.models) || d.models.length === 0) return;
  rootEl.querySelector('#dm-cm-chooser')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'dm-cm-chooser';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:1000;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:20px;width:560px;max-width:92vw;box-shadow:0 8px 32px rgba(0,0,0,0.2);">
      <div style="font-size:16px;font-weight:700;margin-bottom:4px;">Pick a cost-model scenario</div>
      <div style="font-size:12px;color:var(--ies-gray-400);margin-bottom:14px;">${escapeAttr(d.name)} · ${d.models.length} scenarios linked.</div>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto;">
        ${d.models.map(m => {
          const sqftN = Number(m.facility_sqft);
          const sqft = Number.isFinite(sqftN) && sqftN > 0
            ? (sqftN >= 1000 ? `${(sqftN/1000).toLocaleString(undefined,{maximumFractionDigits:0})}K SF` : sqftN.toLocaleString() + ' SF')
            : '—';
          const marginN = Number(m.target_margin_pct);
          const margin = Number.isFinite(marginN) && marginN > 0 ? `${marginN.toFixed(1)}%` : '—';
          const lbl = m.scenario_label || 'Baseline';
          return `
            <button data-pick-model-id="${m.id}" style="text-align:left;padding:12px 14px;border:1px solid var(--ies-gray-200);border-radius:6px;background:#fff;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-weight:700;color:var(--ies-navy);">${escapeAttr(lbl)}</div>
                <div style="font-size:11px;color:var(--ies-gray-500);margin-top:2px;">${escapeAttr(m.name || '')}</div>
              </div>
              <div style="font-size:11px;color:var(--ies-gray-500);text-align:right;">
                <div>${sqft}</div>
                <div>Margin ${margin}</div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="hub-btn hub-btn-sm hub-btn-secondary" data-cm-chooser-cancel>Cancel</button>
      </div>
    </div>
  `;
  rootEl.appendChild(overlay);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
    const t = e.target.closest?.('[data-pick-model-id]');
    if (t) { const id = t.getAttribute('data-pick-model-id'); overlay.remove(); openCostModelById(id); return; }
    if (e.target.closest?.('[data-cm-chooser-cancel]')) overlay.remove();
  });
}

/**
 * Create a new cost model linked to the given deal. Pre-stash the deal id
 * via sessionStorage so the new model picks it up on save.
 */
function createCostModelForDeal(dealId, siteId) {
  try {
    // S1 (2026-07-22): a "New scenario" launched from a Site page carries the
    // site so the CM save lands attached to it (not Unassigned).
    sessionStorage.setItem('cm_pending_new_for_deal', JSON.stringify({ dealId, siteId: siteId || null, at: Date.now() }));
  } catch {}
  // UX-1 D2: persistent context — if the relay TTL lapses, the CM landing's
  // "+ Create New Model" still prestamps this deal from context.
  {
    const _d = DEALS.find(x => x.id === dealId) || selectedDeal;
    const _s = siteId && _d ? (_d.sites || []).find(s => String(s.id) === String(siteId)) : null;
    if (_d) setDealContext({ id: _d.id, name: _d.name, customer: _d.client, siteId: siteId || null, siteName: _s ? _s.name : null });
    else setDealContext({ id: dealId, siteId: siteId || null });
  }
  window.location.hash = 'designtools/cost-model';
}

// C1 (2026-07-22): + center_of_gravity (ref format 'cog:<id>'); the dead
// 'deck' kind removed — tools/deck-generator never shipped and its Open
// button routed to the page it was already on. Existing deal_artifacts rows
// with kind='deck' (or any unknown kind) stay renderable via the total
// `ARTIFACT_KINDS[a.kind] || {...}` fallback in renderDealArtifacts.
const ARTIFACT_KINDS = {
  cost_model:        { label: 'Cost Model',        color: '#ff3a00', route: 'designtools/cost-model' },
  warehouse_sizing:  { label: 'Warehouse Sizing',  color: '#0047AB', route: 'designtools/warehouse-sizing' },
  fleet_modeler:     { label: 'Fleet Modeler',     color: '#20c997', route: 'designtools/fleet-modeler' },
  network_opt:       { label: 'Network Opt',       color: '#20c997', route: 'designtools/network-opt' },
  most_standards:    { label: 'MOST Standards',    color: '#0047AB', route: 'designtools/most-standards' },
  center_of_gravity: { label: 'Center of Gravity', color: '#0ea5e9', route: 'designtools/center-of-gravity' },
  // BW (2026-07-23): P2-b's recordBinderGenerated writes kind:'binder' rows;
  // without an entry here they rendered via the grey unknown-kind fallback
  // with a dead Open button. `route` is the DM *detail tab* (Package), not a
  // hash route — renderDealArtifacts special-cases binder to emit
  // data-detail-tab (the fixTab precedent) instead of data-artifact-open,
  // which would hash-navigate away from DM entirely.
  binder:            { label: 'Bid Binder',        color: '#7c3aed', route: 'package' },
};

function renderDealArtifacts() {
  const d = selectedDeal;
  if (!d) return '';
  const list = getArtifacts(d.id);
  return `
    <div class="hub-card" style="padding:0;overflow-x:auto;">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--ies-gray-100);">
        <div class="u-13 u-bold">Linked Artifacts</div>
        <button class="hub-btn hub-btn-sm hub-btn-primary u-cap" data-action="add-artifact">+ Link Artifact</button>
      </div>
      <table class="u-table">
        <thead>
          <tr style="background:var(--ies-gray-50);">
            <th style="text-align:left;padding:10px 16px;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Type</th>
            <th class="dm-th">Name</th>
            <th class="dm-th">Reference</th>
            <th class="dm-th">Updated</th>
            <th style="text-align:right;padding:10px 16px;font-size:11px;font-weight:700;color:var(--ies-gray-400);">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${list.length === 0 ? '<tr><td colspan="5" style="padding:18px;text-align:center;color:var(--ies-gray-400);font-size:13px;">No artifacts linked yet. Click <strong>+ Link Artifact</strong> above.</td></tr>' : ''}
          ${list.map(a => {
            const kind = ARTIFACT_KINDS[a.kind] || { label: a.kind, color: '#6b7280', route: '' };
            return `
              <tr style="border-bottom:1px solid var(--ies-gray-100);">
                <td style="padding:10px 16px;"><span style="display:inline-block;padding:2px 10px;border-radius:20px;font-size:10px;font-weight:700;color:#fff;background:${kind.color};">${kind.label}</span></td>
                <td style="padding:10px 12px;font-weight:600;">${escapeAttr(a.name)}</td>
                <td style="padding:10px 12px;color:var(--ies-gray-500);font-family:monospace;font-size:11px;">${escapeAttr(a.ref)}</td>
                <td style="padding:10px 12px;color:var(--ies-gray-500);">${formatDate(a.updated)}</td>
                <td style="padding:10px 16px;text-align:right;">
                  ${a.kind === 'binder'
                    // BW (2026-07-23): binder rows live on the Package detail
                    // tab — jump tabs via the delegated data-detail-tab
                    // handler (same in-content pattern as the manifest's
                    // fixTab buttons), NOT data-artifact-open, which
                    // hash-navigates away from Deal Management.
                    ? `<button class="hub-btn hub-btn-sm hub-btn-secondary u-cap" data-detail-tab="package" title="Open the Package tab">Open →</button>`
                    : a.kind === 'cost_model' && a.modelId
                    ? `<button class="hub-btn hub-btn-sm hub-btn-secondary u-cap" data-action="open-cost-model-id" data-model-id="${a.modelId}">Open →</button>`
                    : (a.kind === 'cost_model'
                        ? `<button class="hub-btn hub-btn-sm hub-btn-secondary u-cap" data-artifact-open="${escapeAttr(kind.route)}" title="Demo artifact — opens Cost Model landing">Open →</button>`
                        : `<button class="hub-btn hub-btn-sm hub-btn-secondary u-cap" data-artifact-open="${escapeAttr(kind.route)}">Open →</button>`)}
                  <button class="hub-btn hub-btn-sm hub-btn-secondary" data-artifact-unlink="${a.id}" style="font-size:11px;color:var(--c-danger);">Unlink</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderDealOverview() {
  const d = selectedDeal;
  const stage = DOS_STAGES.find(s => s.id === d.stage);

  return `
    ${renderWorkflowRail(d)}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <!-- Timeline -->
      <div class="hub-card u-p-4">
        <div style="font-size:13px;font-weight:700;margin-bottom:12px;">Deal Timeline</div>
        <div style="display:flex;gap:4px;margin-bottom:12px;">
          ${DOS_STAGES.map(s => `
            <div style="flex:1;height:8px;border-radius:4px;background:${s.id <= d.stage ? s.color : 'var(--ies-gray-100)'};"></div>
          `).join('')}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;">
          <div><span class="u-faint">Started:</span> ${formatDate(d.startDate)}</div>
          <div><span class="u-faint">Target Close:</span> ${formatDate(d.targetClose)}</div>
          <div><span class="u-faint">Current Stage:</span> <span style="font-weight:700;color:${stage.color};">${stage.name}</span></div>
          <div><span class="u-faint">Days in Stage:</span> <span class="u-bold">${d.daysInStage}</span></div>
        </div>
      </div>

      <!-- Actions -->
      <div class="hub-card u-p-4">
        <div style="font-size:13px;font-weight:700;margin-bottom:12px;">Quick Actions</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${renderCostModelButton(d)}
<!-- UX-1 D1p2: Multi-Site Analyzer merged into the Financials / Sensitivity / Compare tabs (decision #1: full merge). -->
        </div>
      </div>
    </div>
  `;
}

/**
 * UX-1 D1 phase 1 (2026-07-03): the workflow rail — the deal's opportunity
 * spine rendered as six stages (Scope → Size → Labor → Cost → Network →
 * Package), each with linked-scenario counts and the DM 0/1/N smart-button
 * pattern generalized to every tool. Buttons launch tools pre-bound via the
 * shared deal context (set on deal open; re-asserted on click).
 * Full workspace merge (MSA tabs, lifecycle control) = D1 phase 2.
 */
function renderWorkflowRail(d) {
  const ds = _designScenariosByDeal.get(d.id) || { wsc: [], most: [], cog: [] };
  const models = Array.isArray(d.models) ? d.models : [];
  // S3-P1: Package stage reads bid-manifest completeness (fail-soft — with
  // meta/designs still loading the pct is computed over what's cached).
  const bidMan = _bidManifestFor(d);

  // DOS completion across ALL stages reached so far (mirrors detail KPI).
  const dosPct = _dosCompletionFor(d).pct;

  const smartLabel = (n, noun) => n === 0 ? `Start ${noun} →` : (n === 1 ? `Open →` : `View ${n} →`);
  const dot = (n) => `<span style="width:9px;height:9px;border-radius:50%;flex-shrink:0;background:${n > 0 ? 'var(--c-success)' : 'var(--ies-gray-200)'};"></span>`;

  // BW (2026-07-23): rail hydration flash. For real deals the designs cache
  // (_designScenariosByDeal) is only populated by _hydrateDealDetail's async
  // Promise.all, so first paint showed a false "0" on Size / Labor / Network
  // and then flashed to the real counts on the hydrate re-render. While the
  // cache has no entry yet, render a muted '—' in the count pill, keep the
  // stage dot unlit (railCount('—') is never > 0), and hold the neutral
  // secondary "Open →" button so the primary "Start … →" CTA can't flash
  // either. Demo deals never hydrate (_hydrateDealDetail bails on
  // !_isRealDealId and nothing else seeds the Map for them), so a bare
  // `.has()` check would pin demos on '—' forever — their empty counts are
  // authoritative immediately, hence the _isRealDealId gate. No extra
  // plumbing: the existing hydrate re-render flips '—' to the real counts.
  const designsLoading = _isRealDealId(d.id) && !_designScenariosByDeal.has(d.id);
  const railCount = (n) => designsLoading ? '—' : n;
  const toolBtn = (n, noun, route) =>
    `<button class="hub-btn hub-btn-sm ${designsLoading || n ? 'hub-btn-secondary' : 'hub-btn-primary'}" data-action="launch-tool" data-tool-route="${route}">${designsLoading ? 'Open →' : smartLabel(n, noun)}</button>`;

  const stages = [
    { key: 'scope',   name: 'Scope',   sub: 'Deal basics · DOS',   count: null,
      dotHtml: `<span style="width:9px;height:9px;border-radius:50%;flex-shrink:0;background:${dosPct >= 100 ? 'var(--c-success)' : dosPct > 0 ? '#eab308' : 'var(--ies-gray-200)'};"></span>`,
      countTxt: `DOS ${dosPct}%`,
      btn: `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-detail-tab="dos">Open DOS →</button>` },
    { key: 'size',    name: 'Size',    sub: 'CUBE · warehouse sizing',    count: railCount(ds.wsc.length),
      btn: toolBtn(ds.wsc.length, 'sizing', 'designtools/warehouse-sizing') },
    { key: 'labor',   name: 'Labor',   sub: 'MOST · labor standards',      count: railCount(ds.most.length),
      btn: toolBtn(ds.most.length, 'labor std', 'designtools/most-standards') },
    { key: 'cost',    name: 'Cost',    sub: 'COST · cost model',          count: models.length,
      btn: models.length === 0
        ? `<button class="hub-btn hub-btn-sm hub-btn-primary" data-action="create-cost-model" data-deal-id="${escapeAttr(d.id)}">Start cost model →</button>`
        : models.length === 1
          ? `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="open-cost-model-id" data-model-id="${escapeAttr(models[0].id)}">Open →</button>`
          : `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="choose-cost-model" data-deal-id="${escapeAttr(d.id)}">View ${models.length} →</button>` },
    // S2 (2026-07-22, Brock ruling): Network = COG + NetOpt. C1 (Brock
    // ruling s3, supersedes the s2 Fleet-off-rail ruling): Fleet joins the
    // Network stage too. Smart button keeps the existing routing (COG wins
    // ties/empties; NetOpt when it alone has scenarios) with one addition:
    // when ONLY Fleet has scenarios, "Open →" routes to Fleet instead of
    // lying about an empty COG.
    { key: 'network', name: 'Network', sub: 'ORBIT · network siting',
      // 2026-12-07: FLEET is shelved from the UI, so its scenarios no longer
      // count toward the Network stage (routing below kept for old deals).
      count: railCount(ds.cog.length + (ds.netopt || []).length),
      btn: (() => {
        const n = ds.cog.length + (ds.netopt || []).length;
        const route = ds.cog.length === 0 && (ds.netopt || []).length > 0
          ? 'designtools/network-opt'
          : ds.cog.length === 0 && (ds.netopt || []).length === 0 && (ds.fleet || []).length > 0
            ? 'designtools/fleet-modeler'
            : 'designtools/center-of-gravity';
        return toolBtn(n, 'network', route);
      })() },
    // S3-P1 (2026-07-22): Package stage = bid-manifest completeness (was an
    // artifacts count). The count slot shows the manifest pct; the dot goes
    // green only at 100% bid-ready.
    { key: 'package', name: 'Package', sub: 'Manifest · Exec Summary', count: null,
      dotHtml: `<span style="width:9px;height:9px;border-radius:50%;flex-shrink:0;background:${bidMan.pct >= 100 ? 'var(--c-success)' : bidMan.pct > 0 ? 'var(--c-warn)' : 'var(--ies-gray-200)'};"></span>`,
      countTxt: `${bidMan.pct}%`,
      btn: `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-detail-tab="package">Open package →</button>` },
  ];

  return `
    <div class="hub-card" style="padding:0;margin-bottom:16px;overflow:hidden;">
      <div style="padding:12px 16px;border-bottom:1px solid var(--ies-gray-100);display:flex;align-items:center;justify-content:space-between;">
        <div class="u-13 u-bold">Workflow</div>
        <div class="u-cap u-faint">Scenarios launched here open pre-bound to this deal</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);">
        ${stages.map((st, i) => `
          <div style="padding:12px 14px;${i < 5 ? 'border-right:1px solid var(--ies-gray-100);' : ''}display:flex;flex-direction:column;gap:6px;min-width:0;">
            <div style="display:flex;align-items:center;gap:7px;">
              ${st.dotHtml || dot(st.count)}
              <span style="font-size:12.5px;font-weight:700;">${st.name}</span>
              <span style="margin-left:auto;font-size:10.5px;color:var(--ies-gray-400);background:var(--ies-gray-50);border-radius:10px;padding:1px 7px;white-space:nowrap;">${st.countTxt != null ? st.countTxt : st.count}</span>
            </div>
            <div style="font-size:10.5px;color:var(--ies-gray-400);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${st.sub}</div>
            <div>${st.btn}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/**
 * UX-1 D1p2-A (2026-07-03): terminal-outcome dialog. Writes deal_outcomes
 * (schema applied 2026-07-03) + reflects status on deal_deals. Bid Y1
 * numbers prefill from the deal header so the calibration loop starts with
 * the bid-of-record even if nobody edits a field.
 */
function _openOutcomeDialog(kind) {
  const d = selectedDeal;
  if (!rootEl || !d) return;
  rootEl.querySelector('#dm-outcome-dialog')?.remove();
  const rev = Number(d.revenue) || 0;
  const margin = Number(d.margin) || 0;
  const cost = rev > 0 ? rev * (1 - margin / 100) : 0;
  const REASONS = ['price','service_level','geography','incumbent_relationship','capability_gap','timing','political','undisclosed','other'];
  const title = kind === 'won' ? 'Mark deal Won' : kind === 'lost' ? 'Mark deal Lost' : 'Close deal (Withdrawn / No decision)';
  const accent = kind === 'won' ? '#16a34a' : kind === 'lost' ? '#dc2626' : '#6b7280';
  const overlay = document.createElement('div');
  overlay.id = 'dm-outcome-dialog';
  overlay.setAttribute('data-hub-overlay', '');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:1000;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:20px;width:600px;max-width:94vw;max-height:88vh;overflow:auto;box-shadow:0 8px 32px rgba(0,0,0,0.2);border-top:4px solid ${accent};">
      <div style="font-size:16px;font-weight:800;margin-bottom:2px;">${title}</div>
      <div style="font-size:12px;color:var(--ies-gray-400);margin-bottom:14px;">${escapeHtml(d.name)} · ${escapeHtml(d.client)} — this records the outcome for the win/loss calibration loop.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;font-size:13px;">
        ${kind === 'withdrawn' ? `
        <label style="display:flex;flex-direction:column;gap:4px;">Outcome
          <select id="oc-outcome" class="hub-input"><option value="withdrawn">Withdrawn (we pulled out)</option><option value="no_decision">No decision (customer went dark)</option></select>
        </label>` : ''}
        <label style="display:flex;flex-direction:column;gap:4px;">Reason
          <select id="oc-reason" class="hub-input"><option value="">— pick one —</option>${REASONS.map(r => `<option value="${r}">${r.replace(/_/g, ' ')}</option>`).join('')}</select>
        </label>
        ${kind === 'lost' ? `
        <label style="display:flex;flex-direction:column;gap:4px;">Lost to (competitor)
          <input id="oc-competitor" class="hub-input" placeholder="e.g. DHL, Ryder, in-house">
        </label>` : ''}
        ${kind === 'won' ? `
        <label style="display:flex;flex-direction:column;gap:4px;">Go-live date
          <input id="oc-golive" type="date" class="hub-input">
        </label>` : ''}
        <label style="display:flex;flex-direction:column;gap:4px;">Bid Y1 revenue ($)
          <input id="oc-rev" type="number" class="hub-input" value="${rev ? Math.round(rev) : ''}">
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;">Bid Y1 cost ($)
          <input id="oc-cost" type="number" class="hub-input" value="${cost ? Math.round(cost) : ''}">
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;grid-column:1 / -1;">Reason detail
          <textarea id="oc-detail" class="hub-input" rows="2" placeholder="The nuance the category can't hold"></textarea>
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;grid-column:1 / -1;">Notes
          <textarea id="oc-notes" class="hub-input" rows="2"></textarea>
        </label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button class="hub-btn hub-btn-sm hub-btn-secondary" id="oc-cancel">Cancel</button>
        <button class="hub-btn hub-btn-sm hub-btn-primary" id="oc-save" style="background:${accent};border-color:${accent};">Record outcome</button>
      </div>
    </div>
  `;
  rootEl.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#oc-cancel')?.addEventListener('click', close);
  overlay.querySelector('#oc-save')?.addEventListener('click', async () => {
    const val = (sel) => overlay.querySelector(sel)?.value?.trim() || '';
    const outcome = kind === 'withdrawn' ? (val('#oc-outcome') || 'withdrawn') : kind;
    const bidRev = Number(val('#oc-rev'));
    const bidCost = Number(val('#oc-cost'));
    const bidMargin = (Number.isFinite(bidRev) && bidRev > 0 && Number.isFinite(bidCost))
      ? ((bidRev - bidCost) / bidRev) * 100 : null;
    try {
      const row = await api.recordDealOutcome(d.id, {
        outcome,
        reason_category: val('#oc-reason') || null,
        reason_detail: val('#oc-detail') || null,
        competitor_won_to: kind === 'lost' ? (val('#oc-competitor') || null) : null,
        go_live_date: kind === 'won' ? (val('#oc-golive') || null) : null,
        bid_y1_revenue: Number.isFinite(bidRev) && bidRev > 0 ? bidRev : null,
        bid_y1_cost: Number.isFinite(bidCost) && bidCost > 0 ? bidCost : null,
        bid_y1_margin_pct: bidMargin,
        notes: val('#oc-notes') || null,
      });
      _outcomeByDeal.set(d.id, row);
      close();
      showToast(`Outcome recorded: ${outcome.toUpperCase()}.`, 'success');
      renderDetail();
    } catch (err) {
      console.error('[deal-mgmt] recordDealOutcome failed', err);
      showToast('Could not record outcome: ' + err.message, 'error');
    }
  });
}

/**
 * UX-1 D1p2 helper: the deal's MSA-shape scenario rows, filtered to ★-in-bid
 * when any are marked (the double-count fix — rollups stop summing every
 * linked scenario the moment one ★ exists).
 */
function _binderSites(d) {
  const rows = _msaSitesByDeal.get(d.id) || [];
  const starred = rows.filter(r => r.inBid);
  return { sites: starred.length ? starred : rows, usingBid: starred.length > 0, all: rows };
}

/** UX-1 D1p2-C: Financials tab — MSA Summary merged in (real engine math). */
function renderDealFinancialsMsa() {
  const d = selectedDeal;
  if (!d.isReal) return renderDealFinancials();
  const { sites, usingBid, all } = _binderSites(d);
  if (all.length === 0) {
    return `<div class="hub-card" style="padding:32px;text-align:center;color:var(--ies-gray-500);font-size:13px;">
      ${_msaSitesByDeal.has(d.id) ? 'No cost-model scenarios linked to this deal yet — start one from the Workflow rail.' : 'Loading deal financials…'}
    </div>`;
  }
  const fin = msaCalc.computeDealFinancials(sites, d.contractTermYears || 5);
  const money = (n) => '$' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.round(n).toLocaleString('en-US'));
  const byId = new Map(sites.map(sx => [sx.costModelId, msaCalc.computeSiteFinancials(sx)]));
  return `
    <div class="hub-card" style="padding:16px;margin-bottom:16px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <div class="u-13 u-bold">Deal P&amp;L ${usingBid ? '<span style="color:var(--c-success);font-size:11px;font-weight:700;">★ in-bid scenarios only</span>' : '<span style="color:var(--ies-gray-400);font-size:11px;">all linked scenarios — mark ★ in bid on Site Details to pin the bid set</span>'}</div>
        <div class="u-cap u-faint">${sites.length} scenario${sites.length === 1 ? '' : 's'} · ${d.contractTermYears || 5}-yr term · steady-state annual basis from each starred COST model · escalation: ${fin.perSiteEscalation ? 'per model' : '3% / 3% default'}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;">
        ${[['Revenue', money(fin.totalAnnualRevenue)], ['Cost', money(fin.totalAnnualCost)],
           ['Gross margin', fin.grossMarginPct.toFixed(1) + '%'], ['EBITDA', fin.ebitdaPct.toFixed(1) + '%'],
           ['NPV', money(fin.npv)], ['Payback', fin.paybackMonths > 0 ? Math.round(fin.paybackMonths) + ' mo' : '—'],
           ['IRR', Number.isFinite(fin.irr) && fin.irr !== 0 ? (fin.irr * 100).toFixed(1) + '%' : '—'],
           ['Startup', money(fin.totalStartupCost)]].map(([l, v]) => `
          <div class="hub-kpi-tile"><div class="hub-kpi-tile__label">${l}</div><div class="hub-kpi-tile__value" style="font-size:16px;">${v}</div></div>`).join('')}
      </div>
    </div>
    <div class="hub-card" style="padding:0;overflow-x:auto;">
      <table class="u-table">
        <thead><tr style="background:var(--ies-gray-50);font-size:11px;color:var(--ies-gray-400);">
          <th style="text-align:left;padding:10px 16px;">Scenario</th>
          <th style="text-align:right;padding:10px 12px;">Revenue</th>
          <th style="text-align:right;padding:10px 12px;">Cost</th>
          <th style="text-align:right;padding:10px 12px;">Margin</th>
          <th style="text-align:right;padding:10px 12px;">SF</th>
          <th style="text-align:right;padding:10px 16px;">$/SF</th>
        </tr></thead>
        <tbody>
          ${sites.map(sx => { const f = byId.get(sx.costModelId); return `
            <tr style="border-top:1px solid var(--ies-gray-100);">
              <td style="padding:9px 16px;font-weight:600;">${sx.inBid ? '<span style="color:var(--c-success);">★</span> ' : ''}${escapeHtml(sx.name)}</td>
              <td style="padding:9px 12px;text-align:right;">${money(f.annualRevenue)}${f.revenueSource === 'estimate' ? ' <span title="Markup-heuristic estimate — this model has never been saved through the Cost Model engine. Save it in CM to replace this with engine pricing." style="font-size:10px;font-weight:700;color:var(--c-warn-deep);background:var(--c-warn-bg);border-radius:8px;padding:1px 6px;vertical-align:middle;">est</span>' : ''}</td>
              <td style="padding:9px 12px;text-align:right;">${money(f.annualCost)}</td>
              <td style="padding:9px 12px;text-align:right;font-weight:600;">${f.grossMarginPct.toFixed(1)}%</td>
              <td style="padding:9px 12px;text-align:right;">${(sx.sqft || 0).toLocaleString()}</td>
              <td style="padding:9px 16px;text-align:right;">${sx.sqft > 0 ? '$' + (f.annualRevenue / sx.sqft).toFixed(2) : '—'}</td>
            </tr>`; }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/** UX-1 D1p2-C: Sensitivity tab — MSA grid (cost ±10% × margin ±3pts). */
function renderDealSensitivity() {
  const d = selectedDeal;
  const { sites, usingBid } = _binderSites(d);
  if (!d.isReal || sites.length === 0) {
    return `<div class="hub-card" style="padding:32px;text-align:center;color:var(--ies-gray-500);font-size:13px;">Link cost-model scenarios to run sensitivity.</div>`;
  }
  const sens = msaCalc.calcDealSensitivity(sites, { years: d.contractTermYears || 5 });
  const cellColor = (e) => e >= 12 ? '#dcfce7' : e >= 8 ? '#fef9c3' : '#fee2e2';
  return `
    <div class="hub-card u-p-4">
      <div style="font-size:13px;font-weight:700;margin-bottom:4px;">EBITDA % sensitivity ${usingBid ? '<span style="color:var(--c-success);font-size:11px;">★ in-bid set</span>' : ''}</div>
      <div style="font-size:11px;color:var(--ies-gray-400);margin-bottom:12px;">Rows: target margin shift (pts) · Columns: annual cost flex (%)</div>
      <table style="border-collapse:collapse;font-size:12.5px;">
        <thead><tr><th style="padding:6px 10px;"></th>${sens.xRange.map(x => `<th style="padding:6px 14px;font-size:11px;color:var(--ies-gray-500);">cost ${x > 0 ? '+' : ''}${x}%</th>`).join('')}</tr></thead>
        <tbody>
          ${sens.grid.map((row, yi) => `
            <tr>
              <td style="padding:6px 10px;font-size:11px;color:var(--ies-gray-500);font-weight:700;">margin ${sens.yRange[yi] > 0 ? '+' : ''}${sens.yRange[yi]}pt</td>
              ${row.map(c => `<td style="padding:8px 14px;text-align:center;background:${cellColor(c.ebitdaPct)};border:1px solid #fff;font-weight:${c.x === 0 && c.y === 0 ? '800' : '500'};">${c.ebitdaPct.toFixed(1)}%<div style="font-size:10px;color:var(--ies-gray-500);">${c.grade}</div></td>`).join('')}
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
}

/** UX-1 D1p2-C: Compare tab — two scenarios side by side (MSA Compare merged in). */
function renderDealCompare() {
  const d = selectedDeal;
  const { all } = _binderSites(d);
  if (!d.isReal || all.length < 2) {
    return `<div class="hub-card" style="padding:32px;text-align:center;color:var(--ies-gray-500);font-size:13px;">Need at least two linked scenarios to compare.</div>`;
  }
  if (!_cmpSiteA || !all.some(r => r.costModelId === _cmpSiteA)) _cmpSiteA = all[0].costModelId;
  if (!_cmpSiteB || !all.some(r => r.costModelId === _cmpSiteB)) _cmpSiteB = (all.find(r => r.costModelId !== _cmpSiteA) || all[1]).costModelId;
  const A = all.find(r => r.costModelId === _cmpSiteA);
  const B = all.find(r => r.costModelId === _cmpSiteB);
  const fA = msaCalc.computeSiteFinancials(A);
  const fB = msaCalc.computeSiteFinancials(B);
  const money = (n) => '$' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.round(n).toLocaleString('en-US'));
  const pick = (id, slot) => `
    <select class="hub-input" data-cmp-slot="${slot}" style="max-width:280px;">
      ${all.map(r => `<option value="${escapeAttr(r.costModelId)}" ${r.costModelId === id ? 'selected' : ''}>${escapeHtml(r.name)}${r.inBid ? ' ★' : ''}</option>`).join('')}
    </select>`;
  const row = (label, va, vb, fmt = (x) => x) => {
    const better = typeof va === 'number' && typeof vb === 'number' && va !== vb ? (va > vb ? 'a' : 'b') : null;
    return `<tr style="border-top:1px solid var(--ies-gray-100);">
      <td style="padding:8px 16px;color:var(--ies-gray-500);">${label}</td>
      <td style="padding:8px 12px;text-align:right;font-weight:${better === 'a' ? '800' : '500'};">${fmt(va)}</td>
      <td style="padding:8px 16px;text-align:right;font-weight:${better === 'b' ? '800' : '500'};">${fmt(vb)}</td>
    </tr>`;
  };
  return `
    <div class="hub-card u-p-4">
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:14px;flex-wrap:wrap;">
        <div class="u-13 u-bold">Compare scenarios</div>
        ${pick(_cmpSiteA, 'a')} <span class="u-faint">vs</span> ${pick(_cmpSiteB, 'b')}
      </div>
      <table class="u-table">
        <thead><tr style="background:var(--ies-gray-50);font-size:11px;color:var(--ies-gray-400);">
          <th style="text-align:left;padding:8px 16px;">Metric</th>
          <th style="text-align:right;padding:8px 12px;">${escapeHtml(A.name)}</th>
          <th style="text-align:right;padding:8px 16px;">${escapeHtml(B.name)}</th>
        </tr></thead>
        <tbody>
          ${row('Annual revenue', fA.annualRevenue, fB.annualRevenue, money)}
          ${row('Annual cost', fA.annualCost, fB.annualCost, money)}
          ${row('Margin %', fA.grossMarginPct, fB.grossMarginPct, (x) => x.toFixed(1) + '%')}
          ${row('Facility SF', A.sqft || 0, B.sqft || 0, (x) => x.toLocaleString())}
          ${row('Startup cost', A.startupCost || 0, B.startupCost || 0, money)}
          ${row('Rev $/SF', A.sqft > 0 ? fA.annualRevenue / A.sqft : 0, B.sqft > 0 ? fB.annualRevenue / B.sqft : 0, (x) => x > 0 ? '$' + x.toFixed(2) : '—')}
        </tbody>
      </table>
      <div style="margin-top:10px;font-size:11px;color:var(--ies-gray-400);">Bold = better of the pair. Engine: Multi-Site calc (computeSiteFinancials).</div>
    </div>
  `;
}

// ============================================================
// S3-P1 — PACKAGE TAB (2026-07-22: bid manifest station)
// One pure readiness formula (calc.computeBidManifest) renders the
// completeness meter, grouped checklist, review toggles, and exec summary.
// All persistence lands on deal_bid_meta via api.getBidMeta/saveBidMeta.
// ============================================================

const MANIFEST_GROUP_LABELS = [
  ['sites', 'Sites & ★'],
  ['economics', 'Economics'],
  ['narrative', 'Narrative'],
  ['reviews', 'Reviews'],
];

/** Compute the deal's bid manifest from cached detail state. Every input is
 *  fail-soft: missing designs/strategy/meta simply read as empty — the pure
 *  calc never throws — so the rail can render a meaningful pct pre-hydrate. */
function _bidManifestFor(d) {
  const msaRows = _msaSitesByDeal.get(d.id) || [];
  // The deal's model summaries drop total_annual_revenue; the MSA-shape rows
  // (same cost_model_projects set) carry it as annualRevenue — join by id so
  // the engine-priced item reads the CM-stamped revenue.
  const revById = new Map(msaRows.map(r => [String(r.costModelId), Number(r.annualRevenue) || 0]));
  const models = (d.models || []).map(m => ({
    id: m.id,
    site_id: m.site_id ?? null,
    total_annual_revenue: revById.get(String(m.id)) ?? 0,
  }));
  return dmCalc.computeBidManifest({
    sites: d.sites || [],
    models,
    designs: _designScenariosByDeal.get(d.id) || null,
    strategy: _strategyRowByDeal.get(d.id) || null,
    meta: _bidMetaByDeal.get(d.id) || null,
  });
}

/** Lazy meta fetch for the Package tab — covers entry paths that skipped
 *  _hydrateDealDetail (or a failed hydrate). getBidMeta is fail-soft null. */
function _ensureBidMeta() {
  const d = selectedDeal;
  if (!d || _bidMetaLoaded.has(d.id) || !_isRealDealId(d.id)) return;
  const dealId = d.id;
  api.getBidMeta(dealId).then(row => {
    _bidMetaLoaded.add(dealId);
    _bidMetaByDeal.set(dealId, row || null);
    if (viewMode === 'detail' && selectedDeal?.id === dealId && detailTab === 'package') {
      renderDetailContent();
    }
  });
}

/** Optimistic deal_bid_meta save: local cache first, re-render, then persist
 *  (real deals only — demo deals stay in-memory, matching strategy). Rollback
 *  + error toast on failure; subtle 'Saved' toast on success. */
function _saveBidMetaField(patch) {
  const d = selectedDeal;
  if (!d) return;
  const dealId = d.id;
  const prev = _bidMetaByDeal.get(dealId) || null;
  const next = {
    deal_id: dealId,
    exec_summary:   prev?.exec_summary ?? '',
    submission_due: prev?.submission_due ?? null,
    manual_checks:  prev?.manual_checks ?? {},
  };
  if ('execSummary' in patch)   next.exec_summary   = patch.execSummary ?? '';
  if ('submissionDue' in patch) next.submission_due = patch.submissionDue ?? null;
  if ('manualChecks' in patch)  next.manual_checks  = patch.manualChecks ?? {};
  _bidMetaByDeal.set(dealId, next);
  renderDetailContent();
  if (!_isRealDealId(dealId)) return;
  api.saveBidMeta(dealId, patch).then(row => {
    _bidMetaByDeal.set(dealId, row || next);
    _bidMetaLoaded.add(dealId);
    showToast('Saved', 'success');
  }).catch(err => {
    console.warn('[deal-mgmt] saveBidMeta failed', err);
    _bidMetaByDeal.set(dealId, prev);
    if (viewMode === 'detail' && selectedDeal?.id === dealId && detailTab === 'package') {
      renderDetailContent();
    }
    showToast('Save failed: ' + (err?.message || err), 'error');
  });
}

// ============================================================
// S3-P2-a — "MARK AS SUBMITTED" (2026-07-23: bid of record)
// The explicit submit action is THE friction point (Brock's ruling):
// enabled only at manifest 100%, confirms (danger), then stamps ONE
// immutable deal_bid_snapshots row via api.submitBid. Snapshots cache in
// _bidSnapshotsByDeal (newest first) — hydrate fetches them on detail
// entry; _ensureBidSnapshots covers Package-tab entry paths that skipped
// hydrate. All fetches fail-soft: no snapshot data never breaks the tab.
// ============================================================

/** Σ★ money format, matching the header KPI ('$4.2M'); '—' when unknown. */
function _fmtSigmaStar(v) {
  const n = Number(v);
  return Number.isFinite(n) ? '$' + (n / 1e6).toFixed(1) + 'M' : '—';
}

function _fmtSnapDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString(); } catch { return '—'; }
}

/** Lazy snapshot fetch for the Package tab — same pattern as _ensureBidMeta
 *  (fail-soft; listBidSnapshots never rejects). Also patches the header chip. */
function _ensureBidSnapshots() {
  const d = selectedDeal;
  if (!d || _bidSnapshotsLoaded.has(d.id) || !_isRealDealId(d.id)) return;
  const dealId = d.id;
  api.listBidSnapshots(dealId).then(rows => {
    _bidSnapshotsLoaded.add(dealId);
    _bidSnapshotsByDeal.set(dealId, Array.isArray(rows) ? rows : []);
    if (viewMode === 'detail' && selectedDeal?.id === dealId) {
      _refreshSubmittedChip();
      if (detailTab === 'package') renderDetailContent();
    }
  });
}

/** Header "Submitted" chip — '' when no snapshot exists (the #dm-submitted-chip
 *  wrapper is display:contents, so absence costs zero layout). */
function _submittedChipHtml(d) {
  const snaps = _bidSnapshotsByDeal.get(d?.id) || [];
  if (!snaps.length) return '';
  const when = _fmtSnapDate(snaps[0]?.submitted_at);
  return `<span title="Bid of record v${snaps.length} — submitted ${escapeAttr(when)} · Σ★ ${escapeAttr(_fmtSigmaStar(snaps[0]?.y1_revenue))}"
    style="display:inline-flex;align-items:center;padding:5px 12px;border-radius:14px;font-size:11px;font-weight:800;letter-spacing:.03em;background:var(--c-success-bg);color:var(--c-success-ink);white-space:nowrap;">Submitted</span>`;
}

/** Patch the header chip in place (async snapshot loads / post-submit). */
function _refreshSubmittedChip() {
  const el = rootEl?.querySelector('#dm-submitted-chip');
  if (el && selectedDeal) el.innerHTML = _submittedChipHtml(selectedDeal);
}

/** Assemble the snapshot fields from the SAME live data the Package tab
 *  renders: _bidManifestFor's manifest, the msa-row revenue join (the
 *  _recomputeDealRollup seam), cached bid meta and raw strategy row. Pure —
 *  msaCalc.buildBidSnapshotPayload does all the math. */
function _buildSubmitFields(d) {
  const man = _bidManifestFor(d);
  const revById = new Map((_msaSitesByDeal.get(d.id) || [])
    .map(r => [String(r.costModelId), Number(r.annualRevenue) || 0]));
  const models = (d.models || []).map(m =>
    (m.total_annual_revenue === undefined && revById.has(String(m.id)))
      ? { ...m, total_annual_revenue: revById.get(String(m.id)) }
      : m);
  return msaCalc.buildBidSnapshotPayload({
    deal: d,
    manifest: man,
    bidMeta: _bidMetaByDeal.get(d.id) || null,
    sites: d.sites || [],
    models,
    strategy: _strategyRowByDeal.get(d.id) || null,
  });
}

/** True when the CURRENT manifest pct or Σ★ differs from the latest
 *  snapshot's — this is what makes re-submission discoverable. Compares the
 *  same builder output submitBid would stamp, so rounding is consistent. */
function _bidDriftedSince(d, latest) {
  if (!latest) return false;
  const cur = _buildSubmitFields(d);
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
  if (num(cur.manifest_pct) !== num(latest.manifest_pct)) return true;
  const a = num(cur.y1_revenue), b = num(latest.y1_revenue);
  if ((a == null) !== (b == null)) return true;
  return a != null && b != null && Math.abs(a - b) > 0.005;
}

/** "Mark as submitted" click — gate re-check, danger confirm, submitBid,
 *  cache prepend, toast, full detail re-render (header chip + tab). */
async function _onSubmitBid() {
  const d = selectedDeal;
  if (!d) return;
  const man = _bidManifestFor(d);
  const remaining = Math.max(0, (man.requiredTotal || 0) - (man.requiredDone || 0));
  if (!(man.requiredTotal > 0 && remaining === 0)) {
    showToast(`Complete the bid manifest to submit — ${remaining} required item(s) remaining.`, 'warning');
    return;
  }
  if (!_isRealDealId(d.id)) {
    showToast('Demo deal — bid submissions are not recorded.', 'warning');
    return;
  }
  const fields = _buildSubmitFields(d);
  const ok = await showConfirm(
    `Mark this bid as submitted?\n\nThis stamps an immutable bid-of-record snapshot (Σ★ ${_fmtSigmaStar(fields.y1_revenue)} · ${Number(fields.manifest_pct) || 0}% manifest) used to calibrate bid vs. outcome. You can submit again later if the bid changes — each submission is kept.`,
    { danger: true, okLabel: 'Mark as submitted' }
  );
  if (!ok) return;
  const dealId = d.id;
  try {
    const row = await api.submitBid(dealId, fields);
    const list = [row, ...(_bidSnapshotsByDeal.get(dealId) || [])];
    _bidSnapshotsByDeal.set(dealId, list);
    _bidSnapshotsLoaded.add(dealId);
    showToast(`Bid submitted — snapshot #${list.length} stamped.`, 'success');
    if (viewMode === 'detail' && selectedDeal?.id === dealId) renderDetail();
  } catch (err) {
    console.error('[deal-mgmt] submitBid failed', err);
    showToast('Submit failed: ' + (err?.message || err), 'error');
  }
}

/** P2-b — "Generate binder" click: build the binder model from the SAME
 *  _buildSubmitFields payload the submit path stamps, open a print popup
 *  (cost-model _openReviewDoc pattern: window.open + document.write), then
 *  record provenance as a deal_artifacts row (kind:'binder') — fail-soft;
 *  the binder is already open even if the write fails. Works at ANY
 *  manifest pct (the pure module watermarks DRAFT <100%); generation
 *  never writes a bid snapshot. Demo deals open the read-only doc but
 *  skip the write.
 *  @param {'customer'|'elt'} variant */
function _openBinderDoc(variant) {
  const d = selectedDeal;
  if (!d) return;
  let fields;
  try {
    fields = _buildSubmitFields(d);
    const model = binder.buildBinderModel({
      payload: fields.payload,
      variant,
      generatedAt: new Date().toISOString(),
    });
    const win = window.open('', '_blank');
    if (!win) {
      showToast('Popup blocked — allow popups for this site to open the binder.', 'warning');
      return;
    }
    win.document.write(binder.renderBinderHtml(model));
    win.document.close();
  } catch (err) {
    console.error('[deal-mgmt] binder generation failed', err);
    showToast('Binder generation failed: ' + (err?.message || err), 'error');
    return;
  }
  const pct = fields.payload?.manifest?.pct ?? 0;
  const label = variant === 'elt' ? 'ELT Approval' : 'Customer Presentation';
  if (!_isRealDealId(d.id)) {
    showToast('Demo deal — binder opened; generation not recorded.', 'info');
    return;
  }
  const dealId = d.id;
  api.recordBinderGenerated(dealId, {
    variant,
    manifestPct: pct,
    snapshotId: (_bidSnapshotsByDeal.get(dealId) || [])[0]?.id ?? null,
  }).then(row => {
    // Surgical cache sync (same row shape openAddArtifactModal pushes);
    // re-render only when the Artifacts tab is the one on screen.
    const list = getArtifacts(dealId);
    list.push({
      id: row.id, kind: row.kind, name: row.name, ref: row.ref || '',
      updated: row.updated_at ? String(row.updated_at).slice(0, 10) : new Date().toISOString().slice(0, 10),
    });
    if (viewMode === 'detail' && selectedDeal?.id === dealId && detailTab === 'artifacts') renderDetailContent();
  }).catch(err => {
    console.warn('[deal-mgmt] recordBinderGenerated failed (binder still opened)', err);
  });
  showToast(`Binder generated — ${label}${pct < 100 ? ' (DRAFT)' : ''}.`, 'success');
}

/** Bottom-of-Package-tab section: submitted state (badge + history + drift
 *  warning) and the gated "Mark as submitted" button. */
function _renderBidSubmitSection(d, man) {
  const snaps = _bidSnapshotsByDeal.get(d.id) || [];
  const latest = snaps[0] || null;
  const remaining = Math.max(0, (man.requiredTotal || 0) - (man.requiredDone || 0));
  const ready = man.requiredTotal > 0 && remaining === 0 && man.pct === 100;

  let submittedBlock = '';
  if (latest) {
    const drift = _bidDriftedSince(d, latest);
    const history = snaps.length > 1 ? `
      <div style="margin-top:10px;border-top:1px solid var(--ies-gray-100);padding-top:8px;">
        <div style="font-size:10px;font-weight:700;color:var(--ies-gray-400);text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px;">Submission history</div>
        ${snaps.map((r, i) => `
          <div class="u-faint" style="font-size:12px;padding:2px 0;">v${snaps.length - i} · ${escapeHtml(_fmtSnapDate(r.submitted_at))} · ${Number(r.manifest_pct) || 0}% manifest · Σ★ ${_fmtSigmaStar(r.y1_revenue)}</div>`).join('')}
      </div>` : '';
    submittedBlock = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:${drift ? '6px' : '12px'};">
        <span style="font-size:10px;font-weight:800;padding:3px 9px;border-radius:3px;background:var(--c-success-bg);color:var(--c-success-ink);letter-spacing:.04em;">SUBMITTED</span>
        <span style="font-size:13px;font-weight:600;">Submitted ${escapeHtml(_fmtSnapDate(latest.submitted_at))} · Σ★ ${_fmtSigmaStar(latest.y1_revenue)} at submission · v${snaps.length}</span>
      </div>
      ${drift ? `<div style="font-size:12px;font-weight:600;color:var(--c-warn-deep);margin-bottom:12px;">⚠ Deal has changed since last submission — submit again to restamp the bid of record.</div>` : ''}
      ${history}${history ? '<div style="height:10px;"></div>' : ''}`;
  }

  const gate = ready
    ? `<button class="hub-btn hub-btn-primary" data-action="submit-bid" title="Stamp the immutable bid-of-record snapshot">Mark as submitted</button>
       <div class="u-faint" style="font-size:12px;margin-top:6px;">Stamps an immutable bid-of-record snapshot used to calibrate bid vs. outcome. Each submission is kept.</div>`
    : `<button class="hub-btn hub-btn-primary" data-action="submit-bid" disabled style="opacity:.45;cursor:not-allowed;">Mark as submitted</button>
       <div class="u-faint" style="font-size:12px;margin-top:6px;">${escapeHtml(`Complete the bid manifest to submit — ${remaining} required item(s) remaining.`)}</div>`;

  // P2-b — binder buttons are ALWAYS enabled: below 100% the pure module
  // stamps a DRAFT watermark instead of gating.
  const binderCaption = man.pct >= 100
    ? 'Print-ready binder from the current bid package.'
    : 'Generates with a DRAFT watermark until the manifest reaches 100%.';
  const binderRow = `
      <div style="margin-top:14px;border-top:1px solid var(--ies-gray-100);padding-top:12px;">
        <div style="font-size:11px;font-weight:700;color:var(--ies-gray-500);text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px;">Bid binder</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="generate-binder" data-variant="customer" title="Open the customer-facing binder in a print window">Customer Presentation</button>
          <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="generate-binder" data-variant="elt" title="Open the internal ELT approval binder in a print window">ELT Approval</button>
        </div>
        <div class="u-faint" style="font-size:12px;margin-top:6px;">${escapeHtml(binderCaption)}</div>
      </div>`;

  return `
    <div class="hub-card" style="padding:16px;margin-top:16px;">
      <div style="font-size:13px;font-weight:700;margin-bottom:10px;">Bid of record</div>
      ${submittedBlock}
      ${gate}
      ${binderRow}
    </div>`;
}

function _manifestStatusChip(status) {
  if (status === 'done') {
    return '<span class="hub-badge hub-badge-green" style="min-width:24px;justify-content:center;">✓</span>';
  }
  if (status === 'partial') {
    return '<span class="hub-badge" style="background:var(--c-warn-bg);color:var(--c-warn-deep);min-width:24px;justify-content:center;">◐</span>';
  }
  return '<span class="hub-badge hub-badge-gray" style="min-width:24px;justify-content:center;">○</span>';
}

function renderPackageTab() {
  const d = selectedDeal;
  if (!d) return '';
  const man = _bidManifestFor(d);
  const meta = _bidMetaByDeal.get(d.id) || null;
  const metaPending = _isRealDealId(d.id) && !_bidMetaLoaded.has(d.id);
  const fill = man.pct >= 100 ? 'var(--c-success)' : 'var(--c-info)';

  const itemRow = (item) => {
    const isReview = item.group === 'reviews';
    const checked = isReview && item.status === 'done';
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--ies-gray-50);">
        ${_manifestStatusChip(item.status)}
        <div style="flex:1;min-width:0;">
          <span style="font-size:13px;font-weight:600;">${escapeHtml(item.label)}</span>
          ${item.required ? '' : '<span style="font-size:10px;font-weight:700;color:var(--ies-gray-400);border:1px solid var(--ies-gray-200);border-radius:10px;padding:1px 7px;margin-left:6px;vertical-align:1px;">optional</span>'}
          <div class="u-faint" style="font-size:12px;margin-top:1px;">${escapeHtml(item.detail || '')}</div>
        </div>
        ${isReview
          ? `<button class="hub-btn hub-btn-sm ${checked ? '' : 'hub-btn-secondary'}" data-action="toggle-manual-check" data-check-key="${escapeAttr(item.key)}"
               title="${checked ? 'Un-check this review' : 'Check this review off'}"
               style="${checked ? 'background:var(--c-success);border-color:var(--c-success);color:#fff;' : ''}">${checked ? '✓ Checked' : 'Mark done'}</button>`
          : (item.fixTab
              ? `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-detail-tab="${escapeAttr(item.fixTab)}">Open →</button>`
              : '')}
      </div>`;
  };

  const groupCards = MANIFEST_GROUP_LABELS.map(([g, label]) => {
    const rows = man.items.filter(i => i.group === g);
    if (!rows.length) return '';
    return `
      <div class="hub-card" style="padding:14px 16px;">
        <div style="font-size:11px;font-weight:700;color:var(--ies-gray-500);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px;">${label}</div>
        ${rows.map(itemRow).join('')}
      </div>`;
  }).join('');

  return `
    <div class="hub-card" style="padding:16px;margin-bottom:16px;">
      <div style="display:flex;align-items:flex-end;gap:18px;flex-wrap:wrap;">
        <div style="flex:1;min-width:240px;">
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px;">
            <span style="font-size:13px;font-weight:800;">Bid package readiness</span>
            <span style="font-size:13px;font-weight:700;color:${fill};">${man.pct}% bid-ready · ${man.requiredDone}/${man.requiredTotal} required items</span>
          </div>
          <div style="height:10px;background:var(--ies-gray-100);border-radius:5px;overflow:hidden;">
            <div style="width:${man.pct}%;height:100%;background:${fill};border-radius:5px;"></div>
          </div>
          ${metaPending ? '<div class="u-faint" style="font-size:12px;margin-top:6px;">Loading checklist state…</div>' : ''}
        </div>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;font-weight:700;color:var(--ies-gray-500);text-transform:uppercase;letter-spacing:.04em;">Submission due
          <input type="date" class="hub-input" data-bid-due value="${escapeAttr(man.dueDate || '')}" style="width:170px;">
        </label>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">
      ${groupCards}
    </div>

    <div class="hub-card" style="padding:16px;margin-top:16px;">
      <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Executive summary</div>
      <textarea class="hub-input" data-bid-exec rows="5"
        placeholder="One tight paragraph: what we're bidding, why we win, and the number."
        style="width:100%;resize:vertical;font-family:var(--font-ui);font-size:13px;line-height:1.5;">${escapeHtml(meta?.exec_summary || '')}</textarea>
      <div class="u-faint" style="font-size:12px;margin-top:6px;">Saves on blur — feeds the 'Executive summary written' item above.</div>
    </div>

    ${_renderBidSubmitSection(d, man)}
  `;
}

// ============================================================
// S1 — SITES TAB (2026-07-22, rulings #6/#7: Sites become real)
// Site cards + per-site ★ + Unassigned bucket + site detail page.
// ============================================================

const SITE_STATUS_META = {
  proposed:   { label: 'Proposed',   bg: 'var(--ies-gray-100)', ink: 'var(--ies-gray-600)' },
  evaluating: { label: 'Evaluating', bg: '#dbeafe',             ink: '#1e40af' },
  committed:  { label: 'Committed',  bg: '#dcfce7',             ink: '#166534' },
  dropped:    { label: 'Dropped',    bg: '#fee2e2',             ink: '#991b1b' },
};

function _siteStatusChip(status) {
  const m = SITE_STATUS_META[status] || SITE_STATUS_META.proposed;
  return `<span style="display:inline-flex;align-items:center;border-radius:14px;padding:2px 9px;font-size:11px;font-weight:600;background:${m.bg};color:${m.ink};">${m.label}</span>`;
}

/** S2 residue: is this site's displayed sqft the manual estimate? */
function _sqftIsEst(s) {
  return !!(s.sqftIsEstimate || (s.inBidModelId == null && Number(s.sqftEstimate) > 0 && s.sqft === s.sqftEstimate));
}

/** Scenario revenue estimate — the shared pure formula (calc.js). */
function _modelRevenueEst(m, fallbackMarginPct) {
  return dmCalc.modelRevenueEst(m, fallbackMarginPct);
}

// ── C2 (2026-07-22, engine-first Σ★ ruling): pricing-provenance badges ──
// Display must match mechanism: a ★ row priced by the markup heuristic
// (no engine-stamped total_annual_revenue) carries the repo-standard amber
// est pill wherever its revenue figure renders. Engine-priced rows never do.

const _EST_PILL_STYLE = 'font-size:10px;font-weight:700;color:var(--c-warn-deep);background:var(--c-warn-bg);border-radius:8px;padding:1px 6px;vertical-align:middle;';
const _HEUR_STAR_TIP = 'Markup-heuristic estimate — no engine-stamped revenue on the ★ scenario.';
// P2pre F3 (2026-07-23): flags a sqft total that includes at least one site
// still on its manual estimate (no ★ scenario stamping facility_sqft).
const _SQFT_EST_TIP = 'Includes site sq ft estimates — at least one site has no ★ scenario stamping its facility sq ft.';

/** Repo-standard amber est pill (leading space so it appends to a figure). */
function _estPill(title) {
  return ` <span title="${escapeAttr(title)}" style="${_EST_PILL_STYLE}">est</span>`;
}

/** P2pre F1 (2026-07-23) — grade ⓘ popover body. Explains the A–F chip from
 *  the calc's own breakdown (api carries computeDealScore's components /
 *  weights / thresholds through as d.scoreDetail). All values Number-coerced;
 *  grade escaped. Returns '' when the breakdown didn't survive to the deal. */
function _gradeInfoHtml(d) {
  const det = d && d.scoreDetail;
  if (!det || !det.components) return '';
  const c = det.components || {};
  const w = det.weights || {};
  const th = det.thresholds || {};
  const wPct = (k) => Math.round((Number(w[k]) || 0) * 100);
  const row = (label, val, k) => `
    <div style="display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:3px 0;">
      <span style="color:var(--ies-gray-600);">${label}</span>
      <span style="font-weight:700;white-space:nowrap;">${Math.round(Number(val) || 0)} · ×${wPct(k)}%</span>
    </div>`;
  const starred = Number(d.bidCoverage && d.bidCoverage.starred) || 0;
  return `
    <div style="font-size:13px;font-weight:800;margin-bottom:6px;">How this grade is computed</div>
    <div class="u-cap u-faint" style="margin-bottom:6px;">Each component normalized 0–100, then weighted:</div>
    ${row('Gross margin', c.marginScore, 'margin')}
    ${row('EBITDA', c.ebitdaScore, 'ebitda')}
    ${row('Payback', c.paybackScore, 'payback')}
    ${row('NPV', c.npvScore, 'npv')}
    <div style="border-top:1px solid var(--ies-gray-200);margin-top:8px;padding-top:8px;font-size:13px;font-weight:700;">
      Score ${Number(d.scoreNum) || 0} → ${escapeHtml(String(d.score))} · A≥${Number(th.A) || 90} B≥${Number(th.B) || 75} C≥${Number(th.C) || 60} D≥${Number(th.D) || 45}
    </div>
    <div style="font-size:13px;color:var(--ies-gray-500);margin-top:6px;">Scored from the deal's ★ scenarios${starred > 0 ? '' : ' (no ★ yet — using all attached scenarios)'}</div>
  `;
}

/** P2pre F2 (2026-07-23) — Sites-tab coverage banner text. Names the actual
 *  gap sites (active, no ★) instead of engine vocab ("non-dropped"), and says
 *  what each gap site is falling back to: its manual sq ft estimate, "no ★
 *  scenario yet" (scenarios exist, none starred), or "no scenarios yet".
 *  Returns '' when coverage is complete. Site names escapeHtml'd. */
function _rollupGapBanner(sites) {
  const active = (Array.isArray(sites) ? sites : []).filter(s => s.status !== 'dropped');
  const gaps = active.filter(s => s.inBidModelId == null);
  if (!active.length || !gaps.length) return '';
  const starred = active.length - gaps.length;
  const parts = gaps.map(s => {
    const name = escapeHtml(s.name || 'Unnamed site');
    const est = Number(s.sqftEstimate) || 0;
    if (est > 0) return `${name} is using its ${est.toLocaleString()} sq ft estimate`;
    return Number(s.modelCount) > 0 ? `${name} has no ★ scenario yet` : `${name} has no scenarios yet`;
  });
  return `${starred} of ${active.length} site${active.length === 1 ? '' : 's'} ${starred === 1 ? 'has' : 'have'} a ★ scenario. `
    + `${parts.join(', ')} — deal totals carry an <i>&nbsp;est&nbsp;</i> badge until every active site has a starred design (or is removed from the bid).`;
}

/**
 * Revenue provenance for a site's ★ scenario: 'cm-engine' | 'estimate',
 * or null when the site has no ★ (or provenance is not yet knowable).
 * Prefers the calc-stamped contract (computeStarRollup's siteSources, kept
 * on the deal by _recomputeDealRollup); falls back to the same precedence
 * rule the calc uses — engine-stamped total_annual_revenue > 0 wins — via
 * the model summary or the MSA-shape rows (which carry it as annualRevenue,
 * the same join _bidManifestFor uses).
 */
function _starRevenueSource(d, site) {
  if (!d || !site || site.inBidModelId == null) return null;
  const stamped = Array.isArray(d.siteSources)
    ? d.siteSources.find(x => String(x.siteId) === String(site.id))
    : null;
  if (stamped) return stamped.revenueSource;
  const m = (d.models || []).find(x => String(x.id) === String(site.inBidModelId));
  if (!m) return null;
  if (m.total_annual_revenue !== undefined) {
    return Number(m.total_annual_revenue) > 0 ? 'cm-engine' : 'estimate';
  }
  // Model summary drops total_annual_revenue — join the MSA rows. Before
  // hydrate lands we can't know, so return null (no badge) rather than guess.
  const msaRows = _msaSitesByDeal.get(d.id);
  if (!msaRows) return null;
  const row = msaRows.find(rw => String(rw.costModelId) === String(m.id));
  return Number(row?.annualRevenue) > 0 ? 'cm-engine' : 'estimate';
}

/** C2 contract: true when any contributing ★ is heuristic-priced. Reads the
 *  computeStarRollup stamp when present; derives per-site otherwise. */
function _anyHeuristicStar(d) {
  if (typeof d?.anyHeuristicStar === 'boolean') return d.anyHeuristicStar;
  return (Array.isArray(d?.sites) ? d.sites : [])
    .some(s => _starRevenueSource(d, s) === 'estimate');
}

/** Recompute the deal's Σ★ roll-up locally after a ★ / site / assignment
 *  change. Same pure formula the fetch path uses (calc.computeStarRollup) —
 *  legacy heuristic values pass through when no ★ exists. */
function _recomputeDealRollup(d) {
  // C2 engine-first: the deal's model summaries drop total_annual_revenue;
  // the MSA-shape rows for the same cost_model_projects carry it as
  // annualRevenue. Join by id (the _bidManifestFor seam) so the optimistic
  // roll-up prices — and stamps provenance — exactly like the engine rule.
  const revById = new Map((_msaSitesByDeal.get(d.id) || [])
    .map(r => [String(r.costModelId), Number(r.annualRevenue) || 0]));
  const modelById = new Map((d.models || []).map(m => [String(m.id),
    (m.total_annual_revenue === undefined && revById.has(String(m.id)))
      ? { ...m, total_annual_revenue: revById.get(String(m.id)) }
      : m,
  ]));
  const r = dmCalc.computeStarRollup(d.sites || [], modelById, { revenue: d.revenue, margin: d.margin });
  d.revenue = r.revenue;
  d.margin = r.margin;
  d.rollupFromStars = r.rollupFromStars;
  d.rollupIsEstimate = r.rollupIsEstimate;
  d.bidCoverage = r.bidCoverage;
  // C2 provenance contract (engine-first ruling): per-★-site revenueSource
  // + anyHeuristicStar drive the est badges.
  d.anyHeuristicStar = !!r.anyHeuristicStar;
  d.siteSources = Array.isArray(r.siteSources) ? r.siteSources : [];
}

function _scenarioChips(d, site, group) {
  return group.map(m => {
    const lbl = m.scenario_label || 'Baseline';
    const star = site.inBidModelId != null && String(site.inBidModelId) === String(m.id);
    return `<span style="display:inline-flex;align-items:center;gap:5px;border:1px solid ${star ? '#bbe5c8' : 'var(--ies-gray-200)'};background:${star ? '#e9f7ee' : '#fff'};border-radius:14px;padding:2px 4px 2px 10px;font-size:11px;margin:2px 4px 2px 0;">
      <a href="javascript:void(0)" data-action="open-cost-model-id" data-model-id="${escapeAttr(m.id)}" style="text-decoration:none;color:var(--ies-navy);font-weight:${star ? '700' : '500'};">${star ? '★ ' : ''}${escapeHtml(lbl)}</a>
      ${star ? '' : `<button data-action="mark-in-bid" data-model-id="${escapeAttr(m.id)}" title="Mark this scenario ★ in bid — the site and deal roll-ups will read it" style="border:none;background:var(--ies-gray-50);border-radius:10px;padding:1px 7px;font-size:10px;cursor:pointer;color:var(--ies-gray-500);">★?</button>`}
    </span>`;
  }).join('');
}

function renderDealSites() {
  const d = selectedDeal;
  const isReal = !!d.isReal;
  const sites = Array.isArray(d.sites) ? d.sites : [];

  // Drill-in: a selected site renders its detail page inside the tab pane.
  if (selectedSiteId) {
    const site = sites.find(s => String(s.id) === String(selectedSiteId));
    if (site) return renderSiteDetail(d, site);
    selectedSiteId = null;
  }

  const addBtn = isReal
    ? `<button class="hub-btn hub-btn-sm hub-btn-primary" data-action="add-site-to-deal" data-deal-id="${escapeAttr(d.id)}" title="Create a Site record under this deal">+ Add Site</button>`
    : '';

  // Demo deals keep the legacy derived rows (no deal_sites FK to hang off) —
  // render them read-only with the old shape.
  if (!isReal) {
    return `
      <div class="hub-card u-p-4">
        <div class="u-13 u-bold" style="margin-bottom:10px;">Sites (${sites.length})</div>
        ${sites.length === 0 ? '<div class="u-cap u-faint">No sites linked.</div>' : `
        <table class="u-table">
          <thead><tr class="u-th-rule"><th style="text-align:left;padding:8px;">Site</th><th style="text-align:left;padding:8px;">Market</th><th style="text-align:right;padding:8px;">Sq Ft</th></tr></thead>
          <tbody>${sites.map(s => `<tr style="border-bottom:1px solid var(--ies-gray-100);">
            <td style="padding:8px;font-weight:600;">${escapeHtml(s.name)}</td>
            <td style="padding:8px;color:var(--ies-gray-500);">${escapeHtml(s.market)}</td>
            <td style="padding:8px;text-align:right;">${(s.sqft || 0).toLocaleString()}</td></tr>`).join('')}</tbody>
        </table>`}
      </div>`;
  }

  const unassigned = (d.models || []).filter(m => !m.site_id);
  // P2pre F2 (2026-07-23): banner names the gap sites + their fallback basis
  // instead of the old engine-vocab count line ("non-dropped").
  const gapText = _rollupGapBanner(sites);
  const warn = gapText ? `
    <div style="display:flex;align-items:center;gap:8px;background:#fef3c7;border:1px solid #fde68a;color:#92400e;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:600;margin-bottom:12px;">
      ⚠ ${gapText}
    </div>` : '';

  const cards = sites.map(s => {
    const group = (d.models || []).filter(m => String(m.site_id || '') === String(s.id));
    const starModel = s.inBidModelId != null ? group.find(m => String(m.id) === String(s.inBidModelId)) : null;
    const starRev = starModel ? _modelRevenueEst(starModel, d.margin) : 0;
    const starCost = starModel ? (Number(starModel.total_annual_cost) || 0) : 0;
    // C2: heuristic-priced ★ revenue carries the est pill (engine rows don't).
    const starEst = starModel && _starRevenueSource(d, s) === 'estimate' ? _estPill(_HEUR_STAR_TIP) : '';
    const starLine = starModel && starRev > 0
      ? `★ $${(starRev / 1e6).toFixed(1)}M · ${(((starRev - starCost) / starRev) * 100).toFixed(1)}%${starEst}`
      : `<span class="u-faint">${s.status === 'dropped' ? '— dropped' : group.length ? 'no ★ yet' : '— excluded from revenue roll-up (no ★ scenario)'}</span>`;
    return `
    <div class="hub-card" style="padding:14px 16px;display:flex;flex-direction:column;gap:9px;${group.length === 0 ? 'border-style:dashed;' : ''}">
      <div style="display:flex;align-items:center;gap:8px;">
        <div style="font-size:13.5px;font-weight:800;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.name)}</div>
        ${_siteStatusChip(s.status)}
      </div>
      <div class="u-cap u-faint">${escapeHtml(s.market || '—')}${s.sqft > 0 ? ` · ${s.sqft.toLocaleString()} sq ft${_sqftIsEst(s) ? ' (est)' : ''}` : ''}${s.building ? ` · ${escapeHtml(s.building)}` : ''}</div>
      <div style="border-top:1px solid var(--ies-gray-100);padding-top:8px;">
        <div style="font-size:10.5px;font-weight:700;color:var(--ies-gray-500);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px;">Scenarios (${group.length})</div>
        ${group.length
          ? _scenarioChips(d, s, group)
          : `<div class="u-cap u-faint" style="margin-bottom:6px;">No scenarios yet.</div>
             <button class="hub-btn hub-btn-sm hub-btn-primary" data-action="create-cost-model" data-deal-id="${escapeAttr(d.id)}" data-site-id="${escapeAttr(s.id)}">Start cost model →</button>`}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--ies-gray-100);padding-top:9px;margin-top:auto;">
        <span style="font-size:11.5px;font-weight:700;">${starLine}</span>
        <button class="hub-btn hub-btn-sm hub-btn-secondary" data-open-site="${escapeAttr(s.id)}">Open site →</button>
      </div>
    </div>`;
  }).join('');

  const unassignedBlock = unassigned.length ? `
    <div class="hub-card" style="margin-top:14px;padding:12px 16px;background:var(--ies-gray-50);">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <span style="font-size:10.5px;font-weight:700;color:var(--ies-gray-500);text-transform:uppercase;letter-spacing:.04em;">Unassigned (${unassigned.length})</span>
        ${unassigned.map(m => `
          <span style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--ies-gray-200);background:#fff;border-radius:14px;padding:2px 6px 2px 10px;font-size:11px;">
            <a href="javascript:void(0)" data-action="open-cost-model-id" data-model-id="${escapeAttr(m.id)}" style="text-decoration:none;color:var(--ies-navy);font-weight:500;">${escapeHtml(m.name || 'Untitled')}${m.scenario_label ? ' · ' + escapeHtml(m.scenario_label) : ''}</a>
            <select data-assign-model="${escapeAttr(m.id)}" style="font-size:11px;padding:2px 4px;border:1px solid var(--ies-gray-200);border-radius:8px;color:var(--ies-gray-600);">
              <option value="">Assign to site…</option>
              ${sites.map(s => `<option value="${escapeAttr(s.id)}">${escapeHtml(s.name)}</option>`).join('')}
            </select>
          </span>`).join('')}
        <span class="u-cap u-faint">Site-less models keep working — they just don't feed any site's roll-up.</span>
      </div>
    </div>` : '';

  return `
    ${warn}
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <div class="u-13 u-bold">Sites (${sites.length})</div>
      ${addBtn}
    </div>
    ${sites.length === 0 ? `
      <div class="hub-card" style="padding:28px;text-align:center;color:var(--ies-gray-500);font-size:13px;">
        No sites yet. <b>+ Add Site</b> creates a Site record — scenarios and designs attach to it.
      </div>` : `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;">${cards}</div>`}
    ${unassignedBlock}
    <div style="margin-top:12px;font-size:12px;color:var(--ies-gray-400);">
      Total: ${sites.reduce((t, s) => t + (s.sqft || 0), 0).toLocaleString()} sq ft across ${sites.length} site${sites.length === 1 ? '' : 's'}${sites.some(s => (s.sqft || 0) > 0 && _sqftIsEst(s)) ? ' (includes estimates)' : ''} ·
      deal roll-up = Σ of each site's ★ scenario
    </div>
  `;
}

/** S1 — site detail page (drill-in from a site card). */
function renderSiteDetail(d, site) {
  const group = (d.models || []).filter(m => String(m.site_id || '') === String(site.id));
  const ds = _designScenariosByDeal.get(d.id) || { wsc: [], most: [], cog: [] };
  const TOOLS = [
    { key: 'wsc',  label: 'Sizing',  route: 'designtools/warehouse-sizing', bg: '#dbeafe', ink: '#1e40af' },
    { key: 'most', label: 'Labor',   route: 'designtools/most-standards',   bg: '#f3e8ff', ink: '#6b21a8' },
    { key: 'cog',  label: 'Network', route: 'designtools/center-of-gravity', bg: '#dcfce7', ink: '#166534' },
  ];
  const atSite = [];
  const looseDesigns = [];
  for (const t of TOOLS) {
    for (const row of (ds[t.key] || [])) {
      (String(row.site_id || '') === String(site.id) ? atSite : (!row.site_id ? looseDesigns : [])).push({ ...row, tool: t });
    }
  }
  const starModel = site.inBidModelId != null ? group.find(m => String(m.id) === String(site.inBidModelId)) : null;
  const starRev = starModel ? _modelRevenueEst(starModel, d.margin) : 0;
  const starCost = starModel ? (Number(starModel.total_annual_cost) || 0) : 0;
  // C2: est pill on the ★ scenario's revenue when it's heuristic-priced.
  const starEst = starModel && _starRevenueSource(d, site) === 'estimate' ? _estPill(_HEUR_STAR_TIP) : '';

  const scenarioRows = group.map(m => {
    const star = site.inBidModelId != null && String(site.inBidModelId) === String(m.id);
    const rev = _modelRevenueEst(m, d.margin);
    const cost = Number(m.total_annual_cost) || 0;
    return `
    <tr style="border-bottom:1px solid var(--ies-gray-100);${star ? 'background:#f0fdf4;' : ''}">
      <td style="padding:8px;width:34px;text-align:center;">${star
        ? '<span style="color:var(--c-success);font-size:15px;">★</span>'
        : `<button data-action="mark-in-bid" data-model-id="${escapeAttr(m.id)}" title="Make this the site's ★ bid scenario" style="border:none;background:var(--ies-gray-50);border-radius:10px;padding:2px 8px;font-size:12px;cursor:pointer;color:var(--ies-gray-500);">☆</button>`}</td>
      <td style="padding:8px;font-weight:${star ? '700' : '500'};">${escapeHtml(m.scenario_label || 'Baseline')}</td>
      <td style="padding:8px;text-align:right;">${rev > 0 ? '$' + (rev / 1e6).toFixed(2) + 'M' + (star ? starEst : '') : '—'}</td>
      <td style="padding:8px;text-align:right;">${rev > 0 ? (((rev - cost) / rev) * 100).toFixed(1) + '%' : '—'}</td>
      <td style="padding:8px;color:var(--ies-gray-400);font-size:11px;">${m.updated_at ? formatDate(String(m.updated_at).slice(0, 10)) : '—'}</td>
      <td style="padding:8px;text-align:right;">
        <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="open-cost-model-id" data-model-id="${escapeAttr(m.id)}">Open →</button>
      </td>
    </tr>`;
  }).join('');

  return `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
      <button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="site-back">← Sites</button>
      <div style="flex:1;min-width:0;">
        <div style="font-size:16px;font-weight:800;">${escapeHtml(site.name)} <span style="vertical-align:2px;">${_siteStatusChip(site.status)}</span></div>
        <div class="u-cap u-faint">${escapeHtml(site.market || '—')}${site.sqft > 0 ? ` · ${site.sqft.toLocaleString()} sq ft${_sqftIsEst(site) ? ' (est)' : ''}` : ''}${site.building ? ` · ${escapeHtml(site.building)}` : ''}</div>
      </div>
      <button class="hub-btn hub-btn-sm hub-btn--ghost" data-action="edit-site" data-site-id="${escapeAttr(site.id)}">Edit site</button>
    </div>

    <div class="hub-kpi-strip" style="margin-bottom:14px;">
      <div class="hub-kpi-tile"><div class="hub-kpi-tile__label">★ Y1 Revenue</div><div class="hub-kpi-tile__value">${starRev > 0 ? '$' + (starRev / 1e6).toFixed(1) + 'M' + starEst : '—'}</div></div>
      <div class="hub-kpi-tile"><div class="hub-kpi-tile__label">★ Margin</div><div class="hub-kpi-tile__value">${starRev > 0 ? (((starRev - starCost) / starRev) * 100).toFixed(1) + '%' : '—'}</div></div>
      <div class="hub-kpi-tile"><div class="hub-kpi-tile__label">Scenarios</div><div class="hub-kpi-tile__value">${group.length}</div></div>
      <div class="hub-kpi-tile"><div class="hub-kpi-tile__label">Designs</div><div class="hub-kpi-tile__value">${atSite.length}</div></div>
    </div>

    <div class="hub-card u-p-4" style="margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div class="u-13 u-bold">Cost-model scenarios (${group.length})</div>
        <button class="hub-btn hub-btn-sm hub-btn-primary" data-action="create-cost-model" data-deal-id="${escapeAttr(d.id)}" data-site-id="${escapeAttr(site.id)}">+ New scenario</button>
      </div>
      ${group.length === 0 ? '<div class="u-cap u-faint">No scenarios at this site yet.</div>' : `
      <table class="u-table">
        <thead><tr class="u-th-rule">
          <th style="padding:8px;">★</th><th style="text-align:left;padding:8px;">Scenario</th>
          <th style="text-align:right;padding:8px;">Y1 Revenue</th><th style="text-align:right;padding:8px;">Margin</th>
          <th style="text-align:left;padding:8px;">Updated</th><th></th>
        </tr></thead>
        <tbody>${scenarioRows}</tbody>
      </table>
      <div class="u-cap u-faint" style="margin-top:10px;border-top:1px solid var(--ies-gray-100);padding-top:9px;">
        Exactly one ★ per site — the deal roll-up and Financials read ★ rows.
      </div>`}
    </div>

    <div class="hub-card u-p-4">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div class="u-13 u-bold">Designs at this site (${atSite.length})</div>
        <div style="display:flex;gap:6px;">
          ${TOOLS.map(t => `<button class="hub-btn hub-btn-sm hub-btn-secondary" data-action="launch-tool" data-tool-route="${t.route}" data-site-id="${escapeAttr(site.id)}">+ ${t.label}</button>`).join('')}
        </div>
      </div>
      ${atSite.length === 0 ? '<div class="u-cap u-faint" style="margin-bottom:8px;">No designs attached. Launching a tool from here pre-binds deal + site, so new saves land at this site.</div>' : `
      <table class="u-table">
        <thead><tr class="u-th-rule"><th style="text-align:left;padding:8px;">Tool</th><th style="text-align:left;padding:8px;">Scenario</th><th style="text-align:left;padding:8px;">Updated</th></tr></thead>
        <tbody>${atSite.map(r => `
          <tr style="border-bottom:1px solid var(--ies-gray-100);">
            <td style="padding:8px;"><span style="display:inline-flex;border-radius:14px;padding:2px 9px;font-size:11px;font-weight:600;background:${r.tool.bg};color:${r.tool.ink};">${r.tool.label}</span></td>
            <td style="padding:8px;font-weight:600;">${escapeHtml(r.name || 'Untitled')}</td>
            <td style="padding:8px;color:var(--ies-gray-400);font-size:11px;">${r.updated_at ? formatDate(String(r.updated_at).slice(0, 10)) : '—'}</td>
          </tr>`).join('')}</tbody>
      </table>`}
      ${looseDesigns.length ? `
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--ies-gray-100);">
        <span class="u-cap u-faint">Deal-level designs not at any site:</span>
        ${looseDesigns.map(r => `
          <span style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--ies-gray-200);background:#fff;border-radius:14px;padding:2px 6px 2px 10px;font-size:11px;margin:3px 4px 0 0;">
            <span style="color:${r.tool.ink};font-weight:700;">${r.tool.label}</span> ${escapeHtml(r.name || 'Untitled')}
            <button class="hub-btn hub-btn-sm hub-btn--ghost" data-action="attach-design" data-tool="${r.tool.key}" data-design-id="${escapeAttr(r.id)}" data-site-id="${escapeAttr(site.id)}" style="padding:2px 8px;">Attach here</button>
          </span>`).join('')}
      </div>` : ''}
    </div>
  `;
}

/** S1 — Add/Edit Site modal. */
async function openSiteModal(dealId, site) {
  const d = DEALS.find(x => x.id === dealId) || selectedDeal;
  if (!d) return;
  const markets = await api.listMarkets();
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(28,25,23,0.45);z-index:1000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div class="hub-card" style="width:440px;max-width:92vw;padding:20px;">
      <div style="font-size:15px;font-weight:800;margin-bottom:14px;">${site ? 'Edit site' : 'Add site'}</div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <label class="u-cap" style="font-weight:700;color:var(--ies-gray-500);">Site name
          <input id="site-name" class="hub-input" style="width:100%;margin-top:4px;" value="${site ? escapeAttr(site.name) : ''}" placeholder="e.g. Columbus DC">
        </label>
        <label class="u-cap" style="font-weight:700;color:var(--ies-gray-500);">Market
          <select id="site-market" class="hub-input" style="width:100%;margin-top:4px;">
            <option value="">— none —</option>
            ${markets.map(m => `<option value="${escapeAttr(m.id)}" ${site && String(site.marketId) === String(m.id) ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
          </select>
        </label>
        <label class="u-cap" style="font-weight:700;color:var(--ies-gray-500);">Building / address <span style="font-weight:400;">(optional)</span>
          <input id="site-building" class="hub-input" style="width:100%;margin-top:4px;" value="${site && site.building ? escapeAttr(site.building) : ''}" placeholder="e.g. 4155 Holmes Rd">
        </label>
        <label class="u-cap" style="font-weight:700;color:var(--ies-gray-500);">Status
          <select id="site-status" class="hub-input" style="width:100%;margin-top:4px;">
            ${Object.entries(SITE_STATUS_META).map(([k, v]) => `<option value="${k}" ${site && site.status === k ? 'selected' : (!site && k === 'proposed' ? 'selected' : '')}>${v.label}</option>`).join('')}
          </select>
        </label>
        <label class="u-cap" style="font-weight:700;color:var(--ies-gray-500);">Sq ft estimate <span style="font-weight:400;">(optional — a ★ scenario's facility always outranks it)</span>
          <input id="site-sqft" class="hub-input" type="number" min="0" step="1000" style="width:100%;margin-top:4px;" value="${site && site.sqftEstimate ? escapeAttr(String(site.sqftEstimate)) : ''}" placeholder="e.g. 95000">
        </label>
      </div>
      <div style="display:flex;justify-content:${site ? 'space-between' : 'flex-end'};gap:8px;margin-top:16px;">
        ${site ? '<button class="hub-btn hub-btn-sm hub-btn-danger" id="site-delete">Delete site</button>' : ''}
        <div style="display:flex;gap:8px;">
          <button class="hub-btn hub-btn-sm hub-btn-secondary" id="site-cancel">Cancel</button>
          <button class="hub-btn hub-btn-sm hub-btn-primary" id="site-save">${site ? 'Save' : 'Create site'}</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#site-cancel')?.addEventListener('click', close);
  // S2 residue: two-step inline delete (no native confirm() — it freezes
  // automation and stacks poorly over the overlay). FKs set-null, so the
  // site's models/designs drop to Unassigned; api clears the ★ mirror.
  overlay.querySelector('#site-delete')?.addEventListener('click', async (e) => {
    const btn = /** @type {HTMLButtonElement} */ (e.currentTarget);
    if (btn.dataset.armed !== '1') {
      btn.dataset.armed = '1';
      btn.textContent = 'Confirm delete? Scenarios become Unassigned';
      return;
    }
    try {
      await api.deleteSite(site.id);
      d.sites = (d.sites || []).filter(s => String(s.id) !== String(site.id));
      (d.models || []).forEach(m => {
        if (String(m.site_id || '') === String(site.id)) { m.site_id = null; }
      });
      if (String(selectedSiteId || '') === String(site.id)) selectedSiteId = null;
      _recomputeDealRollup(d);
      close();
      renderDetail();
      showToast(`Site "${site.name}" deleted — its scenarios are now Unassigned`, 'success');
    } catch (err) {
      console.error('[deal-mgmt] site delete failed', err);
      showToast('Delete failed: ' + (err.message || err), 'error');
    }
  });
  overlay.querySelector('#site-save')?.addEventListener('click', async () => {
    const name = /** @type {HTMLInputElement} */ (overlay.querySelector('#site-name'))?.value?.trim();
    const marketId = /** @type {HTMLSelectElement} */ (overlay.querySelector('#site-market'))?.value || null;
    const building = /** @type {HTMLInputElement} */ (overlay.querySelector('#site-building'))?.value?.trim() || null;
    const status = /** @type {HTMLSelectElement} */ (overlay.querySelector('#site-status'))?.value || 'proposed';
    const sqftRaw = Number(/** @type {HTMLInputElement} */ (overlay.querySelector('#site-sqft'))?.value);
    const sqftEstimate = Number.isFinite(sqftRaw) && sqftRaw > 0 ? Math.round(sqftRaw) : null;
    if (!name) { showToast('Site name is required', 'error'); return; }
    const marketName = marketId ? (markets.find(m => String(m.id) === String(marketId))?.name || marketId) : '—';
    try {
      if (site) {
        await api.updateSite(site.id, { name, market_id: marketId, building, status, sqft_estimate: sqftEstimate });
        Object.assign(site, { name, marketId, market: marketName, building, status, sqftEstimate: sqftEstimate || 0 });
        // Estimate only shows through when no scenario supplies a footprint.
        const group = (d.models || []).filter(m => String(m.site_id || '') === String(site.id));
        if (!group.some(m => Number(m.facility_sqft) > 0)) site.sqft = sqftEstimate || 0;
      } else {
        const row = await api.createSite(d.id, { name, market_id: marketId, building, status, sqft_estimate: sqftEstimate });
        d.sites = d.sites || [];
        d.sites.push({ id: row.id, name, market: marketName, marketId, building, status, sqft: sqftEstimate || 0, sqftEstimate: sqftEstimate || 0, type: '—', modelCount: 0, inBidModelId: null });
      }
      _recomputeDealRollup(d);
      close();
      renderDetail();
      showToast(site ? 'Site updated' : `Site "${name}" created`, 'success');
    } catch (err) {
      console.error('[deal-mgmt] site save failed', err);
      showToast('Site save failed: ' + (err.message || err), 'error');
    }
  });
}

function renderDealDos() {
  const d = selectedDeal;

  // Compute stage-advance eligibility: current stage's REQUIRED templates must
  // all be complete and we must not be on the final stage.
  const currentTemplates = DOS_TEMPLATES[d.stage] || [];
  const requiredOpen = currentTemplates.filter(t => t.required && _dosStatusFor(d.id, t) !== 'complete').length;
  const canAdvance = d.stage < 6 && requiredOpen === 0;
  const advanceBanner = canAdvance ? `
    <div class="hub-card" style="padding:14px 16px;background:var(--c-success-soft);border:1px solid #86efac;display:flex;align-items:center;gap:12px;">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:var(--c-success);color:#fff;font-weight:800;">✓</span>
      <div style="flex:1;">
        <div style="font-size:13px;font-weight:700;color:var(--c-success-ink);">Stage ${d.stage} requirements met</div>
        <div style="font-size:11px;color:var(--c-success-strong);">All required activities for this stage are complete. You can advance to Stage ${d.stage + 1}.</div>
      </div>
      <button class="hub-btn hub-btn-sm hub-btn-primary u-12" data-action="advance-stage">Advance to Stage ${d.stage + 1} →</button>
    </div>
  ` : (d.stage < 6 ? `
    <div style="font-size:11px;color:var(--ies-gray-500);background:var(--ies-gray-50);padding:8px 12px;border-radius:6px;">${requiredOpen} required activit${requiredOpen === 1 ? 'y' : 'ies'} still open in Stage ${d.stage} — finish to unlock auto-advance.</div>
  ` : '');

  return `
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${advanceBanner}
      ${DOS_STAGES.filter(s => s.id <= d.stage).map(stage => {
        const templates = DOS_TEMPLATES[stage.id] || [];
        const completed = templates.filter(t => _dosStatusFor(d.id, t) === 'complete').length;
        const pct = templates.length > 0 ? Math.round((completed / templates.length) * 100) : 0;

        return `
          <div class="hub-card" style="padding:16px;border-left:3px solid ${stage.color};">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
              <span style="font-size:13px;font-weight:700;flex:1;">Stage ${stage.id}: ${stage.name}</span>
              <span style="font-size:12px;font-weight:700;color:${pct === 100 ? 'var(--c-success)' : 'var(--c-warn-strong)'};">${completed}/${templates.length} (${pct}%)</span>
            </div>
            <div style="height:4px;background:var(--ies-gray-100);border-radius:2px;margin-bottom:10px;overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:${stage.color};border-radius:2px;"></div>
            </div>
            ${templates.map(t => {
              const status = _dosStatusFor(d.id, t);
              const statusIcon = status === 'complete' ? icon('check', { size: 14 }) : status === 'in-progress' ? icon('clock', { size: 14 }) : icon('circle', { size: 14 }); // U4b: emoji triplet -> icons
              const statusColor = status === 'complete' ? 'var(--c-success)' : status === 'in-progress' ? 'var(--c-warn-strong)' : 'var(--ies-gray-300)';
              return `
                <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--ies-gray-50);cursor:pointer;" data-dos-toggle="${t.id}">
                  <span style="display:inline-flex;color:${statusColor};">${statusIcon}</span>
                  <span style="font-size:13px;flex:1;${status === 'complete' ? 'text-decoration:line-through;color:var(--ies-gray-400);' : ''}">${t.name}</span>
                  ${t.required ? '<span style="font-size:9px;font-weight:700;color:var(--c-danger);padding:1px 6px;border-radius:10px;border:1px solid var(--c-danger);">REQ</span>' : ''}
                  <span style="font-size:11px;font-weight:600;color:${statusColor};">${status}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }).join('')}
      ${d.stage < 6 ? `
        <div class="hub-card" style="padding:16px;background:var(--ies-gray-50);text-align:center;">
          <div style="font-size:12px;color:var(--ies-gray-400);">Stages ${d.stage + 1}–6 will be unlocked as the deal progresses</div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderDealFinancials() {
  const d = selectedDeal;

  return `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div class="hub-card u-p-4">
        <div style="font-size:13px;font-weight:700;margin-bottom:12px;">Financial Summary</div>
        <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--ies-gray-100);">
            <span class="u-faint">Annual Revenue</span>
            <span class="u-bold">$${(d.revenue / 1e6).toFixed(1)}M</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--ies-gray-100);">
            <span class="u-faint">Target Margin</span>
            <span style="font-weight:700;color:${d.margin >= 10 ? 'var(--c-success)' : 'var(--c-warn-strong)'};">${d.margin > 0 ? d.margin + '%' : 'TBD'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--ies-gray-100);">
            <span class="u-faint">Annual Profit (est.)</span>
            <span class="u-bold">${d.margin > 0 ? '$' + ((d.revenue * d.margin / 100) / 1e6).toFixed(2) + 'M' : 'TBD'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--ies-gray-100);">
            <span class="u-faint">Contract Term (est.)</span>
            <span class="u-bold">5 years</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:6px 0;">
            <span class="u-faint">Lifetime Value (est.)</span>
            <span style="font-weight:700;color:var(--c-info);">$${(d.revenue * 5 / 1e6).toFixed(0)}M</span>
          </div>
        </div>
      </div>

      ${renderCostBreakdownCard(d)}
    </div>
  `;
}

// ============================================================
// HELPERS
// ============================================================

function kpi(label, value, color) {
  // 2026-04-29 polish — emit hub-kpi-tile so DM matches the design-tools
  // visual language (label uppercase + accent value). The optional color
  // argument is kept for threshold semantics (e.g. red when days-in-stage
  // exceeds 14) — when omitted, value inherits --ies-navy from the primitive.
  const valueStyle = color ? ` style="color:${color};"` : '';
  return `
    <div class="hub-kpi-tile">
      <div class="hub-kpi-tile__label">${label}</div>
      <div class="hub-kpi-tile__value"${valueStyle}>${value}</div>
    </div>
  `;
}

// 2026-04-30 PM (R3c): safe owner display for cards/detail. Handles email
// addresses (returns the local-part), '—' / empty / null (returns
// 'Unassigned'), and full names (returns the first name token).
function formatOwnerShort(owner) {
  const raw = (owner == null ? '' : String(owner)).trim();
  if (!raw || raw === '—') return 'Unassigned';
  if (raw.includes('@')) {
    const local = raw.split('@')[0];
    // brock.eckles -> Brock
    const first = local.split(/[._]/)[0] || local;
    return first.charAt(0).toUpperCase() + first.slice(1);
  }
  return raw.split(/\s+/)[0];
}
function formatOwnerFull(owner) {
  const raw = (owner == null ? '' : String(owner)).trim();
  if (!raw || raw === '—') return 'Unassigned';
  return raw;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    // 2026-04-29 (#11): a YYYY-MM-DD string parsed by `new Date()` is treated
    // as UTC midnight, which renders one day earlier in any negative-offset
    // local timezone (e.g., US Pacific). Detect bare date and parse as local.
    const dateOnlyMatch = typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.exec(dateStr);
    const d = dateOnlyMatch
      ? new Date(Number(dateOnlyMatch.input.slice(0, 4)),
                 Number(dateOnlyMatch.input.slice(5, 7)) - 1,
                 Number(dateOnlyMatch.input.slice(8, 10)))
      : new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return dateStr; }
}
