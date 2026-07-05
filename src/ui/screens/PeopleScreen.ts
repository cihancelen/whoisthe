/**
 * Character Screen — şüpheliler ve tanıklar.
 * İfadeler ve sırlar koşullara bağlı görünür; sorgu DialogueScreen'e açılır.
 */

import { CaseScreen } from '../CaseShell';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS } from '../icons';
import type { AppContext } from '../AppContext';
import type { CharacterData } from '../../engine/types';
import { avatar } from '../components/Avatar';
import { evaluateCondition } from '../../engine/conditions';

export class PeopleScreen extends CaseScreen {
  private listEl: HTMLElement;
  private detailEl: HTMLElement;
  private selectedId: string | null = null;
  private unsubscribe: () => void;

  constructor(ctx: AppContext) {
    super(ctx, 'people');
    this.listEl = el('div', { class: 'people-list' });
    this.detailEl = el('div', { class: 'people-detail' });
    this.content.append(el('div', { class: 'people-layout' }, this.listEl, this.detailEl));
    this.selectedId = this.session.caseData.characters[0]?.id ?? null;
    this.render();
    this.unsubscribe = this.session.store.on('changed', () => this.render());
  }

  override onExit(): void {
    this.unsubscribe();
  }

  private render(): void {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();

    clear(this.listEl);
    for (const character of this.session.caseData.characters) {
      const interrogated = state.dialogues[character.id]?.completed ?? false;
      this.listEl.append(
        el(
          'button',
          {
            class: `person-item${this.selectedId === character.id ? ' person-item--active' : ''}`,
            onClick: () => {
              this.selectedId = character.id;
              this.render();
            },
          },
          avatar(character.portrait, 'md'),
          el(
            'div',
            { class: 'person-item__text' },
            el('div', { class: 'person-item__name', text: character.name }),
            el('div', { class: 'person-item__role', text: i18n.t(`people.${character.role}`) }),
          ),
          interrogated ? svgIcon(ICONS.check, 16) : null,
        ),
      );
    }

    clear(this.detailEl);
    const character = this.session.caseData.characters.find((c) => c.id === this.selectedId);
    if (character) this.detailEl.append(this.detail(character));
  }

  private detail(character: CharacterData): HTMLElement {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();
    const { caseData } = this.session;
    const interrogated = state.dialogues[character.id]?.completed ?? false;

    const nameOf = (id: string): string =>
      id === caseData.victim.id ? caseData.victim.name : (caseData.characters.find((c) => c.id === id)?.name ?? id);

    const statements = character.statements.filter(
      (s) => !s.unlockCondition || evaluateCondition(s.unlockCondition, state),
    );

    const section = (title: string, ...children: (HTMLElement | null)[]) =>
      el('section', { class: 'people-detail__section' }, el('h3', { class: 'people-detail__heading', text: title }), ...children);

    return el(
      'div',
      { class: 'person-profile' },
      el(
        'header',
        { class: 'person-profile__header' },
        avatar(character.portrait, 'lg'),
        el(
          'div',
          { class: 'person-profile__id' },
          el('h2', { class: 'person-profile__name', text: character.name }),
          el('p', {
            class: 'person-profile__sub',
            text: [
              i18n.t(`people.${character.role}`),
              character.occupation ? i18n.lt(character.occupation) : null,
              character.age ? `${character.age}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          }),
        ),
        character.dialogueId
          ? el(
              'button',
              {
                class: `btn ${interrogated ? 'btn--ghost' : 'btn--primary'}`,
                onClick: () => this.ctx.screens.navigate('dialogue', { characterId: character.id }),
              },
              svgIcon(ICONS.chat, 16),
              el('span', { text: interrogated ? i18n.t('people.interrogated') : i18n.t('people.interrogate') }),
            )
          : null,
      ),
      el('p', { class: 'person-profile__bio', text: i18n.lt(character.bio) }),
      section(
        i18n.t('people.relationships'),
        ...character.relationships.map((rel) =>
          el(
            'div',
            { class: 'relation' },
            el('span', { class: 'relation__who', text: nameOf(rel.characterId) }),
            el('span', { class: 'relation__type', text: i18n.lt(rel.type) }),
            el('span', { class: 'relation__desc', text: i18n.lt(rel.description) }),
          ),
        ),
      ),
      section(
        i18n.t('people.statements'),
        statements.length === 0 ? el('p', { class: 'muted', text: i18n.t('people.noStatements') }) : null,
        ...statements.map((statement) =>
          el('blockquote', { class: 'statement' }, svgIcon(ICONS.quote, 14), el('p', { text: i18n.lt(statement.text) })),
        ),
      ),
      character.secrets.length > 0
        ? section(
            i18n.t('people.secrets'),
            ...character.secrets.map((secret) => {
              const revealed = state.revealedSecrets.includes(secret.id);
              return el(
                'div',
                { class: `secret${revealed ? ' secret--revealed' : ''}` },
                svgIcon(revealed ? ICONS.eye : ICONS.lock, 14),
                el('p', { text: revealed ? i18n.lt(secret.text) : i18n.t('people.secretHidden') }),
              );
            }),
          )
        : null,
    );
  }
}
