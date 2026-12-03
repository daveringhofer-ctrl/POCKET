import { Periods } from '../services/StatisticsService.js';
import { esc, h, qs } from './ViewHelpers.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Monotone kubische Interpolation (Fritsch–Carlson): weich, aber ohne Überschwinger. */
function monotonePath(pts) {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0].x} ${pts[0].y}`;
  const dx = [];
  const slope = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x || 1e-6;
    slope[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }
  const m = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  }
  m[n - 1] = slope[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / slope[i];
    const b = m[i + 1] / slope[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * slope[i];
      m[i + 1] = t * b * slope[i];
    }
  }
  let d = `M${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const c1x = pts[i].x + dx[i] / 3;
    const c1y = pts[i].y + (m[i] * dx[i]) / 3;
    const c2x = pts[i + 1].x - dx[i] / 3;
    const c2y = pts[i + 1].y - (m[i + 1] * dx[i]) / 3;
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

let chartCounter = 0;

/**
 * Aktienähnlicher Finanzgraph.
 * - geschwungene Linie + dezente Fläche
 * - Finger/Maus entlang der Linie → Tooltip mit Datum, Wert und Veränderung
 * - Zeitraum-Auswahl, Pinch-/Button-Zoom
 */
export class FinancialChartView {
  constructor(ctx, {
    loadData,
    period = '1M',
    showPeriods = true,
    compact = false,
    height = 230,
    title = '',
    valueLabel = '',
    periodLabel = null,
    onPeriodChange = null,
  }) {
    this.ctx = ctx;
    this.loadData = loadData;
    this.period = period;
    this.showPeriods = showPeriods;
    this.compact = compact;
    this.height = compact ? 64 : height;
    this.title = title;
    this.valueLabel = valueLabel;
    this.periodLabel = periodLabel;
    this.onPeriodChange = onPeriodChange;
    this.id = `fchart${++chartCounter}`;

    this.data = null;
    this.view = { start: 0, end: 0 };
    this.selected = null; // Index des ausgewählten Punkts
    this.previousSelected = null;
    this.pointers = new Map();
    this.pinch = null;

    this.el = h(`
      <section class="fchart ${compact ? 'fchart--compact' : ''}">
        ${compact ? '' : `
        <div class="fchart__head">
          ${title ? `<div class="fchart__title">${esc(title)}</div>` : ''}
          <div class="fchart__value" data-ref="value">–</div>
          <div class="fchart__meta"><span class="fchart__change" data-ref="change"></span><span class="fchart__date" data-ref="date"></span></div>
        </div>`}
        <div class="fchart__plot" data-ref="plot"></div>
        ${compact ? '' : `
        <div class="fchart__controls">
          ${showPeriods ? `<div class="chips chips--periods" role="tablist">${Periods.map((p) => `
            <button type="button" class="chip ${p === period ? 'is-active' : ''}" data-period="${p}" role="tab">${esc(ctx.t(`periods.${p}`))}</button>`).join('')}</div>` : '<div></div>'}
          <div class="fchart__zoom">
            <button type="button" class="icon-btn icon-btn--sm" data-zoom="out" aria-label="${esc(ctx.t('chart.zoomOut'))}">−</button>
            <button type="button" class="icon-btn icon-btn--sm" data-zoom="reset" aria-label="${esc(ctx.t('chart.zoomReset'))}">⤢</button>
            <button type="button" class="icon-btn icon-btn--sm" data-zoom="in" aria-label="${esc(ctx.t('chart.zoomIn'))}">+</button>
          </div>
        </div>`}
      </section>`);

    this.plot = qs(this.el, '[data-ref=plot]');
    this.plot.style.height = `${this.height}px`;
    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.classList.add('fchart__svg');
    this.plot.appendChild(this.svg);

    if (!compact) this.#bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.draw());
    this.resizeObserver.observe(this.plot);
  }

  async load(period = this.period) {
    this.period = period;
    this.data = await this.loadData(period);
    this.view = { start: 0, end: Math.max(0, this.data.points.length - 1) };
    this.selected = null;
    this.previousSelected = null;
    this.el.querySelectorAll('[data-period]').forEach((b) => b.classList.toggle('is-active', b.dataset.period === period));
    this.draw();
    return this;
  }

  /** Daten direkt setzen (z. B. Monatsrückblick). */
  setData(data) {
    this.data = data;
    this.view = { start: 0, end: Math.max(0, data.points.length - 1) };
    this.selected = null;
    this.draw();
    return this;
  }

  destroy() {
    this.resizeObserver.disconnect();
  }

  /* ---------- Zeichnen ---------- */

  #layout() {
    const width = this.plot.clientWidth || 320;
    const pad = this.compact ? { l: 2, r: 2, t: 6, b: 6 } : { l: 4, r: 58, t: 14, b: 26 };
    return { width, height: this.height, pad, innerW: width - pad.l - pad.r, innerH: this.height - pad.t - pad.b };
  }

  #visiblePoints() {
    return this.data.points.slice(this.view.start, this.view.end + 1);
  }

  #scales(points) {
    const L = this.#layout();
    const t0 = points[0].date.getTime();
    const t1 = points[points.length - 1].date.getTime();
    let min = Math.min(...points.map((p) => p.value));
    let max = Math.max(...points.map((p) => p.value));
    if (this.data.startValue !== undefined && this.view.start === 0) {
      min = Math.min(min, this.data.startValue);
      max = Math.max(max, this.data.startValue);
    }
    if (min === max) { min -= 100; max += 100; }
    const span = max - min;
    min -= span * 0.12;
    max += span * 0.12;
    const x = (date) => L.pad.l + (t1 === t0 ? L.innerW / 2 : ((date.getTime() - t0) / (t1 - t0)) * L.innerW);
    const y = (v) => L.pad.t + (1 - (v - min) / (max - min)) * L.innerH;
    return { L, x, y, min, max, t0, t1 };
  }

  draw() {
    if (!this.data) return;
    const points = this.#visiblePoints();
    if (!points.length) {
      this.svg.innerHTML = '';
      return;
    }
    const { L, x, y, min, max } = this.#scales(points);
    const first = points[0];
    const last = points[points.length - 1];
    const up = last.value >= first.value;
    const trendClass = up ? 'is-up' : 'is-down';
    this.el.classList.toggle('is-up', up);
    this.el.classList.toggle('is-down', !up);

    const pts = points.map((p) => ({ x: x(p.date), y: y(p.value) }));
    const line = monotonePath(pts);
    const bottom = L.pad.t + L.innerH;
    const area = `${line} L${pts[pts.length - 1].x.toFixed(2)} ${bottom} L${pts[0].x.toFixed(2)} ${bottom} Z`;

    let axes = '';
    if (!this.compact) {
      const ticks = 4;
      for (let i = 0; i <= ticks; i++) {
        const v = min + ((max - min) * i) / ticks;
        const yy = y(v);
        axes += `<line class="fchart__grid" x1="${L.pad.l}" x2="${L.width - L.pad.r + 4}" y1="${yy}" y2="${yy}" />`;
        if (i > 0 && i < ticks + 1) axes += `<text class="fchart__ylabel" x="${L.width - 2}" y="${yy + 4}" text-anchor="end">${esc(this.ctx.currency.format(Math.round(v), { compact: Math.abs(v) >= 1_000_000 }))}</text>`;
      }
      const labelCount = Math.min(4, points.length);
      for (let i = 0; i < labelCount; i++) {
        const idx = labelCount === 1 ? 0 : Math.round((i * (points.length - 1)) / (labelCount - 1));
        const p = points[idx];
        const anchor = i === 0 ? 'start' : i === labelCount - 1 ? 'end' : 'middle';
        axes += `<text class="fchart__xlabel" x="${x(p.date)}" y="${this.height - 6}" text-anchor="${anchor}">${esc(this.#formatAxisDate(p.date))}</text>`;
      }
      if (this.view.start === 0 && this.data.startValue !== undefined) {
        const by = y(this.data.startValue);
        axes += `<line class="fchart__baseline" x1="${L.pad.l}" x2="${L.width - L.pad.r}" y1="${by}" y2="${by}" />`;
      }
    }

    this.svg.setAttribute('viewBox', `0 0 ${L.width} ${this.height}`);
    this.svg.setAttribute('width', L.width);
    this.svg.setAttribute('height', this.height);
    this.svg.innerHTML = `
      <defs>
        <linearGradient id="${this.id}-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" class="fchart__stop-top" />
          <stop offset="100%" class="fchart__stop-bottom" />
        </linearGradient>
      </defs>
      ${axes}
      <path class="fchart__area ${trendClass}" d="${area}" fill="url(#${this.id}-fill)" />
      <path class="fchart__line ${trendClass}" d="${line}" />
      ${this.compact ? `<circle class="fchart__end ${trendClass}" cx="${pts[pts.length - 1].x}" cy="${pts[pts.length - 1].y}" r="3" />` : ''}
      <g class="fchart__cursor" data-ref="cursor" style="display:none">
        <line class="fchart__crosshair" y1="${L.pad.t}" y2="${bottom}" />
        <circle class="fchart__dot-halo" r="9" />
        <circle class="fchart__dot ${trendClass}" r="4.5" />
      </g>
      <rect class="fchart__hit" x="0" y="0" width="${L.width}" height="${this.height}" fill="transparent" />`;

    this.scales = { x, y, L };
    this.#updateHead();
    if (this.selected != null) this.#showCursor(this.selected);
  }

  #formatAxisDate(date) {
    const lang = this.ctx.language;
    const days = (this.data.to - this.data.from) / 864e5 || (this.data.points.at(-1).date - this.data.points[0].date) / 864e5;
    if (this.period === '1D' || days <= 1.5) return lang.formatTime(date);
    if (days > 370) return lang.formatDate(date, { month: 'short', year: '2-digit' });
    return lang.formatShortDate(date);
  }

  #formatTooltipDate(date) {
    const lang = this.ctx.language;
    if (this.period === '1D') return lang.formatDateTime(date);
    return lang.formatDate(date);
  }

  /* ---------- Kopfzeile / Tooltip ---------- */

  #updateHead() {
    if (this.compact) return;
    const valueEl = qs(this.el, '[data-ref=value]');
    const changeEl = qs(this.el, '[data-ref=change]');
    const dateEl = qs(this.el, '[data-ref=date]');
    const { t } = this.ctx;
    const fmt = (v, o) => this.ctx.currency.format(v, o);

    if (this.selected == null) {
      const points = this.#visiblePoints();
      const first = this.view.start === 0 && this.data.startValue !== undefined ? this.data.startValue : points[0].value;
      const last = points[points.length - 1].value;
      const diff = last - first;
      valueEl.textContent = fmt(last);
      const pct = first !== 0 ? ` (${this.ctx.language.formatPercent(diff / Math.abs(first), 1)})` : '';
      changeEl.textContent = `${fmt(diff, { sign: true })}${pct}`;
      changeEl.className = `fchart__change ${diff >= 0 ? 'is-up' : 'is-down'}`;
      dateEl.textContent = this.view.start === 0 && this.view.end === this.data.points.length - 1
        ? (this.periodLabel ?? t(`periods.long.${this.period}`))
        : `${this.ctx.language.formatShortDate(points[0].date)} – ${this.ctx.language.formatShortDate(points.at(-1).date)}`;
      return;
    }

    const p = this.data.points[this.selected];
    const ref = this.previousSelected != null && this.previousSelected !== this.selected
      ? { point: this.data.points[this.previousSelected], label: t('chart.sinceSelected', { date: this.ctx.language.formatShortDate(this.data.points[this.previousSelected].date) }) }
      : { point: this.data.points[Math.max(0, this.selected - 1)], label: t('chart.sincePrevious') };
    const diff = p.value - ref.point.value;
    valueEl.textContent = fmt(p.value);
    changeEl.textContent = `${fmt(diff, { sign: true })} ${ref.label}`;
    changeEl.className = `fchart__change ${diff >= 0 ? 'is-up' : 'is-down'}`;
    dateEl.textContent = this.#formatTooltipDate(p.date);
  }

  #showCursor(index) {
    const cursor = qs(this.svg, '[data-ref=cursor]');
    if (!cursor || !this.scales) return;
    if (index < this.view.start || index > this.view.end) {
      cursor.style.display = 'none';
      return;
    }
    const p = this.data.points[index];
    const cx = this.scales.x(p.date);
    const cy = this.scales.y(p.value);
    cursor.style.display = '';
    cursor.querySelector('.fchart__crosshair').setAttribute('x1', cx);
    cursor.querySelector('.fchart__crosshair').setAttribute('x2', cx);
    cursor.querySelectorAll('circle').forEach((c) => { c.setAttribute('cx', cx); c.setAttribute('cy', cy); });
  }

  #indexAt(clientX) {
    const rect = this.svg.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = this.view.start;
    let bestDist = Infinity;
    for (let i = this.view.start; i <= this.view.end; i++) {
      const d = Math.abs(this.scales.x(this.data.points[i].date) - px);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return best;
  }

  #select(index, { commit = false } = {}) {
    if (index === this.selected && !commit) return;
    this.selected = index;
    this.#showCursor(index);
    this.#updateHead();
  }

  clearSelection() {
    this.selected = null;
    this.previousSelected = null;
    const cursor = qs(this.svg, '[data-ref=cursor]');
    if (cursor) cursor.style.display = 'none';
    this.#updateHead();
  }

  /* ---------- Zoom ---------- */

  #zoom(factor, centerIndex = null) {
    const total = this.data.points.length;
    if (total < 4) return;
    const { start, end } = this.view;
    const span = end - start;
    const newSpan = Math.max(3, Math.min(total - 1, Math.round(span * factor)));
    const center = centerIndex ?? (start + end) / 2;
    const ratio = span ? (center - start) / span : 0.5;
    let newStart = Math.round(center - newSpan * ratio);
    newStart = Math.max(0, Math.min(total - 1 - newSpan, newStart));
    this.view = { start: newStart, end: newStart + newSpan };
    this.draw();
  }

  #pan(deltaIndex) {
    const total = this.data.points.length;
    const span = this.view.end - this.view.start;
    const start = Math.max(0, Math.min(total - 1 - span, this.view.start + deltaIndex));
    if (start === this.view.start) return;
    this.view = { start, end: start + span };
    this.draw();
  }

  /* ---------- Eingaben ---------- */

  #bindEvents() {
    this.el.addEventListener('click', async (e) => {
      const periodBtn = e.target.closest('[data-period]');
      if (periodBtn) {
        await this.load(periodBtn.dataset.period);
        this.onPeriodChange?.(periodBtn.dataset.period);
        return;
      }
      const zoomBtn = e.target.closest('[data-zoom]');
      if (zoomBtn && this.data) {
        if (zoomBtn.dataset.zoom === 'in') this.#zoom(0.6, this.selected);
        else if (zoomBtn.dataset.zoom === 'out') this.#zoom(1.6, this.selected);
        else { this.view = { start: 0, end: this.data.points.length - 1 }; this.clearSelection(); this.draw(); }
      }
    });

    this.plot.addEventListener('dblclick', () => this.clearSelection());

    this.svg.addEventListener('pointerdown', (e) => {
      if (!this.data) return;
      this.svg.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { dist: Math.abs(a.x - b.x) || 1, center: this.#indexAt((a.x + b.x) / 2), midX: (a.x + b.x) / 2 };
        return;
      }
      this.hovering = false;
      if (this.selected != null) this.previousSelected = this.selected;
      this.#select(this.#indexAt(e.clientX), { commit: true });
    });

    this.svg.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) {
        if (e.pointerType === 'mouse' && this.data && this.selected == null) this.#hover(e);
        return;
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2 && this.pinch) {
        const [a, b] = [...this.pointers.values()];
        const dist = Math.abs(a.x - b.x) || 1;
        const midX = (a.x + b.x) / 2;
        if (Math.abs(dist / this.pinch.dist - 1) > 0.12) {
          this.#zoom(this.pinch.dist / dist, this.pinch.center);
          this.pinch.dist = dist;
        }
        const perPoint = this.scales.L.innerW / Math.max(1, this.view.end - this.view.start);
        if (Math.abs(midX - this.pinch.midX) > perPoint) {
          this.#pan(-Math.round((midX - this.pinch.midX) / perPoint));
          this.pinch.midX = midX;
        }
        return;
      }
      this.#select(this.#indexAt(e.clientX));
    });

    const end = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
    };
    this.svg.addEventListener('pointerup', end);
    this.svg.addEventListener('pointercancel', end);
    this.svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && this.hovering) {
        this.hovering = false;
        this.clearSelection();
      }
    });

    this.svg.addEventListener('wheel', (e) => {
      if (!this.data || !e.ctrlKey) return; // Trackpad-Pinch bzw. Strg + Mausrad
      e.preventDefault();
      this.#zoom(e.deltaY > 0 ? 1.15 : 0.87, this.#indexAt(e.clientX));
    }, { passive: false });
  }

  #hover(e) {
    this.hovering = true;
    const idx = this.#indexAt(e.clientX);
    this.#showCursor(idx);
    const saved = this.selected;
    this.selected = idx;
    this.#updateHead();
    this.selected = saved;
  }
}
