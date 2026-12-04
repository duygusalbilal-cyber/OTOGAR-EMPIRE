# 🚌 OTOGAR EMPIRE

**Oyna / Play:** https://duygusalbilal-cyber.github.io/OTOGAR-EMP-RE/

## 🇹🇷 Türkçe

Otogar Empire, Türkiye'nin 81 iline ve ilçelerine sefer düzenlediğin bir **idle tycoon / otogar yönetim** oyunudur. İstanbul'da 1 peron ve 1 yazıhane ile başlarsın: yolcular gelir, bilet alır, bekleme salonunda oturur ve otobüse biner. Kazandığın parayla peron, yazıhane, çay ocağı, simitçi, emanet, VIP salon gibi tesisler kurar, personel alır, firmalarla anlaşır ve yeni il/ilçe hatları açarsın. Hedef: Esenler ölçeğinde bir otogar imparatorluğu.

**Özellikler**
- 81 il + 973 ilçe (51 merkez ilçe + 922 ilçe), 7 bölgeli interaktif Türkiye haritası
- 3D izometrik otogar: anlık yolcu ve otobüs akışı, neon firma tabelaları, gece/gündüz
- Sefer saatleri, hafta sonu ve gece yoğunluğu, bayram olayları (talep x2)
- Personel ile otomasyon (Biletçi, Muavin, Temizlikçi, Anonsçu, Müdür), sesli kalkış anonsları
- Yolcu memnuniyeti, kuyruk yönetimi, peron ve park alanı yönetimi
- Çevrimdışı kazanç, LocalStorage kayıt sistemi
- Firma adları kurgusaldır

**Performans:** Yolcular `InstancedMesh` ile (tüm yolcular birkaç çizim çağrısı), binalar tek geometride birleştirilir, gölgeler yalnızca yapı değişince yeniden çizilir, simülasyon sabit 0,1 sn adımla çalışır, DOM yalnızca değer değişince güncellenir. Kare hızı ekranın yenileme hızını (60/120 Hz) izler; "Otomatik" grafik modu FPS düşerse çözünürlüğü kendiliğinden ayarlar.

## 🇬🇧 English

Otogar Empire is an **idle tycoon** game about running an intercity bus terminal in Turkey. Start in Istanbul with one platform and one ticket office, then grow your terminal, hire staff, sign (fictional) bus companies and open routes to all 81 provinces and their districts. Built with vanilla JavaScript (ES modules) and Three.js; deployable on GitHub Pages; Turkish UI.

## 📁 Klasör yapısı / Structure

```
index.html            Giriş sayfası
manifest.json         PWA bilgisi
css/style.css         Neon tema (yalnızca transform/opacity animasyonları)
data/locations.json   81 il + 973 ilçe (ayrı veri dosyası)
data/config.js        Denge ayarları: tesisler, personel, firmalar, otobüs tipleri
assets/img/           İkon ve açılış görseli
assets/sfx/           Ses efektleri (sentezle üretilmiş, telifsiz)
tools/sfx_uret.py     Ses efektlerini yeniden üreten betik (numpy + scipy + ffmpeg)
assets/voices/        Gerçek insan sesi kayıtları (isteğe bağlı)
data/voices.json      Hangi kaydın hangi karaktere (çığırtkan, simitçi, çaycı…) ait olduğu
src/street.js         Sokak ağzı: çığırtkan, simitçi, çaycı, muavin ve yolcu konuşmaları
src/main.js           Açılış + requestAnimationFrame döngüsü
src/state.js          Kayıt / yükleme
src/data.js           Konum verisi ve türetilmiş alanlar
src/economy.js        Ekonomi formülleri + sabit adımlı simülasyon
src/audio.js          Ses efektleri ve sesli anons
src/world/            3D sahne, geometri birleştirme, yerleşim, yolcu/otobüs ajanları
src/ui/               HUD, paneller, Türkiye haritası
```

## ▶️ Yerel çalıştırma / Run locally

`fetch` kullanıldığı için dosyayı doğrudan açmak yerine basit bir sunucu kullan:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

GitHub Pages: Settings → Pages → Branch `main` / `(root)`.
