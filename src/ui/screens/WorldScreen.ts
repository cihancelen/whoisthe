/**
 * WorldScreen — kuş bakışı dünya görünümü (Faz 8: oyunun ana sahnesi).
 * Teknik not: Dünya, case.json'daki `world.scenes` listesinden çizilir; motor
 * durumuna yalnızca mevcut aksiyonlarla dokunulur (evidence/examine, diyalog
 * ekranına geçiş). Oyuncu konumu ve aktif mekân görünüme özel geçici durumdur —
 * kayda yazılmaz; multiplayer'da state yerine presence kanalına taşınır.
 * Kapı hotspot'ları sahneler arası geçiş yapar (kısa karartma ile). Texture'lar
 * WorldAssets'ten gelir; eksikse tile başına prosedürel çizime düşülür.
 */

import { CaseScreen } from '../CaseShell';
import { el } from '../../core/dom';
import type { AppContext } from '../AppContext';
import type { ScreenParams } from '../../core/ScreenManager';
import type { WorldData, WorldSceneData, WorldHotspot } from '../../engine/types';
import { evaluateCondition } from '../../engine/conditions';
import { WorldAssets } from '../world/WorldAssets';
import { OnlineTransport } from '../../net/OnlineTransport';

const TILE = 48;
const SPEED = 5; // tile/sn
const RADIUS = 0.32; // oyuncu yarıçapı (tile)
const REACH = 1.25; // etkileşim menzili (tile)
const SOLID = '#tpw';
const FADE_SPEED = 3.5; // sahne geçiş karartması (1/sn)

/** nav hotspot'larının ekran adı → sekme etiketi eşlemesi. */
const NAV_LABEL_KEYS: Record<string, string> = {
  dashboard: 'nav.desk',
  board: 'nav.board',
  evidence: 'nav.evidence',
  timeline: 'nav.timeline',
  people: 'nav.people',
  notebook: 'nav.notebook',
};

interface HotspotView {
  spot: WorldHotspot;
  label: string;
  hue: number | null;
  initials: string;
  examined: boolean;
}

/** Çevrimiçi oyuncunun sahnedeki geçici görüntüsü (presence). */
interface Peer {
  name: string;
  hue: number;
  loc: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: number;
  moving: boolean;
  lastSeen: number;
}

const PRESENCE_INTERVAL_MS = 120;
const PEER_STALE_MS = 2500;

export class WorldScreen extends CaseScreen {
  private worldData: WorldData | null = null;
  private sceneData: WorldSceneData | null = null;
  private canvas!: HTMLCanvasElement;
  private g!: CanvasRenderingContext2D;
  private stage!: HTMLElement;
  private promptEl!: HTMLElement;
  private locationEl!: HTMLElement;
  private cols = 0;
  private rows = 0;
  private px = 0;
  private py = 0;
  private keys = new Set<string>();
  private raf = 0;
  private last = 0;
  private hotspots: HotspotView[] = [];
  private near: HotspotView | null = null;
  private disposers: Array<() => void> = [];
  private accent = '#a83232';
  private gold = '#b98a44';
  /** Tileset başına bir kez yüklenir; sahneler arası geçişte yeniden inmez. */
  private assetsCache = new Map<string, WorldAssets>();
  private assets: WorldAssets | null = null;
  /** Texture'lar hazır olunca bir kez çizilen statik sahne (dpr çözünürlüğünde). */
  private still: HTMLCanvasElement | null = null;
  private dpr = 1;
  private facing = Math.PI / 2; // güneye bakar
  private moving = false;
  private bobT = 0;
  /** 1 = tam karanlık; sahne geçişinde 1'den 0'a iner. */
  private fade = 0;
  /** Click-to-move: sıradaki tile merkezleri; klavye girişi iptal eder. */
  private path: Array<{ x: number; y: number }> = [];
  /** Yol bitince otomatik etkileşilecek hotspot (tıklanan). */
  private pendingInteract: HotspotView | null = null;
  /** Hedef işareti (çizim için). */
  private target: { x: number; y: number } | null = null;
  /** Çevrimiçi oturum: diğer oyuncular (presence kanalı). */
  private online: OnlineTransport | null = null;
  private peers = new Map<string, Peer>();
  private visiblePeerCount = -1;

  constructor(ctx: AppContext) {
    super(ctx, 'world');
  }

  override onEnter(params: ScreenParams): void {
    const { i18n } = this.ctx;
    const world = this.session.caseData.world ?? null;
    this.worldData = world;
    if (!world) {
      this.content.append(el('p', { class: 'world-empty', text: i18n.t('world.none') }));
      return;
    }

    const tokens = getComputedStyle(document.documentElement);
    this.accent = tokens.getPropertyValue('--accent').trim() || this.accent;
    this.gold = tokens.getPropertyValue('--gold').trim() || this.gold;
    this.dpr = window.devicePixelRatio || 1;

    this.canvas = el('canvas', { class: 'world-canvas' });
    const g = this.canvas.getContext('2d');
    if (!g) return;
    this.g = g;

    this.promptEl = el('div', { class: 'world-prompt', style: { display: 'none' } });
    this.stage = el('div', { class: 'world-stage' }, this.canvas, this.promptEl);
    this.locationEl = el('span', { class: 'world-location' });
    this.content.append(
      el(
        'div',
        { class: 'world-wrap' },
        this.stage,
        el(
          'div',
          { class: 'world-footer' },
          this.locationEl,
          el('span', { class: 'world-hint', text: i18n.t('world.hint') }),
        ),
      ),
    );

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key.startsWith('arrow') || key === ' ') e.preventDefault();
      if (key === 'e' || key === 'enter') {
        this.interact();
        return;
      }
      this.keys.add(key);
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.disposers.push(() => window.removeEventListener('keydown', onKeyDown));
    this.disposers.push(() => window.removeEventListener('keyup', onKeyUp));
    // Fare + dokunmatik: tıklanan yere yürü, hotspot'a tıklandıysa varınca etkileş.
    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      this.handlePointer(e);
    };
    this.canvas.addEventListener('pointerdown', onPointerDown);
    this.disposers.push(() => this.canvas.removeEventListener('pointerdown', onPointerDown));
    // Hotspot görünürlüğü koşullara bağlı — her state değişiminde tazele.
    this.disposers.push(this.session.store.on('changed', () => this.refreshHotspots()));

    // Presence: çevrimiçi oturumda diğer dedektifler sahnede görünür.
    const transport = this.session.transport;
    if (transport instanceof OnlineTransport) {
      this.online = transport;
      this.disposers.push(
        transport.onPresence((player, pos) => {
          const peer = this.peers.get(player.id);
          if (peer) {
            peer.loc = pos.loc;
            peer.targetX = pos.x;
            peer.targetY = pos.y;
            peer.facing = pos.facing;
            peer.moving = pos.moving;
            peer.lastSeen = performance.now();
            // Sahne değiştirdiyse ışınla — eski mekândan süzülmesin.
            if (peer.loc !== this.sceneData?.locationId) {
              peer.x = pos.x;
              peer.y = pos.y;
            }
          } else {
            this.peers.set(player.id, {
              name: player.name,
              hue: player.hue,
              loc: pos.loc,
              x: pos.x,
              y: pos.y,
              targetX: pos.x,
              targetY: pos.y,
              facing: pos.facing,
              moving: pos.moving,
              lastSeen: performance.now(),
            });
          }
        }),
      );
      this.disposers.push(
        transport.onPlayer((kind, player) => {
          if (kind === 'leave') this.peers.delete(player.id);
        }),
      );
      // Gönderim rAF'a değil interval'a bağlı: sekme arka plandayken de
      // (kısılmış hızda) akmaya devam eder — oyuncu haritadan silinmez.
      const presenceTimer = window.setInterval(() => this.sendPresence(), PRESENCE_INTERVAL_MS);
      this.disposers.push(() => window.clearInterval(presenceTimer));
    }

    this.switchScene(params.loc ?? world.start, undefined, true);
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  override onExit(): void {
    cancelAnimationFrame(this.raf);
    this.disposers.forEach((d) => d());
    this.disposers = [];
  }

  // --- sahne -----------------------------------------------------------------

  /** Aktif sahneyi değiştirir; entry verilmezse sahnenin spawn'ı kullanılır. */
  private switchScene(locationId: string, entry?: { x: number; y: number }, instant = false): void {
    const scene = this.worldData?.scenes.find((s) => s.locationId === locationId);
    if (!scene) {
      console.error(`[WorldScreen] Tanımsız sahne: ${locationId}`);
      return;
    }
    this.sceneData = scene;
    this.cols = scene.tiles[0]?.length ?? 0;
    this.rows = scene.tiles.length;
    const at = entry ?? scene.spawn;
    this.px = at.x + 0.5;
    this.py = at.y + 0.5;
    this.still = null;
    this.fade = instant ? 0 : 1;
    this.path = [];
    this.pendingInteract = null;
    this.target = null;

    // Boyut değişimi canvas durumunu sıfırlar — scale yeniden kurulur.
    this.canvas.width = this.cols * TILE * this.dpr;
    this.canvas.height = this.rows * TILE * this.dpr;
    this.canvas.style.aspectRatio = `${this.cols * TILE} / ${this.rows * TILE}`;
    this.g.scale(this.dpr, this.dpr);

    const locationName = this.session.caseData.locations.find((l) => l.id === scene.locationId)?.name;
    this.locationEl.textContent = locationName ? this.ctx.i18n.lt(locationName) : scene.locationId;

    const tileset = scene.tileset ?? 'base';
    const cached = this.assetsCache.get(tileset);
    if (cached) {
      this.assets = cached;
      if (cached.ready) this.buildStill();
    } else {
      const fresh = new WorldAssets();
      this.assets = fresh;
      this.assetsCache.set(tileset, fresh);
      const hues = [...new Set(this.session.caseData.characters.map((c) => c.portrait.hue))];
      void fresh.load(tileset, hues).then(() => {
        // Yükleme bitene dek sahne değişmiş olabilir — hâlâ bu tileset'teyse çiz.
        if (fresh.ready && this.assets === fresh && this.sceneData) this.buildStill();
      });
    }
    this.refreshHotspots();
  }

  // --- durum -----------------------------------------------------------------

  private refreshHotspots(): void {
    const state = this.session.store.getState();
    const { caseData } = this.session;
    const { i18n } = this.ctx;
    this.hotspots = (this.sceneData?.hotspots ?? [])
      .filter((h) => !h.requires || evaluateCondition(h.requires, state))
      .filter((h) => h.kind !== 'evidence' || state.unlockedEvidence.includes(h.refId))
      .map((h) => {
        if (h.kind === 'character') {
          const c = caseData.characters.find((ch) => ch.id === h.refId);
          return {
            spot: h,
            label: c?.name ?? h.refId,
            hue: c?.portrait.hue ?? 0,
            initials: c?.portrait.initials ?? '?',
            examined: false,
          };
        }
        if (h.kind === 'nav') {
          const labelKey = NAV_LABEL_KEYS[h.refId];
          const label = labelKey ? i18n.t(labelKey) : h.refId;
          return { spot: h, label, hue: null, initials: label.slice(0, 1).toUpperCase(), examined: false };
        }
        if (h.kind === 'door') {
          const loc = caseData.locations.find((l) => l.id === h.refId);
          return {
            spot: h,
            label: loc ? i18n.lt(loc.name) : h.refId,
            hue: null,
            initials: '',
            examined: false,
          };
        }
        const ev = caseData.evidence.find((e) => e.id === h.refId);
        return {
          spot: h,
          label: ev ? i18n.lt(ev.title) : h.refId,
          hue: null,
          initials: '',
          examined: state.examinedEvidence.includes(h.refId),
        };
      });
    this.near = null;
    this.updatePrompt();
  }

  private tileAt(tx: number, ty: number): string {
    return this.sceneData?.tiles[ty]?.[tx] ?? '#';
  }

  private blocked(x: number, y: number): boolean {
    for (const sx of [-RADIUS, RADIUS]) {
      for (const sy of [-RADIUS, RADIUS]) {
        if (SOLID.includes(this.tileAt(Math.floor(x + sx), Math.floor(y + sy)))) return true;
      }
    }
    return false;
  }

  private walkable(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < this.cols && ty < this.rows && !SOLID.includes(this.tileAt(tx, ty));
  }

  // --- click-to-move ----------------------------------------------------------

  private handlePointer(e: PointerEvent): void {
    if (this.fade > 0.2) return;
    const rect = this.canvas.getBoundingClientRect();
    const wx = ((e.clientX - rect.left) / rect.width) * this.cols;
    const wy = ((e.clientY - rect.top) / rect.height) * this.rows;

    const hit = this.hotspots.find((h) => Math.hypot(h.spot.x + 0.5 - wx, h.spot.y + 0.5 - wy) < 0.9);
    if (hit && Math.hypot(hit.spot.x + 0.5 - this.px, hit.spot.y + 0.5 - this.py) <= REACH) {
      // Zaten menzilde: dokunmak = E.
      this.near = hit;
      this.interact();
      return;
    }

    const goal = hit
      ? (tx: number, ty: number) =>
          Math.hypot(hit.spot.x + 0.5 - (tx + 0.5), hit.spot.y + 0.5 - (ty + 0.5)) <= REACH
      : (tx: number, ty: number) => tx === Math.floor(wx) && ty === Math.floor(wy);
    const path = this.findPath(goal);
    if (!path) return;
    this.path = path;
    this.pendingInteract = hit ?? null;
    const last = path[path.length - 1];
    this.target = hit ? null : (last ?? null);
  }

  /** BFS: oyuncunun tile'ından goal'ü sağlayan en yakın yürünebilir tile'a. */
  private findPath(goal: (tx: number, ty: number) => boolean): Array<{ x: number; y: number }> | null {
    const sx = Math.floor(this.px);
    const sy = Math.floor(this.py);
    if (goal(sx, sy)) return [];
    const key = (x: number, y: number) => y * this.cols + x;
    const parents = new Map<number, number>();
    parents.set(key(sx, sy), -1);
    const queue: Array<[number, number]> = [[sx, sy]];
    while (queue.length > 0) {
      const [cx, cy] = queue.shift()!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!this.walkable(nx, ny) || parents.has(key(nx, ny))) continue;
        parents.set(key(nx, ny), key(cx, cy));
        if (goal(nx, ny)) {
          const path: Array<{ x: number; y: number }> = [];
          let cursor = key(nx, ny);
          while (cursor !== key(sx, sy)) {
            path.unshift({ x: cursor % this.cols, y: Math.floor(cursor / this.cols) });
            cursor = parents.get(cursor)!;
          }
          return path;
        }
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  private interact(): void {
    const near = this.near;
    if (!near || this.fade > 0.2) return;
    if (near.spot.kind === 'character') {
      // Sorgu bitince dünyaya dönülsün (bkz. DialogueScreen `from` paramı).
      this.ctx.screens.navigate('dialogue', { characterId: near.spot.refId, from: 'world' });
      return;
    }
    if (near.spot.kind === 'nav') {
      this.ctx.screens.navigate(near.spot.refId);
      return;
    }
    if (near.spot.kind === 'door') {
      this.switchScene(near.spot.refId, near.spot.entry);
      return;
    }
    if (!near.examined) {
      this.session.dispatch({ type: 'evidence/examine', evidenceId: near.spot.refId });
    }
  }

  private sendPresence(): void {
    if (!this.online || !this.sceneData) return;
    this.online.sendPresence({
      loc: this.sceneData.locationId,
      x: this.px,
      y: this.py,
      facing: this.facing,
      moving: this.moving,
    });
  }

  // --- döngü -------------------------------------------------------------------

  private loop(t: number): void {
    const dt = Math.min((t - this.last) / 1000, 0.05);
    this.last = t;
    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt * FADE_SPEED);
    this.update(dt);
    this.draw(t / 1000);
    this.raf = requestAnimationFrame((next) => this.loop(next));
  }

  private update(dt: number): void {
    const k = this.keys;
    let dx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let dy = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }
    // Klavye girişi click-to-move yolunu iptal eder.
    if ((dx !== 0 || dy !== 0) && this.path.length > 0) {
      this.path = [];
      this.pendingInteract = null;
      this.target = null;
    }
    if (dx === 0 && dy === 0 && this.path.length > 0) {
      const wp = this.path[0]!;
      const tx = wp.x + 0.5 - this.px;
      const ty = wp.y + 0.5 - this.py;
      const dist = Math.hypot(tx, ty);
      if (dist < 0.12) {
        this.path.shift();
        if (this.path.length === 0) {
          this.target = null;
          const pending = this.pendingInteract;
          this.pendingInteract = null;
          if (pending && Math.hypot(pending.spot.x + 0.5 - this.px, pending.spot.y + 0.5 - this.py) <= REACH) {
            this.near = pending;
            this.interact();
            return;
          }
        }
      } else {
        dx = tx / dist;
        dy = ty / dist;
      }
    }
    if (dx !== 0 || dy !== 0) {
      this.facing = Math.atan2(dy, dx);
      this.moving = true;
      this.bobT += dt * 12;
    } else {
      this.moving = false;
    }
    const nx = this.px + dx * SPEED * dt;
    const ny = this.py + dy * SPEED * dt;
    if (!this.blocked(nx, this.py)) this.px = nx;
    if (!this.blocked(this.px, ny)) this.py = ny;

    // Peer'ları hedeflerine doğru yumuşat (ağ 8 Hz, ekran 60 FPS).
    for (const peer of this.peers.values()) {
      const ease = Math.min(1, dt * 12);
      peer.x += (peer.targetX - peer.x) * ease;
      peer.y += (peer.targetY - peer.y) * ease;
    }

    let best: HotspotView | null = null;
    let bestDist = REACH;
    for (const h of this.hotspots) {
      const dist = Math.hypot(h.spot.x + 0.5 - this.px, h.spot.y + 0.5 - this.py);
      if (dist < bestDist) {
        best = h;
        bestDist = dist;
      }
    }
    if (best !== this.near) {
      this.near = best;
      this.updatePrompt();
    } else if (best) {
      this.positionPrompt(best);
    }
  }

  private updatePrompt(): void {
    const { i18n } = this.ctx;
    const near = this.near;
    if (!near) {
      this.promptEl.style.display = 'none';
      return;
    }
    if (near.spot.kind === 'nav') {
      this.promptEl.textContent = `[E] ${near.label}`;
    } else if (near.spot.kind === 'door') {
      this.promptEl.textContent = `[E] → ${near.label}`;
    } else {
      const verb =
        near.spot.kind === 'character'
          ? i18n.t('world.talk')
          : near.examined
            ? i18n.t('world.examined')
            : i18n.t('world.examine');
      this.promptEl.textContent = near.examined ? `${verb} ✓ — ${near.label}` : `[E] ${verb} — ${near.label}`;
    }
    this.promptEl.style.display = 'block';
    this.positionPrompt(near);
  }

  private positionPrompt(h: HotspotView): void {
    const rect = this.canvas.getBoundingClientRect();
    const stageRect = this.stage.getBoundingClientRect();
    const sx = ((h.spot.x + 0.5) * TILE * rect.width) / (this.cols * TILE);
    const sy = ((h.spot.y - 0.15) * TILE * rect.height) / (this.rows * TILE);
    this.promptEl.style.left = `${rect.left - stageRect.left + sx}px`;
    this.promptEl.style.top = `${rect.top - stageRect.top + sy}px`;
  }

  // --- çizim -------------------------------------------------------------------

  private draw(time: number): void {
    const g = this.g;
    if (this.still) {
      g.drawImage(this.still, 0, 0, this.cols * TILE, this.rows * TILE);
    } else {
      for (let y = 0; y < this.rows; y++) {
        for (let x = 0; x < this.cols; x++) {
          this.drawTile(g, this.tileAt(x, y), x, y);
        }
      }
    }
    if (this.target) {
      const tx = (this.target.x + 0.5) * TILE;
      const ty = (this.target.y + 0.5) * TILE;
      g.strokeStyle = this.gold;
      g.globalAlpha = 0.7;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(tx, ty, 8 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
    for (const h of this.hotspots) this.drawHotspot(g, h, time);
    this.drawPeers(g);
    this.drawPlayer(g);
    this.drawVignette(g);
    if (this.fade > 0) {
      g.fillStyle = `rgba(0,0,0,${this.fade.toFixed(3)})`;
      g.fillRect(0, 0, this.cols * TILE, this.rows * TILE);
    }
  }

  /** Texture'lar hazır: statik sahneyi bir kez dpr çözünürlüğünde çiz. */
  private buildStill(): void {
    const still = document.createElement('canvas');
    still.width = this.cols * TILE * this.dpr;
    still.height = this.rows * TILE * this.dpr;
    const g = still.getContext('2d');
    if (!g || !this.assets) return;
    g.scale(this.dpr, this.dpr);

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const ch = this.tileAt(x, y);
        const px = x * TILE;
        const py = y * TILE;
        const base = ch === '#' || ch === 'w' ? ch : ch === 'r' ? 'r' : '.';
        const baseImg = this.assets.tile(base);
        if (!baseImg) {
          this.drawTile(g, ch, x, y);
          continue;
        }
        g.drawImage(baseImg, px, py, TILE, TILE);
        // Hafif damalı varyasyon — tekrar eden dokuyu kırar.
        if (base === '.' && (x + y) % 2 === 0) {
          g.fillStyle = 'rgba(0,0,0,0.05)';
          g.fillRect(px, py, TILE, TILE);
        }
        if (ch === 't' || ch === 'p') {
          const objImg = this.assets.tile(ch);
          if (objImg) g.drawImage(objImg, px, py, TILE, TILE);
          else this.drawTile(g, ch, x, y);
        }
        if (ch === 'r') this.drawRugBorder(g, x, y);
        if (ch === '#' && this.tileAt(x, y + 1) !== '#' && this.tileAt(x, y + 1) !== 'w') {
          g.fillStyle = '#2a231c';
          g.fillRect(px, py + TILE - 6, TILE, 6);
        }
      }
    }
    this.still = still;
  }

  private drawTile(g: CanvasRenderingContext2D, ch: string, tx: number, ty: number): void {
    const x = tx * TILE;
    const y = ty * TILE;

    // Zemin: iki tonlu ahşap döşeme (katı objelerin altı da zemindir).
    if (ch !== '#' && ch !== 'w') {
      g.fillStyle = (tx + ty) % 2 === 0 ? '#33291f' : '#382d22';
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(x, y + TILE - 2, TILE, 2);
      g.fillRect(x + (ty % 2 === 0 ? 12 : 30), y, 2, TILE);
    }

    switch (ch) {
      case '#':
        g.fillStyle = '#191512';
        g.fillRect(x, y, TILE, TILE);
        if (this.tileAt(tx, ty + 1) !== '#' && this.tileAt(tx, ty + 1) !== 'w') {
          g.fillStyle = '#2a231c';
          g.fillRect(x, y + TILE - 6, TILE, 6);
        }
        break;
      case 'w': {
        g.fillStyle = '#191512';
        g.fillRect(x, y, TILE, TILE);
        const glass = g.createLinearGradient(x, y, x, y + TILE);
        glass.addColorStop(0, '#46586b');
        glass.addColorStop(1, '#2b3644');
        g.fillStyle = glass;
        g.fillRect(x + 6, y + 8, TILE - 12, TILE - 16);
        g.strokeStyle = '#0f0c0a';
        g.lineWidth = 2;
        g.strokeRect(x + 6, y + 8, TILE - 12, TILE - 16);
        g.beginPath();
        g.moveTo(x + TILE / 2, y + 8);
        g.lineTo(x + TILE / 2, y + TILE - 8);
        g.stroke();
        break;
      }
      case 'r':
        g.fillStyle = '#542222';
        g.fillRect(x, y, TILE, TILE);
        g.fillStyle = 'rgba(0,0,0,0.1)';
        if ((tx + ty) % 2 === 0) g.fillRect(x, y, TILE, TILE);
        this.drawRugBorder(g, tx, ty);
        break;
      case 't':
        g.fillStyle = '#4a3624';
        g.beginPath();
        g.roundRect(x + 3, y + 3, TILE - 6, TILE - 6, 6);
        g.fill();
        g.strokeStyle = '#2c2015';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(x + 6, y + 6, TILE - 12, 4);
        break;
      case 'p':
        g.fillStyle = '#5a3a24';
        g.beginPath();
        g.moveTo(x + 14, y + 28);
        g.lineTo(x + TILE - 14, y + 28);
        g.lineTo(x + TILE - 17, y + TILE - 8);
        g.lineTo(x + 17, y + TILE - 8);
        g.closePath();
        g.fill();
        for (const [ox, oy, r] of [
          [24, 18, 9],
          [16, 22, 7],
          [32, 22, 7],
        ] as const) {
          g.fillStyle = '#2f4a2b';
          g.beginPath();
          g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          g.fill();
        }
        break;
    }
  }

  /** Halının yalnızca dış kenarına pirinç şerit çizer (komşuya bakarak). */
  private drawRugBorder(g: CanvasRenderingContext2D, tx: number, ty: number): void {
    const x = tx * TILE;
    const y = ty * TILE;
    g.fillStyle = 'rgba(185,138,68,0.55)';
    if (this.tileAt(tx, ty - 1) !== 'r') g.fillRect(x, y, TILE, 3);
    if (this.tileAt(tx, ty + 1) !== 'r') g.fillRect(x, y + TILE - 3, TILE, 3);
    if (this.tileAt(tx - 1, ty) !== 'r') g.fillRect(x, y, 3, TILE);
    if (this.tileAt(tx + 1, ty) !== 'r') g.fillRect(x + TILE - 3, y, 3, TILE);
  }

  private drawHotspot(g: CanvasRenderingContext2D, h: HotspotView, time: number): void {
    const cx = (h.spot.x + 0.5) * TILE;
    const cy = (h.spot.y + 0.5) * TILE;
    const active = h === this.near;
    const pulse = h.examined ? 0 : Math.sin(time * 3 + h.spot.x) * 2;

    if (h.spot.kind === 'character') {
      const color = `hsl(${h.hue ?? 0} 45% 55%)`;
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.ellipse(cx, cy + 12, 12, 5, 0, 0, Math.PI * 2);
      g.fill();

      const sprite = h.hue !== null ? this.assets?.actor(h.hue) : undefined;
      if (sprite) {
        g.drawImage(sprite, cx - 24, cy - 24, 48, 48);
        g.strokeStyle = active ? this.gold : color;
        g.lineWidth = active ? 3 : 1.5;
        g.globalAlpha = active ? 1 : 0.55;
        g.beginPath();
        g.arc(cx, cy, 20 + pulse, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
        return;
      }

      g.fillStyle = `hsl(${h.hue ?? 0} 30% 24%)`;
      g.beginPath();
      g.arc(cx, cy, 13, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = active ? this.gold : color;
      g.lineWidth = active ? 3 : 2;
      g.beginPath();
      g.arc(cx, cy, 16 + pulse, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#e8ddcd';
      g.font = '600 11px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(h.initials, cx, cy + 0.5);
      return;
    }

    if (h.spot.kind === 'door') {
      const img = this.assets?.tile('door');
      // Yan duvarlardaki kapılar içeri bakacak şekilde döndürülür.
      const angle = h.spot.x === 0 ? Math.PI / 2 : h.spot.x === this.cols - 1 ? -Math.PI / 2 : 0;
      g.save();
      g.translate(cx, cy);
      g.rotate(angle);
      if (img) {
        g.drawImage(img, -TILE / 2, -TILE / 2, TILE, TILE);
      } else {
        g.fillStyle = '#3c2917';
        g.fillRect(-TILE / 2 + 8, -TILE / 2 + 2, TILE - 16, TILE - 4);
        g.strokeStyle = '#221507';
        g.lineWidth = 3;
        g.strokeRect(-TILE / 2 + 8, -TILE / 2 + 2, TILE - 16, TILE - 4);
        g.fillStyle = this.gold;
        g.beginPath();
        g.arc(TILE / 2 - 16, 0, 2.5, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      if (active) {
        g.strokeStyle = this.gold;
        g.lineWidth = 2;
        g.globalAlpha = 0.9;
        g.beginPath();
        g.arc(cx, cy, 18 + pulse, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
      return;
    }

    if (h.spot.kind === 'nav') {
      // Etkileşimli mobilya işareti: pirinç plaka + baş harf
      g.fillStyle = '#241d13';
      g.beginPath();
      g.roundRect(cx - 10, cy - 10, 20, 20, 5);
      g.fill();
      g.strokeStyle = active ? '#e8ddcd' : this.gold;
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = this.gold;
      g.font = '700 11px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(h.initials, cx, cy + 0.5);
      g.strokeStyle = this.gold;
      g.globalAlpha = 0.6;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(cx, cy, 15 + pulse, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
      return;
    }

    g.globalAlpha = h.examined ? 0.45 : 1;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(cx, cy + 9, 10, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#211a12';
    g.fillRect(-8, -8, 16, 16);
    g.strokeStyle = active ? '#e8ddcd' : this.gold;
    g.lineWidth = 2;
    g.strokeRect(-8, -8, 16, 16);
    g.restore();
    if (h.examined) {
      g.strokeStyle = '#7fa76b';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(cx - 5, cy);
      g.lineTo(cx - 1, cy + 4);
      g.lineTo(cx + 6, cy - 4);
      g.stroke();
    } else {
      g.strokeStyle = this.gold;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(cx, cy, 15 + pulse, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** Aynı mekândaki çevrimiçi dedektifler — hue tonlu sprite + isim etiketi. */
  private drawPeers(g: CanvasRenderingContext2D): void {
    const now = performance.now();
    let visible = 0;
    for (const peer of this.peers.values()) {
      if (peer.loc !== this.sceneData?.locationId) continue;
      visible += 1;
      const cx = peer.x * TILE;
      const cy = peer.y * TILE;
      // Menüde/sorguda olan (presence göndermeyen) oyuncu soluklaşır.
      const stale = now - peer.lastSeen > PEER_STALE_MS;
      g.globalAlpha = stale ? 0.45 : 1;

      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.beginPath();
      g.ellipse(cx, cy + 11, 12, 5, 0, 0, Math.PI * 2);
      g.fill();

      const sprite = this.assets?.actor(peer.hue);
      if (sprite) {
        g.save();
        g.translate(cx, cy);
        g.rotate(peer.facing - Math.PI / 2);
        g.drawImage(sprite, -24, -24, 48, 48);
        g.restore();
      } else {
        g.fillStyle = `hsl(${peer.hue} 38% 38%)`;
        g.beginPath();
        g.arc(cx, cy, 12, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = `hsl(${peer.hue} 42% 18%)`;
        g.lineWidth = 2;
        g.stroke();
      }

      // İsim etiketi
      g.font = '600 10px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const w = g.measureText(peer.name).width + 12;
      g.fillStyle = 'rgba(15,12,10,0.78)';
      g.beginPath();
      g.roundRect(cx - w / 2, cy - 34, w, 15, 7);
      g.fill();
      g.fillStyle = `hsl(${peer.hue} 45% 72%)`;
      g.fillText(peer.name, cx, cy - 26);
      g.globalAlpha = 1;
    }
    if (visible !== this.visiblePeerCount) {
      this.visiblePeerCount = visible;
      this.stage.dataset.peers = String(visible);
    }
  }

  private drawPlayer(g: CanvasRenderingContext2D): void {
    const cx = this.px * TILE;
    const cy = this.py * TILE;
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath();
    g.ellipse(cx, cy + 11, 12, 5, 0, 0, Math.PI * 2);
    g.fill();

    const sprite = this.assets?.player();
    if (sprite) {
      // Sprite güneye bakar; hareket yönüne döndür, yürürken hafif salın.
      const bob = this.moving ? Math.sin(this.bobT) * 1.3 : 0;
      g.save();
      g.translate(cx, cy + bob);
      g.rotate(this.facing - Math.PI / 2);
      g.drawImage(sprite, -26, -26, 52, 52);
      g.restore();
      return;
    }
    // Palto — omuz silüeti
    g.fillStyle = '#232e3a';
    g.beginPath();
    g.arc(cx, cy, 12, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#141c24';
    g.lineWidth = 2;
    g.stroke();
    // Fötr şapka: kenar + tepe
    g.fillStyle = '#1c1712';
    g.beginPath();
    g.ellipse(cx, cy - 2, 9, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2b2219';
    g.beginPath();
    g.arc(cx, cy - 2, 5.5, 0, Math.PI * 2);
    g.fill();
    // Şapka bandı — dedektif kırmızısı
    g.strokeStyle = this.accent;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy - 2, 6.5, 0, Math.PI * 2);
    g.stroke();
  }

  private drawVignette(g: CanvasRenderingContext2D): void {
    const w = this.cols * TILE;
    const h = this.rows * TILE;
    const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }
}
