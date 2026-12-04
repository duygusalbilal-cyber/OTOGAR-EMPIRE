/* Otogar yerleşim sabitleri (dünya birimi ≈ metre). Kamera güneydoğudan bakar.
   Kuzey (−z): giriş meydanı ve büfeler · Orta: terminal binası · Güney (+z): peronlar, park alanı, cadde */

export const PERON_MAX = 16, PARK_MAX = 16, BOOTH_MAX = 8;
/** Slotlar ortadan dışa doğru dolar: 0 → merkez, sonra sağ/sol */
const CENTER_OUT = [7, 8, 6, 9, 5, 10, 4, 11, 3, 12, 2, 13, 1, 14, 0, 15];
export const peronX = i => -42 + CENTER_OUT[i] * 5.6;
export const PERON_Z = -6;          // yanaşan otobüsün merkezi
export const LANE_Z = 4;            // saha içi şerit
export const PARK_Z = 12.5;         // park alanı otobüs merkezi
export const parkX = i => -42 + CENTER_OUT[i] * 5.6;
export const ROAD_Z = 26;           // ana cadde (doğu yönü şeridi)
export const ENTRY_X = -48, EXIT_X = 48;

// Terminal binası: x −26..26, z −29..−15
export const TERM = { x0: -26, x1: 26, z0: -29, z1: -15 };
/** Yazıhane (gişe) konumları: arka duvar boyunca, kapının iki yanı */
export const boothPos = i => ({ x: (i % 2 ? 1 : -1) * (5.5 + Math.floor(i / 2) * 5.5), z: -27.2 });
export const queueSpot = (b, k) => { const p = boothPos(b); return { x: p.x + (k > 6 ? (k % 2 ? 0.7 : -0.7) : 0), z: p.z + 1.6 + Math.min(k, 6) * 0.75 + (k > 6 ? 0.4 : 0) }; };
export const DOOR = { x: 0, z: -29.5 };

/** Dış tesis konumları */
export const FAC_POS = {
  cay: [-13, -37], simit: [13, -37], emanet: [-25, -37], tuvalet: [25, -37],
  guvenlik: [0, -33], vip: [-35, -22], temizlik: [35, -22], bekleme: [0, -20.5], yazihane: [0, -27.5],
  park: [-30, 12.5], peron: [0, -8]
};

/** Otobüs rotaları */
export const pathPeronIn = i => [{ x: -100, z: ROAD_Z }, { x: ENTRY_X, z: ROAD_Z }, { x: ENTRY_X, z: LANE_Z }, { x: peronX(i), z: LANE_Z }, { x: peronX(i), z: PERON_Z }];
export const pathParkIn = i => [{ x: -100, z: ROAD_Z }, { x: ENTRY_X, z: ROAD_Z }, { x: ENTRY_X, z: LANE_Z }, { x: parkX(i), z: LANE_Z }, { x: parkX(i), z: PARK_Z }];
export const pathParkToPeron = (s, i) => [{ x: parkX(s), z: LANE_Z, rev: 1 }, { x: peronX(i), z: LANE_Z }, { x: peronX(i), z: PERON_Z }];
export const pathOut = i => [{ x: peronX(i), z: LANE_Z, rev: 1 }, { x: EXIT_X, z: LANE_Z }, { x: EXIT_X, z: ROAD_Z }, { x: 100, z: ROAD_Z }];
