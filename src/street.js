/* =====================================================================
   SOKAK AĞZI: otogar çığırtkanları, simitçi, çaycı, muavin, yolcular
   • Cihazın Türkçe sesiyle konuşur (karaktere göre perde/hız farkı)
   • assets/voices/ içine gerçek ses kaydı eklenirse onu çalar (data/voices.json)
   • Konuşanın üstünde konuşma balonu çıkar
   • Ayrıca rastgele günlük hayat sesleri: bavul, çay bardağı, martı, güvercin, korna
   ===================================================================== */
import { G } from './state.js';
import { destOf } from './data.js';
import { F, ST, firmOf } from './economy.js';
import { say, speaking, speechReady, playVoiceFile, ambientOneShot } from './audio.js';
import { hhmm, trUp } from './utils.js';
import * as L from './world/layout.js';
import { bubbleAt } from './ui/hud.js';

const pick = a => a[Math.floor(Math.random() * a.length)];
const VOW = 'aeıioöuü';
/** Yönelme hâli: Ankara → Ankara'ya, İzmir → İzmir'e, Bodrum → Bodrum'a */
function dat(w) {
  const low = w.toLocaleLowerCase('tr-TR'), v = [...low].reverse().find(c => VOW.includes(c)) || 'e';
  return w + "'" + (VOW.includes(low.slice(-1)) ? 'y' : '') + ('aıou'.includes(v) ? 'a' : 'e');
}
// Karakter sesleri: pitch (perde), rate (hız), voice (cihazdaki Türkçe ses sırası)
const VOICE = {
  cigirtkan: [{ pitch: 0.75, rate: 1.18 }, { pitch: 0.9, rate: 1.25 }, { pitch: 0.65, rate: 1.1 }],
  simitci: [{ pitch: 0.85, rate: 1.05 }], cayci: [{ pitch: 1.05, rate: 1.15 }],
  muavin: [{ pitch: 1.1, rate: 1.3 }, { pitch: 0.95, rate: 1.25 }], taksici: [{ pitch: 0.8, rate: 1.15 }],
  yolcu: [{ pitch: 1.35, rate: 1.05 }, { pitch: 1.2, rate: 1.0 }, { pitch: 0.95, rate: 1.0 }], cocuk: [{ pitch: 1.8, rate: 1.1 }]
};
/** Hazır kayıtlar: data/voices.json → { "simitci": ["assets/voices/simit1.mp3"], ... } */
let FILES = {};
fetch('data/voices.json').then(r => r.ok ? r.json() : {}).then(j => { FILES = j || {}; }).catch(() => {});

function routeInfo() {
  const rs = G.S.routes; if (!rs.length) return null;
  const r = pick(rs), d = destOf(r.d);
  return { r, il: d.il.pl === 34 ? d.ad : d.il.ad, yer: d.ilce && d.ad === 'Merkez' ? d.il.ad : d.ad, firma: firmOf(r.f).ad, saat: hhmm(G.S.clock + Math.max(0, r.t) * 4) };
}
/** Söz havuzu: koşula bağlı (tesis kurulu mu, personel var mı) */
function lines() {
  const out = [], ri = routeInfo(), S = G.S;
  if (ri) {
    const { il, yer, firma, saat } = ri;
    out.push(['cigirtkan', `${il}! ${il}! Son iki koltuk!`], ['cigirtkan', `Abi hadi ne bekliyoruz, ${yer} kalkıyor!`],
      ['cigirtkan', `${dat(yer)} gidecek var mı? Hemen kalkıyor!`], ['cigirtkan', `Gel abla gel, ${yer} ${saat} seferi!`],
      ['cigirtkan', `${firma}! ${il} direkt! Yolda mola var, çay bizden!`], ['cigirtkan', `Kalkıyoruz kalkıyoruz, binen biner!`],
      ['cigirtkan', `${il} ${il}! Koltuklar rahat, ikram var!`], ['cigirtkan', `Abim buyur, nereye gidiyoruz? ${il} mi?`],
      ['yolcu', `Pardon, ${il} otobüsü kaçıncı perondan kalkıyor?`], ['yolcu', `Abi bu otobüs ${dat(yer)} gidiyor mu?`]);
  }
  out.push(['cigirtkan', 'Bilet burada, otobüs hazır, kaçırmayın!'], ['taksici', 'Taksi! Taksi ister misiniz abi?'],
    ['yolcu', 'Valizim nerede kaldı ya?'], ['yolcu', 'Otobüs rötar yapmasın inşallah.'], ['cocuk', 'Anne bak, kocaman otobüs!']);
  if (F('simit')) out.push(['simitci', 'Simit! Taze simit!'], ['simitci', 'Sıcak simit var, susamlı, çıtır çıtır!'], ['simitci', 'Yolluk simit alın, yolda acıkırsınız!']);
  if (F('cay')) out.push(['cayci', 'Çaylar taze, demli çay!'], ['cayci', 'Çay isteyen? Tavşan kanı!'], ['cayci', 'Çay, kahve, ayran, gazoz!']);
  if (F('emanet')) out.push(['muavin', 'Emanet burada abla, valizinizi bırakın rahat gezin!']);
  if (ST('muavin')) out.push(['muavin', 'Bagajlar alta abi, bagajlar alta!'], ['muavin', 'Biletler hazır olsun, koltuk numaralarına bakalım!'],
    ['muavin', 'Arka koltuklar boş, buyrun buyrun!'], ['muavin', 'Hadi kaptan, çıkıyoruz!']);
  if (S.event) out.push(['cigirtkan', `${S.event.ad} için ek sefer koyduk, yer var yer!`]);
  if ((S.clock / 60) % 24 > 22 || (S.clock / 60) % 24 < 5) out.push(['cigirtkan', 'Gece seferi! Uyuyarak gidin, sabah oradasınız!']);
  return out;
}
/** Konuşanın dünyadaki yeri (balon için) */
function where(who) {
  const p = (who === 'cigirtkan') ? L.boothPos(Math.floor(Math.random() * Math.max(1, F('yazihane')))) : null;
  switch (who) {
    case 'cigirtkan': return [p.x, 4.2, p.z + 2.2];
    case 'simitci': return [L.FAC_POS.simit[0], 4, L.FAC_POS.simit[1] + 4];
    case 'cayci': return [L.FAC_POS.cay[0], 4, L.FAC_POS.cay[1] + 3];
    case 'muavin': return [L.peronX(Math.floor(Math.random() * F('peron'))) + 2, 3.5, -12];
    case 'taksici': return [-12, 3, -46];
    default: return [(Math.random() - 0.5) * 24, 3, -20 + Math.random() * 4];
  }
}

let nextT = 4, ambT = 6;
export function updateStreet(dt) {
  const S = G.S;
  if (!S.set.sokak) return;
  // Konuşmalar: kalabalık arttıkça daha sık
  nextT -= dt;
  if (nextT <= 0) {
    const crowd = G.R.queued + G.R.waiting;
    nextT = Math.max(3.5, 9 - crowd * 0.06) + Math.random() * 4;
    if (!speaking()) {
      const [who, text] = pick(lines());
      const pos = where(who); bubbleAt(pos[0], pos[1], pos[2], text, who);
      const files = FILES[who];
      if (!(files && files.length && playVoiceFile(pick(files)))) {
        if (speechReady()) { const v = pick(VOICE[who] || VOICE.yolcu); say(text, { pitch: v.pitch * (0.95 + Math.random() * 0.1), rate: v.rate, vol: 0.85, voiceIdx: Math.floor(Math.random() * 3) }); }
      }
    }
  }
  // Günlük hayat sesleri
  ambT -= dt;
  if (ambT <= 0) {
    ambT = 4 + Math.random() * 7;
    const pool = ['bavul', 'bavul', 'klakson', 'marti', 'guvercin'];
    if (F('cay')) pool.push('cay_bardak', 'cay_bardak');
    ambientOneShot(pick(pool));
  }
}
export { trUp };
