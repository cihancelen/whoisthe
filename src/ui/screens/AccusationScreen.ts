/**
 * Accusation — suçlama ekranı; vakanın finali.
 * Teknik not: Ekran hiçbir doğruluk kararı vermez; `accusation/submit`
 * aksiyonunu gönderir, hükmü CaseStore verir (çözüm verisi motorda kalır).
 * Böylece ileride online oturumda hüküm, tüm oyuncular için aynı otoriter
 * akıştan geçer ve UI hile yüzeyi oluşturmaz.
 */

import { CaseScreen } from '../CaseShell';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS } from '../icons';
import type { AppContext } from '../AppContext';
import type { CharacterData, EvidenceData } from '../../engine/types';
import { avatar } from '../components/Avatar';
import { openModal } from '../components/Modal';
import { ACCUSATION } from '../../core/constants';

export class AccusationScreen extends CaseScreen {
  private root: HTMLElement;
  private selectedCulprit: string | null = null;
  private selectedEvidence = new Set<string>();
  private justFailed = false;
  private unsubscribe: () => void;

  constructor(ctx: AppContext) {
    super(ctx, 'accuse');
    this.root = el('div', { class: 'accuse' });
    this.content.append(this.root);
    this.render();
    this.unsubscribe = this.session.store.on('changed', ({ action }) => {
      if (action.type === 'accusation/submit') {
        this.justFailed = !this.session.store.getState().accusation.solved;
        this.render();
      }
    });
  }

  override onExit(): void {
    this.unsubscribe();
  }

  private suspects(): CharacterData[] {
    return this.session.caseData.characters.filter((c) => c.role === 'suspect');
  }

  private unlockedEvidence(): EvidenceData[] {
    const state = this.session.store.getState();
    return this.session.caseData.evidence.filter((e) => state.unlockedEvidence.includes(e.id));
  }

  private render(): void {
    clear(this.root);
    const { accusation } = this.session.store.getState();
    if (accusation.solved) {
      this.root.append(this.verdictView());
    } else if (this.justFailed) {
      this.root.append(this.failView());
    } else {
      this.root.append(this.formView());
    }
  }

  // ------------------------------------------------------------------ form

  private formView(): HTMLElement {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();
    const interrogatedAny = Object.values(state.dialogues).some((d) => d.completed);

    const header = el(
      'div',
      { class: 'screen-lead' },
      el('h2', { class: 'screen-lead__title', text: i18n.t('accuse.title') }),
      el('p', { class: 'screen-lead__hint accuse__warning', text: i18n.t('accuse.hint') }),
    );

    if (!interrogatedAny) {
      return el(
        'div',
        {},
        header,
        el(
          'div',
          { class: 'accuse__locked' },
          svgIcon(ICONS.lock, 22),
          el('p', { text: i18n.t('accuse.locked') }),
          el('button', {
            class: 'btn btn--ghost',
            text: i18n.t('nav.people'),
            onClick: () => this.ctx.screens.navigate('people'),
          }),
        ),
      );
    }

    // --- Şüpheli seçimi ---
    const suspectCards = this.suspects().map((suspect) =>
      el(
        'button',
        {
          class: `accuse-suspect${this.selectedCulprit === suspect.id ? ' accuse-suspect--selected' : ''}`,
          onClick: () => {
            this.selectedCulprit = suspect.id;
            this.render();
          },
        },
        avatar(suspect.portrait, 'lg'),
        el('div', { class: 'accuse-suspect__name', text: suspect.name }),
        el('div', { class: 'accuse-suspect__sub', text: this.ctx.i18n.lt(suspect.occupation ?? '') }),
      ),
    );

    // --- Delil seçimi ---
    const evidenceChips = this.unlockedEvidence().map((ev) => {
      const selected = this.selectedEvidence.has(ev.id);
      return el(
        'button',
        {
          class: `accuse-evidence${selected ? ' accuse-evidence--selected' : ''}`,
          onClick: () => {
            if (selected) this.selectedEvidence.delete(ev.id);
            else if (this.selectedEvidence.size < ACCUSATION.MAX_EVIDENCE) this.selectedEvidence.add(ev.id);
            this.render();
          },
        },
        selected ? svgIcon(ICONS.check, 14) : svgIcon(ICONS.pin, 14),
        el('span', { text: i18n.lt(ev.title) }),
      );
    });

    const canSubmit =
      this.selectedCulprit !== null &&
      this.selectedEvidence.size >= ACCUSATION.MIN_EVIDENCE &&
      this.selectedEvidence.size <= ACCUSATION.MAX_EVIDENCE;

    const submitBtn = el(
      'button',
      { class: 'btn btn--primary accuse__submit', onClick: () => this.confirmSubmit() },
      svgIcon(ICONS.gavel, 18),
      el('span', { text: i18n.t('accuse.submit') }),
    ) as HTMLButtonElement;
    submitBtn.disabled = !canSubmit;

    return el(
      'div',
      {},
      header,
      el(
        'section',
        { class: 'accuse__section' },
        el('h3', { class: 'people-detail__heading', text: i18n.t('accuse.pickSuspect') }),
        el('div', { class: 'accuse__suspects' }, ...suspectCards),
      ),
      el(
        'section',
        { class: 'accuse__section' },
        el('h3', { class: 'people-detail__heading', text: i18n.t('accuse.pickEvidence') }),
        el('p', {
          class: 'muted',
          text: i18n.t('accuse.evidenceRule', { min: ACCUSATION.MIN_EVIDENCE, max: ACCUSATION.MAX_EVIDENCE }),
        }),
        el('div', { class: 'accuse__evidence' }, ...evidenceChips),
      ),
      submitBtn,
      this.attemptsView(),
    );
  }

  private confirmSubmit(): void {
    const { i18n } = this.ctx;
    const culprit = this.suspects().find((s) => s.id === this.selectedCulprit);
    if (!culprit) return;

    const handle = openModal(
      i18n.t('accuse.confirmTitle'),
      el(
        'div',
        { class: 'accuse-confirm' },
        el('p', { text: i18n.t('accuse.confirmBody', { name: culprit.name }) }),
        el(
          'div',
          { class: 'accuse-confirm__actions' },
          el('button', { class: 'btn btn--ghost', text: i18n.t('common.cancel'), onClick: () => handle.close() }),
          el('button', {
            class: 'btn btn--primary',
            text: i18n.t('accuse.confirmYes'),
            onClick: () => {
              handle.close();
              this.session.dispatch({
                type: 'accusation/submit',
                culpritId: culprit.id,
                evidenceIds: [...this.selectedEvidence],
              });
            },
          }),
        ),
      ),
    );
  }

  // --------------------------------------------------------------- sonuçlar

  private failView(): HTMLElement {
    const { i18n } = this.ctx;
    const attempts = this.session.store.getState().accusation.attempts;
    const last = attempts[attempts.length - 1];
    const accused = this.session.caseData.characters.find((c) => c.id === last?.culpritId);

    return el(
      'div',
      { class: 'accuse-result accuse-result--fail' },
      svgIcon(ICONS.x, 34),
      el('h2', { class: 'accuse-result__title', text: i18n.t('accuse.failTitle') }),
      el('p', { class: 'accuse-result__body', text: i18n.t('accuse.failBody', { name: accused?.name ?? '?' }) }),
      el('button', {
        class: 'btn btn--ghost',
        text: i18n.t('accuse.retry'),
        onClick: () => {
          this.justFailed = false;
          this.render();
        },
      }),
    );
  }

  private verdictView(): HTMLElement {
    const { i18n } = this.ctx;
    const { solution } = this.session.caseData;
    const state = this.session.store.getState();
    const culprit = this.session.caseData.characters.find((c) => c.id === solution.culpritId);
    const winning = state.accusation.attempts.find((a) => a.correct);
    const keyHits = winning
      ? winning.evidenceIds.filter((id) => solution.keyEvidenceIds.includes(id)).length
      : 0;

    const failedCount = state.accusation.attempts.filter((a) => !a.correct).length;
    const rank = state.accusation.rank;

    return el(
      'div',
      { class: 'accuse-result accuse-result--success' },
      el('span', { class: 'tag tag--gold', text: i18n.t('accuse.solvedBadge') }),
      el('h2', { class: 'accuse-result__title', text: i18n.t('accuse.successTitle') }),
      culprit ? avatar(culprit.portrait, 'lg') : null,
      el('p', { class: 'accuse-result__body', text: i18n.t('accuse.successBody', { name: culprit?.name ?? '?' }) }),
      rank
        ? el(
            'div',
            { class: 'rank' },
            el('div', { class: `rank__medal rank__medal--${rank.toLowerCase()}`, text: rank }),
            el(
              'div',
              { class: 'rank__text' },
              el('div', { class: 'rank__label', text: i18n.t('rank.title') }),
              el('p', { class: 'rank__desc', text: i18n.t(`rank.${rank}`) }),
              el(
                'div',
                { class: 'rank__stats' },
                el('span', {
                  text: i18n.t('accuse.evidenceScore', { n: keyHits, total: solution.keyEvidenceIds.length }),
                }),
                el('span', { text: i18n.t('accuse.failedCount', { n: failedCount }) }),
              ),
            ),
          )
        : null,
      el(
        'div',
        { class: 'accuse-explanation' },
        el('h3', { class: 'people-detail__heading', text: i18n.t('accuse.explanation') }),
        el('p', { text: i18n.lt(solution.explanation) }),
      ),
      this.attemptsView(),
    );
  }

  private attemptsView(): HTMLElement | null {
    const { i18n } = this.ctx;
    const attempts = this.session.store.getState().accusation.attempts;
    if (attempts.length === 0) return null;
    return el(
      'section',
      { class: 'accuse__section' },
      el('h3', { class: 'people-detail__heading', text: i18n.t('accuse.attempts') }),
      ...attempts.map((attempt) => {
        const who = this.session.caseData.characters.find((c) => c.id === attempt.culpritId);
        return el(
          'div',
          { class: 'accuse-attempt' },
          el('span', { class: 'accuse-attempt__name', text: who?.name ?? attempt.culpritId }),
          el('span', {
            class: `tag${attempt.correct ? ' tag--gold' : ''}`,
            text: attempt.correct ? i18n.t('accuse.attemptSuccess') : i18n.t('accuse.attemptFail'),
          }),
        );
      }),
    );
  }
}
