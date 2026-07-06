# Case Files — Mimari Notları

Bu belge, her ana kararın **neden** böyle verildiğini kaydeder. Sprint'ler ilerledikçe güncellenir.

## 1. Neden web-native TypeScript (Godot değil)?

Prototip hedefi hız ve doğrulanabilirlikti. Case Files bir UI oyunu — pano, belgeler,
sürükle-bırak, diyalog. Bu tür için DOM/CSS, oyun motoru sahne grafiğinden daha doğal bir
araçtır. Kritik olan şudur: **tüm oyun içeriği ve kuralları JSON + saf TypeScript motorunda
yaşar; görsel katman değiştirilebilir.** Steam'e Electron/Tauri, mobile Capacitor ile
sarılır; ileride Godot'a geçilirse `engine/` ve `public/cases/` aynen taşınır.

## 2. Composition Root + DI (singleton yok)

Bütün nesneler `main.ts` içinde bir kez kurulur ve constructor'dan aşağı verilir
(`AppContext`). Hiçbir modül global duruma uzanmaz. Sonuç: her sistem tek başına test
edilebilir; platform kabuğu değişince yalnızca kökteki kurulum değişir.

## 3. Action → Reducer → Event (multiplayer'ın görünmez temeli)

Oyun durumunu değiştiren her şey serileştirilebilir bir `GameAction`'dır
(`engine/state.ts`). UI hiçbir zaman store'a yazmaz; aksiyon `Transport`'a gönderilir
(`net/Transport.ts`), transport onaylanan aksiyonu geri yayınlar, `CaseStore.apply()`
uygular ve `changed` event'i yayar.

- **Tek oyuncu:** `LocalTransport` aksiyonu senkron geri yansıtır.
- **Çevrimiçi (Faz 4'te geldi):** `OnlineTransport` aynı arayüzle relay'e gönderir
  (`server/relay.mjs`); sunucu oyun kuralı bilmez, aksiyonları geliş sırasıyla
  HERKESE (gönderen dahil) yayınlar → herkes aynı deterministik state'e ulaşır.
  Geç katılan, host'un başlangıç snapshot'ı + aksiyon log'unu replay eder.
  Oyun kodu tek satır değişmedi — mimari iddia doğrulandı.
- **Bonus:** Save = state snapshot; replay/undo = aksiyon log'u. Bedavaya gelir.

## 4. Data-Driven Case Engine

Vaka = `case.json` + `dialogues/*.json`. Motorda tek satır içerik yoktur. İki mekanizma:

- **Koşullar (`Condition`)** — bildirimsel kilit dili: `evidence-examined`,
  `dialogue-node`, `all/any`… Delil kilidi, hedef tamamlama, ifade görünürlüğü ve diyalog
  seçeneği gating'i hepsi aynı değerlendiriciden geçer (`conditions.ts`). Her aksiyondan
  sonra `CaseStore.evaluateUnlocks()` zinciri çözer (yeni açılan öğe başka kilitleri de
  açabilir → sabitlenene dek yinelenir).
- **Etkiler (`DialogueEffects`)** — koşulla referanslanamayan kaynaklar için doğrudan
  aksiyon üretimi. Bu, ileride AI-NPC'nin (üretilmiş düğümler) delil açabilmesinin yolu.

`CaseLibrary` yüklerken referans bütünlüğünü doğrular (kırık delil/mekân/düğüm
referansları konsola düşer) — içerik hatası oyuncuya ulaşmadan yakalanır.

## 5. Ekran yaşam döngüsü (Lazy + tek sorumluluk)

`ScreenManager` ekranları factory ile kurar; yalnızca aktif ekran DOM'da yaşar, çıkışta
yok edilir (düşük bellek, mobil dostu). Vaka içi ekranlar `CaseScreen` kabuğundan türer:
üst bar + sekme navigasyonu tek yerde. Ekranlar store'u dinler (`changed`), kendi görünümünü
tazeler; ekranlar arası doğrudan bağımlılık yoktur.

## 6. Investigation Board performansı

- Pano tek bir "world" katmanıdır; pan/zoom **CSS transform** ile yapılır (GPU compositing,
  layout tetiklemez → 60 FPS).
- Kart sürüklerken store'a dokunulmaz; DOM doğrudan güncellenir, bırakınca **tek**
  `board/movePin` aksiyonu gider (save ve gelecekteki ağ trafiği minimal kalır).
- İpler SVG quadratic path (hafif sarkma = gerçek ip hissi); görünmez kalın "hit" path
  tıklama toleransı sağlar.
- Kayıt debounce'ludur (400ms) ve `visibilitychange`'te flush edilir.

## 7. Save formatı

`localStorage`, `casefiles.<tür>.v<N>[.<caseId>]` anahtar şeması. Versiyon numarası
migrasyon kapısıdır. `SaveSystem` arayüzü depolamaya kilitli değildir — Steam bulut kaydı
veya dosya sistemi yalnızca bu sınıfı değiştirir.

## 8. Görsel dil

Design token'lar (`styles/tokens.css`) tek gerçek kaynak: is grisi yüzeyler, dedektif
kırmızısı (`--accent`), pirinç vurgu (`--gold`), serif display font (dosya/başlık hissi).
Asset stratejisi: **binarysiz depo** — portreler baş harf + hue ile prosedürel, ikonlar
inline SVG, harita JSON koordinatlarından çizilir. `image` alanları formatta hazır;
gerçek görseller geldiğinde içerik tarafından devreye girer.

Faz 8 ile dünya görünümü texture kazandı ama ilke korundu: texture'lar
`public/assets/world/<tileset>/` altında **SVG** dosyalarıdır (feTurbulence ile
ahşap/kumaş dokusu) — diff'lenebilir metin olarak kalırlar, tarayıcı Image olarak
rasterize eder, `WorldAssets` tek seferlik offscreen sahneye çizer. Herhangi bir
asset eksikse ekran prosedürel çizime düşer; oyun asset'siz de çalışır. Nihai
el yapımı art (PNG/atlas) geldiğinde yalnızca bu klasör ve `WorldAssets` değişir.

## 9. Suçlama mekaniği

Suçlama ekranı hüküm vermez; `accusation/submit` aksiyonu gönderir, doğruluğu
`CaseStore` çözüm verisiyle karşılaştırarak karara bağlar. Gerekçe: (1) hüküm mantığı
motorda kaldığı için online oturumda tüm oyuncular aynı otoriter akıştan geçer,
(2) UI hile yüzeyi oluşturmaz, (3) denemeler state'e loglanır → kayıt/istatistik bedava.
Yumuşak kapı: en az bir sorgu tamamlanmadan suçlama açılmaz (erken spam'i engeller,
içerik ekipleri isterse ileride `Condition` tabanlı kapıya taşınabilir).

**Dereceli son (`grading.ts`):** Rütbe (S/A/B/C) = kabul edilen iddianamedeki kilit
delil oranı + yanlış suçlama sayısı; eşikler tek tabloda. Rütbe suçlama anında motorda
hesaplanıp state'e yazılır — vaka listesi gibi ekranlar içerik yüklemeden kayıttan okur
ve formül ileride değişse bile eski kayıtların rütbesi tarihsel olarak korunur.

## 10. Bilinçli ertelemeler

- Dünya sahnesinde diğer oyuncuların konumu (presence kanalı — aksiyon
  log'unu şişirmemek için state dışında tutulacak)
- Kopan çevrimiçi bağlantıda yeniden bağlanma; relay deploy'u
- Sıra tabanlı local multiplayer UI (aksiyonlarda `by: playerId` alanı hazır)
- Ses/müzik, nihai el yapımı görsel assetler

## 11. Test stratejisi

İki katman: `npm test` → Vitest birim testleri motoru kapsar (koşul
değerlendirici, reducer, kilit zinciri, suçlama/rütbe, kayıt migrasyonu);
`npm run test:smoke` → `scripts/smoke.mjs` tarayıcıda uçtan uca duman testi.
Testler `src/engine/*.test.ts` olarak kodun yanında yaşar; ortak vaka kurgusu
`test-fixture.ts`. UI ekranları bilinçli olarak birim test dışıdır — davranış
motorda toplandığı için ekranlar ince kalır, smoke testi yeterli görülür.
