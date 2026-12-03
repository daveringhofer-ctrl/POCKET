/**
 * Service Worker – macht Pocket als PWA installierbar und komplett offline nutzbar.
 *
 * Beim ersten Aufruf werden ALLE App-Dateien (HTML, CSS, JS, Icons, Übersetzungen) in den Cache geladen.
 * Danach startet die App auch ganz ohne Internet. Benutzerdaten liegen NICHT hier,
 * sondern in IndexedDB (siehe js/storage/StorageManager.js).
 *
 * Strategie:
 *  - Veröffentlichte Version: Cache zuerst (sofortiger Start, auch offline).
 *    Updates: CACHE_VERSION erhöhen → Browser lädt beim nächsten Start alle Dateien neu.
 *  - Entwicklung (localhost / 127.0.0.1): Netzwerk zuerst, damit Änderungen sofort sichtbar sind.
 */
const CACHE_VERSION = 3;
const CACHE = `pocket-v${CACHE_VERSION}`;
const IS_DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);
const ASSETS = [
  './',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/icon.svg',
  './index.html',
  './js/animation/LiquidAnimationController.js',
  './js/app.js',
  './js/components/BarChart.js',
  './js/components/DonutChart.js',
  './js/components/GlassLayer.js',
  './js/components/LiquidLayer.js',
  './js/components/ProgressLayer.js',
  './js/components/SavingsOrb.js',
  './js/models/Budget.js',
  './js/models/Category.js',
  './js/models/RecurringExpense.js',
  './js/models/SavingsContribution.js',
  './js/models/SavingsGoal.js',
  './js/models/Transaction.js',
  './js/models/UserSettings.js',
  './js/services/BackupService.js',
  './js/services/BalanceService.js',
  './js/services/BudgetService.js',
  './js/services/CategoryService.js',
  './js/services/CurrencyService.js',
  './js/services/DashboardService.js',
  './js/services/DemoDataService.js',
  './js/services/DeviceOrientationService.js',
  './js/services/LanguageService.js',
  './js/services/ProfileService.js',
  './js/services/ReviewService.js',
  './js/services/SavingsImageService.js',
  './js/services/SavingsService.js',
  './js/services/SettingsService.js',
  './js/services/StatisticsService.js',
  './js/services/ThemeService.js',
  './js/services/TipsService.js',
  './js/services/TransactionService.js',
  './js/storage/StorageManager.js',
  './js/utils/helpers.js',
  './js/views/DashboardView.js',
  './js/views/FinancialChartView.js',
  './js/views/MoreView.js',
  './js/views/ReviewView.js',
  './js/views/SavingsGoalView.js',
  './js/views/SavingsOrbView.js',
  './js/views/SavingsView.js',
  './js/views/SettingsView.js',
  './js/views/StatisticsView.js',
  './js/views/TipsView.js',
  './js/views/TransactionFormView.js',
  './js/views/TransactionView.js',
  './js/views/ViewHelpers.js',
  './manifest.json',
  './css/style.css',
  './css/components.css',
  './css/dashboard.css',
  './css/themes.css',
  './css/responsive.css',
  './js/translations/de.json',
  './js/translations/en.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' umgeht den HTTP-Cache, damit wirklich die neue Version gespeichert wird.
      .then((cache) => cache.addAll([...new Set(ASSETS)].map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pocket-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  // Navigation (z. B. Start vom Homescreen, egal mit welcher URL) → App-Shell ausliefern
  if (request.mode === 'navigate') return cache.match('./index.html');
  return undefined;
}

async function putInCache(request, response) {
  if (response && response.ok && response.type === 'basic') {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

async function cacheFirst(request) {
  const cached = await fromCache(request);
  if (cached) return cached;
  try {
    return await putInCache(request, await fetch(request));
  } catch {
    return Response.error();
  }
}

async function networkFirst(request) {
  try {
    return await putInCache(request, await fetch(request));
  } catch {
    return (await fromCache(request)) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(IS_DEV ? networkFirst(request) : cacheFirst(request));
});

// Ermöglicht der App, ein wartendes Update sofort zu aktivieren.
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});
