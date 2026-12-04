/* Konum verisi: data/locations.json yüklenir, oyun için türetilmiş alanlar eklenir */
import { roadKm, proj, hashF, clamp } from './utils.js';

export const LOC = { iller: [], byPl: {}, regions: {}, ozet: null };
const destCache = {};

export async function loadLocations() {
  const res = await fetch('data/locations.json');
  if (!res.ok) throw new Error('locations.json yüklenemedi');
  const j = await res.json();
  LOC.regions = j.bolgeler; LOC.ozet = j.ozet;
  const ist = j.iller.find(i => i.plaka === 34);
  for (const i of j.iller) {
    const p = { pl: i.plaka, ad: i.ad, rg: i.bolge, lat: i.lat, lon: i.lon, nf: i.nufus, bs: i.buyuksehir };
    p.km = p.pl === 34 ? 0 : roadKm(ist, i);
    // İl açılma seviyesi: İstanbul'dan uzaklaştıkça artar
    p.req = p.pl === 34 ? 1 : clamp(1 + Math.floor((p.km - 100) / 90), 1, 25);
    [p.x, p.y] = proj(p.lat, p.lon);
    const popF = 0.55 + Math.min(1, p.nf / 2.5e6) * 0.5;
    p.dist = i.ilceler.map(ad => {
      const h = hashF(p.ad + '|' + ad);
      let pot = ad === 'Merkez' ? 80 + h * 20 : 12 + h * 70 * (p.bs ? 1.05 : 0.9);
      pot = clamp(Math.round(pot * popF + (p.bs ? 6 : 0)), 4, 100);
      return { ad, pot, h };
    });
    [...p.dist].sort((a, b) => b.pot - a.pot).forEach((d, k) => { d.rank = k; });
    p.dist.forEach(d => {
      // İlçe mesafesi il merkezine göre tahmini; İstanbul ilçeleri şehir içi/banliyö hattıdır
      d.km = p.pl === 34 ? Math.round(12 + d.h * 55) : Math.round(p.km + 8 + d.h * 45);
      d.req = (p.pl === 34 ? 1 : p.req + 1) + Math.floor(d.rank / 4);
    });
    p.distMap = {}; p.dist.forEach(d => { p.distMap[d.ad] = d; });
    LOC.iller.push(p); LOC.byPl[p.pl] = p;
  }
}

/** Destinasyon anahtarı: "P6" (il merkezi) veya "D6:Çankaya" (ilçe) */
export function destOf(key) {
  if (destCache[key]) return destCache[key];
  let d;
  if (key[0] === 'P') {
    const p = LOC.byPl[+key.slice(1)];
    d = { key, il: p, ilce: null, ad: p.ad, label: p.ad, km: p.km, rg: p.rg, req: p.req,
      base: 0.2 + Math.sqrt(p.nf / 1e6) * 0.2, lat: p.lat, lon: p.lon };
  } else {
    const [pl, ad] = key.slice(1).split(':');
    const p = LOC.byPl[+pl], di = p.distMap[ad];
    d = { key, il: p, ilce: di, ad, label: (ad === 'Merkez' ? p.ad + ' Merkez' : ad + ' / ' + p.ad), km: di.km, rg: p.rg, req: di.req,
      base: 0.08 + di.pot / 100 * 0.28, lat: p.lat, lon: p.lon };
  }
  return (destCache[key] = d);
}
