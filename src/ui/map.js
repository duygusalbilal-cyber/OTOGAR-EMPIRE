/* =====================================================================
   TÜRKİYE HARİTASI: 81 il, 7 bölge (yaklaşık bölge alanları),
   hat çizgileri, dokun-seç. SVG + bir kez üretilen bölge görseli.
   ===================================================================== */
import { G } from '../state.js';
import { LOC } from '../data.js';
import { proj, clamp, esc } from '../utils.js';
import { destStatus } from '../economy.js';
import { destOf } from '../data.js';

const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const MW = 1515, MH = 700;
let vb = { x: 0, y: 0, w: MW, h: MH }, region = 'T', built = false, onPick = null;
export const isOpen = () => !$('#mapScr').classList.contains('hidden');

// Sadeleştirilmiş Türkiye sınırı (enlem, boylam)
const OUTLINE = [[40.72,26.04],[40.95,26.33],[41.25,26.32],[41.35,26.62],[41.72,26.36],[41.95,26.56],[42.0,27.0],[42.08,27.55],[41.98,28.03],[41.63,28.12],[41.35,28.6],[41.22,29.1],[41.17,29.6],[41.15,30.15],[41.1,30.7],[41.2,31.2],[41.3,31.45],[41.46,31.8],[41.75,32.4],[41.89,33.0],[41.98,33.76],[42.02,34.4],[42.1,34.95],[42.0,35.2],[41.73,35.97],[41.29,36.33],[41.35,36.8],[41.13,37.28],[40.98,37.88],[40.92,38.39],[41.0,39.0],[41.0,39.73],[41.03,40.52],[41.28,41.1],[41.4,41.43],[41.52,41.55],[41.5,42.0],[41.58,42.5],[41.45,42.85],[41.2,43.2],[41.1,43.48],[40.85,43.6],[40.55,43.6],[40.25,43.62],[40.05,43.9],[39.95,44.3],[39.72,44.78],[39.65,44.81],[39.4,44.42],[39.18,44.2],[38.85,44.28],[38.4,44.32],[38.0,44.5],[37.75,44.6],[37.3,44.8],[37.15,44.75],[37.25,44.25],[37.3,43.6],[37.2,43.0],[37.1,42.6],[37.15,42.35],[37.05,42.2],[37.1,41.7],[37.08,41.2],[37.02,40.7],[36.85,40.05],[36.72,39.4],[36.7,38.95],[36.83,38.0],[36.65,37.6],[36.68,37.1],[36.82,36.75],[36.6,36.65],[36.25,36.6],[35.95,36.4],[35.82,36.15],[36.0,35.95],[36.2,35.88],[36.6,36.17],[36.75,36.0],[36.55,35.55],[36.57,35.38],[36.75,34.95],[36.8,34.64],[36.55,34.2],[36.38,33.93],[36.15,33.5],[36.02,32.8],[36.2,32.4],[36.54,32.0],[36.75,31.5],[36.85,31.0],[36.88,30.7],[36.6,30.55],[36.25,30.4],[36.2,30.05],[36.2,29.64],[36.3,29.3],[36.62,29.1],[36.7,28.85],[36.8,28.25],[36.68,27.95],[36.7,27.4],[36.83,27.65],[37.03,27.42],[37.1,27.6],[37.37,27.27],[37.65,27.2],[37.86,27.26],[38.05,27.0],[38.2,26.7],[38.32,26.3],[38.55,26.35],[38.64,26.5],[38.45,26.75],[38.6,26.95],[38.67,26.75],[39.07,26.88],[39.31,26.69],[39.48,26.07],[39.75,26.15],[39.95,26.17],[40.08,26.38],[40.33,26.7],[40.4,27.1],[40.38,27.5],[40.35,27.97],[40.38,28.5],[40.38,28.88],[40.43,29.15],[40.62,29.0],[40.72,29.45],[40.76,29.9],[40.8,29.4],[40.85,29.25],[40.99,29.03],[41.03,28.95],[41.0,28.6],[41.07,28.25],[40.98,27.51],[40.8,27.3],[40.61,27.1],[40.5,26.85],[40.42,26.64],[40.06,26.18],[40.3,26.3],[40.5,26.55],[40.6,26.75],[40.65,26.4],[40.72,26.04]];

export const ST_COL = { kilitli: '#7d8496', acilabilir: '#ffcf3f', acik: '#3fc35a', ilyok: '#ffcf3f' };
/** İl durumu: hat var / açılabilir / kilitli */
export function provState(pl) {
  const S = G.S;
  if (S.routes.some(r => destOf(r.d).il.pl === pl)) return 'acik';
  if (pl === 34) return 'acilabilir';
  return destStatus('P' + pl) === 'kilitli' ? 'kilitli' : 'acilabilir';
}

function el(t, a, par) { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (par) par.appendChild(e); return e; }
function regionImage() {
  const sc = 3, w = Math.ceil(MW / sc), h = Math.ceil(MH / sc), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'), img = x.createImageData(w, h), idx = new Int16Array(w * h), P = LOC.iller;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const px = i * sc, py = j * sc; let best = 1e12, bi = 0;
    for (let k = 0; k < P.length; k++) { const dx = P[k].x - px, dy = P[k].y - py, d = dx * dx + dy * dy; if (d < best) { best = d; bi = k; } }
    idx[j * w + i] = bi;
  }
  const rgb = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = idx[j * w + i], p = P[k]; let c = rgb(LOC.regions[p.rg].renk);
    const r = i < w - 1 ? idx[j * w + i + 1] : k, d = j < h - 1 ? idx[(j + 1) * w + i] : k;
    if (r !== k || d !== k) { const o = P[r !== k ? r : d]; c = o.rg !== p.rg ? [30, 25, 60] : c.map(v => v * 0.8); }
    const o = (j * w + i) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); return cv.toDataURL();
}
function build() {
  const svg = $('#msvg'); svg.innerHTML = '';
  const d = 'M' + OUTLINE.map(([a, b]) => proj(a, b).map(v => v.toFixed(1)).join(',')).join('L') + 'Z';
  const defs = el('defs', {}, svg), cp = el('clipPath', { id: 'tclip' }, defs); el('path', { d }, cp);
  el('path', { d, fill: '#1d2d63' }, svg);
  el('image', { href: regionImage(), x: 0, y: 0, width: MW, height: MH, 'clip-path': 'url(#tclip)', preserveAspectRatio: 'none', opacity: 0.8 }, svg);
  el('path', { d, fill: 'none', stroke: '#2ec5ff', 'stroke-width': 3, 'stroke-linejoin': 'round' }, svg);
  const [vx, vy] = proj(38.65, 42.88); el('ellipse', { cx: vx, cy: vy, rx: 38, ry: 22, fill: '#0b2a55', stroke: '#2ec5ff', 'stroke-width': 1.5 }, svg);
  const [tx, ty] = proj(38.75, 33.38); el('ellipse', { cx: tx, cy: ty, rx: 12, ry: 22, fill: '#cfe9f7', opacity: 0.7 }, svg);
  el('g', { id: 'gRoutes' }, svg); el('g', { id: 'gProv' }, svg);
  const rc = $('#rChips'); rc.innerHTML = '';
  const mk = (k, ad, col) => { const b = document.createElement('button'); b.textContent = ad; b.dataset.a = 'mapRegion'; b.dataset.r = k; if (col) b.style.borderColor = col; rc.appendChild(b); };
  mk('T', '🇹🇷 Tümü'); for (const k in LOC.regions) mk(k, LOC.regions[k].ad, LOC.regions[k].renk);
  controls(svg); built = true;
}
const scale = () => { const r = $('#msvg').getBoundingClientRect(); return Math.min(r.width / vb.w, r.height / vb.h) || 1; };
function setVB() { $('#msvg').setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); draw(); }
export function fit() {
  const r = $('#msvg').getBoundingClientRect(), a = r.width / r.height;
  if (region === 'T') { if (a > MW / MH) { vb = { x: (MW - MH * a) / 2, y: 0, w: MH * a, h: MH }; } else { vb = { x: 0, y: (MH - MW / a) / 2, w: MW, h: MW / a }; } }
  else {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    LOC.iller.filter(p => p.rg === region).forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    x0 -= 60; y0 -= 60; x1 += 60; y1 += 60; let w = x1 - x0, h = y1 - y0;
    if (w / h < a) { const nw = h * a; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / a; y0 -= (nh - h) / 2; h = nh; }
    vb = { x: x0, y: y0, w, h };
  }
  setVB();
  document.querySelectorAll('#rChips button').forEach(b => b.classList.toggle('on', b.dataset.r === region));
}
export function setRegion(r) { region = r; fit(); }
export function draw() {
  const g = $('#gProv'); if (!g) return; g.innerHTML = '';
  const s = scale(), r = 9 / s, fs = 10 / s, names = s > 0.6;
  for (const p of LOC.iller) {
    const st = provState(p.pl), dim = region !== 'T' && p.rg !== region;
    el('circle', { cx: p.x, cy: p.y, r: p.pl === 34 ? r * 1.35 : r, fill: p.pl === 34 ? '#ff8a1f' : ST_COL[st], stroke: '#0b1433', 'stroke-width': 1.5 / s, opacity: dim ? 0.3 : 1, class: st === 'acilabilir' && p.pl !== 34 ? 'pulse' : '' }, g);
    el('text', { x: p.x, y: p.y + fs * 0.33, 'font-size': fs * 0.85, 'text-anchor': 'middle', 'font-weight': 900, fill: st === 'acilabilir' && p.pl !== 34 ? '#3a2a00' : '#fff', 'pointer-events': 'none', opacity: dim ? 0.4 : 1 }, g).textContent = p.pl;
    if (names && !dim) el('text', { x: p.x, y: p.y + r + fs * 1.05, 'font-size': fs, 'text-anchor': 'middle', 'font-weight': 800, fill: '#fff', stroke: '#0b1433', 'stroke-width': 3 / s, 'paint-order': 'stroke', 'pointer-events': 'none' }, g).textContent = p.ad;
  }
  const gr = $('#gRoutes'); gr.innerHTML = '';
  const ist = LOC.byPl[34];
  for (const rt of G.S.routes) {
    const d = destOf(rt.d), p = d.il;
    if (p.pl === 34) continue;
    el('line', { x1: ist.x, y1: ist.y, x2: p.x, y2: p.y, stroke: '#ff8a1f', 'stroke-width': 2.4 / s, 'stroke-dasharray': `${8 / s} ${5 / s}`, opacity: 0.9, class: 'flow' }, gr);
  }
}
function controls(svg) {
  const mp = new Map(); let pd = 0, mv = 0;
  const toMap = (cx, cy) => { const r = svg.getBoundingClientRect(), s = scale(), ox = (r.width - vb.w * s) / 2, oy = (r.height - vb.h * s) / 2; return { x: vb.x + (cx - r.left - ox) / s, y: vb.y + (cy - r.top - oy) / s }; };
  const zoomAt = (f, cx, cy) => { const m = toMap(cx, cy), nw = clamp(vb.w * f, 120, MW * 1.6), k = nw / vb.w; vb.x = m.x - (m.x - vb.x) * k; vb.y = m.y - (m.y - vb.y) * k; vb.w = nw; vb.h *= k; setVB(); };
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); mp.set(e.pointerId, { x: e.clientX, y: e.clientY }); mv = 0; if (mp.size === 2) { const [a, b] = [...mp.values()]; pd = Math.hypot(a.x - b.x, a.y - b.y); } });
  svg.addEventListener('pointermove', e => {
    const p = mp.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; const s = scale();
    if (mp.size === 1) { mv += Math.abs(dx) + Math.abs(dy); vb.x -= dx / s; vb.y -= dy / s; svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); }
    else if (mp.size === 2) { const [a, b] = [...mp.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pd > 0) zoomAt(pd / d, (a.x + b.x) / 2, (a.y + b.y) / 2); pd = d; mv += 99; }
  });
  svg.addEventListener('pointerup', e => {
    const had = mp.delete(e.pointerId); if (mp.size < 2) pd = 0; if (!had) return;
    if (mv < 10 && !mp.size) {
      const m = toMap(e.clientX, e.clientY), s = scale(); let best = null, bd = (30 / s) ** 2;
      for (const p of LOC.iller) { const d = (p.x - m.x) ** 2 + (p.y - m.y) ** 2; if (d < bd) { bd = d; best = p; } }
      if (best && onPick) onPick(best.pl);
    } else draw();
  });
  svg.addEventListener('pointercancel', e => mp.delete(e.pointerId));
  svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.15 : 0.87, e.clientX, e.clientY); }, { passive: false });
}
export function openMap(pickCb) {
  onPick = pickCb; if (!built) build();
  $('#mapScr').classList.remove('hidden');
  requestAnimationFrame(() => { fit(); info(); });
}
export function closeMap() { $('#mapScr').classList.add('hidden'); }
export function info() {
  const c = { acik: 0, acilabilir: 0, kilitli: 0 }; LOC.iller.forEach(p => c[provState(p.pl)]++);
  $('#mInfo').innerHTML = `${LOC.ozet.il} il · ${LOC.ozet.ilce} ilçe · Hat: ${G.S.routes.length}<br>Hatlı il: ${c.acik} · Açılabilir: ${c.acilabilir} · Kilitli: ${c.kilitli}`;
}
export { esc };
