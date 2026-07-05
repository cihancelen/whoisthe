/**
 * Modal — tek aktif modal, ESC / arka plan tıklamasıyla kapanır.
 */

import { el, svgIcon } from '../../core/dom';
import { ICONS } from '../icons';

export interface ModalHandle {
  close(): void;
  readonly body: HTMLElement;
}

export function openModal(title: string, content: HTMLElement, opts: { wide?: boolean } = {}): ModalHandle {
  const body = el('div', { class: 'modal__body' }, content);
  const closeBtn = el('button', { class: 'icon-btn', attrs: { 'aria-label': 'Kapat' } }, svgIcon(ICONS.x, 18));
  const panel = el(
    'div',
    { class: `modal__panel${opts.wide ? ' modal__panel--wide' : ''}` },
    el('div', { class: 'modal__header' }, el('h2', { class: 'modal__title', text: title }), closeBtn),
    body,
  );
  const backdrop = el('div', { class: 'modal' }, panel);

  const close = () => {
    backdrop.classList.remove('modal--visible');
    window.setTimeout(() => backdrop.remove(), 180);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener('keydown', onKey);

  document.body.append(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('modal--visible'));
  return { close, body };
}
