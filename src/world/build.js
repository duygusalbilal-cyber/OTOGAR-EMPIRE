/* =====================================================================
   DÜNYA İNŞASI: statik çevre (bir kez) + yatırımla değişen yapılar
   Her yapı Kit ile birleştirilir → az draw call, akıcı FPS
   ===================================================================== */
/* global THREE */
import { G } from '../state.js';
import { Kit, MAT, merge, signTexture, signMesh } from './kit.js';
import { W, setLampMat } from './scene.js';
import { rnd, trUp, hhmm } from '../utils.js';
import { F, firmOf, routeById, nextDepartureMin, parkSlots } from '../economy.js';
import { destOf } from '../data.js';
import * as L from './layout.js';

const groups = {};          // dinamik yapı grupları
const anim = { cars: [], clouds: [] };
let boardCv, boardTex;

function swap(key, g, pick) {
  if (groups[key]) {
    W.scene.remove(groups[key]);
    const i = W.pickables.indexOf(groups[key]); if (i >= 0) W.pickables.splice(i, 1);
    groups[key].traverse(o => { if (o.isMesh && o.geometry && !o.userData.keepGeo) o.geometry.dispose(); });
  }
  groups[key] = g; W.scene.add(g);
  if (pick) { g.userData.pick = pick; W.pickables.push(g); }
  W.shadowDirty = true;
}

/* ===================== STATİK ÇEVRE ===================== */
export function buildStatic() {
  const s = W.scene;
  // Ada gövdesi
  const k = new Kit();
  k.box(176, 9, 176, 0x8a5a3c, 0, -4.6, 0).box(177, 1.6, 177, 0x6b4329, 0, -8.6, 0);
  // Dağlar (güney hariç)
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2 + 0.2; if (Math.sin(a) > 0.25 && Math.cos(a) > -0.5) continue;
    const r = 150 + (i * 37) % 30, h = 40 + (i % 4) * 16, x = Math.cos(a) * r, z = Math.sin(a) * r - 30;
    k.cone(22 + (i % 3) * 8, h, i % 2 ? 0x8c9aa8 : 0x7d8c99, x, h / 2 - 9, z, { seg: 6 });
    k.cone(9 + (i % 3) * 3, 14, 0xffffff, x, h - 13, z, { seg: 6 });
  }
  // Yollar
  const asph = 0x434856, side = 0xc9c4ba, white = 0xffffff, yel = 0xffd23f;
  k.plane(176, 11, asph, 0, 0.03, 24).plane(176, 1.8, side, 0, 0.05, 30.4).plane(176, 1.8, side, 0, 0.05, 17.6);
  for (let x = -84; x < 84; x += 6) k.plane(3, 0.35, white, x, 0.06, 24);
  k.plane(176, 7, asph, 0, 0.03, -56);
  for (let x = -84; x < 84; x += 6) k.plane(3, 0.3, white, x, 0.06, -56);
  // Otogar sahası (asfalt) + şerit
  k.plane(104, 30, 0x50566a, 0, 0.025, 2);
  k.plane(8, 14, asph, L.ENTRY_X, 0.04, 17).plane(8, 14, asph, L.EXIT_X, 0.04, 17);
  for (let x = -44; x <= 44; x += 5) k.plane(2.4, 0.3, yel, x, 0.05, L.LANE_Z);
  // Meydan, yürüyüş yolu
  k.plane(10, 26, 0xd9d3c7, 0, 0.04, -43).plane(100, 5, 0xd9d3c7, 0, 0.04, -32.5);
  k.plane(60, 14, 0xe6dfd2, 0, 0.035, -38);
  // TERMİNAL BİNASI
  const { x0, x1, z0, z1 } = L.TERM, tw = x1 - x0, td = z1 - z0, cx = 0, cz = (z0 + z1) / 2;
  k.box(tw, 0.5, td, 0xece6da, cx, 0.25, cz);                                   // zemin
  k.box(tw / 2 - 3.5, 5, 0.6, 0xf6f2ea, -(tw / 4 + 1.75), 2.7, z0 + 0.3)       // arka duvar (kapı boşluklu)
   .box(tw / 2 - 3.5, 5, 0.6, 0xf6f2ea, (tw / 4 + 1.75), 2.7, z0 + 0.3);
  k.box(0.6, 5, td, 0xf6f2ea, x0 + 0.3, 2.7, cz).box(0.6, 5, td, 0xf6f2ea, x1 - 0.3, 2.7, cz);
  k.box(7, 1, 0.8, 0xff8a1f, 0, 5.3, z0 + 0.3);                                 // kapı üstü
  for (let x = x0 + 1; x <= x1 - 1; x += 5.1) k.cyl(0.35, 0.35, 6.4, 0xffffff, x, 3.4, z1 - 0.2);
  // Çatı: turuncu-lacivert katmanlı saçak
  // Çatı çerçevesi (ortası cam: içerideki yazıhaneler ve yolcular görünür)
  k.box(tw + 6, 0.6, 3, 0x1d2d63, cx, 6.9, z0 - 0.5).box(tw + 6, 0.6, 3, 0x1d2d63, cx, 6.9, z1 + 0.5)
   .box(3, 0.6, td + 4, 0x1d2d63, x0 - 1.5, 6.9, cz).box(3, 0.6, td + 4, 0x1d2d63, x1 + 1.5, 6.9, cz);
  k.box(tw + 7, 0.25, 0.6, 0xff8a1f, cx, 7.3, z1 + 2.2).box(tw + 7, 0.25, 0.6, 0xff8a1f, cx, 7.3, z0 - 2.2);
  for (let x = x0 + 4; x < x1; x += 6.5) k.box(0.35, 0.35, td + 2, 0xffffff, x, 7.1, cz);
  // Ön cephe camları (gece yanar)
  k.box(tw - 1, 1.2, 0.15, 0x9fd8ff, cx, 5.7, z1 + 0.05, { k: 'w' });
  k.box(tw - 1, 0.9, 0.15, 0x9fd8ff, cx, 4.5, z0 - 0.05, { k: 'w' });
  // Neon çatı şeritleri
  k.box(tw + 7.2, 0.12, 0.15, 0x2ec5ff, cx, 7.5, z1 + 2.55, { k: 'neon' }).box(tw + 7.2, 0.12, 0.15, 0x2ec5ff, cx, 7.5, z0 - 2.55, { k: 'neon' });
  // Şehir binaları (pencereler gece yanar)
  const cols = [0xf4a259, 0x8cb6e0, 0xe8e2d6, 0xd97b6c, 0xb5a0d8, 0x9ad1a8, 0x6fc1c9];
  const bpos = [[-72, -74], [-57, -76], [-41, -73], [-25, -76], [25, -75], [41, -73], [58, -76], [73, -71], [-78, -42], [79, -42], [-78, 50], [-62, 54], [62, 54], [78, 48], [-30, 66], [0, 70], [30, 66], [-50, 75], [50, 75]];
  bpos.forEach(([x, z], i) => {
    const h = 9 + (i * 53) % 24, w = 9 + (i % 3) * 2;
    k.box(w, h, w, cols[i % cols.length], x, h / 2, z);
    for (let y = 2.6; y < h - 1; y += 3) k.box(w + 0.12, 1.1, w + 0.12, 0x8fc9ef, x, y, z, { k: 'w' });
    k.box(w + 0.7, 0.6, w + 0.7, 0x5d6275, x, h + 0.3, z);
    if (i % 3 === 0) k.box(w * 0.6, 1.4, 0.2, [0xff3b5c, 0x2ec5ff, 0xffb020][i % 3 === 0 ? (i / 3) % 3 : 0], x, h + 1.6, z + w / 2, { k: 'neon' });
  });
  // Lamba direkleri
  const lamp = new Kit();
  const lampPos = [];
  for (let x = -80; x <= 80; x += 16) lampPos.push([x, 31.3], [x, 16.7]);
  for (let x = -44; x <= 44; x += 11) lampPos.push([x, 8.6]);
  for (let x = -40; x <= 40; x += 13.3) lampPos.push([x, -46]);
  lampPos.forEach(([x, z]) => { k.cyl(0.12, 0.16, 5.2, 0x4d5263, x, 2.6, z, { seg: 6 }); k.box(1.2, 0.15, 0.3, 0x4d5263, x + 0.4, 5.2, z); lamp.sphere(0.42, 0xffffff, x + 0.9, 5, z, { seg: 6 }); });
  const st = k.build(); s.add(st);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xcfd6dd });
  s.add(new THREE.Mesh(merge(lamp.L.n), lampMat)); setLampMat(lampMat);
  // Çim (vertex renkli, hafif doku hissi)
  const gg = new THREE.PlaneGeometry(176, 176, 24, 24); gg.rotateX(-Math.PI / 2);
  const gc = new Float32Array(gg.attributes.position.count * 3), c = new THREE.Color();
  for (let i = 0; i < gg.attributes.position.count; i++) { c.setHSL(0.27 + Math.random() * 0.04, 0.5, 0.52 + Math.random() * 0.07); gc[i * 3] = c.r; gc[i * 3 + 1] = c.g; gc[i * 3 + 2] = c.b; }
  gg.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  const grass = new THREE.Mesh(gg, MAT.n); grass.receiveShadow = true; s.add(grass);
  // Deniz
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshBasicMaterial({ color: 0x3fa7dc })); sea.rotation.x = -Math.PI / 2; sea.position.y = -9.4; s.add(sea);
  // Cam çatı
  const glass = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.5, 0.08, td - 0.5), MAT.glass); glass.position.set(cx, 7.05, cz); s.add(glass);
  // Terminal neon tabelası
  const sign = signMesh(signTexture(['OTOGAR EMPIRE · İSTANBUL'], { w: 1024, h: 128, fg: '#ffffff', glow: '#ff8a1f', size: 70 }), 22, 2.75);
  sign.position.set(0, 9.4, z1 + 2.5); s.add(sign);
  const sBack = new Kit(); sBack.box(22.8, 3.3, 0.3, 0x0b1433, 0, 9.4, z1 + 2.3).box(0.4, 1.8, 0.4, 0x4d5263, -8, 7.6, z1 + 2.3).box(0.4, 1.8, 0.4, 0x4d5263, 8, 7.6, z1 + 2.3); s.add(sBack.build());
  // Kalkış panosu
  boardCv = document.createElement('canvas'); boardCv.width = 512; boardCv.height = 320; boardTex = new THREE.CanvasTexture(boardCv);
  const board = signMesh(boardTex, 11, 6.9); board.position.set(-14, 3.9, z1 + 0.9); s.add(board);
  const bk = new Kit(); bk.box(11.6, 7.4, 0.3, 0x0b1433, -14, 3.9, z1 + 0.7).cyl(0.2, 0.2, 1, 0x4d5263, -18, 0.5, z1 + 0.7).cyl(0.2, 0.2, 1, 0x4d5263, -10, 0.5, z1 + 0.7); s.add(bk.build());
  buildTrees(); buildCars(); buildClouds();
  drawBoard();
}

function buildTrees() {
  const n = G.S.set.q === 'low' ? 50 : 110, pts = [];
  let guard = 0;
  while (pts.length < n && guard++ < 3000) {
    const x = rnd(-84, 84), z = rnd(-84, 84);
    const blocked = (x > -55 && x < 55 && z > -62 && z < 34) || Math.abs(z + 56) < 6 || bldNear(x, z);
    if (!blocked) pts.push([x, z, rnd(0.8, 1.35)]);
  }
  const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 1.6, 6); trunkG.translate(0, 0.8, 0);
  const crownG = new THREE.ConeGeometry(1.6, 3.2, 7); crownG.translate(0, 2.8, 0);
  const crown2 = new THREE.ConeGeometry(1.2, 2.4, 7); crown2.translate(0, 4, 0);
  const tm = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x8a5a3c }), pts.length);
  const cm = new THREE.InstancedMesh(crownG, new THREE.MeshLambertMaterial(), pts.length);
  const cm2 = new THREE.InstancedMesh(crown2, new THREE.MeshLambertMaterial(), pts.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  pts.forEach(([x, z, s], i) => {
    m.makeScale(s, s, s); m.setPosition(x, 0, z);
    tm.setMatrixAt(i, m); cm.setMatrixAt(i, m); cm2.setMatrixAt(i, m);
    c.setHSL(0.33 + Math.random() * 0.06, 0.55, 0.36 + Math.random() * 0.1); cm.setColorAt(i, c); cm2.setColorAt(i, c);
  });
  [tm, cm, cm2].forEach(o => { o.castShadow = true; W.scene.add(o); });
}
const bldNear = (x, z) => Math.abs(Math.abs(x) - 75) < 8 || (Math.abs(z) > 66);

function makeCar(col) {
  const k = new Kit();
  k.box(1.9, 0.9, 3.9, col, 0, 0.75, 0).box(1.7, 0.75, 2, 0x22304d, 0, 1.55, -0.2);
  for (const [x, z] of [[-0.95, 1.25], [0.95, 1.25], [-0.95, -1.25], [0.95, -1.25]]) k.cyl(0.38, 0.38, 0.3, 0x1d1d1d, x, 0.38, z, { rz: Math.PI / 2, seg: 8 });
  k.box(1.5, 0.15, 0.1, 0xfff3b0, 0, 0.85, 1.96, { k: 'neon' }).box(1.5, 0.15, 0.1, 0xff2a2a, 0, 0.85, -1.96, { k: 'neon' });
  return k.build({ cast: false });
}
function buildCars() {
  const n = G.S.set.q === 'low' ? 4 : 9;
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1, c = makeCar([0xffffff, 0x2f6fe0, 0xe94e3c, 0xffd23f, 0x3fb36a, 0x333333][i % 6]);
    c.position.set(rnd(-85, 85), 0, dir > 0 ? 26 : 21.5); c.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    W.scene.add(c); anim.cars.push({ m: c, dir, sp: rnd(9, 15) });
  }
}
function buildClouds() {
  for (let i = 0; i < 5; i++) {
    const k = new Kit();
    for (let j = 0; j < 4; j++) k.sphere(3 + (j % 2) * 1.6, 0xffffff, j * 3.2 - 5, (j % 2) * 1.2, 0, { seg: 8 });
    const g = k.build({ cast: false }); g.position.set(rnd(-150, 150), 62 + rnd(0, 12), rnd(-140, -40)); W.scene.add(g); anim.clouds.push(g);
  }
}
export function animateWorld(dt) {
  for (const c of anim.cars) { c.m.position.x += c.dir * c.sp * dt; if (c.m.position.x > 92) c.m.position.x = -92; else if (c.m.position.x < -92) c.m.position.x = 92; }
  for (const c of anim.clouds) { c.position.x += dt * 1.4; if (c.position.x > 170) c.position.x = -170; }
}

/* ===================== DİNAMİK YAPILAR ===================== */
const texCache = {};
const tex = (key, fn) => texCache[key] || (texCache[key] = fn());

/** İnşaat alanı (kurulmamış tesis) */
function plot(k, w, d) {
  k.box(w, 0.2, d, 0xbdb6a8, 0, 0.1, 0);
  for (let i = 0; i < 4; i++) { const sx = i < 2 ? (i ? 1 : -1) * w / 2 : 0, sz = i >= 2 ? (i === 2 ? 1 : -1) * d / 2 : 0; k.box(i < 2 ? 0.25 : w, 0.5, i < 2 ? d : 0.25, i % 2 ? 0xffd23f : 0x222222, sx, 0.45, sz); }
  k.box(w, 0.08, 0.08, 0x2ec5ff, 0, 3, d / 2, { k: 'neon' }).box(w, 0.08, 0.08, 0x2ec5ff, 0, 3, -d / 2, { k: 'neon' })
   .box(0.08, 0.08, d, 0x2ec5ff, w / 2, 3, 0, { k: 'neon' }).box(0.08, 0.08, d, 0x2ec5ff, -w / 2, 3, 0, { k: 'neon' });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(0.08, 3, 0.08, 0x2ec5ff, x * w / 2, 1.5, z * d / 2, { k: 'neon' });
  k.cone(0.4, 0.9, 0xff8a1f, w / 2 - 0.6, 0.45, d / 2 - 0.6, { seg: 8 });
}
function neonSign(text, color, w, h) {
  return signMesh(tex('s:' + text + color, () => signTexture([text], { fg: '#fff', glow: color, size: 72, w: 512, h: 128 })), w, h);
}

const FAC_BUILD = {
  cay(k, l) {
    k.box(6, 3.2, 4.5, 0x8a5a3c, 0, 1.6, 0).box(7, 0.4, 5.5, 0xd63a2b, 0, 3.4, 0).box(5, 0.3, 1.6, 0xd63a2b, 0, 2.6, 2.9);
    k.box(4.6, 1.1, 0.15, 0xffe0a0, 0, 1.9, 2.27, { k: 'w' });
    const n = Math.min(8, 1 + l);
    for (let i = 0; i < n; i++) { const x = -3.6 + (i % 4) * 2.4, z = 4.6 + Math.floor(i / 4) * 2.1; k.cyl(0.55, 0.55, 0.1, 0xffffff, x, 0.8, z).cyl(0.07, 0.07, 0.8, 0x666666, x, 0.4, z, { seg: 5 }).cyl(0.28, 0.28, 0.45, 0x2b4fa8, x + 0.8, 0.22, z, { seg: 6 }); }
    return 'ÇAY OCAĞI';
  },
  simit(k, l) {
    k.box(5, 3, 4, 0xf4e3c3, 0, 1.5, 0).box(5.8, 0.4, 4.8, 0xff8a1f, 0, 3.2, 0);
    const n = Math.min(4, l);
    for (let i = 0; i < n; i++) { const x = -3 + i * 2.2; k.box(1.6, 1, 1, 0xd63a2b, x, 0.9, 4).box(1.7, 0.5, 1.1, 0x9fd8ff, x, 1.6, 4, { k: 'w' }).cyl(0.32, 0.32, 0.12, 0x1d1d1d, x - 0.55, 0.32, 4.5, { rx: Math.PI / 2, seg: 8 }).cyl(0.32, 0.32, 0.12, 0x1d1d1d, x + 0.55, 0.32, 4.5, { rx: Math.PI / 2, seg: 8 }); }
    return 'SİMİT';
  },
  emanet(k, l) {
    const h = 3.6 + Math.floor(l / 5) * 2;
    k.box(7, h, 5, 0x3f6fd8, 0, h / 2, 0).box(7.6, 0.4, 5.6, 0x1d2d63, 0, h + 0.2, 0);
    for (let i = 0; i < Math.min(5, 1 + Math.floor(l / 2)); i++) k.box(1.1, 2.4, 0.15, 0xc9d3e6, -2.6 + i * 1.3, 1.4, 2.56);
    return 'EMANET';
  },
  tuvalet(k, l) {
    const h = 3 + Math.floor(l / 6) * 1.5;
    k.box(6, h, 4.5, 0x8cc8f0, 0, h / 2, 0).box(6.6, 0.35, 5.1, 0x2b4fa8, 0, h + 0.18, 0);
    k.box(1, 2, 0.12, 0xffffff, -1.2, 1.1, 2.28).box(1, 2, 0.12, 0xff9ec4, 1.2, 1.1, 2.28);
    return 'WC';
  },
  guvenlik(k, l) {
    const n = Math.min(3, l);
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 2.4; k.box(0.22, 2.5, 0.9, 0x5a5f6d, x - 0.85, 1.25, 0).box(0.22, 2.5, 0.9, 0x5a5f6d, x + 0.85, 1.25, 0).box(1.95, 0.3, 0.9, 0x1d2d63, x, 2.5, 0).box(1.9, 0.06, 0.1, 0x3dffa8, x, 2.35, 0.46, { k: 'neon' }); }
    k.box(1.6, 1.3, 1.6, 0x2b4fa8, 4.4, 0.65, 0).box(1.2, 1.2, 0.8, 0x5a5f6d, -4.4, 0.6, 0);
    return 'GÜVENLİK';
  },
  vip(k, l) {
    const h = 4.4 + Math.floor(l / 4) * 1.4;
    k.box(8, h, 7, 0x1b1f33, 0, h / 2, 0).box(8.6, 0.5, 7.6, 0xffc21a, 0, h + 0.25, 0);
    k.box(6.6, h * 0.45, 0.12, 0xffe6a0, 0, h * 0.5, 3.56, { k: 'w' }).box(2.6, 0.12, 3, 0xb81d3a, 0, 0.08, 5.2);
    k.box(8.7, 0.1, 0.1, 0xffc21a, 0, h + 0.55, 3.85, { k: 'neon' });
    return 'VIP SALON';
  },
  temizlik(k, l) {
    k.box(7, 3.4, 6, 0xe8e2d6, 0, 1.7, 0).box(7.6, 0.4, 6.6, 0x3dbb6a, 0, 3.6, 0);
    for (let i = 0; i < Math.min(4, l); i++) k.box(0.8, 1, 1.2, 0xffd23f, -2.5 + i * 1.6, 0.5, 4).cyl(0.2, 0.2, 1.5, 0x8a5a3c, -2.2 + i * 1.6, 1.1, 4.3, { seg: 5 });
    return 'TEMİZLİK';
  }
};
const SIGN_COL = { cay: '#ff3b5c', simit: '#ffb020', emanet: '#2ec5ff', tuvalet: '#3dffa8', guvenlik: '#3dffa8', vip: '#ffc21a', temizlik: '#b6ff3d' };

export function rebuildFac(id) {
  const [x, z] = L.FAC_POS[id], l = F(id), k = new Kit();
  let label = null;
  if (!l) plot(k, id === 'guvenlik' ? 9 : 7, id === 'guvenlik' ? 3 : 6);
  else label = FAC_BUILD[id](k, l);
  const g = k.build(); g.position.set(x, 0, z);
  if (label) { const s = neonSign(label, SIGN_COL[id], 4.2, 1.05); s.position.set(0, id === 'guvenlik' ? 3.4 : 5.6 + (id === 'vip' ? 1.2 : 0), id === 'guvenlik' ? 0.5 : 2); s.rotation.y = Math.PI / 4 * 0.6; g.add(s); }
  swap('fac:' + id, g, { type: 'fac', id });
}

/** Peronlar: kanopi, ada, neon numara + bir sonraki peron hayaleti */
export function rebuildPerons() {
  const n = F('peron'), k = new Kit(), g0 = new THREE.Group();
  for (let i = 0; i < L.PERON_MAX; i++) {
    const x = L.peronX(i);
    if (i < n) {
      k.box(1, 0.3, 11, 0xd8d2c4, x + 2.8, 0.15, -6.5).plane(0.22, 10.6, 0xffffff, x - 2.8, 0.06, -6.5);
      k.box(5.6, 0.25, 7.4, 0xff8a1f, x, 6.3, -11).box(5.6, 0.08, 0.12, 0x2ec5ff, x, 6.15, -7.3, { k: 'neon' });
      k.cyl(0.18, 0.18, 6.2, 0xffffff, x + 2.8, 3.1, -8);
      k.box(0.5, 0.5, 1.6, 0x6a3fe0, x + 3, 0.55, -11.5).box(0.5, 0.5, 1.6, 0x6a3fe0, x + 3, 0.55, -9.2);
      const s = signMesh(tex('p' + i, () => signTexture([String(i + 1)], { w: 128, h: 128, size: 84, glow: '#2ec5ff' })), 1.4, 1.4);
      s.position.set(x + 2.8, 5.3, -7.25); g0.add(s);
    }
  }
  const g = k.build(); g.add(g0);
  swap('perons', g);
  // Sıradaki peron alanı (dokunulabilir)
  if (n < L.PERON_MAX) {
    const gk = new Kit(); gk.box(5.2, 0.1, 10.6, 0x2ec5ff, 0, 0.05, 0, { k: 'neon' });
    const gh = gk.build({ cast: false }); gh.children[0].material = new THREE.MeshBasicMaterial({ color: 0x2ec5ff, transparent: true, opacity: 0.25 });
    gh.position.set(L.peronX(n), 0, -6.5); swap('peronNext', gh, { type: 'fac', id: 'peron' });
  } else swap('peronNext', new THREE.Group());
}
/** Park alanı çizgileri */
export function rebuildPark() {
  const n = parkSlots(), k = new Kit();
  for (let i = 0; i < n; i++) { const x = L.parkX(i); k.plane(0.2, 11, 0xffffff, x - 2.8, 0.06, L.PARK_Z).plane(0.2, 11, 0xffffff, x + 2.8, 0.06, L.PARK_Z).plane(5.6, 0.2, 0xffd23f, x, 0.06, L.PARK_Z + 5.5); }
  if (n) { const s = neonSign('P · OTOBÜS PARK', '#2ec5ff', 6, 1.5); s.position.set(L.parkX(0) - 4, 2.5, L.PARK_Z + 6); s.rotation.y = 0.5; k.box(0.2, 2, 0.2, 0x4d5263, L.parkX(0) - 4, 1, L.PARK_Z + 5.9); const g = k.build(); g.add(s); swap('park', g); }
  else swap('park', k.build());
}
/** Yazıhaneler (firma neon tabelalı gişeler) */
export function rebuildBooths() {
  const S = G.S, n = F('yazihane');
  for (let i = 0; i < L.BOOTH_MAX; i++) {
    const key = 'booth' + i;
    if (i >= n) { swap(key, new THREE.Group()); continue; }
    const p = L.boothPos(i), firm = S.booths[i] ? firmOf(S.booths[i]) : null, col = firm ? parseInt(firm.renk.slice(1), 16) : 0x5a5f6d;
    const k = new Kit();
    k.box(4.4, 1.2, 1.4, 0xf3efe6, 0, 0.6, 0.5).box(4.6, 0.12, 1.6, col, 0, 1.25, 0.5).box(4.4, 2.6, 0.2, 0x1d2d63, 0, 2.6, -0.2).box(4.4, 0.1, 0.1, col, 0, 3.95, 0.2, { k: 'neon' });
    k.sphere(0.25, 0xf1c27d, 0, 1.75, -0.1, { seg: 6 }).cyl(0.3, 0.35, 0.8, col, 0, 1.25, -0.1, { seg: 6 });
    const g = k.build(); g.position.set(p.x, 0, p.z);
    const s = neonSign(firm ? trUp(firm.ad) : 'KİRALIK YAZIHANE', firm ? firm.renk : '#888888', 4.2, 1.05); s.position.set(0, 4.6, 0.1); g.add(s);
    swap(key, g, { type: 'booth', i });
  }
}
/** Bekleme salonu bankları */
export function rebuildBenches() {
  const l = F('bekleme'), rows = Math.min(6, 1 + Math.ceil(l / 2)), k = new Kit();
  for (let r = 0; r < rows; r++) { const z = -23.2 + r * 1.25; k.box(30, 0.32, 0.6, 0x3f6fd8, 0, 0.95, z).box(30, 0.6, 0.12, 0x2b4fa8, 0, 1.3, z - 0.3); for (let x = -14; x <= 14; x += 7) k.box(0.15, 0.8, 0.5, 0x777777, x, 0.4, z); }
  if (l >= 5) for (let i = 0; i < Math.min(4, Math.floor(l / 5)); i++) k.cyl(0.5, 0.4, 1, 0x8a5a3c, -22 + i * 1.6, 0.5, -17).sphere(0.9, 0x3fb36a, -22 + i * 1.6, 1.6, -17, { seg: 7 });
  swap('benches', k.build());
}
export function rebuildAll() {
  rebuildPerons(); rebuildPark(); rebuildBooths(); rebuildBenches();
  for (const id in FAC_BUILD) rebuildFac(id);
}

/** Kalkış panosu (1 sn'de bir çizilir) */
export function drawBoard() {
  if (!boardCv) return;
  const x = boardCv.getContext('2d'), S = G.S;
  x.fillStyle = '#060b1c'; x.fillRect(0, 0, 512, 320);
  x.fillStyle = '#ff8a1f'; x.font = '900 30px Arial'; x.fillText('KALKIŞLAR', 16, 38);
  x.fillStyle = '#9fd8ff'; x.font = '700 22px monospace'; x.fillText(hhmm(S.clock), 400, 38);
  const rs = [...S.routes].sort((a, b) => a.t - b.t).slice(0, 7);
  x.font = '700 21px monospace';
  rs.forEach((r, i) => {
    const y = 76 + i * 34, d = destOf(r.d), f = firmOf(r.f);
    x.fillStyle = '#ffd23f'; x.fillText(hhmm(nextDepartureMin(r)), 16, y);
    x.fillStyle = '#ffffff'; x.fillText(trUp(d.ad).slice(0, 13), 100, y);
    x.fillStyle = f.renk; x.fillText(trUp(f.ad).slice(0, 10), 300, y);
  });
  boardTex.needsUpdate = true;
}
