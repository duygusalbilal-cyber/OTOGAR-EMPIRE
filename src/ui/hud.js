/* =====================================================================
   HUD: üst çubuk, ipucu, para balonları (havuzlu), 3D üstü fiyat balonları,
   bildirimler ve modal. DOM yalnızca değer değişince güncellenir.
   ===================================================================== */
import { G } from '../state.js';
import { FAC, DAYS } from '../../data/config.js';
import { fmt, fmtN, fmtT, hhmm, esc } from '../utils.js';
import { F, ST, facCost, xpNeed, levelTitle, boostOn, prestige, waitCap, firmOf } from '../economy.js';
import { W, toScreen, nightFactor, zoomLevel } from '../world/scene.js';
const W_ZOOMED = () => zoomLevel() < 40;
import * as L from '../world/layout.js';

const $ = s => document.querySelector(s);
const cache = {};
/** Değer değişmediyse DOM'a dokunma */
function setText(id, v) { if (cache[id] !== v) { cache[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } }
function setStyle(id, prop, v) { const k = id + prop; if (cache[k] !== v) { cache[k] = v; document.getElementById(id).style[prop] = v; } }

export function updateHUD() {
  const S = G.S, R = G.R;
  setText('tMoney', fmt(S.money));
  setText('tRate', '+' + fmt(Math.max(0, S.ema)) + '/sn');
  setText('tLvl', 'Sv. ' + S.level);
  setStyle('xpFill', 'width', Math.min(100, S.xp / xpNeed(S.level) * 100).toFixed(1) + '%');
  setText('tTitle', levelTitle(S.level) + ' · ⭐' + prestige());
  const h = (S.clock / 60) % 24;
  setText('cClock', (nightFactor() > 0.5 ? '🌙 ' : '☀️ ') + DAYS[S.day % 7] + ' ' + hhmm(S.clock));
  setText('cSat', (R.sat > 70 ? '😊' : R.sat > 45 ? '😐' : '😟') + ' %' + Math.round(R.sat));
  setText('cPax', '🧍 ' + (R.queued + R.waiting) + '/' + (waitCap() + 8 * F('yazihane')));
  const evEl = $('#cEvent');
  const evTxt = S.event ? '🎉 ' + S.event.ad + ' x2' : (S.day % 7 >= 5 ? '📅 Hafta sonu yoğunluğu' : (h < 5 ? '🌙 Gece: az yolcu' : ''));
  if (cache.ev !== evTxt) { cache.ev = evTxt; evEl.textContent = evTxt; evEl.style.display = evTxt ? '' : 'none'; }
  // x2 gelir butonu
  const now = Date.now();
  const bt = boostOn() ? '⚡ ' + fmtT((S.boostUntil - now) / 1000) : now < S.freeBoostAt ? '⏳ ' + fmtT((S.freeBoostAt - now) / 1000) : 'ÜCRETSİZ';
  setText('bTime', bt);
  const on = boostOn(); if (cache.bon !== on) { cache.bon = on; $('#bBoost').classList.toggle('on', on); }
  updateHint();
}

/** Bağlama göre ipucu (en faydalı sonraki adım) */
function updateHint() {
  const S = G.S, R = G.R; let t = '';
  if (!ST('biletci') && R.queued > 2) t = '👆 Kuyruk var! Yazıhaneye dokunarak bilet sat · ya da Personel → Biletçi al';
  else if (R.queued > 8 * F('yazihane') * 0.7) t = '🎫 Gişe kuyruğu uzun: Biletçi seviyesi veya yeni yazıhane';
  else if (R.waiting > waitCap() * 0.8) t = '🪑 Bekleme salonu doluyor: salonu geliştir veya hat seviyesini artır';
  else if (S.stats.cancel > (cache.cn || 0)) { t = '🚏 Peron yetersiz, seferler iptal oluyor! Peron veya park alanı aç'; }
  else if (S.routes.length < 3 && S.money > 300) t = '🛣️ Seferler → Yeni Hat ile yeni il/ilçe hattı aç';
  if (S.stats.cancel > (cache.cn || 0) && !cache.cnT) { cache.cnT = setTimeout(() => { cache.cn = S.stats.cancel; cache.cnT = 0; }, 6000); }
  const hint = $('#hint');
  if (cache.hint !== t) { cache.hint = t; hint.textContent = t; hint.style.display = t ? '' : 'none'; }
}

/* ---------- Para balonları (nesne havuzu) ---------- */
const pops = []; let popI = 0;
export function initPops() { const box = $('#pops'); for (let i = 0; i < 10; i++) { const d = document.createElement('div'); d.className = 'pop'; box.appendChild(d); pops.push(d); } }
export function popAt(x, y, z, text, cls = '') {
  const s = toScreen(x, y, z); if (s.x < -40 || s.x > innerWidth + 40 || s.y < 60 || s.y > innerHeight - 60) return;
  const d = pops[popI++ % pops.length];
  d.className = 'pop'; void d.offsetWidth;           // animasyonu yeniden başlat
  d.textContent = text; d.style.transform = `translate3d(${s.x | 0}px,${s.y | 0}px,0)`; d.className = 'pop go ' + cls;
}

/* ---------- 3D üstü fiyat balonları ---------- */
const ovs = [];
export function initOverlays() {
  const box = $('#ov');
  const add = (kind, id) => { const el = document.createElement('div'); el.className = 'ovb'; el.dataset.a = 'ov'; el.dataset.k = kind; el.dataset.id = id; box.appendChild(el); ovs.push({ el, kind, id, txt: '', cls: '', vis: true }); };
  for (const id of ['cay', 'simit', 'emanet', 'tuvalet', 'guvenlik', 'vip', 'temizlik']) add('fac', id);
  add('fac', 'peron'); add('booth', 'free');
}
let ovT = 0;
export function updateOverlays(dt) {
  ovT += dt; if (!W.camDirty && ovT < 0.25) return;
  ovT = 0; W.camDirty = false;
  const S = G.S;
  for (const o of ovs) {
    let show = false, txt = '', cls = 'ovb', x = 0, z = 0, y = 4.5;
    if (o.kind === 'fac') {
      const f = FAC[o.id], l = F(o.id);
      if (o.id === 'peron') { if (l < L.PERON_MAX) { x = L.peronX(l); z = -6; y = 2; show = true; } }
      else { [x, z] = L.FAC_POS[o.id]; show = true; y = l ? 8 : 4; }
      if (show) {
        const c = facCost(o.id), can = S.money >= c;
        const near = W_ZOOMED();
        if (S.level < f.lvl) { txt = `🔒 ${f.ik} Sv.${f.lvl}`; cls += ' lock'; show = !l && near; }
        else if (l >= f.max) show = false;
        else if (!l || o.id === 'peron') { txt = `${f.ik} ${o.id === 'peron' ? '+ ' : ''}${fmt(c)}`; cls += can ? ' ok' : ''; show = can || near; }
        else { show = can; txt = `${f.ik} Sv.${l} ⬆`; cls += ' up'; }
      }
    } else {
      const n = F('yazihane'), freeI = S.booths.findIndex((b, i) => !b && i < n);
      const idx = freeI >= 0 ? freeI : (S.booths.length < n ? S.booths.length : -1);
      if (idx >= 0) { const p = L.boothPos(idx); x = p.x; z = p.z; y = 5.5; show = true; txt = '🏢 Firma kirala'; cls += ' ok'; }
    }
    if (show) {
      const s = toScreen(x, y, z);
      if (s.x < -60 || s.x > innerWidth + 60 || s.y < 110 || s.y > innerHeight - 150) show = false;
      else o.el.style.transform = `translate3d(${s.x | 0}px,${s.y | 0}px,0) translate(-50%,-100%)`;
    }
    if (show !== o.vis) { o.vis = show; o.el.style.display = show ? '' : 'none'; }
    if (show) { if (o.txt !== txt) { o.txt = txt; o.el.textContent = txt; } if (o.cls !== cls) { o.cls = cls; o.el.className = cls; } }
  }
}

/* ---------- Bildirim ve modal ---------- */
/* ---------- Konuşma balonları (sokak ağzı) ---------- */
const bubbles = []; let bubI = 0;
const WHO_IK = { cigirtkan: '📣', simitci: '🥯', cayci: '🍵', muavin: '🧑‍✈️', taksici: '🚕', yolcu: '🧳', cocuk: '🧒' };
export function bubbleAt(x, y, z, text, who) {
  if (!bubbles.length) { const box = $('#pops'); for (let i = 0; i < 3; i++) { const d = document.createElement('div'); d.className = 'bub'; box.appendChild(d); bubbles.push({ el: d, x: 0, y: 0, z: 0, t: 0 }); } }
  const b = bubbles[bubI++ % bubbles.length];
  b.x = x; b.y = y; b.z = z; b.t = performance.now() + 3600;
  b.el.textContent = (WHO_IK[who] || '💬') + ' ' + text; b.el.className = 'bub'; void b.el.offsetWidth; b.el.className = 'bub show';
  b.w = b.el.offsetWidth; placeBubble(b);
}
function placeBubble(b) {
  const s = toScreen(b.x, b.y, b.z), hw = (b.w || 120) / 2;
  const x = Math.min(Math.max(s.x, hw + 6), innerWidth - hw - 6), y = Math.min(Math.max(s.y, 170), innerHeight - 170);
  b.el.style.transform = `translate3d(${x | 0}px,${y | 0}px,0) translate(-50%,-100%)`;
}
export function updateBubbles() {
  const now = performance.now();
  for (const b of bubbles) { if (b.t > now) placeBubble(b); else if (b.t) { b.t = 0; b.el.className = 'bub'; } }
}

export function toast(t) {
  const box = $('#toasts'), el = document.createElement('div');
  el.className = 'toast'; el.textContent = t; box.appendChild(el);
  setTimeout(() => el.remove(), 2900);
  while (box.children.length > 3) box.firstChild.remove();
}
export function modal(html) { $('#mBox').innerHTML = html; $('#modal').classList.remove('hidden'); }
export function closeModal() { $('#modal').classList.add('hidden'); }
export { esc, fmtN };
