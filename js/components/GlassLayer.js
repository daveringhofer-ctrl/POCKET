/**
 * Glaseffekt der Spar-Kugel: transparenter Körper, Rand, Reflexionen.
 * Liefert zwei SVG-Fragmente: back (hinter der Flüssigkeit) und front (davor).
 */
export class GlassLayer {
  constructor({ id, cx = 100, cy = 100, r = 88, rimColor = null }) {
    this.id = id;
    this.cx = cx;
    this.cy = cy;
    this.r = r;
    this.rimColor = rimColor;
  }

  defs() {
    const { id } = this;
    return `
      <radialGradient id="${id}-glass" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stop-color="var(--orb-glass-1)" />
        <stop offset="70%" stop-color="var(--orb-glass-2)" />
        <stop offset="100%" stop-color="var(--orb-glass-3)" />
      </radialGradient>
      <linearGradient id="${id}-shine" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff" stop-opacity="0.85" />
        <stop offset="100%" stop-color="#fff" stop-opacity="0" />
      </linearGradient>
      <radialGradient id="${id}-rim" cx="50%" cy="50%" r="50%">
        <stop offset="86%" stop-color="#fff" stop-opacity="0" />
        <stop offset="97%" stop-color="#fff" stop-opacity="0.35" />
        <stop offset="100%" stop-color="#fff" stop-opacity="0.05" />
      </radialGradient>`;
  }

  back() {
    const { id, cx, cy, r } = this;
    return `
      <ellipse class="orb-shadow" cx="${cx}" cy="${cy + r + 6}" rx="${r * 0.62}" ry="7" />
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-glass)" />`;
  }

  front() {
    const { id, cx, cy, r } = this;
    const rim = this.rimColor ? `stroke="${this.rimColor}" stroke-opacity="0.55"` : 'stroke="var(--orb-rim)"';
    return `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-rim)" />
      <circle cx="${cx}" cy="${cy}" r="${r - 0.75}" fill="none" ${rim} stroke-width="1.5" />
      <path d="M ${cx - r * 0.62} ${cy - r * 0.38} A ${r * 0.78} ${r * 0.78} 0 0 1 ${cx - r * 0.05} ${cy - r * 0.8}"
            fill="none" stroke="url(#${id}-shine)" stroke-width="${r * 0.09}" stroke-linecap="round" opacity="0.9" />
      <ellipse cx="${cx + r * 0.42}" cy="${cy - r * 0.5}" rx="${r * 0.07}" ry="${r * 0.045}" fill="#fff" opacity="0.55" transform="rotate(35 ${cx + r * 0.42} ${cy - r * 0.5})" />
      <path d="M ${cx - r * 0.55} ${cy + r * 0.62} A ${r * 0.85} ${r * 0.85} 0 0 0 ${cx + r * 0.55} ${cy + r * 0.62}"
            fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2" stroke-linecap="round" />`;
  }
}
