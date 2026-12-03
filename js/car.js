(function (ns) {
  'use strict';

  const { clamp, angleDiff, dot, dist } = ns.Utils;

  class Car {
    constructor(opts) {
      this.id = opts.id || 'car';
      this.isPlayer = Boolean(opts.isPlayer);
      this.x = opts.x || 0;
      this.y = opts.y || 0;
      this.vx = 0;
      this.vy = 0;
      this.angle = opts.angle || 0;

      this.length = 38;
      this.width = 20;
      this.radius = 15;

      this.color = opts.color || '#FFFFFF';
      this.accent = opts.accent || '#1677FF';
      this.number = opts.number || '01';

      // Performance tuning
      this.maxSpeed = opts.maxSpeed || 645;
      this.accel = opts.accel || 740;
      this.brakeForce = opts.brakeForce || 950;
      this.maxReverse = 240;
      this.turnRate = opts.turnRate || 3.45;

      // State
      this.hull = 100;
      this.nitro = 100;
      this.isNitro = false;
      this.isBraking = false;
      this.isHandbrake = false;
      this.isDrifting = false;
      this.driftIntensity = 0;

      this.boostTimer = 0;
      this.slowTimer = 0;
      this.oilTimer = 0;
      this.damageCooldown = 0;
      this.nearMissCooldown = 0;

      this.trackIndex = opts.trackIndex || 0;
      this.lateralOffset = 0;

      // AI state
      this.aiLaneOffset = opts.aiLaneOffset || 0;
      this.aiSpeedFactor = opts.aiSpeedFactor || 1.0;
      this.aiLookAhead = opts.aiLookAhead || 14;

      // Previous rear tire positions for smooth skid marks
      this.prevRearLeft = null;
      this.prevRearRight = null;
    }

    get speed() {
      return Math.hypot(this.vx, this.vy);
    }

    getRearTirePositions() {
      const fx = Math.cos(this.angle);
      const fy = Math.sin(this.angle);
      const rx = -fy;
      const ry = fx;
      const rearBack = -this.length * 0.34;
      const halfTrack = this.width * 0.42;
      return {
        left: {
          x: this.x + fx * rearBack - rx * halfTrack,
          y: this.y + fy * rearBack - ry * halfTrack,
        },
        right: {
          x: this.x + fx * rearBack + rx * halfTrack,
          y: this.y + fy * rearBack + ry * halfTrack,
        },
      };
    }

    updatePlayer(dt, input, track, gripFactor, particles, sound, isReversePhase) {
      let throttle = 0;
      if (input.up) throttle += 1;
      if (input.down) throttle -= 1;

      let steer = 0;
      if (input.left) steer -= 1;
      if (input.right) steer += 1;

      this.isHandbrake = Boolean(input.handbrake);
      const wantsNitro = Boolean(input.nitro) && this.nitro > 1 && throttle >= 0;
      this.isNitro = wantsNitro;

      if (this.isNitro) {
        this.nitro = Math.max(0, this.nitro - 28 * dt);
      } else {
        this.nitro = Math.min(100, this.nitro + 4.5 * dt);
      }

      this._stepPhysics(dt, throttle, steer, track, gripFactor, particles, sound, isReversePhase);
    }

    updateAI(dt, track, gripFactor, particles, isReversePhase) {
      // AI always races forward along the circuit
      const sample = track.getSample(this.trackIndex);
      const lookSample = track.getSample(this.trackIndex + this.aiLookAhead);
      const targetX = lookSample.x + lookSample.nx * (this.aiLaneOffset * (track.halfWidth - 28));
      const targetY = lookSample.y + lookSample.ny * (this.aiLaneOffset * (track.halfWidth - 28));

      const desiredAngle = Math.atan2(targetY - this.y, targetX - this.x);
      const diff = angleDiff(desiredAngle, this.angle);
      const steer = clamp(diff * 2.3, -1, 1);

      // Slow slightly for tight corners ahead
      const aheadCurve = track.getSample(this.trackIndex + 18).curvature + sample.curvature;
      let throttle = 1.0;
      if (aheadCurve > 0.22 && this.speed > this.maxSpeed * 0.65) {
        throttle = 0.45;
      }

      this.isHandbrake = false;
      this.isNitro = false;

      this._stepPhysics(dt, throttle, steer, track, gripFactor, particles, null, isReversePhase);
    }

    _stepPhysics(dt, throttle, steer, track, gripFactor, particles, sound, isReversePhase) {
      if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
      if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.oilTimer > 0) this.oilTimer = Math.max(0, this.oilTimer - dt);
      if (this.damageCooldown > 0) this.damageCooldown = Math.max(0, this.damageCooldown - dt);
      if (this.nearMissCooldown > 0) this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);

      const fx = Math.cos(this.angle);
      const fy = Math.sin(this.angle);
      const rx = -fy;
      const ry = fx;

      let forwardVel = dot(this.vx, this.vy, fx, fy);
      let lateralVel = dot(this.vx, this.vy, rx, ry);

      // Top speed modifiers
      let topSpd = this.maxSpeed * (this.isPlayer ? 1 : this.aiSpeedFactor);
      let accelForce = this.accel;

      if (this.isNitro) {
        topSpd *= 1.32;
        accelForce *= 1.45;
      }
      if (this.boostTimer > 0) {
        topSpd *= 1.36;
        accelForce *= 1.6;
      }
      if (this.slowTimer > 0) {
        topSpd *= 0.56;
      }

      // Throttle & braking
      this.isBraking = false;
      if (throttle > 0) {
        if (forwardVel < -20) {
          this.isBraking = true;
          forwardVel += this.brakeForce * dt;
        } else {
          forwardVel += accelForce * throttle * dt;
        }
      } else if (throttle < 0) {
        if (forwardVel > 25) {
          this.isBraking = true;
          forwardVel -= this.brakeForce * dt;
        } else {
          forwardVel -= accelForce * 0.55 * dt;
        }
      } else {
        // Engine braking / rolling drag
        forwardVel *= Math.pow(0.45, dt);
      }

      if (this.isHandbrake && forwardVel > 60) {
        this.isBraking = true;
        forwardVel -= 260 * dt;
      }

      // Clamp forward / reverse velocity smoothly
      if (forwardVel > topSpd) {
        forwardVel = topSpd + (forwardVel - topSpd) * Math.pow(0.25, dt);
      }
      if (forwardVel < -this.maxReverse) {
        forwardVel = -this.maxReverse;
      }

      // Steering (scales smoothly with speed, flips in reverse)
      const speedMag = Math.abs(forwardVel);
      const steerAuth = clamp(speedMag / 115, 0, 1);
      const reverseSign = forwardVel >= -10 ? 1 : -1;
      const handbrakeTurnBoost = this.isHandbrake ? 1.48 : 1.0;
      const oilWobble = this.oilTimer > 0 ? Math.sin(performance.now() * 0.025) * 0.65 : 0;

      this.angle +=
        (steer * this.turnRate * handbrakeTurnBoost * steerAuth * reverseSign + oilWobble) * dt;

      // Lateral grip & drift feel
      let latGrip = (this.isHandbrake ? 2.5 : 9.4) * gripFactor;
      if (this.oilTimer > 0) latGrip *= 0.25;
      lateralVel *= Math.exp(-latGrip * dt);

      // Reconstruct world velocity using updated heading
      const nfx = Math.cos(this.angle);
      const nfy = Math.sin(this.angle);
      const nrx = -nfy;
      const nry = nfx;

      this.vx = nfx * forwardVel + nrx * lateralVel;
      this.vy = nfy * forwardVel + nry * lateralVel;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Drift detection + particles
      const absLat = Math.abs(lateralVel);
      this.isDrifting = absLat > 88 && speedMag > 165;
      this.driftIntensity = clamp((absLat - 75) / 220, 0, 1);

      if (this.isPlayer) {
        const tires = this.getRearTirePositions();
        if ((this.isDrifting || this.isHandbrake) && speedMag > 120) {
          if (this.prevRearLeft && this.prevRearRight) {
            const skidAlpha = clamp(0.18 + this.driftIntensity * 0.35, 0.18, 0.52);
            particles.addSkid(this.prevRearLeft.x, this.prevRearLeft.y, tires.left.x, tires.left.y, skidAlpha, 3.6);
            particles.addSkid(this.prevRearRight.x, this.prevRearRight.y, tires.right.x, tires.right.y, skidAlpha, 3.6);
          }
          if (Math.random() < 0.65) {
            particles.emit(tires.left.x, tires.left.y, -this.vx * 0.1, -this.vy * 0.1, {
              size: 4,
              endSize: 13,
              life: 0.35,
              color: '255, 255, 255',
              alpha: 0.28,
            });
          }
        }
        this.prevRearLeft = tires.left;
        this.prevRearRight = tires.right;

        if ((this.isNitro || this.boostTimer > 0) && Math.random() < 0.85) {
          const exX = this.x - nfx * (this.length * 0.52);
          const exY = this.y - nfy * (this.length * 0.52);
          particles.emitExhaust(exX, exY, this.angle, true);
        }
      }

      // Track boundary collision & surface features
      this._resolveTrackCollisions(track, particles, sound, isReversePhase);
    }

    _resolveTrackCollisions(track, particles, sound, isReversePhase) {
      const closest = track.findClosestSample(this.x, this.y, this.trackIndex);
      this.trackIndex = closest.index;
      this.lateralOffset = closest.lateral;

      const s = closest.sample;
      const maxLat = track.halfWidth - this.radius;

      // Wall guardrail collision
      if (Math.abs(closest.lateral) > maxLat) {
        const sign = closest.lateral >= 0 ? 1 : -1;
        const overflow = Math.abs(closest.lateral) - maxLat;
        this.x -= s.nx * sign * overflow;
        this.y -= s.ny * sign * overflow;

        const outX = s.nx * sign;
        const outY = s.ny * sign;
        const vn = dot(this.vx, this.vy, outX, outY);

        if (vn > 0) {
          // Reflect outward velocity & apply wall scrape
          this.vx -= (1.35 * vn) * outX;
          this.vy -= (1.35 * vn) * outY;
          this.vx *= 0.84;
          this.vy *= 0.84;

          if (this.isPlayer && vn > 145) {
            particles.emitSparks(this.x + outX * this.radius, this.y + outY * this.radius, 10);
            if (sound) sound.playCollision(clamp(vn / 450, 0.2, 1));
            if (this.damageCooldown <= 0 && vn > 195) {
              const dmg = clamp((vn - 175) * 0.045, 4, 18);
              this.hull = Math.max(0, this.hull - dmg);
              this.damageCooldown = 0.28;
            }
          }
        }
      }

      // Static Barriers & Dynamic Patrol Hazards
      const obstacles =
        track.dynamicHazards && track.dynamicHazards.length > 0
          ? track.barriers.concat(track.dynamicHazards)
          : track.barriers;

      for (let i = 0; i < obstacles.length; i++) {
        const bar = obstacles[i];
        if (bar.reverseOnly && !isReversePhase) continue;

        const d = dist(this.x, this.y, bar.x, bar.y);
        const minDist = this.radius + bar.radius;
        if (d < minDist && d > 1e-4) {
          const nx = (this.x - bar.x) / d;
          const ny = (this.y - bar.y) / d;
          this.x = bar.x + nx * minDist;
          this.y = bar.y + ny * minDist;

          const vn = dot(this.vx, this.vy, nx, ny);
          if (vn < 0) {
            this.vx -= 1.5 * vn * nx;
            this.vy -= 1.5 * vn * ny;
            this.vx *= 0.78;
            this.vy *= 0.78;

            if (this.isPlayer && Math.abs(vn) > 100) {
              particles.emitSparks(bar.x + nx * bar.radius, bar.y + ny * bar.radius, 12, '255, 255, 255');
              if (sound) sound.playCollision(0.7);
              if (this.damageCooldown <= 0) {
                const dmg = clamp(Math.abs(vn) * 0.055, 6, 20);
                this.hull = Math.max(0, this.hull - dmg);
                this.damageCooldown = 0.3;
              }
            }
          }
        }
      }

      // Boost Pads & Oil Slicks (player)
      if (this.isPlayer) {
        for (let i = 0; i < track.boostPads.length; i++) {
          const bp = track.boostPads[i];
          if (dist(this.x, this.y, bp.x, bp.y) < 34) {
            const padActiveForPlayer =
              (bp.direction === 'forward' && !isReversePhase) ||
              (bp.direction === 'reverse' && isReversePhase);

            if (padActiveForPlayer) {
              if (this.boostTimer < 0.7) {
                this.boostTimer = 0.95;
                this.nitro = Math.min(100, this.nitro + 18);
                particles.addPopup(this.x, this.y - 26, 'BOOST +NITRO!', '#1677FF');
                if (sound) sound.playBoostPad();
              }
            } else if (isReversePhase && bp.direction === 'forward') {
              // Counter-flow pad penalizes you if you stay on the old forward line!
              if (this.slowTimer < 0.4) {
                this.slowTimer = 0.75;
                particles.addPopup(this.x, this.y - 26, 'COUNTER-FLOW!', '#FFFFFF');
              }
            }
          }
        }

        for (let i = 0; i < track.oilSlicks.length; i++) {
          const oil = track.oilSlicks[i];
          if (dist(this.x, this.y, oil.x, oil.y) < oil.radius + 8) {
            if (this.oilTimer < 0.35) {
              this.oilTimer = 0.85;
              particles.addPopup(this.x, this.y - 26, 'OIL SLICK!', '#FFFFFF');
            }
          }
        }
      }
    }
  }

  ns.Car = Car;
})(window.ReverseLap = window.ReverseLap || {});
