/**
 * CaseStore — tek gerçek kaynak (single source of truth).
 * Teknik not: Redux benzeri "action -> reducer -> event" akışı seçildi çünkü
 * (1) her değişiklik serileştirilebilir olduğundan save/undo/multiplayer bedavaya
 * yakın gelir, (2) UI hiçbir zaman durumu doğrudan değiştirmez, sadece action
 * yollar — ekranlar arası tutarlılık garanti olur.
 */

import type { CaseData, EvidenceData, CaseEventData, ObjectiveData, SecretData } from './types';
import { evaluateCondition } from './conditions';
import { computeRank, type Rank } from './grading';
import type { CaseRuntimeState, GameAction } from './state';

export interface UnlockReport {
  evidence: EvidenceData[];
  events: CaseEventData[];
  objectives: ObjectiveData[];
  secrets: SecretData[];
}

export interface StoreEvents {
  changed: { action: GameAction };
  unlocked: UnlockReport;
}

type StoreHandler<K extends keyof StoreEvents> = (payload: StoreEvents[K]) => void;

export class CaseStore {
  private listeners: { [K in keyof StoreEvents]: Set<StoreHandler<K>> } = {
    changed: new Set(),
    unlocked: new Set(),
  };

  constructor(
    public readonly caseData: CaseData,
    private state: CaseRuntimeState,
  ) {
    // Eski sürüm kayıtları: sonradan eklenen alanları tamamla (mikro-migrasyon).
    this.state.accusation ??= { attempts: [], solved: false };
    if (this.state.accusation.solved && !this.state.accusation.rank) {
      this.state.accusation.rank = this.gradeAccusation();
    }
    // Kayıttan dönerken içerik güncellenmiş olabilir; kilitleri yeniden değerlendir.
    this.evaluateUnlocks();
  }

  getState(): Readonly<CaseRuntimeState> {
    return this.state;
  }

  on<K extends keyof StoreEvents>(event: K, handler: StoreHandler<K>): () => void {
    this.listeners[event].add(handler);
    return () => this.listeners[event].delete(handler);
  }

  /**
   * Aksiyonu uygular. Transport katmanı tarafından çağrılır — UI doğrudan
   * çağırmaz (bkz. GameSession.dispatch).
   */
  apply(action: GameAction): void {
    this.reduce(action);
    this.state.updatedAt = Date.now();
    const report = this.evaluateUnlocks();
    this.listeners.changed.forEach((h) => h({ action }));
    if (report) this.listeners.unlocked.forEach((h) => h(report));
  }

  private reduce(action: GameAction): void {
    const s = this.state;
    switch (action.type) {
      case 'evidence/examine':
        pushUnique(s.examinedEvidence, action.evidenceId);
        break;
      case 'evidence/unlock':
        pushUnique(s.unlockedEvidence, action.evidenceId);
        break;
      case 'secret/reveal':
        pushUnique(s.revealedSecrets, action.secretId);
        break;
      case 'board/addPin':
        if (!s.board.pins.some((p) => p.id === action.pin.id)) s.board.pins.push(action.pin);
        break;
      case 'board/movePin': {
        const pin = s.board.pins.find((p) => p.id === action.pinId);
        if (pin) {
          pin.x = action.x;
          pin.y = action.y;
        }
        break;
      }
      case 'board/removePin':
        s.board.pins = s.board.pins.filter((p) => p.id !== action.pinId);
        s.board.connections = s.board.connections.filter(
          (c) => c.fromPinId !== action.pinId && c.toPinId !== action.pinId,
        );
        break;
      case 'board/setView':
        s.board.view = action.view;
        break;
      case 'board/addConnection': {
        const { fromPinId, toPinId } = action.connection;
        const exists = s.board.connections.some(
          (c) =>
            (c.fromPinId === fromPinId && c.toPinId === toPinId) ||
            (c.fromPinId === toPinId && c.toPinId === fromPinId),
        );
        if (!exists && fromPinId !== toPinId) s.board.connections.push(action.connection);
        break;
      }
      case 'board/setConnectionStatus': {
        const conn = s.board.connections.find((c) => c.id === action.connectionId);
        if (conn) conn.status = action.status;
        break;
      }
      case 'board/setConnectionLabel': {
        const conn = s.board.connections.find((c) => c.id === action.connectionId);
        if (conn) conn.label = action.label;
        break;
      }
      case 'board/removeConnection':
        s.board.connections = s.board.connections.filter((c) => c.id !== action.connectionId);
        break;
      case 'timeline/place':
        s.timeline[action.eventId] = action.slotIndex;
        break;
      case 'timeline/remove':
        delete s.timeline[action.eventId];
        break;
      case 'notebook/add':
        s.notes.push(action.note);
        break;
      case 'notebook/update': {
        const note = s.notes.find((n) => n.id === action.noteId);
        if (note) note.text = action.text;
        break;
      }
      case 'notebook/remove':
        s.notes = s.notes.filter((n) => n.id !== action.noteId);
        break;
      case 'dialogue/visit': {
        const progress = (s.dialogues[action.characterId] ??= { visitedNodes: [], completed: false });
        pushUnique(progress.visitedNodes, action.nodeId);
        break;
      }
      case 'dialogue/complete': {
        const progress = (s.dialogues[action.characterId] ??= { visitedNodes: [], completed: false });
        progress.completed = true;
        break;
      }
      case 'accusation/submit': {
        if (s.accusation.solved) break;
        const correct = action.culpritId === this.caseData.solution.culpritId;
        s.accusation.attempts.push({
          culpritId: action.culpritId,
          evidenceIds: [...action.evidenceIds],
          correct,
          at: Date.now(),
        });
        if (correct) {
          s.accusation.solved = true;
          s.accusation.rank = this.gradeAccusation();
        }
        break;
      }
    }
  }

  /** Kabul edilen iddianameden rütbe hesaplar (kilit delil isabeti + yanlış denemeler). */
  private gradeAccusation(): Rank {
    const attempts = this.state.accusation.attempts;
    const winning = attempts.find((a) => a.correct);
    const keyIds = this.caseData.solution.keyEvidenceIds;
    return computeRank({
      keyHits: winning ? winning.evidenceIds.filter((id) => keyIds.includes(id)).length : 0,
      keyTotal: keyIds.length,
      failedAttempts: attempts.filter((a) => !a.correct).length,
    });
  }

  /**
   * Kilit değerlendirme: her aksiyondan sonra koşulu sağlanan delil/olay/
   * hedef/sırlar otomatik açılır. İçerik JSON'u motoru yönetir, tersi değil.
   */
  private evaluateUnlocks(): UnlockReport | null {
    const s = this.state;
    const report: UnlockReport = { evidence: [], events: [], objectives: [], secrets: [] };

    for (const ev of this.caseData.evidence) {
      if (!s.unlockedEvidence.includes(ev.id) && evaluateCondition(ev.unlockCondition, s)) {
        s.unlockedEvidence.push(ev.id);
        report.evidence.push(ev);
      }
    }
    for (const event of this.caseData.events) {
      const condition = event.unlockCondition ?? { type: 'start' as const };
      if (!s.unlockedEvents.includes(event.id) && evaluateCondition(condition, s)) {
        s.unlockedEvents.push(event.id);
        report.events.push(event);
      }
    }
    for (const character of this.caseData.characters) {
      for (const secret of character.secrets) {
        if (
          secret.revealCondition &&
          !s.revealedSecrets.includes(secret.id) &&
          evaluateCondition(secret.revealCondition, s)
        ) {
          s.revealedSecrets.push(secret.id);
          report.secrets.push(secret);
        }
      }
    }
    for (const objective of this.caseData.objectives) {
      if (
        objective.completeCondition &&
        !s.completedObjectives.includes(objective.id) &&
        evaluateCondition(objective.completeCondition, s)
      ) {
        s.completedObjectives.push(objective.id);
        report.objectives.push(objective);
      }
    }

    const any =
      report.evidence.length + report.events.length + report.objectives.length + report.secrets.length > 0;
    // Yeni açılan bir öğe başka kilitleri de açabilir — sabitlenene dek yinele.
    if (any) {
      const nested = this.evaluateUnlocks();
      if (nested) {
        report.evidence.push(...nested.evidence);
        report.events.push(...nested.events);
        report.objectives.push(...nested.objectives);
        report.secrets.push(...nested.secrets);
      }
    }
    return any ? report : null;
  }
}

function pushUnique(list: string[], value: string): void {
  if (!list.includes(value)) list.push(value);
}
