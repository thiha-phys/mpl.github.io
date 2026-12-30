export function coordinatorStub(env) {
  if (!env.LED_COORDINATOR) throw new Error('LED_COORDINATOR binding is missing.');
  return env.LED_COORDINATOR.get(env.LED_COORDINATOR.idFromName('mpl-g11-led'));
}

export async function callCoordinator(env, path, payload = {}) {
  if (!env.COORDINATOR_INTERNAL_TOKEN) throw new Error('Coordinator secret is not configured.');
  const response = await coordinatorStub(env).fetch(`https://coordinator.internal${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-coordinator-token': env.COORDINATOR_INTERNAL_TOKEN },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

export function sameOrigin(request) {
  return request.headers.get('Origin') === new URL(request.url).origin;
}
