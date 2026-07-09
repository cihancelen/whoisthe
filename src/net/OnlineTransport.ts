/**
 * OnlineTransport — relay üzerinden çevrimiçi oturum (Faz 4).
 * Teknik not: LocalTransport ile aynı `Transport` sözleşmesini uygular;
 * oyun kodu farkı bilmez. send() aksiyonu sunucuya iletir, sunucu sıraya
 * koyup HERKESE (gönderen dahil) geri yayınlar — onAction yalnızca sunucu
 * yankısıyla tetiklenir, böylece tüm istemciler aynı deterministik sırayı
 * uygular. Geç katılan, host'un başlangıç snapshot'ı + log'u replay eder.
 *
 * Reconnect: beklenmeyen kopuşta üstel bekleme ile aynı kimlikle (playerId)
 * odaya geri dönülür; istemci uyguladığı aksiyon sayısını (seq) sayar,
 * sunucu yalnızca kaçırılan log dilimini gönderir — state kaybı olmaz.
 * Tüm denemeler tükenirse onClose tetiklenir (oturum kapanışı).
 */

import type { GameAction, CaseRuntimeState } from '../engine/state';
import type { PlayerInfo, Transport } from './Transport';

export interface RoomPlayer {
  id: string;
  name: string;
  hue: number;
}

/** Dünya sahnesindeki geçici konum — state'e girmez (bkz. relay notu). */
export interface PresencePos {
  loc: string;
  x: number;
  y: number;
  facing: number;
  moving: boolean;
}

export interface OnlineSession {
  transport: OnlineTransport;
  code: string;
  caseId: string;
  /** Host'un başlangıç snapshot'ı (create'te kendi state'imiz olduğu için null). */
  state: CaseRuntimeState | null;
  /** Snapshot'tan bu yana uygulanan aksiyonlar (katılırken replay edilir). */
  log: GameAction[];
  players: RoomPlayer[];
}

export type ConnectionStatus = 'reconnecting' | 'reconnected';

type ServerMsg =
  | { t: 'created'; code: string; player: RoomPlayer }
  | { t: 'joined'; code: string; player: RoomPlayer; caseId: string; state: CaseRuntimeState | null; log: GameAction[]; players: RoomPlayer[] }
  | { t: 'rejoined'; code: string; player: RoomPlayer; log: GameAction[]; seq: number }
  | { t: 'action'; action: GameAction; seq?: number }
  | { t: 'player'; kind: 'join' | 'leave'; player: RoomPlayer }
  | { t: 'presence'; player: RoomPlayer; pos: PresencePos }
  | { t: 'error'; code: string };

const RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_MS = 800;

export class OnlineTransport implements Transport {
  readonly mode = 'online' as const;
  readonly localPlayer: PlayerInfo;
  private ws: WebSocket;
  private lastSeq: number;
  private intentionalClose = false;
  private handlers = new Set<(action: GameAction) => void>();
  private playerHandlers = new Set<(kind: 'join' | 'leave', player: RoomPlayer) => void>();
  private presenceHandlers = new Set<(player: RoomPlayer, pos: PresencePos) => void>();
  private statusHandlers = new Set<(status: ConnectionStatus) => void>();
  private closeHandlers = new Set<() => void>();

  constructor(
    ws: WebSocket,
    self: RoomPlayer,
    private readonly url: string,
    private readonly code: string,
    initialSeq: number,
  ) {
    this.localPlayer = { id: self.id, name: self.name, color: self.hue };
    this.ws = ws;
    this.lastSeq = initialSeq;
    this.attach(ws);
  }

  private attach(ws: WebSocket): void {
    ws.addEventListener('message', (ev) => {
      if (ws !== this.ws) return; // eski soketten sızıntı olmasın
      const msg = parse(ev.data);
      if (!msg) return;
      if (msg.t === 'action') {
        if (typeof msg.seq === 'number') this.lastSeq = msg.seq;
        this.handlers.forEach((h) => h(msg.action));
      }
      if (msg.t === 'player') this.playerHandlers.forEach((h) => h(msg.kind, msg.player));
      if (msg.t === 'presence') this.presenceHandlers.forEach((h) => h(msg.player, msg.pos));
    });
    ws.addEventListener('close', () => {
      if (ws !== this.ws || this.intentionalClose) return;
      void this.reconnect();
    });
  }

  private async reconnect(): Promise<void> {
    this.statusHandlers.forEach((h) => h('reconnecting'));
    for (let attempt = 0; attempt < RECONNECT_ATTEMPTS; attempt++) {
      await delay(RECONNECT_BASE_MS * 2 ** attempt);
      if (this.intentionalClose) return;
      try {
        const { ws, log, seq } = await rejoin(this.url, this.code, this.localPlayer.id, this.lastSeq);
        this.ws = ws;
        this.lastSeq = seq;
        this.attach(ws);
        // Kaçırılanlar sıralı akışın parçası: normal onAction yolundan uygula.
        for (const action of log) this.handlers.forEach((h) => h(action));
        this.statusHandlers.forEach((h) => h('reconnected'));
        return;
      } catch {
        // sıradaki deneme
      }
    }
    this.closeHandlers.forEach((h) => h());
  }

  send(action: GameAction): void {
    if (this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ t: 'action', action: { ...action, by: this.localPlayer.id } }));
  }

  onAction(handler: (action: GameAction) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  /** Katılan/ayrılan oyuncu bildirimleri (toast için). */
  onPlayer(handler: (kind: 'join' | 'leave', player: RoomPlayer) => void): () => void {
    this.playerHandlers.add(handler);
    return () => this.playerHandlers.delete(handler);
  }

  /** Kendi konumunu yayınla — kısıtlanmış sıklıkta çağrılır (WorldScreen). */
  sendPresence(pos: PresencePos): void {
    if (this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ t: 'presence', pos }));
  }

  /** Diğer oyuncuların konum akışı. */
  onPresence(handler: (player: RoomPlayer, pos: PresencePos) => void): () => void {
    this.presenceHandlers.add(handler);
    return () => this.presenceHandlers.delete(handler);
  }

  /** Bağlantı durumu değişimleri (yeniden bağlanıyor / bağlandı). */
  onStatus(handler: (status: ConnectionStatus) => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  /** Bağlantı kalıcı olarak koptuğunda (denemeler tükendi). */
  onClose(handler: () => void): () => void {
    this.closeHandlers.add(handler);
    return () => this.closeHandlers.delete(handler);
  }

  close(): void {
    this.intentionalClose = true;
    this.closeHandlers.clear();
    this.ws.close();
  }

  /** Test kancası: soketi beklenmedik şekilde düşürür (reconnect tetiklenir). */
  simulateDrop(): void {
    this.ws.close();
  }
}

/** Oda kurar: kendi state'imiz sunucuya snapshot olarak gider. */
export function createRoom(
  url: string,
  opts: { caseId: string; name: string; state: CaseRuntimeState },
): Promise<OnlineSession> {
  return handshake(url, { t: 'create', caseId: opts.caseId, name: opts.name, state: opts.state });
}

/** Var olan odaya katılır: host snapshot'ı + log döner. */
export function joinRoom(url: string, opts: { code: string; name: string }): Promise<OnlineSession> {
  return handshake(url, { t: 'join', code: opts.code.toUpperCase(), name: opts.name });
}

function handshake(url: string, hello: object): Promise<OnlineSession> {
  return open(url, hello).then(({ ws, msg }) => {
    if (msg.t === 'created') {
      return {
        transport: new OnlineTransport(ws, msg.player, url, msg.code, 0),
        code: msg.code,
        caseId: '',
        state: null,
        log: [],
        players: [msg.player],
      };
    }
    if (msg.t === 'joined') {
      return {
        transport: new OnlineTransport(ws, msg.player, url, msg.code, msg.log.length),
        code: msg.code,
        caseId: msg.caseId,
        state: msg.state,
        log: msg.log,
        players: msg.players,
      };
    }
    ws.close();
    throw new Error('bad-response');
  });
}

function rejoin(
  url: string,
  code: string,
  playerId: string,
  since: number,
): Promise<{ ws: WebSocket; log: GameAction[]; seq: number }> {
  return open(url, { t: 'rejoin', code, playerId, since }).then(({ ws, msg }) => {
    if (msg.t !== 'rejoined') {
      ws.close();
      throw new Error('bad-response');
    }
    return { ws, log: msg.log, seq: msg.seq };
  });
}

/** Soketi açar, ilk mesajı gönderir, sunucunun ilk cevabını bekler. */
function open(url: string, hello: object): Promise<{ ws: WebSocket; msg: ServerMsg }> {
  return new Promise((resolve, reject) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      reject(new Error('connect-failed'));
      return;
    }
    const timeout = window.setTimeout(() => {
      ws.close();
      reject(new Error('connect-timeout'));
    }, 8000);

    ws.addEventListener('open', () => ws.send(JSON.stringify(hello)));
    ws.addEventListener('error', () => {
      window.clearTimeout(timeout);
      reject(new Error('connect-failed'));
    });
    ws.addEventListener(
      'message',
      (ev) => {
        window.clearTimeout(timeout);
        const msg = parse(ev.data);
        if (!msg) {
          ws.close();
          reject(new Error('bad-response'));
          return;
        }
        if (msg.t === 'error') {
          ws.close();
          reject(new Error(msg.code));
          return;
        }
        resolve({ ws, msg });
      },
      { once: true },
    );
  });
}

function parse(raw: unknown): ServerMsg | null {
  try {
    return JSON.parse(String(raw)) as ServerMsg;
  } catch {
    return null;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}
