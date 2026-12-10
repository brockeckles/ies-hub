/**
 * ORBIT ↔ IES Hub bridge. The only ORBIT file that knows about the rest of
 * the Hub: scenario persistence (api.js) and the Cost Model writeback. The
 * standalone module replaces this file with a no-Hub version.
 * @module tools/center-of-gravity/hub-bridge
 */
import * as api from './api.js?v=20260722-s3a';
import * as cmApi from '../cost-model/api.js?v=20261208-v5w';

export const HUB = true;
export const listScenarios = () => api.listScenarios();
export const saveScenario = (s) => api.saveScenario(s);
export const deleteScenario = (id) => api.deleteScenario(id);
export const duplicateScenario = (id) => api.duplicateScenario(id);
export const linkToCm = (id, cmId) => api.linkToCm(id, cmId);
export const unlinkFromCm = (id) => api.unlinkFromCm(id);

/** Push the result summary to a linked Cost Model (best-effort). */
export async function writebackToCostModel(cmId, facts) {
  if (!cmId || !facts) return false;
  await cmApi.applyCogWriteback(cmId, facts);
  return true;
}
