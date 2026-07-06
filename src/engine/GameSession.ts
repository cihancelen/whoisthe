/**
 * GameSession — aktif vaka oturumu.
 * Teknik not: Store (durum), Transport (ağ) ve Save (kalıcılık) burada
 * birbirine bağlanır. Ekranlar yalnızca session.dispatch() çağırır;
 * kalıcılık ve ağ, oyun kodundan tamamen soyutlanmıştır.
 */

import type { CaseData, DialogueData } from './types';
import { CaseStore } from './CaseStore';
import type { CaseRuntimeState, GameAction } from './state';
import type { Transport } from '../net/Transport';
import type { SaveSystem } from '../core/SaveSystem';
import { SAVE } from '../core/constants';

export class GameSession {
  readonly store: CaseStore;
  private saveTimer: number | null = null;
  private disposers: Array<() => void> = [];

  constructor(
    public readonly caseData: CaseData,
    public readonly dialogues: Map<string, DialogueData>,
    initialState: CaseRuntimeState,
    private readonly transport: Transport,
    private readonly save: SaveSystem,
  ) {
    this.store = new CaseStore(caseData, initialState);
    this.disposers.push(transport.onAction((action) => this.store.apply(action)));
    this.disposers.push(this.store.on('changed', () => this.scheduleSave()));

    const flush = () => this.flushSave();
    document.addEventListener('visibilitychange', flush);
    this.disposers.push(() => document.removeEventListener('visibilitychange', flush));
  }

  get playerId(): string {
    return this.transport.localPlayer.id;
  }

  dispatch(action: GameAction): void {
    this.transport.send(action);
  }

  private scheduleSave(): void {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushSave(), SAVE.DEBOUNCE_MS);
  }

  flushSave(): void {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.save.saveCaseState(this.store.getState());
  }

  dispose(): void {
    this.flushSave();
    this.disposers.forEach((d) => d());
    this.disposers = [];
    this.transport.close?.();
  }
}
