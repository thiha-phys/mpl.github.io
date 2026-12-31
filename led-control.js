const $ = (id) => document.getElementById(id);
const badge = $('connectionBadge');
const badgeLabel = $('connectionLabel');
const buttons = { 1: $('led1Button'), 2: $('led2Button') };
const voiceButton = $('voiceButton');
const voiceStatus = $('voiceStatus');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let bits = 0;
let online = false;
let liveSocket;
let reconnectTimer;
let recognition;
let voiceCommandHandled = false;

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

async function sendCommand(channel, on) {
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
    if (recognition) voiceStatus.textContent = error.message;
    await refresh();
  }
}

async function toggle(channel) {
  const mask = channel === 1 ? 1 : 2;
  await sendCommand(channel, !(bits & mask));
}

function handleVoiceCommand(transcript) {
  const normalized = transcript.toLowerCase().replace(/[.,!?]/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
  const match = normalized.match(/\bturn\s+(on|off)\s+(?:(?:led|light|number)\s*)?(1|one|won|first|2|two|to|second)\b/);
  if (!match) return false;
  const channel = ['1', 'one', 'won', 'first'].includes(match[2]) ? 1 : 2;
  const on = match[1] === 'on';
  voiceCommandHandled = true;
  if (!online) {
    voiceStatus.textContent = 'အသံ command ကို နားလည်ပါပြီ။ ဒါပေမယ့် ESP32 bridge မချိတ်ထားသေးပါ။';
    return true;
  }
  voiceStatus.textContent = `Command: ${on ? 'Turn on' : 'Turn off'} LED ${channel}`;
  sendCommand(channel, on);
  return true;
}

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 3;
  recognition.addEventListener('start', () => {
    voiceCommandHandled = false;
    voiceButton.classList.add('is-listening');
    voiceButton.setAttribute('aria-pressed', 'true');
    voiceStatus.textContent = 'နားထောင်နေပါတယ်… English command ကိုပြောပါ။';
  });
  recognition.addEventListener('result', (event) => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      for (let alternative = 0; alternative < result.length; alternative += 1) {
        const transcript = result[alternative].transcript?.trim();
        if (transcript && handleVoiceCommand(transcript)) {
          recognition.stop();
          return;
        }
      }
      if (result.isFinal && !voiceCommandHandled) {
        const transcript = result[0]?.transcript?.trim();
        voiceStatus.textContent = transcript
          ? `ကြားရသည်: “${transcript}” — “Turn on 1” ပုံစံနဲ့ ထပ်ပြောကြည့်ပါ။`
          : 'အသံကို စာသားပြောင်းမရပါ။ ထပ်ပြောကြည့်ပါ။';
      }
    }
  });
  recognition.addEventListener('error', (event) => {
    const messages = {
      'not-allowed': 'Microphone permission ကို browser settings မှာ Allow လုပ်ပါ။',
      'service-not-allowed': 'ဒီ browser မှာ speech recognition ကို ခွင့်မပြုပါ။ Chrome မှာစမ်းကြည့်ပါ။',
      'no-speech': 'အသံမကြားရပါ။ ထပ်စမ်းကြည့်ပါ။',
      'network': 'Speech recognition အတွက် internet connection ကို စစ်ပါ။',
    };
    voiceStatus.textContent = messages[event.error] || `အသံဖတ်ရာမှာ ပြဿနာရှိပါတယ် (${event.error})။`;
  });
  recognition.addEventListener('end', () => {
    voiceButton.classList.remove('is-listening');
    voiceButton.setAttribute('aria-pressed', 'false');
  });
  voiceButton.addEventListener('click', () => {
    try {
      recognition.start();
    } catch {
      voiceStatus.textContent = 'အသံဖတ်စနစ် အလုပ်လုပ်နေပြီးသားပါ။ ခဏစောင့်ပြီး ထပ်နှိပ်ပါ။';
    }
  });
} else {
  voiceButton.disabled = true;
  voiceStatus.textContent = 'ဒီ browser မှာ voice recognition မရနိုင်ပါ။ Android Chrome မှာဖွင့်ပါ။';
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
