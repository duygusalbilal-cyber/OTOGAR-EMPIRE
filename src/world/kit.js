/* =====================================================================
   3D KİT — performans için geometri birleştirme (draw call azaltma)
   Bir yapı onlarca kutu/silindirden oluşsa da tek mesh olarak çizilir.
   Parça türleri: 'n' normal (Lambert, gölgeli) · 'w' pencere (gece yanar)
                  'neon' (ışıktan bağımsız, her zaman parlak)
   ===================================================================== */
/* global THREE */
export const MAT = {};
export function initMaterials() {
  MAT.n = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.w = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffd27a, emissiveIntensity: 0 });
  MAT.neon = new THREE.MeshBasicMaterial({ vertexColors: true });
  MAT.glass = new THREE.MeshLambertMaterial({ color: 0xaee3ff, transparent: true, opacity: 0.3, depthWrite: false });
}

const geoCache = {};
function baseGeo(kind, a, b, seg) {
  const k = kind + a + ',' + b + ',' + seg;
  if (geoCache[k]) return geoCache[k];
  let g;
  if (kind === 'b') g = new THREE.BoxGeometry(1, 1, 1);
  else if (kind === 'c') g = new THREE.CylinderGeometry(a, b, 1, seg);       // a/b üst-alt yarıçap oranı
  else if (kind === 'k') g = new THREE.ConeGeometry(1, 1, seg);
  else if (kind === 's') g = new THREE.SphereGeometry(1, seg, Math.max(4, seg - 2));
  else if (kind === 'p') { g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); }
  g = g.index ? g.toNonIndexed() : g;
  return (geoCache[k] = g);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** Parça toplayıcı: yapı oluşturur, sonunda tek seferde birleştirir */
export class Kit {
  constructor() { this.L = { n: [], w: [], neon: [] }; this.ox = 0; this.oz = 0; }
  _add(geo, c, x, y, z, sx, sy, sz, ry, kind, rx, rz) {
    _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e);
    _p.set(x + this.ox, y, z + this.oz); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    this.L[kind || 'n'].push({ g: geo, c, m: _m.clone() });
    return this;
  }
  box(w, h, d, c, x, y, z, o = {}) { return this._add(baseGeo('b'), c, x, y, z, w, h, d, o.ry, o.k, o.rx, o.rz); }
  /** silindir: rt üst, rb alt yarıçap */
  cyl(rt, rb, h, c, x, y, z, o = {}) { const r = Math.max(rt, rb); return this._add(baseGeo('c', rt / r, rb / r, o.seg || 10), c, x, y, z, r, h, r, o.ry, o.k, o.rx, o.rz); }
  cone(r, h, c, x, y, z, o = {}) { return this._add(baseGeo('k', 0, 0, o.seg || 8), c, x, y, z, r, h, r, o.ry, o.k); }
  sphere(r, c, x, y, z, o = {}) { return this._add(baseGeo('s', 0, 0, o.seg || 10), c, x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), o.ry, o.k); }
  plane(w, d, c, x, y, z, o = {}) { return this._add(baseGeo('p'), c, x, y, z, w, 1, d, o.ry, o.k); }

  /** Birleştirilmiş Group döndürür (en fazla 3 mesh) */
  build({ cast = true, receive = true } = {}) {
    const g = new THREE.Group();
    for (const kind of ['n', 'w', 'neon']) {
      if (!this.L[kind].length) continue;
      const m = new THREE.Mesh(merge(this.L[kind]), MAT[kind]);
      m.castShadow = cast && kind !== 'neon'; m.receiveShadow = receive && kind === 'n';
      m.matrixAutoUpdate = false; m.updateMatrix();
      g.add(m);
    }
    return g;
  }
}

const _c = new THREE.Color(), _nm = new THREE.Matrix3(), _v = new THREE.Vector3();
/** Parça listesini tek BufferGeometry'ye çevirir (vertex color ile) */
export function merge(parts) {
  let total = 0;
  for (const p of parts) total += p.g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const p of parts) {
    const P = p.g.attributes.position.array, N = p.g.attributes.normal.array, n = p.g.attributes.position.count;
    _nm.getNormalMatrix(p.m); _c.setHex(p.c);
    const e = p.m.elements;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], j = (o + i) * 3;
      pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12];
      pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      _v.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyMatrix3(_nm).normalize();
      nor[j] = _v.x; nor[j + 1] = _v.y; nor[j + 2] = _v.z;
      col[j] = _c.r; col[j + 1] = _c.g; col[j + 2] = _c.b;
    }
    o += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** Neon/tabela yazısı dokusu (canvas) */
export function signTexture(lines, { w = 512, h = 128, bg = '#0b1433', fg = '#fff', glow = '#2ec5ff', size = 64, font = '900' } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.strokeStyle = glow; x.lineWidth = Math.max(4, h * 0.05); x.shadowColor = glow; x.shadowBlur = 14;
  x.strokeRect(x.lineWidth, x.lineWidth, w - x.lineWidth * 2, h - x.lineWidth * 2);
  x.font = `${font} ${size}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => { x.shadowBlur = 18; x.fillStyle = fg; x.fillText(l, w / 2, h / (lines.length + 1) * (i + 1)); });
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 2;
  return t;
}
export function signMesh(tex, w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  m.matrixAutoUpdate = true; return m;
}
