import { escapeHtml } from '../utils/helpers.js';

/**
 * Einfaches vertikales Balkendiagramm (SVG), unterstützt positive und negative Werte
 * sowie gruppierte Balken (series).
 *
 * labels: ['Jan', 'Feb', …]
 * series: [{ name, values: [..], className: 'bar--income' }]
 */
export class BarChart {
  constructor({ labels = [], series = [], height = 180, formatValue = (v) => String(v), formatAxis = null }) {
    this.labels = labels;
    this.series = series;
    this.height = height;
    this.formatValue = formatValue;
    this.formatAxis = formatAxis ?? formatValue;
    this.el = document.createElement('div');
    this.el.className = 'barchart';
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.el);
  }

  draw() {
    const width = this.el.clientWidth || 320;
    const pad = { l: 4, r: 52, t: 10, b: 24 };
    const innerW = width - pad.l - pad.r;
    const innerH = this.height - pad.t - pad.b;
    const all = this.series.flatMap((s) => s.values);
    let max = Math.max(0, ...all);
    let min = Math.min(0, ...all);
    if (max === min) max = min + 100;
    const y = (v) => pad.t + ((max - v) / (max - min)) * innerH;
    const groupW = innerW / Math.max(1, this.labels.length);
    const barW = Math.max(3, Math.min(26, (groupW * 0.7) / Math.max(1, this.series.length)));

    let bars = '';
    this.labels.forEach((label, i) => {
      const gx = pad.l + i * groupW + (groupW - barW * this.series.length) / 2;
      this.series.forEach((s, k) => {
        const v = s.values[i] ?? 0;
        const y0 = y(Math.max(0, v));
        const hgt = Math.max(v === 0 ? 0 : 1.5, Math.abs(y(v) - y(0)));
        const cls = s.className ?? (v >= 0 ? 'bar--pos' : 'bar--neg');
        bars += `<rect class="bar ${cls} ${v < 0 ? 'is-negative' : ''}" x="${(gx + k * barW).toFixed(1)}" y="${y0.toFixed(1)}" width="${(barW - 2).toFixed(1)}" height="${hgt.toFixed(1)}" rx="3">
          <title>${escapeHtml(`${label} · ${s.name ?? ''} ${this.formatValue(v)}`)}</title></rect>`;
      });
      if (this.labels.length <= 12 || i % Math.ceil(this.labels.length / 8) === 0) {
        bars += `<text class="barchart__xlabel" x="${(pad.l + i * groupW + groupW / 2).toFixed(1)}" y="${this.height - 6}" text-anchor="middle">${escapeHtml(label)}</text>`;
      }
    });

    let grid = '';
    [max, (max + min) / 2, min].forEach((v) => {
      grid += `<line class="barchart__grid" x1="${pad.l}" x2="${width - pad.r + 4}" y1="${y(v)}" y2="${y(v)}" />
        <text class="barchart__ylabel" x="${width - 2}" y="${y(v) + 4}" text-anchor="end">${escapeHtml(this.formatAxis(v))}</text>`;
    });
    if (min < 0) grid += `<line class="barchart__zero" x1="${pad.l}" x2="${width - pad.r}" y1="${y(0)}" y2="${y(0)}" />`;

    this.el.innerHTML = `<svg viewBox="0 0 ${width} ${this.height}" width="${width}" height="${this.height}">${grid}${bars}</svg>`;
  }

  destroy() {
    this.ro.disconnect();
  }
}
