/**
 * Bildirimsel koşul değerlendirici.
 * Teknik not: İçerik tasarımcısı JSON'da "bu delil, şu diyalog düğümü
 * ziyaret edilince açılır" diyebilir; motor bunu tek noktadan değerlendirir.
 * Yeni koşul türleri buraya eklenir, içerik formatı geriye dönük uyumlu kalır.
 */

import type { Condition } from './types';
import type { CaseRuntimeState } from './state';

export function evaluateCondition(condition: Condition, state: CaseRuntimeState): boolean {
  switch (condition.type) {
    case 'start':
      return true;
    case 'evidence-unlocked':
      return state.unlockedEvidence.includes(condition.evidenceId);
    case 'evidence-examined':
      return state.examinedEvidence.includes(condition.evidenceId);
    case 'dialogue-node':
      return state.dialogues[condition.characterId]?.visitedNodes.includes(condition.nodeId) ?? false;
    case 'dialogue-completed':
      return state.dialogues[condition.characterId]?.completed ?? false;
    case 'objective-completed':
      return state.completedObjectives.includes(condition.objectiveId);
    case 'connections-at-least':
      return state.board.connections.length >= condition.count;
    case 'all':
      return condition.of.every((c) => evaluateCondition(c, state));
    case 'any':
      return condition.of.some((c) => evaluateCondition(c, state));
  }
}
