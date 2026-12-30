import { callCoordinator, json, sameOrigin } from '../../_lib/coordinator.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Request origin could not be verified.' }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid command.' }, 400); }
  const channel = Number(body?.channel);
  if (![1, 2].includes(channel) || typeof body.on !== 'boolean') {
    return json({ error: 'Use channel 1 or 2 and a boolean on value.' }, 400);
  }
  try {
    const result = await callCoordinator(env, '/internal/command', { channel, on: body.on });
    return json(result.data, result.response.status);
  } catch {
    return json({ error: 'The control service is not available.' }, 503);
  }
}
