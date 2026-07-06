# Case Files

Modern, kooperatif polisiye dedektif oyunu platformu. Oyuncular delilleri inceler, tanıkları sorgular, zaman çizelgesi kurar ve soruşturma panosunda kırmızı iplerle teori örer.

**Sprint 1 durumu:** Çekirdek framework tamamlandı — oyun çözüm mekaniği bilerek dahil değil.

## Çalıştırma

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build (dist/)
npm run typecheck  # yalnızca tip kontrolü
npm run test:smoke # dev server açıkken uçtan uca duman testi (Chrome gerekir)
```

## Neler çalışıyor (Sprint 1)

- **Ana Menü** — Başlat / Devam Et / Vaka Seç / Arkadaşlarla Oyna / Ayarlar / Çıkış
- **Dashboard (Masa)** — vaka dosyası, kurban kartı, hedefler, harita; tüm sistemlere açılan merkez
- **Investigation Board** — pan/zoom, sürükle-bırak kartlar, kırmızı ip bağlantıları (etiketle, doğrula, sil)
- **Evidence Viewer** — kilitli/açık deliller, inceleme, bağlantılı delil zinciri, panoya sabitleme
- **Timeline** — olay kartlarını saat dilimlerine sürükle-bırak (dokunmatikte seç-yerleştir)
- **Character Screen** — profiller, ilişkiler, ifadeler, sırlar
- **Dialogue** — JSON tabanlı sorgu ağacı; koşullu seçenekler, delil açan cevaplar
- **Notebook** — serbest notlar, panoya sabitlenebilir
- **Suçlama** — katil + kilit delil seçimi, savcı hükmü, iddianame gücü skoru, deneme geçmişi
- **Dereceli son** — S/A/B/C dedektif rütbesi (kilit delil isabeti + yanlış denemeler); masada ve vaka listesinde rozet
- **Save** — her aksiyon otomatik kaydedilir; masa bıraktığın gibi geri gelir
- **Localization** — TR/EN arayüz + çok dilli içerik formatı

## Yeni vaka eklemek

Kod değişikliği gerekmez:

1. `public/cases/case-XXX/` klasörü aç
2. `case.json` yaz (kurban, karakterler, deliller, olaylar, hedefler, çözüm)
3. `dialogues/*.json` sorgu ağaçlarını ekle
4. `public/cases/manifest.json`'a bir satır ekle

Format için `case-001` (Karahan Konağı) referanstır. İçerik bütünlüğü uygulama açılırken otomatik doğrulanır (konsol uyarıları).

## Mimari

Ayrıntı ve gerekçeler için [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
src/
  core/     EventBus, SaveSystem, I18n, ScreenManager, Toast — oyun-bağımsız çekirdek
  engine/   CaseEngine: tipler, koşullar, CaseStore (action->reducer), CaseLibrary, GameSession
  net/      Transport soyutlaması — multiplayer'a hazır aksiyon akışı
  ui/       Ekranlar ve bileşenler; yalnızca session.dispatch() çağırır
  i18n/     Arayüz sözlükleri
  styles/   Design token'lar + tema (dark, premium)
public/
  cases/    Tüm oyun içeriği (JSON) — motor içerik barındırmaz
```

## Yol haritası

- **Multiplayer** — aksiyon tabanlı mimari hazır; ağ katmanı (oda/relay) sonraki sprint
- **AI destekli NPC** — DialogueNode sözleşmesini üreten herhangi bir kaynak takılabilir
- **Platformlar** — Steam (Electron/Tauri), mobil (Capacitor); veri katmanı motor-bağımsız
