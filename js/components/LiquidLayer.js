/**
 * Grüne Flüssigkeit der Spar-Kugel.
 * Der Füllstand entspricht dem FLÄCHENanteil des Kreises (nicht der Höhe),
 * damit 50 % optisch wirklich "halb voll" bedeutet.
 */
export class LiquidLayer {
  constructor({ id, cx = 100, cy = 100, r = 88 }) {
    this.id = id;
    this.cx = cx;
    this.cy = cy;
    this.r = r;
    this.backPath = null;
    this.frontPath = null;
    this.bubbles = null;
  }

  /** Höhe h (vom Kreisboden) für einen Flächenanteil 0…1 per Bisektion. */
  static heightForFraction(fraction, r) {
    if (fraction <= 0) return 0;
    if (fraction >= 1) return 2 * r;
    const total = Math.PI * r * r;
    let lo = 0;
    let hi = 2 * r;
    for (let i = 0; i < 30; i++) {
      const h = (lo + hi) / 2;
      const area = r * r * Math.acos((r - h) / r) - (r - h) * Math.sqrt(2 * r * h - h * h);
      if (area / total < fraction) lo = h;
      else hi = h;
    }
    return (lo + hi) / 2;
  }

  defs() {
    const { id, cx, cy, r } = this;
    return `
      <clipPath id="${id}-clip"><circle cx="${cx}" cy="${cy}" r="${r - 1}" /></clipPath>
      <linearGradient id="${id}-liquid" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--liquid-1)" />
        <stop offset="100%" stop-color="var(--liquid-2)" />
      </linearGradient>
      <linearGradient id="${id}-liquid-back" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--liquid-3)" />
        <stop offset="100%" stop-color="var(--liquid-2)" />
      </linearGradient>`;
  }

  markup() {
    const { id, cx, cy, r } = this;
    const bubbles = Array.from({ length: 7 }, (_, i) => {
      const x = cx - r * 0.55 + ((i * 37) % (r * 1.1));
      const size = 1.5 + (i % 3);
      return `<circle class="orb-bubble" cx="${x.toFixed(1)}" cy="${cy + r - 6}" r="${size}" style="animation-delay:${(i * 0.73).toFixed(2)}s;animation-duration:${(3.2 + (i % 4) * 0.7).toFixed(2)}s" />`;
    }).join('');
    return `
      <g clip-path="url(#${id}-clip)">
        <path class="liquid-back" fill="url(#${id}-liquid-back)" />
        <path class="liquid-front" fill="url(#${id}-liquid)" />
        <g class="orb-bubbles">${bubbles}</g>
      </g>`;
  }

  mount(svg) {
    this.backPath = svg.querySelector('.liquid-back');
    this.frontPath = svg.querySelector('.liquid-front');
    this.bubbles = svg.querySelector('.orb-bubbles');
  }

  #surfacePath(levelY, angle, amplitude, phase, freq, phaseShift) {
    const { cx, cy, r } = this;
    const slope = Math.tan(angle);
    const left = cx - r - 20;
    const right = cx + r + 20;
    let d = '';
    for (let x = left; x <= right; x += 6) {
      const rel = x - cx;
      // Wellen am Rand stärker (Schwappen), in der Mitte ruhiger
      const edge = 0.55 + 0.45 * Math.abs(rel / r);
      const y = levelY + slope * rel
        + amplitude * edge * Math.sin(rel * freq + phase + phaseShift)
        + amplitude * 0.35 * Math.sin(rel * freq * 2.3 - phase * 1.4);
      d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    return `${d}L${right} ${cy + r + 30} L${left} ${cy + r + 30} Z`;
  }

  update(state) {
    if (!this.frontPath) return;
    const { cy, r } = this;
    const level = state.level;
    if (level <= 0.001) {
      this.frontPath.setAttribute('d', '');
      this.backPath.setAttribute('d', '');
      this.bubbles.style.opacity = '0';
      return;
    }
    const full = level >= 0.999;
    const h = LiquidLayer.heightForFraction(level, r);
    const levelY = full ? cy - r - 14 : cy + r - h + state.offsetY * Math.sin((h / (2 * r)) * Math.PI);
    // Am Boden/oben weniger Wellen, damit die Form glaubwürdig bleibt
    const room = Math.sin(Math.min(1, level) * Math.PI) * 0.8 + 0.2;
    const amp = full ? 0 : state.energy * room * 0.55;
    const angle = full ? 0 : state.angle;
    this.backPath.setAttribute('d', this.#surfacePath(levelY - 2, angle * 0.92, amp * 0.8, state.phase, 0.045, 1.9));
    this.frontPath.setAttribute('d', this.#surfacePath(levelY, angle, amp, state.phase, 0.05, 0));
    this.bubbles.style.opacity = level > 0.08 ? '1' : '0';
  }
}
