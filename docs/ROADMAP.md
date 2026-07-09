# Case Files — Yol Haritası

Fazların özet takibi. Detaylı gerekçeler için: [ARCHITECTURE.md](ARCHITECTURE.md).

## ✅ Tamamlanan

### Faz 1 — Çekirdek framework (Sprint 1)
Case engine (JSON vaka + koşul/kilit sistemi), action → reducer → event mimarisi,
ekran yaşam döngüsü, investigation board, save sistemi.

### Faz 2 — Çözüm mekaniği
Suçlama ekranı (suçlu + kilit delil seçimi, savcı hükmü) ve dereceli son
(S/A/B/C dedektif rütbesi).

### Faz 3 — Test altyapısı
Vitest ile motor birim testleri: koşul değerlendirici (`conditions.test.ts`),
reducer + kilit değerlendirme + suçlama (`CaseStore.test.ts`), rütbe
(`grading.test.ts`). `npm test` ile koşar; `scripts/smoke.mjs` uçtan uca
duman testi olarak durur.

## ⏳ Sıradaki fazlar

### Faz 4 — Multiplayer *(çekirdek tamamlandı)*
**Yapıldı (main):** WebSocket relay sunucusu (`server/relay.mjs`, `npm run
relay`) — oyun kuralı bilmez, aksiyonları sıralayıp herkese yayınlar;
`OnlineTransport` aynı `Transport` sözleşmesiyle takıldı, oyun kodu tek satır
değişmedi. Lobisiz akış: oda kur → 4 harfli kodu paylaş → katılan host
snapshot'ı + aksiyon log'unu replay edip aynı state'e düşer. Pano, delil,
sorgu, suçlama — her şey otomatik senkron. Oda rozeti kabukta, katılan/ayrılan
toast'ları var. Duman testi: `scripts/mp-smoke.mjs` (iki tarayıcı, çift yönlü).

**Presence tamamlandı (main):** diğer dedektifler konakta görünür — konum/yön
120 ms'de bir ayrı kanaldan akar (aksiyon log'una girmez), istemci tarafında
yumuşatılır, hue tonlu sprite + isim etiketiyle çizilir; sekmeye geçen oyuncu
soluklaşır, ayrılan silinir. Sprite'lar hue bazında talep üzerine üretilir.

**Reconnect tamamlandı (main):** beklenmeyen kopuşta üstel bekleme ile aynı
kimlikle odaya dönülür; istemci uyguladığı aksiyon sayısını (seq) izler,
sunucu yalnızca kaçırılan log dilimini yollar — state kaybı olmaz. Boşalan
oda 60 sn rejoin bekler; denemeler tükenirse oturum güvenle kapanır.
Durum toast'ları: "yeniden bağlanılıyor… / yeniden bağlandı".

**Kalanlar:** relay'in internete açılması (deploy), sıra tabanlı local
multiplayer UI.

### Faz 5 — AI destekli NPC
DialogueNode sözleşmesini üreten kaynak entegrasyonu (üretilmiş diyalog düğümleri,
efekt üzerinden delil açabilme).

### Faz 6 — İçerik ve sunum
Ses/müzik, gerçek görsel assetler (şu an prosedürel), yeni vakalar.

### Faz 7 — Platform paketleme
Steam (Electron/Tauri), mobil (Capacitor). Veri katmanı motor-bağımsız olduğu için
yalnızca kabuk çalışması.

### Faz 8 — Oyunlaştırılmış sunum (dünya-öncelikli) ⭐ yön kararı
**Karar (2026-07-06, oyuncu geri bildirimi):** Mevcut hâl "uygulama gibi" —
hedef, bütün oyunun Papers Please / Clash of Clans hissinde third-person 2D
deneyim olması. Dünya görünümü ana sahne olur (mekânda yürü → kişiye/delile
git), sekmeli ekranlar oyun-içi nesnelere bağlanan katmanlara dönüşür
(pano duvarda, defter elde). Gerçek 2D texture/tilemap pipeline'ı bu fazda
gelir; "sıfır binary" asset kararı burada resmen sonlanır.

**Spike sonuçları (`spike/topdown-view`, main'e merge edildi):** tek mekân
(Büyük Salon) canvas ile doğrulandı — prosedürel tile'lar, WASD yürüme,
hotspot'a yaklaşınca `[E]` prompt'u. Motor görünümden bağımsız çıktı
(`engine/`'e dokunulmadı); hotspot görünürlüğü mevcut `Condition` diliyle
kapılandı (yeni koşul tipi gerekmedi); `move` aksiyonu tek oyuncuda
gerekmedi — multiplayer'da oyuncu konumu için state yerine hafif presence
kanalı notu düşüldü. Duman testi: `scripts/world-smoke.mjs`.

**Adım 1 tamamlandı (main):** dünya ana sahne — vaka mekânda başlar, Mekân
ilk sekme; `nav` hotspot'larıyla diegetik geçişler (masadaki [M] → Masa,
duvardaki [P] → Pano, sehpadaki [D] → Defter); sorgu bitince dünyaya dönülür.

**Adım 2 tamamlandı (main):** texture pipeline — SVG texture'lar
(`public/assets/world/<tileset>/`, feTurbulence dokulu ahşap/kumaş; metin
tabanlı kaldığı için depo hâlâ binarysiz), tek seferlik offscreen sahne
render'ı, yön + yürüme salınımlı oyuncu sprite'ı, hue-tonlu karakter
sprite'ları. Asset yüklenemezse prosedürel çizime düşer (`WorldAssets.ts`).

**Adım 3 tamamlandı (main):** çoklu mekân — `world.scenes` yapısı, konağın
5 mekânı da gezilebilir (salon, koridor, çalışma odası, mutfak, kışlık bahçe),
`door` hotspot'larıyla karartmalı sahne geçişi, karakter ve deliller kendi
mekânlarına dağıtıldı (Nadir koridorda, Aslı mutfakta, Emre kışlık bahçede,
olay yeri delilleri çalışma odasında).

**Adım 4 tamamlandı (main):** click-to-move + dokunmatik — tıklanan/dokunulan
tile'a BFS ile yol bulunur, hotspot'a tıklanınca varışta otomatik etkileşilir
(menzildeyse dokunmak = E), klavye girişi yolu iptal eder, hedef işareti
çizilir. Mobil oynanabilirliğin önü açıldı (`touch-action: none`).

**Kalanlar:** kalan ekranların (Deliller/Zaman/Kişiler) diegetik karşılıkları,
el yapımı/üretilmiş nihai art asset'leri, mekâna özel tileset'ler (mutfak
fayansı, bahçe camekânı), mobil UI ölçekleme testleri.

## 🎭 Sürekli iş — sorgu gerçekçiliği
İlk adım tamamlandı (main): NPC cevaptan önce "düşünüyor" (nokta animasyonu),
cevap daktilo efektiyle akar (tıklayınca atlanır), sorulmuş sorular soluklaşıp
✓ alır, tekrarında NPC "az önce söyledim" tonuyla yanıtlar; düğüm etkileri
cevap bitince işlenir (bildirim konuşmanın önüne geçmez). Sonraki adımlar
Faz 5 ile birleşir: AI destekli serbest cevaplar, ruh hâli/baskı sistemi.

---

*Faz 3'ten sonrası sıralanmadı; öncelik değişebilir. Bir faz tamamlanınca buraya işlenir.*
