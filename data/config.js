/* =====================================================================
   OTOGAR EMPIRE — Oyun yapılandırması (denge değerleri)
   Tüm sayısal denge ayarları burada. Kod mantığı src/ altında.
   ===================================================================== */

/** Terminal tesisleri. base: ilk maliyet, gr: maliyet artış çarpanı,
 *  min: başlangıç seviyesi, max: en yüksek seviye, lvl: açılış seviyesi */
export const FAC = {
  peron:    { ad: 'Peron',            ik: '🚏', base: 300,  gr: 1.6,  min: 1, max: 16, lvl: 1, d: 'Aynı anda yanaşabilen otobüs sayısı' },
  yazihane: { ad: 'Yazıhane',         ik: '🎫', base: 400,  gr: 1.75, min: 1, max: 8,  lvl: 1, d: 'Bilet gişesi. Her yazıhane bir firmaya kiralanır' },
  bekleme:  { ad: 'Bekleme Salonu',   ik: '🪑', base: 250,  gr: 1.5,  min: 1, max: 25, lvl: 1, d: 'Bekleyen yolcu kapasitesi ve konfor' },
  park:     { ad: 'Otobüs Park Alanı',ik: '🅿️', base: 600,  gr: 1.7,  min: 0, max: 8,  lvl: 2, d: 'Peron boşalana kadar bekleyen otobüs yeri (+2/sv)' },
  cay:      { ad: 'Çay Ocağı',        ik: '🍵', base: 150,  gr: 1.55, min: 0, max: 25, lvl: 1, d: 'Yolcu başı çay geliri, konfor', gelir: 0.4 },
  simit:    { ad: 'Simitçi',          ik: '🥯', base: 300,  gr: 1.55, min: 0, max: 25, lvl: 2, d: 'Yolcu başı simit geliri', gelir: 0.6 },
  tuvalet:  { ad: 'Tuvalet',          ik: '🚻', base: 200,  gr: 1.5,  min: 0, max: 20, lvl: 1, d: 'Temizlik puanı, küçük gelir', gelir: 0.15 },
  temizlik: { ad: 'Temizlik Odası',   ik: '🧽', base: 400,  gr: 1.6,  min: 0, max: 20, lvl: 2, d: 'Temizlik puanı' },
  guvenlik: { ad: 'Güvenlik Noktası', ik: '🛡️', base: 600,  gr: 1.6,  min: 0, max: 20, lvl: 2, d: 'Güven puanı (memnuniyet)' },
  emanet:   { ad: 'Emanet',           ik: '🧳', base: 900,  gr: 1.6,  min: 0, max: 20, lvl: 3, d: 'Emanet geliri ve konfor', gelir: 0.3 },
  vip:      { ad: 'VIP Salon',        ik: '⭐', base: 6000, gr: 1.7,  min: 0, max: 20, lvl: 6, d: 'VIP hizmet geliri, büyük konfor', gelir: 1.2 }
};

/** Personel: işe alındıkça otomasyon sağlar */
export const STAFF = {
  biletci:    { ad: 'Biletçi',        ik: '🧑‍💼', base: 120,  gr: 1.8, max: 15, lvl: 1, d: 'Gişelerde otomatik bilet satışı. Yoksa gişeye dokunarak elle satarsın' },
  muavin:     { ad: 'Muavin',         ik: '🧑‍✈️', base: 350,  gr: 1.8, max: 15, lvl: 2, d: 'Yolcu biniş süresi -%6/sv' },
  temizlikci: { ad: 'Temizlikçi',     ik: '🧹', base: 250,  gr: 1.75,max: 15, lvl: 2, d: 'Temizlik puanı artar' },
  anonsci:    { ad: 'Anonsçu',        ik: '📢', base: 1500, gr: 1.9, max: 10, lvl: 3, d: 'Talep +%5/sv ve sesli kalkış anonsları' },
  mudur:      { ad: 'Otogar Müdürü',  ik: '👔', base: 5000, gr: 2.0, max: 10, lvl: 5, d: 'Çevrimdışı kazanç verimi ve süresi artar' }
};

/** Kurgusal otobüs firmaları (gerçek marka değildir; yalnızca "tarz" esinlidir) */
export const FIRMS = [
  { id: 'cinar',  ad: 'Çınar Ekspres',   tip: 'Geniş ağ firması',            renk: '#ff3b5c', bonus: { all: 0.10 }, fiyat: 1.0, cost: 0,      lvl: 1,  kira: 0.2 },
  { id: 'kervan', ad: 'Mavi Kervan',     tip: 'Marmara ve Ege uzmanı',       renk: '#2ec5ff', bonus: { M: 0.30, E: 0.30 }, fiyat: 1.0, cost: 1500, lvl: 2, kira: 0.5 },
  { id: 'anka',   ad: 'Anka Turizm',     tip: 'İç Anadolu uzmanı',           renk: '#ffb020', bonus: { I: 0.35 }, fiyat: 1.0, cost: 6000,   lvl: 4,  kira: 1.2 },
  { id: 'lale',   ad: 'Lale Seyahat',    tip: 'Konforlu seyahat (fiyat +%20)', renk: '#ff6ad5', bonus: {}, fiyat: 1.2, cost: 15000,     lvl: 6,  kira: 2 },
  { id: 'ruzgar', ad: 'Akdeniz Rüzgârı', tip: 'Akdeniz uzmanı',              renk: '#3dffa8', bonus: { A: 0.35 }, fiyat: 1.0, cost: 35000,  lvl: 8,  kira: 3.5 },
  { id: 'findik', ad: 'Fındık Ekspres',  tip: 'Karadeniz uzmanı',            renk: '#b6ff3d', bonus: { K: 0.35 }, fiyat: 1.0, cost: 80000,  lvl: 10, kira: 6 },
  { id: 'hilal',  ad: 'Hilal Turizm',    tip: 'Doğu ve Güneydoğu uzmanı',    renk: '#ff8a1f', bonus: { D: 0.4, G: 0.4 }, fiyat: 1.0, cost: 180000, lvl: 12, kira: 10 },
  { id: 'elmas',  ad: 'Elmas VIP',       tip: 'Lüks (fiyat +%50, talep -%10)', renk: '#c9a7ff', bonus: { all: -0.1 }, fiyat: 1.5, cost: 450000, lvl: 15, kira: 20 }
];

/** Hat seviyesine göre otobüs tipi */
export const BUS_TIERS = [
  { min: 1,  ad: 'Minibüs',         cap: 16, len: 6.4,  h: 2.7 },
  { min: 5,  ad: 'Midibüs',         cap: 30, len: 8.4,  h: 3.0 },
  { min: 10, ad: 'Standart Otobüs', cap: 46, len: 10.6, h: 3.2 },
  { min: 15, ad: 'Lüks Otobüs',     cap: 54, len: 11,   h: 3.35 },
  { min: 20, ad: 'Çift Katlı',      cap: 80, len: 11.4, h: 4.3, cift: true }
];

export const MAX_ROUTE_LVL = 40;
export const MAX_LEVEL = 40;
export const GAME_MIN_PER_SEC = 4;          // 1 gerçek saniye = 4 oyun dakikası (1 gün = 6 dk)
export const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export const LEVEL_TITLES = { 1: 'Mahalle Yazıhanesi', 3: 'Küçük Otogar', 5: 'İlçe Terminali', 8: 'Şehir Otogarı', 12: 'Bölge Terminali', 16: 'Büyük Otogar', 20: 'Esenler Ölçeği', 25: 'Ulusal Terminal Ağı', 30: 'Otogar İmparatorluğu' };
