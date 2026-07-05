/**
 * Timeline — olay kartlarını saat dilimlerine yerleştirme.
 * Teknik not: Masaüstünde native HTML5 drag&drop, dokunmatikte "seç →
 * dilime dokun" akışı aynı aksiyonları üretir; giriş yöntemi ile oyun
 * mantığı birbirinden ayrıdır.
 */

import { CaseScreen } from '../CaseShell';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS } from '../icons';
import type { AppContext } from '../AppContext';
import type { CaseEventData } from '../../engine/types';

export class TimelineScreen extends CaseScreen {
  private slotsEl: HTMLElement;
  private trayEl: HTMLElement;
  private selectedEventId: string | null = null;
  private unsubscribe: () => void;

  constructor(ctx: AppContext) {
    super(ctx, 'timeline');
    this.slotsEl = el('div', { class: 'timeline-slots' });
    this.trayEl = el('div', { class: 'timeline-tray' });
    this.content.append(
      el(
        'div',
        { class: 'screen-lead' },
        el('h2', { class: 'screen-lead__title', text: ctx.i18n.t('timeline.title') }),
        el('p', { class: 'screen-lead__hint', text: ctx.i18n.t('timeline.hint') }),
      ),
      this.slotsEl,
      this.trayEl,
    );
    this.render();
    this.unsubscribe = this.session.store.on('changed', () => this.render());
  }

  override onExit(): void {
    this.unsubscribe();
  }

  private slotLabels(): string[] {
    const { start, end, slotMinutes } = this.session.caseData.timeline;
    const labels: string[] = [];
    for (let m = toMinutes(start); m <= toMinutes(end); m += slotMinutes) {
      labels.push(toLabel(m));
    }
    return labels;
  }

  private unlockedEvents(): CaseEventData[] {
    const state = this.session.store.getState();
    return this.session.caseData.events.filter((event) => state.unlockedEvents.includes(event.id));
  }

  private render(): void {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();
    const labels = this.slotLabels();
    const events = this.unlockedEvents();
    const placed = state.timeline;

    clear(this.slotsEl);
    labels.forEach((label, slotIndex) => {
      const slotEvents = events.filter((event) => placed[event.id] === slotIndex);
      const dropzone = el(
        'div',
        { class: 'timeline-slot__drop', dataset: { slot: String(slotIndex) } },
        ...slotEvents.map((event) => this.eventCard(event, true)),
      );
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('timeline-slot__drop--over');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('timeline-slot__drop--over'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('timeline-slot__drop--over');
        const eventId = e.dataTransfer?.getData('text/event-id');
        if (eventId) this.session.dispatch({ type: 'timeline/place', eventId, slotIndex });
      });
      dropzone.addEventListener('click', () => {
        if (this.selectedEventId) {
          this.session.dispatch({ type: 'timeline/place', eventId: this.selectedEventId, slotIndex });
          this.selectedEventId = null;
        }
      });
      this.slotsEl.append(
        el('div', { class: 'timeline-slot' }, el('div', { class: 'timeline-slot__time', text: label }), dropzone),
      );
    });

    const unplaced = events.filter((event) => placed[event.id] === undefined);
    clear(this.trayEl);
    this.trayEl.append(
      el('div', { class: 'timeline-tray__title', text: i18n.t('timeline.tray') }),
      unplaced.length === 0
        ? el('p', { class: 'timeline-tray__empty', text: i18n.t('timeline.trayEmpty') })
        : el('div', { class: 'timeline-tray__list' }, ...unplaced.map((event) => this.eventCard(event, false))),
    );
  }

  private eventCard(event: CaseEventData, placed: boolean): HTMLElement {
    const { i18n } = this.ctx;
    const location = this.session.caseData.locations.find((l) => l.id === event.locationId);
    const card = el(
      'div',
      {
        class: `event-card${placed ? ' event-card--placed' : ''}${this.selectedEventId === event.id ? ' event-card--selected' : ''}`,
        attrs: { draggable: 'true' },
      },
      el('div', { class: 'event-card__title', text: i18n.lt(event.title) }),
      el('div', { class: 'event-card__desc', text: i18n.lt(event.description) }),
      location ? el('div', { class: 'event-card__loc', text: i18n.lt(location.name) }) : null,
      placed
        ? el(
            'button',
            {
              class: 'icon-btn event-card__remove',
              title: i18n.t('timeline.remove'),
              onClick: (e) => {
                e.stopPropagation();
                this.session.dispatch({ type: 'timeline/remove', eventId: event.id });
              },
            },
            svgIcon(ICONS.x, 12),
          )
        : null,
    );
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData('text/event-id', event.id);
      card.classList.add('event-card--dragging');
    });
    card.addEventListener('dragend', () => card.classList.remove('event-card--dragging'));
    if (!placed) {
      card.addEventListener('click', () => {
        this.selectedEventId = this.selectedEventId === event.id ? null : event.id;
        this.render();
      });
    }
    return card;
  }
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function toLabel(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
