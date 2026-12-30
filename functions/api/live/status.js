import { callCoordinator, json } from '../../_lib/coordinator.js';

export async function onRequestGet({ env }) {
  try {
    const result = await callCoordinator(env, '/internal/status');
    return json(result.data, result.response.status);
  } catch {
    return json({ online: false, bits: 0, error: 'Control service is not available.' }, 503);
  }
}
