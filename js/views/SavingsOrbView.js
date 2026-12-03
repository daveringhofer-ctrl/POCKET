import { SavingsOrb } from '../components/SavingsOrb.js';
import { esc, h, qs } from './ViewHelpers.js';

/**
 * Große, neigungssensitive Spar-Kugel für die Detailansicht.
 * Verbindet die SavingsOrb-Komponente mit dem DeviceOrientationService.
 */
export class SavingsOrbView {
  constructor(ctx, { progress = 0, color = null, caption = '', size = 260, tiltEnabled = true }) {
    this.ctx = ctx;
    this.orientation = ctx.services.orientation;
    this.tiltEnabled = tiltEnabled;
    this.orb = new SavingsOrb({ progress, size, rimColor: color, caption, ariaLabel: caption });
    this.el = h(`
      <div class="orb-view">
        <div class="orb-view__stage"></div>
        <div class="orb-view__sensor" data-ref="sensor"></div>
      </div>`);
    qs(this.el, '.orb-view__stage').appendChild(this.orb.el);
    this.onTilt = (e) => this.orb.setTilt(e.detail.x, e.detail.y);
    this.#setupSensor();
  }

  #setupSensor() {
    const { t } = this.ctx;
    const host = qs(this.el, '[data-ref=sensor]');
    if (!this.tiltEnabled) return;
    if (!this.orientation.isSupported) {
      host.innerHTML = `<p class="hint">${esc(t('orb.sensorUnavailable'))}</p>`;
      return;
    }
    this.orientation.addEventListener('tilt', this.onTilt);
    if (this.orientation.needsPermission) {
      host.innerHTML = `<button type="button" class="btn btn--ghost btn--sm" data-action="enable-tilt">📱 ${esc(t('orb.enableTilt'))}</button>`;
      host.addEventListener('click', async (e) => {
        if (!e.target.closest('[data-action=enable-tilt]')) return;
        const result = await this.orientation.requestPermission(); // direkt aus Benutzeraktion
        if (result === 'granted') {
          this.orientation.start();
          host.innerHTML = `<p class="hint">${esc(t('orb.tiltActive'))}</p>`;
        } else {
          host.innerHTML = `<p class="hint">${esc(t('orb.tiltDenied'))}</p>`;
        }
      });
    } else {
      this.orientation.start();
      host.innerHTML = `<p class="hint">${esc(t('orb.tiltHint'))}</p>`;
    }
  }

  setProgress(progress) {
    this.orb.setProgress(progress);
  }

  celebrate() {
    this.orb.celebrate();
  }

  destroy() {
    this.orientation.removeEventListener('tilt', this.onTilt);
    this.orientation.stop();
    this.orb.destroy();
  }
}
