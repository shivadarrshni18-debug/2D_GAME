(function (ns) {
  'use strict';

  const { lerp } = ns.Utils;

  const PALETTE = {
    black: '#000000',
    navy: '#071426',
    deepBlue: '#0A1F3D',
    electricBlue: '#1677FF',
    white: '#FFFFFF',
  };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;

      this.camX = 0;
      this.camY = 0;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;

      // Rain drops in screen space for wet circuits
      this.rainDrops = [];
      for (let i = 0; i < 85; i++) {
        this.rainDrops.push({
          x: Math.random(),
          y: Math.random(),
          len: 12 + Math.random() * 14,
          speed: 1.1 + Math.random() * 0.7,
        });
      }

      this.resize();
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      this.width = Math.max(320, rect.width || window.innerWidth);
      this.height = Math.max(240, rect.height || window.innerHeight);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
    }

    triggerShake(intensity = 10, duration = 0.25) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }

    snapCamera(x, y) {
      this.camX = x;
      this.camY = y;
    }

    updateCamera(dt, targetCar) {
      const lookX = targetCar.x + targetCar.vx * 0.17;
      const lookY = targetCar.y + targetCar.vy * 0.17;
      const smooth = 1 - Math.exp(-7.5 * dt);
      this.camX = lerp(this.camX, lookX, smooth);
      this.camY = lerp(this.camY, lookY, smooth);

      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      } else {
        this.shakeIntensity = 0;
      }
    }

    render(state) {
      const ctx = this.ctx;
      const { track, level, player, rivals, particles, isReversePhase, nextCheckpointIdx, time } =
        state;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Background
      ctx.fillStyle = level.theme.bg;
      ctx.fillRect(0, 0, this.width, this.height);

      // Camera transform
      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTimer > 0) {
        shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
        shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      }

      const viewLeft = this.camX - this.width * 0.5 + shakeX;
      const viewTop = this.camY - this.height * 0.5 + shakeY;

      ctx.save();
      ctx.translate(-viewLeft, -viewTop);

      this._drawGrid(ctx, viewLeft, viewTop, level.theme.gridColor);
      this._drawTrack(ctx, track, level.theme, isReversePhase, nextCheckpointIdx, time);
      this._drawFeatures(ctx, track, isReversePhase, time);

      particles.renderSkids(ctx);

      // Render AI rivals then player on top
      for (let i = 0; i < rivals.length; i++) {
        this._drawCar(ctx, rivals[i], false, isReversePhase, level.theme.rain);
      }
      this._drawCar(ctx, player, true, isReversePhase, level.theme.rain);

      particles.renderParticles(ctx);
      particles.renderPopups(ctx);

      ctx.restore();

      // Screen-space weather & Reverse Lap Electric Blue vignette
      if (level.theme.rain) {
        this._drawRain(ctx, time);
      }
      if (isReversePhase) {
        this._drawReverseVignette(ctx, time);
      }

      // Live Minimap (bottom-right)
      this._drawMinimap(ctx, track, player, rivals, isReversePhase, nextCheckpointIdx);

      ctx.restore();
    }

    _drawGrid(ctx, viewLeft, viewTop, gridColor) {
      const step = 120;
      const startX = Math.floor(viewLeft / step) * step;
      const startY = Math.floor(viewTop / step) * step;
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = startX; x < viewLeft + this.width + step; x += step) {
        ctx.moveTo(x, viewTop);
        ctx.lineTo(x, viewTop + this.height);
      }
      for (let y = startY; y < viewTop + this.height + step; y += step) {
        ctx.moveTo(viewLeft, y);
        ctx.lineTo(viewLeft + this.width, y);
      }
      ctx.stroke();
    }

    _drawTrack(ctx, track, theme, isReversePhase, nextCheckpointIdx, time) {
      const samples = track.samples;
      const n = samples.length;

      const traceCenterline = () => {
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y);
        for (let i = 1; i < n; i++) {
          ctx.lineTo(samples[i].x, samples[i].y);
        }
        ctx.closePath();
      };

      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Outer shadow halo
      traceCenterline();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.lineWidth = track.roadWidth + 28;
      ctx.stroke();

      // Outer curb base
      traceCenterline();
      ctx.strokeStyle = theme.curbB;
      ctx.lineWidth = track.roadWidth + 18;
      ctx.stroke();

      // Dashed curbs (glows Electric Blue / White on Reverse Lap)
      traceCenterline();
      ctx.save();
      ctx.strokeStyle = isReversePhase ? theme.curbReverseA : theme.curbA;
      ctx.lineWidth = track.roadWidth + 13;
      ctx.setLineDash([28, 28]);
      ctx.stroke();
      ctx.restore();

      // Road edge trim
      traceCenterline();
      ctx.strokeStyle = theme.asphaltEdge;
      ctx.lineWidth = track.roadWidth + 2;
      ctx.stroke();

      // Main asphalt
      traceCenterline();
      ctx.strokeStyle = theme.asphalt;
      ctx.lineWidth = track.roadWidth - 6;
      ctx.stroke();

      // Subtle center racing guideline
      traceCenterline();
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([22, 28]);
      ctx.stroke();
      ctx.restore();

      // Directional Chevrons (flip 180 deg & pulse Electric Blue/White during Reverse Lap)
      const pulse = 0.45 + 0.4 * Math.sin(time * 6);
      const chevronColor = isReversePhase
        ? `rgba(255, 255, 255, ${pulse.toFixed(2)})`
        : 'rgba(22, 119, 255, 0.38)';

      ctx.strokeStyle = chevronColor;
      ctx.lineWidth = 3;
      for (let i = 8; i < n; i += 16) {
        const s = samples[i];
        const dir = isReversePhase ? s.angle + Math.PI : s.angle;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(dir);
        ctx.beginPath();
        ctx.moveTo(-8, -12);
        ctx.lineTo(6, 0);
        ctx.lineTo(-8, 12);
        ctx.stroke();
        ctx.restore();
      }

      // Start / Finish Line at sample 0
      const sf = samples[0];
      ctx.save();
      ctx.translate(sf.x, sf.y);
      ctx.rotate(sf.angle);
      const squares = 10;
      const sqSize = (track.roadWidth - 8) / squares;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < squares; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.white : PALETTE.navy;
          ctx.fillRect(
            -sqSize + row * sqSize,
            -track.halfWidth + 4 + col * sqSize,
            sqSize,
            sqSize
          );
        }
      }
      ctx.restore();

      // Checkpoints
      for (let i = 0; i < track.checkpoints.length; i++) {
        const cp = track.checkpoints[i];
        const isNext = nextCheckpointIdx === i;
        ctx.save();
        ctx.translate(cp.x, cp.y);
        ctx.rotate(cp.angle);

        ctx.strokeStyle = isNext
          ? isReversePhase
            ? PALETTE.white
            : PALETTE.electricBlue
          : 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = isNext ? 5 : 2;
        if (isNext) {
          ctx.shadowColor = PALETTE.electricBlue;
          ctx.shadowBlur = 14;
        }
        ctx.setLineDash(isNext ? [] : [8, 8]);
        ctx.beginPath();
        ctx.moveTo(0, -track.halfWidth + 6);
        ctx.lineTo(0, track.halfWidth - 6);
        ctx.stroke();
        ctx.shadowBlur = 0;

        if (isNext) {
          ctx.fillStyle = PALETTE.white;
          ctx.font = '800 12px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(cp.label, 0, -track.halfWidth - 10);
        }
        ctx.restore();
      }

      // Highlight Finish Line when all checkpoints are cleared
      if (nextCheckpointIdx === -1) {
        ctx.save();
        ctx.translate(sf.x, sf.y);
        ctx.rotate(sf.angle);
        ctx.strokeStyle = PALETTE.electricBlue;
        ctx.shadowColor = PALETTE.electricBlue;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 5;
        ctx.strokeRect(-14, -track.halfWidth + 4, 28, track.roadWidth - 8);
        ctx.restore();
      }
    }

    _drawFeatures(ctx, track, isReversePhase, time) {
      // Oil slicks (deep obsidian sheen)
      for (let i = 0; i < track.oilSlicks.length; i++) {
        const oil = track.oilSlicks[i];
        const grad = ctx.createRadialGradient(oil.x, oil.y, 4, oil.x, oil.y, oil.radius);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
        grad.addColorStop(0.7, 'rgba(10, 31, 61, 0.72)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(oil.x, oil.y, oil.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(oil.x, oil.y, oil.radius * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Boost Pads
      for (let i = 0; i < track.boostPads.length; i++) {
        const bp = track.boostPads[i];
        const active =
          (bp.direction === 'forward' && !isReversePhase) ||
          (bp.direction === 'reverse' && isReversePhase);
        const counterFlow = isReversePhase && bp.direction === 'forward';
        const dirAngle = bp.direction === 'reverse' ? bp.angle + Math.PI : bp.angle;

        ctx.save();
        ctx.translate(bp.x, bp.y);
        ctx.rotate(dirAngle);

        ctx.fillStyle = active
          ? 'rgba(22, 119, 255, 0.28)'
          : counterFlow
          ? 'rgba(0, 0, 0, 0.65)'
          : 'rgba(10, 31, 61, 0.35)';
        ctx.strokeStyle = active
          ? PALETTE.electricBlue
          : counterFlow
          ? 'rgba(255, 255, 255, 0.45)'
          : 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 2;
        if (active) {
          ctx.shadowColor = PALETTE.electricBlue;
          ctx.shadowBlur = 12;
        }
        ctx.fillRect(-bp.length * 0.5, -bp.width * 0.5, bp.length, bp.width);
        ctx.strokeRect(-bp.length * 0.5, -bp.width * 0.5, bp.length, bp.width);
        ctx.shadowBlur = 0;

        const shift = ((time * 40) % 20) - 10;
        ctx.strokeStyle = active
          ? PALETTE.white
          : counterFlow
          ? 'rgba(255, 255, 255, 0.4)'
          : 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 2.5;
        for (let k = -18; k <= 18; k += 18) {
          ctx.beginPath();
          ctx.moveTo(k - 6 + shift * 0.4, -10);
          ctx.lineTo(k + 5 + shift * 0.4, 0);
          ctx.lineTo(k - 6 + shift * 0.4, 10);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Barriers
      for (let i = 0; i < track.barriers.length; i++) {
        const bar = track.barriers[i];
        if (bar.reverseOnly && !isReversePhase) continue;

        ctx.save();
        ctx.translate(bar.x, bar.y);
        ctx.fillStyle = bar.reverseOnly ? PALETTE.electricBlue : PALETTE.deepBlue;
        ctx.shadowColor = PALETTE.electricBlue;
        ctx.shadowBlur = bar.reverseOnly ? 14 : 6;
        ctx.beginPath();
        ctx.arc(0, 0, bar.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = PALETTE.black;
        ctx.beginPath();
        ctx.arc(0, 0, bar.radius * 0.52, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = PALETTE.white;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, bar.radius - 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawCar(ctx, car, isPlayer, isReversePhase, isNightRain) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);

      const hl = car.length * 0.5;
      const hw = car.width * 0.5;

      // Headlight cone
      if (isPlayer || isNightRain || isReversePhase) {
        const beamGrad = ctx.createLinearGradient(hl, 0, hl + 100, 0);
        beamGrad.addColorStop(
          0,
          isPlayer ? 'rgba(255, 255, 255, 0.28)' : 'rgba(22, 119, 255, 0.25)'
        );
        beamGrad.addColorStop(1, 'rgba(22, 119, 255, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(hl, -hw * 0.7);
        ctx.lineTo(hl + 100, -hw * 2.2);
        ctx.lineTo(hl + 100, hw * 2.2);
        ctx.lineTo(hl, hw * 0.7);
        ctx.closePath();
        ctx.fill();
      }

      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.beginPath();
      ctx.roundRect(-hl + 2, -hw + 3, car.length, car.width, 5);
      ctx.fill();

      // Wheels
      ctx.fillStyle = PALETTE.black;
      ctx.fillRect(hl * 0.35, -hw - 2, 10, 3);
      ctx.fillRect(hl * 0.35, hw - 1, 10, 3);
      ctx.fillRect(-hl * 0.7, -hw - 2, 10, 3);
      ctx.fillRect(-hl * 0.7, hw - 1, 10, 3);

      // Car Body
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(-hl, -hw, car.length, car.width, 5);
      ctx.fill();

      // Center Racing Stripe
      ctx.fillStyle = car.accent;
      ctx.fillRect(-hl + 4, -2.5, car.length - 8, 5);

      // Windshield & Cabin
      ctx.fillStyle = PALETTE.navy;
      ctx.beginPath();
      ctx.roundRect(-6, -hw + 3, 15, car.width - 6, 3);
      ctx.fill();

      // Rear Spoiler
      ctx.fillStyle = PALETTE.black;
      ctx.fillRect(-hl - 1, -hw + 1, 5, car.width - 2);

      // Brake / Tail Lights (glowing Electric Blue / White)
      if (car.isBraking) {
        ctx.fillStyle = PALETTE.electricBlue;
        ctx.shadowColor = PALETTE.electricBlue;
        ctx.shadowBlur = 12;
        ctx.fillRect(-hl - 1, -hw + 2, 3, 5);
        ctx.fillRect(-hl - 1, hw - 7, 3, 5);
        ctx.shadowBlur = 0;
      }

      // Crisp silhouette outline
      ctx.strokeStyle = isPlayer ? PALETTE.electricBlue : 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = isPlayer ? 1.8 : 1.1;
      if (isPlayer) {
        ctx.shadowColor = PALETTE.electricBlue;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.roundRect(-hl - 0.5, -hw - 0.5, car.length + 1, car.width + 1, 5.5);
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.restore();
    }

    _drawRain(ctx, time) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i];
        const x = ((d.x + time * 0.22 * d.speed) % 1) * this.width;
        const y = ((d.y + time * 0.9 * d.speed) % 1) * this.height;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + d.len);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawReverseVignette(ctx, time) {
      const pulse = 0.16 + 0.08 * Math.sin(time * 5);
      const grad = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.5,
        this.height * 0.32,
        this.width * 0.5,
        this.height * 0.5,
        this.width * 0.72
      );
      grad.addColorStop(0, 'rgba(22, 119, 255, 0)');
      grad.addColorStop(1, `rgba(22, 119, 255, ${pulse.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    _drawMinimap(ctx, track, player, rivals, isReversePhase, nextCheckpointIdx) {
      const boxW = 190;
      const boxH = 148;
      const pad = 18;
      const x0 = this.width - boxW - pad;
      const y0 = this.height - boxH - pad;

      ctx.save();
      ctx.fillStyle = 'rgba(7, 20, 38, 0.88)';
      ctx.strokeStyle = isReversePhase ? PALETTE.electricBlue : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.5;
      if (isReversePhase) {
        ctx.shadowColor = PALETTE.electricBlue;
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.roundRect(x0, y0, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      const innerPad = 14;
      const scale = Math.min(
        (boxW - innerPad * 2) / track.bounds.width,
        (boxH - innerPad * 2) / track.bounds.height
      );

      const offsetX =
        x0 + (boxW - track.bounds.width * scale) * 0.5 - track.bounds.minX * scale;
      const offsetY =
        y0 + (boxH - track.bounds.height * scale) * 0.5 - track.bounds.minY * scale;

      const mapX = (wx) => offsetX + wx * scale;
      const mapY = (wy) => offsetY + wy * scale;

      // Track outline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < track.samples.length; i += 4) {
        const s = track.samples[i];
        const mx = mapX(s.x);
        const my = mapY(s.y);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      }
      ctx.closePath();
      ctx.stroke();

      // Start/Finish marker
      const sf = track.samples[0];
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(mapX(sf.x) - 3, mapY(sf.y) - 3, 6, 6);

      // Next checkpoint target
      if (nextCheckpointIdx >= 0 && track.checkpoints[nextCheckpointIdx]) {
        const cp = track.checkpoints[nextCheckpointIdx];
        ctx.fillStyle = PALETTE.electricBlue;
        ctx.beginPath();
        ctx.arc(mapX(cp.x), mapY(cp.y), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rivals
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (let i = 0; i < rivals.length; i++) {
        const r = rivals[i];
        ctx.beginPath();
        ctx.arc(mapX(r.x), mapY(r.y), 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player marker
      ctx.fillStyle = PALETTE.electricBlue;
      ctx.beginPath();
      ctx.arc(mapX(player.x), mapY(player.y), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.restore();
    }
  }

  ns.Renderer = Renderer;
})(window.ReverseLap = window.ReverseLap || {});
