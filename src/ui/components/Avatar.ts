/**
 * Prosedürel portre — asset üretmeden karakter kimliği.
 * Teknik not: Prototipte binary asset sıfır; portreler baş harf + ton
 * (hue) ile CSS gradyanından üretilir. `image` alanı dolduğunda gerçek
 * görsel otomatik devreye girer — içerik formatı şimdiden buna hazır.
 */

import { el } from '../../core/dom';
import type { PortraitData } from '../../engine/types';

export function avatar(portrait: PortraitData, size: 'sm' | 'md' | 'lg' = 'md'): HTMLElement {
  if (portrait.image) {
    return el('span', {
      class: `avatar avatar--${size} avatar--photo`,
      style: { backgroundImage: `url(${portrait.image})` },
    });
  }
  const hue = portrait.hue;
  return el(
    'span',
    {
      class: `avatar avatar--${size}`,
      style: {
        background: `linear-gradient(135deg, hsl(${hue} 32% 30%), hsl(${hue} 40% 16%))`,
        color: `hsl(${hue} 45% 78%)`,
      },
    },
    el('span', { class: 'avatar__initials', text: portrait.initials }),
  );
}
