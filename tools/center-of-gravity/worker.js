/**
 * ORBIT — solve worker. Runs calc.solveScenario off the main thread so a
 * 5,000-point sweep never freezes the page. Message in: { id, points, config,
 * opts }; message out: { id, ok, solved } or { id, ok:false, error }.
 * @module tools/center-of-gravity/worker
 */
import { solveScenario } from './calc.js?v=20261210-o1';

self.onmessage = (e) => {
  const { id, points, config, opts } = e.data || {};
  try {
    const solved = solveScenario(points || [], config || {}, opts || {});
    self.postMessage({ id, ok: true, solved });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
