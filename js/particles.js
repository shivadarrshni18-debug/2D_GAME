(function (ns) {
  'use strict';

  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.skids = [];
      this.popups = [];
      this.maxSkids = 750;
      this.maxParticles = 320;
    }

    clear() {
      this.particles.length = 0;
      this.skids.length = 0;
      this.popups.length = 0;
    }

    addSkid(x1, y1, x2, y2, alpha = 0.42, width = 4, color = '12, 14, 20') {
      if (this.skids.length >= this.maxSkids) {
        this.skids.shift();
      }
      this.skids.push({ x1, y1, x2, y2, alpha, width, color });
    }

    emit(x, y, vx, vy, opts = {}) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      this.particles.push({
        x,
        y,
        vx,
        vy,
        size: opts.size || 5,
        endSize: opts.endSize ?? 12,
        life: opts.life || 0.45,
        maxLife: opts.life || 0.45,
        color: opts.color || '200, 210, 225',
        alpha: opts.alpha ?? 0.55,
      });
    }

    emitSparks(x, y, count = 12, color = '251, 191, 36') {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 90 + Math.random() * 240;
        this.emit(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, {
          size: 3 + Math.random() * 2.5,
          endSize: 0.5,
          life: 0.25 + Math.random() * 0.2,
          color,
          alpha: 0.95,
        });
      }
    }

    emitExhaust(x, y, angle, isNitro) {
      const back = angle + Math.PI + (Math.random() - 0.5) * 0.45;
      const spd = isNitro ? 140 + Math.random() * 90 : 45 + Math.random() * 35;
      this.emit(x, y, Math.cos(back) * spd, Math.sin(back) * spd, {
        size: isNitro ? 6.5 : 4,
        endSize: isNitro ? 1.5 : 11,
        life: isNitro ? 0.22 : 0.36,
        color: isNitro ? '34, 211, 238' : '148, 163, 184',
        alpha: isNitro ? 0.85 : 0.3,
      });
    }

    addPopup(x, y, text, color = '#22d3ee') {
      this.popups.push({
        x,
        y,
        vy: -42,
        text,
        color,
        life: 1.05,
        maxLife: 1.05,
      });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y += pop.vy * dt;
        pop.life -= dt;
        if (pop.life <= 0) {
          this.popups.splice(i, 1);
        }
      }
    }

    renderSkids(ctx) {
      for (let i = 0; i < this.skids.length; i++) {
        const s = this.skids[i];
        ctx.strokeStyle = `rgba(${s.color}, ${s.alpha})`;
        ctx.lineWidth = s.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
      }
    }

    renderParticles(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const t = 1 - p.life / p.maxLife;
        const r = p.size + (p.endSize - p.size) * t;
        const a = p.alpha * (1 - t);
        ctx.fillStyle = `rgba(${p.color}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, r), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderPopups(ctx) {
      ctx.save();
      ctx.font = '800 14px Consolas, monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        const a = Math.max(0, Math.min(1, pop.life / pop.maxLife));
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.restore();
    }
  }

  ns.ParticleSystem = ParticleSystem;
})(window.ReverseLap = window.ReverseLap || {});
