import { ThemeMode } from '../models/UserSettings.js';

/**
 * Darstellungsmodus: Light, Dark oder System.
 * Der Service berechnet nur das aufgelöste Theme und meldet Änderungen –
 * das Setzen am Dokument übernimmt app.js (Services verändern kein HTML).
 */
export class ThemeService extends EventTarget {
  #mode = ThemeMode.SYSTEM;
  #media = globalThis.matchMedia?.('(prefers-color-scheme: dark)') ?? null;

  constructor() {
    super();
    this.#media?.addEventListener?.('change', () => {
      if (this.#mode === ThemeMode.SYSTEM) this.#notify();
    });
  }

  get mode() {
    return this.#mode;
  }

  setMode(mode) {
    if (!Object.values(ThemeMode).includes(mode)) return;
    this.#mode = mode;
    this.#notify();
  }

  /** 'light' | 'dark' */
  getResolvedTheme() {
    if (this.#mode === ThemeMode.SYSTEM) return this.#media?.matches ? 'dark' : 'light';
    return this.#mode;
  }

  #notify() {
    this.dispatchEvent(new CustomEvent('themechange', { detail: { theme: this.getResolvedTheme(), mode: this.#mode } }));
  }
}
