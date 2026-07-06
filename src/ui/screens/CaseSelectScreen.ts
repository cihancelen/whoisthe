/**
 * Vaka Seçimi — manifest'ten okunan kütüphane. Yeni vaka = yeni JSON.
 */

import { Screen } from '../../core/ScreenManager';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS } from '../icons';
import type { AppContext } from '../AppContext';
import type { CaseSummary } from '../../engine/types';

export class CaseSelectScreen extends Screen {
  readonly el: HTMLElement;

  constructor(private readonly ctx: AppContext) {
    super();
    this.el = el('div', { class: 'sub-screen' });
    void this.render();
  }

  private async render(): Promise<void> {
    const { i18n, library, save, screens } = this.ctx;
    const cases = await library.listCases().catch((err) => {
      console.error(err);
      return [] as CaseSummary[];
    });

    clear(this.el);
    this.el.append(
      el(
        'header',
        { class: 'sub-screen__header' },
        el(
          'button',
          { class: 'icon-btn', onClick: () => screens.navigate('main-menu'), title: i18n.t('common.back') },
          svgIcon(ICONS.back, 18),
        ),
        el('h1', { class: 'sub-screen__title', text: i18n.t('cases.title') }),
      ),
      el(
        'div',
        { class: 'case-grid' },
        ...cases.map((summary) => this.caseCard(summary, save.hasCaseSave(summary.id))),
      ),
    );
  }

  private caseCard(summary: CaseSummary, hasSave: boolean): HTMLElement {
    const { i18n } = this.ctx;
    const dots = Array.from({ length: 5 }, (_, i) =>
      el('span', { class: `difficulty__dot${i < summary.difficulty ? ' difficulty__dot--on' : ''}` }),
    );
    // Rütbe suçlama anında state'e yazıldığı için vaka içeriğini yüklemeden okunur.
    const saved = hasSave ? this.ctx.save.loadCaseState(summary.id) : null;
    const solved = saved?.accusation?.solved ?? false;
    const rank = saved?.accusation?.rank;
    return el(
      'article',
      { class: 'case-card' },
      el(
        'div',
        { class: 'case-card__top' },
        el('span', { class: 'case-card__id', text: summary.id.toUpperCase() }),
        solved
          ? el(
              'span',
              { class: 'case-card__solved' },
              el('span', { class: 'tag tag--gold', text: i18n.t('accuse.solvedBadge') }),
              rank
                ? el('span', { class: `rank__medal rank__medal--sm rank__medal--${rank.toLowerCase()}`, text: rank })
                : null,
            )
          : hasSave
            ? el('span', { class: 'tag tag--gold', text: i18n.t('cases.inProgress') })
            : null,
      ),
      el('h2', { class: 'case-card__title', text: i18n.lt(summary.title) }),
      el('p', { class: 'case-card__synopsis', text: i18n.lt(summary.synopsis) }),
      el(
        'div',
        { class: 'case-card__meta' },
        el('span', { class: 'difficulty', title: i18n.t('cases.difficulty') }, ...dots),
        el('span', { class: 'case-card__minutes', text: i18n.t('cases.minutes', { n: summary.estimatedMinutes }) }),
        ...summary.tags.map((tag) => el('span', { class: 'tag', text: tag })),
      ),
      el(
        'div',
        { class: 'case-card__actions' },
        el('button', {
          class: 'btn btn--primary',
          text: hasSave ? i18n.t('cases.continue') : i18n.t('cases.start'),
          onClick: () => void this.ctx.startCase(summary.id),
        }),
        hasSave
          ? el('button', {
              class: 'btn btn--ghost',
              text: i18n.t('cases.restart'),
              onClick: () => void this.ctx.startCase(summary.id, { fresh: true }),
            })
          : null,
      ),
    );
  }
}
