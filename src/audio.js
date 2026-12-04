/* =====================================================================
   SES: WebAudio ile üretilen efektler (dosya gerekmez) + sesli anons
   ===================================================================== */
import { G } from './state.js';

let AC = null, amb = null, lastAnons = 0;
const on = () => G.S && G.S.set.sound;

export function audioInit() {
  if (AC || !on()) return;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); ambient(); } catch (e) { AC = null; }
}
function tone(f, d, type = 'sine', v = 0.1, f2) {
  if (!AC || !on()) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
}
export function sfx(k) {
  if (!AC || !on()) return;
  switch (k) {
    case 'click': tone(660, 0.05, 'square', 0.04); break;
    case 'coin': tone(988, 0.07, 'square', 0.05); setTimeout(() => tone(1319, 0.12, 'square', 0.05), 60); break;
    case 'build': [330, 494, 659].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.1), i * 85)); break;
    case 'quest': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.09), i * 85)); break;
    case 'level': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'square', 0.06), i * 95)); break;
    case 'err': tone(200, 0.16, 'sawtooth', 0.06, 120); break;
    case 'horn': tone(392, 0.22, 'square', 0.035); tone(494, 0.22, 'square', 0.025); break;
    case 'engine': tone(65, 0.8, 'sawtooth', 0.035, 130); break;
    case 'chime': [659, 523, 784].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.09), i * 330)); break;
  }
}
/** Terminal ortam uğultusu (filtrelenmiş gürültü) */
function ambient() {
  if (!AC || amb) return;
  const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
  const fl = AC.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 480; fl.Q.value = 0.6;
  amb = AC.createGain(); amb.gain.value = on() ? 0.016 : 0;
  src.connect(fl); fl.connect(amb); amb.connect(AC.destination); src.start();
}
export function setSound(v) { G.S.set.sound = v ? 1 : 0; if (v) audioInit(); if (amb) amb.gain.value = v ? 0.016 : 0; if (!v && window.speechSynthesis) speechSynthesis.cancel(); }

/** Açılışta otobüs motoru çalıştırma + gaz + korna */
export function engineStart() {
  if (!AC || !on()) return;
  const t = AC.currentTime;
  const o = AC.createOscillator(), o2 = AC.createOscillator(), lp = AC.createBiquadFilter(), g = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.frequency.value = 420; lfo.frequency.value = 9; lg.gain.value = 6;
  lfo.connect(lg); lg.connect(o.frequency);
  o.frequency.setValueAtTime(28, t); o.frequency.linearRampToValueAtTime(18, t + 0.5); o.frequency.linearRampToValueAtTime(52, t + 0.9);
  o.frequency.linearRampToValueAtTime(120, t + 1.7); o.frequency.linearRampToValueAtTime(58, t + 2.6);
  o2.frequency.setValueAtTime(14, t); o2.frequency.linearRampToValueAtTime(26, t + 0.9); o2.frequency.linearRampToValueAtTime(60, t + 1.7); o2.frequency.linearRampToValueAtTime(29, t + 2.6);
  g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.15); g.gain.setValueAtTime(0.22, t + 3); g.gain.exponentialRampToValueAtTime(0.001, t + 4.2);
  o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(AC.destination);
  [o, o2, lfo].forEach(x => { x.start(t); x.stop(t + 4.3); });
  setTimeout(() => sfx('horn'), 3000);
}

/** Sesli kalkış anonsu (Anonsçu işe alınmışsa, en fazla 25 sn'de bir) */
export function anons(text) {
  if (!on() || !G.S.set.anons || !window.speechSynthesis) return;
  const now = Date.now(); if (now - lastAnons < 25000) return; lastAnons = now;
  sfx('chime');
  setTimeout(() => {
    try {
      const u = new SpeechSynthesisUtterance(text); u.lang = 'tr-TR'; u.rate = 1; u.volume = 0.8;
      const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.startsWith('tr')); if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { /* desteklenmiyor */ }
  }, 1000);
}
