/**
 * IES Hub — the ONE page chrome for hub sections (PULSE, CREW, PURSUIT).
 *
 *   pageHeader()  kicker · big title with the orange point · sub line · right slot
 *   kpiBand()     the black headline band (≤7 figures, count-up on first paint)
 *   segmented()   the one toggle style (pills in a gray track)
 *   hubPageStyles()  CSS for all of the above + the shared dark tooltip + motion
 *   bindTips(root)   dark tooltip for any [data-tip] element (replaces native title)
 *   animateIn(root)  first-paint motion: count-up, staggered reveal, chart draw-in
 *
 * Render functions are pure string builders (no DOM) so they run under bare
 * Node (test-hub-page.mjs). Only bindTips/animateIn touch the DOM, and they
 * no-op without one. COST keeps its own renderStrip() inside the tool shell.
 *
 * @module shared/hub-page
 */
import { escapeHtml as h, escapeAttr as a } from './escape.js?v=20260702-sec2';

/**
 * Page header. `title` is plain text; `sub` and `right` are trusted HTML.
 * @param {{kicker?:string, title:string, sub?:string, right?:string, live?:boolean}} o
 */
export function pageHeader({ kicker = '', title, sub = '', right = '', live = false }) {
  return `<header class="hp-head hp-reveal" style="--i:0">
    <div class="hp-head-l">
      ${kicker ? `<div class="hp-kicker">${h(kicker)}</div>` : ''}
      <h1 class="hp-title">${h(title)}<i class="hp-dot${live ? ' is-live' : ''}" aria-hidden="true"></i></h1>
      ${sub ? `<p class="hp-sub">${sub}</p>` : ''}
    </div>
    ${right ? `<div class="hp-head-r">${right}</div>` : ''}
  </header>`;
}

/**
 * Black headline band. Items: {label, value, sub?, accent?, count?, fmt?, href?, tip?}.
 * `count` (number) + `fmt` ('money'|'pct'|'int'|'ratio') opt the value into the
 * count-up; the rendered text is always the final value (no-JS safe).
 */
export function kpiBand(items) {
  const list = (items || []).filter(Boolean).slice(0, 7);
  if (!list.length) return '';
  const cell = (k) => {
    const tag = k.href ? 'a' : 'div';
    const count = Number.isFinite(k.count) ? ` data-count="${k.count}" data-fmt="${a(k.fmt || 'int')}"` : '';
    return `<${tag} class="hp-kpi${k.accent ? ' is-acc' : ''}${k.href ? ' is-link' : ''}"${k.href ? ` href="${a(k.href)}"` : ''}${k.tip ? ` data-tip="${a(k.tip)}"` : ''}>
      <span class="hp-kpi-l">${h(k.label)}</span>
      <b${count}>${h(k.value)}</b>
      ${k.sub ? `<small>${h(k.sub)}</small>` : ''}
    </${tag}>`;
  };
  return `<section class="hp-band hp-reveal" style="--i:1;grid-template-columns:repeat(${list.length},minmax(0,1fr))" aria-label="Headline figures">${list.map(cell).join('')}</section>`;
}

/**
 * One toggle style. items: [{key, label, count?}]. `attr` is the data-attribute
 * name the caller's click handler reads (e.g. 'data-crw-tab').
 */
export function segmented(items, { attr, active, label = '', size = '' }) {
  return `<div class="hp-seg${size === 'sm' ? ' hp-seg--sm' : ''}" role="group"${label ? ` aria-label="${a(label)}"` : ''}>${(items || []).map(it =>
    `<button type="button" class="${it.key === active ? 'is-on' : ''}" ${attr}="${a(it.key)}" aria-pressed="${it.key === active}">${h(it.label)}${it.count != null ? `<span class="hp-seg-n">${h(String(it.count))}</span>` : ''}</button>`).join('')}</div>`;
}

/** Format a count-up frame the same way the final value was formatted. */
export function fmtCount(v, fmt) {
  const n = Number(v) || 0;
  if (fmt === 'pct') return Math.round(n) + '%';
  if (fmt === 'money') {
    const x = Math.abs(n);
    if (x >= 1e9) return '$' + (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (x >= 1e6) return '$' + (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (x >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  return Math.round(n).toLocaleString('en-US');
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * First-paint motion. Call once per mount after the data render. Adds
 * `hp-anim` (CSS runs reveal + draw-in), counts [data-count] figures up,
 * then removes the class so later re-renders (filters, tabs) stay still.
 */
export function animateIn(root) {
  if (!root || typeof window === 'undefined' || reduced()) return;
  root.classList.add('hp-anim');
  const els = [...root.querySelectorAll('[data-count]')];
  const t0 = performance.now(), dur = 900;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const finals = els.map(el => el.textContent);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    els.forEach((el, i) => {
      if (!el.isConnected) return;
      el.textContent = t >= 1 ? finals[i] : fmtCount(Number(el.dataset.count) * ease(t), el.dataset.fmt);
    });
    if (t < 1) requestAnimationFrame(step);
  };
  if (els.length) requestAnimationFrame(step);
  setTimeout(() => root.classList.remove('hp-anim'), 1600);
}

/**
 * Shared dark tooltip for [data-tip] elements under root. data-tip text:
 * first line bold, following lines plain ("\n"-separated). Idempotent per root.
 */
export function bindTips(root) {
  if (!root || root.__hpTips || typeof document === 'undefined') return;
  root.__hpTips = true;
  let tip = null;
  const ensure = () => {
    if (tip && tip.isConnected) return tip;
    tip = document.createElement('div');
    tip.className = 'hp-tip';
    tip.setAttribute('role', 'status');
    document.body.appendChild(tip);
    return tip;
  };
  const hide = () => { if (tip) tip.style.opacity = '0'; };
  root.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el || !root.contains(el)) return;
    const [head, ...rest] = String(el.dataset.tip).split('\n');
    const t = ensure();
    t.innerHTML = `<b>${h(head)}</b>${rest.map(r => `<div>${h(r)}</div>`).join('')}`;
    t.style.opacity = '1';
  });
  root.addEventListener('mousemove', (e) => {
    if (!tip || tip.style.opacity !== '1') return;
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) { hide(); return; }
    const w = tip.offsetWidth, hgt = tip.offsetHeight;
    const x = Math.min(window.innerWidth - w - 8, e.clientX + 14);
    const y = e.clientY - hgt - 12 < 8 ? e.clientY + 18 : e.clientY - hgt - 12;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  });
  root.addEventListener('mouseout', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el && !el.contains(e.relatedTarget)) hide();
  });
}

export function hubPageStyles() {
  return `<style>
  .hp-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap;margin-bottom:20px}
  .hp-head-l{min-width:0}
  .hp-kicker{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#ff3a00}
  .hp-title{font-size:40px;font-weight:800;letter-spacing:-.03em;line-height:1;margin:6px 0 0;color:#171717}
  .hp-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#ff3a00;margin-left:5px;vertical-align:3px}
  .hp-dot.is-live{animation:hpBeat 2.4s ease-in-out infinite}
  @keyframes hpBeat{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.4);opacity:.55}}
  .hp-sub{margin:8px 0 0;color:#525252;font-size:14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;max-width:760px}
  .hp-sub a{color:#ff3a00;font-weight:700;text-decoration:none}.hp-sub a:hover{text-decoration:underline}
  .hp-head-r{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .hp-band{display:grid;background:#171717;color:#fff;border-radius:16px;margin-bottom:16px;overflow:hidden}
  .hp-kpi{padding:18px 18px 16px;border-right:1px solid #2e2e2e;display:flex;flex-direction:column;gap:4px;min-width:0;color:#fff;text-decoration:none}
  .hp-kpi:last-child{border-right:0}
  .hp-kpi.is-link{cursor:pointer;transition:background .15s}.hp-kpi.is-link:hover{background:#232323}
  .hp-kpi-l{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#a3a3a3}
  .hp-kpi b{font-size:28px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}
  .hp-kpi small{font-size:11px;color:#a3a3a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hp-kpi.is-acc b{color:#ff3a00}
  .hp-seg{display:inline-flex;gap:2px;background:#f0f0f0;padding:3px;border-radius:999px;flex-wrap:nowrap}
  .hp-seg button{border:0;background:transparent;padding:7px 14px;border-radius:999px;font:inherit;font-size:12.5px;font-weight:600;color:#525252;cursor:pointer;white-space:nowrap}
  .hp-seg button:hover{color:#171717}
  .hp-seg button.is-on{background:#171717;color:#fff}
  .hp-seg--sm button{padding:5px 11px;font-size:11.5px}
  .hp-seg-n{margin-left:6px;font-size:11px;color:#a3a3a3;font-weight:600}.hp-seg button.is-on .hp-seg-n{color:#bdbdbd}
  .hp-tip{position:fixed;left:0;top:0;pointer-events:none;opacity:0;transition:opacity .08s;background:#171717;color:#fff;border-radius:10px;padding:9px 12px;font-size:12px;max-width:300px;box-shadow:0 8px 24px rgba(0,0,0,.18);z-index:10000;font-family:inherit}
  .hp-tip b{display:block;margin-bottom:3px;font-size:12px}.hp-tip div{color:#d4d4d4;line-height:1.4}
  .hp-anim .hp-reveal{animation:hpIn .5s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(var(--i,0) * 70ms)}
  @keyframes hpIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
  .hp-anim .ut-draw{animation:hpDraw 1.1s cubic-bezier(.3,.6,.2,1) .25s both}
  @keyframes hpDraw{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
  .hp-anim .hp-grow-x{animation:hpGrowX .8s cubic-bezier(.2,.7,.2,1) .2s both;transform-origin:left center}
  @keyframes hpGrowX{from{transform:scaleX(0)}to{transform:scaleX(1)}}
  .hp-anim .hp-grow-y{animation:hpGrowY .8s cubic-bezier(.2,.7,.2,1) .2s both;transform-origin:bottom;transform-box:fill-box}
  @keyframes hpGrowY{from{transform:scaleY(0)}to{transform:scaleY(1)}}
  @media (prefers-reduced-motion:reduce){.hp-dot.is-live{animation:none}.hp-anim *{animation:none!important}}
  @media (max-width:1200px){.hp-band{grid-template-columns:repeat(4,minmax(0,1fr))!important}.hp-kpi{border-bottom:1px solid #2e2e2e}}
  @media (max-width:900px){.hp-band{grid-template-columns:repeat(2,minmax(0,1fr))!important}.hp-title{font-size:32px}}
  </style>`;
}
