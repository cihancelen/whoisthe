/**
 * Test fixture — birim testlerin paylaştığı minimal vaka.
 * Delil zinciri bilerek üç halkalı: ev-coat (start) → ev-letter
 * (ev-coat incelenince) → ev-key (ev-letter açılınca). Böylece
 * evaluateUnlocks'un sabitlenene dek yinelediği doğrulanabilir.
 */

import type { CaseData, PortraitData } from './types';

const portrait: PortraitData = { initials: 'XX', hue: 0 };

export function makeCase(overrides?: Partial<CaseData>): CaseData {
  return {
    id: 'case-test',
    meta: {
      title: 'Test Vakası',
      synopsis: 'Birim test kurgusu',
      difficulty: 1,
      estimatedMinutes: 10,
    },
    victim: {
      id: 'vic-1',
      name: 'Kurban',
      causeOfDeath: 'Bilinmiyor',
      timeOfDeath: '21:00',
      foundAt: 'loc-hall',
      description: '-',
      portrait,
    },
    characters: [
      {
        id: 'chr-butler',
        name: 'Uşak',
        role: 'suspect',
        bio: '-',
        portrait,
        relationships: [],
        statements: [],
        secrets: [
          {
            id: 'sec-debt',
            text: 'Kumar borcu',
            revealCondition: { type: 'dialogue-node', characterId: 'chr-butler', nodeId: 'n2' },
          },
        ],
        dialogueId: 'dlg-butler',
      },
    ],
    evidence: [
      {
        id: 'ev-coat',
        title: 'Palto',
        description: '-',
        type: 'physical',
        unlockCondition: { type: 'start' },
        linkedEvidence: [],
      },
      {
        id: 'ev-letter',
        title: 'Mektup',
        description: '-',
        type: 'document',
        unlockCondition: { type: 'evidence-examined', evidenceId: 'ev-coat' },
        linkedEvidence: [],
      },
      {
        id: 'ev-key',
        title: 'Anahtar',
        description: '-',
        type: 'physical',
        unlockCondition: { type: 'evidence-unlocked', evidenceId: 'ev-letter' },
        linkedEvidence: [],
      },
    ],
    locations: [
      {
        id: 'loc-hall',
        name: 'Salon',
        description: '-',
        mapPosition: { x: 50, y: 50 },
      },
    ],
    events: [
      {
        id: 'evt-arrival',
        time: '20:00',
        title: 'Varış',
        description: '-',
        participants: [],
      },
      {
        id: 'evt-fight',
        time: '20:30',
        title: 'Kavga',
        description: '-',
        participants: ['chr-butler'],
        unlockCondition: { type: 'dialogue-completed', characterId: 'chr-butler' },
      },
    ],
    objectives: [
      {
        id: 'obj-interrogate',
        title: 'Uşağı sorgula',
        description: '-',
        completeCondition: { type: 'dialogue-completed', characterId: 'chr-butler' },
      },
      {
        id: 'obj-board',
        title: 'Panoda bağlantı kur',
        description: '-',
        completeCondition: { type: 'connections-at-least', count: 2 },
      },
    ],
    timeline: { start: '20:00', end: '22:00', slotMinutes: 30 },
    solution: {
      culpritId: 'chr-butler',
      keyEvidenceIds: ['ev-letter', 'ev-key'],
      explanation: '-',
    },
    ...overrides,
  };
}
