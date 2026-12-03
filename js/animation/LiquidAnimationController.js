/**
 * Physik der Flüssigkeit in der Spar-Kugel.
 *
 * - Oberfläche neigt sich gegen die Geräteneigung (bleibt "waagrecht" zur Schwerkraft)
 * - Feder-Dämpfer-Modell sorgt für Nachschwingen
 * - Bewegung erzeugt Wellenenergie, die bei Stillstand langsam abklingt
 * - Füllstand gleitet weich zum Zielwert
 */
export class LiquidAnimationController {
  #raf = null;
  #last = 0;
  #listeners = new Set();

  constructor({ maxAngle = 0.5, stiffness = 26, damping = 4.2, idleAmplitude = 2.2, reducedMotion = null } = {}) {
    this.maxAngle = maxAngle;
    this.stiffness = stiffness;
    this.damping = damping;
    this.idleAmplitude = idleAmplitude;
    this.reducedMotion = reducedMotion ?? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.state = {
      angle: 0, // aktuelle Neigung der Oberfläche (rad)
      velocity: 0,
      targetAngle: 0,
      offsetY: 0, // leichte Verschiebung durch Vor-/Zurückneigen
      targetOffsetY: 0,
      energy: 6, // Wellenhöhe – startet leicht bewegt
      phase: 0,
      level: 0, // aktueller Füllstand 0…1
      targetLevel: 0,
    };
  }

  onFrame(fn) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  setLevel(level, { immediate = false } = {}) {
    this.state.targetLevel = Math.max(0, Math.min(1, level));
    if (immediate || this.reducedMotion) this.state.level = this.state.targetLevel;
    else this.state.energy = Math.max(this.state.energy, 8);
  }

  /** x, y: normierte Neigung −1 … 1 */
  setTilt(x, y) {
    const prevTarget = this.state.targetAngle;
    this.state.targetAngle = -x * this.maxAngle;
    this.state.targetOffsetY = y * 6;
    this.state.energy = Math.min(16, this.state.energy + Math.abs(prevTarget - this.state.targetAngle) * 30);
  }

  /** Stoß, z. B. beim Antippen der Kugel. */
  impulse(strength = 1) {
    this.state.velocity += (Math.random() > 0.5 ? 1 : -1) * 1.6 * strength;
    this.state.energy = Math.min(18, this.state.energy + 8 * strength);
  }

  start() {
    if (this.#raf) return;
    this.#last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.#last) / 1000);
      this.#last = now;
      this.#step(dt);
      this.#listeners.forEach((fn) => fn(this.state));
      this.#raf = requestAnimationFrame(loop);
    };
    this.#raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this.#raf) cancelAnimationFrame(this.#raf);
    this.#raf = null;
  }

  #step(dt) {
    const s = this.state;
    if (this.reducedMotion) {
      s.angle = s.targetAngle;
      s.level = s.targetLevel;
      s.energy = 0;
      return;
    }
    // Feder-Dämpfer für die Oberflächenneigung
    const acc = this.stiffness * (s.targetAngle - s.angle) - this.damping * s.velocity;
    s.velocity += acc * dt;
    s.angle += s.velocity * dt;
    s.angle = Math.max(-0.9, Math.min(0.9, s.angle));

    s.offsetY += (s.targetOffsetY - s.offsetY) * Math.min(1, dt * 3);
    s.level += (s.targetLevel - s.level) * Math.min(1, dt * 2.2);
    if (Math.abs(s.targetLevel - s.level) < 0.002) s.level = s.targetLevel; // exakt einrasten (100 % statt 99 %)

    // Bewegung → Wellen; Stillstand → langsames Abklingen auf Ruhewelle
    s.energy += Math.abs(s.velocity) * dt * 14;
    s.energy = this.idleAmplitude + (s.energy - this.idleAmplitude) * Math.exp(-dt * 0.9);
    s.energy = Math.min(18, s.energy);
    s.phase += dt * (2.2 + s.energy * 0.12);
  }
}
