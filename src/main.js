import mqtt from 'mqtt';
import { 
  createIcons, 
  Clock, 
  Radio, 
  Power, 
  Activity, 
  ShieldCheck, 
  ShieldAlert, 
  Shield, 
  Wind, 
  Ruler, 
  Lightbulb, 
  Lock, 
  Unlock, 
  Bell, 
  Zap, 
  Terminal,
  Info,
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  Settings,
  X
} from 'lucide';
import './style.css';

function refreshIcons() {
  createIcons({
    icons: {
      Clock, Radio, Power, Activity, ShieldCheck, ShieldAlert, Shield, Wind, Ruler, Lightbulb, Lock, Unlock, Bell, Zap, Terminal, Info, CheckCircle, AlertTriangle, AlertCircle, Settings, X
    }
  });
}

let client = null;
let isBrokerConnected = false;
let isEspOnline = false;
let messageCount = 0;
let lastPirDetectionTime = null;
let lastEspHeartbeat = 0;
const WATCHDOG_TIMEOUT_MS = 6000;
let isDraggingServo = false;

let sensorData = {
  pir: 0,
  gas: 0,
  jarak_cm: 0.0
};

let actuatorData = {
  led: 'off',
  buzzer: 'off',
  relay: 'off',
  servo: 0
};

const mqttHostInput = document.getElementById('mqtt-host');
const mqttPortInput = document.getElementById('mqtt-port');
const mqttUserInput = document.getElementById('mqtt-user');
const mqttPassInput = document.getElementById('mqtt-pass');
const mqttProtocolInput = document.getElementById('mqtt-protocol');
const btnConnectMqtt = document.getElementById('btn-connect-mqtt');

const settingsModal = document.getElementById('settings-modal');
const settingsCard = document.getElementById('settings-card');
const btnOpenSettings = document.getElementById('btn-open-settings');
const btnOpenSettingsBanner = document.getElementById('btn-open-settings-banner');
const btnCloseSettings = document.getElementById('btn-close-settings');
const btnCancelSettings = document.getElementById('btn-cancel-settings');

const connPulse = document.getElementById('conn-pulse');
const connDot = document.getElementById('conn-dot');
const connText = document.getElementById('conn-text');
const connTarget = document.getElementById('conn-target');

const espPulse = document.getElementById('esp-pulse');
const espDot = document.getElementById('esp-dot');
const espStatusText = document.getElementById('esp-status-text');

function openSettingsModal() {
  if (!settingsModal) return;
  settingsModal.classList.remove('opacity-0', 'pointer-events-none');
  settingsModal.classList.add('opacity-100', 'pointer-events-auto');
  if (settingsCard) {
    settingsCard.classList.remove('scale-95');
    settingsCard.classList.add('scale-100');
  }
}

function closeSettingsModal() {
  if (!settingsModal) return;
  settingsModal.classList.remove('opacity-100', 'pointer-events-auto');
  settingsModal.classList.add('opacity-0', 'pointer-events-none');
  if (settingsCard) {
    settingsCard.classList.remove('scale-100');
    settingsCard.classList.add('scale-95');
  }
}

const pollerStatusText = document.getElementById('poller-status-text');
const securityStatusText = document.getElementById('security-status-text');
const securitySystemIcon = document.getElementById('security-system-icon');
const mqttMsgCount = document.getElementById('mqtt-msg-count');

const pirCard = document.getElementById('pir-card');
const pirIconBg = document.getElementById('pir-icon-bg');
const pirIcon = document.getElementById('pir-icon');
const pirBadge = document.getElementById('pir-badge');
const pirValue = document.getElementById('pir-value');
const pirLastTime = document.getElementById('pir-last-time');

const gasCard = document.getElementById('gas-card');
const gasIconBg = document.getElementById('gas-icon-bg');
const gasIcon = document.getElementById('gas-icon');
const gasBadge = document.getElementById('gas-badge');
const gasValue = document.getElementById('gas-value');
const gasStatusLabel = document.getElementById('gas-status-label');
const gasBar = document.getElementById('gas-bar');

const distanceCard = document.getElementById('distance-card');
const distanceBadge = document.getElementById('distance-badge');
const distanceValue = document.getElementById('distance-value');
const distanceProximityLabel = document.getElementById('distance-proximity-label');
const distanceBarFill = document.getElementById('distance-bar-fill');

const ledCard = document.getElementById('led-card');
const ledIconBg = document.getElementById('led-icon-bg');
const ledIcon = document.getElementById('led-icon');
const ledStatusBadge = document.getElementById('led-status-badge');
const ledToggle = document.getElementById('led-toggle');
const btnLedOn = document.getElementById('btn-led-on');
const btnLedOff = document.getElementById('btn-led-off');

const servoCard = document.getElementById('servo-card');
const servoIconBg = document.getElementById('servo-icon-bg');
const servoIcon = document.getElementById('servo-icon');
const servoStatusBadge = document.getElementById('servo-status-badge');
const servoSlider = document.getElementById('servo-slider');
const servoAngleDisplay = document.getElementById('servo-angle-display');
const servoAngleText = document.getElementById('servo-angle-text');
const doorRotateG = document.getElementById('door-rotate-g');
const sliderTooltip = document.getElementById('slider-tooltip');

const buzzerCard = document.getElementById('buzzer-card');
const buzzerIconBg = document.getElementById('buzzer-icon-bg');
const buzzerIcon = document.getElementById('buzzer-icon');
const buzzerStatusBadge = document.getElementById('buzzer-status-badge');
const buzzerToggle = document.getElementById('buzzer-toggle');
const buzzerWave1 = document.getElementById('buzzer-wave-1');
const buzzerWave2 = document.getElementById('buzzer-wave-2');
const buzzerAlarmStatus = document.getElementById('buzzer-alarm-status');

const relayCard = document.getElementById('relay-card');
const relayIconBg = document.getElementById('relay-icon-bg');
const relayIcon = document.getElementById('relay-icon');
const relayStatusBadge = document.getElementById('relay-status-badge');
const relayToggle = document.getElementById('relay-toggle');
const relayVoltageText = document.getElementById('relay-voltage-text');

const logsContainer = document.getElementById('logs-container');
const btnClearLogs = document.getElementById('btn-clear-logs');
const clockDisplay = document.getElementById('realtime-clock');
const dateDisplay = document.getElementById('realtime-date');
const toastContainer = document.getElementById('toast-container');

function addLog(source, message, type = 'info') {
  const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
  let colorClass = 'text-slate-650';
  
  if (type === 'success') colorClass = 'text-accentGreen font-bold';
  if (type === 'error') colorClass = 'text-accentRose font-bold';
  if (type === 'warning') colorClass = 'text-accentYellow font-semibold';
  if (type === 'info') colorClass = 'text-brand-600';

  const logLine = document.createElement('div');
  logLine.className = `leading-relaxed border-b border-slate-100 pb-1`;
  logLine.innerHTML = `<span class="text-slate-455 font-medium">[${time}]</span> <span class="text-slate-500 font-semibold">[${source}]</span> <span class="${colorClass}">${message}</span>`;
  
  logsContainer.appendChild(logLine);
  logsContainer.scrollTop = logsContainer.scrollHeight;

  while (logsContainer.children.length > 55) {
    logsContainer.removeChild(logsContainer.firstChild);
  }
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `glass-card pointer-events-auto flex items-center gap-3 px-5 py-4 rounded-2xl text-sm font-semibold border shadow-xl transition-all duration-300 transform translate-y-4 opacity-0`;
  
  let icon = 'info';
  let iconColor = 'text-brand-600';
  if (type === 'success') {
    icon = 'check-circle';
    iconColor = 'text-accentGreen';
    toast.style.borderColor = 'rgba(5, 150, 105, 0.2)';
  } else if (type === 'error') {
    icon = 'alert-triangle';
    iconColor = 'text-accentRose';
    toast.style.borderColor = 'rgba(225, 29, 72, 0.2)';
  } else if (type === 'warning') {
    icon = 'alert-circle';
    iconColor = 'text-accentYellow';
    toast.style.borderColor = 'rgba(217, 119, 6, 0.2)';
  }

  toast.innerHTML = `
    <span class="${iconColor} flex-shrink-0"><i data-lucide="${icon}" class="w-5 h-5"></i></span>
    <span class="text-slate-700">${message}</span>
  `;

  toastContainer.appendChild(toast);
  refreshIcons();

  setTimeout(() => {
    toast.classList.remove('translate-y-4', 'opacity-0');
  }, 10);

  setTimeout(() => {
    toast.classList.add('translate-y-4', 'opacity-0');
    setTimeout(() => toast.remove(), 350);
  }, 4000);
}

function updateClock() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  clockDisplay.textContent = `${hours}:${minutes}:${seconds}`;

  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  
  const dayName = days[now.getDay()];
  const dayNum = now.getDate();
  const monthName = months[now.getMonth()];
  const year = now.getFullYear();

  dateDisplay.textContent = `${dayName}, ${dayNum} ${monthName} ${year}`;
}

function loadConfig() {
  const host = localStorage.getItem('mqtt_host');
  const port = localStorage.getItem('mqtt_port');
  const user = localStorage.getItem('mqtt_user');
  const pass = localStorage.getItem('mqtt_pass');
  const protocol = localStorage.getItem('mqtt_protocol');
  
  if (mqttHostInput) mqttHostInput.value = host || "x21117dd.ala.asia-southeast1.emqxsl.com"; 
  if (mqttPortInput) mqttPortInput.value = port || "8084"; 
  if (mqttUserInput) mqttUserInput.value = user || "esai";
  if (mqttPassInput) mqttPassInput.value = pass || "admin";
  if (mqttProtocolInput) mqttProtocolInput.value = protocol || ((mqttPortInput.value === '8084' || mqttPortInput.value === '443') ? 'wss' : 'ws');
  
  addLog('System', 'Memuat konfigurasi MQTT tersimpan.', 'info');
}

function setBrokerStatus(connected) {
  isBrokerConnected = connected;
  if (connected) {
    connPulse.className = 'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 pulse-online bg-accentGreen';
    connDot.className = 'relative inline-flex rounded-full h-3 w-3 bg-accentGreen';
    connText.textContent = 'CONNECTED';
    connText.className = 'font-bold text-accentGreen uppercase';
    
    pollerStatusText.textContent = 'Real-Time MQTT';
    pollerStatusText.className = 'text-xs font-bold text-accentGreen';
  } else {
    connPulse.className = 'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 pulse-offline bg-accentRose';
    connDot.className = 'relative inline-flex rounded-full h-3 w-3 bg-accentRose';
    connText.textContent = 'DISCONNECTED';
    connText.className = 'font-bold text-accentRose uppercase';
    
    pollerStatusText.textContent = 'Broker Offline';
    pollerStatusText.className = 'text-xs font-bold text-accentRose';
    setEspStatus(false);
  }
}

function setEspStatus(online) {
  isEspOnline = online;
  
  if (online) {
    espPulse.className = 'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 pulse-online bg-accentGreen';
    espDot.className = 'relative inline-flex rounded-full h-3 w-3 bg-accentGreen';
    espStatusText.textContent = 'ONLINE';
    espStatusText.className = 'font-bold text-accentGreen uppercase';
    setActuatorsInteractive(true);
  } else {
    espPulse.className = 'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 pulse-offline bg-accentRose';
    espDot.className = 'relative inline-flex rounded-full h-3 w-3 bg-accentRose';
    espStatusText.textContent = 'OFFLINE';
    espStatusText.className = 'font-bold text-accentRose uppercase';
    setActuatorsInteractive(false);
  }
}

function setActuatorsInteractive(active) {
  ledToggle.disabled = !active;
  btnLedOn.disabled = !active;
  btnLedOff.disabled = !active;
  servoSlider.disabled = !active;
  buzzerToggle.disabled = !active;
  relayToggle.disabled = !active;

  const cards = [ledCard, servoCard, buzzerCard, relayCard];
  cards.forEach(c => {
    if (active) {
      c.classList.remove('opacity-60', 'pointer-events-none');
    } else {
      c.classList.add('opacity-60');
    }
  });

  const offlineClass = 'bg-slate-100 text-slate-400 border-slate-200';
  const onlineClass = 'bg-brand-50 text-brand-600 border-brand-200';

  const statusLabels = [
    { el: ledStatusBadge, text: actuatorData.led === 'on' ? 'ON' : 'OFF' },
    { el: servoStatusBadge, text: actuatorData.servo > 90 ? 'BUKA' : 'TUTUP' },
    { el: buzzerStatusBadge, text: actuatorData.buzzer === 'on' ? 'ON' : 'OFF' },
    { el: relayStatusBadge, text: actuatorData.relay === 'on' ? 'ON' : 'OFF' }
  ];

  statusLabels.forEach(badge => {
    if (active) {
      badge.el.textContent = badge.text;
      badge.el.className = `px-2 py-0.5 rounded text-[10px] font-bold ${onlineClass} uppercase border`;
    } else {
      badge.el.textContent = 'OFFLINE';
      badge.el.className = `px-2 py-0.5 rounded text-[10px] font-bold ${offlineClass} uppercase border`;
    }
  });
  
  if (active) {
    pirBadge.textContent = sensorData.pir === 1 ? 'AWAS' : 'SIAGA';
    pirBadge.className = `px-2.5 py-0.5 rounded text-[10px] font-bold ${sensorData.pir === 1 ? 'bg-accentRose/10 text-accentRose border-accentRose/20' : 'bg-slate-100 text-accentGreen border-accentGreen/20'} uppercase border`;
    
    let gasLabel = 'NORMAL';
    let gasColor = 'bg-slate-100 text-accentGreen border-accentGreen/20';
    if (sensorData.gas >= 1500) {
      gasLabel = 'BAHAYA';
      gasColor = 'bg-accentRose/10 text-accentRose border-accentRose/20';
    } else if (sensorData.gas >= 800) {
      gasLabel = 'WASPADA';
      gasColor = 'bg-accentYellow/10 text-accentYellow border-accentYellow/20';
    }
    gasBadge.textContent = gasLabel;
    gasBadge.className = `px-2.5 py-0.5 rounded text-[10px] font-bold ${gasColor} uppercase border`;

    distanceBadge.textContent = 'AKTIF';
    distanceBadge.className = 'px-2.5 py-0.5 rounded text-[10px] font-bold bg-brand-50 text-brand-600 border-brand-200 uppercase border';
  } else {
    pirBadge.textContent = 'OFFLINE';
    pirBadge.className = 'px-2.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-400 border-slate-200 uppercase border';
    gasBadge.textContent = 'OFFLINE';
    gasBadge.className = 'px-2.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-400 border-slate-200 uppercase border';
    distanceBadge.textContent = 'OFFLINE';
    distanceBadge.className = 'px-2.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-400 border-slate-200 uppercase border';
  }
}

function updateTelemetryUI() {
  if (sensorData.pir === 1) {
    pirValue.innerHTML = '<span class="text-accentRose flex items-center gap-1.5 animate-pulse"><i data-lucide="shield-alert" class="w-5 h-5 flex-shrink-0"></i> ADA GERAKAN!</span>';
    pirCard.classList.add('alert-active');
    pirIconBg.className = 'p-3.5 bg-accentRose/10 border border-accentRose/20 rounded-2xl text-accentRose';
    
    pirIcon.setAttribute('data-lucide', 'shield-alert');
    pirIcon.className = 'w-6 h-6 transition-transform scale-110';
    
    const currentTime = new Date().toLocaleTimeString('id-ID', { hour12: false });
    if (!lastPirDetectionTime || (new Date() - lastPirDetectionTime > 10000)) { 
      addLog('PIR Sensor', 'Pergerakan mencurigakan terdeteksi di area sensor!', 'warning');
    }
    
    lastPirDetectionTime = new Date();
    pirLastTime.textContent = currentTime;
  } else {
    pirValue.innerHTML = '<span class="text-accentGreen flex items-center gap-1.5"><i data-lucide="shield" class="w-5 h-5 flex-shrink-0"></i> Kondisi Aman</span>';
    pirCard.classList.remove('alert-active');
    pirIconBg.className = 'p-3.5 bg-slate-100 border border-slate-200 rounded-2xl text-accentGreen';
    
    pirIcon.setAttribute('data-lucide', 'eye');
    pirIcon.className = 'w-6 h-6 transition-transform';
  }

  gasValue.textContent = sensorData.gas;
  let gasPercentage = Math.min((sensorData.gas / 4095) * 100, 100);
  gasBar.style.width = `${gasPercentage}%`;

  if (sensorData.gas >= 1500) {
    gasStatusLabel.textContent = 'BAHAYA (ASAP/KEBOCORAN!)';
    gasStatusLabel.className = 'font-bold text-accentRose';
    gasCard.classList.add('alert-active');
    gasBar.className = 'h-full bg-accentRose transition-all duration-500';
    gasIconBg.className = 'p-3.5 bg-accentRose/10 border border-accentRose/20 rounded-2xl text-accentRose';
    gasIcon.className = 'w-6 h-6 animate-bounce';
  } else if (sensorData.gas >= 800) {
    gasStatusLabel.textContent = 'WASPADA (POLUSI)';
    gasStatusLabel.className = 'font-bold text-accentYellow';
    gasCard.classList.remove('alert-active');
    gasBar.className = 'h-full bg-accentYellow transition-all duration-500';
    gasIconBg.className = 'p-3.5 bg-accentYellow/10 border border-accentYellow/20 rounded-2xl text-accentYellow';
    gasIcon.className = 'w-6 h-6';
  } else {
    gasStatusLabel.textContent = 'BERSIH (NORMAL)';
    gasStatusLabel.className = 'font-bold text-accentGreen';
    gasCard.classList.remove('alert-active');
    gasBar.className = 'h-full bg-accentGreen transition-all duration-500';
    gasIconBg.className = 'p-3.5 bg-slate-100 border border-slate-200 rounded-2xl text-accentGreen';
    gasIcon.className = 'w-6 h-6';
  }

  const distance = parseFloat(sensorData.jarak_cm).toFixed(1);
  distanceValue.textContent = distance;
  let distancePercent = Math.min((distance / 80) * 100, 100);
  distanceBarFill.style.width = `${distancePercent}%`;

  if (distance <= 15) {
    distanceProximityLabel.textContent = 'CRITICAL (DEKAT PINTU)';
    distanceProximityLabel.className = 'font-bold text-accentRose';
    distanceBarFill.className = 'h-full bg-accentRose transition-all duration-300';
  } else if (distance <= 40) {
    distanceProximityLabel.textContent = 'MONITOR (SEDANG)';
    distanceProximityLabel.className = 'font-bold text-accentYellow';
    distanceBarFill.className = 'h-full bg-accentYellow transition-all duration-300';
  } else {
    distanceProximityLabel.textContent = 'AMAN (JAUH)';
    distanceProximityLabel.className = 'font-bold text-accentGreen';
    distanceBarFill.className = 'h-full bg-accentGreen transition-all duration-300';
  }

  if (sensorData.pir === 1 || sensorData.gas >= 1500) {
    securityStatusText.textContent = 'ALARM AKTIF!';
    securityStatusText.className = 'text-sm font-bold text-accentRose';
    securitySystemIcon.className = 'w-5 h-5 text-accentRose animate-ping';
    securitySystemIcon.setAttribute('data-lucide', 'shield-alert');
  } else if (sensorData.gas >= 800 || distance <= 15) {
    securityStatusText.textContent = 'PENGAWASAN KETAT';
    securityStatusText.className = 'text-sm font-bold text-accentYellow';
    securitySystemIcon.className = 'w-5 h-5 text-accentYellow';
    securitySystemIcon.setAttribute('data-lucide', 'shield-check');
  } else {
    securityStatusText.textContent = 'SISTEM AMAN';
    securityStatusText.className = 'text-sm font-bold text-accentGreen';
    securitySystemIcon.className = 'w-5 h-5 text-accentGreen';
    securitySystemIcon.setAttribute('data-lucide', 'shield-check');
  }

  if (actuatorData.led === 'on') {
    ledToggle.checked = true;
    ledStatusBadge.textContent = 'ON';
    ledStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-brand-50 text-brand-600 border border-brand-200 uppercase';
    ledCard.classList.add('glow-indigo');
    ledIconBg.className = 'p-4 bg-brand-100 border border-brand-300 rounded-2xl text-brand-600 shadow-md shadow-brand-600/5';
    ledIcon.className = 'w-8 h-8 scale-110';
  } else {
    ledToggle.checked = false;
    ledStatusBadge.textContent = 'OFF';
    ledStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 uppercase';
    ledCard.classList.remove('glow-indigo');
    ledIconBg.className = 'p-4 bg-slate-100 border border-slate-200 rounded-2xl text-slate-400';
    ledIcon.className = 'w-8 h-8';
  }

  const angleVal = parseInt(actuatorData.servo);
  if (!isDraggingServo) {
    servoSlider.value = angleVal;
    sliderTooltip.textContent = `${angleVal}°`;
    servoAngleDisplay.textContent = `${angleVal}°`;
    doorRotateG.setAttribute('transform', `rotate(-${angleVal}, 20, 60)`);
  }

  if (angleVal > 0) {
    servoStatusBadge.textContent = 'BUKA';
    servoStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-brand-50 text-brand-600 border border-brand-200 uppercase';
    servoAngleText.textContent = `Pintu Terbuka (${angleVal}°)`;
    servoAngleText.className = 'text-[10px] font-bold text-brand-600 block uppercase tracking-wider';
    servoIconBg.className = 'p-4 bg-brand-100 border border-brand-200 rounded-2xl text-brand-600';
    servoIcon.setAttribute('data-lucide', 'unlock');
  } else {
    servoStatusBadge.textContent = 'TUTUP';
    servoStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 uppercase';
    servoAngleText.textContent = `Pintu Tertutup (${angleVal}°)`;
    servoAngleText.className = 'text-[10px] font-bold text-slate-400 block uppercase tracking-wider';
    servoIconBg.className = 'p-4 bg-slate-100 border border-slate-200 rounded-2xl text-slate-400';
    servoIcon.setAttribute('data-lucide', 'lock');
  }

  if (actuatorData.buzzer === 'on') {
    buzzerToggle.checked = true;
    buzzerStatusBadge.textContent = 'AKTIF';
    buzzerStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-accentRose/10 text-accentRose border border-accentRose/20 uppercase';
    buzzerCard.classList.add('glow-green');
    buzzerIconBg.className = 'p-4 bg-accentRose/10 border border-accentRose/20 rounded-2xl text-accentRose';
    buzzerIcon.className = 'w-8 h-8 scale-110';
    buzzerWave1.classList.remove('hidden');
    buzzerWave2.classList.remove('hidden');
    buzzerAlarmStatus.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-accentRose animate-ping"></span> NYALA';
    buzzerAlarmStatus.className = 'text-accentRose font-bold uppercase tracking-wider flex items-center gap-1';
  } else {
    buzzerToggle.checked = false;
    buzzerStatusBadge.textContent = 'MATI';
    buzzerStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-550 border border-slate-200 uppercase';
    buzzerCard.classList.remove('glow-green');
    buzzerIconBg.className = 'p-4 bg-slate-100 border border-slate-200 rounded-2xl text-slate-400';
    buzzerIcon.className = 'w-8 h-8';
    buzzerWave1.classList.add('hidden');
    buzzerWave2.classList.add('hidden');
    buzzerAlarmStatus.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span> MATI';
    buzzerAlarmStatus.className = 'text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1';
  }

  if (actuatorData.relay === 'on') {
    relayToggle.checked = true;
    relayStatusBadge.textContent = 'ON';
    relayStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-brand-50 text-brand-600 border border-brand-200 uppercase';
    relayCard.classList.add('glow-indigo');
    relayIconBg.className = 'p-4 bg-brand-100 border border-brand-200 rounded-2xl text-brand-600 shadow-md shadow-brand-600/5';
    relayIcon.className = 'w-8 h-8 scale-110';
    relayVoltageText.textContent = '220V AC / TERSAMBUNG';
    relayVoltageText.className = 'text-brand-600 font-mono font-bold';
  } else {
    relayToggle.checked = false;
    relayStatusBadge.textContent = 'OFF';
    relayStatusBadge.className = 'px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 uppercase';
    relayCard.classList.remove('glow-indigo');
    relayIconBg.className = 'p-4 bg-slate-100 border border-slate-200 rounded-2xl text-slate-400';
    relayIcon.className = 'w-8 h-8';
    relayVoltageText.textContent = '0V / TERPUTUS';
    relayVoltageText.className = 'text-slate-400 font-mono';
  }

  refreshIcons();
}

function setupMqtt() {
  const host = mqttHostInput ? mqttHostInput.value.trim() : '';
  const port = mqttPortInput ? mqttPortInput.value.trim() : '';
  const user = mqttUserInput ? mqttUserInput.value.trim() : '';
  const pass = mqttPassInput ? mqttPassInput.value.trim() : '';
  const protocol = mqttProtocolInput ? mqttProtocolInput.value : ((port === '8084' || port === '443') ? 'wss' : 'ws');

  if (!host || !port) {
    showToast('Host dan Port MQTT wajib diisi!', 'warning');
    openSettingsModal();
    return;
  }

  localStorage.setItem('mqtt_host', host);
  localStorage.setItem('mqtt_port', port);
  localStorage.setItem('mqtt_user', user);
  localStorage.setItem('mqtt_pass', pass);
  localStorage.setItem('mqtt_protocol', protocol);

  const brokerUrl = `${protocol}://${host}:${port}/mqtt`;
  connTarget.textContent = brokerUrl;

  closeSettingsModal();

  if (client) {
    addLog('MQTT Client', 'Menutup koneksi broker sebelumnya...', 'info');
    client.end(true);
  }

  addLog('MQTT Client', `Menghubungkan ke ${brokerUrl}...`, 'info');
  showToast('Menghubungkan ke Broker...', 'info');

  const options = {
    clientId: 'web_dashboard_' + Math.random().toString(16).substring(2, 10),
    clean: true,
    reconnectPeriod: 4000,
    connectTimeout: 8000,
  };

  if (user) options.username = user;
  if (pass) options.password = pass;

  try {
    client = mqtt.connect(brokerUrl, options);

    client.on('connect', () => {
      addLog('MQTT Broker', 'Terhubung ke EMQX Broker!', 'success');
      showToast('Terhubung ke Broker MQTT!', 'success');
      
      setBrokerStatus(true);
      
      client.subscribe('devices/esp32/status', { qos: 1 });
      client.subscribe('devices/esp32/sensor/pir', { qos: 1 });
      client.subscribe('devices/esp32/sensor/gas', { qos: 1 });
      client.subscribe('devices/esp32/sensor/jarak', { qos: 1 });
      client.subscribe('devices/esp32/state/led', { qos: 1 });
      client.subscribe('devices/esp32/state/servo', { qos: 1 });
      client.subscribe('devices/esp32/state/buzzer', { qos: 1 });
      client.subscribe('devices/esp32/state/relay', { qos: 1 });
      
      addLog('MQTT Client', 'Subscribed ke status, sensor & feedback topics.', 'success');
    });

    client.on('message', (topic, payload) => {
      const msg = payload.toString().trim();
      messageCount++;
      mqttMsgCount.textContent = messageCount;

      if (topic.startsWith('devices/esp32/')) {
        lastEspHeartbeat = Date.now();
      }

      addLog('MQTT Recv', `[${topic}] -> ${msg}`, 'info');

      if (topic === 'devices/esp32/status') {
        if (msg === 'online') {
          setEspStatus(true);
          showToast('ESP32 Terdeteksi Online!', 'success');
          addLog('Device status', 'ESP32 terkoneksi dan aktif', 'success');
        } else {
          setEspStatus(false);
          showToast('ESP32 Terputus (Offline)!', 'error');
          addLog('Device status', 'ESP32 offline/LWT triggered', 'error');
        }
      }
      
      if (!isEspOnline && topic.startsWith('devices/esp32/')) {
        setEspStatus(true);
      }

      if (topic === 'devices/esp32/sensor/pir') {
        sensorData.pir = parseInt(msg) || 0;
        updateTelemetryUI();
      } else if (topic === 'devices/esp32/sensor/gas') {
        sensorData.gas = parseInt(msg) || 0;
        updateTelemetryUI();
      } else if (topic === 'devices/esp32/sensor/jarak') {
        sensorData.jarak_cm = parseFloat(msg) || 0.0;
        updateTelemetryUI();
      }
      
      else if (topic === 'devices/esp32/state/led') {
        actuatorData.led = msg;
        updateTelemetryUI();
      } else if (topic === 'devices/esp32/state/servo') {
        actuatorData.servo = parseInt(msg) || 0;
        updateTelemetryUI();
      } else if (topic === 'devices/esp32/state/buzzer') {
        actuatorData.buzzer = msg;
        updateTelemetryUI();
      } else if (topic === 'devices/esp32/state/relay') {
        actuatorData.relay = msg;
        updateTelemetryUI();
      }
    });

    client.on('close', () => {
      addLog('MQTT Broker', 'Koneksi terputus dari server broker.', 'warning');
      setBrokerStatus(false);
    });

    client.on('error', (err) => {
      addLog('MQTT Broker Error', err.message, 'error');
      showToast(`Broker Error: ${err.message}`, 'error');
      setBrokerStatus(false);
    });

  } catch (err) {
    addLog('System Error', err.message, 'error');
  }
}

function sendCommand(actuator, value) {
  const topic = `devices/esp32/cmd/${actuator}`;
  const payload = String(value);

  if (!client || !isBrokerConnected) {
    showToast('Gagal mengirim: Broker terputus!', 'error');
    return;
  }

  client.publish(topic, payload, { qos: 1, retain: false }, (err) => {
    if (err) {
      addLog('MQTT Send Error', `Gagal mengirim perintah ke [${topic}]`, 'error');
    } else {
      addLog('MQTT Sent', `[${topic}] -> ${payload}`, 'success');
    }
  });
}

function setupEventListeners() {
  btnConnectMqtt.addEventListener('click', setupMqtt);

  if (btnOpenSettings) btnOpenSettings.addEventListener('click', openSettingsModal);
  if (btnOpenSettingsBanner) btnOpenSettingsBanner.addEventListener('click', openSettingsModal);
  if (btnCloseSettings) btnCloseSettings.addEventListener('click', closeSettingsModal);
  if (btnCancelSettings) btnCancelSettings.addEventListener('click', closeSettingsModal);

  if (settingsModal) {
    settingsModal.addEventListener('click', (e) => {
      if (e.target === settingsModal) closeSettingsModal();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsModal && !settingsModal.classList.contains('opacity-0')) {
      closeSettingsModal();
    }
  });

  btnClearLogs.addEventListener('click', () => {
    logsContainer.innerHTML = '';
    addLog('System', 'Log konsol dibersihkan.', 'info');
  });

  ledToggle.addEventListener('change', (e) => {
    const valStr = e.target.checked ? 'on' : 'off';
    sendCommand('led', valStr);
  });

  btnLedOn.addEventListener('click', () => {
    sendCommand('led', 'on');
  });
  btnLedOff.addEventListener('click', () => {
    sendCommand('led', 'off');
  });

  const startServoDrag = () => {
    isDraggingServo = true;
  };
  const stopServoDrag = () => {
    setTimeout(() => {
      isDraggingServo = false;
    }, 500);
  };

  servoSlider.addEventListener('pointerdown', startServoDrag);
  servoSlider.addEventListener('mousedown', startServoDrag);
  servoSlider.addEventListener('touchstart', startServoDrag);

  servoSlider.addEventListener('pointerup', stopServoDrag);
  servoSlider.addEventListener('mouseup', stopServoDrag);
  servoSlider.addEventListener('touchend', stopServoDrag);

  servoSlider.addEventListener('input', (e) => {
    isDraggingServo = true;
    const currentAngle = parseInt(e.target.value);
    sliderTooltip.textContent = `${currentAngle}°`;
    servoAngleDisplay.textContent = `${currentAngle}°`;
    doorRotateG.setAttribute('transform', `rotate(-${currentAngle}, 20, 60)`);
  });

  servoSlider.addEventListener('change', (e) => {
    sendCommand('servo', e.target.value);
    stopServoDrag();
  });

  buzzerToggle.addEventListener('change', (e) => {
    const valStr = e.target.checked ? 'on' : 'off';
    sendCommand('buzzer', valStr);
  });

  relayToggle.addEventListener('change', (e) => {
    const valStr = e.target.checked ? 'on' : 'off';
    sendCommand('relay', valStr);
  });
}

function startWatchdogTimer() {
  setInterval(() => {
    if (isBrokerConnected && isEspOnline && lastEspHeartbeat > 0) {
      const elapsed = Date.now() - lastEspHeartbeat;
      if (elapsed > WATCHDOG_TIMEOUT_MS) {
        setEspStatus(false);
        espStatusText.textContent = 'OFFLINE (TIMEOUT)';
        addLog('Watchdog', 'ESP32 tidak mengirimkan telemetri > 6 detik. Status otomatis di-set OFFLINE.', 'warning');
        showToast('Koneksi ESP32 Timeout (Tidak Ada Data)', 'warning');
      }
    }
  }, 2000);
}

function init() {
  updateClock();
  setInterval(updateClock, 1000);
  loadConfig();
  setupEventListeners();
  setBrokerStatus(false);
  setEspStatus(false);
  startWatchdogTimer();
  setupMqtt();
}

window.addEventListener('DOMContentLoaded', init);
