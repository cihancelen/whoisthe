import { describe, expect, it } from 'vitest';
import { computeRank } from './grading';

describe('computeRank', () => {
  it('S: tüm kilit deliller + sıfır yanlış deneme', () => {
    expect(computeRank({ keyHits: 4, keyTotal: 4, failedAttempts: 0 })).toBe('S');
  });

  it('tek yanlış deneme S kapısını kapatır → A', () => {
    expect(computeRank({ keyHits: 4, keyTotal: 4, failedAttempts: 1 })).toBe('A');
  });

  it('A: kilit delil oranı 0.75 sınırı kapsayıcıdır', () => {
    expect(computeRank({ keyHits: 3, keyTotal: 4, failedAttempts: 0 })).toBe('A');
    expect(computeRank({ keyHits: 3, keyTotal: 4, failedAttempts: 1 })).toBe('A');
  });

  it('B: oran 0.5+ ve en çok 2 yanlış deneme', () => {
    expect(computeRank({ keyHits: 2, keyTotal: 4, failedAttempts: 0 })).toBe('B');
    expect(computeRank({ keyHits: 3, keyTotal: 4, failedAttempts: 2 })).toBe('B');
    expect(computeRank({ keyHits: 4, keyTotal: 4, failedAttempts: 2 })).toBe('B');
  });

  it('C: oran 0.5 altı ya da 2den fazla yanlış deneme', () => {
    expect(computeRank({ keyHits: 1, keyTotal: 4, failedAttempts: 0 })).toBe('C');
    expect(computeRank({ keyHits: 0, keyTotal: 4, failedAttempts: 0 })).toBe('C');
    expect(computeRank({ keyHits: 4, keyTotal: 4, failedAttempts: 3 })).toBe('C');
  });

  it('kilit delil tanımlanmamış vakada oran 1 sayılır', () => {
    expect(computeRank({ keyHits: 0, keyTotal: 0, failedAttempts: 0 })).toBe('S');
    expect(computeRank({ keyHits: 0, keyTotal: 0, failedAttempts: 1 })).toBe('A');
    expect(computeRank({ keyHits: 0, keyTotal: 0, failedAttempts: 3 })).toBe('C');
  });
});
