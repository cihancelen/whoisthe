import { describe, expect, it } from 'vitest';
import { CaseStore, type UnlockReport } from './CaseStore';
import { createInitialState, type BoardConnection, type BoardPin, type CaseRuntimeState, type GameAction } from './state';
import { makeCase } from './test-fixture';

function makeStore(state?: CaseRuntimeState): CaseStore {
  return new CaseStore(makeCase(), state ?? createInitialState('case-test', 0));
}

function pin(id: string, x = 0, y = 0): BoardPin {
  return { id, kind: 'evidence', refId: `ref-${id}`, x, y };
}

function conn(id: string, from: string, to: string): BoardConnection {
  return { id, fromPinId: from, toPinId: to, label: '', status: 'suspected' };
}

describe('CaseStore — kilit değerlendirme', () => {
  it('kurulumda start koşullu delil ve koşulsuz olay otomatik açılır', () => {
    const s = makeStore().getState();
    expect(s.unlockedEvidence).toEqual(['ev-coat']);
    expect(s.unlockedEvents).toEqual(['evt-arrival']);
  });

  it('delil zinciri sabitlenene dek çözülür: examine → letter → key tek aksiyonda', () => {
    const store = makeStore();
    store.apply({ type: 'evidence/examine', evidenceId: 'ev-coat' });
    const s = store.getState();
    expect(s.examinedEvidence).toEqual(['ev-coat']);
    expect(s.unlockedEvidence).toEqual(['ev-coat', 'ev-letter', 'ev-key']);
  });

  it('unlocked eventi zincirin tamamını tek raporda taşır', () => {
    const store = makeStore();
    const reports: UnlockReport[] = [];
    store.on('unlocked', (r) => reports.push(r));
    store.apply({ type: 'evidence/examine', evidenceId: 'ev-coat' });
    expect(reports).toHaveLength(1);
    expect(reports[0]!.evidence.map((e) => e.id)).toEqual(['ev-letter', 'ev-key']);
  });

  it('changed eventi uygulanan aksiyonla tetiklenir', () => {
    const store = makeStore();
    const actions: GameAction[] = [];
    store.on('changed', ({ action }) => actions.push(action));
    const a: GameAction = { type: 'evidence/examine', evidenceId: 'ev-coat' };
    store.apply(a);
    expect(actions).toEqual([a]);
  });

  it('diyalog tamamlanınca hedef tamamlanır ve kilitli olay açılır', () => {
    const store = makeStore();
    store.apply({ type: 'dialogue/complete', characterId: 'chr-butler' });
    const s = store.getState();
    expect(s.completedObjectives).toContain('obj-interrogate');
    expect(s.unlockedEvents).toContain('evt-fight');
  });

  it('sır, reveal koşulu sağlanınca otomatik açılır', () => {
    const store = makeStore();
    store.apply({ type: 'dialogue/visit', characterId: 'chr-butler', nodeId: 'n2' });
    expect(store.getState().revealedSecrets).toContain('sec-debt');
  });
});

describe('CaseStore — reducer', () => {
  it('examine tekrarında liste büyümez (idempotent)', () => {
    const store = makeStore();
    store.apply({ type: 'evidence/examine', evidenceId: 'ev-coat' });
    store.apply({ type: 'evidence/examine', evidenceId: 'ev-coat' });
    expect(store.getState().examinedEvidence).toEqual(['ev-coat']);
  });

  it('dialogue/visit aynı düğümü iki kez kaydetmez', () => {
    const store = makeStore();
    store.apply({ type: 'dialogue/visit', characterId: 'chr-butler', nodeId: 'n1' });
    store.apply({ type: 'dialogue/visit', characterId: 'chr-butler', nodeId: 'n1' });
    expect(store.getState().dialogues['chr-butler']!.visitedNodes).toEqual(['n1']);
  });

  it('aynı id ile ikinci pin eklenmez', () => {
    const store = makeStore();
    store.apply({ type: 'board/addPin', pin: pin('p1') });
    store.apply({ type: 'board/addPin', pin: pin('p1', 9, 9) });
    expect(store.getState().board.pins).toHaveLength(1);
    expect(store.getState().board.pins[0]!.x).toBe(0);
  });

  it('movePin koordinatları günceller; bilinmeyen pin sessizce yok sayılır', () => {
    const store = makeStore();
    store.apply({ type: 'board/addPin', pin: pin('p1') });
    store.apply({ type: 'board/movePin', pinId: 'p1', x: 10, y: 20 });
    store.apply({ type: 'board/movePin', pinId: 'p-yok', x: 99, y: 99 });
    expect(store.getState().board.pins[0]).toMatchObject({ x: 10, y: 20 });
  });

  it('removePin pine bağlı ipleri de koparır', () => {
    const store = makeStore();
    store.apply({ type: 'board/addPin', pin: pin('p1') });
    store.apply({ type: 'board/addPin', pin: pin('p2') });
    store.apply({ type: 'board/addPin', pin: pin('p3') });
    store.apply({ type: 'board/addConnection', connection: conn('c1', 'p1', 'p2') });
    store.apply({ type: 'board/addConnection', connection: conn('c2', 'p2', 'p3') });
    store.apply({ type: 'board/removePin', pinId: 'p1' });
    const s = store.getState();
    expect(s.board.pins.map((p) => p.id)).toEqual(['p2', 'p3']);
    expect(s.board.connections.map((c) => c.id)).toEqual(['c2']);
  });

  it('kendine bağlantı ve çift yönlü mükerrer bağlantı reddedilir', () => {
    const store = makeStore();
    store.apply({ type: 'board/addPin', pin: pin('p1') });
    store.apply({ type: 'board/addPin', pin: pin('p2') });
    store.apply({ type: 'board/addConnection', connection: conn('c1', 'p1', 'p1') });
    expect(store.getState().board.connections).toHaveLength(0);
    store.apply({ type: 'board/addConnection', connection: conn('c2', 'p1', 'p2') });
    store.apply({ type: 'board/addConnection', connection: conn('c3', 'p2', 'p1') });
    expect(store.getState().board.connections.map((c) => c.id)).toEqual(['c2']);
  });

  it('bağlantı durumu ve etiketi güncellenir', () => {
    const store = makeStore();
    store.apply({ type: 'board/addPin', pin: pin('p1') });
    store.apply({ type: 'board/addPin', pin: pin('p2') });
    store.apply({ type: 'board/addConnection', connection: conn('c1', 'p1', 'p2') });
    store.apply({ type: 'board/setConnectionStatus', connectionId: 'c1', status: 'confirmed' });
    store.apply({ type: 'board/setConnectionLabel', connectionId: 'c1', label: 'aynı gece' });
    expect(store.getState().board.connections[0]).toMatchObject({ status: 'confirmed', label: 'aynı gece' });
  });

  it('iki bağlantı hedefi (connections-at-least 2) tamamlanır', () => {
    const store = makeStore();
    store.apply({ type: 'board/addPin', pin: pin('p1') });
    store.apply({ type: 'board/addPin', pin: pin('p2') });
    store.apply({ type: 'board/addPin', pin: pin('p3') });
    store.apply({ type: 'board/addConnection', connection: conn('c1', 'p1', 'p2') });
    expect(store.getState().completedObjectives).not.toContain('obj-board');
    store.apply({ type: 'board/addConnection', connection: conn('c2', 'p2', 'p3') });
    expect(store.getState().completedObjectives).toContain('obj-board');
  });

  it('timeline yerleştirme ve kaldırma', () => {
    const store = makeStore();
    store.apply({ type: 'timeline/place', eventId: 'evt-arrival', slotIndex: 2 });
    expect(store.getState().timeline).toEqual({ 'evt-arrival': 2 });
    store.apply({ type: 'timeline/place', eventId: 'evt-arrival', slotIndex: 3 });
    expect(store.getState().timeline).toEqual({ 'evt-arrival': 3 });
    store.apply({ type: 'timeline/remove', eventId: 'evt-arrival' });
    expect(store.getState().timeline).toEqual({});
  });

  it('not ekleme, güncelleme, silme', () => {
    const store = makeStore();
    store.apply({ type: 'notebook/add', note: { id: 'n1', text: 'ilk', createdAt: 0, color: 0 } });
    store.apply({ type: 'notebook/update', noteId: 'n1', text: 'düzeltildi' });
    expect(store.getState().notes[0]!.text).toBe('düzeltildi');
    store.apply({ type: 'notebook/remove', noteId: 'n1' });
    expect(store.getState().notes).toHaveLength(0);
  });
});

describe('CaseStore — suçlama ve rütbe', () => {
  it('yanlış suçlu kaydedilir ama vaka çözülmez', () => {
    const store = makeStore();
    store.apply({ type: 'accusation/submit', culpritId: 'chr-yanlis', evidenceIds: [] });
    const s = store.getState();
    expect(s.accusation.attempts).toHaveLength(1);
    expect(s.accusation.attempts[0]!.correct).toBe(false);
    expect(s.accusation.solved).toBe(false);
    expect(s.accusation.rank).toBeUndefined();
  });

  it('ilk denemede tüm kilit delillerle doğru suçlama → S', () => {
    const store = makeStore();
    store.apply({ type: 'accusation/submit', culpritId: 'chr-butler', evidenceIds: ['ev-letter', 'ev-key'] });
    const s = store.getState();
    expect(s.accusation.solved).toBe(true);
    expect(s.accusation.rank).toBe('S');
  });

  it('bir yanlış denemeden sonra doğru suçlama → A; kilitsiz delil sayılmaz', () => {
    const store = makeStore();
    store.apply({ type: 'accusation/submit', culpritId: 'chr-yanlis', evidenceIds: [] });
    store.apply({
      type: 'accusation/submit',
      culpritId: 'chr-butler',
      evidenceIds: ['ev-letter', 'ev-key', 'ev-coat'],
    });
    expect(store.getState().accusation.rank).toBe('A');
  });

  it('çözülmüş vakada yeni suçlama yok sayılır', () => {
    const store = makeStore();
    store.apply({ type: 'accusation/submit', culpritId: 'chr-butler', evidenceIds: ['ev-letter', 'ev-key'] });
    store.apply({ type: 'accusation/submit', culpritId: 'chr-yanlis', evidenceIds: [] });
    const s = store.getState();
    expect(s.accusation.attempts).toHaveLength(1);
    expect(s.accusation.rank).toBe('S');
  });
});

describe('CaseStore — kayıt migrasyonu', () => {
  it('accusation alanı olmayan eski kayda varsayılan eklenir', () => {
    const state = createInitialState('case-test', 0);
    delete (state as Partial<CaseRuntimeState>).accusation;
    const store = new CaseStore(makeCase(), state);
    expect(store.getState().accusation).toEqual({ attempts: [], solved: false });
  });

  it('çözülmüş ama rütbesiz eski kayda rütbe hesaplanır', () => {
    const state = createInitialState('case-test', 0);
    state.accusation = {
      attempts: [{ culpritId: 'chr-butler', evidenceIds: ['ev-letter'], correct: true, at: 0 }],
      solved: true,
    };
    const store = new CaseStore(makeCase(), state);
    expect(store.getState().accusation.rank).toBe('B');
  });

  it('içerik güncellenmişse kayıttan dönerken kilitler yeniden değerlendirilir', () => {
    const state = createInitialState('case-test', 0);
    state.examinedEvidence.push('ev-coat');
    const store = new CaseStore(makeCase(), state);
    expect(store.getState().unlockedEvidence).toEqual(expect.arrayContaining(['ev-coat', 'ev-letter', 'ev-key']));
  });
});
