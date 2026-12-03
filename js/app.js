/**
 * Pocket – Personal Finance Manager
 * Einstiegspunkt: Services verdrahten, Router, Navigation, Einstellungen anwenden.
 *
 * Daten werden dauerhaft und nur lokal am Gerät gespeichert (IndexedDB, siehe StorageManager).
 * Der Service Worker macht die App nach dem ersten Aufruf komplett offline nutzbar.
 */
import { StorageManager, Stores } from './storage/StorageManager.js';
import { LanguageService } from './services/LanguageService.js';
import { CurrencyService } from './services/CurrencyService.js';
import { ThemeService } from './services/ThemeService.js';
import { SettingsService } from './services/SettingsService.js';
import { SavingsImageService } from './services/SavingsImageService.js';
import { ProfileService } from './services/ProfileService.js';
import { CategoryService } from './services/CategoryService.js';
import { TransactionService } from './services/TransactionService.js';
import { BalanceService } from './services/BalanceService.js';
import { SavingsService } from './services/SavingsService.js';
import { StatisticsService } from './services/StatisticsService.js';
import { BudgetService } from './services/BudgetService.js';
import { ReviewService } from './services/ReviewService.js';
import { TipsService } from './services/TipsService.js';
import { DashboardService } from './services/DashboardService.js';
import { DeviceOrientationService } from './services/DeviceOrientationService.js';
import { DemoDataService } from './services/DemoDataService.js';
import { BackupService } from './services/BackupService.js';

import { DashboardView } from './views/DashboardView.js';
import { TransactionView } from './views/TransactionView.js';
import { TransactionFormView } from './views/TransactionFormView.js';
import { StatisticsView } from './views/StatisticsView.js';
import { SavingsView } from './views/SavingsView.js';
import { SavingsGoalView } from './views/SavingsGoalView.js';
import { ReviewView } from './views/ReviewView.js';
import { TipsView } from './views/TipsView.js';
import { SettingsView } from './views/SettingsView.js';
import { MoreView } from './views/MoreView.js';
import { esc, toast } from './views/ViewHelpers.js';

const ROUTES = [
  { pattern: /^\/?(home)?$/, tab: 'home', view: DashboardView },
  { pattern: /^\/transactions$/, tab: 'transactions', view: TransactionView },
  { pattern: /^\/statistics$/, tab: 'statistics', view: StatisticsView },
  { pattern: /^\/savings$/, tab: 'savings', view: SavingsView },
  { pattern: /^\/savings\/goal\/([\w-]+)$/, tab: 'savings', view: SavingsGoalView, keys: ['id'] },
  { pattern: /^\/more$/, tab: 'more', view: MoreView },
  { pattern: /^\/more\/review$/, tab: 'more', view: ReviewView },
  { pattern: /^\/more\/tips$/, tab: 'more', view: TipsView },
  { pattern: /^\/more\/settings$/, tab: 'more', view: SettingsView },
];

const TABS = [
  { id: 'home', href: '#/home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { id: 'transactions', href: '#/transactions', icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'statistics', href: '#/statistics', icon: 'M3 17l5-6 4 3 6-8 3 3M3 21h18' },
  { id: 'savings', href: '#/savings', icon: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM4.5 13c2.5-1.5 5-1.5 7.5 0s5 1.5 7.5 0' },
  { id: 'more', href: '#/more', icon: 'M5 12h.01M12 12h.01M19 12h.01' },
];

class PocketApp {
  constructor() {
    this.root = document.getElementById('app');
    this.main = document.getElementById('main');
    this.nav = document.getElementById('tabbar');
    this.fab = document.getElementById('fab');
    this.currentView = null;
    this.renderToken = 0;
    this.state = {}; // flüchtiger UI-Zustand (z. B. gewählter Zeitraum)
  }

  async init() {
    /* ---------- Services verdrahten ---------- */
    const storage = await new StorageManager().init();
    const language = new LanguageService('./js/translations');
    const currency = new CurrencyService(language);
    const theme = new ThemeService();
    const settings = new SettingsService(storage);
    const images = new SavingsImageService(storage);
    const profile = new ProfileService(settings, images);
    const categories = new CategoryService(storage, language);
    const transactions = new TransactionService(storage);
    const balance = new BalanceService(transactions, settings);
    const savings = new SavingsService(storage, images);
    const statistics = new StatisticsService(transactions, balance, savings);
    const budget = new BudgetService(storage, transactions);
    const review = new ReviewService(transactions, balance, statistics, savings);
    const tips = new TipsService(statistics, budget, categories);
    const dashboard = new DashboardService({
      balanceService: balance, transactionService: transactions, budgetService: budget, savingsService: savings,
      profileService: profile, categoryService: categories, statisticsService: statistics,
    });
    const orientation = new DeviceOrientationService();
    const demo = new DemoDataService({
      storage, transactionService: transactions, categoryService: categories, budgetService: budget,
      savingsService: savings, settingsService: settings,
    });

    const backup = new BackupService(storage);

    this.storage = storage;
    this.services = {
      settings, images, profile, categories, transactions, balance, savings, statistics,
      budget, review, tips, dashboard, orientation, theme, demo, backup,
    };

    const initial = await settings.getSettings();
    await language.init(initial.language);
    await categories.ensureDefaults();

    this.ctx = {
      t: (key, params) => language.t(key, params),
      language,
      currency,
      services: this.services,
      state: this.state,
      storage,
      router: { navigate: (hash) => { location.hash = hash; } },
      openTransactionForm: (id = null, defaults = {}) => new TransactionFormView(this.ctx, id, defaults).open(),
    };

    theme.addEventListener('themechange', (e) => this.#applyTheme(e.detail.theme));
    await this.#applySettings();

    /* ---------- Reaktionen auf Änderungen ---------- */
    storage.addEventListener('change', async (e) => {
      if (e.detail.stores.includes(Stores.SETTINGS)) await this.#applySettings();
      this.#scheduleRender();
    });
    window.addEventListener('hashchange', () => this.#render({ resetScroll: true }));
    this.fab.addEventListener('click', () => this.ctx.openTransactionForm());

    await this.#render({ resetScroll: true });
    document.documentElement.classList.add('is-ready');
  }

  async #applySettings() {
    const s = await this.services.settings.getSettings();
    this.ctx.language.setLanguage(s.language);
    this.ctx.currency.setCurrency(s.currency);
    this.services.theme.setMode(s.theme);
    document.documentElement.lang = s.language;
    document.title = this.ctx.t('app.title');
    this.#renderNav();
  }

  #applyTheme(resolved) {
    document.documentElement.dataset.theme = resolved;
    // Für den nächsten Start merken, damit das gewählte Theme ohne Aufblitzen geladen wird.
    try { localStorage.setItem('pocket-theme', resolved); } catch { /* optional */ }
    const color = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (resolved === 'dark' ? '#0b0f0d' : '#f4f7f5');
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', color);
  }

  #renderNav() {
    const t = this.ctx.t;
    this.nav.innerHTML = TABS.map((tab) => `
      <a href="${tab.href}" class="tabbar__item" data-tab="${tab.id}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${tab.icon}" /></svg>
        <span>${esc(t(`nav.${tab.id}`))}</span>
      </a>`).join('');
    this.fab.setAttribute('aria-label', t('transactions.add'));
    this.#highlightTab();
  }

  #highlightTab() {
    const route = this.#match();
    this.nav.querySelectorAll('[data-tab]').forEach((a) => {
      const active = a.dataset.tab === route.tab;
      a.classList.toggle('is-active', active);
      if (active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  #match() {
    const raw = location.hash.replace(/^#/, '') || '/home';
    const [path, query = ''] = raw.split('?');
    const params = Object.fromEntries(new URLSearchParams(query));
    for (const route of ROUTES) {
      const m = path.match(route.pattern);
      if (m) {
        (route.keys ?? []).forEach((k, i) => { params[k] = m[i + 1]; });
        return { ...route, params, path };
      }
    }
    return { ...ROUTES[0], params: {}, path: '/home' };
  }

  #scheduleRender() {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => this.#render({ resetScroll: false }), 40);
  }

  async #render({ resetScroll }) {
    const token = ++this.renderToken;
    const route = this.#match();
    const scrollY = window.scrollY;
    try {
      const view = new route.view(this.ctx, route.params);
      const el = await view.render();
      if (token !== this.renderToken) { view.destroy?.(); return; }
      this.currentView?.destroy?.();
      this.currentView = view;
      this.main.replaceChildren(el);
      this.#highlightTab();
      this.fab.hidden = !['home', 'transactions'].includes(route.tab);
      window.scrollTo(0, resetScroll ? 0 : scrollY);
    } catch (err) {
      console.error(err);
      toast(this.ctx.t('errors.generic'), 'error');
    }
  }
}

const app = new PocketApp();
app.init().catch((err) => {
  console.error(err);
  document.getElementById('main').innerHTML = `<div class="boot-error"><h1>Pocket</h1><p>${esc(err.message)}</p><p>Bitte über einen lokalen Webserver starten (z. B. VS Code „Live Server“).</p></div>`;
});

// PWA: Service Worker speichert die App-Dateien, damit Pocket auch offline startet.
// Benutzerdaten liegen in IndexedDB, nicht im Service-Worker-Cache.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', async () => {
    try {
      const hadController = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register('./service-worker.js');
      reg.update().catch(() => {});
      // Erstinstallation: Hinweis, dass die App jetzt offline verfügbar ist.
      if (!hadController) {
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (app.ctx) toast(app.ctx.t('app.offlineReady'), 'success');
        }, { once: true });
      } else {
        // Update installiert: beim nächsten Start aktiv. Kein Auto-Reload, um Eingaben nicht zu verlieren.
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (app.ctx) toast(app.ctx.t('app.updateReady'), 'info');
        }, { once: true });
      }
    } catch { /* z. B. kein HTTPS */ }
  });
}

// Offline-/Online-Hinweis
window.addEventListener('offline', () => app.ctx && toast(app.ctx.t('app.offline'), 'info'));
window.addEventListener('online', () => app.ctx && toast(app.ctx.t('app.online'), 'success'));

window.pocket = app; // Zum Debuggen in der Konsole
