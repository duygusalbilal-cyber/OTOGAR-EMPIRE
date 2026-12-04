/* Oyun durumu (kalıcı) ve çalışma zamanı durumu (geçici) */

export const SAVE_KEY = 'otogar_empire_v2';
export const G = { S: null, R: null };

/** Yeni oyun: 1 peron, 1 yazıhane, 1 hat (İstanbul → Kocaeli) */
export function newState() {
  return {
    v: 2, money: 500, xp: 0, level: 1,
    fac: { peron: 1, yazihane: 1, bekleme: 1 },
    staff: {},
    firms: { cinar: 1 },
    booths: ['cinar'],                       // yazıhane slotu → firma
    routes: [{ id: 1, d: 'P41', f: 'cinar', lvl: 1, t: 14, rev: 0, pax: 0, trips: 0 }],
    nextR: 2,
    clock: 8 * 60, day: 0,                   // oyun dakikası, gün sayacı
    event: null,                             // { ad, until (gün*1440+dk) }
    boostUntil: 0, freeBoostAt: 0,
    ema: 0, paxEma: 0,
    stats: { pax: 0, earned: 0, trips: 0, lost: 0, cancel: 0 },
    set: { sound: 1, anons: 1, sokak: 1, q: 'auto', fps: 0 },
    last: Date.now(), tut: 0
  };
}

export function newRuntime() {
  return {
    q: [[], [], [], [], [], [], [], []],   // yazıhane kuyrukları
    bAcc: [0, 0, 0, 0, 0, 0, 0, 0],        // gişe satış birikimi
    wait: {},                               // hat id → bilet almış bekleyen yolcular
    queued: 0, waiting: 0,
    sat: 70, satParts: {}, lostPen: 0,
    secEarn: 0, secPax: 0, cat: {}, rate: {},
    peronUse: new Array(16).fill(null), parkUse: new Array(16).fill(null)
  };
}

function merge(a, b) {
  for (const k in b) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) { const s = JSON.parse(raw); if (s && s.v === 2) return merge(newState(), s); }
  } catch (e) { /* bozuk kayıt: yeni oyun */ }
  return null;
}
export function saveState() {
  if (!G.S) return;
  G.S.last = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.S)); } catch (e) { /* depolama dolu */ }
}
export function resetState() { localStorage.removeItem(SAVE_KEY); }
