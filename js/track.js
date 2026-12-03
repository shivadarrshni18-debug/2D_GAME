(function (ns) {
  'use strict';

  const { catmullRom, dist, dot, normalize, wrapAngle } = ns.Utils;

  class Track {
    constructor(levelConfig) {
      this.config = levelConfig;
      this.roadWidth = levelConfig.roadWidth || 180;
      this.halfWidth = this.roadWidth * 0.5;
      this.sampleCount = 480;
      this.samples = [];
      this.totalLength = 0;
      this.bounds = { minX: 0, maxX: 1, minY: 0, maxY: 1, width: 1, height: 1 };

      this.checkpoints = [];
      this.boostPads = [];
      this.oilSlicks = [];
      this.barriers = [];
      this.decorations = {
        grandstands: [],
        floodlights: [],
        chevronBoards: [],
        tireStacks: [],
      };

      this._buildSpline(levelConfig.controlPoints);
      this._buildCheckpoints(levelConfig.checkpointCount || 6);
      this._buildTrackFeatures(levelConfig);
      this._buildDecorations();
    }

    _buildSpline(pts) {
      const n = pts.length;
      const stepsPerSeg = 32;
      const raw = [];

      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n];
        const p1 = pts[i];
        const p2 = pts[(i + 1) % n];
        const p3 = pts[(i + 2) % n];
        for (let s = 0; s < stepsPerSeg; s++) {
          const t = s / stepsPerSeg;
          raw.push(catmullRom(p0, p1, p2, p3, t));
        }
      }

      // Compute cumulative arc length
      const cumLen = [0];
      let total = 0;
      for (let i = 1; i <= raw.length; i++) {
        const prev = raw[i - 1];
        const curr = raw[i % raw.length];
        total += dist(prev.x, prev.y, curr.x, curr.y);
        cumLen.push(total);
      }
      this.totalLength = total;

      // Resample to uniform arc length
      const uniform = [];
      let rawIdx = 0;
      for (let k = 0; k < this.sampleCount; k++) {
        const targetS = (k / this.sampleCount) * total;
        while (rawIdx < raw.length - 1 && cumLen[rawIdx + 1] < targetS) {
          rawIdx++;
        }
        const s0 = cumLen[rawIdx];
        const s1 = cumLen[rawIdx + 1];
        const span = Math.max(1e-6, s1 - s0);
        const alpha = (targetS - s0) / span;
        const a = raw[rawIdx];
        const b = raw[(rawIdx + 1) % raw.length];
        uniform.push({
          x: a.x + (b.x - a.x) * alpha,
          y: a.y + (b.y - a.y) * alpha,
          s: targetS,
        });
      }

      // Compute tangents, normals, curvature, and bounds
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (let i = 0; i < this.sampleCount; i++) {
        const prev = uniform[(i - 1 + this.sampleCount) % this.sampleCount];
        const curr = uniform[i];
        const next = uniform[(i + 1) % this.sampleCount];
        const tangent = normalize(next.x - prev.x, next.y - prev.y);
        const normal = { x: -tangent.y, y: tangent.x };
        const angle = Math.atan2(tangent.y, tangent.x);

        const prevAngle = Math.atan2(curr.y - prev.y, curr.x - prev.x);
        const nextAngle = Math.atan2(next.y - curr.y, next.x - curr.x);
        const signedCurvature = wrapAngle(nextAngle - prevAngle);
        const curvature = Math.abs(signedCurvature);

        this.samples.push({
          index: i,
          x: curr.x,
          y: curr.y,
          s: curr.s,
          tx: tangent.x,
          ty: tangent.y,
          nx: normal.x,
          ny: normal.y,
          angle,
          curvature,
          signedCurvature,
        });

        const pad = this.halfWidth + 220;
        if (curr.x - pad < minX) minX = curr.x - pad;
        if (curr.x + pad > maxX) maxX = curr.x + pad;
        if (curr.y - pad < minY) minY = curr.y - pad;
        if (curr.y + pad > maxY) maxY = curr.y + pad;
      }

      this.bounds = {
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
      };
    }

    _buildCheckpoints(count) {
      // Index 0 is Start/Finish line; checkpoints are evenly spaced around the rest of the loop
      this.checkpoints = [];
      for (let i = 1; i <= count; i++) {
        const idx = Math.round((i / (count + 1)) * this.sampleCount) % this.sampleCount;
        const sample = this.samples[idx];
        this.checkpoints.push({
          id: i - 1,
          label: `CP${i}`,
          sampleIndex: idx,
          x: sample.x,
          y: sample.y,
          tx: sample.tx,
          ty: sample.ty,
          nx: sample.nx,
          ny: sample.ny,
          angle: sample.angle,
        });
      }
    }

    _sampleOffsetPos(fraction, lateralRatio) {
      const idx =
        ((Math.round(fraction * this.sampleCount) % this.sampleCount) + this.sampleCount) %
        this.sampleCount;
      const s = this.samples[idx];
      const offset = lateralRatio * (this.halfWidth - 26);
      return {
        sampleIndex: idx,
        x: s.x + s.nx * offset,
        y: s.y + s.ny * offset,
        angle: s.angle,
        tx: s.tx,
        ty: s.ty,
        nx: s.nx,
        ny: s.ny,
      };
    }

    _buildTrackFeatures(cfg) {
      this.boostPads = (cfg.boostPads || []).map((bp) => {
        const p = this._sampleOffsetPos(bp.t, bp.offset || 0);
        return {
          ...p,
          direction: bp.direction || 'forward', // 'forward' or 'reverse'
          width: 44,
          length: 76,
        };
      });

      this.oilSlicks = (cfg.oilSlicks || []).map((oil) => {
        const p = this._sampleOffsetPos(oil.t, oil.offset || 0);
        return {
          ...p,
          radius: oil.radius || 28,
        };
      });

      this.barriers = (cfg.barriers || []).map((bar) => {
        const p = this._sampleOffsetPos(bar.t, bar.offset || 0);
        return {
          ...p,
          radius: bar.radius || 17,
          reverseOnly: Boolean(bar.reverseOnly),
        };
      });

      this.dynamicHazards = (cfg.dynamicHazards || []).map((dh) => {
        const idx =
          ((Math.round(dh.t * this.sampleCount) % this.sampleCount) + this.sampleCount) %
          this.sampleCount;
        const s = this.samples[idx];
        return {
          sampleIndex: idx,
          baseSample: s,
          x: s.x,
          y: s.y,
          radius: dh.radius || 16,
          speed: dh.speed || 2.2,
          phase: dh.phase || 0,
          amplitude: dh.amplitude || 0.65,
          reverseOnly: Boolean(dh.reverseOnly),
        };
      });

      // Dual simultaneous target beacons paired with each checkpoint sector
      this.dualTargets = [];
      if (cfg.dualTargets) {
        this.dualTargets = this.checkpoints.map((cp, idx) => {
          const offsetIdx = (cp.sampleIndex + (idx % 2 === 0 ? 10 : -10) + this.sampleCount) % this.sampleCount;
          const s = this.samples[offsetIdx];
          const lat = (idx % 2 === 0 ? 0.5 : -0.5) * (this.halfWidth - 32);
          return {
            id: idx,
            label: `T${idx + 1}`,
            sampleIndex: offsetIdx,
            x: s.x + s.nx * lat,
            y: s.y + s.ny * lat,
            radius: 22,
          };
        });
      }
    }

    _buildDecorations() {
      const n = this.sampleCount;
      const wallEdge = this.halfWidth;

      // Grandstands flanking the Start/Finish straight
      const standOffsets = [
        { idx: 462, side: -1, len: 170 },
        { idx: 18, side: -1, len: 170 },
        { idx: 462, side: 1, len: 150 },
      ];
      for (const st of standOffsets) {
        const s = this.samples[st.idx % n];
        const lat = st.side * (wallEdge + 54);
        this.decorations.grandstands.push({
          x: s.x + s.nx * lat,
          y: s.y + s.ny * lat,
          angle: s.angle + (st.side > 0 ? Math.PI : 0),
          length: st.len,
          depth: 42,
        });
      }

      // Floodlight towers around the circuit
      for (let i = 10; i < n; i += 32) {
        const s = this.samples[i];
        const side = (i / 32) % 2 === 0 ? 1 : -1;
        const lat = side * (wallEdge + 36);
        this.decorations.floodlights.push({
          x: s.x + s.nx * lat,
          y: s.y + s.ny * lat,
          angle: s.angle,
          side,
          tx: s.x,
          ty: s.y,
        });
      }

      // Corner chevron turn boards & tire stacks on the outside of sharp bends
      for (let i = 0; i < n; i += 8) {
        const s = this.samples[i];
        if (s.curvature > 0.042) {
          // Outside of bend is opposite the curve normal turn direction
          const outSide = s.signedCurvature > 0 ? -1 : 1;
          const boardLat = outSide * (wallEdge + 30);
          this.decorations.chevronBoards.push({
            x: s.x + s.nx * boardLat,
            y: s.y + s.ny * boardLat,
            angle: s.angle + (outSide < 0 ? 0 : Math.PI),
            turnDir: s.signedCurvature > 0 ? 1 : -1,
          });

          if (s.curvature > 0.068) {
            const stackLat = outSide * (wallEdge + 18);
            this.decorations.tireStacks.push({
              x: s.x + s.nx * stackLat,
              y: s.y + s.ny * stackLat,
              angle: s.angle,
            });
          }
        }
      }
    }

    updateDynamicHazards(time) {
      const span = this.halfWidth - 26;
      for (let i = 0; i < this.dynamicHazards.length; i++) {
        const dh = this.dynamicHazards[i];
        const lat = Math.sin(time * dh.speed + dh.phase) * dh.amplitude * span;
        dh.x = dh.baseSample.x + dh.baseSample.nx * lat;
        dh.y = dh.baseSample.y + dh.baseSample.ny * lat;
      }
    }

    getSample(index) {
      const n = this.sampleCount;
      return this.samples[((index % n) + n) % n];
    }

    getPointAtOffset(sampleIndex, lateralOffset) {
      const s = this.getSample(sampleIndex);
      return {
        x: s.x + s.nx * lateralOffset,
        y: s.y + s.ny * lateralOffset,
        angle: s.angle,
        sample: s,
      };
    }

    /**
     * Finds closest centerline sample to (x, y), using hintIndex for O(1) local search
     * with full-track fallback if the car is far from the hint.
     */
    findClosestSample(x, y, hintIndex = null) {
      const n = this.sampleCount;
      let bestIdx = 0;
      let bestDistSq = Infinity;

      if (hintIndex !== null && hintIndex >= 0 && hintIndex < n) {
        const window = 34;
        for (let offset = -window; offset <= window; offset++) {
          const idx = ((hintIndex + offset) % n + n) % n;
          const s = this.samples[idx];
          const dx = x - s.x;
          const dy = y - s.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = idx;
          }
        }
        // If reasonably close to track, return fast local result
        if (bestDistSq < (this.halfWidth + 140) * (this.halfWidth + 140)) {
          const sample = this.samples[bestIdx];
          const lateral = dot(x - sample.x, y - sample.y, sample.nx, sample.ny);
          return { index: bestIdx, sample, distSq: bestDistSq, lateral };
        }
      }

      // Full fallback scan
      bestDistSq = Infinity;
      for (let i = 0; i < n; i++) {
        const s = this.samples[i];
        const dx = x - s.x;
        const dy = y - s.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }

      const sample = this.samples[bestIdx];
      const lateral = dot(x - sample.x, y - sample.y, sample.nx, sample.ny);
      return { index: bestIdx, sample, distSq: bestDistSq, lateral };
    }

    /**
     * Shortest signed sample-index delta (from -> to) wrapped around the closed loop.
     */
    indexDelta(fromIdx, toIdx) {
      const n = this.sampleCount;
      let d = (toIdx - fromIdx) % n;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      return d;
    }
  }

  ns.Track = Track;
})(window.ReverseLap = window.ReverseLap || {});
