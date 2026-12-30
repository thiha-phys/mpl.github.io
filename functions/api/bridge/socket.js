import { coordinatorStub, json, sameOrigin } from '../../_lib/coordinator.js';

export async function onRequestGet({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Request origin could not be verified.' }, 403);
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket upgrade required.' }, 426);
  if (!env.COORDINATOR_INTERNAL_TOKEN) return json({ error: 'Control service is not configured.' }, 503);
  const url = new URL(request.url);
  url.pathname = '/bridge';
  const forwarded = new Request(url, request);
  forwarded.headers.set('x-coordinator-token', env.COORDINATOR_INTERNAL_TOKEN);
  return coordinatorStub(env).fetch(forwarded);
}
