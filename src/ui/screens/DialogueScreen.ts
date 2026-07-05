/**
 * Dialogue — sorgu odası.
 * Teknik not: Diyalog akışı tamamen JSON düğüm grafından okunur; ekran
 * yalnızca "aktif düğümü göster, seçimleri sun" der. İleride AI destekli
 * NPC, aynı DialogueNode sözleşmesini üreterek bu ekrana takılabilir —
 * UI'da tek satır değişmez.
 */

import { CaseScreen } from '../CaseShell';
import { el } from '../../core/dom';
import type { AppContext } from '../AppContext';
import type { ScreenParams } from '../../core/ScreenManager';
import type { DialogueData, DialogueNode } from '../../engine/types';
import { avatar } from '../components/Avatar';
import { evaluateCondition } from '../../engine/conditions';

export class DialogueScreen extends CaseScreen {
  private characterId = '';
  private dialogue: DialogueData | null = null;
  private currentNodeId = '';
  private logEl!: HTMLElement;
  private choicesEl!: HTMLElement;

  constructor(ctx: AppContext) {
    super(ctx, 'people');
  }

  override onEnter(params: ScreenParams): void {
    this.characterId = params.characterId ?? '';
    const character = this.session.caseData.characters.find((c) => c.id === this.characterId);
    if (!character?.dialogueId) {
      this.ctx.screens.navigate('people');
      return;
    }
    this.dialogue = this.session.dialogues.get(character.dialogueId) ?? null;
    if (!this.dialogue) {
      this.ctx.screens.navigate('people');
      return;
    }

    const { i18n } = this.ctx;
    this.logEl = el('div', { class: 'dialogue-log' });
    this.choicesEl = el('div', { class: 'dialogue-choices' });
    this.content.append(
      el(
        'div',
        { class: 'dialogue-layout' },
        el(
          'aside',
          { class: 'dialogue-side' },
          avatar(character.portrait, 'lg'),
          el('h2', { class: 'dialogue-side__name', text: character.name }),
          el('p', { class: 'dialogue-side__role', text: i18n.t(`people.${character.role}`) }),
          el('span', { class: 'tag tag--gold', text: i18n.t('dialogue.interrogation') }),
        ),
        el('div', { class: 'dialogue-main' }, this.logEl, this.choicesEl),
      ),
    );
    this.enterNode(this.dialogue.start);
  }

  private node(id: string): DialogueNode | undefined {
    return this.dialogue?.nodes.find((n) => n.id === id);
  }

  private enterNode(nodeId: string): void {
    const node = this.node(nodeId);
    if (!node) return;
    this.currentNodeId = nodeId;

    // Ziyaret aksiyonu: koşul sistemi ve kayıt bunun üzerinden ilerler.
    this.session.dispatch({ type: 'dialogue/visit', characterId: this.characterId, nodeId });
    // Doğrudan etkiler: koşullardan bağımsız içgüdüsel içerik tasarımı ve
    // gelecekteki AI-NPC'ler için (AI'nin ürettiği düğüm koşulla referanslanamaz).
    for (const evidenceId of node.effects?.unlockEvidence ?? []) {
      this.session.dispatch({ type: 'evidence/unlock', evidenceId });
    }
    for (const secretId of node.effects?.revealSecrets ?? []) {
      this.session.dispatch({ type: 'secret/reveal', secretId });
    }

    this.appendLine(node);
    this.renderChoices(node);
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  private appendLine(node: DialogueNode): void {
    const { i18n } = this.ctx;
    const isNarrator = node.speaker === 'narrator';
    this.logEl.append(
      el(
        'div',
        { class: `dialogue-line${isNarrator ? ' dialogue-line--narrator' : ''}` },
        el('p', { text: i18n.lt(node.text) }),
      ),
    );
  }

  private renderChoices(node: DialogueNode): void {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();
    this.choicesEl.replaceChildren();

    const available = node.choices.filter((c) => !c.requires || evaluateCondition(c.requires, state));
    if (available.length === 0) {
      this.choicesEl.append(
        el('button', {
          class: 'btn btn--primary',
          text: i18n.t('dialogue.end'),
          onClick: () => {
            this.session.dispatch({ type: 'dialogue/complete', characterId: this.characterId });
            this.ctx.screens.navigate('people');
          },
        }),
      );
      return;
    }
    for (const choice of available) {
      this.choicesEl.append(
        el('button', {
          class: 'dialogue-choice',
          text: i18n.lt(choice.text),
          onClick: () => {
            this.logEl.append(el('div', { class: 'dialogue-line dialogue-line--player' }, el('p', { text: i18n.lt(choice.text) })));
            if (choice.next) {
              this.enterNode(choice.next);
            } else {
              this.renderChoices({ ...this.node(this.currentNodeId)!, choices: [] });
            }
          },
        }),
      );
    }
  }
}
