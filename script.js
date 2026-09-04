// ─────────────────────────────────────────────
// GLOBAL APP STATE
// ─────────────────────────────────────────────
const MAX_POINTS = 80;
const { csvCell, parsePacket } = window.TelemetryUtils;
let running = false;
let simInterval = null;
let autoSimOn = false;
let packetCount = 0;
let errPackets = 0;
let missionStartTime = null;
let metInterval = null;
let telemetryLog = [];
let csvRows = [];

// GPS tracking architecture
let gpsPath = [];
let gpsMarker = null;
let gpsPolyline = null;
let map;

// Cached container data objects
let latest = {
  alt: 0, temp: 25, pres: 101.3, volt: 3.7,
  lat: 28.6139, lon: 77.2090, galt: 0, sats: 0,
  drate: 0, roll: 0, pitch: 0, yaw: 0,
  p_temp: 25, p_pres: 101.3, p_volt: 3.7,
  sep: false, chute: false,
  state: 'PRE-LAUNCH', mode: 'IDLE',
  err: '0000'
};

// Timeseries datasets arrays
const chartData = {
  labels: [],
  alt: [], temp: [], pres: [], drate: [], volt: []
};

let charts = {};

// ─────────────────────────────────────────────
// CHART UTILITIES
// ─────────────────────────────────────────────
const CHART_OPTIONS = (color) => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { display: false },
    y: {
      grid: { color: 'rgba(26,53,80,0.5)' },
      ticks: { color: '#5a8aaa', font: { family: 'Share Tech Mono', size: 9 }, maxTicksLimit: 4 }
    }
  },
  elements: {
    point: { radius: 0 },
    line: { tension: 0.3 }
  }
});

function makeChart(id, color) {
  const ctx = document.getElementById(id).getContext('2d');
  return new Chart(ctx, {
    type: 'line',
    data: {
      labels: chartData.labels,
      datasets: [{
        data: chartData[id.replace('chart-','').replace('-','')],
        borderColor: color,
        backgroundColor: color.replace(')', ',0.08)').replace('rgb','rgba'),
        fill: true,
        borderWidth: 1.5
      }]
    },
    options: CHART_OPTIONS(color)
  });
}

function initCharts() {
  charts.alt  = makeChart('chart-alt',  'rgb(0,212,255)');
  charts.pres = makeChart('chart-pres', 'rgb(0,170,255)');
  charts.temp = makeChart('chart-temp', 'rgb(240,165,0)');

  // Descent rate + volt dual mapping configurations
  const ctx = document.getElementById('chart-drate').getContext('2d');
  charts.drate = new Chart(ctx, {
    type: 'line',
    data: {
      labels: chartData.labels,
      datasets: [
        {
          data: chartData.drate,
          borderColor: 'rgb(0,230,118)',
          backgroundColor: 'rgba(0,230,118,0.06)',
          fill: true, borderWidth: 1.5,
          label: 'Descent'
        },
        {
          data: chartData.volt,
          borderColor: 'rgb(240,165,0)',
          backgroundColor: 'rgba(240,165,0,0.04)',
          fill: false, borderWidth: 1.5,
          label: 'Voltage'
        }
      ]
    },
    options: { ...CHART_OPTIONS('rgb(0,230,118)'), plugins: { legend: { display: false } } }
  });
}

function pushChartPoint(t, alt, temp, pres, drate, volt) {
  chartData.labels.push(t);
  chartData.alt.push(alt);
  chartData.temp.push(temp);
  chartData.pres.push(pres);
  chartData.drate.push(drate);
  chartData.volt.push(volt);
  if (chartData.labels.length > MAX_POINTS) {
    chartData.labels.shift();
    chartData.alt.shift();
    chartData.temp.shift();
    chartData.pres.shift();
    chartData.drate.shift();
    chartData.volt.shift();
  }
  Object.values(charts).forEach(c => c.update('none'));
}

// ─────────────────────────────────────────────
// LEAFLET MAP ARCHITECTURE
// ─────────────────────────────────────────────
function initMap() {
  map = L.map('map', { zoomControl: true, attributionControl: false }).setView([28.6139, 77.2090], 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    className: 'map-tiles'
  }).addTo(map);

  // Apply CSS color shifting directly onto raw map tiles assets
  const style = document.createElement('style');
  style.textContent = '.map-tiles { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9); }';
  document.head.appendChild(style);

  const icon = L.divIcon({
    html: '<div style="width:12px;height:12px;background:#00d4ff;border:2px solid #fff;border-radius:50%;box-shadow:0 0 8px #00d4ff"></div>',
    iconSize: [12,12], iconAnchor: [6,6], className: ''
  });
  gpsMarker = L.marker([28.6139, 77.2090], { icon }).addTo(map);
  gpsPath.push([28.6139, 77.2090]);
  gpsPolyline = L.polyline(gpsPath, { color: '#00d4ff', weight: 2, opacity: 0.7 }).addTo(map);
}

function updateMap(lat, lon, alt) {
  if (!map) return;
  gpsMarker.setLatLng([lat, lon]);
  gpsPath.push([lat, lon]);
  if (gpsPath.length > 500) gpsPath.shift();
  gpsPolyline.setLatLngs(gpsPath);

  const start = gpsPath[0];
  const dist = map.distance(start, [lat, lon]);

  document.getElementById('map-lat').textContent = lat.toFixed(6);
  document.getElementById('map-lon').textContent = lon.toFixed(6);
  document.getElementById('map-alt').textContent = alt.toFixed(1);
  document.getElementById('map-dist').textContent = dist.toFixed(1);
}

// ─────────────────────────────────────────────
// ORIENTATION CANVAS ENGINE (2D HORIZON)
// ─────────────────────────────────────────────
const orientCanvas = document.getElementById('orient-canvas');
const octx = orientCanvas.getContext('2d');

function drawHorizon(roll, pitch, yaw) {
  const w = orientCanvas.width, h = orientCanvas.height;
  octx.clearRect(0, 0, w, h);
  octx.fillStyle = '#050a0f';
  octx.fillRect(0, 0, w, h);

  const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.42;

  octx.save();
  octx.beginPath();
  octx.arc(cx, cy, r, 0, Math.PI * 2);
  octx.clip();

  octx.save();
  octx.translate(cx, cy);
  octx.rotate(roll * Math.PI / 180);
  const pitchOffset = (pitch / 90) * r;
  const skyGrad = octx.createLinearGradient(0, -r, 0, r);
  skyGrad.addColorStop(0, '#0a3a6e');
  skyGrad.addColorStop(1, '#1565c0');
  octx.fillStyle = skyGrad;
  octx.fillRect(-r, -r + pitchOffset, r * 2, r);

  const gndGrad = octx.createLinearGradient(0, 0, 0, r);
  gndGrad.addColorStop(0, '#3e2723');
  gndGrad.addColorStop(1, '#1a0f0a');
  octx.fillStyle = gndGrad;
  octx.fillRect(-r, pitchOffset, r * 2, r);

  octx.strokeStyle = '#ffffff';
  octx.lineWidth = 1.5;
  octx.beginPath();
  octx.moveTo(-r, pitchOffset);
  octx.lineTo(r, pitchOffset);
  octx.stroke();

  octx.strokeStyle = 'rgba(255,255,255,0.5)';
  octx.lineWidth = 1;
  octx.font = '8px Share Tech Mono';
  octx.fillStyle = 'rgba(255,255,255,0.6)';
  [-30,-20,-10,10,20,30].forEach(deg => {
    const y = pitchOffset - (deg / 90) * r;
    const len = deg % 20 === 0 ? 28 : 18;
    octx.beginPath();
    octx.moveTo(-len/2, y); octx.lineTo(len/2, y);
    octx.stroke();
    if (deg % 20 === 0) {
      octx.fillText(Math.abs(deg), len/2+3, y+3);
      octx.fillText(Math.abs(deg), -len/2-20, y+3);
    }
  });
  octx.restore();
  octx.restore();

  octx.strokeStyle = '#00d4ff';
  octx.lineWidth = 2;
  octx.beginPath();
  octx.arc(cx, cy, r, 0, Math.PI * 2);
  octx.stroke();

  octx.strokeStyle = '#ffeb3b';
  octx.lineWidth = 2;
  octx.beginPath();
  octx.moveTo(cx - 28, cy); octx.lineTo(cx - 8, cy);
  octx.moveTo(cx + 8, cy); octx.lineTo(cx + 28, cy);
  octx.moveTo(cx, cy - 8); octx.lineTo(cx, cy + 8);
  octx.arc(cx, cy, 5, 0, Math.PI * 2);
  octx.stroke();

  octx.fillStyle = '#0a1520';
  octx.fillRect(cx - 60, h - 20, 120, 18);
  octx.strokeStyle = '#1a3550';
  octx.lineWidth = 1;
  octx.strokeRect(cx - 60, h - 20, 120, 18);
  const dirs = {0:'N',45:'NE',90:'E',135:'SE',180:'S',225:'SW',270:'W',315:'NW'};
  for (let d = -90; d <= 90; d += 15) {
    const hdg = ((yaw + d) % 360 + 360) % 360;
    const x = cx + (d / 90) * 56;
    octx.fillStyle = dirs[Math.round(hdg/45)*45] ? '#00d4ff' : 'rgba(255,255,255,0.4)';
    octx.font = '9px Share Tech Mono';
    octx.textAlign = 'center';
    const lbl = dirs[Math.round(hdg/45)*45] || Math.round(hdg);
    octx.fillText(lbl, x, h - 6);
  }
  octx.strokeStyle = '#ffeb3b';
  octx.lineWidth = 2;
  octx.beginPath();
  octx.moveTo(cx, h - 20);
  octx.lineTo(cx, h - 14);
  octx.stroke();
}

// ─────────────────────────────────────────────
// UI DATA RENDER ENGINE
// ─────────────────────────────────────────────
function updateUI(d) {
  document.getElementById('t-mtime').textContent = d.mtime || '--';
  document.getElementById('t-pktcnt').textContent = packetCount;
  document.getElementById('t-mode').textContent = d.mode;
  document.getElementById('t-state').textContent = d.state;
  document.getElementById('t-alt').textContent = d.alt.toFixed(1);
  document.getElementById('t-temp').textContent = d.temp.toFixed(1);
  document.getElementById('t-pres').textContent = d.pres.toFixed(2);
  document.getElementById('t-volt').textContent = d.volt.toFixed(2);
  document.getElementById('t-lat').textContent = d.lat.toFixed(6);
  document.getElementById('t-lon').textContent = d.lon.toFixed(6);
  document.getElementById('t-galt').textContent = d.galt.toFixed(1);
  document.getElementById('t-sats').textContent = d.sats;
  document.getElementById('t-drate').textContent = d.drate.toFixed(2);

  document.getElementById('p-temp').textContent = d.p_temp.toFixed(1);
  document.getElementById('p-pres').textContent = d.p_pres.toFixed(2);
  document.getElementById('p-volt').textContent = d.p_volt.toFixed(2);
  document.getElementById('p-roll').textContent = d.roll.toFixed(1);
  document.getElementById('p-pitch').textContent = d.pitch.toFixed(1);
  document.getElementById('p-yaw').textContent = d.yaw.toFixed(1);

  const sepEl = document.getElementById('p-sep');
  sepEl.textContent = d.sep ? 'SEPARATED' : 'NOT SEP';
  sepEl.style.color = d.sep ? 'var(--ok)' : 'var(--warn)';

  const chuteEl = document.getElementById('p-chute');
  chuteEl.textContent = d.chute ? 'DEPLOYED' : 'INACTIVE';
  chuteEl.style.color = d.chute ? 'var(--danger)' : 'var(--ok)';

  document.getElementById('cv-alt').textContent  = d.alt.toFixed(1);
  document.getElementById('cv-pres').textContent = d.pres.toFixed(2);
  document.getElementById('cv-temp').textContent = d.temp.toFixed(1);
  document.getElementById('cv-drate').textContent = d.drate.toFixed(2);
  document.getElementById('cv-volt').textContent = d.volt.toFixed(2);

  const errStr = d.err || '0000';
  const condLabels = ['Descent ✓','GPS ✓','Payload Sep ✓','Parachute ✓'];
  const faultLabels = ['Descent ✗','GPS ✗','Sep FAIL','Chute DEPLOY'];

  ['e0','e1','e2','e3'].forEach((id, i) => {
    const el = document.getElementById(id);
    const cel = document.getElementById('ec'+i);
    const isFault = errStr[i] === '1';
    el.textContent = errStr[i];
    el.classList.toggle('fault', isFault);
    cel.textContent = isFault ? faultLabels[i] : condLabels[i];
    cel.classList.toggle('fault', isFault);
  });

  drawHorizon(d.roll, d.pitch, d.yaw);
  document.getElementById('ov-roll').textContent  = d.roll.toFixed(1) + '°';
  document.getElementById('ov-pitch').textContent = d.pitch.toFixed(1) + '°';
  document.getElementById('ov-yaw').textContent   = d.yaw.toFixed(1) + '°';

  document.getElementById('pkt-count').textContent = packetCount;
  document.getElementById('rx-pkt').textContent = packetCount;
  document.getElementById('err-pkt').textContent = errPackets;
  document.getElementById('t-pktcnt').textContent = packetCount;

  const rssi = -60 - Math.floor(Math.random() * 30);
  document.getElementById('rssi-val').textContent = rssi;
}

// ─────────────────────────────────────────────
// PACKET PROCESSING
// ─────────────────────────────────────────────
function ingestPacket(raw) {
  const d = parsePacket(raw);
  if (!d) { errPackets++; return; }
  packetCount++;
  latest = d;
  const t = new Date().toISOString().substr(11,8);

  pushChartPoint(t, d.alt, d.temp, d.pres, d.drate, d.volt);
  updateMap(d.lat, d.lon, d.galt);
  updateUI(d);

  const line = `[${t}] PKT#${packetCount} ALT=${d.alt.toFixed(1)} T=${d.temp.toFixed(1)} P=${d.pres.toFixed(2)} DRATE=${d.drate.toFixed(2)} ERR=${d.err}`;
  addLogLine(line);

  csvRows.push([
    d.teamid, d.mtime, packetCount, d.mode, d.state, d.alt.toFixed(2),
    d.temp.toFixed(2), d.pres.toFixed(3), d.volt.toFixed(2), d.lat.toFixed(6),
    d.lon.toFixed(6), d.galt.toFixed(2), d.sats, d.drate.toFixed(2),
    d.roll.toFixed(2), d.pitch.toFixed(2), d.yaw.toFixed(2), d.p_temp.toFixed(2),
    d.p_pres.toFixed(3), d.p_volt.toFixed(2), d.sep ? 1 : 0, d.chute ? 1 : 0, d.err
  ].map(csvCell).join(','));
}

function addLogLine(txt) {
  telemetryLog.push(txt);
  if (telemetryLog.length > 200) telemetryLog.shift();
  const el = document.getElementById('telemetry-log');
  const div = document.createElement('div');
  div.className = 'log-line';
  div.textContent = txt;
  el.appendChild(div);
  if (el.children.length > 100) el.removeChild(el.firstChild);
  el.scrollTop = el.scrollHeight;
}

// ─────────────────────────────────────────────
// HARDWARE SIMULATION LAYER
// ─────────────────────────────────────────────
let simAlt = 0, simAscending = true, simT = 0;

function generateSimPacket() {
  simT++;
  if (simAscending) {
    simAlt += 2 + Math.random() * 3;
    if (simAlt > 350) simAscending = false;
  } else {
    simAlt -= 8 + Math.random() * 2;
    if (simAlt < 0) simAlt = 0;
  }
  const drate = simAscending ? -(2 + Math.random()*3) : (8 + Math.random()*2);
  const temp = 25 - simAlt * 0.006 + (Math.random()-0.5);
  const pres = 101.3 * Math.exp(-simAlt / 8500) + (Math.random()-0.5)*0.1;
  const volt = 3.7 - simT * 0.0005 + (Math.random()-0.5)*0.02;
  const lat = 28.6139 + (Math.random()-0.5) * 0.001 * simT * 0.01;
  const lon = 77.2090 + (Math.random()-0.5) * 0.001 * simT * 0.01;
  const roll  = Math.sin(simT*0.05)*15 + (Math.random()-0.5)*3;
  const pitch = Math.cos(simT*0.04)*10 + (Math.random()-0.5)*2;
  const yaw   = (simT * 2) % 360;
  const sep = simAlt < 100 && !simAscending ? 1 : 0;
  const chute = simAlt < 50 && !simAscending ? 1 : 0;
  const descentErr = (!simAscending && (drate < 8 || drate > 10)) ? 1 : 0;
  const gpsErr = Math.random() < 0.02 ? 1 : 0;
  const sepErr = sep ? 0 : 0;
  const chuteErr = chute ? 1 : 0;
  const state = simAscending ? 'ASCENT' : simAlt > 100 ? 'DESCENT' : sep ? 'LANDED' : 'DESCENT';
  const mtime = String(Math.floor(simT / 60)).padStart(2,'0') + ':' + String(simT % 60).padStart(2,'0');

  return `1234,${mtime},${simT},FLIGHT,${state},${simAlt.toFixed(2)},${temp.toFixed(2)},${pres.toFixed(3)},${volt.toFixed(3)},${lat.toFixed(6)},${lon.toFixed(6)},${simAlt.toFixed(2)},8,${drate.toFixed(2)},${roll.toFixed(2)},${pitch.toFixed(2)},${yaw.toFixed(2)},${(temp+0.3).toFixed(2)},${(pres-0.1).toFixed(3)},${(volt-0.05).toFixed(3)},${sep},${chute},${descentErr}${gpsErr}${sepErr}${chuteErr}`;
}

function injectSimPacket() {
  if (!running) {
    setStatus('Start telemetry first.', 'warn');
    return;
  }
  ingestPacket(generateSimPacket());
}

function toggleAutoSim() {
  autoSimOn = !autoSimOn;
  document.getElementById('btn-autosim').textContent = 'Auto Sim: ' + (autoSimOn ? 'ON' : 'OFF');
  document.getElementById('btn-autosim').style.color = autoSimOn ? 'var(--ok)' : 'var(--accent)';
  if (autoSimOn && running) {
    simInterval = setInterval(() => ingestPacket(generateSimPacket()), 1000);
  } else {
    clearInterval(simInterval);
  }
}

// ─────────────────────────────────────────────
// CORE INSTRUMENT CONTROL MODULES
// ─────────────────────────────────────────────
function startTelemetry() {
  running = true;
  document.getElementById('btn-start').classList.add('btn-disabled');
  document.getElementById('btn-stop').classList.remove('btn-disabled');
  document.getElementById('mission-phase').textContent = 'ACTIVE';
  document.getElementById('mission-phase').style.borderColor = 'var(--ok)';
  document.getElementById('mission-phase').style.color = 'var(--ok)';
  if (!missionStartTime) {
    missionStartTime = Date.now();
    metInterval = setInterval(updateMET, 1000);
  }
  setStatus('Telemetry streaming started.', 'ok');
  if (autoSimOn) simInterval = setInterval(() => ingestPacket(generateSimPacket()), 1000);
}

function stopTelemetry() {
  running = false;
  clearInterval(simInterval);
  document.getElementById('btn-start').classList.remove('btn-disabled');
  document.getElementById('btn-stop').classList.add('btn-disabled');
  document.getElementById('mission-phase').textContent = 'STANDBY';
  document.getElementById('mission-phase').style.borderColor = 'var(--accent)';
  document.getElementById('mission-phase').style.color = 'var(--accent)';
  setStatus('Telemetry streaming stopped.', 'warn');
}

function updateMET() {
  if (!missionStartTime) return;
  const s = Math.floor((Date.now() - missionStartTime) / 1000);
  const h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sec = s%60;
  document.getElementById('mission-clock').textContent =
    'T+' + String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0') + ':' + String(sec).padStart(2,'0');
}

function syncTime() {
  setStatus('PC time synced: ' + new Date().toISOString().substr(0,19), 'ok');
}

function resetPackets() {
  packetCount = 0; errPackets = 0; simT = 0; simAlt = 0; simAscending = true;
  csvRows = [];
  chartData.labels.length = 0;
  chartData.alt.length = 0; chartData.temp.length = 0;
  chartData.pres.length = 0; chartData.drate.length = 0; chartData.volt.length = 0;
  Object.values(charts).forEach(c => c.update());
  document.getElementById('telemetry-log').replaceChildren();
  gpsPath.length = 0;
  setStatus('Packet counter and buffers reset.', 'warn');
}

function setStatus(msg, level='ok') {
  const el = document.getElementById('cmd-status');
  el.textContent = '[ ' + msg.toUpperCase() + ' ]';
  el.style.color = level === 'ok' ? 'var(--ok)' : level === 'warn' ? 'var(--warn)' : 'var(--danger)';
  el.style.borderColor = level === 'ok' ? 'rgba(0,230,118,0.2)' : level === 'warn' ? 'rgba(240,165,0,0.2)' : 'rgba(255,59,59,0.2)';
}

// ─────────────────────────────────────────────
// CRITICAL MISSION CRITICAL INTERRUPTS
// ─────────────────────────────────────────────
function logCmd(msg, cls='') {
  const el = document.getElementById('exec-log');
  const t = new Date().toISOString().substr(11,8);
  const div = document.createElement('div');
  div.className = 'exec-log-entry ' + cls;
  div.textContent = `[${t}] ${msg}`;
  el.appendChild(div);
  el.scrollTop = el.scrollHeight;
  setStatus(msg, cls === 'danger' ? 'danger' : cls === 'warn' ? 'warn' : 'ok');
}

async function sendSerialCommand(command, label, level) {
  if (!serialPort?.writable) {
    logCmd(`${label} NOT SENT — SERIAL NOT CONNECTED`, 'danger');
    return false;
  }

  const writer = serialPort.writable.getWriter();
  try {
    await writer.write(new TextEncoder().encode(`${command}\n`));
    logCmd(`${label} SENT`, level);
    return true;
  } catch (error) {
    logCmd(`${label} FAILED — ${error.message}`, 'danger');
    return false;
  } finally {
    writer.releaseLock();
  }
}

async function cmdSeparate() {
  if (!confirm('Confirm: Execute MANUAL SEPARATION?')) return;
  await sendSerialCommand('CMD,SEPARATE', 'CMD MANUAL SEPARATION', 'warn');
}
async function cmdParachute() {
  if (!confirm('⚠ Confirm: Deploy EMERGENCY PARACHUTE?')) return;
  await sendSerialCommand('CMD,PARACHUTE', 'CMD EMERGENCY PARACHUTE', 'danger');
}
async function cmdRedundant() {
  if (!confirm('⚠⚠ Confirm: REDUNDANT ACTIVATION? This is a critical command.')) return;
  await sendSerialCommand('CMD,REDUNDANT', 'CMD REDUNDANT ACTIVATION', 'danger');
}
async function cmdAbort() {
  if (!confirm('ABORT MISSION — are you sure?')) return;
  if (await sendSerialCommand('CMD,ABORT', 'MISSION ABORT', 'danger')) stopTelemetry();
}

// ─────────────────────────────────────────────
// DATA STORAGE STRATEGIES
// ─────────────────────────────────────────────
function exportCSV() {
  const header = 'TEAM_ID,MISSION_TIME,PKT_COUNT,MODE,STATE,ALT,TEMP,PRESSURE,VOLTAGE,LAT,LON,GPS_ALT,SATS,DESCENT_RATE,ROLL,PITCH,YAW,P_TEMP,P_PRES,P_VOLT,SEPARATION,PARACHUTE,ERROR_CODE\n';
  const blob = new Blob([header + csvRows.join('\n')], {type:'text/csv'});
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = objectUrl;
  a.download = 'cansat_telemetry_' + Date.now() + '.csv'; a.click();
  URL.revokeObjectURL(objectUrl);
  setStatus('CSV exported: ' + csvRows.length + ' packets.', 'ok');
}

function exportGraph() {
  const canvas = document.getElementById('chart-alt');
  const a = document.createElement('a'); a.href = canvas.toDataURL('image/png');
  a.download = 'cansat_altitude_chart_' + Date.now() + '.png'; a.click();
  setStatus('Altitude graph exported as PNG.', 'ok');
}

// ─────────────────────────────────────────────
// WEB SERIAL LINK PROTOCOLS
// ─────────────────────────────────────────────
let serialPort = null, serialReader = null, serialReadTask = null;

async function connectSerial() {
  if (!('serial' in navigator)) {
    setStatus('Web Serial API not supported in this browser.', 'danger');
    return;
  }
  if (serialPort) {
    await disconnectSerial();
    return;
  }
  try {
    serialPort = await navigator.serial.requestPort();
    await serialPort.open({ baudRate: 9600 });
    document.getElementById('btn-serial').textContent = 'Disconnect Serial';
    document.getElementById('serial-status').textContent = 'CONNECTED';
    document.getElementById('serial-status').style.color = 'var(--ok)';
    setStatus('Serial port connected.', 'ok');
    serialReadTask = readSerial();
  } catch (e) {
    serialPort = null;
    setStatus('Serial connection failed: ' + e.message, 'danger');
  }
}

async function readSerial() {
  const decoder = new TextDecoder();
  serialReader = serialPort.readable.getReader();
  let buf = '';
  try {
    while (serialPort) {
      const { value, done } = await serialReader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (running && line) ingestPacket(line);
      }
    }
  } catch (error) {
    if (serialPort) setStatus('Serial read failed: ' + error.message, 'danger');
  } finally {
    serialReader?.releaseLock();
    serialReader = null;
  }
}

async function disconnectSerial() {
  const port = serialPort;
  serialPort = null;
  try {
    if (serialReader) await serialReader.cancel();
    if (serialReadTask) await serialReadTask;
    if (port) await port.close();
  } catch (error) {
    setStatus('Serial disconnect warning: ' + error.message, 'warn');
  } finally {
    document.getElementById('btn-serial').textContent = 'Connect Serial';
    document.getElementById('serial-status').textContent = 'NOT CONNECTED';
    document.getElementById('serial-status').style.color = 'var(--text-dim)';
    serialReadTask = null;
    setStatus('Serial port disconnected.', 'warn');
  }
}

// ─────────────────────────────────────────────
// REALTIME VIDEO RECORDING CAPABILITIES
// ─────────────────────────────────────────────
let videoStream = null;

async function loadCameras() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const sel = document.getElementById('camera-select');
    sel.replaceChildren();
    devices.filter(d => d.kind === 'videoinput').forEach((d, i) => {
      const opt = document.createElement('option');
      opt.value = d.deviceId; opt.textContent = d.label || 'Camera ' + (i+1);
      sel.appendChild(opt);
    });
  } catch {}
}

async function startCamera() {
  const deviceId = document.getElementById('camera-select').value;
  try {
    const constraints = deviceId
      ? { video: { deviceId: { exact: deviceId } } }
      : { video: true };
    videoStream = await navigator.mediaDevices.getUserMedia(constraints);
    document.getElementById('live-video').srcObject = videoStream;
    document.getElementById('video-status').textContent = '● LIVE';
    document.getElementById('video-status').className = 'video-status live';
    await loadCameras();
  } catch (e) {
    setStatus('Camera error: ' + e.message, 'danger');
  }
}

function stopCamera() {
  if (videoStream) {
    videoStream.getTracks().forEach(t => t.stop());
    videoStream = null;
    document.getElementById('live-video').srcObject = null;
    document.getElementById('video-status').textContent = 'OFFLINE';
    document.getElementById('video-status').className = 'video-status';
  }
}

// ─────────────────────────────────────────────
// LIFECYCLE INIT BOOTSTRAP
// ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initCharts();
  initMap();
  drawHorizon(0, 0, 0);
  loadCameras();
  updateUI(latest);
});

window.addEventListener('pagehide', () => {
  stopCamera();
  if (serialReader) void serialReader.cancel();
});
