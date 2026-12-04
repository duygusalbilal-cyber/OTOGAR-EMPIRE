/* Genel yardımcı fonksiyonlar (saf, yan etkisiz) */

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = v => clamp(v, 0, 1);
export const rnd = (a, b) => a + Math.random() * (b - a);

/** Deterministik 0..1 hash (ilçe potansiyeli gibi sabit değerler için) */
export function hashF(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Sayı kısaltma: 1.250 → 1,25B · B=bin, M=milyon, Mr=milyar, T=trilyon */
export function fmtN(n) {
  const neg = n < 0; n = Math.abs(n);
  let s;
  if (n < 1000) s = n < 10 && n % 1 ? n.toFixed(1).replace('.', ',') : String(Math.floor(n));
  else {
    for (const [v, k] of [[1e15, 'Kt'], [1e12, 'T'], [1e9, 'Mr'], [1e6, 'M'], [1e3, 'B']]) {
      if (n >= v) { const x = n / v; s = (x >= 100 ? String(Math.floor(x)) : x.toFixed(x >= 10 ? 1 : 2).replace(/\.?0+$/, '')).replace('.', ',') + k; break; }
    }
  }
  return (neg ? '-' : '') + s;
}
export const fmt = n => (n < 0 ? '-₺' : '₺') + fmtN(Math.abs(n));

export function fmtT(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h} sa ${m} dk` : m ? `${m} dk ${String(s).padStart(2, '0')} sn` : `${s} sn`;
}
export const hhmm = min => { min = ((Math.floor(min) % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const trUp = s => s.toLocaleUpperCase('tr-TR');

/** Kuş uçuşu mesafeden karayolu tahmini (km) */
export function roadKm(a, b) {
  if (a === b) return 0;
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 1.25 + 10);
}

/** Harita projeksiyonu (eş-dikdörtgen, 39° enlem düzeltmeli) */
const COSL = Math.cos(39 * Math.PI / 180);
export const proj = (lat, lon) => [(lon - 25.5) * 100 * COSL, (42.45 - lat) * 100];

/** Basit olay yolu: modüller arası gevşek bağ */
const handlers = {};
export const bus = {
  on(ev, fn) { (handlers[ev] || (handlers[ev] = [])).push(fn); },
  emit(ev, data) { const h = handlers[ev]; if (h) for (const fn of h) fn(data); }
};
