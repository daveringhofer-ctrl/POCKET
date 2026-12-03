import { GlassLayer } from './GlassLayer.js';
import { LiquidLayer } from './LiquidLayer.js';
import { ProgressLayer } from './ProgressLayer.js';
import { LiquidAnimationController } from '../animation/LiquidAnimationController.js';
import { escapeHtml } from '../utils/helpers.js';

let instanceCounter = 0;

/**
 * Gesamte Spar-Kugel (SVG): Glas + Flüssigkeit + Fortschritt.
 * Reine Darstellungskomponente – der Fortschritt wird von außen gesetzt.
 */
export class SavingsOrb {
  constructor({ progress = 0, from = 0, size = 220, showLabel = true, caption = '', rimColor = null, ariaLabel = '' } = {}) {
    this.id = `orb${++instanceCounter}`;
    this.size = size;
    const geo = { cx: 100, cy: 100, r: 88 };
    this.glass = new GlassLayer({ id: this.id, ...geo, rimColor });
    this.liquid = new LiquidLayer({ id: this.id, ...geo });
    this.progressLayer = new ProgressLayer({ ...geo, showLabel, caption: escapeHtml(caption) });
    this.controller = new LiquidAnimationController();
    this.controller.setLevel(from, { immediate: true });
    this.controller.setLevel(progress);

    this.el = document.createElement('div');
    this.el.className = 'savings-orb';
    this.el.style.setProperty('--orb-size', `${size}px`);
    this.el.innerHTML = `
      <svg viewBox="0 -6 200 212" role="img" aria-label="${escapeHtml(ariaLabel)}">
        <defs>${this.glass.defs()}${this.liquid.defs()}</defs>
        ${this.glass.back()}
        ${this.liquid.markup()}
        ${this.glass.front()}
        ${this.progressLayer.markup()}
      </svg>
      <div class="savings-orb__sparkles" aria-hidden="true"></div>`;

    const svg = this.el.querySelector('svg');
    this.liquid.mount(svg);
    this.progressLayer.mount(svg);
    this.unsubscribe = this.controller.onFrame((state) => {
      this.liquid.update(state);
      this.progressLayer.update(state.level);
    });

    this.el.addEventListener('pointerdown', () => this.controller.impulse(0.8));
    this.#visibility = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) this.controller.start();
      else this.controller.stop();
    });
    this.#visibility.observe(this.el);
  }

  #visibility;

  setProgress(progress) {
    this.controller.setLevel(progress);
  }

  setTilt(x, y) {
    this.controller.setTilt(x, y);
  }

  /** Dezente Erfolgsanimation bei 100 %. */
  celebrate() {
    const host = this.el.querySelector('.savings-orb__sparkles');
    host.replaceChildren();
    for (let i = 0; i < 18; i++) {
      const s = document.createElement('span');
      const angle = (i / 18) * Math.PI * 2;
      s.style.setProperty('--dx', `${Math.cos(angle) * (60 + Math.random() * 40)}%`);
      s.style.setProperty('--dy', `${Math.sin(angle) * (60 + Math.random() * 40)}%`);
      s.style.animationDelay = `${Math.random() * 0.25}s`;
      host.appendChild(s);
    }
    this.el.classList.remove('is-celebrating');
    void this.el.offsetWidth; // Animation neu starten
    this.el.classList.add('is-celebrating');
    this.controller.impulse(1.4);
    navigator.vibrate?.([30, 40, 30]);
  }

  destroy() {
    this.controller.stop();
    this.unsubscribe?.();
    this.#visibility?.disconnect();
  }
}
