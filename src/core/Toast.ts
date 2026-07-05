/**
 * Toast bildirimleri — delil açılması, hedef tamamlanması gibi motor
 * olaylarını oyuncuya sessizce duyurur. Ekranlardan bağımsız yaşar.
 */

import { el, svgIcon } from './dom';
import { ICONS, type IconName } from '../ui/icons';
import { UI } from './constants';

export class ToastManager {
  private container: HTMLElement;

  constructor(parent: HTMLElement) {
    this.container = el('div', { class: 'toast-container' });
    parent.append(this.container);
  }

  show(message: string, icon: IconName = 'check'): void {
    const toast = el('div', { class: 'toast' }, svgIcon(ICONS[icon], 18), el('span', { text: message }));
    this.container.append(toast);
    requestAnimationFrame(() => toast.classList.add('toast--visible'));
    window.setTimeout(() => {
      toast.classList.remove('toast--visible');
      window.setTimeout(() => toast.remove(), UI.SCREEN_TRANSITION_MS);
    }, UI.TOAST_DURATION_MS);
  }
}
