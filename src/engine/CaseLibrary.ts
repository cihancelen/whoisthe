/**
 * CaseLibrary — vaka manifesti, yükleme ve bütünlük doğrulaması.
 * Teknik not: Vakalar public/cases altından çalışma zamanında fetch edilir;
 * yeni vaka eklemek = klasör + manifest satırı. Doğrulama, içerik hatalarını
 * (kırık delil referansı vb.) oyuncu görmeden önce konsolda yakalar.
 */

import { CASES } from '../core/constants';
import type { CaseData, CaseSummary, DialogueData } from './types';

export interface LoadedCase {
  data: CaseData;
  dialogues: Map<string, DialogueData>;
}

export class CaseLibrary {
  private manifest: CaseSummary[] | null = null;
  private cache = new Map<string, LoadedCase>();

  async listCases(): Promise<CaseSummary[]> {
    if (!this.manifest) {
      this.manifest = await fetchJson<CaseSummary[]>(CASES.MANIFEST_URL);
    }
    return this.manifest;
  }

  async loadCase(caseId: string): Promise<LoadedCase> {
    const cached = this.cache.get(caseId);
    if (cached) return cached;

    const summaries = await this.listCases();
    const summary = summaries.find((c) => c.id === caseId);
    if (!summary) throw new Error(`Vaka manifestte yok: ${caseId}`);

    const base = `${CASES.BASE_URL}${summary.path}`;
    const data = await fetchJson<CaseData>(`${base}/case.json`);

    const dialogueIds = data.characters
      .map((c) => c.dialogueId)
      .filter((id): id is string => Boolean(id));
    const dialogues = new Map<string, DialogueData>();
    await Promise.all(
      dialogueIds.map(async (id) => {
        dialogues.set(id, await fetchJson<DialogueData>(`${base}/dialogues/${id}.json`));
      }),
    );

    validateCase(data, dialogues);
    const loaded: LoadedCase = { data, dialogues };
    this.cache.set(caseId, loaded);
    return loaded;
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Yüklenemedi (${response.status}): ${url}`);
  return (await response.json()) as T;
}

/** İçerik bütünlüğü kontrolleri — kırık referanslar erken yakalanır. */
function validateCase(data: CaseData, dialogues: Map<string, DialogueData>): void {
  const warn = (msg: string) => console.warn(`[CaseLibrary] ${data.id}: ${msg}`);
  const evidenceIds = new Set(data.evidence.map((e) => e.id));
  const characterIds = new Set(data.characters.map((c) => c.id));
  const locationIds = new Set(data.locations.map((l) => l.id));

  for (const ev of data.evidence) {
    for (const link of ev.linkedEvidence) {
      if (!evidenceIds.has(link)) warn(`Delil ${ev.id} olmayan delile bağlı: ${link}`);
    }
    if (ev.foundAt && !locationIds.has(ev.foundAt)) warn(`Delil ${ev.id} olmayan mekânda: ${ev.foundAt}`);
  }
  for (const character of data.characters) {
    for (const rel of character.relationships) {
      if (!characterIds.has(rel.characterId) && rel.characterId !== data.victim.id) {
        warn(`Karakter ${character.id} olmayan kişiyle ilişkili: ${rel.characterId}`);
      }
    }
    if (character.dialogueId && !dialogues.has(character.dialogueId)) {
      warn(`Karakter ${character.id} diyaloğu eksik: ${character.dialogueId}`);
    }
  }
  for (const event of data.events) {
    if (event.locationId && !locationIds.has(event.locationId)) {
      warn(`Olay ${event.id} olmayan mekânda: ${event.locationId}`);
    }
  }
  for (const dialogue of dialogues.values()) {
    const nodeIds = new Set(dialogue.nodes.map((n) => n.id));
    if (!nodeIds.has(dialogue.start)) warn(`Diyalog ${dialogue.characterId} başlangıç düğümü eksik`);
    for (const node of dialogue.nodes) {
      for (const choice of node.choices) {
        if (choice.next && !nodeIds.has(choice.next)) {
          warn(`Diyalog ${dialogue.characterId}/${node.id} kırık geçiş: ${choice.next}`);
        }
      }
      for (const evId of node.effects?.unlockEvidence ?? []) {
        if (!evidenceIds.has(evId)) warn(`Diyalog ${dialogue.characterId}/${node.id} olmayan delil açıyor: ${evId}`);
      }
    }
  }
  if (!characterIds.has(data.solution.culpritId)) warn(`Çözümdeki fail tanımsız: ${data.solution.culpritId}`);

  if (data.world) {
    const w = data.world;
    const sceneIds = new Set(w.scenes.map((s) => s.locationId));
    if (!sceneIds.has(w.start)) warn(`World başlangıç sahnesi tanımsız: ${w.start}`);
    const navScreens = new Set(['dashboard', 'board', 'evidence', 'timeline', 'people', 'notebook', 'accuse']);
    for (const scene of w.scenes) {
      const cols = scene.tiles[0]?.length ?? 0;
      if (!locationIds.has(scene.locationId)) warn(`World sahnesi olmayan mekânda: ${scene.locationId}`);
      for (const [i, row] of scene.tiles.entries()) {
        if (row.length !== cols) warn(`World ${scene.locationId} tile satırı ${i} eşit uzunlukta değil`);
      }
      for (const spot of scene.hotspots) {
        const pool =
          spot.kind === 'character'
            ? characterIds
            : spot.kind === 'evidence'
              ? evidenceIds
              : spot.kind === 'door'
                ? sceneIds
                : navScreens;
        if (!pool.has(spot.refId)) warn(`World hotspot ${spot.id} olmayan referansa bağlı: ${spot.refId}`);
        if (spot.x < 0 || spot.y < 0 || spot.x >= cols || spot.y >= scene.tiles.length) {
          warn(`World hotspot ${spot.id} harita dışında: ${spot.x},${spot.y}`);
        }
      }
    }
  }
}
