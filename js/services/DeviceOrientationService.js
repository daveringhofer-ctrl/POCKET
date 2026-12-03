/**
 * Liest die iPhone-Neigung über DeviceOrientationEvent.
 * - iOS verlangt eine Berechtigung, die nur nach einer Benutzeraktion (Tap) angefragt werden darf.
 * - Funktioniert nur über HTTPS (oder localhost).
 * - Ist kein Sensor verfügbar, bleibt alles nutzbar – es kommen einfach keine Werte.
 *
 * Liefert normierte Werte: x (links/rechts) und y (vorne/hinten) jeweils −1 … 1.
 */
export class DeviceOrientationService extends EventTarget {
  #active = false;
  #granted = false;
  #handler = null;

  get isSupported() {
    return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && window.isSecureContext !== false;
  }

  get needsPermission() {
    return this.isSupported && typeof DeviceOrientationEvent.requestPermission === 'function' && !this.#granted;
  }

  get isActive() {
    return this.#active;
  }

  /** Muss direkt aus einem Klick-/Tap-Handler aufgerufen werden. */
  async requestPermission() {
    if (!this.isSupported) return 'unsupported';
    if (typeof DeviceOrientationEvent.requestPermission !== 'function') {
      this.#granted = true;
      return 'granted';
    }
    try {
      const result = await DeviceOrientationEvent.requestPermission();
      this.#granted = result === 'granted';
      return result;
    } catch {
      return 'denied';
    }
  }

  start() {
    if (!this.isSupported || this.#active || this.needsPermission) return false;
    this.#handler = (event) => {
      if (event.gamma == null && event.beta == null) return;
      let gamma = event.gamma ?? 0; // links/rechts: −90 … 90
      let beta = (event.beta ?? 0) - 45; // vorne/hinten, 45° = übliche Haltung
      const angle = screen.orientation?.angle ?? window.orientation ?? 0;
      if (angle === 90) [gamma, beta] = [beta, -gamma];
      else if (angle === -90 || angle === 270) [gamma, beta] = [-beta, gamma];
      const x = Math.max(-1, Math.min(1, gamma / 45));
      const y = Math.max(-1, Math.min(1, beta / 45));
      this.dispatchEvent(new CustomEvent('tilt', { detail: { x, y } }));
    };
    window.addEventListener('deviceorientation', this.#handler);
    this.#active = true;
    return true;
  }

  stop() {
    if (this.#handler) window.removeEventListener('deviceorientation', this.#handler);
    this.#handler = null;
    this.#active = false;
  }
}
