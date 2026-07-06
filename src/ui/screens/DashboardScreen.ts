/**
 * Dashboard — dedektif masası; oyunun merkez hub'ı.
 * Masadaki her öğe (dosya, pano, harita, defter…) ilgili sisteme açılır ve
 * canlı ilerleme sayaçları gösterir.
 */

import { CaseScreen } from '../CaseShell';
import { el, svgIcon } from '../../core/dom';
import { ICONS, type IconName } from '../icons';
import type { AppContext } from '../AppContext';
import { avatar } from '../components/Avatar';
import { openModal } from '../components/Modal';
import { evaluateCondition } from '../../engine/conditions';

export class DashboardScreen extends CaseScreen {
  constructor(ctx: AppContext) {
    super(ctx, 'dashboard');
    this.render();
  }

  private render(): void {
    const { i18n } = this.ctx;
    const { caseData } = this.session;
    const state = this.session.store.getState();

    // --- Kurban dosyası ---
    const victim = caseData.victim;
    const victimCard = el(
      'section',
      { class: 'desk-victim paper-card' },
      el('div', { class: 'paper-card__label', text: i18n.t('desk.victim') }),
      el(
        'div',
        { class: 'desk-victim__row' },
        avatar(victim.portrait, 'lg'),
        el(
          'div',
          { class: 'desk-victim__info' },
          el('h2', { class: 'desk-victim__name', text: victim.name }),
          el('p', {
            class: 'desk-victim__sub',
            text: [victim.occupation ? i18n.lt(victim.occupation) : null, victim.age ? `${victim.age}` : null]
              .filter(Boolean)
              .join(' · '),
          }),
        ),
      ),
      el('p', { class: 'desk-victim__desc', text: i18n.lt(victim.description) }),
      el(
        'dl',
        { class: 'desk-victim__facts' },
        fact(i18n.t('desk.timeOfDeath'), victim.timeOfDeath),
        fact(i18n.t('desk.causeOfDeath'), i18n.lt(victim.causeOfDeath)),
        fact(
          i18n.t('desk.foundAt'),
          i18n.lt(caseData.locations.find((l) => l.id === victim.foundAt)?.name ?? victim.foundAt),
        ),
      ),
    );

    // --- Hedefler ---
    const objectives = el(
      'section',
      { class: 'desk-objectives paper-card' },
      el('div', { class: 'paper-card__label', text: i18n.t('desk.objectives') }),
      ...caseData.objectives.map((objective) => {
        const done = state.completedObjectives.includes(objective.id);
        return el(
          'div',
          { class: `objective${done ? ' objective--done' : ''}` },
          el('span', { class: 'objective__check' }, done ? svgIcon(ICONS.check, 14) : null),
          el(
            'div',
            {},
            el('div', { class: 'objective__title', text: i18n.lt(objective.title) }),
            el('div', { class: 'objective__desc', text: i18n.lt(objective.description) }),
          ),
        );
      }),
    );

    // --- Masa öğeleri ---
    const knownEvents = caseData.events.filter((event) =>
      evaluateCondition(event.unlockCondition ?? { type: 'start' }, state),
    );
    const deskItem = (icon: IconName, titleKey: string, count: string, screen: string, accentClass: string) =>
      el(
        'button',
        { class: `desk-item ${accentClass}`, onClick: () => this.ctx.screens.navigate(screen) },
        el('div', { class: 'desk-item__icon' }, svgIcon(ICONS[icon], 24)),
        el('div', { class: 'desk-item__title', text: i18n.t(titleKey) }),
        el('div', { class: 'desk-item__count', text: count }),
      );

    const deskGrid = el(
      'div',
      { class: 'desk-grid' },
      deskItem(
        'board',
        'desk.openBoard',
        i18n.t('desk.connectionsCount', { n: state.board.connections.length }),
        'board',
        'desk-item--board',
      ),
      deskItem(
        'box',
        'desk.openEvidence',
        i18n.t('desk.evidenceCount', { n: state.unlockedEvidence.length, total: caseData.evidence.length }),
        'evidence',
        'desk-item--evidence',
      ),
      deskItem(
        'clock',
        'desk.openTimeline',
        i18n.t('desk.eventsCount', { n: knownEvents.length, total: caseData.events.length }),
        'timeline',
        'desk-item--timeline',
      ),
      deskItem(
        'users',
        'desk.openPeople',
        i18n.t('desk.peopleCount', { n: caseData.characters.length }),
        'people',
        'desk-item--people',
      ),
      deskItem(
        'notebook',
        'desk.openNotebook',
        i18n.t('desk.notesCount', { n: state.notes.length }),
        'notebook',
        'desk-item--notebook',
      ),
      el(
        'button',
        { class: 'desk-item desk-item--map', onClick: () => this.openMap() },
        el('div', { class: 'desk-item__icon' }, svgIcon(ICONS.map, 24)),
        el('div', { class: 'desk-item__title', text: i18n.t('desk.map') }),
        el('div', { class: 'desk-item__count', text: `${caseData.locations.length}` }),
      ),
      el(
        'button',
        { class: 'desk-item desk-item--accuse', onClick: () => this.ctx.screens.navigate('accuse') },
        el('div', { class: 'desk-item__icon' }, svgIcon(ICONS.gavel, 24)),
        el('div', { class: 'desk-item__title', text: i18n.t('accuse.deskTitle') }),
        el('div', {
          class: 'desk-item__count',
          text: state.accusation.solved ? i18n.t('accuse.solvedBadge') : i18n.t('accuse.deskHint'),
        }),
      ),
    );

    const solvedBanner = state.accusation.solved
      ? el(
          'div',
          { class: 'desk-solved' },
          svgIcon(ICONS.check, 18),
          el('span', { text: i18n.t('accuse.successTitle') }),
          state.accusation.rank
            ? el('span', {
                class: `rank__medal rank__medal--sm rank__medal--${state.accusation.rank.toLowerCase()}`,
                text: state.accusation.rank,
              })
            : null,
          el('button', {
            class: 'btn btn--ghost',
            text: i18n.t('accuse.explanation'),
            onClick: () => this.ctx.screens.navigate('accuse'),
          }),
        )
      : null;

    this.content.append(
      el(
        'div',
        { class: 'desk' },
        solvedBanner,
        el(
          'div',
          { class: 'desk__intro paper-card paper-card--folder' },
          el('div', { class: 'paper-card__label', text: i18n.t('desk.caseFile') }),
          el('p', { class: 'desk__synopsis', text: i18n.lt(caseData.meta.synopsis) }),
        ),
        el('div', { class: 'desk__columns' }, el('div', { class: 'desk__main' }, deskGrid, objectives), victimCard),
      ),
    );
  }

  /** Harita — mekânlar JSON'daki yüzde koordinatlarıyla SVG üzerine dizilir. */
  private openMap(): void {
    const { i18n } = this.ctx;
    const { locations } = this.session.caseData;

    const markers = locations
      .map(
        (loc, index) => `
        <g class="map-marker" transform="translate(${loc.mapPosition.x * 8},${loc.mapPosition.y * 5})">
          <circle r="10" class="map-marker__dot"/>
          <text y="1.5" text-anchor="middle" class="map-marker__num">${index + 1}</text>
        </g>`,
      )
      .join('');

    const content = el('div', { class: 'map-view' });
    content.innerHTML = `
      <svg viewBox="0 0 800 500" class="map-svg" role="img">
        <rect x="0" y="0" width="800" height="500" class="map-bg"/>
        <g class="map-grid">${gridLines()}</g>
        ${markers}
      </svg>`;
    content.append(
      el(
        'ol',
        { class: 'map-legend' },
        ...locations.map((loc) =>
          el(
            'li',
            { class: 'map-legend__item' },
            el('strong', { text: i18n.lt(loc.name) }),
            el('span', { text: i18n.lt(loc.description) }),
          ),
        ),
      ),
    );
    openModal(i18n.t('desk.map'), content, { wide: true });
  }
}

function fact(label: string, value: string): HTMLElement {
  return el('div', { class: 'fact' }, el('dt', { text: label }), el('dd', { text: value }));
}

function gridLines(): string {
  let lines = '';
  const step = 50;
  for (let x = step; x < 800; x += step) lines += `<line x1="${x}" y1="0" x2="${x}" y2="500"/>`;
  for (let y = step; y < 500; y += step) lines += `<line x1="0" y1="${y}" x2="800" y2="${y}"/>`;
  return lines;
}
