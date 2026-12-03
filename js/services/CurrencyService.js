import { SUPPORTED_CURRENCIES } from '../models/UserSettings.js';

/**
 * Währungsformatierung mit Intl.NumberFormat.
 * Die Umstellung der Währung ändert nur die ANZEIGE – es findet keine Umrechnung statt.
 * Eine spätere Umrechnung gehört in einen eigenen ExchangeRateService (bewusst getrennt).
 */
export class CurrencyService {
  #currency = 'EUR';
  #cache = new Map();

  constructor(languageService) {
    this.language = languageService;
  }

  get currency() {
    return this.#currency;
  }

  get supportedCurrencies() {
    return SUPPORTED_CURRENCIES;
  }

  setCurrency(code) {
    if (SUPPORTED_CURRENCIES.includes(code)) this.#currency = code;
  }

  #formatter(options) {
    const key = `${this.language.locale}|${this.#currency}|${JSON.stringify(options)}`;
    if (!this.#cache.has(key)) {
      this.#cache.set(key, new Intl.NumberFormat(this.language.locale, {
        style: 'currency',
        currency: this.#currency,
        ...options,
      }));
    }
    return this.#cache.get(key);
  }

  /** cents → "1.234,56 €" · { sign: true } → "+1.234,56 €" · { compact: true } → "1,2 Tsd. €" */
  format(cents, { sign = false, compact = false } = {}) {
    const value = (Number(cents) || 0) / 100;
    const options = compact ? { notation: 'compact', maximumFractionDigits: 1 } : {};
    if (sign) options.signDisplay = 'exceptZero';
    return this.#formatter(options).format(value);
  }

  /** Anzeigename einer Währung in der aktuellen Sprache, z. B. "Euro". */
  getDisplayName(code) {
    try {
      return new Intl.DisplayNames([this.language.locale], { type: 'currency' }).of(code);
    } catch {
      return code;
    }
  }

  getSymbol() {
    const part = this.#formatter({}).formatToParts(0).find((p) => p.type === 'currency');
    return part?.value ?? this.#currency;
  }
}
