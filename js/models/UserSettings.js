export const ThemeMode = Object.freeze({ LIGHT: 'light', DARK: 'dark', SYSTEM: 'system' });

export const SUPPORTED_CURRENCIES = Object.freeze([
  'EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'CAD',
  'AUD', 'PLN', 'CZK', 'SEK', 'NOK', 'DKK', 'HUF',
]);

export const SUPPORTED_LANGUAGES = Object.freeze(['de', 'en']);

/** Persönliche Einstellungen (genau ein Datensatz mit id "settings"). */
export class UserSettings {
  constructor({
    id = 'settings',
    name = '',
    profileImageId = null,
    theme = ThemeMode.SYSTEM,
    currency = 'EUR',
    language = 'de',
    initialBalance = 0, // Anfangsbestand in Cent
    initialBalanceDate = null, // optional "YYYY-MM-DD"
    tiltEnabled = true,
  } = {}) {
    this.id = id;
    this.name = String(name ?? '').trim();
    this.profileImageId = profileImageId;
    this.theme = Object.values(ThemeMode).includes(theme) ? theme : ThemeMode.SYSTEM;
    this.currency = SUPPORTED_CURRENCIES.includes(currency) ? currency : 'EUR';
    this.language = SUPPORTED_LANGUAGES.includes(language) ? language : 'de';
    this.initialBalance = Math.round(Number(initialBalance) || 0);
    this.initialBalanceDate = initialBalanceDate;
    this.tiltEnabled = Boolean(tiltEnabled);
  }

  toJSON() {
    return { ...this };
  }
}
