/* =====================================================================
   SES MOTORU
   • assets/sfx/*.mp3 örnekleri (tools/sfx_uret.py ile üretilir) WebAudio ile çalınır
   • Ana kanal: kompresör → hoparlör (patlama/bozulma olmaz)
   • Döngüler: terminal kalabalığı + perondaki otobüs rölantisi (otobüs sayısına göre)
   • Her çalışta hafif perde/ses farkı → tekrar hissi azalır
   • iPhone: sessiz modda da çalması için ses oturumu "playback" yapılır
   ===================================================================== */
import { G } from './state.js';

const FILES = ['engine_start', 'engine_idle', 'bus_depart', 'air_brake', 'door', 'horn', 'chime', 'coin', 'click', 'ticket', 'build', 'level', 'err', 'ambient',
  'bavul', 'cay_bardak', 'marti', 'guvercin', 'klakson'];
/** Ses başına karışım ayarları: vol ses düzeyi, max eşzamanlı, gap en kısa aralık (sn) */
const MIX = {
  click: { vol: 0.35, max: 2, gap: 0.04 }, coin: { vol: 0.45, max: 2, gap: 0.22 }, ticket: { vol: 0.55, max: 2, gap: 0.1 },
  build: { vol: 0.75, max: 1, gap: 0.3 }, level: { vol: 0.85, max: 1, gap: 1 }, err: { vol: 0.45, max: 1, gap: 0.3 },
  horn: { vol: 0.42, max: 1, gap: 2.5 }, air_brake: { vol: 0.32, max: 2, gap: 0.6 }, door: { vol: 0.3, max: 2, gap: 0.6 },
  bus_depart: { vol: 0.42, max: 2, gap: 1.2 }, chime: { vol: 0.7, max: 1, gap: 3 }, engine_start: { vol: 0.95, max: 1, gap: 3 },
  bavul: { vol: 0.3, max: 1, gap: 3 }, cay_bardak: { vol: 0.35, max: 1, gap: 2 }, marti: { vol: 0.28, max: 1, gap: 6 },
  guvercin: { vol: 0.3, max: 1, gap: 6 }, klakson: { vol: 0.25, max: 1, gap: 4 }
};
const ALIAS = { quest: 'level', engine: 'bus_depart', brake: 'air_brake' };

let AC = null, master = null, sfxBus = null, ambGain = null, idleGain = null, silentEl = null;
const raw = {}, BUF = {}, playing = {}, lastAt = {};
let lastAnons = 0, loopsStarted = false;
const on = () => G.S && G.S.set.sound;

/** Dosyaları önceden indir (ses motoru açılmadan da olur) */
export function preloadAudio() {
  for (const n of FILES) raw[n] = fetch(`assets/sfx/${n}.mp3`).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
}
function decode(ab) {
  return new Promise(res => { try { AC.decodeAudioData(ab, b => res(b), () => res(null)); } catch (e) { res(null); } });
}
async function decodeAll() {
  await Promise.all(FILES.map(async n => { const ab = await raw[n]; if (ab && !BUF[n]) BUF[n] = await decode(ab.slice(0)); }));
  startLoops();
}

/* ---------- iPhone sessiz mod çözümü ---------- */
function silentWavUrl() {
  const n = 8000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function unlockIOS() {
  try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch (e) { /* desteklenmiyor */ }
  if (!silentEl) { silentEl = new Audio(silentWavUrl()); silentEl.loop = true; silentEl.setAttribute('playsinline', ''); }
  silentEl.play().catch(() => {});
}

/** Her dokunuşta çağrılabilir: motoru kurar, askıdaysa sürdürür */
export function audioInit() {
  if (!on()) return;
  unlockIOS();
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; return; }
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = AC.createGain(); master.gain.value = 0.9;
    sfxBus = AC.createGain(); sfxBus.connect(comp); comp.connect(master); master.connect(AC.destination);
    decodeAll();
  }
  if (AC.state !== 'running') AC.resume().catch(() => {});
  unlockSpeech();
  try { const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0); } catch (e) { /* */ }
}
export function audioPause(hidden) {
  if (silentEl) hidden ? silentEl.pause() : (on() && silentEl.play().catch(() => {}));
  if (AC && on()) { if (hidden) AC.suspend().catch(() => {}); else AC.resume().catch(() => {}); }
}

/* ---------- Döngüler ---------- */
function loop(name, gain) {
  if (!BUF[name]) return null;
  const s = AC.createBufferSource(); s.buffer = BUF[name]; s.loop = true;
  const g = AC.createGain(); g.gain.value = gain;
  s.connect(g); g.connect(sfxBus); s.start(0, Math.random() * BUF[name].duration);
  return g;
}
function startLoops() {
  if (loopsStarted || !AC) return;
  loopsStarted = true;
  ambGain = loop('ambient', on() ? 0.32 : 0);
  idleGain = loop('engine_idle', 0);
}
/** Perondaki otobüs sayısına göre rölanti sesi */
export function setIdleLevel(n) {
  if (!idleGain || !AC) return;
  idleGain.gain.setTargetAtTime(on() ? Math.min(0.3, n * 0.055) : 0, AC.currentTime, 0.4);
}

/* ---------- Efektler ---------- */
function play(name, opts = {}) {
  if (!AC || !on() || AC.state !== 'running') return false;
  const b = BUF[name]; if (!b) return false;
  const m = MIX[name] || { vol: 0.5, max: 2, gap: 0 }, now = AC.currentTime;
  if ((playing[name] || 0) >= m.max || now - (lastAt[name] || -9) < m.gap) return true;
  lastAt[name] = now; playing[name] = (playing[name] || 0) + 1;
  const s = AC.createBufferSource(); s.buffer = b;
  s.playbackRate.value = (opts.rate || 1) * (1 + (Math.random() * 2 - 1) * (opts.jitter ?? 0.04));
  const g = AC.createGain(); g.gain.value = m.vol * (opts.vol ?? 1) * (0.9 + Math.random() * 0.1);
  s.connect(g); g.connect(sfxBus); s.start(now + (opts.delay || 0));
  s.onended = () => { playing[name]--; };
  return true;
}
export function sfx(k) {
  const name = ALIAS[k] || k;
  if (name === 'air_brake') { play('air_brake'); play('door', { delay: 0.45 }); return; }
  if (!play(name)) fallback(name);
}
/** Dosyalar henüz yüklenmediyse basit sentez (yalnızca kısa arayüz sesleri) */
function fallback(name) {
  if (!AC || !on() || AC.state !== 'running') return;
  const f = { click: [880, 0.05], coin: [1320, 0.12], err: [180, 0.2], ticket: [990, 0.08] }[name]; if (!f) return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.frequency.value = f[0]; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + f[1]);
  o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + f[1]);
}
export function setSound(v) {
  G.S.set.sound = v ? 1 : 0;
  if (v) { audioInit(); setTimeout(() => sfx('coin'), 120); }
  else { if (silentEl) silentEl.pause(); if (window.speechSynthesis) speechSynthesis.cancel(); }
  if (ambGain) ambGain.gain.value = v ? 0.32 : 0;
  if (!v) setIdleLevel(0);
}

/** Açılış: motor marşı + korna */
export function engineStart() {
  const tryPlay = (n = 0) => {
    if (BUF.engine_start && AC && AC.state === 'running') { play('engine_start', { jitter: 0 }); setTimeout(() => play('horn', { jitter: 0 }), 3300); }
    else if (n < 30) setTimeout(() => tryPlay(n + 1), 100);     // dosya çözülürken kısa bekle
  };
  tryPlay();
}

/* ---------- Konuşma (cihazın Türkçe sesi) ---------- */
let ttsUnlocked = false, trVoices = [], anonsBusy = false;
function loadVoices() { if (window.speechSynthesis) trVoices = speechSynthesis.getVoices().filter(x => x.lang && x.lang.toLowerCase().startsWith('tr')); }
if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
/** iOS: ilk konuşma bir dokunuş içinde başlamalı */
export function unlockSpeech() {
  if (ttsUnlocked || !window.speechSynthesis) return;
  ttsUnlocked = true;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* */ }
}
export const speechReady = () => !!window.speechSynthesis && on();
export const speaking = () => anonsBusy || (window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending));
/** Konuş: pitch/rate ile farklı karakterler (çığırtkan, simitçi, muavin…) */
export function say(text, { pitch = 1, rate = 1, vol = 1, voiceIdx = 0, onend } = {}) {
  if (!speechReady()) return false;
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'tr-TR';
    u.pitch = pitch; u.rate = rate; u.volume = vol;
    if (trVoices.length) u.voice = trVoices[voiceIdx % trVoices.length];
    if (onend) { u.onend = onend; u.onerror = onend; }
    speechSynthesis.speak(u); return true;
  } catch (e) { return false; }
}
/** Hazır kayıtlı ses dosyası (assets/voices) varsa onu çal */
const voiceBuf = {};
export function playVoiceFile(url, vol = 1) {
  if (!AC || !on() || AC.state !== 'running') return false;
  if (voiceBuf[url] === undefined) {
    voiceBuf[url] = null;
    fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(ab => ab && decode(ab)).then(b => { voiceBuf[url] = b; }).catch(() => {});
    return false;
  }
  const b = voiceBuf[url]; if (!b) return false;
  const s = AC.createBufferSource(); s.buffer = b; const g = AC.createGain(); g.gain.value = vol;
  s.connect(g); g.connect(sfxBus); s.start(); return true;
}
export const ambientOneShot = name => play(name);

/** Sesli kalkış anonsu: gong + Türkçe konuşma (en fazla 25 sn'de bir, önceliklidir) */
export function anons(text) {
  if (!on() || !G.S.set.anons || !window.speechSynthesis) return;
  const now = Date.now(); if (now - lastAnons < 25000) return; lastAnons = now;
  anonsBusy = true; speechSynthesis.cancel();                 // sokak seslerini kes
  play('chime', { jitter: 0 });
  setTimeout(() => { if (!say(text, { rate: 0.95, vol: 0.95, onend: () => { anonsBusy = false; } })) anonsBusy = false; }, 1900);
  setTimeout(() => { anonsBusy = false; }, 15000);
}
