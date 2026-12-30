const INTERNAL_HEADER = 'x-coordinator-token';

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

function tokenMatches(expected, provided) {
  if (!expected || !provided || expected.length !== provided.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i += 1) difference |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  return difference === 0;
}

export class LedCoordinator {
  constructor(ctx, env) {
    this.token = env.COORDINATOR_INTERNAL_TOKEN || '';
    this.bridge = null;
    this.clients = new Set();
    this.metadata = new WeakMap();
    this.bits = 0;
    this.updatedAt = 0;
    this.pending = new Map();
  }

  async fetch(request) {
    if (!tokenMatches(this.token, request.headers.get(INTERNAL_HEADER) || '')) return json({ error: 'Unauthorized.' }, 403);
    const url = new URL(request.url);
    if (url.pathname === '/bridge' && request.method === 'GET') return this.attachBridge(request);
    if (url.pathname === '/live' && request.method === 'GET') return this.attachClient(request);
    if (request.method !== 'POST') return json({ error: 'POST required.' }, 405);
    if (url.pathname === '/internal/status') return json({ online: Boolean(this.bridge), bits: this.bits, updatedAt: this.updatedAt || null });
    if (url.pathname === '/internal/command') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid command.' }, 400); }
      const channel = Number(body?.channel);
      if (![1, 2].includes(channel) || typeof body.on !== 'boolean') return json({ error: 'Use channel 1 or 2 and a boolean on value.' }, 400);
      if (!this.bridge) return json({ error: 'The laptop BLE bridge is offline.' }, 503);
      const id = crypto.randomUUID();
      try {
        const result = await this.sendCommand(id, { channel, on: body.on });
        return json({ ...result, bits: this.bits });
      } catch {
        return json({ error: 'The laptop bridge did not confirm the command.' }, 504);
      }
    }
    return json({ error: 'Unknown operation.' }, 404);
  }

  attachBridge(request) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket required.', { status: 426 });
    if (this.bridge) {
      try { this.bridge.close(1012, 'A new bridge connected.'); } catch {}
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.attach(server, 'bridge');
    this.bridge = server;
    server.send(JSON.stringify({ type: 'bridge-ready' }));
    return new Response(null, { status: 101, webSocket: client });
  }

  attachClient(request) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket required.', { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.attach(server, 'client');
    server.send(JSON.stringify({ type: 'state', online: Boolean(this.bridge), bits: this.bits }));
    return new Response(null, { status: 101, webSocket: client });
  }

  attach(socket, role) {
    socket.accept();
    this.clients.add(socket);
    this.metadata.set(socket, role);
    socket.addEventListener('message', (event) => this.onMessage(socket, event.data));
    socket.addEventListener('close', () => this.onClose(socket));
    socket.addEventListener('error', () => this.onClose(socket));
  }

  async onMessage(socket, raw) {
    const role = this.metadata.get(socket);
    let message;
    try { message = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
    if (role === 'client') {
      if (message.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }));
      return;
    }
    if (role !== 'bridge' || socket !== this.bridge) return;
    if (message.type === 'state' && Number.isInteger(message.bits) && message.bits >= 0 && message.bits <= 3) {
      this.bits = message.bits;
      this.updatedAt = Date.now();
      this.broadcast({ type: 'state', online: true, bits: this.bits });
    } else if (message.type === 'command-result' && typeof message.id === 'string') {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(message.id);
      if (message.ok) pending.resolve({ ok: true });
      else pending.reject(new Error(message.error || 'BLE command failed.'));
    } else if (message.type === 'ping') {
      socket.send(JSON.stringify({ type: 'pong' }));
    }
  }

  sendCommand(id, command) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('Timed out.')); }, 8_000);
      this.pending.set(id, { resolve, reject, timer });
      try { this.bridge.send(JSON.stringify({ type: 'command', id, command })); }
      catch (error) { clearTimeout(timer); this.pending.delete(id); reject(error); }
    });
  }

  broadcast(data) {
    const message = JSON.stringify(data);
    for (const socket of this.clients) {
      if (this.metadata.get(socket) !== 'client') continue;
      try { socket.send(message); } catch {}
    }
  }

  onClose(socket) {
    const role = this.metadata.get(socket);
    this.clients.delete(socket);
    this.metadata.delete(socket);
    if (role !== 'bridge' || socket !== this.bridge) return;
    this.bridge = null;
    this.broadcast({ type: 'state', online: false, bits: this.bits });
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Bridge disconnected.'));
      this.pending.delete(id);
    }
  }
}

export default { async fetch() { return new Response('Not found.', { status: 404 }); } };
