const $ = (id) => document.getElementById(id);
const badge = $('connectionBadge');
const badgeLabel = $('connectionLabel');
const buttons = { 1: $('led1Button'), 2: $('led2Button') };
let bits = 0;
let online = false;
let liveSocket;
let reconnectTimer;

function render(nextBits, isOnline) {
  bits = nextBits & 3;
  online = isOnline;
  badge.dataset.state = online ? 'online' : 'offline';
  badgeLabel.textContent = online ? 'ESP32 bridge ချိတ်ဆက်ပြီး' : 'ESP32 bridge မချိတ်ထားပါ';
  for (const [channel, isOn] of [[1, Boolean(bits & 1)], [2, Boolean(bits & 2)]]) {
    const name = `led${channel}`;
    $(`${name}State`).textContent = isOn ? 'ON' : 'OFF';
    $(`${name}State`).classList.toggle('is-on', isOn);
    $(`${name}Picture`).classList.toggle('is-on', isOn);
    buttons[channel].disabled = !online;
    buttons[channel].setAttribute('aria-pressed', String(isOn));
    $(`${name}ButtonText`).textContent = isOn ? 'ပိတ်ရန်' : 'ဖွင့်ရန်';
  }
  $('connectionHelp').textContent = online
    ? 'ဒီစာမျက်နှာကို ဖွင့်ထားသူတိုင်း LED နှစ်လုံးကို ထိန်းချုပ်နိုင်ပါသည်။'
    : 'Cloudflare backend နဲ့ laptop BLE bridge နှစ်ခုလုံး online ဖြစ်မှ ထိန်းချုပ်နိုင်ပါမယ်။';
}

async function refresh() {
  try {
    const response = await fetch('/api/live/status', { cache: 'no-store' });
    const data = await response.json();
    render(data.bits || 0, Boolean(response.ok && data.online));
  } catch {
    render(bits, false);
  }
}

async function toggle(channel) {
  const mask = channel === 1 ? 1 : 2;
  const on = !(bits & mask);
  buttons[channel].disabled = true;
  try {
    const response = await fetch('/api/control/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, on }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Command ပို့မရပါ။');
    render(data.bits, true);
  } catch (error) {
    $('connectionHelp').textContent = error.message;
    await refresh();
  }
}

function connectLive() {
  clearTimeout(reconnectTimer);
  const url = new URL('/api/live/socket', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(url);
  liveSocket = socket;
  socket.addEventListener('message', (event) => {
    let data;
    try { data = JSON.parse(event.data); } catch { return; }
    if (data.type === 'state') render(data.bits || 0, Boolean(data.online));
  });
  socket.addEventListener('close', () => {
    if (liveSocket === socket) liveSocket = undefined;
    refresh();
    reconnectTimer = setTimeout(connectLive, 3000);
  });
  socket.addEventListener('error', () => socket.close());
}

buttons[1].addEventListener('click', () => toggle(1));
buttons[2].addEventListener('click', () => toggle(2));
render(0, false);
refresh();
connectLive();
setInterval(refresh, 2500);
