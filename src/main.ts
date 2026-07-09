/**
 * Composition Root.
 * Teknik not: Uygulamadaki TÜM nesne kurulumu ve bağımlılık bağlama burada,
 * tek noktada yapılır. Hiçbir modül global singleton'a uzanmaz; herkes
 * ihtiyacını constructor'dan alır. Bu, sistemlerin bağımsız kalmasının ve
 * ileride farklı platform kabuklarına (Steam/Electron, mobil) taşınmanın
 * anahtarıdır.
 */

import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';
import './styles/board.css';
import './styles/world.css';

import { I18n } from './core/I18n';
import { SaveSystem } from './core/SaveSystem';
import { ScreenManager } from './core/ScreenManager';
import { ToastManager } from './core/Toast';
import { CaseLibrary } from './engine/CaseLibrary';
import { GameSession } from './engine/GameSession';
import { createInitialState } from './engine/state';
import { LocalTransport } from './net/Transport';
import type { AppContext } from './ui/AppContext';
import type { Locale } from './i18n/strings';

import { MainMenuScreen } from './ui/screens/MainMenuScreen';
import { CaseSelectScreen } from './ui/screens/CaseSelectScreen';
import { SettingsScreen } from './ui/screens/SettingsScreen';
import { MultiplayerScreen } from './ui/screens/MultiplayerScreen';
import { DashboardScreen } from './ui/screens/DashboardScreen';
import { BoardScreen } from './ui/screens/BoardScreen';
import { EvidenceScreen } from './ui/screens/EvidenceScreen';
import { TimelineScreen } from './ui/screens/TimelineScreen';
import { PeopleScreen } from './ui/screens/PeopleScreen';
import { DialogueScreen } from './ui/screens/DialogueScreen';
import { NotebookScreen } from './ui/screens/NotebookScreen';
import { AccusationScreen } from './ui/screens/AccusationScreen';
import { WorldScreen } from './ui/screens/WorldScreen';

function boot(): void {
  const root = document.getElementById('app');
  if (!root) throw new Error('#app kök elementi bulunamadı');

  const save = new SaveSystem();
  const globals = save.loadGlobals();
  const i18n = new I18n(globals.locale as Locale);
  const screens = new ScreenManager(root);
  const toasts = new ToastManager(document.body);
  const library = new CaseLibrary();

  const ctx: AppContext = {
    i18n,
    save,
    screens,
    toasts,
    library,
    session: null,
    roomCode: null,

    async startCase(caseId, opts = {}) {
      ctx.endSession();
      const { data, dialogues } = await library.loadCase(caseId);

      if (opts.fresh) save.deleteCaseState(caseId);
      // Online katılımda host snapshot'ı yerel kaydın önüne geçer —
      // herkes aynı deterministik başlangıçtan replay eder.
      const state =
        opts.online?.state ?? save.loadCaseState(caseId) ?? createInitialState(caseId, Date.now());

      const transport =
        opts.online?.transport ?? new LocalTransport({ id: 'p1', name: 'Dedektif', color: 210 });
      const session = new GameSession(data, dialogues, state, transport, save);

      if (opts.online) {
        ctx.roomCode = opts.online.code;
        // Snapshot sonrası birikmiş aksiyonları replay et (geç katılım).
        for (const action of opts.online.log) session.store.apply(action);
        opts.online.transport.onPlayer((kind, player) => {
          toasts.show(i18n.t(kind === 'join' ? 'mp.playerJoined' : 'mp.playerLeft', { name: player.name }), 'users');
        });
        opts.online.transport.onStatus((status) => {
          toasts.show(i18n.t(status === 'reconnecting' ? 'mp.reconnecting' : 'mp.reconnected'), 'wifi');
        });
        opts.online.transport.onClose(() => {
          toasts.show(i18n.t('mp.disconnected'), 'wifi');
          ctx.endSession();
          screens.navigate('main-menu');
        });
        // Test/teşhis kancası: konsoldan bağlantıya erişim (simulateDrop vb.)
        (window as unknown as { __cfNet?: unknown }).__cfNet = opts.online.transport;
      }

      // Motor olaylarını oyuncu bildirimine çevir — UI ekranlarından bağımsız.
      session.store.on('unlocked', (report) => {
        for (const ev of report.evidence) toasts.show(i18n.t('toast.newEvidence', { title: i18n.lt(ev.title) }), 'box');
        for (const event of report.events) toasts.show(i18n.t('toast.newEvent', { title: i18n.lt(event.title) }), 'clock');
        for (const objective of report.objectives)
          toasts.show(i18n.t('toast.objectiveDone', { title: i18n.lt(objective.title) }), 'check');
        if (report.secrets.length > 0) toasts.show(i18n.t('toast.secretRevealed'), 'eye');
      });

      ctx.session = session;
      session.flushSave();
      save.saveGlobals({ ...save.loadGlobals(), lastCaseId: caseId });
      // Dünya-öncelikli sunum (Faz 8): sahnesi olan vaka mekânda başlar.
      screens.navigate(data.world ? 'world' : 'dashboard');
    },

    endSession() {
      if (ctx.session) {
        ctx.session.dispose();
        ctx.session = null;
      }
      ctx.roomCode = null;
    },

    requireSession() {
      if (!ctx.session) {
        screens.navigate('main-menu');
        throw new Error('Aktif vaka oturumu yok');
      }
      return ctx.session;
    },
  };

  // Ekran kayıtları — factory'ler lazy çalışır, yalnızca aktif ekran yaşar.
  screens.register('main-menu', () => new MainMenuScreen(ctx));
  screens.register('case-select', () => new CaseSelectScreen(ctx));
  screens.register('settings', () => new SettingsScreen(ctx));
  screens.register('multiplayer', () => new MultiplayerScreen(ctx));
  screens.register('dashboard', () => new DashboardScreen(ctx));
  screens.register('board', () => new BoardScreen(ctx));
  screens.register('evidence', () => new EvidenceScreen(ctx));
  screens.register('timeline', () => new TimelineScreen(ctx));
  screens.register('people', () => new PeopleScreen(ctx));
  screens.register('dialogue', () => new DialogueScreen(ctx));
  screens.register('notebook', () => new NotebookScreen(ctx));
  screens.register('accuse', () => new AccusationScreen(ctx));
  screens.register('world', () => new WorldScreen(ctx));

  screens.navigate('main-menu');
}

boot();
