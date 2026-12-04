/* =====================================================================
   OTOGAR EMPIRE — Giriş noktası
   Döngü mimarisi:
   • requestAnimationFrame: ekran yenileme hızında (60/120 Hz) çizim + hareket
   • Simülasyon: sabit 0.1 sn adım (FPS'ten bağımsız, adil ve kararlı)
   • Saniyelik özet, 4 Hz HUD, 1 Hz pano → DOM işi minimumda
   ===================================================================== */
import { G, newState, newRuntime, loadState, saveState } from './state.js';
import { loadLocations, destOf } from './data.js';
import { initMaterials } from './world/kit.js';
import { W, initScene, initControls, pick, frameScene } from './world/scene.js';
import * as B from './world/build.js';
import { initAgents, updateAgents, dockedCount } from './world/agents.js';
import { simStep, econSecond, offlineEarnings, firmOf, ST, F } from './economy.js';
import { updateHUD, initPops, popAt, initOverlays, updateOverlays, toast, modal, updateBubbles } from './ui/hud.js';
import { initPanels, autoRefresh, handleTap3D, showOffline } from './ui/panels.js';
import { updateStreet } from './street.js';
import { audioInit, audioPause, engineStart, sfx, anons, preloadAudio, setIdleLevel } from './audio.js';
import { bus, fmt } from './utils.js';
import { levelTitle } from './economy.js';
import { FAC, FIRMS, STAFF } from '../data/config.js';

const $ = s => document.querySelector(s);
const STEP = 0.1;
let firstRun = false, pendingOffline = null, running = false;

function progress(p, msg) { $('#loadBar').style.width = p + '%'; if (msg) $('#loadMsg').textContent = msg; }

async function boot() {
  try {
    if (typeof THREE === 'undefined') throw new Error('3D kütüphanesi yüklenemedi. İnternet bağlantını kontrol et.');
    preloadAudio();
    progress(15, 'Türkiye haritası yükleniyor…');
    await loadLocations();
    progress(40, 'Otogar inşa ediliyor…');
    G.S = loadState(); firstRun = !G.S; if (!G.S) G.S = newState();
    G.R = newRuntime();
    initMaterials(); initScene($('#c3d'));
    await nextFrame();
    B.buildStatic(); B.rebuildAll(); initAgents();
    progress(80, 'Yolcular geliyor…');
    initPops(); initOverlays(); initPanels(); wireEvents();
    initControls($('#c3d'), (x, y) => handleTap3D(pick(x, y)));
    // Başlangıçta ısınma: birkaç saniyelik simülasyon (boş görünmesin)
    for (let i = 0; i < 40; i++) simStep(STEP);
    econSecond();
    const off = (Date.now() - G.S.last) / 1000;
    if (!firstRun && off > 60) pendingOffline = offlineEarnings(off);
    $('#fpsEl').style.display = G.S.set.fps ? 'block' : 'none';
    progress(100, 'Otogar hazır!');
    const go = $('#goBtn'); go.style.display = 'block';
    go.onclick = () => {
      audioInit(); engineStart(); running = true; last = performance.now();
      $('#loading').classList.add('out'); setTimeout(() => { $('#loading').style.display = 'none'; }, 850);
      if (firstRun) welcome(); else if (pendingOffline) showOffline(pendingOffline);
      saveState();
    };
    last = performance.now(); requestAnimationFrame(frame);
  } catch (e) {
    console.error(e); $('#loadMsg').textContent = '⚠️ ' + e.message;
  }
}
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

function welcome() {
  modal(`<div style="font-size:46px">🚌</div><h3>Otogar Empire'a hoş geldin!</h3>
  <p>İstanbul'da <b>1 peron ve 1 yazıhane</b> ile başlıyorsun. Çınar Ekspres, Kocaeli'ye sefer yapıyor.</p>
  <p>👆 Yolcular gişede bekliyor: <b>yazıhaneye dokunarak bilet sat</b>. Sonra Personel → Biletçi al.</p>
  <p>🏗️ Mavi neon çerçeveli alanlara dokunup tesis kur · 🛣️ Seferler → Yeni Hat ile 81 ile hat aç.</p>
  <p class="note">Sürükle: kaydır · İki parmak / tekerlek: yakınlaştır</p><button class="btn" data-a="closeModal">Başla!</button>`);
}

/* ---------- Olaylar (ekonomi → görsel/arayüz) ---------- */
let cancelToastT = 0;
function wireEvents() {
  // Her dokunuş sesi açar/sürdürür (iOS askıya alabilir)
  for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, audioInit, { passive: true });
  bus.on('toast', toast); bus.on('sfx', sfx);
  bus.on('facChanged', k => {
    if (k === 'peron') B.rebuildPerons(); else if (k === 'park') B.rebuildPark(); else if (k === 'yazihane') B.rebuildBooths();
    else if (k === 'bekleme') B.rebuildBenches(); else B.rebuildFac(k);
    W.camDirty = true;
  });
  bus.on('boothsChanged', () => { B.rebuildBooths(); W.camDirty = true; });
  bus.on('routesChanged', () => B.drawBoard());
  bus.on('depart', d => { sfx('engine'); if (d.v > 0) { popAt(d.x, 4.5, d.z, '+' + fmt(d.v)); if (Math.random() < 0.5) setTimeout(() => sfx('coin'), 250); } });
  bus.on('dock', d => {
    sfx('brake'); if (Math.random() < 0.25) setTimeout(() => sfx('horn'), 700);
    if (ST('anonsci')) anons(`Sayın yolcularımız, ${firmOf(d.r.f).ad} firmasının ${destOf(d.r.d).ad} seferi, ${d.peron + 1} numaralı perondan hareket etmek üzeredir. İyi yolculuklar dileriz.`);
  });
  bus.on('cancel', () => { const n = performance.now(); if (n - cancelToastT > 8000) { cancelToastT = n; toast('🚫 Boş peron yok, bir sefer iptal oldu! Peron veya park alanı aç.'); } });
  bus.on('levelup', L => {
    sfx('level');
    if (!$('#modal').classList.contains('hidden')) { toast(`🎉 Seviye ${L}: ${levelTitle(L)}`); return; }
    const yeni = [...Object.values(FAC).filter(f => f.lvl === L).map(f => f.ik + ' ' + f.ad), ...Object.values(STAFF).filter(s => s.lvl === L).map(s => s.ik + ' ' + s.ad), ...FIRMS.filter(f => f.lvl === L).map(f => '🚌 ' + f.ad)];
    modal(`<div style="font-size:50px">🎉</div><h3>Seviye ${L}!</h3><p><b>${levelTitle(L)}</b></p>${yeni.length ? `<p>Yeni: ${yeni.join(', ')}</p>` : ''}<p>Yeni il ve ilçe hatları açılabilir oldu.</p><button class="btn" data-a="closeModal">Harika!</button>`);
  });
  document.addEventListener('visibilitychange', () => {
    audioPause(document.hidden);
    if (document.hidden) { saveState(); hiddenAt = Date.now(); }
    else if (hiddenAt) { const s = (Date.now() - hiddenAt) / 1000; hiddenAt = 0; last = performance.now(); if (s > 60) showOffline(offlineEarnings(s)); }
  });
  addEventListener('pagehide', saveState);
}
let hiddenAt = 0;

/* ---------- Ana döngü ---------- */
let last = 0, acc = 0, secT = 0, hudT = 0, boardT = 0, saveT = 0, refT = 0, fpsN = 0, fpsT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const frameMs = now - last;
  let dt = frameMs / 1000; last = now;
  if (dt > 0.25) dt = 0.25;                       // sekme dönüşünde sıçrama yok
  if (!running) { frameScene(dt, 16); return; }   // açılış ekranında simülasyon durur
  // Sabit adımlı simülasyon
  acc += dt; let n = 0;
  while (acc >= STEP && n < 5) { simStep(STEP); acc -= STEP; n++; }
  if (n >= 5) acc = 0;
  secT += dt; if (secT >= 1) { secT -= 1; econSecond(); }
  // Görsel güncellemeler (her kare, hafif)
  updateAgents(dt); B.animateWorld(dt); updateOverlays(dt); updateStreet(dt); updateBubbles();
  // Seyrek işler
  hudT += dt; if (hudT > 0.25) { hudT = 0; updateHUD(); }
  boardT += dt; if (boardT > 1) { boardT = 0; B.drawBoard(); }
  refT += dt; if (refT > 1) { refT = 0; autoRefresh(); setIdleLevel(dockedCount()); }
  saveT += dt; if (saveT > 10) { saveT = 0; saveState(); }
  fpsN++; fpsT += dt; if (fpsT >= 0.5) { if (G.S.set.fps) $('#fpsEl').textContent = Math.round(fpsN / fpsT) + ' FPS'; fpsN = 0; fpsT = 0; }
  frameScene(dt, frameMs);
}

window.addEventListener('error', e => { const d = document.createElement('div'); d.className = 'errbar'; d.textContent = 'Hata: ' + e.message; document.body.appendChild(d); setTimeout(() => d.remove(), 8000); });
boot();
import * as ECON from './economy.js';
import * as PANELS from './ui/panels.js';
window.OE = { G, E: ECON, W, P: PANELS };   // hata ayıklama için (konsoldan erişim)
