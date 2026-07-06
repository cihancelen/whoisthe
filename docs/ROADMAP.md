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

### Faz 4 — Multiplayer
Gerçek ağ katmanı (oda/relay) ve sıra tabanlı local multiplayer UI.
`Transport` arayüzü ve aksiyonlardaki `by: playerId` alanı hazır.

### Faz 5 — AI destekli NPC
DialogueNode sözleşmesini üreten kaynak entegrasyonu (üretilmiş diyalog düğümleri,
efekt üzerinden delil açabilme).

### Faz 6 — İçerik ve sunum
Ses/müzik, gerçek görsel assetler (şu an prosedürel), yeni vakalar.

### Faz 7 — Platform paketleme
Steam (Electron/Tauri), mobil (Capacitor). Veri katmanı motor-bağımsız olduğu için
yalnızca kabuk çalışması.

## 🔬 Planlanan spike

### Kuş bakışı dünya görünümü (`spike/topdown-view`)
Faz 3 biter bitmez, ayrı branch'te 1-2 günlük süre sınırlı deneme: tek bir mekân
kuş bakışı (2D texture/tilemap) çizilir, oyuncu yürüyüp hotspot'a değince mevcut
diyalog/delil ekranı açılır. Cevaplanacak sorular: motor gerçekten görünümden
bağımsız mı, `Condition` sistemi mekânsal etkileşimi ifade edebiliyor mu, `move`
gibi yeni aksiyon tipleri gerekiyor mu? Olumluysa ROADMAP'e "Faz 8 — Dünya
görünümü" olarak girer; "sıfır binary" asset kararı da o noktada yeniden tartılır.

---

*Faz 3'ten sonrası sıralanmadı; öncelik değişebilir. Bir faz tamamlanınca buraya işlenir.*
