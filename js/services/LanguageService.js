import { SUPPORTED_LANGUAGES } from '../models/UserSettings.js';

const LOCALES = { de: 'de-AT', en: 'en-US' };

/**
 * Übersetzungen (nur Deutsch und Englisch).
 * Alle sichtbaren Texte laufen über t(); Datums- und Zahlenformate über die Locale.
 */
export class LanguageService extends EventTarget {
  #dictionaries = {};
  #language = 'de';

  constructor(basePath = './js/translations') {
    super();
    this.basePath = basePath;
  }

  async init(language = 'de') {
    await Promise.all(SUPPORTED_LANGUAGES.map((lang) => this.#load(lang)));
    this.#language = SUPPORTED_LANGUAGES.includes(language) ? language : 'de';
  }

  async #load(lang) {
    const res = await fetch(`${this.basePath}/${lang}.json`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Übersetzung ${lang} konnte nicht geladen werden`);
    this.#dictionaries[lang] = await res.json();
  }

  get language() {
    return this.#language;
  }

  get locale() {
    return LOCALES[this.#language];
  }

  setLanguage(lang) {
    if (!SUPPORTED_LANGUAGES.includes(lang) || lang === this.#language) return;
    this.#language = lang;
    this.dispatchEvent(new CustomEvent('languagechange', { detail: { language: lang } }));
  }

  /** t('nav.home') · t('home.greeting', { name: 'Anna' }) */
  t(key, params = {}) {
    const lookup = (dict) => key.split('.').reduce((obj, part) => (obj == null ? undefined : obj[part]), dict);
    let value = lookup(this.#dictionaries[this.#language]);
    if (value === undefined) value = lookup(this.#dictionaries.de);
    if (value === undefined) return key;
    if (typeof value !== 'string') return value;
    return value.replace(/\{(\w+)\}/g, (_, name) => (params[name] ?? `{${name}}`));
  }

  formatDate(date, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
    return new Intl.DateTimeFormat(this.locale, options).format(new Date(date));
  }

  formatDateTime(date) {
    return this.formatDate(date, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  formatShortDate(date) {
    return this.formatDate(date, { day: 'numeric', month: 'short' });
  }

  formatMonth(date) {
    return this.formatDate(date, { month: 'long', year: 'numeric' });
  }

  formatTime(date) {
    return this.formatDate(date, { hour: '2-digit', minute: '2-digit' });
  }

  formatPercent(ratio, digits = 0) {
    return new Intl.NumberFormat(this.locale, { style: 'percent', maximumFractionDigits: digits }).format(ratio);
  }
}
