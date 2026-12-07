(() => {
  "use strict";

  class ParticleSystem {
    constructor(maxParticles = 240) {
      this.maxParticles = maxParticles;
      this.items = [];
    }

    clear() {
      this.items.length = 0;
    }

    spawn(opts) {
      if (this.items.length >= this.maxParticles) {
        this.items.shift();
      }
      this.items.push({
        x: opts.x,
        y: opts.y,
        vx: opts.vx || 0,
        vy: opts.vy || 0,
        size: opts.size || 2.5,
        life: opts.life || 0.6,
        maxLife: opts.life || 0.6,
        color: opts.color || "#e1c47b",
        gravity: opts.gravity || 0,
        kind: opts.kind || "dot"
      });
    }

    emitSparks(x, y, count = 10, color = "#ff8f73") {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 55 + Math.random() * 115;
        this.spawn({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          size: 1.8 + Math.random() * 1.8,
          life: 0.32 + Math.random() * 0.28,
          color,
          gravity: 240,
          kind: "spark"
        });
      }
    }

    emitBurst(x, y, count = 12, color = "#9dc98a") {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
        const speed = 35 + Math.random() * 65;
        this.spawn({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 2,
          life: 0.4 + Math.random() * 0.25,
          color,
          gravity: 40,
          kind: "dot"
        });
      }
    }

    emitWindStream(x, y, angleDeg, speedRatio) {
      const rad = (angleDeg * Math.PI) / 180;
      const speed = 38 + speedRatio * 55;
      const spread = (Math.random() - 0.5) * 14;
      const px = x - Math.cos(rad) * 26 + Math.sin(rad) * spread;
      const py = y - Math.sin(rad) * 26 - Math.cos(rad) * spread;
      this.spawn({
        x: px,
        y: py,
        vx: Math.cos(rad) * speed,
        vy: Math.sin(rad) * speed,
        size: 1.6 + speedRatio * 1.2,
        life: 0.38 + Math.random() * 0.18,
        color: speedRatio > 0.75 ? "#9dc98a" : "#d8c488",
        gravity: 0,
        kind: "wind"
      });
    }

    emitMist(x, y) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 28,
        y,
        vx: (Math.random() - 0.5) * 18,
        vy: -16 - Math.random() * 24,
        size: 2.2 + Math.random() * 2.5,
        life: 0.75 + Math.random() * 0.45,
        color: "rgba(155, 206, 191, 0.75)",
        gravity: -8,
        kind: "dot"
      });
    }

    update(delta) {
      for (let i = this.items.length - 1; i >= 0; i -= 1) {
        const p = this.items[i];
        p.life -= delta;
        if (p.life <= 0) {
          this.items.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * delta;
        p.x += p.vx * delta;
        p.y += p.vy * delta;
      }
    }

    draw(ctx) {
      ctx.save();
      for (let i = 0; i < this.items.length; i += 1) {
        const p = this.items[i];
        const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.globalAlpha = alpha;
        if (p.kind === "wind" || p.kind === "spark") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  window.DynamoParticles = new ParticleSystem();
})();
