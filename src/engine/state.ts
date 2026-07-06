import type { Rank } from './grading';

/**
 * Çalışma zamanı durumu ve action tanımları.
 * Teknik not (multiplayer hazırlığı): Oyun durumunu değiştiren HER şey
 * serileştirilebilir bir Action objesidir. Aksiyonlar bir Transport
 * katmanından geçer (bkz. net/). Bugün LocalTransport anında geri yansıtır;
 * yarın OnlineTransport aynı aksiyonları sunucuya gönderip sıralı şekilde
 * geri dağıtır. Oyun kodu hiç değişmez — deterministik state replikasyonu.
 */

export type PinKind = 'evidence' | 'character' | 'note' | 'victim';

export interface BoardPin {
  id: string;
  kind: PinKind;
  refId: string;
  x: number;
  y: number;
}

export type ConnectionStatus = 'suspected' | 'confirmed';

export interface BoardConnection {
  id: string;
  fromPinId: string;
  toPinId: string;
  label: string;
  status: ConnectionStatus;
}

export interface Note {
  id: string;
  text: string;
  createdAt: number;
  color: number;
}

export interface DialogueProgress {
  visitedNodes: string[];
  completed: boolean;
}

export interface BoardView {
  x: number;
  y: number;
  scale: number;
}

export interface AccusationAttempt {
  culpritId: string;
  evidenceIds: string[];
  correct: boolean;
  at: number;
}

export interface AccusationState {
  attempts: AccusationAttempt[];
  solved: boolean;
  /** Suçlama kabul edildiği anda motorca hesaplanır (bkz. grading.ts). */
  rank?: Rank;
}

export interface CaseRuntimeState {
  caseId: string;
  startedAt: number;
  updatedAt: number;
  unlockedEvidence: string[];
  examinedEvidence: string[];
  unlockedEvents: string[];
  revealedSecrets: string[];
  completedObjectives: string[];
  board: {
    pins: BoardPin[];
    connections: BoardConnection[];
    view: BoardView;
  };
  /** eventId -> slot index */
  timeline: Record<string, number>;
  notes: Note[];
  dialogues: Record<string, DialogueProgress>;
  accusation: AccusationState;
}

export function createInitialState(caseId: string, now: number): CaseRuntimeState {
  return {
    caseId,
    startedAt: now,
    updatedAt: now,
    unlockedEvidence: [],
    examinedEvidence: [],
    unlockedEvents: [],
    revealedSecrets: [],
    completedObjectives: [],
    board: { pins: [], connections: [], view: { x: 0, y: 0, scale: 1 } },
    timeline: {},
    notes: [],
    dialogues: {},
    accusation: { attempts: [], solved: false },
  };
}

// ---------------------------------------------------------------------------
// Actions — hepsi düz JSON; `by` alanı ileride oyuncu kimliği taşır.
// ---------------------------------------------------------------------------

interface BaseAction {
  by?: string;
}

export type GameAction = BaseAction &
  (
    | { type: 'evidence/examine'; evidenceId: string }
    | { type: 'evidence/unlock'; evidenceId: string }
    | { type: 'secret/reveal'; secretId: string }
    | { type: 'board/addPin'; pin: BoardPin }
    | { type: 'board/movePin'; pinId: string; x: number; y: number }
    | { type: 'board/removePin'; pinId: string }
    | { type: 'board/setView'; view: BoardView }
    | { type: 'board/addConnection'; connection: BoardConnection }
    | { type: 'board/setConnectionStatus'; connectionId: string; status: ConnectionStatus }
    | { type: 'board/setConnectionLabel'; connectionId: string; label: string }
    | { type: 'board/removeConnection'; connectionId: string }
    | { type: 'timeline/place'; eventId: string; slotIndex: number }
    | { type: 'timeline/remove'; eventId: string }
    | { type: 'notebook/add'; note: Note }
    | { type: 'notebook/update'; noteId: string; text: string }
    | { type: 'notebook/remove'; noteId: string }
    | { type: 'dialogue/visit'; characterId: string; nodeId: string }
    | { type: 'dialogue/complete'; characterId: string }
    | { type: 'accusation/submit'; culpritId: string; evidenceIds: string[] }
  );

let idCounter = 0;

/** Çakışmasız kimlik üretici (zaman + sayaç + rastgele ek). */
export function uid(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
