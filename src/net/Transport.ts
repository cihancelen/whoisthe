/**
 * Ağ soyutlaması — multiplayer altyapısı.
 * Teknik not: UI hiçbir zaman store'a doğrudan yazmaz; aksiyonlar Transport
 * üzerinden akar. LocalTransport aksiyonu anında geri yansıtır (tek oyunculu
 * ve aynı-cihaz co-op). İleride OnlineTransport aynı arayüzü uygular:
 * send() sunucuya iletir, sunucu sıralı aksiyon akışını tüm istemcilere
 * dağıtır ve herkes aynı deterministik state'e ulaşır (authoritative relay).
 */

import type { GameAction } from '../engine/state';

export interface PlayerInfo {
  id: string;
  name: string;
  color: number;
}

export interface Transport {
  readonly mode: 'local' | 'online';
  readonly localPlayer: PlayerInfo;
  /** Aksiyonu oturuma yayınla. Uygulanma garantisi onAction ile gelir. */
  send(action: GameAction): void;
  /** Sıralı, otoriter aksiyon akışı. Store yalnızca burayı dinler. */
  onAction(handler: (action: GameAction) => void): () => void;
  /** Varsa bağlantıyı kapatır (oturum sonu). */
  close?(): void;
}

export class LocalTransport implements Transport {
  readonly mode = 'local' as const;
  private handlers = new Set<(action: GameAction) => void>();

  constructor(public readonly localPlayer: PlayerInfo) {}

  send(action: GameAction): void {
    const stamped: GameAction = { ...action, by: action.by ?? this.localPlayer.id };
    this.handlers.forEach((h) => h(stamped));
  }

  onAction(handler: (action: GameAction) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
}
