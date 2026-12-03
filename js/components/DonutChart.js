import { escapeHtml } from '../utils/helpers.js';

/**
 * Donut-Diagramm (SVG). segments: [{ id, value, color, label }]
 * onSelect(id) wird beim Antippen eines Segments aufgerufen.
 */
export class DonutChart {
  constructor({ segments = [], size = 200, thickness = 30, centerLabel = '', centerValue = '', onSelect = null }) {
    this.segments = segments.filter((s) => s.value > 0);
    this.size = size;
    this.thickness = thickness;
    this.onSelect = onSelect;
    this.el = document.createElement('div');
    this.el.className = 'donut';
    this.el.innerHTML = this.#markup(centerLabel, centerValue);
    this.el.addEventListener('click', (e) => {
      const seg = e.target.closest('[data-segment]');
      if (seg) this.onSelect?.(seg.dataset.segment);
    });
  }

  #markup(centerLabel, centerValue) {
    const r = (this.size - this.thickness) / 2;
    const c = this.size / 2;
    const circumference = 2 * Math.PI * r;
    const total = this.segments.reduce((s, x) => s + x.value, 0);
    const gap = this.segments.length > 1 ? 2 : 0;
    let offset = 0;
    const arcs = this.segments.map((s) => {
      const len = (s.value / total) * circumference;
      const dash = Math.max(0.01, len - gap);
      const arc = `<circle data-segment="${escapeHtml(s.id)}" class="donut__seg" cx="${c}" cy="${c}" r="${r}"
        stroke="${escapeHtml(s.color)}" stroke-width="${this.thickness}" fill="none"
        stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}"
        transform="rotate(-90 ${c} ${c})" tabindex="0" role="button"><title>${escapeHtml(s.label)}</title></circle>`;
      offset += len;
      return arc;
    }).join('');
    return `
      <svg viewBox="0 0 ${this.size} ${this.size}" width="${this.size}" height="${this.size}" role="img">
        <circle cx="${c}" cy="${c}" r="${r}" fill="none" class="donut__track" stroke-width="${this.thickness}" />
        ${arcs}
        <text x="${c}" y="${c - 4}" text-anchor="middle" class="donut__label">${escapeHtml(centerLabel)}</text>
        <text x="${c}" y="${c + 18}" text-anchor="middle" class="donut__value">${escapeHtml(centerValue)}</text>
      </svg>`;
  }
}
