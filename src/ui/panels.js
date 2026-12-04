/* =====================================================================
   PANELLER ve EYLEMLER: Seferler, Tesisler, Personel, Firmalar, İl, Ayarlar
   Tek tıklama dinleyicisi (event delegation) → az bellek, hızlı
   ===================================================================== */
import { G, saveState, resetState } from '../state.js';
import { FAC, STAFF, FIRMS, MAX_ROUTE_LVL, GAME_MIN_PER_SEC } from '../../data/config.js';
import { LOC, destOf } from '../data.js';
import { fmt, fmtN, fmtT, hhmm, esc, bus } from '../utils.js';
import * as E from '../economy.js';
import { toast, modal, closeModal, popAt } from './hud.js';
import { sfx, setSound, audioInit } from '../audio.js';
import * as MAP from './map.js';
import { focus } from '../world/scene.js';
import * as L from '../world/layout.js';

const $ = s => document.querySelector(s);
const UI = { sheet: null, tab: null, extra: null, firm: 'cinar', lock: 0, confirm: null, q: '' };
const PANELS = {
  sefer: { t: '🛣️ Seferler', tabs: [['hat', 'Hatlarım'], ['yeni', '➕ Yeni Hat']] },
  tesis: { t: '🏗️ Tesisler' }, personel: { t: '👷 Personel' }, firma: { t: '🚌 Firmalar' },
  prov: { t: 'İl' }, ayar: { t: '⚙️ Ayarlar' }
};
export const sheetOpen = () => !!UI.sheet;

export function openPanel(p, tab, extra) {
  UI.sheet = p; UI.extra = extra; UI.tab = tab || (PANELS[p].tabs ? PANELS[p].tabs[0][0] : null);
  $('#sheet').classList.remove('hidden'); render(true);
}
export function closeSheet() { $('#sheet').classList.add('hidden'); UI.sheet = null; }
export function render(reset) {
  if (!UI.sheet) return;
  const P = PANELS[UI.sheet], body = $('#shBody'), sc = body.scrollTop;
  $('#shTitle').textContent = UI.sheet === 'prov' ? `${String(UI.extra).padStart(2, '0')} · ${LOC.byPl[UI.extra].ad}` : P.t;
  const tabs = $('#shTabs');
  tabs.innerHTML = (P.tabs || []).map(([k, a]) => `<button class="${k === UI.tab ? 'on' : ''}" data-a="tab" data-t="${k}">${a}</button>`).join('');
  tabs.style.display = P.tabs ? 'flex' : 'none';
  body.innerHTML = R_[UI.sheet]();
  body.scrollTop = reset ? 0 : sc;
  if (UI.sheet === 'sefer' && UI.tab === 'yeni') renderNewList();
}
/** Canlı yenileme: kullanıcı etkileşimdeyken yapılmaz */
export function autoRefresh() {
  if (!UI.sheet || performance.now() - UI.lock < 1500 || !$('#modal').classList.contains('hidden')) return;
  const a = document.activeElement; if (a && (a.tagName === 'INPUT' || a.tagName === 'SELECT')) return;
  render(false);
}

const btn = (a, cost, label, attrs = '', dis = false) => `<button class="btn ${G.S.money >= cost && !dis ? '' : 'dis'}" data-a="${a}" ${attrs}>${label} ${fmt(cost)}</button>`;
const tag = (t, c) => `<span class="tag" style="background:${c}">${t}</span>`;
const firmTag = f => `<span class="tag" style="background:${f.renk};color:#0b1433">${esc(f.ad)}</span>`;
function firmSelect(id, regionHint) {
  const S = G.S, own = FIRMS.filter(f => S.firms[f.id]);
  if (!own.find(f => f.id === UI.firm)) UI.firm = own[0].id;
  return `<select class="sel" id="${id}" data-firmsel="1">${own.map(f => `<option value="${f.id}" ${f.id === UI.firm ? 'selected' : ''}>${esc(f.ad)}${regionHint && (f.bonus[regionHint] || f.bonus.all) ? ' (+%' + Math.round(((f.bonus[regionHint] || 0) + (f.bonus.all || 0)) * 100) + ')' : ''}</option>`).join('')}</select>`;
}

/* ---------- Panel içerikleri ---------- */
const R_ = {
  sefer() {
    const S = G.S;
    if (UI.tab === 'yeni') return `<div class="card"><div class="bd"><h4>Yeni sefer hattı</h4><p>İstanbul otogarından 81 il ve ilçelerine hat aç. Önce il merkezine hat açılır, sonra o ilin ilçeleri açılır.</p>
      <div class="row">Firma: ${firmSelect('fSel')}<button class="btn p sm" data-a="map">🗺️ Haritadan seç</button></div>
      <input class="srch" id="destQ" placeholder="İl veya ilçe ara… (örn. Bodrum)" value="${esc(UI.q)}"></div></div><div id="newList"></div>`;
    if (!S.routes.length) return '<p class="note">Hiç hattın yok. "Yeni Hat" sekmesinden aç.</p>';
    return `<p class="note">Saat ${hhmm(S.clock)} · Hat seviyesi arttıkça sefer sıklaşır, otobüs büyür (16 → 80 koltuk).</p>` +
      S.routes.map(r => {
        const d = destOf(r.d), f = E.firmOf(r.f), t = E.tier(r.lvl), dem = E.demand(r) * 60, inter = E.interval(r);
        const nt = E.tier(r.lvl + 1);
        return `<div class="card"><div class="ic">🚌</div><div class="bd"><h4>${esc(d.label)} ${firmTag(f)}</h4>
        <div class="kv"><span>Seviye</span><b>${r.lvl}/${MAX_ROUTE_LVL} · ${t.ad} (${t.cap} koltuk)</b><span>Mesafe</span><b>${d.km} km</b>
        <span>Bilet fiyatı</span><b>${fmt(E.price(r))}</b><span>Sefer aralığı</span><b>${Math.round(inter * GAME_MIN_PER_SEC)} dk (${inter.toFixed(1).replace('.', ',')} sn)</b>
        <span>Sonraki kalkış</span><b>${hhmm(E.nextDepartureMin(r))}</b><span>Talep</span><b>${dem.toFixed(1).replace('.', ',')} yolcu/dk</b>
        <span>Bekleyen yolcu</span><b>${(G.R.wait[r.id] || []).length}</b><span>Toplam</span><b>${fmtN(r.trips)} sefer · ${fmtN(r.pax)} yolcu · ${fmt(r.rev)}</b></div>
        <div class="row">${r.lvl < MAX_ROUTE_LVL ? btn('rUp', E.routeUpCost(r), '⬆ Geliştir', `data-id="${r.id}"`) : tag('Maks.', '#3fc35a')}${nt !== t ? `<span class="note">Sv.${nt.min}: ${nt.ad}</span>` : ''}</div></div></div>`;
      }).join('');
  },
  tesis() {
    const S = G.S;
    return `<p class="note">Tesisler 3D otogarda gerçekten inşa edilir ve büyür.</p>` + Object.keys(FAC).map(k => {
      const f = FAC[k], l = E.F(k), lock = S.level < f.lvl;
      return `<div class="card ${lock ? 'lock' : ''}"><div class="ic">${f.ik}</div><div class="bd"><h4>${f.ad} ${l ? tag('Sv.' + l + '/' + f.max, '#1d2d63') : ''}</h4><p>${f.d}</p><p class="eff">${facEffect(k, l)}</p>
      <div class="row">${lock ? tag('🔒 Seviye ' + f.lvl, '#7d8496') : l >= f.max ? tag('Maks.', '#3fc35a') : btn('fac', E.facCost(k), l ? '⬆ Geliştir' : '🏗️ Kur', `data-id="${k}"`)}<button class="btn p sm" data-a="look" data-id="${k}">👁</button></div></div></div>`;
    }).join('');
  },
  personel() {
    const S = G.S;
    return `<p class="note">Personel otomasyon sağlar. Biletçi olmadan gişeye dokunarak elle bilet satarsın.</p>` + Object.keys(STAFF).map(k => {
      const s = STAFF[k], l = E.ST(k), lock = S.level < s.lvl;
      return `<div class="card ${lock ? 'lock' : ''}"><div class="ic">${s.ik}</div><div class="bd"><h4>${s.ad} ${l ? tag('Sv.' + l + '/' + s.max, '#1d2d63') : ''}</h4><p>${s.d}</p><p class="eff">${staffEffect(k, l)}</p>
      <div class="row">${lock ? tag('🔒 Seviye ' + s.lvl, '#7d8496') : l >= s.max ? tag('Maks.', '#3fc35a') : btn('staff', E.staffCost(k), l ? '⬆ Terfi' : '🤝 İşe al', `data-id="${k}"`)}</div></div></div>`;
    }).join('');
  },
  firma() {
    const S = G.S, n = E.F('yazihane'), used = S.booths.filter((b, i) => b && i < n).length;
    return `<p class="note">Firmalar kurgusaldır. Her firma bir yazıhane kiralar, kira öder ve kendi hatlarında yolcu taşır. Yazıhane: ${used}/${n}</p>` + FIRMS.map(f => {
      const own = !!S.firms[f.id], lock = S.level < f.lvl, bonus = Object.entries(f.bonus).map(([k, v]) => (k === 'all' ? 'Tüm hatlar' : LOC.regions[k].ad) + ' ' + (v > 0 ? '+' : '') + Math.round(v * 100) + '%').join(', ');
      return `<div class="card ${lock ? 'lock' : ''}"><div class="ic" style="background:${f.renk};color:#0b1433">🚌</div><div class="bd"><h4>${esc(f.ad)} ${own ? tag('Anlaşmalı', '#3fc35a') : ''}</h4><p>${esc(f.tip)}</p>
      <div class="kv"><span>Talep bonusu</span><b>${bonus || '—'}</b><span>Bilet fiyatı</span><b>x${f.fiyat.toFixed(1).replace('.', ',')}</b><span>Yazıhane kirası</span><b>${fmt(f.kira * 60)}/dk</b>${own ? `<span>Gişe sayısı</span><b>${E.boothCount(f.id)}</b><span>Hat sayısı</span><b>${S.routes.filter(r => r.f === f.id).length}</b>` : ''}</div>
      <div class="row">${lock ? tag('🔒 Seviye ' + f.lvl, '#7d8496') : own ? `<button class="btn p sm" data-a="boothAdd" data-id="${f.id}">🎫 +1 gişe ver</button>` : btn('firm', f.cost, '🤝 Anlaşma', `data-id="${f.id}"`)}</div></div></div>`;
    }).join('');
  },
  prov() {
    const S = G.S, p = LOC.byPl[UI.extra], ist = p.pl === 34;
    const keyP = 'P' + p.pl, stP = ist ? null : E.destStatus(keyP);
    let h = `<div class="card"><div class="ic" style="background:${LOC.regions[p.rg].renk}">🏙️</div><div class="bd"><h4>${esc(p.ad)}</h4>
      <div class="kv"><span>Bölge</span><b>${LOC.regions[p.rg].ad}</b><span>Nüfus (yaklaşık)</span><b>${fmtN(p.nf)}</b><span>İstanbul'a mesafe</span><b>${ist ? 'Şehir içi' : p.km + ' km'}</b><span>İlçe sayısı</span><b>${p.dist.length}</b><span>Açılma seviyesi</span><b>${p.req}</b></div>
      <div class="row">Firma: ${firmSelect('fSel', p.rg)}</div><div class="row">`;
    if (ist) h += `<span class="note">İstanbul ilçelerine şehir içi/banliyö hattı açabilirsin.</span>`;
    else if (stP === 'acik') h += tag('İl merkezine hat açık', '#3fc35a');
    else if (stP === 'kilitli') h += tag('🔒 Seviye ' + p.req + ' gerekli', '#7d8496');
    else h += btn('rOpen', E.routeOpenCost(destOf(keyP)), '🛣️ ' + esc(p.ad) + ' hattı aç', `data-k="${keyP}"`);
    h += `</div></div></div><div class="sec">İlçeler (${p.dist.length})</div><p class="note">İlçe mesafe ve potansiyelleri oyun içi tahmindir.</p>`;
    h += [...p.dist].sort((a, b) => a.rank - b.rank).map(di => {
      const key = 'D' + p.pl + ':' + di.ad, st = E.destStatus(key), d = destOf(key);
      let act = st === 'acik' ? tag('Hat açık', '#3fc35a') : st === 'kilitli' ? tag('🔒 Sv.' + d.req, '#7d8496') : st === 'ilyok' ? tag('Önce il hattı', '#7d8496') : btn('rOpen', E.routeOpenCost(d), 'Aç', `data-k="${esc(key)}"`);
      return `<div class="card slim"><div class="bd"><h4>${esc(di.ad)}</h4><p>${d.km} km · Potansiyel ${di.pot}/100</p><div class="bar"><i style="width:${di.pot}%"></i></div></div>${act}</div>`;
    }).join('');
    return h;
  },
  ayar() {
    const S = G.S, seg = (a, v, cur, txt) => `<button class="${cur ? 'on' : ''}" data-a="${a}" data-v="${v}">${txt}</button>`;
    return `<div class="card"><div class="ic">🔊</div><div class="bd"><h4>Ses</h4><div class="seg">${seg('setSound', 1, S.set.sound, 'Açık')}${seg('setSound', 0, !S.set.sound, 'Kapalı')}</div></div></div>
    <div class="card"><div class="ic">📢</div><div class="bd"><h4>Sesli anons</h4><p>Anonsçu işe alındığında kalkışlar sesli duyurulur.</p><div class="seg">${seg('setAnons', 1, S.set.anons, 'Açık')}${seg('setAnons', 0, !S.set.anons, 'Kapalı')}</div></div></div>
    <div class="card"><div class="ic">🗣️</div><div class="bd"><h4>Sokak sesleri</h4><p>Çığırtkanlar, simitçi, çaycı, muavin ve yolcular konuşur (cihazın Türkçe sesi).</p><div class="seg">${seg('setSokak', 1, S.set.sokak, 'Açık')}${seg('setSokak', 0, !S.set.sokak, 'Kapalı')}</div></div></div>
    <div class="card"><div class="ic">🎨</div><div class="bd"><h4>Grafik</h4><p>Otomatik: FPS düşerse çözünürlüğü kendisi ayarlar.</p><div class="seg">${seg('setQ', 'auto', S.set.q === 'auto', 'Otomatik')}${seg('setQ', 'high', S.set.q === 'high', 'Yüksek')}${seg('setQ', 'low', S.set.q === 'low', 'Performans')}</div></div></div>
    <div class="card"><div class="ic">📈</div><div class="bd"><h4>FPS göstergesi</h4><div class="seg">${seg('setFps', 1, S.set.fps, 'Göster')}${seg('setFps', 0, !S.set.fps, 'Gizle')}</div></div></div>
    <div class="card"><div class="ic">📊</div><div class="bd"><h4>İstatistik</h4><div class="kv"><span>Taşınan yolcu</span><b>${fmtN(S.stats.pax)}</b><span>Sefer</span><b>${fmtN(S.stats.trips)}</b><span>Toplam kazanç</span><b>${fmt(S.stats.earned)}</b><span>Kaçan yolcu</span><b>${fmtN(S.stats.lost)}</b><span>İptal sefer</span><b>${fmtN(S.stats.cancel)}</b><span>Prestij</span><b>⭐ ${E.prestige()} (+%${(E.prestige() * 0.5).toFixed(1).replace('.', ',')} gelir)</b></div></div></div>
    <div class="card"><div class="ic">💾</div><div class="bd"><h4>Kayıt</h4><p>Otomatik kayıt: 10 sn'de bir ve çıkarken.</p><div class="row"><button class="btn p" data-a="save">Kaydet</button><button class="btn r" data-a="reset">Sıfırla</button></div></div></div>
    <p class="note">Veri: ${LOC.ozet.il} il · ${LOC.ozet.ilce} ilçe (${LOC.ozet.merkez_ilce} merkez + ${LOC.ozet.diger_ilce}). Firma adları kurgusaldır. Otogar Empire v0.2</p>`;
  }
};
function facEffect(k, l) {
  switch (k) {
    case 'peron': return `Şu an: ${l} peron`;
    case 'yazihane': return `Şu an: ${l} gişe · gişe başı ${(E.boothRate() * 60).toFixed(0)} bilet/dk`;
    case 'bekleme': return `Kapasite: ${E.waitCap()} yolcu`;
    case 'park': return `Park yeri: ${E.parkSlots()}`;
    default: return FAC[k].gelir ? `Yolcu başı: ${fmt(FAC[k].gelir * l * (k === 'vip' ? 0.25 : 1))} → sonraki ${fmt(FAC[k].gelir * (l + 1) * (k === 'vip' ? 0.25 : 1))}` : `Memnuniyete katkı: ${l} → ${l + 1}`;
  }
}
function staffEffect(k, l) {
  switch (k) {
    case 'biletci': return l ? `Gişe hızı: ${(E.boothRate() * 60).toFixed(0)} bilet/dk` : 'Şu an: elle satış (yavaş)';
    case 'muavin': return `Biniş süresi: %${Math.round(E.dwellMult() * 100)}`;
    case 'anonsci': return `Talep +%${l * 5}${l ? ' · sesli anons aktif' : ''}`;
    case 'mudur': return `Çevrimdışı: %${Math.round((0.3 + 0.07 * l) * 100)} verim, ${2 + l} saate kadar`;
    default: return `Seviye ${l}`;
  }
}

/** Yeni hat listesi (arama kutusu odağını kaybetmeden yalnız liste yenilenir) */
function renderNewList() {
  const box = $('#newList'); if (!box) return;
  const q = UI.q.trim().toLocaleLowerCase('tr-TR'), S = G.S, out = [];
  for (const p of LOC.iller) {
    if (p.pl !== 34) out.push('P' + p.pl);
    for (const di of p.dist) out.push('D' + p.pl + ':' + di.ad);
  }
  let list = out.map(k => ({ k, d: destOf(k), st: E.destStatus(k) }));
  if (q) list = list.filter(x => x.d.label.toLocaleLowerCase('tr-TR').includes(q)).slice(0, 60);
  else list = list.filter(x => x.st === 'acilabilir').sort((a, b) => E.routeOpenCost(a.d) - E.routeOpenCost(b.d)).slice(0, 30);
  box.innerHTML = (q ? '' : '<p class="note">Açılabilir en uygun hatlar:</p>') + list.map(({ k, d, st }) => {
    const act = st === 'acik' ? tag('Açık', '#3fc35a') : st === 'kilitli' ? tag('🔒 Sv.' + d.req, '#7d8496') : st === 'ilyok' ? tag('Önce ' + esc(d.il.ad) + ' hattı', '#7d8496') : btn('rOpen', E.routeOpenCost(d), 'Aç', `data-k="${esc(k)}"`);
    return `<div class="card slim"><div class="ic sm" style="background:${LOC.regions[d.rg].renk}">${d.ilce ? '📍' : '🏙️'}</div><div class="bd"><h4>${esc(d.label)}</h4><p>${d.km} km · ${LOC.regions[d.rg].ad}</p></div>${act}</div>`;
  }).join('') || '<p class="note">Sonuç yok.</p>';
}

/* ---------- Eylemler ---------- */
function after() { render(false); saveState(); }
const ACT = {
  panel: d => openPanel(d.p, d.t), closeSheet, closeModal,
  tab: d => { UI.tab = d.t; render(true); },
  fac: d => { if (E.buyFac(d.id)) { sfx('build'); toast(`${FAC[d.id].ik} ${FAC[d.id].ad} Sv.${E.F(d.id)}`); lookAt(d.id, false); after(); } },
  look: d => { closeSheet(); lookAt(d.id, true); },
  staff: d => { if (E.hireStaff(d.id)) { sfx('build'); toast(`${STAFF[d.id].ik} ${STAFF[d.id].ad} Sv.${E.ST(d.id)}`); after(); } },
  rUp: d => { const r = E.routeById(+d.id); if (r && E.upgradeRoute(r)) { sfx('coin'); after(); } },
  rOpen: d => { const fs = $('#fSel'); if (fs) UI.firm = fs.value; if (E.openRoute(d.k, UI.firm)) { sfx('build'); toast(`🛣️ ${destOf(d.k).label} hattı açıldı!`); after(); MAP.draw(); MAP.info(); } },
  firm: d => { if (E.signFirm(d.id)) { sfx('quest'); toast(`🤝 ${E.firmOf(d.id).ad} yazıhanesini kiraladı!`); after(); } },
  boothAdd: d => {
    const S = G.S, n = E.F('yazihane'); let i = S.booths.findIndex((b, j) => !b && j < n); if (i < 0 && S.booths.length < n) i = S.booths.length;
    if (i < 0) return toast('Boş yazıhane yok. Tesisler’den yazıhane aç.');
    S.booths[i] = d.id; G.R.bAcc[i] = 0; sfx('build'); toast('🎫 Gişe verildi'); bus.emit('boothsChanged'); after();
  },
  map: () => { closeSheet(); MAP.openMap(pl => openPanel('prov', null, pl)); },
  mapClose: () => { MAP.closeMap(); closeSheet(); },
  mapRegion: d => MAP.setRegion(d.r),
  ov: d => { if (d.k === 'booth') openPanel('firma'); else if (d.id === 'peron') ACT.fac({ id: 'peron' }); else openFacModal(d.id); },
  setSound: d => { setSound(d.v === '1'); render(); }, setAnons: d => { G.S.set.anons = +d.v; render(); },
  setSokak: d => { G.S.set.sokak = +d.v; if (!G.S.set.sokak && window.speechSynthesis) speechSynthesis.cancel(); render(); },
  setFps: d => { G.S.set.fps = +d.v; $('#fpsEl').style.display = G.S.set.fps ? 'block' : 'none'; render(); },
  setQ: d => { if (G.S.set.q !== d.v) { G.S.set.q = d.v; saveState(); location.reload(); } },
  save: () => { saveState(); toast('💾 Kaydedildi'); },
  reset: () => confirmBox('Tüm ilerleme silinecek. Emin misin?', () => { resetState(); G.S = null; location.reload(); }),
  yes: () => { const c = UI.confirm; UI.confirm = null; closeModal(); if (c) c(); },
  boost: () => {
    const S = G.S, now = Date.now();
    if (now < S.boostUntil) return toast('⚡ x2 gelir zaten aktif');
    if (now < S.freeBoostAt) return toast('⏳ Ücretsiz x2 için ' + fmtT((S.freeBoostAt - now) / 1000) + ' bekle');
    S.boostUntil = now + 300000; S.freeBoostAt = now + 900000; sfx('quest'); toast('⚡ 5 dakika x2 gelir!');
  },
  focusNext: () => { FOC.i = (FOC.i + 1) % FOC.list.length; const f = FOC.list[FOC.i]; focus(f[0], f[1], f[2]); toast('📍 ' + f[3]); },
  facM: d => { if (E.buyFac(d.id)) { sfx('build'); openFacModal(d.id); saveState(); } },
  collect: d => { const m = +d.m; E.addOffline(UI.off, m); closeModal(); sfx('coin'); toast('💵 +' + fmt(UI.off.money * m) + ' toplandı'); saveState(); },
  closeModalBtn: () => closeModal()
};
const FOC = { i: 0, list: [[2, -14, 44, 'Genel görünüm'], [0, -22, 30, 'Yazıhaneler ve salon'], [0, -6, 34, 'Peronlar'], [0, -38, 34, 'Çay ocağı ve büfeler'], [-10, 12, 40, 'Park alanı'], [0, 22, 60, 'Cadde']] };
function lookAt(id, far) {
  const p = id === 'peron' ? [L.peronX(Math.max(0, E.F('peron') - 1)), -6] : L.FAC_POS[id] || [0, -10];
  focus(p[0], p[1], far ? 30 : undefined);
}
export function openFacModal(id) {
  const f = FAC[id], l = E.F(id), lock = G.S.level < f.lvl;
  modal(`<div style="font-size:44px">${f.ik}</div><h3>${f.ad}</h3><p>${f.d}</p><p><b>Seviye ${l}/${f.max}</b></p><p class="eff">${facEffect(id, l)}</p>
  <div class="row center">${lock ? tag('🔒 Seviye ' + f.lvl, '#7d8496') : l >= f.max ? tag('Maks.', '#3fc35a') : btn('facM', E.facCost(id), l ? '⬆ Geliştir' : '🏗️ Kur', `data-id="${id}"`)}<button class="btn p" data-a="closeModal">Kapat</button></div>`);
}
export function confirmBox(msg, yes) { UI.confirm = yes; modal(`<h3>Emin misin?</h3><p>${msg}</p><div class="row center"><button class="btn r" data-a="yes">Evet</button><button class="btn p" data-a="closeModal">Vazgeç</button></div>`); }
export function showOffline(o) {
  UI.off = o;
  modal(`<div style="font-size:46px">🌙</div><h3>Tekrar hoş geldin!</h3><p>Sen yokken otogar ${fmtT(o.sec)} çalıştı${o.capped ? ' (müdür sınırı)' : ''}.</p><p class="big">${fmt(o.money)}</p><p>🧍 ${fmtN(o.pax)} yolcu taşındı · verim %${Math.round(o.eff * 100)}</p>
  <div class="row center"><button class="btn" data-a="collect" data-m="1">Topla</button></div>`);
}
export function handleTap3D(pk) {
  if (!pk) return;
  if (pk.type === 'fac') { if (pk.id === 'peron') ACT.fac({ id: 'peron' }); else openFacModal(pk.id); }
  else if (pk.type === 'booth') {
    const S = G.S;
    if (!S.booths[pk.i]) return openPanel('firma');
    const n = E.tapBooth(pk.i);
    if (n) { sfx('ticket'); const p = L.boothPos(pk.i); popAt(p.x, 4, p.z, `🎫 +${n} bilet`, 'blue'); }
    else toast(`🎫 ${E.firmOf(S.booths[pk.i]).ad} gişesinde kuyruk yok`);
  } else if (pk.type === 'bus' && pk.b) {
    const r = E.routeById(pk.b.r);
    toast(`🚌 ${E.firmOf(pk.b.firm).ad} · ${r ? destOf(r.d).label : 'hat kapalı'} · ${pk.b.tier.ad} · ${pk.b.ph === 'park' ? 'Peron bekliyor' : pk.b.ph === 'dock' ? pk.b.n + ' yolcu biniyor' : 'Yolda'}`);
  }
}

export function initPanels() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    audioInit();
    if (b.classList.contains('dis')) { toast('Yeterli paran yok 💸'); sfx('err'); return; }
    const fn = ACT[b.dataset.a]; if (fn) { sfx('click'); fn(b.dataset); }
  });
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.firmsel) UI.firm = e.target.value; });
  document.addEventListener('input', e => { if (e.target.id === 'destQ') { UI.q = e.target.value; renderNewList(); } });
  $('#shBody').addEventListener('pointerdown', () => { UI.lock = performance.now(); });
  $('#shBody').addEventListener('scroll', () => { UI.lock = performance.now(); }, { passive: true });
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
}
