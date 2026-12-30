const UUID = {
  service: '9a4c0001-82c7-4b6d-9b8e-7a1f254c1100',
  state: '9a4c0002-82c7-4b6d-9b8e-7a1f254c1100',
  command: '9a4c0003-82c7-4b6d-9b8e-7a1f254c1100',
};
const $ = (id) => document.getElementById(id);
const connectButton = $('connectBridge');
const disconnectButton = $('disconnectBridge');
const status = $('bridgeStatus');
const message = $('bridgeMessage');
let device;
let stateCharacteristic;
let commandCharacteristic;
let socket;
let pingTimer;
let commandQueue = Promise.resolve();

function setStatus(text, state) {
  message.textContent = text;
  status.dataset.state = state;
}

function sendState(bits) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'state', bits: bits & 3 }));
}

async function readAndSendState() {
  if (!stateCharacteristic) return;
  const value = await stateCharacteristic.readValue();
  if (value.byteLength) sendState(value.getUint8(0));
}

async function writeCommand(id, command) {
  try {
    if (!commandCharacteristic || !device?.gatt?.connected) throw new Error('ESP32 Bluetooth is disconnected.');
    const bytes = new Uint8Array([Number(command.channel), command.on ? 1 : 0]);
    await commandCharacteristic.writeValueWithResponse(bytes);
    await readAndSendState();
    socket?.send(JSON.stringify({ type: 'command-result', id, ok: true }));
  } catch (error) {
    socket?.send(JSON.stringify({ type: 'command-result', id, ok: false, error: error.message }));
    setStatus(`Command ပို့မရပါ: ${error.message}`, 'error');
  }
}

function closeCloudSocket() {
  clearInterval(pingTimer);
  pingTimer = undefined;
  if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
  socket = undefined;
}

function deviceDisconnected() {
  commandCharacteristic = undefined;
  stateCharacteristic = undefined;
  closeCloudSocket();
  connectButton.disabled = false;
  disconnectButton.disabled = true;
  setStatus('ESP32 Bluetooth ပြတ်သွားပါပြီ။ ပြန်ချိတ်ပါ။', 'error');
}

async function connectCloudflare() {
  const url = new URL('/api/bridge/socket', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error('Cloudflare ချိတ်ဆက်မရပါ။ Internet ကိုစစ်ဆေးပါ။')), { once: true });
  });
  socket.addEventListener('message', async (event) => {
    let data;
    try { data = JSON.parse(event.data); } catch { return; }
    if (data.type === 'command') {
      commandQueue = commandQueue.then(() => writeCommand(data.id, data.command || {}));
    }
    if (data.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }));
  });
  socket.addEventListener('close', () => {
    clearInterval(pingTimer);
    if (socket) setStatus('Cloudflare connection ပြတ်တောက်သွားပါပြီ။ ပြန်ချိတ်ပါ။', 'error');
    socket = undefined;
    connectButton.disabled = false;
  });
  pingTimer = setInterval(() => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
  }, 15000);
}

async function connect() {
  if (!navigator.bluetooth) {
    setStatus('ဒီ browser မှာ Web Bluetooth မပါပါ။ Laptop ပေါ် Chrome သို့မဟုတ် Edge သုံးပါ။', 'error');
    return;
  }
  connectButton.disabled = true;
  setStatus('ESP32 Bluetooth ကို ရှာနေသည်…', 'connecting');
  try {
    device = await navigator.bluetooth.requestDevice({ filters: [{ name: 'MPL-G11-LED-2' }], optionalServices: [UUID.service] });
    device.addEventListener('gattserverdisconnected', deviceDisconnected);
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(UUID.service);
    stateCharacteristic = await service.getCharacteristic(UUID.state);
    commandCharacteristic = await service.getCharacteristic(UUID.command);
    await stateCharacteristic.startNotifications();
    stateCharacteristic.addEventListener('characteristicvaluechanged', (event) => {
      const value = event.target.value;
      if (value.byteLength) sendState(value.getUint8(0));
    });
    await connectCloudflare();
    await readAndSendState();
    disconnectButton.disabled = false;
    setStatus('ESP32 Bluetooth နဲ့ Cloudflare ချိတ်ဆက်ပြီးပါပြီ။ ဒီ tab ကိုဖွင့်ထားပါ။', 'online');
  } catch (error) {
    closeCloudSocket();
    if (device?.gatt?.connected) device.gatt.disconnect();
    connectButton.disabled = false;
    disconnectButton.disabled = true;
    setStatus(error.message || 'ချိတ်ဆက်မှု မအောင်မြင်ပါ။', 'error');
  }
}

function disconnect() {
  closeCloudSocket();
  if (device?.gatt?.connected) device.gatt.disconnect();
  device = undefined;
  stateCharacteristic = undefined;
  commandCharacteristic = undefined;
  connectButton.disabled = false;
  disconnectButton.disabled = true;
  setStatus('Bridge ချိတ်ဆက်မှု ဖြုတ်ပြီးပါပြီ။', 'offline');
}

connectButton.addEventListener('click', connect);
disconnectButton.addEventListener('click', disconnect);
if (!window.isSecureContext) {
  connectButton.disabled = true;
  setStatus('Bluetooth အသုံးပြုရန် HTTPS လိုအပ်ပါသည်။ Cloudflare Pages ပေါ်ကနေဖွင့်ပါ။', 'error');
}
