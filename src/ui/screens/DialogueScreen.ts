/**
 * Dialogue — sorgu odası.
 * Teknik not: Diyalog akışı tamamen JSON düğüm grafından okunur; ekran
 * yalnızca "aktif düğümü göster, seçimleri sun" der. İleride AI destekli
 * NPC, aynı DialogueNode sözleşmesini üreterek bu ekrana takılabilir —
 * UI'da tek satır değişmez.
 *
 * Gerçekçilik katmanı tamamen sunumdur, state'e sızmaz: NPC önce "düşünür"
 * (nokta animasyonu), cevap daktilo efektiyle akar (tıklayınca atlanır),
 * daha önce sorulmuş sorular soluklaşır ve tekrarında NPC bunu belli eden
 * bir ön ekle cevap verir. Düğüm etkileri (delil açma vb.) cevap ekranda
 * tamamlanınca gönderilir ki bildirimler konuşmanın önüne geçmesin;
 * yarıda çıkılırsa onExit aynı etkileri tamamlar — hiçbir kilit kaybolmaz.
 */

import { CaseScreen } from '../CaseShell';
import { el } from '../../core/dom';
import type { AppContext } from '../AppContext';
import type { ScreenParams } from '../../core/ScreenManager';
import type { DialogueData, DialogueNode } from '../../engine/types';
import { avatar } from '../components/Avatar';
import { evaluateCondition } from '../../engine/conditions';

/** ms cinsinden: taban düşünme + metin uzunluğuna göre ek (üst sınırlı). */
const THINK_BASE_MS = 550;
const THINK_PER_CHAR_MS = 6;
const THINK_MAX_MS = 1500;
const THINK_REPEAT_MS = 300;
const TYPE_TICK_MS = 20;
const TYPE_CHARS_PER_TICK = 2;
const REPEAT_PREFIX_COUNT = 3;

export class DialogueScreen extends CaseScreen {
  private characterId = '';
  /** Sorgu bitince dönülecek ekran — dünyadan gelindiyse dünyaya. */
  private returnTo = 'people';
  private dialogue: DialogueData | null = null;
  private currentNodeId = '';
  private logEl!: HTMLElement;
  private choicesEl!: HTMLElement;
  private timer: number | null = null;
  private skip: (() => void) | null = null;
  private pendingEffects: (() => void) | null = null;

  constructor(ctx: AppContext) {
    super(ctx, 'people');
  }

  override onEnter(params: ScreenParams): void {
    this.characterId = params.characterId ?? '';
    this.returnTo = params.from === 'world' ? 'world' : 'people';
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
    this.logEl = el('div', { class: 'dialogue-log', onClick: () => this.skip?.() });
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

  override onExit(): void {
    this.clearTimer();
    // Yarıda kesilen cevabın etkileri kaybolmasın.
    this.flushEffects();
  }

  private node(id: string): DialogueNode | undefined {
    return this.dialogue?.nodes.find((n) => n.id === id);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private flushEffects(): void {
    const effects = this.pendingEffects;
    this.pendingEffects = null;
    effects?.();
  }

  private enterNode(nodeId: string): void {
    const node = this.node(nodeId);
    if (!node) return;
    this.currentNodeId = nodeId;
    const { i18n } = this.ctx;

    // Tekrar kontrolü, visit aksiyonundan ÖNCE okunmalı.
    const visited = this.session.store.getState().dialogues[this.characterId]?.visitedNodes ?? [];
    const isRepeat = visited.includes(nodeId);

    // Ziyaret aksiyonu: koşul sistemi ve kayıt bunun üzerinden ilerler.
    this.session.dispatch({ type: 'dialogue/visit', characterId: this.characterId, nodeId });
    // Doğrudan etkiler (delil açma vb.) cevap ekranda bitince gönderilir —
    // "Yeni delil" bildirimi NPC daha konuşurken düşmesin (bkz. dosya notu).
    this.pendingEffects = () => {
      for (const evidenceId of node.effects?.unlockEvidence ?? []) {
        this.session.dispatch({ type: 'evidence/unlock', evidenceId });
      }
      for (const secretId of node.effects?.revealSecrets ?? []) {
        this.session.dispatch({ type: 'secret/reveal', secretId });
      }
    };

    this.choicesEl.replaceChildren();
    const isNarrator = node.speaker === 'narrator';
    let text = i18n.lt(node.text);

    if (isNarrator) {
      // Sahne betimlemesi düşünmez — anında düşer.
      this.logEl.append(
        el('div', { class: 'dialogue-line dialogue-line--narrator' }, el('p', { text })),
      );
      this.scrollLog();
      this.finishNode(node);
      return;
    }

    // Ön ek yalnızca gerçek cevap düğümlerine — hub gibi çok seçenekli
    // "menü" düğümleri her dönüşte "az önce söyledim" dememeli.
    const isAnswerNode = node.choices.length <= 2;
    if (isRepeat && isAnswerNode) text = `${this.repeatPrefix(nodeId)} ${text}`;

    const p = el('p');
    const line = el('div', { class: 'dialogue-line' }, p);
    const dots = el(
      'span',
      { class: 'dialogue-typing' },
      el('span'),
      el('span'),
      el('span'),
    );
    p.append(dots);
    this.logEl.append(line);
    this.scrollLog();

    const thinkMs = isRepeat
      ? THINK_REPEAT_MS
      : Math.min(THINK_BASE_MS + text.length * THINK_PER_CHAR_MS, THINK_MAX_MS);

    const finishTyping = () => {
      this.clearTimer();
      this.skip = null;
      p.textContent = text;
      this.scrollLog();
      this.finishNode(node);
    };
    this.skip = finishTyping;

    this.timer = window.setTimeout(() => {
      dots.remove();
      let shown = 0;
      const tick = () => {
        shown = Math.min(shown + TYPE_CHARS_PER_TICK, text.length);
        p.textContent = text.slice(0, shown);
        this.scrollLog();
        if (shown < text.length) {
          this.timer = window.setTimeout(tick, TYPE_TICK_MS);
        } else {
          finishTyping();
        }
      };
      tick();
    }, thinkMs);
  }

  /** Aynı soru tekrarında NPC'nin bunu belli eden ön eki (deterministik seçim). */
  private repeatPrefix(nodeId: string): string {
    const index = (nodeId.length + (nodeId.charCodeAt(0) || 0)) % REPEAT_PREFIX_COUNT;
    return this.ctx.i18n.t(`dialogue.repeat${index}`);
  }

  /** Cevap ekranda tamamlandı: etkiler gönderilir, seçimler açılır. */
  private finishNode(node: DialogueNode): void {
    this.flushEffects();
    this.renderChoices(node);
  }

  private scrollLog(): void {
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  private renderChoices(node: DialogueNode): void {
    const { i18n } = this.ctx;
    const state = this.session.store.getState();
    const visited = state.dialogues[this.characterId]?.visitedNodes ?? [];
    this.choicesEl.replaceChildren();

    const available = node.choices.filter((c) => !c.requires || evaluateCondition(c.requires, state));
    if (available.length === 0) {
      this.choicesEl.append(
        el('button', {
          class: 'btn btn--primary',
          text: i18n.t('dialogue.end'),
          onClick: () => {
            this.session.dispatch({ type: 'dialogue/complete', characterId: this.characterId });
            this.ctx.screens.navigate(this.returnTo);
          },
        }),
      );
      return;
    }
    for (const choice of available) {
      const asked = Boolean(choice.next && visited.includes(choice.next));
      this.choicesEl.append(
        el('button', {
          class: `dialogue-choice${asked ? ' dialogue-choice--asked' : ''}`,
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
