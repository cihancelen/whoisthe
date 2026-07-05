/**
 * ScreenManager — ekran yaşam döngüsü ve geçişler.
 * Teknik not: Ekranlar factory ile lazy oluşturulur (Lazy Loading); yalnızca
 * aktif ekran DOM'da yaşar, çıkışta tamamen yok edilir. Bu, mobilde düşük
 * bellek kullanımı ve ekran başına tek sorumluluk sağlar.
 */

import { UI } from './constants';

export interface ScreenParams {
  [key: string]: string | undefined;
}

export abstract class Screen {
  /** Ekranın kök elementi — onEnter içinde oluşturulur. */
  abstract readonly el: HTMLElement;
  onEnter(_params: ScreenParams): void {}
  onExit(): void {}
}

type ScreenFactory = () => Screen;

export class ScreenManager {
  private factories = new Map<string, ScreenFactory>();
  private current: Screen | null = null;
  private currentName: string | null = null;

  constructor(private readonly root: HTMLElement) {}

  register(name: string, factory: ScreenFactory): void {
    this.factories.set(name, factory);
  }

  get activeScreen(): string | null {
    return this.currentName;
  }

  navigate(name: string, params: ScreenParams = {}): void {
    const factory = this.factories.get(name);
    if (!factory) {
      console.error(`[ScreenManager] Kayıtsız ekran: ${name}`);
      return;
    }
    if (this.current) {
      this.current.onExit();
      this.current.el.remove();
      this.current = null;
    }
    const screen = factory();
    this.current = screen;
    this.currentName = name;
    screen.onEnter(params);
    screen.el.classList.add('screen', 'screen--enter');
    this.root.replaceChildren(screen.el);
    window.setTimeout(() => screen.el.classList.remove('screen--enter'), UI.SCREEN_TRANSITION_MS);
  }
}
