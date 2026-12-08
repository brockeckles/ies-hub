/**
 * IES Hub v3 — Hash Router
 * Simple hash-based navigation with lazy-loading of tool modules.
 *
 * URL format: #section or #section/tool
 *   #welcome, #overview, #deals, #designtools/cost-model, #designtools/fleet-modeler
 *
 * Usage:
 *   import { router } from './router.js?v=20261208-g19';
 *
 *   router.register('designtools/cost-model', {
 *     load: () => import('../tools/cost-model/ui.js?v=20261208-g19'),
 *     title: 'Cost Model Builder',
 *   });
 *
 *   router.start(); // begins listening to hashchange
 *
 * @module shared/router
 */

import { bus } from './event-bus.js?v=20260418-sK';
import { confirmLeaveIfDirty } from './unsaved-guard.js?v=20260703-p34';
import { escapeHtml as _h } from './escape.js?v=20260702-sec2';

/**
 * @typedef {Object} RouteConfig
 * @property {() => Promise<{ mount: (el: HTMLElement) => void, unmount?: () => void }>} load — dynamic import fn
 * @property {string} title — display name for breadcrumbs / search
 * @property {string} [parent] — parent route key for breadcrumbs
 */

class Router {
  constructor() {
    /** @type {Map<string, RouteConfig>} */
    this._routes = new Map();
    /** @type {{ key: string, module: any } | null} */
    this._active = null;
    /** @type {HTMLElement | null} */
    this._outlet = null;
    this._onHashChange = this._onHashChange.bind(this);
  }

  /**
   * Register a route.
   * @param {string} key — e.g. 'designtools/cost-model'
   * @param {RouteConfig} config
   */
  register(key, config) {
    this._routes.set(key, config);
  }

  /**
   * Start listening to hash changes.
   * @param {HTMLElement} outlet — the DOM element to mount views into
   */
  start(outlet) {
    this._outlet = outlet;
    window.addEventListener('hashchange', this._onHashChange);
    // Navigate to current hash or default
    this._onHashChange();
  }

  /**
   * Programmatic navigation.
   * @param {string} route — e.g. 'designtools/cost-model'
   */
  navigate(route) {
    window.location.hash = route;
  }

  /**
   * Get current route key from hash.
   * @returns {string}
   */
  current() {
    const hash = window.location.hash.slice(1) || 'overview';
    return hash;
  }

  /**
   * Get all registered route keys and titles (for search index).
   * @returns {Array<{ key: string, title: string }>}
   */
  allRoutes() {
    const result = [];
    for (const [key, config] of this._routes) {
      result.push({ key, title: config.title });
    }
    return result;
  }

  /**
   * Stop listening.
   */
  destroy() {
    window.removeEventListener('hashchange', this._onHashChange);
  }

  // ---- Internal ----

  async _onHashChange() {
    // P3-3 live-walk fix (2026-07-03): consult the unsaved-guard BEFORE
    // unmounting. The guard's old standalone hashchange listener raced this
    // handler — the view was already unmounted/remounted by the time the
    // user answered, so Cancel lost their editor state anyway. Sequenced
    // here, Cancel reverts the hash and the active view never unmounts.
    if (this._guardReverting) {
      this._guardReverting = false;
      return; // hash restored to the view that's already mounted — nothing to do
    }
    const okToLeave = await confirmLeaveIfDirty();
    if (!okToLeave) {
      this._guardReverting = true;
      window.history.back();
      return;
    }

    const rawKey = this.current();
    // Strip query string ("#marketmap?series=diesel" → "marketmap") so route
    // matching ignores deep-link parameters. Modules can still read the params
    // via window.location.hash.
    const queryIdx = rawKey.indexOf('?');
    const key = queryIdx >= 0 ? rawKey.slice(0, queryIdx) : rawKey;

    // Parse section and tool from key
    const parts = key.split('/');
    const section = parts[0] || 'overview';
    const tool = parts[1] || null;

    // Update state

    // Unmount previous
    if (this._active?.module?.unmount) {
      try { this._active.module.unmount(); }
      catch (err) { console.error(`[Router] Error unmounting "${this._active.key}":`, err); }
    }

    // P3-4 modal teardown (2026-07-03): sweep transient body-level overlays
    // the outgoing view left open (modals, pickers, slide-overs). Views mark
    // them data-hub-overlay at creation; a node may attach
    // __hubOverlayTeardown for richer cleanup (the slide-over unmounts its
    // embedded tool + drops its Esc listener). confirm-modal / toast / auth /
    // tour / feedback-FAB are deliberately UNMARKED — a confirm legitimately
    // renders mid-navigation (unsaved-guard prompt on hashchange).
    if (typeof document !== 'undefined') {
      document.querySelectorAll('body > [data-hub-overlay]').forEach(n => {
        try { (typeof n.__hubOverlayTeardown === 'function') ? n.__hubOverlayTeardown() : n.remove(); }
        catch { try { n.remove(); } catch { /* already gone */ } }
      });
      // CM's in-outlet modals lock body scroll; the outlet swap below kills
      // the modal but not the lock. Nothing that survives navigation uses it.
      document.body.style.overflow = '';
    }

    // P3-1 listener stacking (2026-07-03): the outlet node used to live
    // forever, so any listener a view attached to the outlet ITSELF
    // (tool-chrome click delegation, hub views' delegated handlers)
    // survived navigation and stacked on every remount — innerHTML=''
    // only removes CHILD listeners, not the outlet's own. Swapping in a
    // fresh node per navigation retires the whole class: every mount
    // starts with a listener-free outlet, and bind-guard flags like
    // __tcBound reset naturally because they live on the discarded node.
    if (this._outlet && this._outlet.parentNode) {
      const fresh = this._outlet.cloneNode(false);
      this._outlet.replaceWith(fresh);
      this._outlet = fresh;
    }

    // Find matching route
    const config = this._routes.get(key) || this._routes.get(section);
    if (!config) {
      console.warn(`[Router] No route registered for "${key}"`);
      if (this._outlet) {
        this._outlet.innerHTML = `
          <div style="padding: 40px; text-align: center; color: var(--ies-gray-500);">
            <p class="text-section">Section not found</p>
            <p class="mt-4">The page "${_h(key)}" doesn't exist or hasn't been built yet.</p>
          </div>`;
      }
      this._active = null;
      bus.emit('nav:changed', { section, tool, found: false });
      return;
    }

    // G9 (2026-12-07): expose the section on the outlet so palette rules in
    // css/gateway.css can scope by route without per-view markup changes.
    if (this._outlet && typeof this._outlet.setAttribute === 'function') {
      this._outlet.setAttribute('data-hub-route', section || key);
    }

    // Lazy load the module
    // 2026-12-07 demo-prep: a cold tool import (COST is a large module graph)
    // left the outlet blank for several seconds. Show a quiet loading state
    // if the import takes longer than 250 ms; mount() clears the outlet.
    const _ldOutlet = this._outlet;
    const _ldTimer = _ldOutlet ? setTimeout(() => {
      if (_ldOutlet.isConnected && !_ldOutlet.firstElementChild) {
        const t = String(config.title || '').split(' · ')[0];
        _ldOutlet.innerHTML = `<div class="hub-route-loading" role="status" aria-live="polite">
            <span class="hub-route-loading__spin" aria-hidden="true"></span>
            <span>Loading${t ? ' ' + _h(t) : ''}…</span>
          </div>`;
      }
    }, 250) : null;
    try {
      const mod = await config.load();
      if (_ldTimer) clearTimeout(_ldTimer);
      this._active = { key, module: mod };

      // Mount into outlet
      if (this._outlet && mod.mount) {
        this._outlet.innerHTML = '';
        // 2026-12-07: many mounts await reference data before their first
        // paint (COST: ~3 s of ref tables). Keep the loading state in the
        // outlet until the module puts something of its own there.
        const _o = this._outlet;
        const _t = String(config.title || '').split(' · ')[0];
        const _doc = _o.ownerDocument || (typeof document !== 'undefined' ? document : null);
        if (_doc && typeof MutationObserver !== 'undefined') {
        const _ld = _doc.createElement('div');
        _ld.className = 'hub-route-loading';
        _ld.setAttribute('role', 'status');
        _ld.innerHTML = `<span class="hub-route-loading__spin" aria-hidden="true"></span><span>Loading${_t ? ' ' + _h(_t) : ''}…</span>`;
        _o.appendChild(_ld);
        const _mo = new MutationObserver(() => {
          const other = [..._o.children].some(n => n !== _ld);
          if (other || !_ld.isConnected) { if (_ld.isConnected) _ld.remove(); _mo.disconnect(); }
        });
        _mo.observe(_o, { childList: true });
        setTimeout(() => _mo.disconnect(), 30000);
        }
        mod.mount(this._outlet);
      }

      bus.emit('nav:changed', { section, tool, found: true, title: config.title });
    } catch (err) {
      if (_ldTimer) clearTimeout(_ldTimer);
      console.error(`[Router] Error loading route "${key}":`, err);
      if (this._outlet) {
        this._outlet.innerHTML = `
          <div style="padding: 40px; text-align: center; color: var(--ies-red);">
            <p class="text-section">Error loading module</p>
            <p class="mt-4">${_h(err.message)}</p>
          </div>`;
      }
    }
  }
}

/** Singleton router instance */
export const router = new Router();

export { Router };
