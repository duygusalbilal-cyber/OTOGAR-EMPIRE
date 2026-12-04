/* =====================================================================
   SAHNE: renderer, izometrik kamera, ışık, gece/gündüz, dokunmatik kontrol,
   uyarlanabilir çözünürlük (FPS düşerse piksel oranı düşer)
   ===================================================================== */
/* global THREE */
import { G } from '../state.js';
import { clamp } from '../utils.js';
import { MAT } from './kit.js';

export const W = { renderer: null, scene: null, camera: null, hemi: null, sun: null, pickables: [], camDirty: true, shadowDirty: true };
const target = { x: 2, z: -14 };
let viewH = 44;
const DIR = new THREE.Vector3(1, 1.15, 1).normalize();
let prTarget = 1, prNow = 1;

export function initScene(canvas) {
  const q = G.S.set.q;
  const dpr = window.devicePixelRatio || 1;
  prTarget = q === 'low' ? 1 : Math.min(dpr, q === 'high' ? 2 : 1.6);
  prNow = prTarget;
  const r = W.renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low' && dpr < 2, powerPreference: 'high-performance', stencil: false });
  r.setPixelRatio(prNow);
  r.shadowMap.enabled = q !== 'low';
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.shadowMap.autoUpdate = false;               // statik gölge: yalnızca değişince yeniden çizilir
  const s = W.scene = new THREE.Scene();
  s.background = new THREE.Color(0x8fd3ff);
  s.fog = new THREE.Fog(0x8fd3ff, 230, 480);
  W.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  W.hemi = new THREE.HemisphereLight(0xffffff, 0x5d7a4a, 0.8); s.add(W.hemi);
  const sun = W.sun = new THREE.DirectionalLight(0xfff2d6, 0.9);
  sun.position.set(60, 110, 40); sun.target.position.set(0, 0, -5);
  sun.castShadow = true; sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 300 });
  sun.shadow.bias = -0.0006;
  s.add(sun); s.add(sun.target);
  resize();
  window.addEventListener('resize', resize);
}
export function resize() {
  const w = innerWidth, h = innerHeight;
  W.renderer.setSize(w, h, false); updateCam();
}
/** Dikey ekranda yatay görüş daralmasın: etkin yükseklik en-boy oranına göre büyür */
const effH = () => viewH * Math.max(1, 0.8 / (innerWidth / innerHeight));
function updateCam() {
  const c = W.camera, a = innerWidth / innerHeight, vh = effH();
  c.left = -vh * a / 2; c.right = vh * a / 2; c.top = vh / 2; c.bottom = -vh / 2; c.updateProjectionMatrix();
  c.position.set(target.x + DIR.x * 250, DIR.y * 250, target.z + DIR.z * 250);
  c.lookAt(target.x, 0, target.z); c.updateMatrixWorld();
  W.camDirty = true;
}
export function pan(dx, dy) {
  const u = effH() / innerHeight, sinE = DIR.y, k = Math.SQRT1_2;
  target.x += -k * dx * u - k * dy * u / sinE;
  target.z += k * dx * u - k * dy * u / sinE;
  target.x = clamp(target.x, -75, 75); target.z = clamp(target.z, -70, 45);
  updateCam();
}
export function zoom(f) { viewH = clamp(viewH * f, 22, 120); updateCam(); }
let anim = null;
export function focus(x, z, h) { anim = { fx: target.x, fz: target.z, fh: viewH, tx: x, tz: z, th: h || viewH, t: 0 }; }

/* ---------- Gece / gündüz ---------- */
const cDay = new THREE.Color(0x8fd3ff), cDusk = new THREE.Color(0xf4a46d), cNight = new THREE.Color(0x131d48), cTmp = new THREE.Color();
let lampMat = null;
export function setLampMat(m) { lampMat = m; }
export function nightFactor() { const h = (G.S.clock / 60) % 24; return h < 5 ? 1 : h < 7 ? (7 - h) / 2 : h < 18 ? 0 : h < 20 ? (h - 18) / 2 : 1; }
function updateDay() {
  const h = (G.S.clock / 60) % 24, n = nightFactor();
  const dusk = Math.max(0, 1 - Math.abs(h - 18.7) / 1.4) + Math.max(0, 1 - Math.abs(h - 6) / 1.1);
  cTmp.copy(cDay).lerp(cDusk, Math.min(1, dusk) * 0.55).lerp(cNight, n);
  W.scene.background.copy(cTmp); W.scene.fog.color.copy(cTmp);
  W.hemi.intensity = 0.85 - n * 0.42; W.sun.intensity = 0.9 * (1 - n) + 0.2;
  W.sun.color.setHex(dusk > 0.3 ? 0xffc89a : 0xfff2d6);
  MAT.w.emissiveIntensity = n * 1.0;
  if (lampMat) lampMat.color.setHex(n > 0.3 ? 0xfff1a0 : 0xcfd6dd);
}

/* ---------- Kontroller ---------- */
const ptrs = new Map(); let moved = 0, pinch = 0;
export function initControls(canvas, onTap) {
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); anim = null;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) { moved += Math.abs(dx) + Math.abs(dy); pan(dx, dy); }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0 && d > 0) zoom(pinch / d); pinch = d; moved += 99; }
  });
  const up = e => { const had = ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; if (had && !ptrs.size && moved < 10) onTap(e.clientX, e.clientY); };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
export function pick(cx, cy) {
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, W.camera);
  const hits = ray.intersectObjects(W.pickables, true);
  for (const h of hits) { let o = h.object; while (o && !o.userData.pick) o = o.parent; if (o && o.visible) return o.userData.pick; }
  return null;
}

const _v = new THREE.Vector3();
export function toScreen(x, y, z) {
  _v.set(x, y, z).project(W.camera);
  return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight };
}

/* ---------- Kare güncellemesi + uyarlanabilir kalite ---------- */
let dayT = 0, shadowT = 0, ftAvg = 16.7, perfT = 0;
export function frameScene(dt, frameMs) {
  if (anim) {
    anim.t = Math.min(1, anim.t + dt * 2.4); const e = 1 - Math.pow(1 - anim.t, 3);
    target.x = anim.fx + (anim.tx - anim.fx) * e; target.z = anim.fz + (anim.tz - anim.fz) * e; viewH = anim.fh + (anim.th - anim.fh) * e;
    updateCam(); if (anim.t >= 1) anim = null;
  }
  dayT += dt; if (dayT > 0.2) { dayT = 0; updateDay(); }
  // Gölgeler yalnızca yapı değiştiğinde güncellenir (büyük performans kazancı)
  shadowT += dt;
  if (W.shadowDirty && shadowT > 0.25) { W.renderer.shadowMap.needsUpdate = true; W.shadowDirty = false; shadowT = 0; }
  // Uyarlanabilir çözünürlük (otomatik modda)
  ftAvg = ftAvg * 0.95 + frameMs * 0.05; perfT += dt;
  if (G.S.set.q === 'auto' && perfT > 2) {
    perfT = 0;
    if (ftAvg > 21 && prNow > 0.75) { prNow = Math.max(0.75, prNow - 0.25); W.renderer.setPixelRatio(prNow); resize(); }
    else if (ftAvg < 12 && prNow < prTarget) { prNow = Math.min(prTarget, prNow + 0.25); W.renderer.setPixelRatio(prNow); resize(); }
  }
  W.renderer.render(W.scene, W.camera);
}
export const pixelRatio = () => prNow;
export const zoomLevel = () => viewH;
