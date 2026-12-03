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
      this._trackCache = { key: null, canvas: null };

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
      const {
        track,
        level,
        player,
        rivals,
        particles,
        isReversePhase,
        nextCheckpointIdx,
        activeDualTargetIdx = -1,
        time,
        showMinimap = true,
      } = state;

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
      this._drawFeatures(ctx, track, isReversePhase, activeDualTargetIdx, time);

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
      if (showMinimap) {
        this._drawMinimap(
          ctx,
          track,
          player,
          rivals,
          isReversePhase,
          nextCheckpointIdx,
          activeDualTargetIdx
        );
      }

      ctx.restore();
    }

    /**
     * Animated racing hero scene for the Main Menu: sweeping night circuit,
     * animated curbs & speed slipstreams, and a detailed GT sports car.
     */
    renderMenuBackdrop(time) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Pure Black base with subtle Deep Blue telemetry grid
      ctx.fillStyle = PALETTE.black;
      ctx.fillRect(0, 0, w, h);

      const gridStep = 72;
      const gridShift = (time * 36) % gridStep;
      ctx.strokeStyle = 'rgba(22, 119, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -gridShift; x < w + gridStep; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y < h; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Sweeping diagonal race track curve on the right side
      const p0 = { x: w * 0.34, y: h * 1.12 };
      const p1 = { x: w * 0.56, y: h * 0.58 };
      const p2 = { x: w * 0.78, y: h * 0.28 };
      const p3 = { x: w * 1.12, y: -h * 0.14 };

      const traceMenuCurve = () => {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
      };

      const roadW = Math.max(230, Math.min(340, w * 0.25));
      ctx.lineCap = 'round';

      // Outer Electric Blue aura
      traceMenuCurve();
      ctx.strokeStyle = 'rgba(22, 119, 255, 0.16)';
      ctx.lineWidth = roadW + 46;
      ctx.stroke();

      // Dark Navy curb base
      traceMenuCurve();
      ctx.strokeStyle = PALETTE.navy;
      ctx.lineWidth = roadW + 24;
      ctx.stroke();

      // Animated Electric Blue / White racing curbs
      traceMenuCurve();
      ctx.save();
      ctx.strokeStyle = PALETTE.electricBlue;
      ctx.lineWidth = roadW + 16;
      ctx.setLineDash([40, 40]);
      ctx.lineDashOffset = -time * 260;
      ctx.stroke();
      ctx.restore();

      // Deep Blue shoulder trim
      traceMenuCurve();
      ctx.strokeStyle = PALETTE.deepBlue;
      ctx.lineWidth = roadW + 2;
      ctx.stroke();

      // Main Dark Navy asphalt
      traceMenuCurve();
      ctx.strokeStyle = PALETTE.navy;
      ctx.lineWidth = roadW - 10;
      ctx.stroke();

      // Animated dashed center lane
      traceMenuCurve();
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 4;
      ctx.setLineDash([34, 42]);
      ctx.lineDashOffset = -time * 340;
      ctx.stroke();
      ctx.restore();

      // Animated speed slipstream streaks along the track
      ctx.save();
      for (let i = 0; i < 14; i++) {
        const phase = ((time * (0.55 + (i % 3) * 0.18) + i * 0.17) % 1);
        const sx = lerp(w * 0.35, w * 1.08, phase) + (i % 5 - 2) * 32;
        const sy = lerp(h * 1.05, -h * 0.08, phase) + (i % 4 - 1.5) * 26;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(22, 119, 255, 0.45)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 44, sy + 36);
        ctx.stroke();
      }
      ctx.restore();

      // Hero GT Sports Car on the curve
      const carX = w * 0.72 + Math.sin(time * 1.7) * 8;
      const carY = h * 0.51 + Math.cos(time * 2.1) * 6;
      const carAngle = -0.66 + Math.sin(time * 1.4) * 0.025;
      this._drawHeroSportsCar(ctx, carX, carY, carAngle, time);

      ctx.restore();
    }

    _drawHeroSportsCar(ctx, x, y, angle, time) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(3.1, 3.1);

      // Headlight beams sweeping ahead
      const beam = ctx.createLinearGradient(28, 0, 155, 0);
      beam.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
      beam.addColorStop(0.45, 'rgba(22, 119, 255, 0.18)');
      beam.addColorStop(1, 'rgba(22, 119, 255, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(28, -11);
      ctx.lineTo(155, -36);
      ctx.lineTo(155, 36);
      ctx.lineTo(28, 11);
      ctx.closePath();
      ctx.fill();

      // Underglow aura
      ctx.shadowColor = PALETTE.electricBlue;
      ctx.shadowBlur = 24;
      ctx.fillStyle = 'rgba(22, 119, 255, 0.22)';
      ctx.beginPath();
      ctx.roundRect(-34, -17, 68, 34, 8);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Twin exhaust nitro pulse
      const flameLen = 14 + Math.sin(time * 28) * 5;
      const flameGrad = ctx.createLinearGradient(-32, 0, -32 - flameLen, 0);
      flameGrad.addColorStop(0, PALETTE.white);
      flameGrad.addColorStop(0.45, PALETTE.electricBlue);
      flameGrad.addColorStop(1, 'rgba(22, 119, 255, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-31, -8);
      ctx.lineTo(-31 - flameLen, -6);
      ctx.lineTo(-31, -4);
      ctx.moveTo(-31, 4);
      ctx.lineTo(-31 - flameLen, 6);
      ctx.lineTo(-31, 8);
      ctx.fill();

      // Tires
      ctx.fillStyle = PALETTE.black;
      ctx.fillRect(12, -16.5, 13, 4);
      ctx.fillRect(12, 12.5, 13, 4);
      ctx.fillRect(-23, -16.5, 14, 4);
      ctx.fillRect(-23, 12.5, 14, 4);

      // Front splitter & rear diffuser
      ctx.fillStyle = PALETTE.deepBlue;
      ctx.beginPath();
      ctx.roundRect(-32, -14.5, 65, 29, 7);
      ctx.fill();

      // Main sculpted White GT body
      ctx.fillStyle = PALETTE.white;
      ctx.beginPath();
      ctx.roundRect(-30, -13, 60, 26, 6);
      ctx.fill();

      // Hood intake & side aero vents (Dark Navy)
      ctx.fillStyle = PALETTE.navy;
      ctx.fillRect(10, -8, 10, 16);
      ctx.fillRect(-8, -12, 12, 2.5);
      ctx.fillRect(-8, 9.5, 12, 2.5);

      // Electric Blue twin racing stripes
      ctx.fillStyle = PALETTE.electricBlue;
      ctx.fillRect(-29, -3.5, 58, 2.6);
      ctx.fillRect(-29, 0.9, 58, 2.6);

      // Carbon canopy / cockpit
      ctx.fillStyle = PALETTE.black;
      ctx.beginPath();
      ctx.roundRect(-13, -9.5, 22, 19, 4);
      ctx.fill();

      // Cockpit specular line
      ctx.strokeStyle = 'rgba(22, 119, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-9, -7);
      ctx.lineTo(5, -7);
      ctx.stroke();

      // Rear GT Wing
      ctx.fillStyle = PALETTE.black;
      ctx.fillRect(-33, -14.5, 6, 29);
      ctx.fillStyle = PALETTE.electricBlue;
      ctx.fillRect(-33, -14.5, 2, 29);

      // Headlights & glowing tail strip
      ctx.fillStyle = PALETTE.white;
      ctx.shadowColor = PALETTE.white;
      ctx.shadowBlur = 8;
      ctx.fillRect(27.5, -10.5, 2.5, 5);
      ctx.fillRect(27.5, 5.5, 2.5, 5);

      ctx.fillStyle = PALETTE.electricBlue;
      ctx.shadowColor = PALETTE.electricBlue;
      ctx.shadowBlur = 10;
      ctx.fillRect(-30, -10, 2, 6);
      ctx.fillRect(-30, 4, 2, 6);
      ctx.shadowBlur = 0;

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

    _ensureTrackCache(track, theme) {
      const key = `${track.config.id}_${track.roadWidth}`;
      if (this._trackCache.key === key && this._trackCache.canvas) {
        return this._trackCache.canvas;
      }

      if (typeof document === 'undefined' || !document.createElement) {
        return null;
      }

      const off = document.createElement('canvas');
      if (!off || !off.getContext) return null;

      off.width = Math.ceil(track.bounds.width);
      off.height = Math.ceil(track.bounds.height);
      const octx = off.getContext('2d');
      if (!octx || !octx.save) return null;

      octx.save();
      octx.translate(-track.bounds.minX, -track.bounds.minY);
      this._drawStaticTrackEnvironment(octx, track, theme);
      octx.restore();

      this._trackCache = { key, canvas: off };
      return off;
    }

    _drawStaticTrackEnvironment(ctx, track, theme) {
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

      // 1. Outer Run-off Shoulder Apron
      traceCenterline();
      ctx.strokeStyle = PALETTE.navy;
      ctx.lineWidth = track.roadWidth + 68;
      ctx.stroke();

      traceCenterline();
      ctx.strokeStyle = PALETTE.black;
      ctx.lineWidth = track.roadWidth + 54;
      ctx.stroke();

      // 2. Armco Guardrail Boundary + Outer Posts
      traceCenterline();
      ctx.strokeStyle = PALETTE.deepBlue;
      ctx.lineWidth = track.roadWidth + 28;
      ctx.stroke();

      for (let i = 0; i < n; i += 8) {
        const s = samples[i];
        const postDist = track.halfWidth + 13;
        ctx.fillStyle = PALETTE.white;
        ctx.fillRect(s.x + s.nx * postDist - 2, s.y + s.ny * postDist - 2, 4, 4);
        ctx.fillRect(s.x - s.nx * postDist - 2, s.y - s.ny * postDist - 2, 4, 4);
      }

      // 3. FIA-Style Curb Base & Alternating Electric Blue / White Rumble Strips
      traceCenterline();
      ctx.strokeStyle = theme.curbB;
      ctx.lineWidth = track.roadWidth + 18;
      ctx.stroke();

      traceCenterline();
      ctx.save();
      ctx.strokeStyle = theme.curbA;
      ctx.lineWidth = track.roadWidth + 14;
      ctx.setLineDash([28, 28]);
      ctx.stroke();
      ctx.restore();

      // 4. Crisp White Track Collision Boundary Lines
      traceCenterline();
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = track.roadWidth + 2;
      ctx.stroke();

      // 5. Main Asphalt Surface
      traceCenterline();
      ctx.strokeStyle = theme.asphalt;
      ctx.lineWidth = track.roadWidth - 5;
      ctx.stroke();

      // 6. Subtle Darkened Racing Line Rubber Groove
      traceCenterline();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.lineWidth = track.roadWidth * 0.44;
      ctx.stroke();

      // 7. Crisp White Dashed Center Road Marking
      traceCenterline();
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 3;
      ctx.setLineDash([24, 28]);
      ctx.stroke();
      ctx.restore();

      // 8. Starting Grid Slots (staggered F1/GT grid boxes behind Start Line)
      for (let slot = 0; slot < 6; slot++) {
        const idx = (n - 14 - slot * 6) % n;
        const gs = samples[idx];
        const laneSide = slot % 2 === 0 ? -1 : 1;
        const lat = laneSide * (track.halfWidth * 0.34);
        ctx.save();
        ctx.translate(gs.x + gs.nx * lat, gs.y + gs.ny * lat);
        ctx.rotate(gs.angle);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(8, -14);
        ctx.lineTo(22, -14);
        ctx.lineTo(22, 14);
        ctx.lineTo(8, 14);
        ctx.stroke();
        ctx.restore();
      }

      // "START" stencil behind grid
      const startLabelSample = samples[(n - 8) % n];
      ctx.save();
      ctx.translate(startLabelSample.x, startLabelSample.y);
      ctx.rotate(startLabelSample.angle + Math.PI * 0.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.font = '900 16px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('START', 0, 5);
      ctx.restore();

      // 9. Checkered Start / Finish Line at sample 0
      const sf = samples[0];
      ctx.save();
      ctx.translate(sf.x, sf.y);
      ctx.rotate(sf.angle);
      const squares = 12;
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

      // "FINISH" stencil just ahead of checkered line
      const finLabelSample = samples[7];
      ctx.save();
      ctx.translate(finLabelSample.x, finLabelSample.y);
      ctx.rotate(finLabelSample.angle + Math.PI * 0.5);
      ctx.fillStyle = 'rgba(22, 119, 255, 0.8)';
      ctx.font = '900 15px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('FINISH', 0, 5);
      ctx.restore();

      // 10. Roadside Decorations (Grandstands, Tire Stacks, Corner Chevron Boards, Floodlights)
      const deco = track.decorations;
      if (!deco) return;

      // Grandstands
      for (const st of deco.grandstands) {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.angle);
        ctx.fillStyle = PALETTE.navy;
        ctx.strokeStyle = PALETTE.electricBlue;
        ctx.lineWidth = 2;
        ctx.fillRect(-st.length * 0.5, -st.depth * 0.5, st.length, st.depth);
        ctx.strokeRect(-st.length * 0.5, -st.depth * 0.5, st.length, st.depth);

        // Tiered spectator bleachers
        for (let r = -12; r <= 12; r += 8) {
          ctx.fillStyle = r === -12 ? PALETTE.electricBlue : 'rgba(255, 255, 255, 0.22)';
          ctx.fillRect(-st.length * 0.46, r - 2, st.length * 0.92, 3);
        }
        ctx.restore();
      }

      // Tire stacks at sharp corner exits
      for (const ts of deco.tireStacks) {
        ctx.save();
        ctx.translate(ts.x, ts.y);
        ctx.rotate(ts.angle);
        for (let t = -12; t <= 12; t += 12) {
          ctx.fillStyle = PALETTE.black;
          ctx.strokeStyle = t === 0 ? PALETTE.electricBlue : PALETTE.white;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(t, 0, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Corner Chevron Turn Boards
      for (const cb of deco.chevronBoards) {
        ctx.save();
        ctx.translate(cb.x, cb.y);
        ctx.rotate(cb.angle);
        ctx.fillStyle = PALETTE.deepBlue;
        ctx.strokeStyle = PALETTE.white;
        ctx.lineWidth = 1.5;
        ctx.fillRect(-16, -7, 32, 14);
        ctx.strokeRect(-16, -7, 32, 14);

        ctx.strokeStyle = PALETTE.electricBlue;
        ctx.lineWidth = 2.2;
        const dir = cb.turnDir >= 0 ? 1 : -1;
        for (let x = -8; x <= 8; x += 8) {
          ctx.beginPath();
          ctx.moveTo(x - 3 * dir, -4);
          ctx.lineTo(x + 3 * dir, 0);
          ctx.lineTo(x - 3 * dir, 4);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Floodlight Towers + Soft Light Pools
      for (const fl of deco.floodlights) {
        const pool = ctx.createRadialGradient(fl.tx, fl.ty, 10, fl.tx, fl.ty, track.halfWidth * 1.15);
        pool.addColorStop(0, 'rgba(22, 119, 255, 0.11)');
        pool.addColorStop(1, 'rgba(22, 119, 255, 0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.arc(fl.tx, fl.ty, track.halfWidth * 1.15, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(fl.x, fl.y);
        ctx.fillStyle = PALETTE.deepBlue;
        ctx.strokeStyle = PALETTE.electricBlue;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.white;
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawTrack(ctx, track, theme, isReversePhase, nextCheckpointIdx, time) {
      const samples = track.samples;
      const n = samples.length;

      // Blit pre-rendered static track environment (or fallback in non-DOM tests)
      const cached = this._ensureTrackCache(track, theme);
      if (cached) {
        ctx.drawImage(cached, track.bounds.minX, track.bounds.minY);
      } else {
        this._drawStaticTrackEnvironment(ctx, track, theme);
      }

      // Reverse Lap Pulsing Curb Highlight
      if (isReversePhase) {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y);
        for (let i = 1; i < n; i++) {
          ctx.lineTo(samples[i].x, samples[i].y);
        }
        ctx.closePath();
        const revAlpha = 0.45 + 0.35 * Math.sin(time * 7);
        ctx.strokeStyle = `rgba(22, 119, 255, ${revAlpha.toFixed(2)})`;
        ctx.lineWidth = track.roadWidth + 14;
        ctx.setLineDash([28, 28]);
        ctx.stroke();
        ctx.restore();
      }

      // Animated Directional Chevrons (flip 180 deg during Reverse Lap)
      const pulse = 0.45 + 0.4 * Math.sin(time * 6);
      const chevronColor = isReversePhase
        ? `rgba(255, 255, 255, ${pulse.toFixed(2)})`
        : 'rgba(22, 119, 255, 0.45)';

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

      // Overhead Start/Finish Gantry Bridge with animated Electric Blue beacons
      const sf = samples[0];
      ctx.save();
      ctx.translate(sf.x, sf.y);
      ctx.rotate(sf.angle);

      ctx.fillStyle = PALETTE.black;
      ctx.strokeStyle = PALETTE.electricBlue;
      ctx.lineWidth = 2;
      ctx.fillRect(-7, -track.halfWidth - 10, 14, track.roadWidth + 20);
      ctx.strokeRect(-7, -track.halfWidth - 10, 14, track.roadWidth + 20);

      for (let y = -track.halfWidth + 14; y <= track.halfWidth - 14; y += 28) {
        const lit = Math.sin(time * 6 + y * 0.1) > 0;
        ctx.fillStyle = lit ? PALETTE.electricBlue : PALETTE.white;
        ctx.beginPath();
        ctx.arc(0, y, 3, 0, Math.PI * 2);
        ctx.fill();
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

    _drawFeatures(ctx, track, isReversePhase, activeDualTargetIdx, time) {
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

      // Dual Simultaneous Target Beacon (paired with current Checkpoint Gate)
      if (
        activeDualTargetIdx >= 0 &&
        track.dualTargets &&
        track.dualTargets[activeDualTargetIdx]
      ) {
        const dtgt = track.dualTargets[activeDualTargetIdx];
        const pulseR = dtgt.radius + Math.sin(time * 8) * 3.5;
        ctx.save();
        ctx.translate(dtgt.x, dtgt.y);

        ctx.fillStyle = 'rgba(22, 119, 255, 0.22)';
        ctx.shadowColor = PALETTE.electricBlue;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = PALETTE.white;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = PALETTE.electricBlue;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, dtgt.radius * 0.52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = PALETTE.white;
        ctx.font = '800 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(dtgt.label, 0, -pulseR - 6);
        ctx.restore();
      }

      // Static Barriers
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

      // Dynamic Patrol Hazards (moving lateral drone barriers)
      if (track.dynamicHazards) {
        for (let i = 0; i < track.dynamicHazards.length; i++) {
          const dh = track.dynamicHazards[i];
          if (dh.reverseOnly && !isReversePhase) continue;

          // Subtle patrol rail line across track width
          const s = dh.baseSample;
          const railSpan = dh.amplitude * (track.halfWidth - 26);
          ctx.save();
          ctx.strokeStyle = 'rgba(22, 119, 255, 0.25)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(s.x - s.nx * railSpan, s.y - s.ny * railSpan);
          ctx.lineTo(s.x + s.nx * railSpan, s.y + s.ny * railSpan);
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.translate(dh.x, dh.y);
          ctx.rotate(time * 4);
          ctx.fillStyle = PALETTE.electricBlue;
          ctx.shadowColor = PALETTE.electricBlue;
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(0, 0, dh.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;

          ctx.strokeStyle = PALETTE.white;
          ctx.lineWidth = 2;
          ctx.strokeRect(-dh.radius * 0.55, -dh.radius * 0.55, dh.radius * 1.1, dh.radius * 1.1);
          ctx.restore();
        }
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

    _drawMinimap(
      ctx,
      track,
      player,
      rivals,
      isReversePhase,
      nextCheckpointIdx,
      activeDualTargetIdx = -1
    ) {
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

      // Dual simultaneous target beacon
      if (
        activeDualTargetIdx >= 0 &&
        track.dualTargets &&
        track.dualTargets[activeDualTargetIdx]
      ) {
        const dtgt = track.dualTargets[activeDualTargetIdx];
        ctx.strokeStyle = PALETTE.white;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mapX(dtgt.x), mapY(dtgt.y), 4.5, 0, Math.PI * 2);
        ctx.stroke();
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

    /**
     * Renders a crisp miniature circuit preview inside a Level Selection card.
     */
    static drawTrackPreview(canvas, level, isUnlocked) {
      if (!canvas || !ns.Track) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width || 280;
      const h = canvas.height || 110;
      const tr = new ns.Track(level);

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = PALETTE.navy;
      ctx.fillRect(0, 0, w, h);

      // Subtle preview grid
      ctx.strokeStyle = 'rgba(22, 119, 255, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 20; x < w; x += 28) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 18; y < h; y += 28) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      const pad = 16;
      const scale = Math.min(
        (w - pad * 2) / tr.bounds.width,
        (h - pad * 2) / tr.bounds.height
      );
      const offX = (w - tr.bounds.width * scale) * 0.5 - tr.bounds.minX * scale;
      const offY = (h - tr.bounds.height * scale) * 0.5 - tr.bounds.minY * scale;

      const px = (wx) => offX + wx * scale;
      const py = (wy) => offY + wy * scale;

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Outer Electric Blue glow
      ctx.beginPath();
      for (let i = 0; i < tr.samples.length; i += 4) {
        const s = tr.samples[i];
        if (i === 0) ctx.moveTo(px(s.x), py(s.y));
        else ctx.lineTo(px(s.x), py(s.y));
      }
      ctx.closePath();

      ctx.strokeStyle = isUnlocked ? 'rgba(22, 119, 255, 0.35)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 9;
      ctx.stroke();

      ctx.strokeStyle = isUnlocked ? PALETTE.electricBlue : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Start/Finish square
      const sf = tr.samples[0];
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(px(sf.x) - 3.5, py(sf.y) - 3.5, 7, 7);

      // Obstacles / Dynamic Hazards preview dots
      ctx.fillStyle = isUnlocked ? PALETTE.white : 'rgba(255, 255, 255, 0.35)';
      const markers = [...tr.barriers, ...(tr.dynamicHazards || [])];
      for (let i = 0; i < markers.length; i++) {
        const m = markers[i];
        ctx.beginPath();
        ctx.arc(px(m.x), py(m.y), 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  ns.Renderer = Renderer;
})(window.ReverseLap = window.ReverseLap || {});
