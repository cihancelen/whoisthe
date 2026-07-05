/**
 * Evidence Viewer — delil dosyası.
 * Kilitli deliller silüet olarak görünür (oyuncu neyi kaçırdığını hisseder),
 * inceleme `evidence/examine` aksiyonu üretir; bu da yeni kilitleri açabilir.
 */

import { CaseScreen } from '../CaseShell';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS, type IconName } from '../icons';
import type { AppContext } from '../AppContext';
import type { EvidenceData, EvidenceType } from '../../engine/types';
import { openModal, type ModalHandle } from '../components/Modal';
import { uid } from '../../engine/state';
import { BOARD } from '../../core/constants';

const EVIDENCE_ICON: Record<EvidenceType, IconName> = {
  document: 'file',
  photo: 'photo',
  physical: 'box',
  forensic: 'flask',
  testimony: 'quote',
  digital: 'chip',
};

export class EvidenceScreen extends CaseScreen {
  private grid: HTMLElement;
  private unsubscribe: () => void;

  constructor(ctx: AppContext) {
    super(ctx, 'evidence');
    this.grid = el('div', { class: 'evidence-grid' });
    this.content.append(
      el('div', { class: 'screen-lead' }, el('h2', { class: 'screen-lead__title', text: ctx.i18n.t('evidence.title') })),
      this.grid,
    );
    this.renderGrid();
    this.unsubscribe = this.session.store.on('changed', () => this.renderGrid());
  }

  override onExit(): void {
    this.unsubscribe();
  }

  private renderGrid(): void {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();
    clear(this.grid);

    for (const ev of this.session.caseData.evidence) {
      const unlocked = state.unlockedEvidence.includes(ev.id);
      if (!unlocked) {
        this.grid.append(
          el(
            'div',
            { class: 'evidence-card evidence-card--locked' },
            el('div', { class: 'evidence-card__icon' }, svgIcon(ICONS.lock, 22)),
            el('div', { class: 'evidence-card__title', text: i18n.t('evidence.locked') }),
            el('div', { class: 'evidence-card__type', text: i18n.t('evidence.lockedHint') }),
          ),
        );
        continue;
      }
      const examined = state.examinedEvidence.includes(ev.id);
      this.grid.append(
        el(
          'button',
          { class: `evidence-card${examined ? '' : ' evidence-card--new'}`, onClick: () => this.openDetail(ev.id) },
          el('div', { class: 'evidence-card__icon' }, svgIcon(ICONS[EVIDENCE_ICON[ev.type]], 22)),
          el('div', { class: 'evidence-card__title', text: i18n.lt(ev.title) }),
          el('div', { class: 'evidence-card__type', text: i18n.t(`evidence.type.${ev.type}`) }),
        ),
      );
    }
  }

  private openDetail(evidenceId: string, existing?: ModalHandle): void {
    const { i18n } = this.ctx;
    const ev = this.session.caseData.evidence.find((e) => e.id === evidenceId);
    if (!ev) return;
    this.session.dispatch({ type: 'evidence/examine', evidenceId });

    const body = this.detailBody(ev);
    if (existing) {
      clear(existing.body);
      existing.body.append(body);
    } else {
      const handle = openModal(i18n.lt(ev.title), body);
      this.lastModal = handle;
    }
  }

  private lastModal: ModalHandle | null = null;

  private detailBody(ev: EvidenceData): HTMLElement {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();
    const location = this.session.caseData.locations.find((l) => l.id === ev.foundAt);
    const pinned = state.board.pins.some((p) => p.kind === 'evidence' && p.refId === ev.id);

    const linked = ev.linkedEvidence
      .filter((id) => state.unlockedEvidence.includes(id))
      .map((id) => this.session.caseData.evidence.find((e) => e.id === id))
      .filter((e): e is EvidenceData => Boolean(e));

    return el(
      'div',
      { class: 'evidence-detail' },
      ev.image
        ? el('img', { class: 'evidence-detail__image', attrs: { src: ev.image, alt: i18n.lt(ev.title) } })
        : el(
            'div',
            { class: `evidence-detail__placeholder evidence-detail__placeholder--${ev.type}` },
            svgIcon(ICONS[EVIDENCE_ICON[ev.type]], 40),
          ),
      el(
        'div',
        { class: 'evidence-detail__meta' },
        el('span', { class: 'tag', text: i18n.t(`evidence.type.${ev.type}`) }),
        location ? el('span', { class: 'tag', text: `${i18n.t('evidence.foundAt')}: ${i18n.lt(location.name)}` }) : null,
      ),
      el('p', { class: 'evidence-detail__desc', text: i18n.lt(ev.description) }),
      ev.details ? el('p', { class: 'evidence-detail__details', text: i18n.lt(ev.details) }) : null,
      linked.length > 0
        ? el(
            'div',
            { class: 'evidence-detail__linked' },
            el('div', { class: 'evidence-detail__linked-title', text: i18n.t('evidence.linked') }),
            el(
              'div',
              { class: 'evidence-detail__chips' },
              ...linked.map((other) =>
                el('button', {
                  class: 'chip',
                  text: i18n.lt(other.title),
                  onClick: () => this.openDetail(other.id, this.lastModal ?? undefined),
                }),
              ),
            ),
          )
        : null,
      el('button', {
        class: `btn ${pinned ? 'btn--ghost' : 'btn--primary'}`,
        text: pinned ? i18n.t('evidence.pinned') : i18n.t('evidence.pinToBoard'),
        onClick: () => {
          if (pinned) return;
          this.session.dispatch({
            type: 'board/addPin',
            pin: {
              id: uid('pin'),
              kind: 'evidence',
              refId: ev.id,
              x: BOARD.WORLD_WIDTH / 2 - BOARD.PIN_WIDTH / 2 + (Math.random() - 0.5) * BOARD.NEW_PIN_SCATTER * 4,
              y: BOARD.WORLD_HEIGHT / 2 - 200 + (Math.random() - 0.5) * BOARD.NEW_PIN_SCATTER * 4,
            },
          });
          this.ctx.toasts.show(this.ctx.i18n.t('toast.pinnedToBoard'), 'pin');
          this.lastModal?.close();
        },
      }),
    );
  }
}
