/**
 * Multiplayer — oda kur / odaya katıl (Faz 4).
 * Teknik not: Lobisiz akış — oda kuran doğrudan oyuna girer, kod paylaşır;
 * katılan host'un snapshot'ı + aksiyon log'uyla aynı state'e ulaşıp oyuna
 * düşer. Oyun kodu Transport arayüzü sayesinde tek/çok oyunculu farkını
 * bilmez; bu ekran yalnızca bağlantıyı kurar (bkz. net/OnlineTransport.ts).
 */

import { Screen } from '../../core/ScreenManager';
import { el, svgIcon } from '../../core/dom';
import { ICONS } from '../icons';
import { NET } from '../../core/constants';
import { createInitialState } from '../../engine/state';
import { createRoom, joinRoom } from '../../net/OnlineTransport';
import type { AppContext } from '../AppContext';

export class MultiplayerScreen extends Screen {
  readonly el: HTMLElement;
  private busy = false;

  constructor(private readonly ctx: AppContext) {
    super();
    const { i18n, screens, save } = ctx;
    const globals = save.loadGlobals();

    const nameInput = el('input', {
      class: 'text-input mp-name',
      attrs: { type: 'text', maxlength: '24', placeholder: i18n.t('mp.namePlaceholder'), value: globals.playerName ?? '' },
    });
    const caseSelect = el('select', { class: 'text-input mp-case' });
    void ctx.library.listCases().then((cases) => {
      for (const c of cases) {
        caseSelect.append(el('option', { attrs: { value: c.id }, text: i18n.lt(c.title) }));
      }
    });
    const codeInput = el('input', {
      class: 'text-input mp-code',
      attrs: { type: 'text', maxlength: '4', placeholder: i18n.t('mp.codePlaceholder') },
    });
    codeInput.addEventListener('input', () => {
      codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    });

    this.el = el(
      'div',
      { class: 'sub-screen' },
      el(
        'header',
        { class: 'sub-screen__header' },
        el(
          'button',
          { class: 'icon-btn', onClick: () => screens.navigate('main-menu'), title: i18n.t('common.back') },
          svgIcon(ICONS.back, 18),
        ),
        el('h1', { class: 'sub-screen__title', text: i18n.t('mp.title') }),
      ),
      el('p', { class: 'sub-screen__lead', text: i18n.t('mp.subtitle') }),
      el(
        'div',
        { class: 'mp-form-row' },
        el('label', { class: 'mp-label', text: i18n.t('mp.yourName') }),
        nameInput,
      ),
      el(
        'div',
        { class: 'mp-grid' },
        el(
          'article',
          { class: 'mp-card' },
          el('div', { class: 'mp-card__icon' }, svgIcon(ICONS.users, 26)),
          el('h2', { class: 'mp-card__title', text: i18n.t('mp.createTitle') }),
          el('p', { class: 'mp-card__desc', text: i18n.t('mp.createDesc') }),
          caseSelect,
          el('button', {
            class: 'btn btn--primary mp-create',
            text: i18n.t('mp.create'),
            onClick: () => void this.create(nameInput.value, caseSelect.value),
          }),
        ),
        el(
          'article',
          { class: 'mp-card' },
          el('div', { class: 'mp-card__icon' }, svgIcon(ICONS.wifi, 26)),
          el('h2', { class: 'mp-card__title', text: i18n.t('mp.joinTitle') }),
          el('p', { class: 'mp-card__desc', text: i18n.t('mp.joinDesc') }),
          codeInput,
          el('button', {
            class: 'btn btn--primary mp-join',
            text: i18n.t('mp.join'),
            onClick: () => void this.join(nameInput.value, codeInput.value),
          }),
        ),
      ),
      el('p', { class: 'mp-note', text: i18n.t('mp.relayNote') }),
    );
  }

  private relayUrl(): string {
    return new URLSearchParams(window.location.search).get('relay') ?? NET.RELAY_URL;
  }

  private playerName(raw: string): string {
    const name = raw.trim() || this.ctx.i18n.t('mp.defaultName');
    const globals = this.ctx.save.loadGlobals();
    this.ctx.save.saveGlobals({ ...globals, playerName: name });
    return name;
  }

  private async create(rawName: string, caseId: string): Promise<void> {
    if (this.busy || !caseId) return;
    this.busy = true;
    const { ctx } = this;
    try {
      const name = this.playerName(rawName);
      // Kurucunun state'i odanın otoriter başlangıç snapshot'ı olur.
      const state = ctx.save.loadCaseState(caseId) ?? createInitialState(caseId, Date.now());
      const online = await createRoom(this.relayUrl(), { caseId, name, state });
      online.caseId = caseId;
      online.state = state;
      await ctx.startCase(caseId, { online });
      ctx.toasts.show(ctx.i18n.t('mp.roomCreated', { code: online.code }), 'wifi');
    } catch {
      ctx.toasts.show(ctx.i18n.t('mp.errConnect'), 'x');
    } finally {
      this.busy = false;
    }
  }

  private async join(rawName: string, code: string): Promise<void> {
    if (this.busy || code.length !== 4) return;
    this.busy = true;
    const { ctx } = this;
    try {
      const name = this.playerName(rawName);
      const online = await joinRoom(this.relayUrl(), { code, name });
      await ctx.startCase(online.caseId, { online });
      ctx.toasts.show(ctx.i18n.t('mp.joinedRoom', { code: online.code }), 'wifi');
    } catch (err) {
      const key = err instanceof Error && err.message === 'room-not-found' ? 'mp.errRoomNotFound' : 'mp.errConnect';
      ctx.toasts.show(ctx.i18n.t(key), 'x');
    } finally {
      this.busy = false;
    }
  }
}
