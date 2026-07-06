/**
 * Tüm "magic number"lar tek yerde toplanır.
 * Teknik not: Oyun ayarlarını koda gömmek yerine tek modülde tutmak,
 * ileride bunları kullanıcı ayarlarına ya da uzak konfigürasyona taşımayı
 * kod değişikliği olmadan mümkün kılar.
 */

export const APP = {
  NAME: 'Case Files',
  VERSION: '0.1.0',
  SAVE_NAMESPACE: 'casefiles',
  SAVE_VERSION: 1,
} as const;

export const CASES = {
  MANIFEST_URL: 'cases/manifest.json',
  BASE_URL: 'cases/',
} as const;

export const BOARD = {
  MIN_ZOOM: 0.4,
  MAX_ZOOM: 2.5,
  ZOOM_STEP: 0.0015,
  WORLD_WIDTH: 4000,
  WORLD_HEIGHT: 3000,
  PIN_WIDTH: 200,
  NEW_PIN_SCATTER: 110,
  STRING_SAG: 26,
  STRING_HIT_WIDTH: 14,
} as const;

export const SAVE = {
  DEBOUNCE_MS: 400,
} as const;

export const ACCUSATION = {
  MIN_EVIDENCE: 2,
  MAX_EVIDENCE: 5,
} as const;

export const NET = {
  /** Relay sunucusu; ?relay=ws://... query paramıyla ezilebilir. */
  RELAY_URL: 'ws://localhost:8787',
} as const;

export const UI = {
  TOAST_DURATION_MS: 3800,
  SCREEN_TRANSITION_MS: 240,
} as const;
