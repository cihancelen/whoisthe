# Case Files — Yol Haritası

Fazların özet takibi. Detaylı gerekçeler için: [ARCHITECTURE.md](ARCHITECTURE.md).

## ✅ Tamamlanan

### Faz 1 — Çekirdek framework (Sprint 1)
Case engine (JSON vaka + koşul/kilit sistemi), action → reducer → event mimarisi,
ekran yaşam döngüsü, investigation board, save sistemi.

### Faz 2 — Çözüm mekaniği
Suçlama ekranı (suçlu + kilit delil seçimi, savcı hükmü) ve dereceli son
(S/A/B/C dedektif rütbesi).

## ⏳ Sıradaki fazlar

### Faz 3 — Test altyapısı *(söz verilmiş ilk aday)*
Vitest ile motor birim testleri: koşul değerlendirici, reducer. Şu an yalnızca
`scripts/smoke.mjs` duman testi var.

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

---

*Faz 3'ten sonrası sıralanmadı; öncelik değişebilir. Bir faz tamamlanınca buraya işlenir.*
