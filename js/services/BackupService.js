import { Stores } from '../storage/StorageManager.js';
import { ValidationError, toLocalDateString } from '../utils/helpers.js';

const APP_ID = 'pocket';
const FORMAT = 1;
const LAST_BACKUP_KEY = 'pocket-last-backup';

/**
 * Sicherung und Wiederherstellung aller Daten als JSON-Datei.
 * Bilder werden als Base64 eingebettet, damit die Datei alles Nötige enthält.
 * Die Datei bleibt beim Benutzer – es wird nichts hochgeladen.
 */
export class BackupService {
  constructor(storage) {
    this.storage = storage;
  }

  /** Erstellt die Sicherungsdatei. */
  async createBackup(now = new Date()) {
    const stores = {};
    for (const name of Object.values(Stores)) {
      const entries = await this.storage.entries(name);
      stores[name] = name === Stores.IMAGES
        ? await Promise.all(entries.map(async ([key, blob]) => [key, await blobToJson(blob)]))
        : entries;
    }
    const payload = { app: APP_ID, format: FORMAT, exportedAt: now.toISOString(), stores };
    const filename = `pocket-backup-${toLocalDateString(now)}.json`;
    const file = new File([JSON.stringify(payload)], filename, { type: 'application/json' });
    return { file, filename, summary: summarize(stores) };
  }

  /** Liest und prüft eine Sicherungsdatei. Wirft ValidationError bei ungültigem Inhalt. */
  async readBackup(file) {
    let payload;
    try {
      payload = JSON.parse(await file.text());
    } catch {
      throw new ValidationError(['backup.invalidFile']);
    }
    if (!payload || payload.app !== APP_ID || typeof payload.stores !== 'object' || payload.stores === null) {
      throw new ValidationError(['backup.invalidFile']);
    }
    if (typeof payload.format !== 'number' || payload.format > FORMAT) {
      throw new ValidationError(['backup.newerVersion']);
    }

    const snapshot = {};
    for (const name of Object.values(Stores)) {
      const entries = payload.stores[name] ?? [];
      if (!Array.isArray(entries)) throw new ValidationError(['backup.invalidFile']);
      snapshot[name] = entries.map((entry) => {
        if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string') throw new ValidationError(['backup.invalidFile']);
        const [key, value] = entry;
        if (name === Stores.IMAGES) return [key, jsonToBlob(value)];
        if (!value || typeof value !== 'object' || value.id !== key) throw new ValidationError(['backup.invalidFile']);
        return [key, value];
      });
    }
    return { snapshot, exportedAt: payload.exportedAt ? new Date(payload.exportedAt) : null, summary: summarize(snapshot) };
  }

  /** Ersetzt alle aktuellen Daten durch die Sicherung. */
  async restore(backup) {
    await this.storage.replaceAll(backup.snapshot);
  }

  get lastBackupAt() {
    try {
      const value = localStorage.getItem(LAST_BACKUP_KEY);
      return value ? new Date(value) : null;
    } catch {
      return null;
    }
  }

  markBackupDone(date = new Date()) {
    try { localStorage.setItem(LAST_BACKUP_KEY, date.toISOString()); } catch { /* optional */ }
  }
}

function summarize(stores) {
  const count = (name) => (stores[name] ?? []).length;
  return {
    transactions: count(Stores.TRANSACTIONS),
    savingsGoals: count(Stores.SAVINGS_GOALS),
    recurring: count(Stores.RECURRING),
    images: count(Stores.IMAGES),
  };
}

async function blobToJson(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return { type: blob.type || 'application/octet-stream', base64: btoa(binary) };
}

function jsonToBlob(value) {
  if (!value || typeof value.base64 !== 'string') throw new ValidationError(['backup.invalidFile']);
  try {
    const binary = atob(value.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: typeof value.type === 'string' ? value.type : '' });
  } catch {
    throw new ValidationError(['backup.invalidFile']);
  }
}
