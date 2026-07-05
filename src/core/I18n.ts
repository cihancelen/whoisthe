/**
 * I18n — arayüz metinleri ve içerik yerelleştirmesi.
 * Teknik not: UI metinleri sözlükten (strings.ts), vaka içeriği ise
 * LocalizedText ile gelir (düz string veya {tr,en} objesi). İçerik üreticisi
 * tek dilli başlayıp sonradan çeviri ekleyebilir; format geriye uyumludur.
 */

import type { LocalizedText } from '../engine/types';
import { UI_STRINGS, type Locale } from '../i18n/strings';

export class I18n {
  constructor(public locale: Locale) {}

  /** Arayüz metni (anahtar tabanlı). */
  t(key: string, vars?: Record<string, string | number>): string {
    const dict = UI_STRINGS[this.locale] ?? UI_STRINGS.tr;
    let text = dict[key] ?? UI_STRINGS.tr[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v));
      }
    }
    return text;
  }

  /** İçerik metni (vaka JSON'larından gelen LocalizedText). */
  lt(value: LocalizedText | undefined): string {
    if (value === undefined) return '';
    if (typeof value === 'string') return value;
    return value[this.locale] ?? value.tr ?? Object.values(value)[0] ?? '';
  }
}
