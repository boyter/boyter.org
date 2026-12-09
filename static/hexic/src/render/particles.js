// particles.js — a lightweight particle system for "juice": bursts of glowing
// sparks when pieces are cleared, flowers bloom, bombs explode, etc. Particles
// live in screen space and are drawn with additive blending for a glow.

const MAX_PARTICLES = 700;

export class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  // Emit a burst of `count` particles at screen (x,y).
  burst(x, y, color, count = 12, opts = {}) {
    const speed = opts.speed ?? 0.16;        // px per ms
    const life = opts.life ?? 600;           // ms
    const size = opts.size ?? 3;             // px
    const gravity = opts.gravity ?? 0.00045; // px per ms^2
    const spread = opts.spread ?? Math.PI * 2;
    const baseAngle = opts.angle ?? 0;
    const upward = opts.upward ?? 0;
    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (Math.random() - 0.5) * spread;
      const v = speed * (0.4 + Math.random());
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - upward,
        life: life * (0.6 + Math.random() * 0.7),
        maxLife: life,
        color,
        size: size * (0.6 + Math.random() * 0.9),
        gravity,
      });
    }
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  // A directional spray (e.g. debris flying out of an explosion).
  spray(x, y, color, count = 20, opts = {}) {
    this.burst(x, y, color, count, { ...opts, spread: opts.spread ?? Math.PI * 0.6 });
  }

  update(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
    }
    if (this.particles.some((p) => p.life <= 0)) {
      this.particles = this.particles.filter((p) => p.life > 0);
    }
  }

  render(ctx) {
    const ps = this.particles;
    if (!ps.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of ps) {
      const t = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.4 + 0.6 * t)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  clear() {
    this.particles.length = 0;
  }
}

export default ParticleSystem;