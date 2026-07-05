/**
 * Notebook — serbest notlar; her not panoya sabitlenebilir.
 */

import { CaseScreen } from '../CaseShell';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS } from '../icons';
import type { AppContext } from '../AppContext';
import { uid } from '../../engine/state';
import { BOARD } from '../../core/constants';

const NOTE_HUES = [48, 12, 205, 145, 285] as const;

export class NotebookScreen extends CaseScreen {
  private listEl: HTMLElement;
  private unsubscribe: () => void;

  constructor(ctx: AppContext) {
    super(ctx, 'notebook');
    const { i18n } = ctx;

    const input = el('textarea', {
      class: 'notebook-input',
      attrs: { placeholder: i18n.t('notebook.placeholder'), rows: '3', maxlength: '400' },
    }) as HTMLTextAreaElement;

    const addNote = () => {
      const text = input.value.trim();
      if (!text) return;
      this.session.dispatch({
        type: 'notebook/add',
        note: {
          id: uid('note'),
          text,
          createdAt: Date.now(),
          color: NOTE_HUES[this.session.store.getState().notes.length % NOTE_HUES.length] ?? 48,
        },
      });
      input.value = '';
      input.focus();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addNote();
    });

    this.listEl = el('div', { class: 'notebook-list' });
    this.content.append(
      el(
        'div',
        { class: 'notebook' },
        el('div', { class: 'screen-lead' }, el('h2', { class: 'screen-lead__title', text: i18n.t('notebook.title') })),
        el(
          'div',
          { class: 'notebook-compose' },
          input,
          el('button', { class: 'btn btn--primary', text: i18n.t('common.add'), onClick: addNote }),
        ),
        this.listEl,
      ),
    );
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

    if (state.notes.length === 0) {
      this.listEl.append(el('p', { class: 'notebook-empty', text: i18n.t('notebook.empty') }));
      return;
    }

    for (const note of [...state.notes].reverse()) {
      const pinned = state.board.pins.some((p) => p.kind === 'note' && p.refId === note.id);
      const textarea = el('textarea', { class: 'note-card__text', attrs: { rows: '3', maxlength: '400' } }) as HTMLTextAreaElement;
      textarea.value = note.text;
      textarea.addEventListener('change', () => {
        const text = textarea.value.trim();
        if (text) this.session.dispatch({ type: 'notebook/update', noteId: note.id, text });
      });

      this.listEl.append(
        el(
          'article',
          { class: 'note-card', style: { borderTopColor: `hsl(${note.color} 45% 55% / 0.75)` } },
          textarea,
          el(
            'footer',
            { class: 'note-card__footer' },
            el('time', { class: 'note-card__time', text: formatDate(note.createdAt, i18n.locale) }),
            el(
              'div',
              { class: 'note-card__actions' },
              el(
                'button',
                {
                  class: 'icon-btn',
                  title: i18n.t('notebook.pinToBoard'),
                  onClick: () => {
                    if (pinned) return;
                    this.session.dispatch({
                      type: 'board/addPin',
                      pin: {
                        id: uid('pin'),
                        kind: 'note',
                        refId: note.id,
                        x: BOARD.WORLD_WIDTH / 2 + (Math.random() - 0.5) * BOARD.NEW_PIN_SCATTER * 4,
                        y: BOARD.WORLD_HEIGHT / 2 + (Math.random() - 0.5) * BOARD.NEW_PIN_SCATTER * 4,
                      },
                    });
                    this.ctx.toasts.show(i18n.t('toast.pinnedToBoard'), 'pin');
                  },
                },
                svgIcon(pinned ? ICONS.check : ICONS.pin, 15),
              ),
              el(
                'button',
                {
                  class: 'icon-btn icon-btn--danger',
                  title: i18n.t('common.delete'),
                  onClick: () => this.session.dispatch({ type: 'notebook/remove', noteId: note.id }),
                },
                svgIcon(ICONS.trash, 15),
              ),
            ),
          ),
        ),
      );
    }
  }
}

function formatDate(timestamp: number, locale: string): string {
  return new Date(timestamp).toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
