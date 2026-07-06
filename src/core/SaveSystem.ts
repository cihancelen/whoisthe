/**
 * SaveSystem — versiyonlu localStorage kalıcılığı.
 * Teknik not: Kayıt anahtarları `casefiles.<tür>.v<N>` şemasıyla versiyonlanır;
 * ileride format değişirse migrasyon tek noktadan yapılır. Depolama arayüzü
 * localStorage'a kilitli değildir — Steam/mobil sarmalayıcıda dosya sistemi
 * ya da bulut kaydına geçmek yalnızca bu sınıfı değiştirir.
 */

import { APP } from './constants';
import type { CaseRuntimeState } from '../engine/state';

export interface GlobalSaveData {
  locale: string;
  lastCaseId: string | null;
  /** Multiplayer'da kullanılan görünen ad. */
  playerName?: string;
}

const DEFAULT_GLOBALS: GlobalSaveData = {
  locale: 'tr',
  lastCaseId: null,
};

export class SaveSystem {
  private key(kind: string, suffix = ''): string {
    return `${APP.SAVE_NAMESPACE}.${kind}.v${APP.SAVE_VERSION}${suffix ? `.${suffix}` : ''}`;
  }

  // --- Global (ayarlar, son vaka) ---

  loadGlobals(): GlobalSaveData {
    const raw = this.read(this.key('global'));
    return raw ? { ...DEFAULT_GLOBALS, ...raw } : { ...DEFAULT_GLOBALS };
  }

  saveGlobals(data: GlobalSaveData): void {
    this.write(this.key('global'), data);
  }

  // --- Vaka bazlı ilerleme ---

  loadCaseState(caseId: string): CaseRuntimeState | null {
    return this.read(this.key('case', caseId)) as CaseRuntimeState | null;
  }

  saveCaseState(state: CaseRuntimeState): void {
    this.write(this.key('case', state.caseId), state);
  }

  hasCaseSave(caseId: string): boolean {
    return localStorage.getItem(this.key('case', caseId)) !== null;
  }

  deleteCaseState(caseId: string): void {
    localStorage.removeItem(this.key('case', caseId));
  }

  deleteAll(): void {
    const prefix = `${APP.SAVE_NAMESPACE}.`;
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) localStorage.removeItem(key);
    }
  }

  // --- Alt seviye ---

  private read(key: string): Record<string, unknown> | null {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch (err) {
      console.warn(`[SaveSystem] Bozuk kayıt yok sayıldı: ${key}`, err);
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error(`[SaveSystem] Kayıt yazılamadı: ${key}`, err);
    }
  }
}
