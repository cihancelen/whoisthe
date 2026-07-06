/**
 * Dereceli son — dedektif rütbesi.
 * Teknik not: Rütbe, suçlama kabul edildiği anda motorda hesaplanır ve
 * state'e yazılır (UI yeniden hesaplamaz). Böylece vaka listesi gibi
 * ekranlar vaka içeriğini yüklemeden kayıttan rütbeyi okuyabilir ve
 * ileride formül değişse bile eski kayıtların rütbesi tarihsel olarak korunur.
 *
 * Formül: iddianamedeki kilit delil oranı + yanlış suçlama sayısı.
 * S = kusursuz (tüm kilit deliller, sıfır yanlış deneme).
 */

export type Rank = 'S' | 'A' | 'B' | 'C';

interface RankThreshold {
  rank: Exclude<Rank, 'C'>;
  minKeyRatio: number;
  maxFailedAttempts: number;
}

const THRESHOLDS: readonly RankThreshold[] = [
  { rank: 'S', minKeyRatio: 1, maxFailedAttempts: 0 },
  { rank: 'A', minKeyRatio: 0.75, maxFailedAttempts: 1 },
  { rank: 'B', minKeyRatio: 0.5, maxFailedAttempts: 2 },
];

export interface GradeInput {
  /** Kabul edilen iddianamedeki kilit delil isabeti. */
  keyHits: number;
  keyTotal: number;
  failedAttempts: number;
}

export function computeRank({ keyHits, keyTotal, failedAttempts }: GradeInput): Rank {
  const ratio = keyTotal === 0 ? 1 : keyHits / keyTotal;
  for (const t of THRESHOLDS) {
    if (ratio >= t.minKeyRatio && failedAttempts <= t.maxFailedAttempts) return t.rank;
  }
  return 'C';
}
