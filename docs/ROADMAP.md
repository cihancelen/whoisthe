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

## 🔬 Spike — kuş bakışı dünya görünümü (`spike/topdown-view`) ✅ yapıldı

Tek mekân (Büyük Salon) canvas ile kuş bakışı çizildi: prosedürel tile'lar,
WASD/ok tuşu yürüme, hotspot'a yaklaşınca `[E]` prompt'u — karakterde sorgu
ekranı açılıyor, delilde `evidence/examine` gidiyor. Vaka verisi `case.json`
içindeki opsiyonel `world` bölümü; sekme yalnızca bu bölüm varsa görünür.
Duman testi: `scripts/world-smoke.mjs`.

**Sorulara cevaplar:**
- *Motor görünümden bağımsız mı?* **Evet.** `engine/` içinde tek satır
  değişmedi (yalnızca `types.ts`'e opsiyonel veri tipi eklendi); sahne
  mevcut aksiyonlar ve `changed` event'iyle konuştu.
- *`Condition` mekânsal etkileşimi ifade edebiliyor mu?* **Evet** — hotspot
  görünürlüğü `requires: Condition` ile kapılanıyor (ör. e-postalar hotspot'u
  Meral'in avukat düğümünden sonra beliriyor). Yeni koşul tipi gerekmedi.
- *`move` aksiyonu gerekiyor mu?* **Tek oyuncuda hayır** — oyuncu konumu
  görünüme özel geçici durum, kayda yazılmıyor. Multiplayer'da diğer
  oyuncuları görmek için state yerine hafif bir presence kanalı daha doğru
  (aksiyon log'unu şişirmemek için).

**Faz 8'e taşınırsa yapılacaklar:** gerçek texture/tilemap pipeline'ı ("sıfır
binary" kararı yeniden tartılır), diyalog bitişinin dünyaya geri dönmesi
(şu an "Kişiler"e döner), tüm mekânlar + mekânlar arası geçiş, click-to-move
ve mobil dokunmatik kontrol.

---

*Faz 3'ten sonrası sıralanmadı; öncelik değişebilir. Bir faz tamamlanınca buraya işlenir.*
