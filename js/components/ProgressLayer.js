/** Prozentanzeige in der Mitte der Spar-Kugel. */
export class ProgressLayer {
  constructor({ cx = 100, cy = 100, r = 88, showLabel = true, caption = '' }) {
    this.cx = cx;
    this.cy = cy;
    this.r = r;
    this.showLabel = showLabel;
    this.caption = caption;
    this.text = null;
    this.current = null;
  }

  markup() {
    if (!this.showLabel) return '';
    const { cx, cy, r } = this;
    return `
      <g class="orb-progress" aria-hidden="true">
        <text class="orb-progress__value" x="${cx}" y="${cy + r * 0.1}" text-anchor="middle" font-size="${r * 0.42}">0%</text>
        ${this.caption ? `<text class="orb-progress__caption" x="${cx}" y="${cy + r * 0.34}" text-anchor="middle" font-size="${r * 0.13}">${this.caption}</text>` : ''}
      </g>`;
  }

  mount(svg) {
    this.text = svg.querySelector('.orb-progress__value');
  }

  update(level) {
    if (!this.text) return;
    const pct = Math.round(level * 100);
    if (pct !== this.current) {
      this.current = pct;
      this.text.textContent = `${pct}%`;
    }
  }
}
