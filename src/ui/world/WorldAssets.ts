/**
 * WorldAssets — dünya görünümünün texture katmanı (Faz 8, adım 2).
 * Teknik not: Texture'lar SVG dosyalarıdır (public/assets/world/<set>/) —
 * feTurbulence ile ahşap/kumaş dokusu taşırlar ama metin tabanlı kalırlar;
 * "binarysiz depo" özelliği korunur. Tarayıcı SVG'yi Image olarak rasterize
 * eder, WorldScreen tek seferlik offscreen sahneye çizer. Herhangi bir asset
 * yüklenemezse ekran prosedürel çizime düşer — oyun asset'siz de çalışır.
 * Aktör sprite'ı tek dosyadır; __H__ yer tutucusu karakter hue değeriyle
 * değiştirilip blob URL'den yüklenir (portre hue'su = sahne kimliği).
 */

const BASE_URL = 'assets/world/';

/** Tile karakteri → dosya adı. Zemin her katı olmayan tile'ın altına çizilir. */
const TILE_FILES: Record<string, string> = {
  '.': 'floor',
  r: 'rug',
  '#': 'wall',
  w: 'window',
  t: 'table',
  p: 'plant',
  /** Tile değil: door hotspot'ları bu görselle çizilir. */
  door: 'door',
};

export class WorldAssets {
  private tiles = new Map<string, HTMLImageElement>();
  private actors = new Map<number, HTMLImageElement>();
  private actorSvg: string | null = null;
  private actorsPending = new Set<number>();
  private playerImg: HTMLImageElement | null = null;
  ready = false;

  /** Tüm asset'leri dener; tek tek başarısızlık sessizce fallback'e düşer. */
  async load(tileset: string, hues: number[]): Promise<void> {
    const base = `${BASE_URL}${tileset}/`;
    const jobs: Promise<void>[] = [];

    for (const [ch, name] of Object.entries(TILE_FILES)) {
      jobs.push(
        loadImage(`${base}${name}.svg`)
          .then((img) => void this.tiles.set(ch, img))
          .catch(() => undefined),
      );
    }
    jobs.push(
      loadImage(`${base}player.svg`)
        .then((img) => void (this.playerImg = img))
        .catch(() => undefined),
    );
    jobs.push(
      fetch(`${base}actor.svg`)
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
        .then((svg) => {
          this.actorSvg = svg;
          // Bilinen hue'ları (vaka karakterleri) önceden ısıt.
          return Promise.all([...new Set(hues)].map((hue) => this.buildActor(hue)));
        })
        .then(() => undefined)
        .catch(() => undefined),
    );

    await Promise.all(jobs);
    this.ready = this.tiles.size > 0;
  }

  tile(ch: string): HTMLImageElement | undefined {
    return this.tiles.get(ch);
  }

  player(): HTMLImageElement | null {
    return this.playerImg;
  }

  /**
   * Hue'ya boyalı aktör sprite'ı. Önceden üretilmemiş bir hue istenirse
   * (ör. sonradan katılan oyuncu) arka planda üretilir — hazır olana dek
   * çağıran prosedürel çizime düşer, birkaç kare sonra sprite belirir.
   */
  actor(hue: number): HTMLImageElement | undefined {
    const cached = this.actors.get(hue);
    if (!cached) void this.buildActor(hue);
    return cached;
  }

  private buildActor(hue: number): Promise<void> {
    if (!this.actorSvg || this.actors.has(hue) || this.actorsPending.has(hue)) return Promise.resolve();
    this.actorsPending.add(hue);
    return loadImage(svgToUrl(this.actorSvg.replaceAll('__H__', String(hue))))
      .then((img) => void this.actors.set(hue, img))
      .catch(() => undefined)
      .then(() => void this.actorsPending.delete(hue));
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Asset yüklenemedi: ${src}`));
    img.src = src;
  });
}

function svgToUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
