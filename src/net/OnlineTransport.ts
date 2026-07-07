/**
 * OnlineTransport — relay üzerinden çevrimiçi oturum (Faz 4).
 * Teknik not: LocalTransport ile aynı `Transport` sözleşmesini uygular;
 * oyun kodu farkı bilmez. send() aksiyonu sunucuya iletir, sunucu sıraya
 * koyup HERKESE (gönderen dahil) geri yayınlar — onAction yalnızca sunucu
 * yankısıyla tetiklenir, böylece tüm istemciler aynı deterministik sırayı
 * uygular. Geç katılan, host'un başlangıç snapshot'ı + log'u replay eder.
 */

import type { GameAction, CaseRuntimeState } from '../engine/state';
import type { PlayerInfo, Transport } from './Transport';

export interface RoomPlayer {
  id: string;
  name: string;
  hue: number;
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

/** Dünya sahnesindeki geçici konum — state'e girmez (bkz. relay notu). */
export interface PresencePos {
  loc: string;
  x: number;
  y: number;
  facing: number;
  moving: boolean;
}

type ServerMsg =
  | { t: 'created'; code: string; player: RoomPlayer }
  | { t: 'joined'; code: string; player: RoomPlayer; caseId: string; state: CaseRuntimeState | null; log: GameAction[]; players: RoomPlayer[] }
  | { t: 'action'; action: GameAction }
  | { t: 'player'; kind: 'join' | 'leave'; player: RoomPlayer }
  | { t: 'presence'; player: RoomPlayer; pos: PresencePos }
  | { t: 'error'; code: string };

export class OnlineTransport implements Transport {
  readonly mode = 'online' as const;
  readonly localPlayer: PlayerInfo;
  private handlers = new Set<(action: GameAction) => void>();
  private playerHandlers = new Set<(kind: 'join' | 'leave', player: RoomPlayer) => void>();
  private presenceHandlers = new Set<(player: RoomPlayer, pos: PresencePos) => void>();
  private closeHandlers = new Set<() => void>();

  constructor(
    private readonly ws: WebSocket,
    self: RoomPlayer,
  ) {
    this.localPlayer = { id: self.id, name: self.name, color: self.hue };
    ws.addEventListener('message', (ev) => {
      const msg = parse(ev.data);
      if (!msg) return;
      if (msg.t === 'action') this.handlers.forEach((h) => h(msg.action));
      if (msg.t === 'player') this.playerHandlers.forEach((h) => h(msg.kind, msg.player));
      if (msg.t === 'presence') this.presenceHandlers.forEach((h) => h(msg.player, msg.pos));
    });
    ws.addEventListener('close', () => this.closeHandlers.forEach((h) => h()));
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

  /** Bağlantı koptuğunda (sunucu düştü vb.). */
  onClose(handler: () => void): () => void {
    this.closeHandlers.add(handler);
    return () => this.closeHandlers.delete(handler);
  }

  close(): void {
    this.closeHandlers.clear();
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
        if (msg.t === 'created') {
          resolve({
            transport: new OnlineTransport(ws, msg.player),
            code: msg.code,
            caseId: '',
            state: null,
            log: [],
            players: [msg.player],
          });
          return;
        }
        if (msg.t === 'joined') {
          resolve({
            transport: new OnlineTransport(ws, msg.player),
            code: msg.code,
            caseId: msg.caseId,
            state: msg.state,
            log: msg.log,
            players: msg.players,
          });
          return;
        }
        ws.close();
        reject(new Error('bad-response'));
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
