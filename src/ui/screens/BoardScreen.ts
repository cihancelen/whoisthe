/**
 * Investigation Board — oyunun kalbi.
 * Teknik not: Pano tek bir "world" katmanını CSS transform ile kaydırıp
 * ölçekler (GPU-dostu, 60 FPS). Kart sürükleme sırasında store'a hiç
 * dokunulmaz; yalnızca bırakınca tek bir `board/movePin` aksiyonu gider.
 * Böylece hem kayıt sistemi hem gelecekteki ağ katmanı gereksiz trafikten
 * korunur. İpler SVG path'tir; görünmez kalın bir "hit" path tıklamayı
 * kolaylaştırır.
 */

import { CaseScreen } from '../CaseShell';
import { el, svgIcon, clear } from '../../core/dom';
import { ICONS, type IconName } from '../icons';
import type { AppContext } from '../AppContext';
import { BOARD } from '../../core/constants';
import { uid, type BoardPin, type BoardView, type PinKind } from '../../engine/state';
import type { EvidenceType } from '../../engine/types';
import { avatar } from '../components/Avatar';

const EVIDENCE_ICON: Record<EvidenceType, IconName> = {
  document: 'file',
  photo: 'photo',
  physical: 'box',
  forensic: 'flask',
  testimony: 'quote',
  digital: 'chip',
};

interface DragState {
  pointerId: number;
  pinId: string;
  el: HTMLElement;
  startX: number;
  startY: number;
  pinStartX: number;
  pinStartY: number;
}

export class BoardScreen extends CaseScreen {
  private viewport!: HTMLElement;
  private world!: HTMLElement;
  private stringsSvg!: SVGSVGElement;
  private tempPath: SVGPathElement | null = null;
  private trayEl!: HTMLElement;
  private hintEl!: HTMLElement;

  private view: BoardView;
  private drag: DragState | null = null;
  private panPointer: number | null = null;
  private panStart = { x: 0, y: 0, viewX: 0, viewY: 0 };
  private pinchPointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartScale = 1;
  private connectFrom: string | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(ctx: AppContext) {
    super(ctx, 'board');
    this.view = { ...this.session.store.getState().board.view };
    if (this.view.scale <= 0) this.view.scale = 1;
    this.build();
    this.renderPins();
    this.unsubscribe = this.session.store.on('changed', ({ action }) => {
      // Kendi sürüklememizin sonucu zaten DOM'da; diğer her değişimde tazele.
      if (action.type !== 'board/setView') this.renderPins();
    });
  }

  override onExit(): void {
    this.unsubscribe?.();
    document.removeEventListener('keydown', this.onKeydown);
    document.querySelector('.board-popover')?.remove();
    this.session.dispatch({ type: 'board/setView', view: { ...this.view } });
  }

  // ------------------------------------------------------------------ yapı

  private build(): void {
    const { i18n } = this.ctx;

    this.hintEl = el('div', { class: 'board-hint', text: i18n.t('board.hint') });
    this.world = el('div', { class: 'board-world' });
    this.world.style.width = `${BOARD.WORLD_WIDTH}px`;
    this.world.style.height = `${BOARD.WORLD_HEIGHT}px`;

    this.stringsSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.stringsSvg.classList.add('board-strings');
    this.stringsSvg.setAttribute('width', String(BOARD.WORLD_WIDTH));
    this.stringsSvg.setAttribute('height', String(BOARD.WORLD_HEIGHT));
    this.world.append(this.stringsSvg);

    this.viewport = el('div', { class: 'board-viewport' }, this.world);
    this.trayEl = el('aside', { class: 'board-tray' });

    const toolbar = el(
      'div',
      { class: 'board-toolbar' },
      this.hintEl,
      el(
        'button',
        {
          class: 'icon-btn',
          title: i18n.t('board.zoomReset'),
          onClick: () => {
            this.view = { x: 0, y: 0, scale: 1 };
            this.applyView();
          },
        },
        svgIcon(ICONS.eye, 18),
      ),
    );

    this.content.append(el('div', { class: 'board-layout' }, el('div', { class: 'board-main' }, toolbar, this.viewport), this.trayEl));
    this.content.classList.add('case-shell__content--flush');

    this.bindViewportEvents();
    this.applyView();
    this.renderTray();

    // İlk ziyaret (kaydedilmiş görünüm yoksa): panonun merkezine odaklan.
    requestAnimationFrame(() => {
      if (this.view.x === 0 && this.view.y === 0 && this.view.scale === 1) {
        const rect = this.viewport.getBoundingClientRect();
        if (rect.width > 0) {
          this.view.x = rect.width / 2 - BOARD.WORLD_WIDTH / 2;
          this.view.y = rect.height / 2 - BOARD.WORLD_HEIGHT / 2;
          this.applyView();
        }
      }
    });
  }

  // ------------------------------------------------------- pan / zoom / ip

  private bindViewportEvents(): void {
    const vp = this.viewport;

    vp.addEventListener('pointerdown', (e) => {
      if (e.target !== vp && e.target !== this.world && e.target !== this.stringsSvg) return;
      if (this.connectFrom) {
        this.cancelConnect();
        return;
      }
      this.pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinchPointers.size === 2) {
        const [a, b] = [...this.pinchPointers.values()];
        this.pinchStartDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        this.pinchStartScale = this.view.scale;
        this.panPointer = null;
        return;
      }
      this.panPointer = e.pointerId;
      this.panStart = { x: e.clientX, y: e.clientY, viewX: this.view.x, viewY: this.view.y };
      vp.setPointerCapture(e.pointerId);
    });

    vp.addEventListener('pointermove', (e) => {
      if (this.pinchPointers.has(e.pointerId)) {
        this.pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pinchPointers.size === 2) {
          const [a, b] = [...this.pinchPointers.values()];
          const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
          if (this.pinchStartDist > 0) {
            this.setScale((this.pinchStartScale * dist) / this.pinchStartDist, midpoint(a!, b!, vp));
          }
          return;
        }
      }
      if (this.panPointer === e.pointerId) {
        this.view.x = this.panStart.viewX + (e.clientX - this.panStart.x);
        this.view.y = this.panStart.viewY + (e.clientY - this.panStart.y);
        this.applyView();
      }
      if (this.connectFrom && this.tempPath) {
        const world = this.clientToWorld(e.clientX, e.clientY);
        const from = this.pinCenter(this.connectFrom);
        if (from) this.tempPath.setAttribute('d', stringPath(from.x, from.y, world.x, world.y));
      }
    });

    const endPointer = (e: PointerEvent) => {
      this.pinchPointers.delete(e.pointerId);
      if (this.panPointer === e.pointerId) {
        this.panPointer = null;
        this.session.dispatch({ type: 'board/setView', view: { ...this.view } });
      }
    };
    vp.addEventListener('pointerup', endPointer);
    vp.addEventListener('pointercancel', endPointer);

    vp.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * BOARD.ZOOM_STEP);
        const rect = vp.getBoundingClientRect();
        this.setScale(this.view.scale * factor, { x: e.clientX - rect.left, y: e.clientY - rect.top });
      },
      { passive: false },
    );

    document.addEventListener('keydown', this.onKeydown);
  }

  private onKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') this.cancelConnect();
  };

  private setScale(next: number, around: { x: number; y: number }): void {
    const scale = Math.min(BOARD.MAX_ZOOM, Math.max(BOARD.MIN_ZOOM, next));
    // İmleç altındaki dünya noktası sabit kalsın:
    const worldX = (around.x - this.view.x) / this.view.scale;
    const worldY = (around.y - this.view.y) / this.view.scale;
    this.view.scale = scale;
    this.view.x = around.x - worldX * scale;
    this.view.y = around.y - worldY * scale;
    this.applyView();
  }

  private applyView(): void {
    this.world.style.transform = `translate(${this.view.x}px, ${this.view.y}px) scale(${this.view.scale})`;
  }

  private clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.viewport.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.view.x) / this.view.scale,
      y: (clientY - rect.top - this.view.y) / this.view.scale,
    };
  }

  // ----------------------------------------------------------------- pinler

  private renderPins(): void {
    const state = this.session.store.getState();
    this.world.querySelectorAll('.board-pin').forEach((n) => n.remove());
    for (const pin of state.board.pins) {
      this.world.append(this.buildPinEl(pin));
    }
    this.renderStrings();
    this.renderTray();
  }

  private buildPinEl(pin: BoardPin): HTMLElement {
    const { i18n } = this.ctx;
    const card = el('div', { class: `board-pin board-pin--${pin.kind}`, dataset: { pinId: pin.id } });
    card.style.left = `${pin.x}px`;
    card.style.top = `${pin.y}px`;
    card.style.width = `${BOARD.PIN_WIDTH}px`;

    const head = el('button', {
      class: 'board-pin__head',
      title: i18n.t('board.connect'),
      onClick: (e) => {
        e.stopPropagation();
        this.startConnect(pin.id);
      },
    });

    const removeBtn = el(
      'button',
      {
        class: 'board-pin__remove icon-btn',
        title: i18n.t('board.removePin'),
        onClick: (e) => {
          e.stopPropagation();
          this.session.dispatch({ type: 'board/removePin', pinId: pin.id });
        },
      },
      svgIcon(ICONS.x, 12),
    );

    card.append(head, this.pinContent(pin), removeBtn);

    card.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      if (this.connectFrom) {
        this.finishConnect(pin.id);
        return;
      }
      e.stopPropagation();
      card.setPointerCapture(e.pointerId);
      this.drag = {
        pointerId: e.pointerId,
        pinId: pin.id,
        el: card,
        startX: e.clientX,
        startY: e.clientY,
        pinStartX: pin.x,
        pinStartY: pin.y,
      };
      card.classList.add('board-pin--dragging');
    });
    card.addEventListener('pointermove', (e) => {
      if (!this.drag || this.drag.pointerId !== e.pointerId) return;
      const dx = (e.clientX - this.drag.startX) / this.view.scale;
      const dy = (e.clientY - this.drag.startY) / this.view.scale;
      const x = clamp(this.drag.pinStartX + dx, 0, BOARD.WORLD_WIDTH - BOARD.PIN_WIDTH);
      const y = clamp(this.drag.pinStartY + dy, 0, BOARD.WORLD_HEIGHT - 120);
      this.drag.el.style.left = `${x}px`;
      this.drag.el.style.top = `${y}px`;
      this.renderStrings(this.drag.pinId, { x, y });
    });
    const endDrag = (e: PointerEvent) => {
      if (!this.drag || this.drag.pointerId !== e.pointerId) return;
      const { pinId } = this.drag;
      card.classList.remove('board-pin--dragging');
      const x = parseFloat(card.style.left);
      const y = parseFloat(card.style.top);
      this.drag = null;
      this.session.dispatch({ type: 'board/movePin', pinId, x, y });
    };
    card.addEventListener('pointerup', endDrag);
    card.addEventListener('pointercancel', endDrag);
    return card;
  }

  private pinContent(pin: BoardPin): HTMLElement {
    const { i18n } = this.ctx;
    const { caseData } = this.session;
    switch (pin.kind) {
      case 'evidence': {
        const ev = caseData.evidence.find((e) => e.id === pin.refId);
        if (!ev) return el('div', { class: 'board-pin__body', text: pin.refId });
        return el(
          'div',
          { class: 'board-pin__body' },
          el('div', { class: 'board-pin__icon' }, svgIcon(ICONS[EVIDENCE_ICON[ev.type]], 20)),
          el('div', { class: 'board-pin__title', text: i18n.lt(ev.title) }),
          el('div', { class: 'board-pin__tag', text: i18n.t(`evidence.type.${ev.type}`) }),
        );
      }
      case 'character':
      case 'victim': {
        const person =
          pin.kind === 'victim' ? caseData.victim : caseData.characters.find((c) => c.id === pin.refId);
        if (!person) return el('div', { class: 'board-pin__body', text: pin.refId });
        const roleKey =
          pin.kind === 'victim'
            ? 'people.victim'
            : `people.${(person as { role: 'suspect' | 'witness' }).role}`;
        return el(
          'div',
          { class: 'board-pin__body board-pin__body--person' },
          avatar(person.portrait, 'md'),
          el('div', { class: 'board-pin__title', text: person.name }),
          el('div', { class: 'board-pin__tag', text: i18n.t(roleKey) }),
        );
      }
      case 'note': {
        const note = this.session.store.getState().notes.find((n) => n.id === pin.refId);
        return el('div', { class: 'board-pin__body board-pin__body--note' }, el('p', { text: note?.text ?? '…' }));
      }
    }
  }

  // ------------------------------------------------------------------ ipler

  private pinCenter(pinId: string, override?: { x: number; y: number }): { x: number; y: number } | null {
    const pin = this.session.store.getState().board.pins.find((p) => p.id === pinId);
    if (!pin) return null;
    const node = this.world.querySelector<HTMLElement>(`[data-pin-id="${pinId}"]`);
    const width = node?.offsetWidth ?? BOARD.PIN_WIDTH;
    const height = node?.offsetHeight ?? 100;
    const x = override?.x ?? pin.x;
    const y = override?.y ?? pin.y;
    return { x: x + width / 2, y: y + height / 2 };
  }

  private renderStrings(dragPinId?: string, dragPos?: { x: number; y: number }): void {
    const { connections } = this.session.store.getState().board;
    const svg = this.stringsSvg;
    svg.querySelectorAll('.board-string').forEach((n) => n.remove());

    for (const conn of connections) {
      const from = this.pinCenter(conn.fromPinId, conn.fromPinId === dragPinId ? dragPos : undefined);
      const to = this.pinCenter(conn.toPinId, conn.toPinId === dragPinId ? dragPos : undefined);
      if (!from || !to) continue;
      const d = stringPath(from.x, from.y, to.x, to.y);

      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.classList.add('board-string');
      if (conn.status === 'confirmed') group.classList.add('board-string--confirmed');

      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('d', d);
      hit.classList.add('board-string__hit');
      hit.setAttribute('stroke-width', String(BOARD.STRING_HIT_WIDTH));
      hit.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openConnectionPopover(conn.id, e.clientX, e.clientY);
      });

      const visible = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      visible.setAttribute('d', d);
      visible.classList.add('board-string__line');

      group.append(hit, visible);
      if (conn.label) {
        const mid = midPointOfString(from, to);
        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', String(mid.x));
        label.setAttribute('y', String(mid.y - 8));
        label.classList.add('board-string__label');
        label.textContent = conn.label;
        group.append(label);
      }
      svg.append(group);
    }
  }

  private startConnect(pinId: string): void {
    this.cancelConnect();
    this.connectFrom = pinId;
    this.hintEl.textContent = this.ctx.i18n.t('board.connecting');
    this.hintEl.classList.add('board-hint--active');
    this.tempPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this.tempPath.classList.add('board-string__temp');
    this.stringsSvg.append(this.tempPath);
  }

  private finishConnect(targetPinId: string): void {
    if (!this.connectFrom || this.connectFrom === targetPinId) {
      this.cancelConnect();
      return;
    }
    this.session.dispatch({
      type: 'board/addConnection',
      connection: { id: uid('conn'), fromPinId: this.connectFrom, toPinId: targetPinId, label: '', status: 'suspected' },
    });
    this.cancelConnect();
  }

  private cancelConnect(): void {
    this.connectFrom = null;
    this.tempPath?.remove();
    this.tempPath = null;
    this.hintEl.textContent = this.ctx.i18n.t('board.hint');
    this.hintEl.classList.remove('board-hint--active');
  }

  private openConnectionPopover(connectionId: string, clientX: number, clientY: number): void {
    document.querySelector('.board-popover')?.remove();
    const { i18n } = this.ctx;
    const conn = this.session.store.getState().board.connections.find((c) => c.id === connectionId);
    if (!conn) return;

    const labelInput = el('input', {
      class: 'input',
      attrs: { placeholder: i18n.t('board.labelPlaceholder'), value: conn.label, maxlength: '40' },
    }) as HTMLInputElement;
    labelInput.addEventListener('change', () => {
      this.session.dispatch({ type: 'board/setConnectionLabel', connectionId, label: labelInput.value.trim() });
    });

    const statusBtn = el('button', {
      class: `btn ${conn.status === 'confirmed' ? 'btn--primary' : 'btn--ghost'}`,
      text: conn.status === 'confirmed' ? i18n.t('board.confirmed') : i18n.t('board.suspected'),
      onClick: () => {
        this.session.dispatch({
          type: 'board/setConnectionStatus',
          connectionId,
          status: conn.status === 'confirmed' ? 'suspected' : 'confirmed',
        });
        popover.remove();
      },
    });

    const deleteBtn = el(
      'button',
      {
        class: 'icon-btn icon-btn--danger',
        title: i18n.t('common.delete'),
        onClick: () => {
          this.session.dispatch({ type: 'board/removeConnection', connectionId });
          popover.remove();
        },
      },
      svgIcon(ICONS.trash, 16),
    );

    const popover = el('div', { class: 'board-popover' }, labelInput, el('div', { class: 'board-popover__row' }, statusBtn, deleteBtn));
    popover.style.left = `${Math.min(clientX, window.innerWidth - 260)}px`;
    popover.style.top = `${Math.min(clientY + 8, window.innerHeight - 120)}px`;
    document.body.append(popover);

    const dismiss = (e: PointerEvent) => {
      if (!popover.contains(e.target as Node)) {
        popover.remove();
        document.removeEventListener('pointerdown', dismiss);
      }
    };
    window.setTimeout(() => document.addEventListener('pointerdown', dismiss), 0);
  }

  // ------------------------------------------------------------------ tepsi

  private renderTray(): void {
    const { i18n } = this.ctx;
    const { caseData } = this.session;
    const state = this.session.store.getState();
    const pinnedRefs = new Set(state.board.pins.map((p) => `${p.kind}:${p.refId}`));

    interface TrayItem {
      kind: PinKind;
      refId: string;
      label: string;
      icon: IconName | null;
    }
    const items: TrayItem[] = [];
    if (!pinnedRefs.has(`victim:${caseData.victim.id}`)) {
      items.push({ kind: 'victim', refId: caseData.victim.id, label: caseData.victim.name, icon: 'users' });
    }
    for (const character of caseData.characters) {
      if (!pinnedRefs.has(`character:${character.id}`))
        items.push({ kind: 'character', refId: character.id, label: character.name, icon: 'users' });
    }
    for (const evidenceId of state.unlockedEvidence) {
      const ev = caseData.evidence.find((e) => e.id === evidenceId);
      if (ev && !pinnedRefs.has(`evidence:${ev.id}`))
        items.push({ kind: 'evidence', refId: ev.id, label: i18n.lt(ev.title), icon: EVIDENCE_ICON[ev.type] });
    }
    for (const note of state.notes) {
      if (!pinnedRefs.has(`note:${note.id}`))
        items.push({ kind: 'note', refId: note.id, label: note.text.slice(0, 40), icon: 'notebook' });
    }

    clear(this.trayEl);
    this.trayEl.append(
      el('div', { class: 'board-tray__title', text: i18n.t('board.tray') }),
      items.length === 0
        ? el('p', { class: 'board-tray__empty', text: i18n.t('board.trayEmpty') })
        : el(
            'div',
            { class: 'board-tray__list' },
            ...items.map((item) =>
              el(
                'button',
                { class: 'board-tray__item', onClick: () => this.addPin(item.kind, item.refId) },
                item.icon ? svgIcon(ICONS[item.icon], 16) : null,
                el('span', { text: item.label }),
                svgIcon(ICONS.plus, 14),
              ),
            ),
          ),
    );
  }

  private addPin(kind: PinKind, refId: string): void {
    const rect = this.viewport.getBoundingClientRect();
    const center = this.clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const scatter = () => (Math.random() - 0.5) * BOARD.NEW_PIN_SCATTER * 2;
    this.session.dispatch({
      type: 'board/addPin',
      pin: {
        id: uid('pin'),
        kind,
        refId,
        x: clamp(center.x - BOARD.PIN_WIDTH / 2 + scatter(), 0, BOARD.WORLD_WIDTH - BOARD.PIN_WIDTH),
        y: clamp(center.y - 60 + scatter(), 0, BOARD.WORLD_HEIGHT - 160),
      },
    });
  }
}

// ---------------------------------------------------------------- yardımcı

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Gerçek ip gibi hafif sarkan quadratic eğri. */
function stringPath(x1: number, y1: number, x2: number, y2: number): string {
  const mid = midPointOfString({ x: x1, y: y1 }, { x: x2, y: y2 });
  return `M ${x1} ${y1} Q ${mid.x} ${mid.y + BOARD.STRING_SAG} ${x2} ${y2}`;
}

function midPointOfString(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + BOARD.STRING_SAG / 2 };
}

function midpoint(a: { x: number; y: number }, b: { x: number; y: number }, vp: HTMLElement): { x: number; y: number } {
  const rect = vp.getBoundingClientRect();
  return { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
}
