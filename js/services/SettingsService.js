import { UserSettings } from '../models/UserSettings.js';
import { Stores } from '../storage/StorageManager.js';

/** Lädt und aktualisiert das UserSettings-Model. */
export class SettingsService {
  constructor(storage) {
    this.storage = storage;
  }

  async getSettings() {
    const data = await this.storage.get(Stores.SETTINGS, 'settings');
    return new UserSettings(data ?? {});
  }

  async updateSettings(changes) {
    const current = await this.getSettings();
    const next = new UserSettings({ ...current.toJSON(), ...changes, id: 'settings' });
    await this.storage.put(Stores.SETTINGS, next);
    return next;
  }
}
