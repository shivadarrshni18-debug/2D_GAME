(function (ns) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.engineOsc = null;
      this.engineSub = null;
      this.engineGain = null;
      this.driftNoise = null;
      this.driftGain = null;
      this.initialized = false;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();

        // Continuous engine hum
        this.engineOsc = this.ctx.createOscillator();
        this.engineSub = this.ctx.createOscillator();
        const engineFilter = this.ctx.createBiquadFilter();
        this.engineGain = this.ctx.createGain();

        this.engineOsc.type = 'sawtooth';
        this.engineSub.type = 'triangle';
        this.engineOsc.frequency.value = 55;
        this.engineSub.frequency.value = 27.5;

        engineFilter.type = 'lowpass';
        engineFilter.frequency.value = 280;

        this.engineGain.gain.value = 0;

        this.engineOsc.connect(engineFilter);
        this.engineSub.connect(engineFilter);
        engineFilter.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);

        this.engineOsc.start();
        this.engineSub.start();

        // Continuous filtered noise for tire screech
        const bufferSize = this.ctx.sampleRate * 1.5;
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }

        this.driftNoise = this.ctx.createBufferSource();
        this.driftNoise.buffer = noiseBuffer;
        this.driftNoise.loop = true;

        const driftFilter = this.ctx.createBiquadFilter();
        driftFilter.type = 'bandpass';
        driftFilter.frequency.value = 1350;
        driftFilter.Q.value = 4.5;

        this.driftGain = this.ctx.createGain();
        this.driftGain.gain.value = 0;

        this.driftNoise.connect(driftFilter);
        driftFilter.connect(this.driftGain);
        this.driftGain.connect(this.ctx.destination);
        this.driftNoise.start();

        this.initialized = true;
      } catch (_) {
        // Ignore if audio context cannot start
      }
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.muted) {
        this.silenceContinuous();
      }
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    silenceContinuous() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, now, 0.04);
      this.driftGain.gain.setTargetAtTime(0, now, 0.04);
    }

    updateContinuous(speedRatio, isDrifting, driftIntensity, isNitro) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const clampedSpeed = Math.max(0, Math.min(1.3, speedRatio));
      const baseFreq = 48 + clampedSpeed * 115 + (isNitro ? 28 : 0);

      this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.04);
      this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
      this.engineGain.gain.setTargetAtTime(0.035 + clampedSpeed * 0.045, now, 0.05);

      const screechLevel = isDrifting ? Math.min(0.09, driftIntensity * 0.08) : 0;
      this.driftGain.gain.setTargetAtTime(screechLevel, now, 0.03);
    }

    playTone(freq, duration, type = 'sine', volume = 0.14, delay = 0, endFreq = null) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;

      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
      }

      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }

    playCountdown(isGo) {
      if (isGo) {
        this.playTone(880, 0.28, 'triangle', 0.2, 0, 1175);
      } else {
        this.playTone(440, 0.14, 'triangle', 0.16);
      }
    }

    playCheckpoint(isReverse) {
      if (isReverse) {
        this.playTone(620, 0.09, 'square', 0.1, 0, 780);
        this.playTone(930, 0.12, 'triangle', 0.12, 0.07);
      } else {
        this.playTone(587, 0.08, 'triangle', 0.12, 0);
        this.playTone(880, 0.13, 'triangle', 0.14, 0.06);
      }
    }

    playReverseAlarm() {
      this.playTone(760, 0.14, 'sawtooth', 0.15, 0, 520);
      this.playTone(980, 0.16, 'sawtooth', 0.16, 0.14, 620);
      this.playTone(1180, 0.22, 'sawtooth', 0.16, 0.3, 740);
    }

    playNearMiss() {
      this.playTone(920, 0.14, 'sine', 0.12, 0, 340);
    }

    playBoostPad() {
      this.playTone(320, 0.22, 'sawtooth', 0.12, 0, 960);
    }

    playCollision(intensity = 0.6) {
      const vol = Math.min(0.24, 0.07 + intensity * 0.18);
      this.playTone(140, 0.18, 'sawtooth', vol, 0, 42);
      this.playTone(90, 0.22, 'square', vol * 0.7, 0, 32);
    }

    playWin() {
      this.silenceContinuous();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.22, 'triangle', 0.16, idx * 0.09);
      });
    }

    playLose() {
      this.silenceContinuous();
      this.playTone(320, 0.2, 'sawtooth', 0.15, 0, 220);
      this.playTone(210, 0.32, 'sawtooth', 0.15, 0.18, 95);
    }
  }

  ns.SoundEngine = SoundEngine;
})(window.ReverseLap = window.ReverseLap || {});
