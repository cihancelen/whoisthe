import { describe, expect, it } from 'vitest';
import { evaluateCondition } from './conditions';
import { createInitialState, type CaseRuntimeState } from './state';

function makeState(mutate?: (s: CaseRuntimeState) => void): CaseRuntimeState {
  const s = createInitialState('case-test', 0);
  mutate?.(s);
  return s;
}

describe('evaluateCondition', () => {
  it('start her zaman doğrudur', () => {
    expect(evaluateCondition({ type: 'start' }, makeState())).toBe(true);
  });

  it('evidence-unlocked yalnızca listedeki delil için doğrudur', () => {
    const s = makeState((s) => s.unlockedEvidence.push('ev-a'));
    expect(evaluateCondition({ type: 'evidence-unlocked', evidenceId: 'ev-a' }, s)).toBe(true);
    expect(evaluateCondition({ type: 'evidence-unlocked', evidenceId: 'ev-b' }, s)).toBe(false);
  });

  it('evidence-examined incelenmiş delili arar, açılmış olması yetmez', () => {
    const s = makeState((s) => {
      s.unlockedEvidence.push('ev-a');
      s.examinedEvidence.push('ev-b');
    });
    expect(evaluateCondition({ type: 'evidence-examined', evidenceId: 'ev-a' }, s)).toBe(false);
    expect(evaluateCondition({ type: 'evidence-examined', evidenceId: 'ev-b' }, s)).toBe(true);
  });

  it('dialogue-node ziyaret edilen düğümü arar; karakter hiç konuşulmamışsa false', () => {
    const s = makeState((s) => {
      s.dialogues['chr-a'] = { visitedNodes: ['n1'], completed: false };
    });
    expect(evaluateCondition({ type: 'dialogue-node', characterId: 'chr-a', nodeId: 'n1' }, s)).toBe(true);
    expect(evaluateCondition({ type: 'dialogue-node', characterId: 'chr-a', nodeId: 'n2' }, s)).toBe(false);
    expect(evaluateCondition({ type: 'dialogue-node', characterId: 'chr-yok', nodeId: 'n1' }, s)).toBe(false);
  });

  it('dialogue-completed tamamlanma bayrağını okur; kayıt yoksa false', () => {
    const s = makeState((s) => {
      s.dialogues['chr-a'] = { visitedNodes: [], completed: true };
      s.dialogues['chr-b'] = { visitedNodes: ['n1'], completed: false };
    });
    expect(evaluateCondition({ type: 'dialogue-completed', characterId: 'chr-a' }, s)).toBe(true);
    expect(evaluateCondition({ type: 'dialogue-completed', characterId: 'chr-b' }, s)).toBe(false);
    expect(evaluateCondition({ type: 'dialogue-completed', characterId: 'chr-yok' }, s)).toBe(false);
  });

  it('objective-completed tamamlanan hedefi arar', () => {
    const s = makeState((s) => s.completedObjectives.push('obj-a'));
    expect(evaluateCondition({ type: 'objective-completed', objectiveId: 'obj-a' }, s)).toBe(true);
    expect(evaluateCondition({ type: 'objective-completed', objectiveId: 'obj-b' }, s)).toBe(false);
  });

  it('connections-at-least eşiği kapsayıcıdır (>=)', () => {
    const s = makeState((s) => {
      s.board.connections.push(
        { id: 'c1', fromPinId: 'p1', toPinId: 'p2', label: '', status: 'suspected' },
        { id: 'c2', fromPinId: 'p2', toPinId: 'p3', label: '', status: 'confirmed' },
      );
    });
    expect(evaluateCondition({ type: 'connections-at-least', count: 2 }, s)).toBe(true);
    expect(evaluateCondition({ type: 'connections-at-least', count: 3 }, s)).toBe(false);
  });

  it('all tüm alt koşulları ister; boş liste doğrudur', () => {
    const s = makeState((s) => s.unlockedEvidence.push('ev-a'));
    expect(
      evaluateCondition(
        {
          type: 'all',
          of: [
            { type: 'start' },
            { type: 'evidence-unlocked', evidenceId: 'ev-a' },
          ],
        },
        s,
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        {
          type: 'all',
          of: [
            { type: 'start' },
            { type: 'evidence-unlocked', evidenceId: 'ev-yok' },
          ],
        },
        s,
      ),
    ).toBe(false);
    expect(evaluateCondition({ type: 'all', of: [] }, s)).toBe(true);
  });

  it('any tek eşleşmeyle doğrudur; boş liste yanlıştır', () => {
    const s = makeState((s) => s.unlockedEvidence.push('ev-a'));
    expect(
      evaluateCondition(
        {
          type: 'any',
          of: [
            { type: 'evidence-unlocked', evidenceId: 'ev-yok' },
            { type: 'evidence-unlocked', evidenceId: 'ev-a' },
          ],
        },
        s,
      ),
    ).toBe(true);
    expect(evaluateCondition({ type: 'any', of: [] }, s)).toBe(false);
  });

  it('all/any iç içe geçebilir', () => {
    const s = makeState((s) => {
      s.examinedEvidence.push('ev-a');
      s.completedObjectives.push('obj-a');
    });
    const nested = {
      type: 'all' as const,
      of: [
        { type: 'objective-completed' as const, objectiveId: 'obj-a' },
        {
          type: 'any' as const,
          of: [
            { type: 'evidence-examined' as const, evidenceId: 'ev-a' },
            { type: 'connections-at-least' as const, count: 99 },
          ],
        },
      ],
    };
    expect(evaluateCondition(nested, s)).toBe(true);
  });
});
