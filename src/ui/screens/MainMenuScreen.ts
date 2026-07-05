/**
 * Ana Menü — minimal, premium, film jeneriği havası.
 */

import { Screen } from '../../core/ScreenManager';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS, type IconName } from '../icons';
import type { AppContext } from '../AppContext';
import { APP } from '../../core/constants';

export class MainMenuScreen extends Screen {
  readonly el: HTMLElement;

  constructor(private readonly ctx: AppContext) {
    super();
    this.el = el('div', { class: 'menu-screen' });
    void this.render();
  }

  private async render(): Promise<void> {
    const { i18n, save, library, screens } = this.ctx;
    const globals = save.loadGlobals();
    const cases = await library.listCases().catch(() => []);
    const firstCaseId = cases[0]?.id ?? null;
    const canContinue = globals.lastCaseId !== null && save.hasCaseSave(globals.lastCaseId);

    const item = (
      labelKey: string,
      icon: IconName,
      onClick: (() => void) | null,
      opts: { soon?: boolean } = {},
    ) => {
      const button = el(
        'button',
        { class: 'menu-item', onClick: onClick ?? undefined },
        svgIcon(ICONS[icon], 20),
        el('span', { class: 'menu-item__label', text: i18n.t(labelKey) }),
        opts.soon ? el('span', { class: 'menu-item__soon', text: i18n.t('menu.soon') }) : null,
      );
      if (!onClick) button.disabled = true;
      return button;
    };

    clear(this.el);
    this.el.append(
      el('div', { class: 'menu-screen__vignette' }),
      el(
        'div',
        { class: 'menu-screen__inner' },
        el(
          'div',
          { class: 'menu-brand' },
          el('div', { class: 'menu-brand__badge', text: 'CF' }),
          el('h1', { class: 'menu-brand__title', text: APP.NAME.toUpperCase() }),
          el('p', { class: 'menu-brand__tagline', text: i18n.t('menu.tagline') }),
        ),
        el(
          'nav',
          { class: 'menu-list' },
          item('menu.start', 'play', firstCaseId ? () => void this.ctx.startCase(firstCaseId) : null),
          item(
            'menu.continue',
            'folder',
            canContinue ? () => void this.ctx.startCase(globals.lastCaseId as string) : null,
          ),
          item('menu.selectCase', 'box', () => screens.navigate('case-select')),
          item('menu.multiplayer', 'users', () => screens.navigate('multiplayer')),
          item('menu.settings', 'gear', () => screens.navigate('settings')),
          item('menu.quit', 'x', () => this.quit()),
        ),
        el('div', { class: 'menu-footer', text: `${APP.NAME} · v${APP.VERSION}` }),
      ),
    );
  }

  private quit(): void {
    const { i18n } = this.ctx;
    this.ctx.endSession();
    clear(this.el);
    this.el.append(
      el(
        'div',
        { class: 'quit-screen' },
        el('h1', { class: 'quit-screen__title', text: i18n.t('quit.title') }),
        el('p', { class: 'quit-screen__body', text: i18n.t('quit.body') }),
        el('button', {
          class: 'btn btn--ghost',
          text: i18n.t('quit.backToMenu'),
          onClick: () => this.ctx.screens.navigate('main-menu'),
        }),
      ),
    );
    // Tarayıcı script'le açılmış pencerelerde gerçek kapanmaya izin verir.
    window.close();
  }
}
