import { Stores } from '../storage/StorageManager.js';
import { uid } from '../utils/helpers.js';

/**
 * Verwaltet Bilder (Sparziele, Profil) als Blobs im StorageManager.
 * Bilder werden vor dem Ablegen verkleinert, um Speicher zu sparen.
 * Bilder werden lokal am Gerät gespeichert (IndexedDB).
 */
export class SavingsImageService {
  #urlCache = new Map();

  constructor(storage, { maxSize = 900, quality = 0.85 } = {}) {
    this.storage = storage;
    this.maxSize = maxSize;
    this.quality = quality;
  }

  async saveImage(file, prefix = 'img') {
    if (!file || !file.type?.startsWith('image/')) throw new Error('validation.imageInvalid');
    const blob = await this.#downscale(file);
    const id = uid(prefix);
    await this.storage.putBlob(Stores.IMAGES, id, blob);
    return id;
  }

  async replaceImage(oldId, file, prefix = 'img') {
    const id = await this.saveImage(file, prefix);
    if (oldId) await this.deleteImage(oldId);
    return id;
  }

  async deleteImage(id) {
    if (!id) return;
    const url = this.#urlCache.get(id);
    if (url) URL.revokeObjectURL(url);
    this.#urlCache.delete(id);
    await this.storage.delete(Stores.IMAGES, id);
  }

  /** Liefert eine Object-URL zum Anzeigen oder null. */
  async getImageUrl(id) {
    if (!id) return null;
    if (this.#urlCache.has(id)) return this.#urlCache.get(id);
    const blob = await this.storage.get(Stores.IMAGES, id);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.#urlCache.set(id, url);
    return url;
  }

  async #downscale(file) {
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, this.maxSize / Math.max(bitmap.width, bitmap.height));
      if (scale === 1 && file.size < 600_000) return file;
      const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return await canvas.convertToBlob({ type: 'image/jpeg', quality: this.quality });
    } catch {
      return file; // Fallback, z. B. wenn OffscreenCanvas nicht verfügbar ist
    }
  }
}
