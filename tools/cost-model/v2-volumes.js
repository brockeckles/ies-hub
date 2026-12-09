/**
 * COST v2 — the Volumes page (2026-12-08). Moved out of ui.js (review doc:
 * "build the new pages as separate modules"). Pure render: returns HTML.
 * ui.js passes its live state through `ctx` on every render and owns the
 * event wiring (data-field / data-action / data-cm-action bindings).
 */
import * as channelCalc from './calc.channels.js?v=20261208-v5w';
import * as drivers from './calc.drivers.js?v=20261209-c5';
import * as prov from '../../shared/provenance.js?v=20260728-s7c';

// Bound from ctx at the top of each render.
let model, _driverReg, _driverStyles, _drvVolEditing, _v2Big, _v2Money, escapeHtml, escapeAttr;

/** Which folds are open (survives re-renders; ui.js updates it on toggle). */
export const foldState = { season: false, drivers: false };

/** Render the page. ctx = { model, driverReg, driverStyles, drvVolEditing,
 *  big, money, escapeHtml, escapeAttr } from ui.js. */
export function renderVolumesPage(ctx, channels, activeIdx, legacyRows) {
  ({ model, driverReg: _driverReg, driverStyles: _driverStyles, drvVolEditing: _drvVolEditing,
     big: _v2Big, money: _v2Money, escapeHtml, escapeAttr } = ctx);
  return _v2VolumesPage(channels, activeIdx, legacyRows);
}

/**
 * COST v2 Volumes page (2026-12-08 rebuild, Brock: "full rebuild").
 * Reads top-down in the order volume flows: one channel table (orders, not
 * units) → the selected channel in four steps, each showing what it produces
 * → the full driver table (formulas, feeds, audited overrides), collapsed.
 * Same model fields and bindings as the classic page; no engine changes.
 */
function _v2VolumesPage(channels, activeIdx, legacyRows) {
  const ch = channels[activeIdx];
  let reg; try { reg = _driverReg(); } catch (_) { reg = { drivers: [], byId: {} }; }
  const n0 = (v) => Math.round(Number(v) || 0).toLocaleString();
  const big = (v) => _v2Big(Number(v) || 0);
  const dv = (c, fig) => reg.byId[c.key + ':' + fig]?.value || 0;
  const isRev = (c) => c && (c.archetypeId === 'reverse' || c.primary?.activity === 'returns');
  const outbound = channels.filter(c => c && !c.hidden && !isRev(c));
  const mixMode = (model.channelMix && model.channelMix.mode === 'byMix');
  const presetLabel = { flat: 'Flat', ecom_holiday_peak: 'Holiday peak', cold_chain_food: 'Food holidays', apparel_2peak: 'Spring + fall', custom: 'Custom' };
  const pickTxt = (c) => {
    const m = drivers.channelPickMix(c);
    const parts = [['each', 'eaches'], ['case', 'cases'], ['pallet', 'pallets']].filter(([k]) => m[k] > 0.005);
    return parts.length === 1 ? parts[0][1] : parts.map(([k, l]) => Math.round(m[k] * 100) + '% ' + l).join(' · ');
  };
  // Share of direct labor hours each channel drives (all-channel lines split
  // by that channel's share of the line's driver).
  const laborShare = {};
  let laborTot = 0;
  for (const l of (model.laborLines || [])) {
    const h = Number(l.annual_hours) || 0; if (!h) continue;
    laborTot += h;
    const d = l.driver ? reg.byId[l.driver] : null;
    if (!d) { laborShare._other = (laborShare._other || 0) + h; continue; }
    if (d.channelKey !== drivers.ALL) { laborShare[d.channelKey] = (laborShare[d.channelKey] || 0) + h; continue; }
    const sib = (c) => reg.byId[drivers.channelSiblingId(d, c.key)]?.derivedValue || 0;
    const tot = outbound.reduce((s, c) => s + sib(c), 0);
    for (const c of outbound) {
      const w = tot > 0 ? sib(c) / tot : 1 / outbound.length;
      laborShare[c.key] = (laborShare[c.key] || 0) + h * w;
    }
  }
  const pct = (v) => laborTot > 0 ? Math.round(v / laborTot * 100) + '%' : '—';

  const rowFor = (c) => {
    const i = channels.indexOf(c);
    const on = i === activeIdx;
    const a = c.assumptions || {};
    const ib = drivers.channelInboundProfile(c);
    const orders = channelCalc.getChannelPrimaryIn(c, 'orders');
    const units = channelCalc.getChannelPrimaryIn(c, 'units');
    const uom = String(c.primary?.uom || 'orders');
    const editable = !mixMode && uom === 'orders';
    const sea = c.seasonality?.preset || 'flat';
    const volCell = editable
      ? `<input class="hub-input cmvol-num" type="number" min="0" step="1000" value="${Number(c.primary?.value) || 0}" data-field="channels.${i}.primary.value" data-type="number" data-field-commit="change" aria-label="${escapeAttr(c.name || '')} orders per year"/>`
      : `<b>${big(orders)}</b>${uom !== 'orders' ? `<div class="cmvol-sub">entered as ${big(c.primary?.value)} ${escapeHtml(uom)}</div>` : ''}`;
    const sel = `data-action="vol-channel-tab" data-key="${escapeAttr(c.key)}"`;
    return `<tr class="cmvol-row${on ? ' is-on' : ''}">
      <td ${sel}><span class="cmvol-dot" style="background:${escapeAttr(c.color || '#888')}"></span><b>${escapeHtml(c.name || c.key)}</b></td>
      <td class="hub-num">${volCell}</td>
      <td class="hub-num" ${sel}>${orders > 0 ? (Math.round(units / orders * 10) / 10).toLocaleString() : '—'}</td>
      <td ${sel}>${escapeHtml(pickTxt(c))}</td>
      <td class="hub-num" ${sel}>${Number(a.returnsPercent) || 0}%</td>
      <td class="hub-num" ${sel} title="Inbound units per outbound unit · share arriving palletized">${(Number(a.inboundOutboundRatio) || 1).toFixed(2)}× · ${Math.round(ib.palletizedShare * 100)}% pal</td>
      <td class="hub-num" ${sel}>${Number(a.peakSurgeFactor) || 1}×</td>
      <td ${sel}>${escapeHtml(presetLabel[sea] || sea)}</td>
      <td class="hub-num" ${sel}><b>${pct(laborShare[c.key] || 0)}</b></td>
    </tr>`;
  };
  const rev = channels.find(c => c && !c.hidden && isRev(c));
  const revIdx = rev ? channels.indexOf(rev) : -1;
  const totOrders = outbound.reduce((s, c) => s + channelCalc.getChannelPrimaryIn(c, 'orders'), 0);
  const table = `<div class="hub-card cmvol-card">
    <div class="cmvol-hd"><div><div class="cmvol-t">Channels</div><div class="cmvol-s">One row per channel. Click a row to edit it below; orders per year can be changed right here.</div></div>
      <div class="cmvol-acts"><button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-channel-add-open">+ Add channel</button> <button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-channel-manage-open">Manage</button></div></div>
    <table class="cmvol-tbl"><thead><tr><th>Channel</th><th class="hub-num">Orders / yr</th><th class="hub-num">Units/order</th><th>Picked as</th><th class="hub-num">Returns</th><th class="hub-num">Inbound</th><th class="hub-num">Peak</th><th>Season</th><th class="hub-num" title="Share of direct labor hours this channel drives">Labor</th></tr></thead>
    <tbody>${outbound.map(rowFor).join('')}
      ${rev ? `<tr class="cmvol-row cmvol-row--rev${revIdx === activeIdx ? ' is-on' : ''}" data-action="vol-channel-tab" data-key="${escapeAttr(rev.key)}"><td><span class="cmvol-dot" style="background:${escapeAttr(rev.color || '#a32d2d')}"></span>${escapeHtml(rev.name || 'Reverse logistics')}</td><td class="hub-num" colspan="2">${big(reg.byId[drivers.ALL + ':returnsHandled']?.value || rev.primary?.value)} <span class="cmvol-sub">handling units back</span></td><td colspan="5" class="cmvol-sub" style="white-space:normal">${rev.primary?.autoDerived === false ? 'Pinned value' : 'Derived from each channel\'s returns'}</td><td></td></tr>` : ''}
    </tbody>
    <tfoot><tr><td>Total</td><td class="hub-num">${big(totOrders)}</td><td colspan="6"></td><td class="hub-num">${laborTot > 0 ? '100%' : '—'}</td></tr></tfoot></table>
    ${mixMode ? '<div class="cmvol-note">Mix mode is on: channel volumes derive from a total × mix %. Switch it off in the classic layout to type volumes here.</div>' : ''}
  </div>`;

  // ── Selected channel ──
  let detail = '';
  if (ch && isRev(ch)) {
    const auto = ch.primary?.autoDerived !== false;
    detail = `<div class="hub-card cmvol-card"><div class="cmvol-t">${escapeHtml(ch.name || 'Reverse logistics')}</div>
      <p class="cmvol-p">Returns come back from the outbound channels: each channel's units × its return rate, counted in handling units (eaches back as eaches, cases as cases). Total: <b>${n0(reg.byId[drivers.ALL + ':returnsHandled']?.value)}</b> a year. Change a channel's return rate above to change it.</p>
      <div>${auto
        ? `<button class="hub-btn hub-btn-secondary hub-btn-sm" data-cm-action="vol-reverse-override" data-channel-key="${escapeAttr(ch.key)}">Pin a different total…</button>`
        : `<span class="cmvol-sub">Pinned at ${n0(ch.primary?.value)}.</span> <button class="hub-btn hub-btn-secondary hub-btn-sm" data-cm-action="vol-reverse-reset" data-channel-key="${escapeAttr(ch.key)}">↺ Follow the channels again</button>`}</div></div>`;
  } else if (ch) {
    const i = activeIdx;
    const conv = ch.conversions || {};
    const a = ch.assumptions || {};
    const pm = ch.pickMix || {};
    const mix = drivers.channelPickMix(ch);
    const ib = drivers.channelInboundProfile(ch);
    const inp = (path, val, ph, step) => `<input class="hub-input" type="number" min="0" step="${step || 'any'}" value="${val ?? ''}" placeholder="${ph ?? ''}" data-field="channels.${i}.${path}" data-type="number" data-field-commit="change"/>`;
    const res = (fig, label, unit) => {
      const d = reg.byId[ch.key + ':' + fig];
      if (!d || !(d.value > 0.5 || d.override)) return '';
      return `<div class="cmvol-res${d.override ? ' is-ov' : ''}"><span>${escapeHtml(label || drivers.DRIVER_LABELS[fig])}</span>${d.override ? '<em class="cmvol-ov" title="Overridden — see All volume drivers below">override</em>' : ''}<b>${n0(d.value)}</b>${unit ? `<i>${unit}</i>` : ''}</div>`;
    };
    const mixSum = (Number(pm.each) || 0) + (Number(pm.case) || 0) + (Number(pm.pallet) || 0);
    const mixSet = ['each', 'case', 'pallet'].some(k => pm[k] != null && pm[k] !== '');
    const opDays = Number(model?.facility?.opDaysPerYear) || 250;
    const daily = (legacyRows || []).find(r => r.key === 'dailyAvg');
    const peak = (legacyRows || []).find(r => r.key === 'peakDay');
    // Field row: label left, one bordered input group right (value + unit).
    const field = (label, control, unit, hint, wide) => `<label class="cmvol-f"><span class="cmvol-fl">${label}${hint ? `<small>${hint}</small>` : ''}</span><span class="cmvol-ig${wide ? ' cmvol-ig--wide' : ''}">${control}${unit ? `<span class="cmvol-ig-u">${unit}</span>` : ''}</span></label>`;
    const step = (n, title, sub, inputs, results) => `<section class="cmvol-step">
      <header class="cmvol-sh"><span class="cmvol-stepn">${n}</span><div><div class="cmvol-st">${title}</div><div class="cmvol-ss">${sub}</div></div></header>
      <div class="cmvol-fields">${inputs}</div>
      <div class="cmvol-out"><div class="cmvol-outh">Produces</div>${results}</div></section>`;
    const mixBar = (() => {
      const segs = [['each', 'Each', '#ea580c'], ['case', 'Case', '#1c1917'], ['pallet', 'Pallet', '#a8a29e']].filter(([k]) => mix[k] > 0.005);
      return `<div class="cmvol-mix"><div class="cmvol-mixbar">${segs.map(([k, l, c]) => `<span style="flex:${mix[k]};background:${c}" title="${l} ${Math.round(mix[k] * 100)}%"></span>`).join('')}</div>
        <div class="cmvol-mixlg">${segs.map(([k, l, c]) => `<span><i style="background:${c}"></i>${l} ${Math.round(mix[k] * 100)}%</span>`).join('')}${!mixSet ? `<span class="cmvol-mixdef">default — ${mix.case ? 'full cases' : 'eaches'}</span>` : ''}${mixSet && Math.abs(mixSum - 100) > 0.5 ? `<span class="cmvol-warn">entered ${Math.round(mixSum)}%, scaled to 100%</span>` : ''}</div></div>`;
    })();
    const uomSel = `<select class="hub-input cmvol-uom" data-field="channels.${i}.primary.uom" aria-label="Counted in">${['orders', 'units', 'cases', 'pallets', 'lines'].map(u => `<option value="${u}"${ch.primary?.uom === u ? ' selected' : ''}>${u}</option>`).join('')}</select>`;
    detail = `<div class="cmvol-chhd"><span class="cmvol-dot" style="background:${escapeAttr(ch.color || '#888')}"></span>${escapeHtml(ch.name || ch.key)}<span class="cmvol-sub"> — how this channel's volume becomes work</span>${(() => { const sl = channelCalc.channelFamilySlices(model, ch); return sl[0].familyKey ? `<span class="cmvol-famchips">${sl.map(x => `<span>${escapeHtml(x.familyName)} ${Math.round(x.share * 100)}%</span>`).join('')}</span>` : ''; })()}</div>
    <div class="cmvol-steps">
      ${step(1, 'Orders and lines', 'What the customer sends',
        field('Annual volume', `<input class="hub-input" type="number" min="0" step="1000" value="${Number(ch.primary?.value) || 0}" data-field="channels.${i}.primary.value" data-type="number" data-field-commit="change" ${mixMode ? 'readonly' : ''}/>${uomSel}`, '', '', true)
        + field('Lines per order', inp('conversions.linesPerOrder', conv.linesPerOrder, 2, 0.1))
        + field('Units per line', inp('conversions.unitsPerLine', conv.unitsPerLine, 5, 0.1)),
        res('orders', 'Orders shipped') + res('lines', 'Order lines') + res('units', 'Units shipped'))}
      ${step(2, 'How it is picked', 'Pick unit mix and pack sizes',
        mixBar
        + field('Each-picked', inp('pickMix.each', pm.each, Math.round(mix.each * 100), 5), '%')
        + field('Case-picked', inp('pickMix.case', pm.case, Math.round(mix.case * 100), 5), '%')
        + field('Pallet-picked', inp('pickMix.pallet', pm.pallet, Math.round(mix.pallet * 100), 5), '%')
        + field('Units per case', inp('conversions.unitsPerCase', conv.unitsPerCase, 12, 0.1))
        + field('Cases per pallet', inp('conversions.casesPerPallet', conv.casesPerPallet, 40, 0.1)),
        res('eachesPicked', 'Eaches picked') + res('casesPicked', 'Cases picked') + res('palletsPicked', 'Pallets picked') + res('ordersPacked', 'Orders packed') + res('replenMoves', 'Cases replenished') + res('palletDrops', 'Pallet drops to case pick') + res('palletsShipped', 'Pallets shipped'))}
      ${step(3, 'Inbound and returns', 'What arrives, and what comes back',
        field('Inbound per outbound unit', inp('assumptions.inboundOutboundRatio', a.inboundOutboundRatio, 1, 0.01), '×')
        + field('Arrives palletized', inp('inboundProfile.palletizedPct', ch.inboundProfile?.palletizedPct, Math.round(ib.palletizedShare * 100), 5), '%')
        + field('Returns rate', inp('assumptions.returnsPercent', a.returnsPercent, 0, 0.1), '%', 'of units shipped'),
        res('unitsReceived', 'Units received') + res('palletsReceived', 'Pallets received') + res('casesReceived', 'Floor-loaded cases') + res('returnsHandled', 'Returns handled'))}
      ${step(4, 'Timing', 'How the year is spread',
        field('Working days', `<input class="hub-input" type="number" min="1" step="1" value="${opDays}" data-field="facility.opDaysPerYear" data-type="number" data-field-commit="change"/>`, 'days', 'whole site')
        + field('Peak day vs average', inp('assumptions.peakSurgeFactor', a.peakSurgeFactor, 1.5, 0.1), '×'),
        (daily ? `<div class="cmvol-res"><span>Average day</span><b>${n0(daily.d.value)}</b><i>units</i></div>` : '')
        + (peak ? `<div class="cmvol-res"><span>Peak day</span><b>${n0(peak.d.value)}</b><i>units</i></div>` : '')
        + `<div class="cmvol-res"><span>Season</span><b>${escapeHtml(presetLabel[ch.seasonality?.preset || 'flat'] || 'Custom')}</b><i></i></div>`)}
    </div>
    ${(() => { const sm = _v2SeasonMeta(ch); const mm = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return `<details class="cmvol-fold"${foldState.season ? ' open' : ''} data-cmvol-fold="season"><summary><span class="cmvf-t">Monthly curve</span><span class="cmvf-s">how ${escapeHtml(ch.name || ch.key)}'s volume spreads across the year</span><span class="cmvf-meta"><span>${escapeHtml(_SEASON_LABEL[sm.preset] || 'Custom')}</span><span>peak ${mm[sm.pk]} · ${sm.ratio.toFixed(2)}×</span>${Math.abs(sm.sum - 1) > 0.005 ? '<span class="is-warn">total ' + (sm.sum * 100).toFixed(1) + '%</span>' : ''}</span></summary>${_v2SeasonCard(activeIdx)}</details>`; })()}`;
  }
  const famCard = _v2FamiliesCard(outbound, reg) + _v2ServicesCard(outbound, reg) + _v2InventoryCard(reg);
  const nOv = reg.drivers.filter(d => d.override).length;
  const chDrv = ch ? reg.drivers.filter(d => d.channelKey === ch.key && (d.value > 0.5 || d.override)) : [];
  const chOv = chDrv.filter(d => d.override).length;
  const chFeeding = chDrv.filter(d => { const allId = drivers.ALL + (d.familyKey ? drivers.FAMILY_SEP + d.familyKey : '') + ':' + d.figure; return (model.laborLines || []).some(l => l.driver === d.id || (!d.serviceKey && l.driver === allId)); }).length;
  const driversFold = ch && !isRev(ch) ? `<details class="cmvol-fold"${(_drvVolEditing || chOv || foldState.drivers) ? ' open' : ''} data-cmvol-fold="drivers"><summary><span class="cmvf-t">Volume drivers</span><span class="cmvf-s">every figure ${escapeHtml(ch.name || ch.key)} generates, its formula and the labor lines on it</span><span class="cmvf-meta"><span>${chDrv.length} figures</span><span>${chFeeding} feeding labor</span>${chOv ? `<span class="is-warn">${chOv} overridden</span>` : '<span>no overrides</span>'}</span></summary>${_v2DriverTable(ch, legacyRows)}</details>` : '';
  const src = ch?.primary?.source === 'wsc' ? 'CUBE' : ch?.primary?.source === 'netopt' ? 'ORBIT' : 'typed in';
  return `${table}${famCard}${detail}${driversFold}
    <div class="cmvol-src">Volume source: ${src} · pull from <button type="button" data-action="cm-launch-wsc" class="cm-link-arrow">CUBE →</button> or <button type="button" data-action="cm-launch-netopt" class="cm-link-arrow">ORBIT →</button></div>
    ${prov.provenanceStyles()}${_driverStyles()}${_v2VolStyles()}${_v2DrvStyles()}`;
}
/** SKU families (2026-12-08, Brock: families cut across channels). One row
 *  per family: its product profile + its share of each channel's units. */
export const FAM_COLORS = ['#0e7490', '#7c3aed', '#be185d', '#15803d', '#b45309', '#1d4ed8'];
function _v2FamiliesCard(outbound, reg) {
  const fams = Array.isArray(model.skuFamilies) ? model.skuFamilies : [];
  const n0 = (v) => Math.round(Number(v) || 0).toLocaleString();
  const head = `<div class="cmvol-hd"><div><div class="cmvol-t">SKU families</div>
      <div class="cmvol-s">Product groups that pack, pick or return differently (apparel vs. fragrance). A family can ship through several channels; give it a share of each channel's units. Blank profile fields use the channel's own.</div></div>
      <div class="cmvol-acts"><button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-fam-add">+ Add family</button></div></div>`;
  if (!fams.length) return `<div class="hub-card cmvol-card cmvol-card--fam cmvol-card--empty">${head}</div>`;
  const numIn = (j, f, v, step, ph) => `<input class="hub-input cmvol-fnum" type="number" min="0" step="${step}" value="${v ?? ''}" placeholder="${ph}" data-field="skuFamilies.${j}.${f}" data-type="number" data-field-commit="change"/>`;
  const famUnits = (f) => reg.byId[drivers.ALL + drivers.FAMILY_SEP + f.key + ':units']?.value || 0;
  const rows = fams.map((f, j) => `<tr>
      <td><span class="cmvol-dot" style="background:${escapeAttr(f.color || FAM_COLORS[j % FAM_COLORS.length])}"></span><input class="hub-input cmvol-fname" value="${escapeAttr(f.name || '')}" data-field="skuFamilies.${j}.name" data-field-commit="change" aria-label="Family name"/></td>
      <td class="hub-num">${numIn(j, 'unitsPerCase', f.unitsPerCase, 1, 'chan.')}</td>
      <td class="hub-num">${numIn(j, 'casesPerPallet', f.casesPerPallet, 1, 'chan.')}</td>
      <td class="hub-num">${numIn(j, 'returnsPercent', f.returnsPercent, 0.5, 'chan.')}</td>
      <td class="hub-num">${numIn(j, 'palletizedPct', f.palletizedPct, 5, 'chan.')}</td>
      ${outbound.map(c => `<td class="hub-num cmvol-share">${numIn(j, 'shares.' + c.key, f.shares?.[c.key], 5, '0')}</td>`).join('')}
      <td><select class="hub-input cmvol-fsel" data-fam-season-idx="${j}" aria-label="Monthly curve for ${escapeAttr(f.name || 'family')}"><option value="">Channel curve</option>${Object.entries(_SEASON_LABEL).filter(([k]) => k !== 'custom').map(([k, l]) => `<option value="${k}"${f.seasonality?.preset === k ? ' selected' : ''}>${l}</option>`).join('')}${f.seasonality?.preset === 'custom' ? '<option value="custom" selected>Custom</option>' : ''}</select></td>
      <td class="hub-num"><b>${famUnits(f) > 0 ? _v2Big(famUnits(f)) : '—'}</b></td>
      <td><button class="cmvol-x" data-action="vol-fam-remove" data-idx="${j}" title="Remove ${escapeAttr(f.name || 'family')} — its labor lines move to the channel driver">✕</button></td>
    </tr>`).join('');
  const rest = outbound.map(c => {
    const tot = fams.reduce((s, f) => s + (Number(f.shares?.[c.key]) || 0), 0);
    if (!tot) return `<td class="hub-num cmvol-sub">—</td>`;
    if (tot > 100.5) return `<td class="hub-num"><span class="cmvol-warn" title="Shares add to ${Math.round(tot)}%; scaled to 100%">${Math.round(tot)}%!</span></td>`;
    return `<td class="hub-num cmvol-sub">${Math.round(100 - tot)}%</td>`;
  }).join('');
  return `<div class="hub-card cmvol-card cmvol-card--fam">${head}
    <div class="cmvol-fwrap"><table class="cmvol-tbl cmvol-ftbl"><thead><tr><th>Family</th><th class="hub-num" title="Units per case">Units/cs</th><th class="hub-num" title="Cases per pallet">Cs/plt</th><th class="hub-num">Returns %</th><th class="hub-num" title="Share arriving palletized">Pallet in %</th>
      ${outbound.map(c => `<th class="hub-num cmvol-chth" title="Share of ${escapeAttr(c.name || c.key)} units"><span class="cmvol-dot" style="background:${escapeAttr(c.color || '#888')}"></span>${escapeHtml(String(c.name || c.key).split(/[\s/]+/)[0])} %</th>`).join('')}
      <th title="Monthly curve this family's labor lines staff to">Season</th><th class="hub-num">Units/yr</th><th></th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><td class="cmvol-sub" style="font-weight:500">Other products <span style="font-weight:400">(channel profile)</span></td><td colspan="4"></td>${rest}<td></td><td></td><td></td></tr></tfoot></table></div>
    <div class="cmvol-note" style="color:var(--ies-gray-500,#78716c)">Each family gets its own drivers (e.g. "${escapeHtml(fams[0].name || 'Family')} · eaches picked") — pick them on a labor line to give that family its own pick rate.</div>
  </div>`;
}
/** Services (2026-12-08): VAS, kitting and other rate-based work — each a
 *  driver labor lines and VAS rates follow. */
function _v2ServicesCard(outbound, reg) {
  const svcs = Array.isArray(model.services) ? model.services : [];
  const fams = Array.isArray(model.skuFamilies) ? model.skuFamilies : [];
  const head = `<div class="cmvol-hd"><div><div class="cmvol-t">Services</div>
      <div class="cmvol-s">Value-added services, kitting and other work that isn't picking or shipping. Each is a rate on volume the model already has (8% of DTC orders gift-wrapped, one label per B2B case), or a fixed count from the client. Labor lines and VAS rates follow it like any other driver.</div></div>
      <div class="cmvol-acts"><button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="vol-svc-add">+ Add service</button></div></div>`;
  if (!svcs.length) return `<div class="hub-card cmvol-card cmvol-card--empty">${head}</div>`;
  const sel = (path, cur, opts) => `<select class="hub-input cmvol-fsel" data-field="${path}">${opts.map(([v, l]) => `<option value="${escapeAttr(v)}"${String(cur ?? '') === v ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>`;
  const chOpts = [[drivers.ALL, 'All channels']].concat(outbound.map(c => [c.key, c.name || c.key]));
  const famOpts = [['', 'All products']].concat(fams.map(f => [f.key, f.name || f.key]));
  const basisOpts = [['orders', 'orders'], ['units', 'units'], ['cases', 'cases'], ['lines', 'order lines'], ['fixed', 'fixed count / yr']];
  const linesOn = (id) => (model.laborLines || []).filter(l => l.driver === id || l.driver === id + ':components').map(l => l.activity_name).filter(Boolean);
  const rows = svcs.map((sv, j) => {
    const d = reg.byId['svc:' + sv.key];
    const comp = reg.byId['svc:' + sv.key + ':components'];
    const fixed = sv.basis === 'fixed';
    const feeds = linesOn('svc:' + sv.key);
    return `<tr>
      <td><input class="hub-input cmvol-fname" value="${escapeAttr(sv.name || '')}" data-field="services.${j}.name" data-field-commit="change" aria-label="Service name"/></td>
      <td>${sel(`services.${j}.channelKey`, sv.channelKey || drivers.ALL, chOpts)}</td>
      ${fams.length ? `<td>${sel(`services.${j}.familyKey`, sv.familyKey || '', famOpts)}</td>` : ''}
      <td class="hub-num"><span class="cmvol-ig cmvol-ig--sm"><input class="hub-input" type="number" min="0" step="${fixed ? 1000 : 1}" value="${sv.rate ?? ''}" placeholder="0" data-field="services.${j}.rate" data-type="number" data-field-commit="change"/><span class="cmvol-ig-u">${fixed ? '/yr' : '%'}</span></span></td>
      <td>${fixed ? '<span class="cmvol-sub">client figure</span>' : '<span class="cmvol-sub">of</span>'} ${sel(`services.${j}.basis`, sv.basis || 'orders', basisOpts)}</td>
      <td class="hub-num"><input class="hub-input cmvol-fnum" type="number" min="0" step="1" value="${sv.componentsPerKit ?? ''}" placeholder="—" data-field="services.${j}.componentsPerKit" data-type="number" data-field-commit="change" title="Components per kit — set it to make this a kit; adds a components-picked driver"/></td>
      <td class="hub-num"><span class="cmvol-ig cmvol-ig--sm"><span class="cmvol-ig-u" style="border-left:0;border-right:1px solid var(--ies-gray-200,#e7e5e4)">$</span><input class="hub-input" type="number" min="0" step="0.01" value="${sv.costPerUnit ?? ''}" placeholder="0.00" data-field="services.${j}.costPerUnit" data-type="number" data-field-commit="change" title="Materials / consumables per unit of service (labels, wrap, inserts). Becomes a VAS cost line that follows this service's volume."/></span></td>
      <td class="hub-num"><b>${d ? Math.round(d.value).toLocaleString() : '—'}</b>${comp ? `<div class="cmvol-sub">${Math.round(comp.value).toLocaleString()} components</div>` : ''}${d && Number(sv.costPerUnit) > 0 ? `<div class="cmvol-sub">${_v2Money(d.value * Number(sv.costPerUnit))} materials</div>` : ''}</td>
      <td class="cmvol-sub cmvol-feeds">${feeds.length ? escapeHtml(feeds.join(', ')) : '<span style="color:#b45309">no labor line yet</span>'}</td>
      <td><button class="cmvol-x" data-action="vol-svc-remove" data-idx="${j}" title="Remove ${escapeAttr(sv.name || 'service')} — lines on it become typed volumes">✕</button></td>
    </tr>`;
  }).join('');
  return `<div class="hub-card cmvol-card">${head}
    <div class="cmvol-fwrap"><table class="cmvol-tbl cmvol-ftbl"><thead><tr><th>Service</th><th>Channel</th>${fams.length ? '<th>Products</th>' : ''}<th class="hub-num">Rate</th><th>Based on</th><th class="hub-num" title="Components per kit (kits only)">Comp./kit</th><th class="hub-num" title="Materials cost per unit of service">Materials</th><th class="hub-num">Volume / yr</th><th>Labor lines</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <div class="cmvol-note" style="color:var(--ies-gray-500,#78716c)">Pick a service as the volume driver on a labor line (Operation → line editor). Materials per unit become a VAS cost line that follows the service's volume. A kit also gives "components picked" for the pick line that feeds it.</div>
  </div>`;
}
/**
 * COST v2 Volumes — volume drivers (2026-12-08 redesign, Brock: "very
 * amateurish"). Grouped by the work they measure; SKU families sit as
 * sub-rows under the channel figure; labor lines show as chips; override
 * actions live at the row end. Same actions/ids as _volDriverTable.
 */
const _DRV_GROUPS = [
  ['Orders and lines', ['orders', 'lines', 'units']],
  ['Picking and packing', ['eachesPicked', 'casesPicked', 'palletsPicked', 'ordersPacked']],
  ['Replenishment', ['replenMoves', 'palletDrops']],
  ['Shipping', ['palletsShipped']],
  ['Inbound', ['unitsReceived', 'palletsReceived', 'casesReceived']],
  ['Returns', ['returnsHandled']],
];
function _v2DriverTable(ch, legacyRows) {
  if (!ch || ch.primary?.activity === 'returns') return '';
  let reg; try { reg = _driverReg(); } catch (_) { return ''; }
  const fmt = (v) => v == null ? '—' : Math.round(v).toLocaleString();
  const primaryFig = { orders: 'orders', units: 'units', lines: 'lines' }[String(ch.primary?.uom || '').toLowerCase()] || null;
  const lines = model.laborLines || [];
  const reasons = '<option value="">Choose a reason…</option>' + drivers.OVERRIDE_REASONS.map(k => `<option value="${k}">${k.replace(/_/g, ' ')}</option>`).join('');
  const feedsOf = (d) => {
    const allId = drivers.ALL + (d.familyKey ? drivers.FAMILY_SEP + d.familyKey : '') + ':' + d.figure;
    return lines.filter(l => l.driver === d.id || (!d.serviceKey && l.driver === allId)).map(l => l.activity_name).filter(Boolean);
  };
  const live = (d) => d.value > 0.5 || d.derivedValue > 0.5 || d.override;
  const mine = reg.drivers.filter(d => d.channelKey === ch.key && live(d));
  const chips = (names) => names.length ? names.map(n => `<span class="cmdt-chip">${escapeHtml(n)}</span>`).join('') : '<span class="cmdt-none">—</span>';
  const row = (d, sub) => {
    const safe = d.id.replace(/[^a-z0-9]/gi, '_');
    const o = d.override;
    const gapPct = o && d.derivedValue > 0 ? (d.value - d.derivedValue) / d.derivedValue * 100 : null;
    const isPrimary = !sub && !d.serviceKey && d.figure === primaryFig;
    const raw = sub ? d.familyName : d.serviceKey ? d.label : (drivers.DRIVER_LABELS[d.figure] || d.figure);
    const name = String(raw).charAt(0).toUpperCase() + String(raw).slice(1);
    const act = isPrimary ? '<span class="cmdt-tag">input</span>'
      : o ? `<button class="cmdt-link" data-action="drvv-ov-start" data-key="${escapeAttr(d.id)}">Edit</button><button class="cmdt-link" data-action="drvv-ov-clear" data-key="${escapeAttr(d.id)}" title="Return to ${fmt(d.derivedValue)}">Clear</button>`
      : `<button class="cmdt-link cmdt-link--quiet" data-action="drvv-ov-start" data-key="${escapeAttr(d.id)}" title="Record an audited override — reason required">Override</button>`;
    const ovTxt = o ? `<div class="cmdt-ov${d.stale ? ' is-stale' : ''}">${d.stale ? 'Stale override' : 'Override'} · ${escapeHtml(String(o.reason || '').replace(/_/g, ' '))}${o.note ? ' — ' + escapeHtml(o.note) : ''} · ${escapeHtml(o.by || '?')}${o.at ? ', ' + escapeHtml(String(o.at).slice(0, 10)) : ''}</div>` : '';
    const form = _drvVolEditing === d.id ? `<tr class="cmdt-form"><td colspan="4"><div class="cmdt-formg">
        <label>Value<input class="hub-input hub-num" id="drvv-val-${safe}" type="number" min="0" value="${Math.round(o ? o.value : d.derivedValue)}"/></label>
        <label>Reason<select class="hub-input" id="drvv-reason-${safe}">${reasons}</select></label>
        <label class="cmdt-wide">Note<input class="hub-input" id="drvv-note-${safe}" placeholder="What supports this figure (required for 'other')"/></label>
        <div class="cmdt-btns"><button class="hub-btn hub-btn-primary hub-btn-sm" data-action="drvv-ov-apply" data-key="${escapeAttr(d.id)}">Apply override</button><button class="hub-btn hub-btn-secondary hub-btn-sm" data-action="drvv-ov-cancel">Cancel</button></div>
      </div><div class="cmdt-formnote">Derived ${fmt(d.derivedValue)} — ${escapeHtml(d.formula)}. Every labor line on this driver follows the override, and Review lists it with your reason.</div></td></tr>` : '';
    return `<tr class="cmdt-row${sub ? ' cmdt-row--sub' : ''}${o ? ' is-ov' : ''}">
      <td><div class="cmdt-name">${sub ? '<span class="cmdt-branch"></span>' : ''}${escapeHtml(name)}</div>${sub ? '' : `<div class="cmdt-fx">${escapeHtml(d.formula)}</div>`}${ovTxt}</td>
      <td class="cmdt-val">${o ? `<b>${fmt(d.value)}</b><s>${fmt(d.derivedValue)}</s>${gapPct != null ? `<i>${gapPct >= 0 ? '+' : ''}${gapPct.toFixed(0)}%</i>` : ''}` : `<b>${fmt(d.value)}</b>`}</td>
      <td class="cmdt-feeds">${chips(feedsOf(d))}</td>
      <td class="cmdt-act">${act}</td></tr>${form}`;
  };
  const head = (t, n) => `<tr class="cmdt-grp"><td colspan="4">${t}${n ? `<span>${n}</span>` : ''}</td></tr>`;
  let body = '';
  for (const [title, figs] of _DRV_GROUPS) {
    const main = mine.filter(d => !d.familyKey && !d.serviceKey && figs.includes(d.figure));
    if (!main.length) continue;
    body += head(title);
    for (const d of main) {
      body += row(d, false);
      for (const f of mine.filter(x => x.familyKey && !x.serviceKey && x.figure === d.figure)) body += row(f, true);
    }
  }
  const svcs = mine.filter(d => d.serviceKey);
  if (svcs.length) { body += head('Services'); for (const d of svcs) body += row(d, false); }
  const daily = (legacyRows || []).filter(r => r.key === 'dailyAvg' || r.key === 'peakDay');
  if (daily.length) {
    body += head('Timing');
    body += daily.map(r => `<tr class="cmdt-row"><td><div class="cmdt-name">${escapeHtml(r.label)}</div><div class="cmdt-fx">${escapeHtml(r.formula)}</div></td><td class="cmdt-val"><b>${fmt(r.d.value)}</b></td><td class="cmdt-feeds"><span class="cmdt-none">sizes peak staffing</span></td><td class="cmdt-act"><span class="cmdt-tag">derived</span></td></tr>`).join('');
  }
  const legacy = (ch.overrides || []).filter(o => o && o.key);
  const legacyNote = legacy.length ? `<div class="cmdt-legacy">Older unaudited pins on this channel: ${legacy.map(o => `${escapeHtml(o.key)} ${fmt(o.pinnedValue)} <button class="cmdt-link" data-action="vol-override-remove" data-key="${escapeAttr(o.key)}">remove</button>`).join(' · ')}. Re-enter any you need as an override with a reason.</div>` : '';
  return `<div class="cmdt">
    <table class="cmdt-tbl"><thead><tr><th>Driver</th><th class="cmdt-val">Annual</th><th>Labor lines on it</th><th></th></tr></thead><tbody>${body}</tbody></table>${legacyNote}
  </div>`;
}

/** Inventory work (2026-12-08): cycle counts scale with locations from CUBE. */
function _v2InventoryCard(reg) {
  const loc = reg.byId[drivers.ALL + ':storageLocations'];
  const cnt = reg.byId[drivers.ALL + ':locationsCounted'];
  const n0 = (v) => Math.round(Number(v) || 0).toLocaleString();
  const per = model.inventory?.cycleCountsPerYear ?? '';
  const lines = cnt ? (model.laborLines || []).concat(model.indirectLaborLines || []).filter(l => l.driver === cnt.id).map(l => l.activity_name || l.role_name).filter(Boolean) : [];
  const body = loc
    ? `<div class="cmvol-inv"><div><span>Storage locations</span><b>${n0(loc.value)}</b><i>from the linked CUBE design</i></div>
        <div><span>Cycle counts per year</span><span class="cmvol-ig cmvol-ig--sm"><input class="hub-input" type="number" min="0" step="1" value="${per}" placeholder="${drivers.DEFAULT_CYCLE_COUNTS_PER_YEAR}" data-field="inventory.cycleCountsPerYear" data-type="number" data-field-commit="change"/><span class="cmvol-ig-u">×</span></span></div>
        <div><span>Locations counted / yr</span><b>${n0(cnt.value)}</b><i>${lines.length ? 'feeds ' + escapeHtml(lines.join(', ')) : 'no labor line yet — name one "Cycle Count" to link it'}</i></div></div>`
    : '<div class="cmvol-s">Link a CUBE design to size inventory work: cycle counts scale with storage locations, not throughput.</div>';
  return `<div class="hub-card cmvol-card"><div class="cmvol-hd"><div><div class="cmvol-t">Inventory work</div>
    <div class="cmvol-s">Work that scales with what is stored, not what moves. Locations come from CUBE; labor lines can follow "locations cycle-counted".</div></div></div>${body}</div>`;
}

/** COST v2 Volumes — the channel's monthly curve as an editable bar chart. */
const _SEASON_LABEL = { flat: 'Flat', ecom_holiday_peak: 'E-com holiday peak', cold_chain_food: 'Food holidays', apparel_2peak: 'Apparel spring + fall', custom: 'Custom' };
function _v2SeasonMeta(ch) {
  const sp = (ch && ch.seasonality) || {};
  const sh = Array.isArray(sp.monthly_shares) && sp.monthly_shares.length === 12 ? sp.monthly_shares.map(v => Number(v) || 0) : Array(12).fill(1 / 12);
  const sum = sh.reduce((a, b) => a + b, 0) || 1;
  const pk = sh.indexOf(Math.max(...sh));
  return { sh, sum, pk, ratio: sh[pk] / (sum / 12), preset: sp.preset || (Array.isArray(sp.monthly_shares) ? 'custom' : 'flat') };
}
function _v2SeasonCard(activeIdx) {
  const ch = (model.channels || [])[activeIdx];
  if (!ch) return '';
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const { sh, sum, pk, ratio, preset } = _v2SeasonMeta(ch);
  const ok = Math.abs(sum * 100 - 100) < 0.5;
  const max = Math.max(...sh, 1 / 12) * 1.12;
  const flatPct = (1 / 12) / max * 100;
  let nLines = 0;
  try { const reg = _driverReg(); nLines = (model.laborLines || []).filter(l => l.driver && reg.byId[l.driver]?.channelKey === ch.key).length; } catch (_) {}
  const opts = Object.entries(_SEASON_LABEL).map(([k, l]) => `<option value="${k}"${preset === k ? ' selected' : ''}>${l}</option>`).join('');
  return `<div class="cmsn">
    <div class="cmsn-top">
      <div class="cmsn-stats">
        <div><span>Peak month</span><b>${M[pk]}</b></div>
        <div><span>Peak vs average</span><b>${ratio.toFixed(2)}×</b></div>
        <div><span>Total</span><b class="${ok ? 'is-ok' : 'is-bad'}">${(sum * 100).toFixed(1)}%</b></div>
        <div><span>Labor lines on this curve</span><b>${nLines}</b></div>
      </div>
      <div class="cmsn-ctl">
        <label class="cmsn-sel"><span>Profile</span><select class="hub-input" data-field="channels.${activeIdx}.seasonality.preset" data-cm-action="seasonality-preset-change">${opts}</select></label>
        <button class="cmdt-link" data-action="seasonality-reset">Reset to flat</button>
      </div>
    </div>
    <div class="cmsn-chart">
      <div class="cmsn-flat" style="bottom:${flatPct.toFixed(1)}%"><span>avg 8.3%</span></div>
      ${sh.map((v, i) => `<div class="cmsn-col"><div class="cmsn-bar${i === pk && ratio > 1.01 ? ' is-pk' : ''}" style="height:${(v / max * 100).toFixed(1)}%"><em>${(v * 100).toFixed(1)}</em></div></div>`).join('')}
    </div>
    <div class="cmsn-inputs">${sh.map((v, i) => `<label><span>${M[i]}</span><input class="hub-input" type="number" min="0" max="100" step="0.1" value="${(v * 100).toFixed(1)}" data-cm-action="seasonality-month" data-idx="${i}" data-channel-idx="${activeIdx}" aria-label="${M[i]} share %"/></label>`).join('')}</div>
    <div class="cmsn-note">${ok ? '' : '<b class="is-bad">Months must total 100%.</b> '}Shares of ${escapeHtml(ch.name || ch.key)}'s annual volume. Labor lines on this channel's drivers staff to this curve; site-wide lines (receiving, returns) blend the channels by their own volume. Editing a month switches the profile to Custom.</div>
  </div>`;
}
function _v2DrvStyles() {
  return `<style>
  .cmvol-fold{margin:0 0 12px;background:#fff;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:12px;overflow:hidden;}
  .cmvol-fold>summary{display:flex;align-items:center;gap:12px;cursor:pointer;list-style:none;padding:13px 18px;font-size:13.5px;font-weight:700;color:var(--ies-navy,#1c1917);background:#fff!important;border:0!important;border-radius:0!important;}
  .cmvol-fold>summary::-webkit-details-marker{display:none;}
  .cmvol-fold>summary::before{content:'';width:7px;height:7px;border-right:2px solid var(--ies-gray-400,#a8a29e);border-bottom:2px solid var(--ies-gray-400,#a8a29e);transform:rotate(-45deg);transition:transform .15s;flex:none;margin-right:2px;}
  .cmvol-fold[open]>summary::before{transform:rotate(45deg);}
  .cmvol-fold[open]>summary{border-bottom:1px solid var(--ies-gray-200,#e7e5e4)!important;margin:0;}
  .cmvol-fold>summary:hover{background:var(--ies-gray-50,#fafaf9)!important;}
  .cmvf-t{flex:none;}.cmvf-s{font-weight:400;font-size:12px;color:var(--ies-gray-500,#78716c);flex:1;}
  .cmvf-meta{display:flex;gap:6px;flex:none;}
  .cmvf-meta span{font-size:11px;font-weight:600;color:var(--ies-gray-600,#57534e);background:var(--ies-gray-100,#f5f5f4);border-radius:999px;padding:2px 9px;}
  .cmvf-meta span.is-warn{color:#b45309;background:#fff7ed;}
  .cmdt{padding:4px 0 6px;}
  .cmdt-tbl{width:100%;border-collapse:collapse;font-size:13px;}
  .cmdt-tbl thead th{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ies-gray-500,#78716c);text-align:left;padding:8px 18px 6px;}
  .cmdt-tbl td{padding:8px 18px;vertical-align:top;border-top:1px solid var(--ies-gray-100,#f5f5f4);}
  .cmdt-grp td{padding:14px 18px 4px;border-top:0;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ies-orange,#ea580c);}
  .cmdt-name{font-weight:600;color:var(--ies-navy,#1c1917);display:flex;align-items:center;gap:8px;}
  .cmdt-name::first-letter{text-transform:uppercase;}
  .cmdt-fx{font-size:11.5px;color:var(--ies-gray-500,#78716c);margin-top:2px;}
  .cmdt-row--sub td{border-top:0;padding-top:3px;padding-bottom:3px;}
  .cmdt-row--sub .cmdt-name{font-weight:500;color:var(--ies-gray-600,#57534e);padding-left:2px;}
  .cmdt-row--sub .cmdt-val b{font-weight:500;color:var(--ies-gray-600,#57534e);}
  .cmdt-branch{width:10px;height:10px;border-left:1.5px solid var(--ies-gray-300,#d6d3d1);border-bottom:1.5px solid var(--ies-gray-300,#d6d3d1);border-bottom-left-radius:3px;margin-top:-6px;flex:none;}
  .cmdt-tbl .cmdt-val{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;width:150px;}
  .cmdt-val b{font-weight:700;color:var(--ies-navy,#1c1917);}
  .cmdt-val s{display:block;font-size:11px;color:var(--ies-gray-400,#a8a29e);}
  .cmdt-val i{display:block;font-style:normal;font-size:11px;font-weight:700;color:#b45309;}
  .is-ov .cmdt-val b{color:#b45309;}
  .cmdt-feeds{width:34%;}
  .cmdt-chip{display:inline-block;font-size:11px;font-weight:600;color:#155e75;background:#ecfeff;border:1px solid #cffafe;border-radius:6px;padding:1px 7px;margin:0 4px 3px 0;}
  .cmdt-none{font-size:12px;color:var(--ies-gray-400,#a8a29e);}
  .cmdt-act{text-align:right;white-space:nowrap;width:120px;}
  .cmdt-link{border:0;background:none;padding:2px 6px;font-size:12px;font-weight:600;color:var(--ies-orange,#ea580c);cursor:pointer;border-radius:5px;}
  .cmdt-link:hover{background:#fff7ed;}
  .cmdt-link--quiet{color:var(--ies-gray-400,#a8a29e);opacity:0;transition:opacity .12s;}
  .cmdt-row:hover .cmdt-link--quiet,.cmdt-link--quiet:focus{opacity:1;color:var(--ies-gray-600,#57534e);}
  .cmdt-tag{font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ies-gray-400,#a8a29e);}
  .cmdt-ov{margin-top:4px;font-size:11.5px;color:#b45309;}.cmdt-ov.is-stale{color:#b91c1c;font-weight:600;}
  .cmdt-form td{background:#fffbf5;border-top:0;padding:4px 18px 14px;}
  .cmdt-formg{display:grid;grid-template-columns:140px 190px 1fr;gap:10px;align-items:end;}
  .cmdt-formg label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--ies-gray-600,#57534e);}
  .cmdt-btns{grid-column:1/-1;display:flex;gap:8px;}
  .cmdt-formnote{font-size:11.5px;color:var(--ies-gray-500,#78716c);margin-top:8px;}
  .cmdt-legacy{margin:8px 18px 4px;font-size:12px;color:#b45309;}
  .cmsn{padding:16px 18px 14px;}
  .cmsn-top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:14px;}
  .cmsn-stats{display:flex;gap:28px;}
  .cmsn-stats div{display:flex;flex-direction:column;gap:2px;}
  .cmsn-stats span{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ies-gray-500,#78716c);}
  .cmsn-stats b{font-size:18px;font-weight:700;color:var(--ies-navy,#1c1917);font-variant-numeric:tabular-nums;}
  .cmsn-stats b.is-ok{color:#15803d;}.is-bad{color:#b91c1c;}
  .cmsn-ctl{display:flex;align-items:flex-end;gap:10px;}
  .cmsn-sel{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--ies-gray-500,#78716c);}
  .cmsn-sel select{height:32px;min-width:190px;}
  .cmsn-chart{position:relative;display:grid;grid-template-columns:repeat(12,1fr);gap:8px;height:130px;padding:0 2px;border-bottom:1px solid var(--ies-gray-300,#d6d3d1);}
  .cmsn-col{display:flex;align-items:flex-end;height:100%;}
  .cmsn-bar{position:relative;width:100%;background:#cbd5e1;border-radius:5px 5px 0 0;min-height:2px;transition:height .2s;}
  .cmsn-bar.is-pk{background:var(--ies-orange,#ea580c);}
  .cmsn-bar em{position:absolute;top:-17px;left:0;right:0;text-align:center;font-style:normal;font-size:10.5px;font-weight:600;color:var(--ies-gray-500,#78716c);font-variant-numeric:tabular-nums;}
  .cmsn-bar.is-pk em{color:var(--ies-orange,#ea580c);}
  .cmsn-flat{position:absolute;left:-2px;right:-2px;border-top:1.5px dashed var(--ies-navy,#1c1917);opacity:.55;pointer-events:none;z-index:3;}
  .cmsn-flat span{position:absolute;left:100%;top:-8px;margin-left:6px;white-space:nowrap;font-size:10px;font-weight:600;color:var(--ies-gray-600,#57534e);}
  .cmsn-chart{margin-right:64px;}.cmsn-inputs{margin-right:64px;}
  .cmsn-inputs{display:grid;grid-template-columns:repeat(12,1fr);gap:8px;margin-top:8px;padding:0 2px;}
  .cmsn-inputs label{display:flex;flex-direction:column;align-items:center;gap:4px;}
  .cmsn-inputs span{font-size:11px;font-weight:600;color:var(--ies-gray-600,#57534e);}
  .cmsn-inputs input{width:100%;height:28px;padding:0 4px;text-align:center;font-size:12px;font-variant-numeric:tabular-nums;}
  .cmsn-note{margin-top:12px;font-size:11.5px;color:var(--ies-gray-500,#78716c);line-height:1.45;}
  </style>`;
}

function _v2VolStyles() {
  return `<style>
  .cmvol-card{margin:0 0 14px;padding:14px 16px;}
  .cmvol-hd{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:10px;}
  .cmvol-t{font-weight:700;font-size:13.5px;color:var(--ies-navy,#1c1917);}
  .cmvol-s,.cmvol-sub{font-size:12px;color:var(--ies-gray-500,#78716c);}
  .cmvol-acts{white-space:nowrap;}
  .cmvol-tbl{width:100%;border-collapse:collapse;font-size:13px;}
  .cmvol-tbl th{white-space:nowrap;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ies-gray-500,#78716c);text-align:left;padding:6px 8px;border-bottom:1px solid var(--ies-gray-200,#e7e5e4);}
  .cmvol-tbl td{padding:8px 6px;white-space:nowrap;border-bottom:1px solid var(--ies-gray-100,#f5f5f4);vertical-align:middle;}
  .cmvol-tbl .hub-num{text-align:right;font-variant-numeric:tabular-nums;}
  .cmvol-row{cursor:pointer;}.cmvol-row:hover td{background:#fafaf9;}
  .cmvol-row.is-on td{background:#fff7ed;}.cmvol-row.is-on td:first-child{box-shadow:inset 3px 0 0 var(--ies-orange,#ea580c);}
  .cmvol-row--rev td{color:var(--ies-gray-600,#57534e);}
  .cmvol-tbl tfoot td{font-weight:700;border-top:1px solid var(--ies-gray-200,#e7e5e4);border-bottom:0;}
  .cmvol-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;vertical-align:1px;}
  .cmvol-num{width:110px;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;}
  .cmvol-note{margin-top:8px;font-size:12px;color:#b45309;}
  .cmvol-fsel{height:28px;padding:0 22px 0 6px;font-size:12.5px;min-width:118px;max-width:160px;}
  .cmvol-ig--sm{width:92px;height:28px;}
  .cmvol-feeds{max-width:170px;white-space:normal!important;font-size:11.5px;}
  .cmvol-inv{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;}
  .cmvol-inv>div{display:flex;flex-direction:column;gap:4px;}
  .cmvol-inv span{font-size:11.5px;color:var(--ies-gray-600,#57534e);}
  .cmvol-inv b{font-size:18px;font-variant-numeric:tabular-nums;color:var(--ies-navy,#1c1917);}
  .cmvol-inv i{font-style:normal;font-size:11px;color:var(--ies-gray-500,#78716c);}
  .cmvol-fwrap{overflow-x:auto;}.cmvol-ftbl td{padding:5px 4px;}.cmvol-ftbl th{padding:6px 4px;}.cmvol-chth{border-left:1px solid var(--ies-gray-200,#e7e5e4);}
  .cmvol-fnum{width:58px;height:28px;padding:0 6px;text-align:right;font-variant-numeric:tabular-nums;font-size:12.5px;}
  .cmvol-share .cmvol-fnum{font-weight:700;}
  .cmvol-fname{width:120px;height:28px;padding:0 8px;font-weight:600;font-size:13px;}
  .cmvol-x{border:0;background:none;color:var(--ies-gray-400,#a8a29e);cursor:pointer;font-size:12px;padding:4px 6px;border-radius:4px;}
  .cmvol-x:hover{color:#b91c1c;background:#fef2f2;}
  .cmvol-card--empty .cmvol-hd{margin-bottom:0;}
  .cmvol-famchips{margin-left:10px;display:inline-flex;gap:6px;vertical-align:1px;}.cmvol-famchips span{font-size:11px;font-weight:600;color:var(--ies-gray-600,#57534e);background:var(--ies-gray-100,#f5f5f4);border-radius:999px;padding:2px 9px;}
  .cmvol-chhd{font-weight:700;font-size:14px;margin:6px 0 10px;color:var(--ies-navy,#1c1917);}
  .cmvol-steps{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px;align-items:stretch;}
  .cmvol-step{display:flex;flex-direction:column;background:#fff;border:1px solid var(--ies-gray-200,#e7e5e4);border-radius:12px;overflow:hidden;}
  .cmvol-sh{display:flex;gap:12px;align-items:center;padding:14px 18px 12px;}
  .cmvol-stepn{flex:none;width:26px;height:26px;border-radius:8px;background:#fff7ed;color:var(--ies-orange,#ea580c);border:1px solid #fed7aa;font-size:12.5px;font-weight:800;display:flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums;}
  .cmvol-st{font-weight:700;font-size:13.5px;color:var(--ies-navy,#1c1917);line-height:1.2;}
  .cmvol-ss{font-size:11.5px;color:var(--ies-gray-500,#78716c);margin-top:1px;}
  .cmvol-fields{padding:2px 18px 12px;}
  .cmvol-f{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid var(--ies-gray-100,#f5f5f4);cursor:text;}
  .cmvol-f:first-child,.cmvol-mix+.cmvol-f{border-top:0;}
  .cmvol-fl{font-size:12.5px;color:var(--ies-gray-700,#44403c);display:flex;flex-direction:column;}
  .cmvol-fl small{font-size:10.5px;color:var(--ies-gray-500,#78716c);}
  .cmvol-ig{display:inline-flex;align-items:stretch;width:124px;height:30px;border:1px solid var(--ies-gray-300,#d6d3d1);border-radius:7px;background:#fff;overflow:hidden;transition:border-color .12s,box-shadow .12s;}
  .cmvol-ig--wide{width:200px;}
  .cmvol-ig:hover{border-color:var(--ies-gray-400,#a8a29e);}
  .cmvol-ig:focus-within{border-color:var(--ies-orange,#ea580c);box-shadow:0 0 0 3px rgba(234,88,12,.12);}
  .cmvol-ig .hub-input{border:0!important;box-shadow:none!important;background:transparent!important;height:100%;min-width:0;flex:1;margin:0;padding:0 9px;border-radius:0;font-size:13px;font-weight:600;text-align:right;font-variant-numeric:tabular-nums;color:var(--ies-navy,#1c1917);}
  .cmvol-ig .hub-input::placeholder{color:var(--ies-gray-400,#a8a29e);font-weight:500;}
  .cmvol-ig .hub-input[readonly]{color:var(--ies-gray-500,#78716c);}
  .cmvol-ig-u{flex:none;display:flex;align-items:center;padding:0 9px;font-size:11.5px;color:var(--ies-gray-500,#78716c);background:var(--ies-gray-50,#fafaf9);border-left:1px solid var(--ies-gray-200,#e7e5e4);}
  .cmvol-ig .cmvol-uom{flex:none;width:82px;text-align:left;font-weight:500;font-size:12px;color:var(--ies-gray-600,#57534e);background:var(--ies-gray-50,#fafaf9)!important;border-left:1px solid var(--ies-gray-200,#e7e5e4)!important;padding:0 6px;cursor:pointer;}
  .cmvol-mix{padding:2px 0 10px;}
  .cmvol-mixbar{display:flex;height:8px;border-radius:4px;overflow:hidden;background:var(--ies-gray-100,#f5f5f4);gap:2px;}
  .cmvol-mixbar span{display:block;min-width:3px;}
  .cmvol-mixlg{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px;font-size:11.5px;color:var(--ies-gray-600,#57534e);}
  .cmvol-mixlg i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;vertical-align:0;}
  .cmvol-mixdef{color:var(--ies-gray-500,#78716c);font-style:italic;}
  .cmvol-out{margin-top:auto;background:var(--ies-gray-50,#fafaf9);border-top:1px solid var(--ies-gray-200,#e7e5e4);padding:10px 18px 12px;}
  .cmvol-outh{font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--ies-gray-500,#78716c);margin-bottom:4px;}
  .cmvol-res{display:flex;align-items:baseline;gap:8px;font-size:12.5px;padding:3px 0;}
  .cmvol-res span{flex:1;color:var(--ies-gray-600,#57534e);}
  .cmvol-res b{font-weight:700;font-variant-numeric:tabular-nums;color:var(--ies-navy,#1c1917);min-width:72px;text-align:right;}
  .cmvol-res i{font-style:normal;font-size:11px;color:var(--ies-gray-500,#78716c);width:34px;}
  .cmvol-res.is-ov b{color:#b45309;}
  .cmvol-ov{font-style:normal;font-size:9.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#b45309;background:#fff7ed;border:1px solid #fed7aa;border-radius:4px;padding:0 5px;}
  .cmvol-warn{font-size:11.5px;color:#b45309;}
  .cmvol-p{font-size:13px;line-height:1.5;margin:8px 0 12px;}
  .cmvol-src{font-size:12px;color:var(--ies-gray-500,#78716c);padding:4px 2px 0;}
  @media (max-width:1100px){.cmvol-steps{grid-template-columns:1fr;}}
  </style>`;
}

