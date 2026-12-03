(function (ns) {
  'use strict';

  const {
    clamp,
    dot,
    dist,
    formatTime,
    formatScore,
    loadRecords,
    saveRecord,
    loadUnlockedLevels,
    unlockLevel,
    clearProgressAndRecords,
  } = ns.Utils;
  const { Track, Car, ParticleSystem, Renderer, SoundEngine, LEVELS } = ns;

  const RIVAL_COLORS = [
    { color: '#0A1F3D', accent: '#1677FF' },
    { color: '#071426', accent: '#FFFFFF' },
    { color: '#0A1F3D', accent: '#FFFFFF' },
    { color: '#1677FF', accent: '#071426' },
    { color: '#071426', accent: '#1677FF' },
  ];

  class ReverseLapGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.renderer = new Renderer(this.canvas);
      this.particles = new ParticleSystem();
      this.sound = new SoundEngine();

      this.state = 'MENU'; // MENU | COUNTDOWN | RACING | PAUSED | WIN | LOSE
      this.currentLevelIdx = 0;
      this.level = LEVELS[0];
      this.track = new Track(this.level);

      this.player = null;
      this.rivals = [];
      this.prevTrackIndex = 0;

      // Race telemetry
      this.totalTime = 0;
      this.timeRemaining = 0;
      this.elapsedTime = 0;
      this.lap1Time = null;
      this.countdownTimer = 0;
      this.lastCountdownStep = 4;

      this.isReversePhase = false;
      this.reverseGraceTimer = 0;
      this.alertTimer = 0;
      this.nextCpOrder = 0;
      this.clearedCheckpoints = new Set();

      this.score = 0;
      this.driftScoreBank = 0;
      this.nearMissCount = 0;
      this.multiplier = 1.0;
      this.comboDecayTimer = 0;
      this.loseReason = '';

      this.input = {
        up: false,
        down: false,
        left: false,
        right: false,
        handbrake: false,
        nitro: false,
      };

      this.settings = {
        screenShake: true,
        showMinimap: true,
      };
      this.activeMenuModal = null; // 'LEVELS' | 'HOW_TO' | 'SETTINGS' | null

      this._bindDOM();
      this._bindInputs();
      this._refreshMenuTelemetry();
      this._renderLevelCards();
      this._syncSoundUI();
      this._initPreviewTrack();

      this.lastFrameTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }

    _bindDOM() {
      this.dom = {
        hud: document.getElementById('hud'),
        hudTrackCode: document.getElementById('hudTrackCode'),
        hudTrackName: document.getElementById('hudTrackName'),
        hudPhaseBadge: document.getElementById('hudPhaseBadge'),
        hudCheckpoints: document.getElementById('hudCheckpoints'),
        hudCpText: document.getElementById('hudCpText'),
        hudTimer: document.getElementById('hudTimer'),
        hudSplit: document.getElementById('hudSplit'),
        hudAlert: document.getElementById('hudAlert'),
        hudScore: document.getElementById('hudScore'),
        hudCombo: document.getElementById('hudCombo'),
        hudHullText: document.getElementById('hudHullText'),
        hudHullBar: document.getElementById('hudHullBar'),
        hudNitroText: document.getElementById('hudNitroText'),
        hudNitroBar: document.getElementById('hudNitroBar'),
        hudSpeed: document.getElementById('hudSpeed'),
        hudGear: document.getElementById('hudGear'),
        hudDriftTag: document.getElementById('hudDriftTag'),
        hudFeed: document.getElementById('hudFeed'),

        menuOverlay: document.getElementById('menuOverlay'),
        menuBestScore: document.getElementById('menuBestScore'),
        menuActiveCircuit: document.getElementById('menuActiveCircuit'),
        btnPlayGame: document.getElementById('btnPlayGame'),
        btnSelectLevel: document.getElementById('btnSelectLevel'),
        btnHowToPlay: document.getElementById('btnHowToPlay'),
        btnSettings: document.getElementById('btnSettings'),
        btnMenuSound: document.getElementById('btnMenuSound'),
        menuSoundText: document.getElementById('menuSoundText'),

        levelSelectOverlay: document.getElementById('levelSelectOverlay'),
        btnCloseLevels: document.getElementById('btnCloseLevels'),
        levelCards: document.getElementById('levelCards'),

        howToPlayOverlay: document.getElementById('howToPlayOverlay'),
        btnCloseHowTo: document.getElementById('btnCloseHowTo'),
        btnHowToBackBottom: document.getElementById('btnHowToBackBottom'),

        settingsOverlay: document.getElementById('settingsOverlay'),
        btnCloseSettings: document.getElementById('btnCloseSettings'),
        btnSettingSound: document.getElementById('btnSettingSound'),
        btnSettingShake: document.getElementById('btnSettingShake'),
        btnSettingMinimap: document.getElementById('btnSettingMinimap'),
        btnResetRecords: document.getElementById('btnResetRecords'),

        countdownOverlay: document.getElementById('countdownOverlay'),
        countdownText: document.getElementById('countdownText'),
        countdownSub: document.getElementById('countdownSub'),
        pauseOverlay: document.getElementById('pauseOverlay'),
        pauseTrackTitle: document.getElementById('pauseTrackTitle'),
        resultOverlay: document.getElementById('resultOverlay'),
        resultBadge: document.getElementById('resultBadge'),
        resultTitle: document.getElementById('resultTitle'),
        resultReason: document.getElementById('resultReason'),
        resultStats: document.getElementById('resultStats'),

        btnHudRestart: document.getElementById('btnHudRestart'),
        btnHudPause: document.getElementById('btnHudPause'),
        btnHudMute: document.getElementById('btnHudMute'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        btnPauseMenu: document.getElementById('btnPauseMenu'),
        btnNextLevel: document.getElementById('btnNextLevel'),
        btnResultRestart: document.getElementById('btnResultRestart'),
        btnResultMenu: document.getElementById('btnResultMenu'),
      };

      // Main Menu Navigation
      this.dom.btnPlayGame.addEventListener('click', () => {
        this.sound.init();
        this.startLevel(this.currentLevelIdx);
      });
      this.dom.btnSelectLevel.addEventListener('click', () => this._openMenuModal('LEVELS'));
      this.dom.btnHowToPlay.addEventListener('click', () => this._openMenuModal('HOW_TO'));
      this.dom.btnSettings.addEventListener('click', () => this._openMenuModal('SETTINGS'));
      this.dom.btnMenuSound.addEventListener('click', () => this._toggleMute());

      this.dom.btnCloseLevels.addEventListener('click', () => this._closeMenuModals());
      this.dom.btnCloseHowTo.addEventListener('click', () => this._closeMenuModals());
      this.dom.btnHowToBackBottom.addEventListener('click', () => this._closeMenuModals());
      this.dom.btnCloseSettings.addEventListener('click', () => this._closeMenuModals());

      // Settings Toggles
      this.dom.btnSettingSound.addEventListener('click', () => this._toggleMute());
      this.dom.btnSettingShake.addEventListener('click', () => {
        this.settings.screenShake = !this.settings.screenShake;
        this._syncSettingsUI();
      });
      this.dom.btnSettingMinimap.addEventListener('click', () => {
        this.settings.showMinimap = !this.settings.showMinimap;
        this._syncSettingsUI();
      });
      this.dom.btnResetRecords.addEventListener('click', () => {
        clearProgressAndRecords();
        this.currentLevelIdx = 0;
        this._refreshMenuTelemetry();
        this._renderLevelCards();
        this.dom.btnResetRecords.textContent = 'CLEARED';
        setTimeout(() => {
          this.dom.btnResetRecords.textContent = 'CLEAR';
        }, 1200);
      });

      // Race Controls
      this.dom.btnHudRestart.addEventListener('click', () => this.restartLevel());
      this.dom.btnHudPause.addEventListener('click', () => this.togglePause());
      this.dom.btnHudMute.addEventListener('click', () => this._toggleMute());

      this.dom.btnResume.addEventListener('click', () => this.togglePause());
      this.dom.btnPauseRestart.addEventListener('click', () => this.restartLevel());
      this.dom.btnPauseMenu.addEventListener('click', () => this.showMenu());

      this.dom.btnNextLevel.addEventListener('click', () => {
        const nextIdx = (this.currentLevelIdx + 1) % LEVELS.length;
        if (this._isLevelUnlocked(LEVELS[nextIdx])) {
          this.startLevel(nextIdx);
        }
      });
      this.dom.btnResultRestart.addEventListener('click', () => this.restartLevel());
      this.dom.btnResultMenu.addEventListener('click', () => this.showMenu());
    }

    _bindInputs() {
      window.addEventListener('resize', () => this.renderer.resize());

      const setKey = (code, pressed, e) => {
        switch (code) {
          case 'KeyW':
          case 'ArrowUp':
            this.input.up = pressed;
            break;
          case 'KeyS':
          case 'ArrowDown':
            this.input.down = pressed;
            break;
          case 'KeyA':
          case 'ArrowLeft':
            this.input.left = pressed;
            break;
          case 'KeyD':
          case 'ArrowRight':
            this.input.right = pressed;
            break;
          case 'Space':
            this.input.handbrake = pressed;
            if (pressed && e && (this.state === 'RACING' || this.state === 'COUNTDOWN')) {
              e.preventDefault();
            }
            break;
          case 'ShiftLeft':
          case 'ShiftRight':
            this.input.nitro = pressed;
            break;
          default:
            break;
        }
      };

      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
        }
        setKey(e.code, true, e);

        if (e.repeat) return;

        if (e.code === 'KeyR' && this.state !== 'MENU') {
          this.restartLevel();
        } else if (e.code === 'Escape' && this.state === 'MENU' && this.activeMenuModal) {
          this._closeMenuModals();
        } else if (e.code === 'Enter' && this.state === 'MENU' && !this.activeMenuModal) {
          this.sound.init();
          this.startLevel(this.currentLevelIdx);
        } else if (e.code === 'KeyP' || e.code === 'Escape') {
          if (this.state === 'RACING' || this.state === 'PAUSED') {
            this.togglePause();
          }
        } else if (e.code === 'KeyM') {
          this._toggleMute();
        }
      });

      window.addEventListener('keyup', (e) => setKey(e.code, false, e));
    }

    _openMenuModal(which) {
      this._closeMenuModals();
      this.activeMenuModal = which;
      if (which === 'LEVELS') {
        this._renderLevelCards();
        this.dom.levelSelectOverlay.classList.remove('hidden');
      } else if (which === 'HOW_TO') {
        this.dom.howToPlayOverlay.classList.remove('hidden');
      } else if (which === 'SETTINGS') {
        this._syncSettingsUI();
        this.dom.settingsOverlay.classList.remove('hidden');
      }
    }

    _closeMenuModals() {
      this.activeMenuModal = null;
      this.dom.levelSelectOverlay.classList.add('hidden');
      this.dom.howToPlayOverlay.classList.add('hidden');
      this.dom.settingsOverlay.classList.add('hidden');
    }

    _toggleMute() {
      this.sound.toggleMute();
      this._syncSoundUI();
    }

    _syncSoundUI() {
      const muted = this.sound.muted;
      this.dom.btnHudMute.textContent = muted ? 'SND OFF [M]' : 'SND ON [M]';
      this.dom.menuSoundText.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      this.dom.btnMenuSound.classList.toggle('muted', muted);
      this.dom.btnSettingSound.textContent = muted ? 'OFF' : 'ON';
      this.dom.btnSettingSound.classList.toggle('active', !muted);
    }

    _syncSettingsUI() {
      this._syncSoundUI();
      this.dom.btnSettingShake.textContent = this.settings.screenShake ? 'ON' : 'OFF';
      this.dom.btnSettingShake.classList.toggle('active', this.settings.screenShake);
      this.dom.btnSettingMinimap.textContent = this.settings.showMinimap ? 'ON' : 'OFF';
      this.dom.btnSettingMinimap.classList.toggle('active', this.settings.showMinimap);
    }

    _isLevelUnlocked(lvl) {
      if (lvl.unlockedByDefault) return true;
      const unlocked = loadUnlockedLevels(LEVELS[0].id);
      return unlocked.includes(lvl.id);
    }

    _refreshMenuTelemetry() {
      const records = loadRecords();
      let topScore = 0;
      for (const lvl of LEVELS) {
        const rec = records[lvl.id];
        if (rec && rec.bestScore > topScore) {
          topScore = rec.bestScore;
        }
      }
      const activeLvl = LEVELS[this.currentLevelIdx];
      this.dom.menuBestScore.textContent = formatScore(topScore);
      this.dom.menuActiveCircuit.textContent = `${activeLvl.levelNumber} • ${activeLvl.name}`;
    }

    _renderLevelCards() {
      const records = loadRecords();
      this.dom.levelCards.innerHTML = '';

      LEVELS.forEach((lvl, idx) => {
        const rec = records[lvl.id];
        const unlocked = this._isLevelUnlocked(lvl);
        const isSelected = idx === this.currentLevelIdx && unlocked;

        const card = document.createElement('div');
        card.className = `level-card ${isSelected ? 'selected-level' : ''} ${
          unlocked ? 'level-unlocked' : 'level-locked'
        }`;

        card.innerHTML = `
          <div>
            <div class="level-top">
              <span class="level-code">${lvl.levelNumber} &bull; ${lvl.code}</span>
              <span class="level-status ${unlocked ? 'status-unlocked' : 'status-locked'}">
                ${unlocked ? 'UNLOCKED' : 'LOCKED'}
              </span>
            </div>

            <div class="level-title-row">
              <h3 class="level-name">${lvl.name}</h3>
              <span class="level-diff-pill">${lvl.difficulty}</span>
            </div>

            <div class="level-preview-wrap">
              <canvas class="level-preview-canvas" width="280" height="106"></canvas>
              ${
                unlocked
                  ? ''
                  : `<div class="preview-lock-overlay"><span>&#128274; LOCKED</span><small>${lvl.unlockRequirementText}</small></div>`
              }
            </div>

            <p class="level-desc">${lvl.description}</p>

            <div class="level-tags">
              <div class="level-tag-row"><span>MECHANIC</span><strong>${lvl.mechanic}</strong></div>
              <div class="level-tag-row"><span>CHALLENGE</span><strong>${lvl.challenge}</strong></div>
            </div>

            <div class="level-specs">
              <div class="spec-row"><span>BEST SCORE</span><span>${rec ? formatScore(rec.bestScore) : '---'}</span></div>
              <div class="spec-row"><span>BEST TIME</span><span>${rec && rec.bestTime != null ? formatTime(rec.bestTime) : '--:--.--'}</span></div>
            </div>
          </div>

          <button class="btn ${unlocked ? 'btn-primary' : 'btn-locked'}" data-level-idx="${idx}" ${
            unlocked ? '' : 'disabled'
          }>
            ${unlocked ? `PLAY ${lvl.levelNumber}` : 'LOCKED'}
          </button>
        `;

        const previewCanvas = card.querySelector('.level-preview-canvas');
        Renderer.drawTrackPreview(previewCanvas, lvl, unlocked);

        const btn = card.querySelector('button');
        if (unlocked) {
          btn.addEventListener('click', () => {
            this.sound.init();
            this._closeMenuModals();
            this.startLevel(idx);
          });
        }

        this.dom.levelCards.appendChild(card);
      });
    }

    _initPreviewTrack() {
      this.level = LEVELS[this.currentLevelIdx];
      this.track = new Track(this.level);
      const startPt = this.track.getPointAtOffset(466, 0);
      this.player = new Car({
        id: 'player',
        isPlayer: true,
        x: startPt.x,
        y: startPt.y,
        angle: startPt.angle,
        trackIndex: 466,
      });
      this.rivals = [];
      this.renderer.snapCamera(this.player.x, this.player.y);
    }

    showMenu() {
      this.state = 'MENU';
      this.sound.silenceContinuous();
      this._closeMenuModals();
      this._refreshMenuTelemetry();
      this._renderLevelCards();
      this._syncSoundUI();
      this.dom.hud.classList.add('hidden');
      this.dom.countdownOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.resultOverlay.classList.add('hidden');
      this.dom.menuOverlay.classList.remove('hidden');
      this._initPreviewTrack();
    }

    startLevel(levelIdx) {
      const targetLvl = LEVELS[levelIdx];
      if (!targetLvl || !this._isLevelUnlocked(targetLvl)) return;

      this.currentLevelIdx = levelIdx;
      this.level = targetLvl;
      this.track = new Track(this.level);
      this.particles.clear();
      this.sound.init();
      this._closeMenuModals();
      this._refreshMenuTelemetry();

      // Spawn Player just behind Start/Finish line
      const playerStartIdx = this.track.sampleCount - 14;
      const pSpawn = this.track.getPointAtOffset(playerStartIdx, -24);
      this.player = new Car({
        id: 'player',
        isPlayer: true,
        x: pSpawn.x,
        y: pSpawn.y,
        angle: pSpawn.angle,
        trackIndex: playerStartIdx,
        color: '#FFFFFF',
        accent: '#1677FF',
      });
      this.prevTrackIndex = playerStartIdx;

      // Spawn AI Rivals staggered ahead & around the grid
      this.rivals = [];
      const spacing = Math.floor((this.track.sampleCount - 40) / this.level.aiCount);
      for (let i = 0; i < this.level.aiCount; i++) {
        const spawnIdx = (12 + i * spacing) % this.track.sampleCount;
        const lane = i % 2 === 0 ? 0.34 : -0.34;
        const spawn = this.track.getPointAtOffset(spawnIdx, lane * (this.track.halfWidth - 32));
        const palette = RIVAL_COLORS[i % RIVAL_COLORS.length];
        this.rivals.push(
          new Car({
            id: `rival-${i}`,
            isPlayer: false,
            x: spawn.x,
            y: spawn.y,
            angle: spawn.angle,
            trackIndex: spawnIdx,
            color: palette.color,
            accent: palette.accent,
            aiLaneOffset: lane,
            aiSpeedFactor: this.level.aiSpeedMultiplier * (0.93 + (i % 3) * 0.045),
            aiLookAhead: 13 + (i % 3) * 2,
          })
        );
      }

      // Reset telemetry
      this.timeRemaining = this.level.timeLimit;
      this.elapsedTime = 0;
      this.lap1Time = null;
      this.currentLap = 1;
      this.countdownTimer = 2.6;
      this.lastCountdownStep = 4;

      this.isReversePhase = false;
      this.reverseGraceTimer = 0;
      this.alertTimer = 0;
      this.nextCpOrder = 0;
      this.clearedCheckpoints.clear();
      this.clearedDualTargets = new Set();

      this.score = 0;
      this.driftScoreBank = 0;
      this.nearMissCount = 0;
      this.dualTargetCount = 0;
      this.multiplier = 1.0;
      this.comboDecayTimer = 0;
      this.loseReason = '';

      this.renderer.snapCamera(this.player.x, this.player.y);
      this._setupHUD();

      this.dom.menuOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.resultOverlay.classList.add('hidden');
      this.dom.hud.classList.remove('hidden');
      this.dom.countdownOverlay.classList.remove('hidden');
      this.dom.hudFeed.innerHTML = '';
      this._pushFeed('LAP 1: CLEAR ALL CHECKPOINTS FORWARD', 'info');

      this.state = 'COUNTDOWN';
    }

    restartLevel() {
      this.startLevel(this.currentLevelIdx);
    }

    togglePause() {
      if (this.state === 'RACING') {
        this.state = 'PAUSED';
        this.sound.silenceContinuous();
        this.dom.pauseTrackTitle.textContent = `${this.level.code} • ${this.level.name}`;
        this.dom.pauseOverlay.classList.remove('hidden');
      } else if (this.state === 'PAUSED') {
        this.state = 'RACING';
        this.dom.pauseOverlay.classList.add('hidden');
        this.lastFrameTime = performance.now();
      }
    }

    _setupHUD() {
      this.dom.hudTrackCode.textContent = this.level.levelNumber;
      this.dom.hudTrackName.textContent = this.level.name;
      this.dom.hudPhaseBadge.textContent =
        this.level.mode === 'forward'
          ? 'LAP 1/2 • FORWARD PACE'
          : 'LAP 1/2 • FORWARD ATTACK';
      this.dom.hudPhaseBadge.className = 'phase-badge phase-forward';
      this.dom.hudAlert.classList.add('hidden');
      this.dom.hudSplit.textContent = 'LAP 1: --.--s';

      this.dom.hudCheckpoints.innerHTML = '';
      for (let i = 0; i < this.track.checkpoints.length; i++) {
        const pip = document.createElement('div');
        pip.className = 'cp-pip';
        this.dom.hudCheckpoints.appendChild(pip);
      }
      this._refreshCheckpointHUD();
      this._refreshHUD();
    }

    _refreshCheckpointHUD() {
      const pips = this.dom.hudCheckpoints.children;
      const total = this.track.checkpoints.length;
      const nextIdx = this._getTargetCheckpointIndex();

      for (let i = 0; i < total; i++) {
        pips[i].className = 'cp-pip';
        if (this.clearedCheckpoints.has(i)) {
          pips[i].classList.add(this.isReversePhase ? 'cleared-reverse' : 'cleared-forward');
        } else if (i === nextIdx) {
          pips[i].classList.add('next-target');
        }
      }
      this.dom.hudCpText.textContent = `${this.clearedCheckpoints.size} / ${total}`;
    }

    _getTargetCheckpointIndex() {
      const total = this.track.checkpoints.length;
      if (!this.isReversePhase) {
        return this.nextCpOrder < total ? this.nextCpOrder : -1;
      }
      return this.nextCpOrder >= 0 ? this.nextCpOrder : -1;
    }

    _getActiveDualTargetIndex() {
      if (!this.level.dualTargets || !this.isReversePhase) return -1;
      const targetIdx = this._getTargetCheckpointIndex();
      if (targetIdx >= 0 && !this.clearedDualTargets.has(targetIdx)) {
        return targetIdx;
      }
      return -1;
    }

    _pushFeed(text, kind = 'normal') {
      const item = document.createElement('div');
      item.className = `feed-item ${kind === 'warn' ? 'feed-warn' : kind === 'bonus' ? 'feed-bonus' : ''}`;
      item.textContent = text;
      this.dom.hudFeed.prepend(item);
      while (this.dom.hudFeed.children.length > 4) {
        this.dom.hudFeed.removeChild(this.dom.hudFeed.lastChild);
      }
    }

    _loop(now) {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(rawDt, 0.05);
      this.totalTime += dt;

      if (this.state === 'MENU') {
        this.renderer.renderMenuBackdrop(this.totalTime);
      } else {
        if (this.state === 'COUNTDOWN') {
          this._updateCountdown(dt);
        } else if (this.state === 'RACING') {
          this._updateRace(dt);
        }

        this.renderer.render({
          track: this.track,
          level: this.level,
          player: this.player,
          rivals: this.rivals,
          particles: this.particles,
          isReversePhase: this.isReversePhase,
          nextCheckpointIdx: this._getTargetCheckpointIndex(),
          activeDualTargetIdx: this._getActiveDualTargetIndex(),
          time: this.totalTime,
          showMinimap: this.settings.showMinimap,
        });
      }

      requestAnimationFrame((t) => this._loop(t));
    }

    _updateCountdown(dt) {
      this.countdownTimer -= dt;
      const step = Math.ceil(this.countdownTimer / 0.78);

      if (step !== this.lastCountdownStep && step >= 1 && step <= 3) {
        this.lastCountdownStep = step;
        this.dom.countdownText.textContent = String(step);
        this.dom.countdownText.style.color = step === 1 ? '#1677FF' : '#FFFFFF';
        this.dom.countdownSub.textContent = `${this.level.levelNumber} • ${this.level.name}`;
        this.sound.playCountdown(false);
      }

      if (this.countdownTimer <= 0) {
        this.dom.countdownOverlay.classList.add('hidden');
        this.sound.playCountdown(true);
        this.particles.addPopup(this.player.x, this.player.y - 34, 'GO!', '#1677FF');
        this.state = 'RACING';
      }
    }

    _updateRace(dt) {
      this.elapsedTime += dt;
      this.timeRemaining -= dt;

      if (this.reverseGraceTimer > 0) this.reverseGraceTimer -= dt;
      if (this.alertTimer > 0) this.alertTimer -= dt;

      this.track.updateDynamicHazards(this.totalTime);

      // Update player & AI rivals
      this.prevTrackIndex = this.player.trackIndex;
      this.player.updatePlayer(
        dt,
        this.input,
        this.track,
        this.level.gripFactor,
        this.particles,
        this.sound,
        this.isReversePhase
      );

      for (let i = 0; i < this.rivals.length; i++) {
        this.rivals[i].updateAI(
          dt,
          this.track,
          this.level.gripFactor,
          this.particles,
          this.isReversePhase
        );
      }

      this._resolveCarCollisions();
      this._updateCheckpointsAndLap();
      this._updateDriftAndCombo(dt);

      this.particles.update(dt);
      this.renderer.updateCamera(dt, this.player);

      // Engine & tire audio
      this.sound.updateContinuous(
        this.player.speed / this.player.maxSpeed,
        this.player.isDrifting,
        this.player.driftIntensity,
        this.player.isNitro || this.player.boostTimer > 0
      );

      this._refreshHUD();

      // Lose conditions
      if (this.player.hull <= 0) {
        this._finishRace(false, 'VEHICLE WRECKED — HULL INTEGRITY 0%');
        return;
      }
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this._finishRace(false, 'TIME EXPIRED BEFORE COMPLETING REVERSE LAP');
      }
    }

    _resolveCarCollisions() {
      const p = this.player;

      for (let i = 0; i < this.rivals.length; i++) {
        const r = this.rivals[i];
        const dx = p.x - r.x;
        const dy = p.y - r.y;
        const d = Math.hypot(dx, dy);
        const minDist = p.radius + r.radius;

        if (d < minDist && d > 1e-4) {
          const nx = dx / d;
          const ny = dy / d;
          const overlap = minDist - d;
          p.x += nx * overlap * 0.65;
          p.y += ny * overlap * 0.65;
          r.x -= nx * overlap * 0.35;
          r.y -= ny * overlap * 0.35;

          const rvx = p.vx - r.vx;
          const rvy = p.vy - r.vy;
          const relNormal = dot(rvx, rvy, nx, ny);

          if (relNormal < 0) {
            const impulse = -1.35 * relNormal;
            p.vx += impulse * 0.6 * nx;
            p.vy += impulse * 0.6 * ny;
            r.vx -= impulse * 0.4 * nx;
            r.vy -= impulse * 0.4 * ny;

            const impactSpeed = Math.abs(relNormal);
            if (impactSpeed > 130) {
              this.particles.emitSparks((p.x + r.x) * 0.5, (p.y + r.y) * 0.5, 14, '255, 255, 255');
              this.sound.playCollision(clamp(impactSpeed / 550, 0.25, 1));
              if (this.settings.screenShake) {
                this.renderer.triggerShake(clamp(impactSpeed / 45, 4, 15), 0.22);
              }

              if (p.damageCooldown <= 0) {
                const headOnBonus = this.isReversePhase ? 1.3 : 1.0;
                const dmg = clamp((impactSpeed - 110) * 0.048 * headOnBonus, 5, 28);
                p.hull = Math.max(0, p.hull - dmg);
                p.damageCooldown = 0.36;
                this.multiplier = 1.0;
                this._pushFeed(`COLLISION! -${Math.round(dmg)}% HULL`, 'warn');
              }
            }
          }
        } else if (
          this.isReversePhase &&
          d < 62 &&
          r.nearMissCooldown <= 0 &&
          Math.hypot(p.vx - r.vx, p.vy - r.vy) > 450
        ) {
          // High-speed oncoming near-miss!
          r.nearMissCooldown = 2.2;
          this.nearMissCount++;
          this.multiplier = Math.min(5.0, +(this.multiplier + 0.25).toFixed(2));
          this.comboDecayTimer = 4.0;
          const pts = Math.round(250 * this.multiplier);
          this.score += pts;
          p.nitro = Math.min(100, p.nitro + 10);
          this.sound.playNearMiss();
          this.particles.addPopup(p.x, p.y - 28, `+${pts} NEAR MISS!`, '#1677FF');
          this._pushFeed(`ONCOMING NEAR MISS! +${pts}`, 'bonus');
        }
      }

      // Soft separation between AI rivals
      for (let i = 0; i < this.rivals.length; i++) {
        for (let j = i + 1; j < this.rivals.length; j++) {
          const a = this.rivals[i];
          const b = this.rivals[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d = Math.hypot(dx, dy);
          const minD = a.radius + b.radius;
          if (d < minD && d > 1e-4) {
            const push = (minD - d) * 0.5;
            const nx = dx / d;
            const ny = dy / d;
            a.x += nx * push;
            a.y += ny * push;
            b.x -= nx * push;
            b.y -= ny * push;
          }
        }
      }
    }

    _updateCheckpointsAndLap() {
      const targetIdx = this._getTargetCheckpointIndex();
      const totalCps = this.track.checkpoints.length;

      // Dual simultaneous target beacon check (active alongside current checkpoint gate)
      const activeDualIdx = this._getActiveDualTargetIndex();
      if (activeDualIdx >= 0 && this.track.dualTargets[activeDualIdx]) {
        const dtgt = this.track.dualTargets[activeDualIdx];
        if (dist(this.player.x, this.player.y, dtgt.x, dtgt.y) <= dtgt.radius + this.player.radius + 8) {
          this.clearedDualTargets.add(activeDualIdx);
          this.dualTargetCount++;
          const syncPts = Math.round(400 * this.multiplier);
          this.score += syncPts;
          this.timeRemaining += 0.8;
          this.player.nitro = Math.min(100, this.player.nitro + 20);
          this.comboDecayTimer = 4.0;
          this.sound.playCheckpoint(true);
          this.particles.addPopup(
            this.player.x,
            this.player.y - 34,
            `DUAL TARGET +${syncPts}`,
            '#1677FF'
          );
          this._pushFeed(`DUAL TARGET ${dtgt.label} SYNCED! +${syncPts}`, 'bonus');
        }
      }

      if (targetIdx >= 0) {
        const cp = this.track.checkpoints[targetIdx];
        const delta = Math.abs(this.track.indexDelta(this.player.trackIndex, cp.sampleIndex));
        if (delta <= 10) {
          this.clearedCheckpoints.add(targetIdx);
          const timeAdd = this.isReversePhase
            ? this.level.checkpointBonusReverse
            : this.level.checkpointBonusForward;
          this.timeRemaining += timeAdd;
          this.player.nitro = Math.min(100, this.player.nitro + (this.isReversePhase ? 18 : 13));

          const pts = Math.round((this.isReversePhase ? 450 : 300) * this.multiplier);
          this.score += pts;
          this.comboDecayTimer = 4.0;
          this.sound.playCheckpoint(this.isReversePhase);
          this.particles.addPopup(
            this.player.x,
            this.player.y - 28,
            `${cp.label} +${timeAdd.toFixed(1)}s`,
            this.isReversePhase ? '#FFFFFF' : '#1677FF'
          );

          if (!this.isReversePhase) {
            this.nextCpOrder++;
            if (this.nextCpOrder >= totalCps) {
              this._pushFeed('ALL SECTOR CPs CLEARED — HIT FINISH LINE!', 'bonus');
            }
          } else {
            this.nextCpOrder--;
            if (this.nextCpOrder < 0) {
              this._pushFeed('FINAL SECTOR — CHARGE FINISH LINE!', 'bonus');
            }
          }
          this._refreshCheckpointHUD();
        }
      } else {
        // All checkpoints for current lap cleared -> watch Start/Finish line (index 0)
        const distToFinish = Math.abs(this.track.indexDelta(this.player.trackIndex, 0));
        if (distToFinish <= 9) {
          if (this.level.mode === 'forward') {
            if (this.currentLap === 1) {
              this._advanceForwardLap();
            } else {
              this._finishRace(true, 'SPEED CONTROL MASTERED — BOTH LAPS CLEARED!');
            }
          } else {
            if (!this.isReversePhase) {
              this._triggerReverseLap();
            } else {
              this._finishRace(true, 'BOTH FORWARD & REVERSE LAPS CONQUERED!');
            }
          }
        }
      }
    }

    _advanceForwardLap() {
      this.currentLap = 2;
      this.lap1Time = this.elapsedTime;
      this.clearedCheckpoints.clear();
      this.nextCpOrder = 0;
      this.multiplier = Math.min(5.0, +(this.multiplier + 0.3).toFixed(2));
      this.comboDecayTimer = 4.5;
      this.score += 650;
      this.player.nitro = Math.min(100, this.player.nitro + 30);

      this.sound.playCheckpoint(false);
      this.particles.addPopup(this.player.x, this.player.y - 36, 'FINAL LAP! +650', '#1677FF');

      this.dom.hudPhaseBadge.textContent = 'LAP 2/2 • FINAL FORWARD LAP';
      this.dom.hudPhaseBadge.className = 'phase-badge phase-forward';
      this.dom.hudSplit.textContent = `LAP 1: ${this.lap1Time.toFixed(2)}s`;

      this._pushFeed('LAP 2 STARTED — PUSH FOR THE FINISH LINE!', 'bonus');
      this._refreshCheckpointHUD();
    }

    _triggerReverseLap() {
      this.currentLap = 2;
      this.isReversePhase = true;
      this.lap1Time = this.elapsedTime;
      this.reverseGraceTimer = 2.4;
      this.alertTimer = 3.2;

      this.clearedCheckpoints.clear();
      this.clearedDualTargets.clear();
      this.nextCpOrder = this.track.checkpoints.length - 1;
      this.multiplier = Math.min(5.0, +(this.multiplier + 0.5).toFixed(2));
      this.comboDecayTimer = 5.0;
      this.score += 1000;
      this.player.nitro = Math.min(100, this.player.nitro + 45);

      this.sound.playReverseAlarm();
      if (this.settings.screenShake) {
        this.renderer.triggerShake(12, 0.35);
      }
      this.particles.addPopup(this.player.x, this.player.y - 38, 'REVERSE LAP! 180°!', '#FFFFFF');

      this.dom.hudPhaseBadge.textContent = 'LAP 2/2 • REVERSE LAP (G0568)';
      this.dom.hudPhaseBadge.className = 'phase-badge phase-reverse';
      this.dom.hudSplit.textContent = `LAP 1: ${this.lap1Time.toFixed(2)}s`;

      this._pushFeed('REVERSE LAP ACTIVATED! WHIP 180° & RACE BACKWARDS!', 'warn');
      this._refreshCheckpointHUD();
    }

    _updateDriftAndCombo(dt) {
      if (this.player.isDrifting) {
        const rate = 260 * this.player.driftIntensity * this.multiplier;
        const pts = rate * dt;
        this.score += pts;
        this.driftScoreBank += pts;
        this.player.nitro = Math.min(100, this.player.nitro + 9 * this.player.driftIntensity * dt);
        this.comboDecayTimer = 2.5;
        if (this.driftScoreBank > 180) {
          this.multiplier = Math.min(5.0, +(this.multiplier + 0.1 * dt).toFixed(2));
        }
      } else {
        if (this.comboDecayTimer > 0) {
          this.comboDecayTimer -= dt;
        } else if (this.multiplier > 1.0) {
          this.multiplier = Math.max(1.0, +(this.multiplier - 0.35 * dt).toFixed(2));
        }
      }
    }

    _isDrivingWrongWay() {
      if (this.player.speed < 120) return false;
      const sample = this.track.getSample(this.player.trackIndex);
      const vDot = dot(this.player.vx, this.player.vy, sample.tx, sample.ty);
      if (!this.isReversePhase) {
        return vDot < -120;
      }
      return this.reverseGraceTimer <= 0 && vDot > 120;
    }

    _refreshHUD() {
      const p = this.player;
      const kmh = Math.round(p.speed * 0.42);
      this.dom.hudSpeed.textContent = String(kmh);

      if (p.speed < 15) {
        this.dom.hudGear.textContent = 'N';
      } else {
        const fx = Math.cos(p.angle);
        const fy = Math.sin(p.angle);
        const fwd = dot(p.vx, p.vy, fx, fy);
        if (fwd < -20) {
          this.dom.hudGear.textContent = 'R';
        } else {
          const gear = clamp(Math.ceil((kmh / 280) * 6), 1, 6);
          this.dom.hudGear.textContent = `G${gear}`;
        }
      }

      this.dom.hudDriftTag.classList.toggle('hidden', !p.isDrifting);

      this.dom.hudTimer.textContent = formatTime(this.timeRemaining);
      this.dom.hudTimer.className = 'timer-value';
      if (this.timeRemaining <= 10) {
        this.dom.hudTimer.classList.add('critical');
      } else if (this.timeRemaining <= 20) {
        this.dom.hudTimer.classList.add('warn');
      }

      this.dom.hudScore.textContent = formatScore(this.score);
      this.dom.hudCombo.textContent = `x${this.multiplier.toFixed(1)}`;

      const hullPct = Math.round(p.hull);
      this.dom.hudHullText.textContent = `${hullPct}%`;
      this.dom.hudHullBar.style.width = `${hullPct}%`;

      const nitroPct = Math.round(p.nitro);
      this.dom.hudNitroText.textContent = `${nitroPct}%`;
      this.dom.hudNitroBar.style.width = `${nitroPct}%`;

      // Alert banner priority: Wrong Way > Reverse Lap Banner
      const wrongWay = this._isDrivingWrongWay();
      if (wrongWay) {
        this.dom.hudAlert.textContent = this.isReversePhase
          ? 'WRONG WAY! FLIP 180° FOR REVERSE LAP!'
          : 'WRONG WAY! TURN AROUND!';
        this.dom.hudAlert.className = 'hud-alert';
      } else if (this.alertTimer > 0) {
        this.dom.hudAlert.textContent = 'REVERSE LAP! FLIP 180° & SURVIVE ONCOMING PACK!';
        this.dom.hudAlert.className = 'hud-alert';
      } else {
        this.dom.hudAlert.className = 'hud-alert hidden';
      }
    }

    _finishRace(won, reasonText) {
      this.state = won ? 'WIN' : 'LOSE';
      this.sound.silenceContinuous();

      let timeBonus = 0;
      let hullBonus = 0;
      let isNewRecord = false;
      let unlockedNext = null;

      if (won) {
        this.sound.playWin();
        timeBonus = Math.round(this.timeRemaining * 120);
        hullBonus = Math.round(this.player.hull * 15);
        this.score += timeBonus + hullBonus;

        const prev = loadRecords()[this.level.id];
        if (!prev || this.score > prev.bestScore) isNewRecord = true;
        saveRecord(this.level.id, this.score, this.elapsedTime);

        // Unlock any next level gated on completing this level
        for (const candidate of LEVELS) {
          if (candidate.unlockAfter === this.level.id) {
            const newlyUnlocked = unlockLevel(candidate.id, LEVELS[0].id);
            if (newlyUnlocked) unlockedNext = candidate;
          }
        }

        this.dom.resultBadge.textContent = unlockedNext
          ? `UNLOCKED: ${unlockedNext.levelNumber} • ${unlockedNext.name}`
          : isNewRecord
          ? 'NEW LEVEL RECORD • VICTORY'
          : `${this.level.levelNumber} CLEARED • VICTORY`;
        this.dom.resultBadge.className = 'modal-kicker kicker-win';
        this.dom.resultTitle.textContent = `${this.level.name} COMPLETE!`;

        const nextIdx = this.currentLevelIdx + 1;
        if (nextIdx < LEVELS.length && this._isLevelUnlocked(LEVELS[nextIdx])) {
          this.dom.btnNextLevel.textContent = `PLAY ${LEVELS[nextIdx].levelNumber}: ${LEVELS[nextIdx].name}`;
          this.dom.btnNextLevel.classList.remove('hidden');
        } else {
          this.dom.btnNextLevel.classList.add('hidden');
        }
      } else {
        this.sound.playLose();
        this.dom.resultBadge.textContent = 'RUN TERMINATED • FAILED';
        this.dom.resultBadge.className = 'modal-kicker kicker-lose';
        this.dom.resultTitle.textContent = `${this.level.name} FAILED`;
        this.dom.btnNextLevel.classList.add('hidden');
      }

      this.dom.resultReason.textContent = reasonText;

      const progressText = this.isReversePhase
        ? `REVERSE LAP (${this.clearedCheckpoints.size}/${this.track.checkpoints.length} CPs)`
        : `LAP ${this.currentLap}/2 (${this.clearedCheckpoints.size}/${this.track.checkpoints.length} CPs)`;

      this.dom.resultStats.innerHTML = `
        <div class="stat-tile stat-highlight">
          <div class="stat-label">FINAL SCORE</div>
          <div class="stat-val">${formatScore(this.score)}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">TOTAL ELAPSED</div>
          <div class="stat-val">${formatTime(this.elapsedTime)}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">PHASE REACHED</div>
          <div class="stat-val" style="font-size:14px">${won ? 'COMPLETE (2/2)' : progressText}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">LAP 1 SPLIT</div>
          <div class="stat-val">${this.lap1Time != null ? formatTime(this.lap1Time) : '--:--.--'}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">${this.level.dualTargets ? 'DUAL TARGETS / NEAR MISS' : 'NEAR MISSES'}</div>
          <div class="stat-val">${this.level.dualTargets ? `${this.dualTargetCount} / ${this.nearMissCount}` : this.nearMissCount}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">${won ? 'TIME + HULL BONUS' : 'REMAINING HULL'}</div>
          <div class="stat-val">${won ? `+${formatScore(timeBonus + hullBonus)}` : `${Math.round(this.player.hull)}%`}</div>
        </div>
      `;

      this.dom.resultOverlay.classList.remove('hidden');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    ns.game = new ReverseLapGame();
  });
})(window.ReverseLap = window.ReverseLap || {});
