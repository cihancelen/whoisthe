/**
 * CaseShell — vaka içi ekranların ortak kabuğu (üst bar + sekme navigasyonu).
 * Teknik not: Her vaka ekranı bu taban sınıftan türer; navigasyon, başlık ve
 * oturum erişimi tek yerde yaşar (DRY + tek sorumluluk). Sekmeler ekran
 * adlarıyla birebir eşleşir, yeni ekran eklemek listeye satır eklemektir.
 */

import { Screen } from '../core/ScreenManager';
import { el, svgIcon } from '../core/dom';
import { ICONS, type IconName } from './icons';
import type { AppContext } from './AppContext';
import type { GameSession } from '../engine/GameSession';

interface TabDef {
  screen: string;
  labelKey: string;
  icon: IconName;
}

const TABS: TabDef[] = [
  // Dünya-öncelikli sunum: mekân ilk sekme, vaka orada başlar (Faz 8).
  { screen: 'world', labelKey: 'nav.world', icon: 'map' },
  { screen: 'dashboard', labelKey: 'nav.desk', icon: 'folder' },
  { screen: 'board', labelKey: 'nav.board', icon: 'board' },
  { screen: 'evidence', labelKey: 'nav.evidence', icon: 'box' },
  { screen: 'timeline', labelKey: 'nav.timeline', icon: 'clock' },
  { screen: 'people', labelKey: 'nav.people', icon: 'users' },
  { screen: 'notebook', labelKey: 'nav.notebook', icon: 'notebook' },
];

export abstract class CaseScreen extends Screen {
  readonly el: HTMLElement;
  protected readonly content: HTMLElement;
  protected readonly session: GameSession;

  constructor(
    protected readonly ctx: AppContext,
    activeTab: string,
  ) {
    super();
    this.session = ctx.requireSession();
    const { i18n } = ctx;

    // 'world' sekmesi yalnızca vakada gezilebilir sahne tanımlıysa görünür.
    const tabs = TABS.filter((tab) => tab.screen !== 'world' || Boolean(this.session.caseData.world)).map((tab) =>
      el(
        'button',
        {
          class: `case-nav__tab${tab.screen === activeTab ? ' case-nav__tab--active' : ''}`,
          onClick: () => {
            if (tab.screen !== activeTab) ctx.screens.navigate(tab.screen);
          },
        },
        svgIcon(ICONS[tab.icon], 18),
        el('span', { class: 'case-nav__label', text: i18n.t(tab.labelKey) }),
      ),
    );

    this.content = el('div', { class: 'case-shell__content' });
    this.el = el(
      'div',
      { class: 'case-shell' },
      el(
        'header',
        { class: 'case-shell__header' },
        el(
          'div',
          { class: 'case-shell__title-group' },
          el('span', { class: 'case-shell__badge', text: this.session.caseData.id.toUpperCase() }),
          ctx.roomCode
            ? el('span', {
                class: 'case-shell__badge case-shell__badge--room',
                text: i18n.t('mp.roomBadge', { code: ctx.roomCode }),
              })
            : null,
          el('h1', { class: 'case-shell__title', text: i18n.lt(this.session.caseData.meta.title) }),
        ),
        el('nav', { class: 'case-nav' }, ...tabs),
        el(
          'button',
          {
            class: 'icon-btn case-shell__menu-btn',
            title: i18n.t('nav.menu'),
            onClick: () => {
              ctx.session?.flushSave();
              ctx.screens.navigate('main-menu');
            },
          },
          svgIcon(ICONS.back, 18),
        ),
      ),
      this.content,
    );
  }
}
