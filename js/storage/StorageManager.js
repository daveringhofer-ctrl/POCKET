/**
 * StorageManager – zentrale Datenablage.
 *
 * Alle Daten werden dauerhaft und NUR lokal auf dem Gerät gespeichert (IndexedDB im Browser).
 * Es wird nichts an einen Server geschickt. Die Daten bleiben nach Neuladen, Schließen
 * und Neustart des Handys erhalten.
 *
 * Ist IndexedDB nicht verfügbar (z. B. sehr alte Browser oder manche private Modi),
 * fällt die Klasse automatisch auf einen reinen Arbeitsspeicher zurück (isPersistent = false).
 *
 * Die API (get, getAll, put, putBlob, delete, clear, clearAll, batch) ist unverändert –
 * Services und Views mussten nicht angepasst werden.
 */

export const Stores = Object.freeze({
  TRANSACTIONS: 'transactions',
  CATEGORIES: 'categories',
  SETTINGS: 'settings',
  SAVINGS_GOALS: 'savingsGoals',
  CONTRIBUTIONS: 'savingsContributions',
  BUDGET: 'budget',
  RECURRING: 'recurringExpenses',
  IMAGES: 'images',
});

const DB_NAME = 'pocket';
const DB_VERSION = 1;
const BLOB_MARKER = '__pocketBlob';

/** Promise-Hülle um IDBRequest. */
function req(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Wartet, bis eine Transaktion abgeschlossen (also wirklich geschrieben) ist. */
function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaktion abgebrochen'));
  });
}

export class StorageManager extends EventTarget {
  /** @type {IDBDatabase|null} */
  #db = null;
  /** Fallback, falls IndexedDB nicht nutzbar ist. */
  #memory = null;
  #batchDepth = 0;
  #pendingStores = new Set();
  #persistGranted = false;

  async init() {
    try {
      if (!('indexedDB' in globalThis)) throw new Error('IndexedDB nicht verfügbar');
      this.#db = await this.#open();
    } catch (err) {
      console.warn('Pocket: IndexedDB nicht verfügbar – Daten werden nur im Arbeitsspeicher gehalten.', err);
      this.#db = null;
      this.#memory = new Map(Object.values(Stores).map((name) => [name, new Map()]));
    }
    // Browser bitten, die Daten nicht automatisch zu löschen (z. B. bei wenig Speicher).
    try {
      if (this.#db && navigator.storage?.persist) {
        this.#persistGranted = (await navigator.storage.persisted?.()) || (await navigator.storage.persist());
      }
    } catch { /* optional */ }
    return this;
  }

  /** true = Daten werden dauerhaft am Gerät gespeichert. */
  get isPersistent() {
    return this.#db !== null;
  }

  /** true = Browser hat zugesagt, die Daten nicht von sich aus zu löschen. */
  get isPersistGranted() {
    return this.#persistGranted;
  }

  #open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const name of Object.values(Stores)) {
          // Schlüssel werden explizit übergeben (out-of-line), damit auch Bilder per id abgelegt werden können.
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // Wird die DB in einem anderen Tab aktualisiert, Verbindung sauber schließen.
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Datenbank ist in einem anderen Tab blockiert'));
    });
  }

  #assertStore(name) {
    if (!Object.values(Stores).includes(name)) throw new Error(`Unbekannter Store: ${name}`);
  }

  #clone(value) {
    if (value instanceof Blob) return value;
    return structuredClone(value);
  }

  /** Blobs als ArrayBuffer ablegen – robuster in älteren iOS-Safari-Versionen. */
  async #encode(value) {
    if (!(value instanceof Blob)) return value;
    return { [BLOB_MARKER]: true, type: value.type, data: await value.arrayBuffer() };
  }

  #decode(value) {
    if (value && typeof value === 'object' && value[BLOB_MARKER]) {
      return new Blob([value.data], { type: value.type });
    }
    return value;
  }

  async #write(storeName, fn) {
    this.#assertStore(storeName);
    if (!this.#db) return fn(null, this.#memory.get(storeName));
    const tx = this.#db.transaction(storeName, 'readwrite');
    const result = fn(tx.objectStore(storeName), null);
    await done(tx);
    return result;
  }

  async #read(storeName, fn) {
    this.#assertStore(storeName);
    if (!this.#db) return fn(null, this.#memory.get(storeName));
    const tx = this.#db.transaction(storeName, 'readonly');
    return req(fn(tx.objectStore(storeName), null));
  }

  #emit(storeName) {
    if (this.#batchDepth > 0) {
      this.#pendingStores.add(storeName);
      return;
    }
    this.dispatchEvent(new CustomEvent('change', { detail: { stores: [storeName] } }));
  }

  /** Mehrere Änderungen bündeln – löst am Ende nur ein change-Event aus. */
  async batch(fn) {
    this.#batchDepth += 1;
    try {
      return await fn();
    } finally {
      this.#batchDepth -= 1;
      if (this.#batchDepth === 0 && this.#pendingStores.size) {
        const stores = [...this.#pendingStores];
        this.#pendingStores.clear();
        this.dispatchEvent(new CustomEvent('change', { detail: { stores } }));
      }
    }
  }

  async get(storeName, id) {
    const value = await this.#read(storeName, (store, mem) => (store ? store.get(id) : mem.get(id)));
    if (value === undefined || value === null) return null;
    return this.#db ? this.#decode(value) : this.#clone(value);
  }

  async getAll(storeName) {
    const values = await this.#read(storeName, (store, mem) => (store ? store.getAll() : [...mem.values()]));
    return this.#db ? values.map((v) => this.#decode(v)) : values.map((v) => this.#clone(v));
  }

  async put(storeName, record) {
    if (!record?.id) throw new Error('Datensatz benötigt eine id');
    const plain = this.#clone(typeof record.toJSON === 'function' ? record.toJSON() : record);
    await this.#write(storeName, (store, mem) => (store ? store.put(plain, plain.id) : mem.set(plain.id, plain)));
    this.#emit(storeName);
    return plain.id;
  }

  /** Binärdaten (z. B. Bilder). */
  async putBlob(storeName, id, blob) {
    const encoded = this.#db ? await this.#encode(blob) : blob;
    await this.#write(storeName, (store, mem) => (store ? store.put(encoded, id) : mem.set(id, encoded)));
    this.#emit(storeName);
    return id;
  }

  async delete(storeName, id) {
    const existed = (await this.#read(storeName, (store, mem) => (store ? store.count(id) : (mem.has(id) ? 1 : 0)))) > 0;
    if (!existed) return false;
    await this.#write(storeName, (store, mem) => (store ? store.delete(id) : mem.delete(id)));
    this.#emit(storeName);
    return true;
  }

  async clear(storeName) {
    await this.#write(storeName, (store, mem) => (store ? store.clear() : mem.clear()));
    this.#emit(storeName);
  }

  async clearAll() {
    await this.batch(async () => {
      for (const name of Object.values(Stores)) await this.clear(name);
    });
  }

  /** Alle Einträge eines Stores als [schlüssel, wert]-Paare (für Backups). */
  async entries(storeName) {
    this.#assertStore(storeName);
    if (!this.#db) return [...this.#memory.get(storeName).entries()].map(([k, v]) => [k, this.#clone(v)]);
    const tx = this.#db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const [keys, values] = await Promise.all([req(store.getAllKeys()), req(store.getAll())]);
    return keys.map((k, i) => [k, this.#decode(values[i])]);
  }

  /**
   * Ersetzt ALLE Daten durch einen Schnappschuss { storeName: [[schlüssel, wert], …] }.
   * Läuft in einer einzigen Transaktion: Schlägt etwas fehl, bleiben die alten Daten unverändert.
   */
  async replaceAll(snapshot) {
    const names = Object.values(Stores);
    // Blobs vorab umwandeln – innerhalb der Transaktion darf nicht auf andere Promises gewartet werden.
    const prepared = {};
    for (const name of names) {
      prepared[name] = [];
      for (const [key, value] of snapshot[name] ?? []) {
        prepared[name].push([key, this.#db ? await this.#encode(value) : value]);
      }
    }
    if (this.#db) {
      const tx = this.#db.transaction(names, 'readwrite');
      for (const name of names) {
        const store = tx.objectStore(name);
        store.clear();
        for (const [key, value] of prepared[name]) store.put(value, key);
      }
      await done(tx);
    } else {
      for (const name of names) this.#memory.set(name, new Map(prepared[name]));
    }
    this.dispatchEvent(new CustomEvent('change', { detail: { stores: names } }));
  }
}
