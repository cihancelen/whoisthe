/**
 * Ayarlar — dil, kayıt yönetimi, sürüm bilgisi.
 */

import { Screen } from '../../core/ScreenManager';
import { el, svgIcon } from '../../core/dom';
import { ICONS } from '../icons';
import type { AppContext } from '../AppContext';
import { APP } from '../../core/constants';
import type { Locale } from '../../i18n/strings';

export class SettingsScreen extends Screen {
  readonly el: HTMLElement;

  constructor(ctx: AppContext) {
    super();
    const { i18n, save, screens } = ctx;
    const globals = save.loadGlobals();

    const languageSelect = el('select', { class: 'select' }) as HTMLSelectElement;
    for (const [value, label] of [
      ['tr', 'Türkçe'],
      ['en', 'English'],
    ] as const) {
      const option = el('option', { text: label }) as HTMLOptionElement;
      option.value = value;
      option.selected = globals.locale === value;
      languageSelect.append(option);
    }
    languageSelect.addEventListener('change', () => {
      save.saveGlobals({ ...save.loadGlobals(), locale: languageSelect.value as Locale });
      // Dil tüm ekran metinlerini etkiler; en temiz yol yeniden yükleme.
      window.location.reload();
    });

    const row = (titleKey: string, descKey: string, control: HTMLElement) =>
      el(
        'div',
        { class: 'settings-row' },
        el(
          'div',
          { class: 'settings-row__text' },
          el('div', { class: 'settings-row__title', text: i18n.t(titleKey) }),
          el('div', { class: 'settings-row__desc', text: i18n.t(descKey) }),
        ),
        control,
      );

    const activeCaseId = save.loadGlobals().lastCaseId;

    this.el = el(
      'div',
      { class: 'sub-screen sub-screen--narrow' },
      el(
        'header',
        { class: 'sub-screen__header' },
        el(
          'button',
          { class: 'icon-btn', onClick: () => screens.navigate('main-menu'), title: i18n.t('common.back') },
          svgIcon(ICONS.back, 18),
        ),
        el('h1', { class: 'sub-screen__title', text: i18n.t('settings.title') }),
      ),
      el(
        'div',
        { class: 'settings-list' },
        row('settings.language', 'settings.language.desc', languageSelect),
        row(
          'settings.resetCase',
          'settings.resetCase.desc',
          el('button', {
            class: 'btn btn--ghost',
            text: i18n.t('settings.resetCase'),
            onClick: () => {
              if (activeCaseId) {
                ctx.endSession();
                save.deleteCaseState(activeCaseId);
                ctx.toasts.show(i18n.t('toast.saved'), 'trash');
              }
            },
          }),
        ),
        row(
          'settings.resetAll',
          'settings.resetAll.desc',
          el('button', {
            class: 'btn btn--danger',
            text: i18n.t('settings.resetAll'),
            onClick: () => {
              if (window.confirm(i18n.t('settings.resetAll.confirm'))) {
                ctx.endSession();
                save.deleteAll();
                window.location.reload();
              }
            },
          }),
        ),
        el(
          'div',
          { class: 'settings-about' },
          el('span', { text: `${i18n.t('settings.version')}: ${APP.VERSION}` }),
          el('span', { text: APP.NAME }),
        ),
      ),
    );
  }
}
