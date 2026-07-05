/**
 * Multiplayer vitrini — Sprint 1'de yalnızca yol haritası.
 * Teknik not: Asıl multiplayer hazırlığı görünmez katmandadır: tüm oyun
 * durumu serileştirilebilir aksiyonlarla değişir (net/Transport.ts).
 * Bu ekran, oyuncuya vizyonu anlatır; ağ katmanı geldiğinde lobiye dönüşür.
 */

import { Screen } from '../../core/ScreenManager';
import { el, svgIcon } from '../../core/dom';
import { ICONS, type IconName } from '../icons';
import type { AppContext } from '../AppContext';

export class MultiplayerScreen extends Screen {
  readonly el: HTMLElement;

  constructor(ctx: AppContext) {
    super();
    const { i18n, screens } = ctx;

    const mode = (icon: IconName, titleKey: string, descKey: string, statusKey: string) =>
      el(
        'article',
        { class: 'mp-card' },
        el('div', { class: 'mp-card__icon' }, svgIcon(ICONS[icon], 26)),
        el('h2', { class: 'mp-card__title', text: i18n.t(titleKey) }),
        el('p', { class: 'mp-card__desc', text: i18n.t(descKey) }),
        el('span', { class: 'tag tag--gold', text: i18n.t(statusKey) }),
      );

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
        { class: 'mp-grid' },
        mode('users', 'mp.localTitle', 'mp.localDesc', 'mp.status.infra'),
        mode('wifi', 'mp.onlineTitle', 'mp.onlineDesc', 'mp.status.infra'),
        mode('chat', 'mp.companionTitle', 'mp.companionDesc', 'mp.status.planned'),
      ),
    );
  }
}
