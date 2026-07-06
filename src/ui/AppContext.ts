/**
 * AppContext — composition root'ta (main.ts) bir kez kurulan servis demeti.
 * Teknik not: Global singleton'lar yerine bağımlılıklar ekranlara bu obje
 * üzerinden constructor ile verilir (Dependency Injection). Test yazarken
 * veya platform değiştirirken sahte (mock) servisler takmak tek satırdır.
 */

import type { I18n } from '../core/I18n';
import type { SaveSystem } from '../core/SaveSystem';
import type { ScreenManager } from '../core/ScreenManager';
import type { ToastManager } from '../core/Toast';
import type { CaseLibrary } from '../engine/CaseLibrary';
import type { GameSession } from '../engine/GameSession';
import type { OnlineSession } from '../net/OnlineTransport';

export interface AppContext {
  readonly i18n: I18n;
  readonly save: SaveSystem;
  readonly screens: ScreenManager;
  readonly toasts: ToastManager;
  readonly library: CaseLibrary;
  session: GameSession | null;
  /** Aktif çevrimiçi oda kodu (yalnızca online oturumda). */
  roomCode: string | null;
  /** Vakayı yükler, kaydı varsa sürdürür, dünyaya/Dashboard'a geçer. */
  startCase(caseId: string, opts?: { fresh?: boolean; online?: OnlineSession }): Promise<void>;
  /** Aktif oturumu kaydedip kapatır. */
  endSession(): void;
  /** Vaka ekranları için güvenli erişim — oturum yoksa menüye düşer. */
  requireSession(): GameSession;
}
