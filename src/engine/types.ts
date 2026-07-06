/**
 * Case Engine veri modeli.
 * Teknik not: Oyunun TÜM içeriği bu tiplere uyan JSON dosyalarından okunur.
 * Kodda tek bir vaka, delil veya diyalog satırı gömülü değildir — yeni vaka
 * eklemek yalnızca yeni bir JSON klasörü eklemektir (Data Driven Design).
 */

/** Yerelleştirilebilir metin: düz string veya { tr, en } sözlüğü. */
export type LocalizedText = string | Record<string, string>;

// ---------------------------------------------------------------------------
// Koşullar — delil kilidi, hedef tamamlama, diyalog seçeneği hepsi aynı
// bildirimsel koşul dilini kullanır. Yeni koşul türü eklemek tek dosyayı
// (conditions.ts) genişletir, içerik JSON'ları değişmez.
// ---------------------------------------------------------------------------

export type Condition =
  | { type: 'start' }
  | { type: 'evidence-unlocked'; evidenceId: string }
  | { type: 'evidence-examined'; evidenceId: string }
  | { type: 'dialogue-node'; characterId: string; nodeId: string }
  | { type: 'dialogue-completed'; characterId: string }
  | { type: 'objective-completed'; objectiveId: string }
  | { type: 'connections-at-least'; count: number }
  | { type: 'all'; of: Condition[] }
  | { type: 'any'; of: Condition[] };

// ---------------------------------------------------------------------------
// Vaka içeriği
// ---------------------------------------------------------------------------

export type EvidenceType = 'document' | 'photo' | 'physical' | 'forensic' | 'testimony' | 'digital';

export interface EvidenceData {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  type: EvidenceType;
  unlockCondition: Condition;
  /** Uzun inceleme metni (delil detayında gösterilir). */
  details?: LocalizedText;
  image?: string;
  audio?: string;
  video?: string;
  linkedEvidence: string[];
  foundAt?: string;
}

export interface PortraitData {
  /** Avatar baş harfleri (asset üretmeden prosedürel portre). */
  initials: string;
  /** 0-360 renk tonu; her karaktere ayırt edici kimlik verir. */
  hue: number;
  image?: string;
}

export interface RelationshipData {
  characterId: string;
  type: LocalizedText;
  description: LocalizedText;
}

export interface StatementData {
  id: string;
  text: LocalizedText;
  unlockCondition?: Condition;
}

export interface SecretData {
  id: string;
  text: LocalizedText;
  revealCondition?: Condition;
}

export interface CharacterData {
  id: string;
  name: string;
  role: 'suspect' | 'witness';
  age?: number;
  occupation?: LocalizedText;
  bio: LocalizedText;
  portrait: PortraitData;
  relationships: RelationshipData[];
  statements: StatementData[];
  secrets: SecretData[];
  /** dialogues/<dialogueId>.json — yoksa karakter sorgulanamaz. */
  dialogueId?: string;
}

export interface VictimData {
  id: string;
  name: string;
  age?: number;
  occupation?: LocalizedText;
  causeOfDeath: LocalizedText;
  timeOfDeath: string;
  foundAt: string;
  description: LocalizedText;
  portrait: PortraitData;
}

export interface LocationData {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  /** Harita üzerinde yüzde cinsinden konum (responsive SVG için). */
  mapPosition: { x: number; y: number };
}

// ---------------------------------------------------------------------------
// World — kuş bakışı mekân sahnesi (spike/topdown-view).
// Tile seti: '#' duvar · '.' zemin · 'r' halı · 't' masa (katı) ·
// 'p' bitki (katı) · 'w' pencere (katı). Sahne tamamen veridir; motor
// oyuncu konumunu bilmez — mekânsal kapılar hotspot `requires` koşuludur.
// ---------------------------------------------------------------------------

export interface WorldHotspot {
  id: string;
  kind: 'character' | 'evidence' | 'nav' | 'door';
  /**
   * kind'a göre: characterId, evidenceId, ekran adı (nav: masa→dashboard,
   * duvar panosu→board…) veya hedef mekânın locationId'si (door).
   */
  refId: string;
  /** Tile koordinatı (sol üst köşe 0,0). */
  x: number;
  y: number;
  /** door: oyuncunun hedef sahnede belireceği tile (yoksa hedefin spawn'ı). */
  entry?: { x: number; y: number };
  /** Görünürlük kapısı — sağlanana dek hotspot sahnede belirmez. */
  requires?: Condition;
}

export interface WorldSceneData {
  locationId: string;
  /** public/assets/world/<tileset>/ klasörü; yoksa 'base'. */
  tileset?: string;
  /** Satır dizisi; her karakter bir tile. Tüm satırlar eşit uzunlukta olmalı. */
  tiles: string[];
  spawn: { x: number; y: number };
  hotspots: WorldHotspot[];
}

export interface WorldData {
  /** Vakanın başladığı mekân (locationId). */
  start: string;
  scenes: WorldSceneData[];
}

export interface CaseEventData {
  id: string;
  /** "21:30" biçiminde saat — timeline slotlarına eşlenir. */
  time: string;
  title: LocalizedText;
  description: LocalizedText;
  locationId?: string;
  participants: string[];
  unlockCondition?: Condition;
}

export interface ObjectiveData {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  completeCondition?: Condition;
}

export interface TimelineConfig {
  start: string;
  end: string;
  slotMinutes: number;
}

export interface SolutionData {
  culpritId: string;
  keyEvidenceIds: string[];
  explanation: LocalizedText;
}

export interface CaseMeta {
  title: LocalizedText;
  synopsis: LocalizedText;
  difficulty: 1 | 2 | 3 | 4 | 5;
  estimatedMinutes: number;
  author?: string;
}

export interface CaseData {
  id: string;
  meta: CaseMeta;
  victim: VictimData;
  characters: CharacterData[];
  evidence: EvidenceData[];
  locations: LocationData[];
  events: CaseEventData[];
  objectives: ObjectiveData[];
  timeline: TimelineConfig;
  solution: SolutionData;
  /** Opsiyonel gezilebilir sahne — yoksa Mekân sekmesi görünmez. */
  world?: WorldData;
}

// ---------------------------------------------------------------------------
// Diyalog — JSON tabanlı düğüm grafı. `effects` alanı sayesinde bir diyalog
// satırı delil açabilir / sır ortaya çıkarabilir. İleride AI destekli NPC,
// aynı DialogueNode arayüzünü üreterek sisteme takılabilir.
// ---------------------------------------------------------------------------

export interface DialogueEffects {
  unlockEvidence?: string[];
  revealSecrets?: string[];
}

export interface DialogueChoice {
  id: string;
  text: LocalizedText;
  next?: string;
  requires?: Condition;
}

export interface DialogueNode {
  id: string;
  text: LocalizedText;
  /** Konuşan: 'npc' varsayılan; 'narrator' sahne betimlemesi. */
  speaker?: 'npc' | 'narrator';
  effects?: DialogueEffects;
  choices: DialogueChoice[];
}

export interface DialogueData {
  characterId: string;
  start: string;
  nodes: DialogueNode[];
}

// ---------------------------------------------------------------------------
// Manifest — vaka kütüphanesi
// ---------------------------------------------------------------------------

export interface CaseSummary {
  id: string;
  path: string;
  title: LocalizedText;
  synopsis: LocalizedText;
  difficulty: number;
  estimatedMinutes: number;
  tags: string[];
}
