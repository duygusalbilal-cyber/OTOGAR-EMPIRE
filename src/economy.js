/* =====================================================================
   EKONOMİ + SİMÜLASYON
   - Formüller (fiyat, talep, maliyet)
   - simStep(): sabit adımlı (0.1 sn) simülasyon — yolcu üretimi, gişe, sefer saatleri
   - econSecond(): saniyelik özet (memnuniyet, gelir oranları)
   Görsel tarafa (agents.js) yalnızca olay fonksiyonlarıyla dokunur.
   ===================================================================== */
import { G } from './state.js';
import { FAC, STAFF, FIRMS, BUS_TIERS, MAX_ROUTE_LVL, MAX_LEVEL, GAME_MIN_PER_SEC, LEVEL_TITLES } from '../data/config.js';
import { destOf, LOC } from './data.js';
import { clamp, clamp01, bus } from './utils.js';
import * as AG from './world/agents.js';

/* ---------- Kısa erişimciler ---------- */
export const F = k => G.S.fac[k] || 0;
export const ST = k => G.S.staff[k] || 0;
export const firmOf = id => FIRMS.find(f => f.id === id) || FIRMS[0];
export const routeById = id => G.S.routes.find(r => r.id === id);

/* ---------- Maliyetler ---------- */
export const facCost = k => { const f = FAC[k]; return Math.round(f.base * Math.pow(f.gr, F(k) - f.min) / 5) * 5; };
export const staffCost = k => { const s = STAFF[k]; return Math.round(s.base * Math.pow(s.gr, ST(k)) / 5) * 5; };
export const routeUpCost = r => { const d = destOf(r.d); return Math.round((40 + d.km * 0.6) * (d.ilce ? 0.7 : 1) * Math.pow(1.3, r.lvl - 1) / 5) * 5; };
export const routeOpenCost = d => Math.round((80 + d.km * 2.5) * (d.ilce ? 0.6 : 1) * (1 + d.req * 0.25) / 5) * 5;

/* ---------- Kapasiteler ---------- */
export const waitCap = () => 30 + 25 * F('bekleme');
export const parkSlots = () => Math.min(16, F('park') * 2);
export const boothRate = () => (ST('biletci') ? 0.4 + 0.25 * ST('biletci') : 0.15);   // yolcu/sn/gişe
export const dwellMult = () => Math.max(0.3, 1 - 0.06 * ST('muavin'));

/* ---------- Hat formülleri ---------- */
export function tier(l) { let t = BUS_TIERS[0]; for (const b of BUS_TIERS) if (l >= b.min) t = b; return t; }
export const interval = r => Math.max(5, 20 * Math.pow(0.93, r.lvl - 1));                       // sn
export const price = r => (20 + destOf(r.d).km * 0.15) * firmOf(r.f).fiyat;
export function firmBonus(f, rg) { return 1 + (f.bonus.all || 0) + (f.bonus[rg] || 0); }

/** Saat, hafta sonu ve bayram çarpanı */
export function timeMult() {
  const S = G.S, h = (S.clock / 60) % 24, wd = S.day % 7;
  let m = h < 5 ? 0.35 : h < 7 ? 0.7 : h < 10 ? 1.25 : h < 16 ? 1 : h < 21 ? 1.3 : 0.8;
  if (wd >= 5) m *= 1.25;                           // hafta sonu
  if (wd === 4 && h >= 16) m *= 1.15;               // cuma akşamı
  if (S.event) m *= 2;                              // bayram
  return m;
}
/** Hat başına yolcu talebi (yolcu/sn) */
export function demand(r) {
  const d = destOf(r.d), f = firmOf(r.f);
  return d.base * firmBonus(f, d.rg) * (1 + 0.03 * (r.lvl - 1)) / (1 + d.km / 1500)
    * timeMult() * (0.5 + G.R.sat / 100) * (1 + 0.05 * ST('anonsci'));
}

/* ---------- Prestij, çarpan, seviye ---------- */
export function prestige() {
  const S = G.S; let p = 0;
  for (const r of S.routes) p += r.lvl;
  for (const k in S.fac) p += S.fac[k];
  for (const k in S.staff) p += S.staff[k];
  p += Object.keys(S.firms).length * 5;
  return p;
}
export const boostOn = () => Date.now() < G.S.boostUntil;
export const incMult = () => (1 + prestige() * 0.005) * (boostOn() ? 2 : 1);
export const xpNeed = L => Math.round(40 * Math.pow(L, 1.9));
export function levelTitle(l) { let t = ''; for (const k in LEVEL_TITLES) if (l >= +k) t = LEVEL_TITLES[k]; return t; }

/* ---------- Para ---------- */
export function earn(v, cat) {
  if (v <= 0) return 0;
  v *= incMult();
  const S = G.S, R = G.R;
  S.money += v; S.stats.earned += v; R.secEarn += v; R.cat[cat] = (R.cat[cat] || 0) + v;
  return v;
}
export function pay(cost) {
  if (G.S.money < cost) { bus.emit('toast', 'Yeterli paran yok 💸 (' + Math.ceil(cost - G.S.money) + ' ₺ eksik)'); bus.emit('sfx', 'err'); return false; }
  G.S.money -= cost; return true;
}
function addXP(n) {
  const S = G.S; S.xp += n;
  while (S.level < MAX_LEVEL && S.xp >= xpNeed(S.level)) { S.xp -= xpNeed(S.level); S.level++; bus.emit('levelup', S.level); }
}

/* ---------- Yolcu akışı ---------- */
function lose() { G.R.lostPen = Math.min(25, G.R.lostPen + 0.5); G.S.stats.lost++; }
/** Firmanın en kısa kuyruklu gişesini bul */
function pickBooth(firm) {
  const S = G.S, R = G.R, n = F('yazihane'); let best = -1, bl = 1e9;
  for (let b = 0; b < n; b++) if (S.booths[b] === firm && R.q[b].length < bl) { bl = R.q[b].length; best = b; }
  return best;
}
function newPassenger(r) {
  const R = G.R;
  if (R.queued + R.waiting >= waitCap() + 8 * F('yazihane')) return lose();
  const b = pickBooth(r.f); if (b < 0) return lose();
  const p = { r: r.id, b, vis: -1 };
  R.queued++;
  if (!AG.spawnPax(p)) R.q[b].push(p);              // görsel slot yoksa doğrudan kuyruğa
}
/** Görsel yolcu gişeye vardığında agents.js çağırır */
export function enqueue(p) { G.R.q[p.b].push(p); }

/** Bilet satışı: yan gelirler + bekleme salonuna geçiş */
function sellTicket(p) {
  const R = G.R; R.queued--;
  earn(F('cay') * FAC.cay.gelir, 'cay'); earn(F('simit') * FAC.simit.gelir, 'simit');
  earn(F('tuvalet') * FAC.tuvalet.gelir, 'tuvalet'); earn(F('emanet') * FAC.emanet.gelir, 'emanet');
  earn(F('vip') * FAC.vip.gelir * 0.25, 'vip');
  if (!routeById(p.r)) { AG.freePax(p); return; }
  (R.wait[p.r] || (R.wait[p.r] = [])).push(p); R.waiting++;
  AG.paxToSeat(p);
}
/** Gişeye dokunma: elle 3 bilet sat */
export function tapBooth(b) {
  const q = G.R.q[b]; let n = 0;
  while (n < 3 && q.length) { sellTicket(q.shift()); n++; }
  return n;
}

/** Otobüs kalkışı: gelir, XP, istatistik */
export function departure(r, pax, fare) {
  const S = G.S;
  const v = earn(pax * fare, 'bilet');
  if (r) { r.rev += v; r.pax += pax; r.trips++; }
  S.stats.pax += pax; S.stats.trips++; G.R.secPax += pax;
  addXP(pax + 1);
  return v;
}
export function cancelDeparture(r) { G.S.stats.cancel++; G.R.lostPen = Math.min(25, G.R.lostPen + 2); bus.emit('cancel', r); }

/* ---------- Saat & olaylar ---------- */
function advanceClock(dt) {
  const S = G.S; S.clock += dt * GAME_MIN_PER_SEC;
  if (S.clock >= 1440) {
    S.clock -= 1440; S.day++;
    if (S.event && S.day >= S.event.until) { S.event = null; bus.emit('toast', '🎉 Bayram yoğunluğu sona erdi'); }
    else if (!S.event && S.day > 2 && Math.random() < 0.12) {
      const ad = Math.random() < 0.5 ? 'Ramazan Bayramı' : 'Kurban Bayramı';
      S.event = { ad, until: S.day + 2 };
      bus.emit('toast', `🎉 ${ad} yoğunluğu başladı! Talep x2`); bus.emit('sfx', 'quest');
    }
  }
}

/** Sabit adımlı simülasyon (0.1 sn) */
export function simStep(dt) {
  const S = G.S, R = G.R;
  advanceClock(dt);
  for (const r of S.routes) {
    r.acc = (r.acc || 0) + demand(r) * dt;
    while (r.acc >= 1) { r.acc -= 1; newPassenger(r); }
    r.t -= dt;
    if (r.t <= 0) { r.t += interval(r); AG.requestBus(r); }
  }
  const nb = F('yazihane'), rate = boothRate() * dt;
  for (let b = 0; b < nb; b++) {
    if (!S.booths[b]) continue;
    const q = R.q[b]; R.bAcc[b] += rate;
    while (R.bAcc[b] >= 1 && q.length) { R.bAcc[b] -= 1; sellTicket(q.shift()); }
    if (!q.length && R.bAcc[b] > 1) R.bAcc[b] = 1;
    earn(firmOf(S.booths[b]).kira * dt, 'kira');
  }
}

/** Saniyelik özet: memnuniyet + gelir oranları */
export function econSecond() {
  const S = G.S, R = G.R, nb = Math.max(1, F('yazihane'));
  const crowd = clamp01(R.waiting / waitCap());
  const p = {
    temizlik: clamp01(0.45 + 0.05 * F('tuvalet') + 0.06 * F('temizlik') + 0.07 * ST('temizlikci') - crowd * 0.2),
    kuyruk: clamp01(1 - clamp01(R.queued / (8 * nb)) * 0.6 - crowd * 0.4),
    konfor: clamp01(0.42 + 0.03 * F('bekleme') + 0.04 * F('cay') + 0.06 * F('vip') + 0.02 * F('simit') + 0.02 * F('emanet')),
    guven: clamp01(0.55 + 0.08 * F('guvenlik'))
  };
  R.satParts = p; R.lostPen *= 0.96;
  R.sat = clamp(100 * (p.temizlik * 0.3 + p.kuyruk * 0.3 + p.konfor * 0.25 + p.guven * 0.15) - R.lostPen, 5, 100);
  S.ema = S.ema * 0.95 + R.secEarn * 0.05; S.paxEma = S.paxEma * 0.95 + R.secPax * 0.05;
  for (const k in R.cat) R.rate[k] = (R.rate[k] || 0) * 0.9 + R.cat[k] * 0.1;
  for (const k in R.rate) if (!(k in R.cat)) R.rate[k] *= 0.9;
  R.cat = {}; R.secEarn = 0; R.secPax = 0;
}

/* ---------- Oyuncu eylemleri ---------- */
export function buyFac(k) {
  const f = FAC[k];
  if (G.S.level < f.lvl || F(k) >= f.max) return false;
  if (!pay(facCost(k))) return false;
  G.S.fac[k] = F(k) + 1; bus.emit('facChanged', k); return true;
}
export function hireStaff(k) {
  const s = STAFF[k];
  if (G.S.level < s.lvl || ST(k) >= s.max) return false;
  if (!pay(staffCost(k))) return false;
  G.S.staff[k] = ST(k) + 1; bus.emit('staffChanged', k); return true;
}
export function upgradeRoute(r) {
  if (r.lvl >= MAX_ROUTE_LVL || !pay(routeUpCost(r))) return false;
  r.lvl++; return true;
}
export function destStatus(key) {
  const S = G.S, d = destOf(key);
  if (S.routes.some(r => r.d === key)) return 'acik';
  if (key[0] === 'D' && d.il.pl !== 34 && !S.routes.some(r => r.d === 'P' + d.il.pl)) return 'ilyok';
  return S.level >= d.req ? 'acilabilir' : 'kilitli';
}
export function openRoute(key, firm) {
  const S = G.S, d = destOf(key), st = destStatus(key);
  if (st !== 'acilabilir') return false;
  if (!S.firms[firm]) return false;
  if (!pay(routeOpenCost(d))) return false;
  S.routes.push({ id: S.nextR++, d: key, f: firm, lvl: 1, t: 12, rev: 0, pax: 0, trips: 0 });
  bus.emit('routesChanged'); return true;
}
export function signFirm(id) {
  const S = G.S, f = firmOf(id);
  if (S.firms[id] || S.level < f.lvl) return false;
  const slot = S.booths.findIndex((x, i) => !x && i < F('yazihane'));
  const free = slot >= 0 ? slot : (S.booths.length < F('yazihane') ? S.booths.length : -1);
  if (free < 0) { bus.emit('toast', 'Boş yazıhane yok! Önce Tesisler’den yazıhane aç.'); return false; }
  if (!pay(f.cost)) return false;
  S.firms[id] = 1; S.booths[free] = id; bus.emit('boothsChanged'); return true;
}
export function boothCount(firm) { return G.S.booths.filter((x, i) => x === firm && i < F('yazihane')).length; }

/* ---------- Çevrimdışı kazanç ---------- */
export function offlineEarnings(sec) {
  const eff = 0.3 + 0.07 * ST('mudur'), capS = (2 + ST('mudur')) * 3600;
  const s = Math.min(sec, capS);
  return { sec: s, capped: sec > capS, money: Math.max(0, G.S.ema) * s * eff, pax: Math.floor(Math.max(0, G.S.paxEma) * s * eff), eff };
}
export function addOffline(o, mult) {
  const S = G.S; const v = o.money * mult;
  S.money += v; S.stats.earned += v; S.stats.pax += o.pax; addXP(o.pax);
}

/** Sonraki kalkış saatini oyun dakikası olarak verir */
export const nextDepartureMin = r => G.S.clock + Math.max(0, r.t) * GAME_MIN_PER_SEC;
export { LOC };
