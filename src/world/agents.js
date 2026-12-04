/* =====================================================================
   AJANLAR: yolcular (InstancedMesh: tüm yolcular 2 draw call) ve
   otobüsler (nesne havuzu, firma neon renkleri)
   ===================================================================== */
/* global THREE */
import { G } from '../state.js';
import { W } from './scene.js';
import { Kit } from './kit.js';
import * as L from './layout.js';
import { rnd } from '../utils.js';
import { bus as ev } from '../utils.js';
import { F, enqueue, departure, cancelDeparture, tier, price, firmOf, routeById, dwellMult, parkSlots } from '../economy.js';

/* ===================== YOLCULAR ===================== */
let MAXP = 300, bodyIM, headIM, bagIM;
const slots = [];            // slot → { p, x, z, wp[], sp, a, mode }
const free = [];
const _m = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const SHIRT = [0xef4b4b, 0x3d8bff, 0x3fc35a, 0xffd23f, 0xb07cd8, 0xff8a1f, 0x2bb3c0, 0xffffff, 0xff6b8b, 0x444a5c];
const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524];

export function initAgents() {
  MAXP = G.S.set.q === 'low' ? 140 : 300;
  const bg = new THREE.CylinderGeometry(0.27, 0.33, 0.95, 7); bg.translate(0, 0.75, 0);
  const hg = new THREE.SphereGeometry(0.23, 8, 6); hg.translate(0, 1.45, 0);
  const sg = new THREE.BoxGeometry(0.38, 0.5, 0.26); sg.translate(0.28, 0.65, -0.12);
  bodyIM = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial(), MAXP);
  headIM = new THREE.InstancedMesh(hg, new THREE.MeshLambertMaterial(), MAXP);
  bagIM = new THREE.InstancedMesh(sg, new THREE.MeshLambertMaterial({ color: 0x5a3d2b }), MAXP);
  const c = new THREE.Color();
  for (let i = 0; i < MAXP; i++) {
    bodyIM.setMatrixAt(i, ZERO); headIM.setMatrixAt(i, ZERO); bagIM.setMatrixAt(i, ZERO);
    bodyIM.setColorAt(i, c.setHex(SHIRT[i % SHIRT.length])); headIM.setColorAt(i, c.setHex(SKIN[(i * 7) % 4]));
    slots.push(null); free.push(MAXP - 1 - i);
  }
  for (const o of [bodyIM, headIM, bagIM]) { o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); W.scene.add(o); }
}

/** Yeni yolcu: görsel slot varsa yürüyerek gişeye gider */
export function spawnPax(p) {
  if (!free.length) return false;
  const i = free.pop(), b = L.boothPos(p.b);
  const fromSide = Math.random();
  const sx = fromSide < 0.7 ? rnd(-3.5, 3.5) : (fromSide < 0.85 ? -40 : 40), sz = fromSide < 0.7 ? -66 : -50;
  const wp = [];
  if (fromSide >= 0.7) wp.push({ x: sx * 0.5, z: -45 });
  wp.push({ x: rnd(-1.5, 1.5), z: -34 }, { x: rnd(-1.2, 1.2), z: L.DOOR.z }, { x: b.x * 0.5, z: -26 });
  slots[i] = { p, x: sx, z: sz, wp, sp: rnd(2.8, 3.6), a: 0, mode: 'walk', ph: Math.random() * 6, bag: Math.random() < 0.45 };
  p.vis = i;
  return true;
}
export function paxToSeat(p) {
  const s = p.vis >= 0 ? slots[p.vis] : null; if (!s) return;
  const rows = Math.min(6, 1 + Math.ceil(F('bekleme') / 2)), r = Math.floor(Math.random() * rows);
  s.mode = 'seat'; s.wp = [{ x: rnd(-14, 14), z: -23.2 + r * 1.25 + 0.45 }];
}
export function freePax(p) {
  if (p.vis < 0) return;
  const i = p.vis; slots[i] = null; free.push(i); p.vis = -1;
  bodyIM.setMatrixAt(i, ZERO); headIM.setMatrixAt(i, ZERO); bagIM.setMatrixAt(i, ZERO);
}
function paxToBus(p, px) {
  const s = slots[p.vis]; s.mode = 'board'; s.sp *= 1.6;
  s.wp = [{ x: rnd(-2, 2) + px * 0.3, z: L.TERM.z1 + 0.6 }, { x: px + 1.7 + rnd(-0.4, 0.4), z: -13.4 }, { x: px + 1.6, z: -11.6 }];
}
export const visibleCount = () => MAXP - free.length;

function updatePax(dt) {
  const R = G.R, t = performance.now() / 1000;
  // Kuyruktaki görsel yolcuların hedeflerini sıraya göre ayarla
  for (let b = 0; b < 8; b++) {
    const q = R.q[b]; for (let k = 0; k < q.length && k < 40; k++) { const p = q[k]; if (p.vis >= 0) { const s = slots[p.vis]; if (s && s.mode === 'queue') { const sp = L.queueSpot(b, k); s.wp[0] = sp; } } }
  }
  for (let i = 0; i < MAXP; i++) {
    const s = slots[i]; if (!s) continue;
    let moving = false;
    if (s.wp.length) {
      const w = s.wp[0], dx = w.x - s.x, dz = w.z - s.z, d = Math.hypot(dx, dz), st = s.sp * dt;
      if (d <= st) {
        s.x = w.x; s.z = w.z;
        if (s.mode !== 'queue') s.wp.shift();
        if (!s.wp.length) {
          if (s.mode === 'walk') { s.mode = 'queue'; s.wp = [L.queueSpot(s.p.b, 99)]; enqueue(s.p); }
          else if (s.mode === 'board') { s.p.boarded = true; freePax(s.p); continue; }
        }
      } else { s.x += dx / d * st; s.z += dz / d * st; s.a = Math.atan2(dx, dz); moving = true; }
    }
    const y = moving ? Math.abs(Math.sin(t * 9 + s.ph)) * 0.12 : 0;
    _m.makeRotationY(s.a); _m.setPosition(s.x, y, s.z);
    bodyIM.setMatrixAt(i, _m); headIM.setMatrixAt(i, _m); bagIM.setMatrixAt(i, s.bag ? _m : ZERO);
  }
  bodyIM.instanceMatrix.needsUpdate = true; headIM.instanceMatrix.needsUpdate = true; bagIM.instanceMatrix.needsUpdate = true;
}

/* ===================== OTOBÜSLER ===================== */
const buses = [];
const pool = {};
const bodyMats = {}, neonMats = {};
function mats(firmId) {
  if (!bodyMats[firmId]) {
    const c = new THREE.Color(firmOf(firmId).renk);
    bodyMats[firmId] = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(0xffffff).lerp(c, 0.55) });
    neonMats[firmId] = new THREE.MeshBasicMaterial({ vertexColors: true, color: c });
  }
  return [bodyMats[firmId], neonMats[firmId]];
}
const busGeoCache = {};
function busGeo(t) {
  if (busGeoCache[t.ad]) return busGeoCache[t.ad];
  const k = new Kit(), Lb = t.len, Wb = 2.5, H = t.h;
  k.box(Wb, H - 0.75, Lb, 0xffffff, 0, 0.55 + (H - 0.75) / 2, 0);
  k.box(Wb + 0.06, 0.9, Lb * 0.8, 0x1a2238, 0, H - 1.05, -0.35);
  if (t.cift) k.box(Wb + 0.06, 0.8, Lb * 0.8, 0x1a2238, 0, H - 2.3, -0.35);
  k.box(Wb * 0.92, 1.15, 0.12, 0x1a2238, 0, H - 1.25, Lb / 2 + 0.02);
  k.box(Wb * 0.85, 0.14, Lb * 0.7, 0xffffff, 0, H - 0.1, -0.2).box(Wb * 0.7, 0.3, Lb * 0.25, 0xdddddd, 0, H + 0.1, -Lb * 0.25);
  for (const z of [Lb / 2 - 1.7, -Lb / 2 + 1.7]) for (const x of [-Wb / 2, Wb / 2]) k.cyl(0.52, 0.52, 0.42, 0x1d1d1d, x, 0.52, z, { rz: Math.PI / 2, seg: 10 });
  // Neon şerit + farlar (firma rengi, her zaman parlak)
  k.box(Wb + 0.08, 0.14, Lb * 0.92, 0xffffff, 0, 1.15, 0, { k: 'neon' });
  k.box(0.55, 0.28, 0.08, 0xffffff, -0.8, 0.95, Lb / 2 + 0.06, { k: 'neon' }).box(0.55, 0.28, 0.08, 0xffffff, 0.8, 0.95, Lb / 2 + 0.06, { k: 'neon' });
  const g = k.build({ cast: false });
  return (busGeoCache[t.ad] = g.children.map(m => m.geometry));
}
function getBusMesh(t, firmId) {
  const key = t.ad + '|' + firmId;
  const list = pool[key] || (pool[key] = []);
  if (list.length) { const m = list.pop(); m.visible = true; return m; }
  const [gBody, gNeon] = busGeo(t), [mb, mn] = mats(firmId);
  const g = new THREE.Group();
  const a = new THREE.Mesh(gBody, mb), b = new THREE.Mesh(gNeon, mn);
  a.userData.keepGeo = b.userData.keepGeo = true; g.add(a, b); g.userData.poolKey = key;
  W.scene.add(g); W.pickables.push(g);
  return g;
}
function releaseBus(m) { m.visible = false; m.userData.pick = null; pool[m.userData.poolKey].push(m); }

const freePeron = () => { const n = F('peron'), u = G.R.peronUse; for (let i = 0; i < n; i++) if (!u[i]) return i; return -1; };
const freePark = () => { const n = parkSlots(), u = G.R.parkUse; for (let i = 0; i < n; i++) if (!u[i]) return i; return -1; };

/** Sefer saati geldiğinde ekonomi çağırır */
export function requestBus(r) {
  const pi = freePeron();
  if (pi >= 0) return spawnBus(r, pi, -1);
  const si = freePark();
  if (si >= 0) return spawnBus(r, -1, si);
  cancelDeparture(r);
}
function spawnBus(r, pi, si) {
  const t = tier(r.lvl), m = getBusMesh(t, r.f);
  const b = { r: r.id, firm: r.f, tier: t, m, peron: pi, park: si, path: pi >= 0 ? L.pathPeronIn(pi) : L.pathParkIn(si), i: 1, ph: 'in', lt: 0, load: [], n: 0 };
  m.position.set(-100, 0, L.ROAD_Z); m.rotation.y = Math.PI / 2;
  m.userData.pick = { type: 'bus', b };
  if (pi >= 0) G.R.peronUse[pi] = b; else G.R.parkUse[si] = b;
  buses.push(b);
}
function move(b, dt, speed) {
  const m = b.m, w = b.path[b.i], dx = w.x - m.position.x, dz = w.z - m.position.z, d = Math.hypot(dx, dz), st = speed * dt;
  if (d > 0.01) {
    let a = Math.atan2(dx, dz); if (w.rev) a += Math.PI;
    let da = a - m.rotation.y; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    m.rotation.y += da * Math.min(1, dt * 9);
  }
  if (d <= st) { m.position.x = w.x; m.position.z = w.z; b.i++; return b.i >= b.path.length; }
  m.position.x += dx / d * st; m.position.z += dz / d * st; return false;
}
function startDock(b) {
  const R = G.R, r = routeById(b.r);
  b.ph = 'dock'; b.lt = 0; b.fare = r ? price(r) : 0;
  b.n = 0; b.pickT = 0; board(b);
  b.dwell = Math.max(4, 3 + b.tier.cap * 0.05) * dwellMult();
  if (r) ev.emit('dock', { r, peron: b.peron });
}
/** Bekleyen yolcuları otobüse bindir (yanaşma süresince tekrar tekrar çağrılır) */
function board(b) {
  const R = G.R, w = R.wait[b.r] || [], cap = b.tier.cap, px = L.peronX(b.peron);
  while (b.n < cap && w.length) { const p = w.shift(); R.waiting--; b.n++; if (p.vis >= 0) { paxToBus(p, px); b.load.push(p); } }
}
function updateBuses(dt) {
  const R = G.R, sp = 17;
  for (let k = buses.length - 1; k >= 0; k--) {
    const b = buses[k];
    switch (b.ph) {
      case 'in':
        if (move(b, dt, sp)) { if (b.peron >= 0) startDock(b); else b.ph = 'park'; }
        break;
      case 'park': {
        const pi = freePeron();
        if (pi >= 0 && isFirstParked(b)) { R.parkUse[b.park] = null; R.peronUse[pi] = b; b.path = L.pathParkToPeron(b.park, pi); b.i = 0; b.park = -1; b.peron = pi; b.ph = 'in'; }
        break;
      }
      case 'dock': {
        b.lt += dt; b.pickT -= dt;
        if (b.pickT <= 0 && b.lt < b.dwell) { b.pickT = 0.5; board(b); }
        const walking = b.load.some(p => !p.boarded);
        if ((b.lt >= b.dwell && !walking) || b.lt > b.dwell + 4) {
          for (const p of b.load) if (!p.boarded) freePax(p);
          b.load = [];
          const r = routeById(b.r), v = departure(r, b.n, b.fare);
          ev.emit('depart', { v, x: b.m.position.x, z: b.m.position.z, n: b.n });
          b.path = L.pathOut(b.peron); b.i = 0; b.ph = 'out';
        }
        break;
      }
      case 'out':
        if (b.i >= 1 && b.peron >= 0) { R.peronUse[b.peron] = null; b.peron = -1; }
        if (move(b, dt, sp)) { releaseBus(b.m); buses.splice(k, 1); }
        break;
    }
  }
}
function isFirstParked(b) { for (const o of buses) { if (o.ph === 'park') return o === b; } return false; }
export const activeBuses = () => buses.length;
export const dockedCount = () => { let n = 0; for (const b of buses) if (b.ph === 'dock' || b.ph === 'park') n++; return n; };

export function updateAgents(dt) { updatePax(dt); updateBuses(dt); }
