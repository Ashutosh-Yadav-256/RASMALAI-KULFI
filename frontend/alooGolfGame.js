import { sounds } from './audio.js';
import { ICONS } from './icons.js';
import {
  GOLF_COURSES,
  getCourseById,
  createInitialBall,
  simulateFullShot,
  validateShotParams,
  getNextPlayerId,
  isHoleComplete,
  getHoleResult,
  getMatchResult,
  GOLF_MODES,
  GOLF_PHASES,
  BALL_STATES,
  MAX_STROKES_CAP,
  POTATO_RADIUS,
  GOLF_COPY
} from './alooGolfEngine.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export class AlooGolfGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = gameManager.container;

    this.matchId = null;
    this.snapshot = null;
    this.pollInterval = null;
    this.isPaused = false;

    this.isSoloMode = false;
    this.soloCourseIndex = 0;
    this.soloBall = null;
    this.soloStrokes = 0;
    this.soloTotalStrokes = 0;
    this.soloScoresByHole = {};

    this.canvas = null;
    this.ctx = null;
    this.animFrameId = null;
    this.particles = [];
    this.activeTrajectory = null;
    this.trajectoryStep = 0;
    this.flagWaveAngle = 0;

    this.isAiming = false;
    this.aimStart = { x: 0, y: 0 };
    this.aimCurrent = { x: 0, y: 0 };
    this.aimAngle = 0;
    this.aimPower = 0;
    this.partnerAim = null;

    this.quickChatChips = [
      "Nice putt, cutie!",
      "Check the bounce!",
      "Potato power!",
      "Almost had it!",
      "You're a natural!",
      "Pure golf genius!"
    ];

    this._onPointerDown = (e) => this.onPointerDown(e);
    this._onPointerMove = (e) => this.onPointerMove(e);
    this._onPointerUp = (e) => this.onPointerUp(e);
    this._onResize = () => this.handleResize();
  }

  get token() {
    return this.app?.state?.room?.sessionToken ||
           this.app?.state?.room?.token ||
           this.app?.state?.room?.hostToken ||
           this.app?.state?.room?.guestToken ||
           this.getSavedState('sessionToken') || '';
  }

  get coupleRoomId() {
    return this.app?.state?.room?.roomId ||
           this.app?.state?.room?.id ||
           this.getSavedState('roomId') || '';
  }

  get myParticipantId() {
    return this.app?.state?.room?.participantId ||
           this.app?.state?.room?.hostParticipantId ||
           this.app?.state?.room?.guestParticipantId ||
           this.getSavedState('participantId') || '';
  }

  get myDisplayName() {
    return this.app?.state?.user?.displayName || this.app?.state?.user?.name || 'You';
  }

  get partnerDisplayName() {
    return this.app?.state?.partner?.displayName || this.app?.state?.partner?.name || 'Partner';
  }

  getSavedState(field) {
    try {
      const raw = localStorage.getItem('rasmalai_app_state') || localStorage.getItem('kulfi_app_state');
      if (raw) {
        const parsed = JSON.parse(raw);
        return parsed[field] || parsed?.room?.[field] || '';
      }
    } catch (e) {}
    return '';
  }

  async start() {
    this.isSoloMode = false;
    this.cleanUp();

    this.container.innerHTML = `
      <div class="ag-app-wrapper">
        <div class="ag-loading-box">
          <div class="ag-spinner"></div>
          <p class="ag-loading-title">Connecting to the Aloo Golf Green...</p>
          <p class="ag-loading-subtext">Preparing fresh cut grass and sunny mini-golf lanes</p>
        </div>
      </div>
    `;

    try {
      if (!this.coupleRoomId || !this.token) {
        this.initSoloPractice();
        return;
      }

      const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/aloo-golf/matches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({ mode: GOLF_MODES.COUPLE_MATCH })
      });

      if (!res.ok) {
        throw new Error('Could not establish couple match');
      }

      this.snapshot = await res.json();
      this.matchId = this.snapshot.matchId;

      this.renderScreen();
      this.startPolling();
    } catch (err) {
      if (this.gm.isSynchronized || this.gm.syncSessionId) {
        this.gm.showConnectionFailure(() => this.start());
        return;
      }
      this.initSoloPractice();
    }
  }

  startSolo() {
    this.initSoloPractice();
  }

  initSoloPractice(courseIndex = 0) {
    this.isSoloMode = true;
    this.cleanUp();
    this.soloCourseIndex = courseIndex;
    this.soloStrokes = 0;
    this.soloTotalStrokes = 0;
    this.soloScoresByHole = {};

    const course = GOLF_COURSES[this.soloCourseIndex];
    this.soloBall = createInitialBall(course);

    this.renderScreen();
  }

  cleanUp() {
    document.querySelectorAll('.ag-modal-overlay').forEach(el => el.remove());
    this.activeTrajectory = null;
    this.isAiming = false;
    this.lastShotRevision = null;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    window.removeEventListener('resize', this._onResize);
    this.removeCanvasListeners();
  }

  close() {
    this.cleanUp();
    if (this.container) {
      this.container.innerHTML = '';
    }
  }

  startPolling() {
    if (this.pollInterval) clearInterval(this.pollInterval);
    this.pollInterval = setInterval(() => this.refreshSnapshot(), 3000);
  }

  async refreshSnapshot() {
    if (!this.matchId || !this.token || this.isSoloMode) return;
    try {
      const res = await fetch(`/api/games/aloo-golf/matches/${this.matchId}`, {
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        }
      });
      if (!res.ok) return;
      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'aloo_golf') return;

      const prevRevision = this.snapshot?.revision;
      const previousCourse = this.snapshot?.currentCourseIndex;
      this.snapshot = data;

      if (prevRevision !== data.revision) {
        if (previousCourse !== this.snapshot.currentCourseIndex) this.renderScreen();
        else this.updateHeaderUI();
      }
    } catch (err) {}
  }

  handleRealtimeAction(actionData) {
    const { type, action, data } = actionData;

    if (action === 'GOLF_STROKE' || type === 'GOLF_STROKE') {
      sounds.playPop();
      this.showToast('Sweet golf stroke synchronized!', 'info');
      return;
    }

    if (type === 'ALOO_GOLF_MATCH_READY' && actionData.snapshot) {
      this.snapshot = actionData.snapshot;
      this.renderScreen();
      return;
    }

    if (type === 'ALOO_GOLF_SHOT_RESOLVED') {
      const { participantId, trajectory, events, isHoled, snapshot } = actionData;
      if (snapshot && (snapshot.revision < (this.snapshot?.revision || 0) || snapshot.revision <= (this.lastShotRevision ?? -1))) return;
      if (snapshot) this.lastShotRevision = snapshot.revision;
      if (snapshot) this.snapshot = snapshot;
      this.updateHeaderUI();

      if (participantId !== this.myParticipantId && trajectory && trajectory.length > 0) {
        this.playTrajectory(participantId, trajectory, events, isHoled);
      }
      return;
    }

    if (type === 'ALOO_GOLF_HOLE_ADVANCED' && actionData.snapshot) {
      this.snapshot = actionData.snapshot;
      this.renderScreen();
      this.showToast('Stepping onto the next green!', 'info');
      return;
    }

    if (type === 'ALOO_GOLF_REMATCH' && actionData.snapshot) {
      this.snapshot = actionData.snapshot;
      this.renderScreen();
      this.showToast('Fresh rematch started! Let the potato roll!', 'info');
      return;
    }

    if (type === 'ALOO_GOLF_AIMING_UPDATED') {
      if (actionData.participantId !== this.myParticipantId) {
        this.partnerAim = {
          aimAngle: actionData.aimAngle,
          aimPower: actionData.aimPower,
          displayName: actionData.displayName
        };
      }
      return;
    }

    if (type === 'ALOO_GOLF_CHAT_MESSAGE' && actionData.message) {
      this.showToast(`${actionData.message.senderName}: "${actionData.message.body}"`, 'cheer');
      sounds.playPop();
      return;
    }
  }

  getCurrentCourse() {
    if (this.isSoloMode) {
      return GOLF_COURSES[this.soloCourseIndex];
    }
    return this.snapshot?.currentCourse || GOLF_COURSES[0];
  }

  isMyTurn() {
    if (this.isSoloMode) return true;
    if (!this.snapshot || this.snapshot.status !== 'active' || this.snapshot.phase !== 'aiming') return false;
    const score = this.snapshot.scoresByHole?.[this.snapshot.currentCourseIndex]?.[this.myParticipantId];
    if (score?.isHoled || score?.strokes >= MAX_STROKES_CAP) return false;
    return this.snapshot.currentTurnParticipantId === this.myParticipantId;
  }

  renderScreen() {
    document.querySelectorAll('.ag-modal-overlay').forEach(el => el.remove());
    this.activeTrajectory = null;
    this.isAiming = false;
    const course = this.getCurrentCourse();
    const courseNum = this.isSoloMode ? (this.soloCourseIndex + 1) : ((this.snapshot?.currentCourseIndex || 0) + 1);
    const totalCourses = this.isSoloMode ? GOLF_COURSES.length : (this.snapshot?.courseIds?.length || 3);
    const isTurn = this.isMyTurn();

    const currentStrokes = this.isSoloMode
      ? this.soloStrokes
      : (this.snapshot?.scoresByHole?.[this.snapshot?.currentCourseIndex]?.[this.myParticipantId]?.strokes || 0);

    const partnerStrokes = this.isSoloMode
      ? 0
      : (this.snapshot?.scoresByHole?.[this.snapshot?.currentCourseIndex]?.[this.getPartnerParticipantId()]?.strokes || 0);

    this.container.innerHTML = `
      <div class="ag-app-wrapper">

        
        <div class="ag-header-row">
          <div class="ag-header-left">
            <button class="ag-pill-btn" id="btn-ag-course-info" title="Course Info">
              <span class="ag-pill-icon">${ICONS.flag}</span>
              <span class="ag-course-name">${course.name}</span>
              <span class="ag-par-badge">Hole ${courseNum}/${totalCourses} • Par ${course.par}</span>
            </button>
            ${this.isSoloMode ? `<span class="ag-mode-badge solo">Solo Practice</span>` : `<span class="ag-mode-badge coop">Couple Match</span>`}
          </div>

          <div class="ag-header-right">
            <button class="ag-icon-btn" id="btn-ag-reset-shot" title="Reset to Tee">
              ${ICONS.refresh}
            </button>
            <button class="ag-icon-btn" id="btn-ag-course-picker" title="Pick Course">
              ${ICONS.golf}
            </button>
          </div>
        </div>

        
        <div class="ag-players-strip">
          <div class="ag-player-card ${isTurn ? 'active-turn' : ''}">
            <div class="ag-player-avatar">${escapeHtml(this.myDisplayName.charAt(0).toUpperCase())}</div>
            <div class="ag-player-info">
              <div class="ag-player-name">${escapeHtml(this.myDisplayName)} (You)</div>
              <div class="ag-player-strokes">Strokes: <strong id="ag-my-strokes">${currentStrokes}</strong></div>
            </div>
            ${isTurn ? `<span class="ag-turn-indicator-dot"></span>` : ''}
          </div>

          <div class="ag-vs-badge">VS</div>

          <div class="ag-player-card ${!isTurn && !this.isSoloMode ? 'active-turn' : ''}">
            <div class="ag-player-avatar partner">${escapeHtml(this.partnerDisplayName.charAt(0).toUpperCase())}</div>
            <div class="ag-player-info">
              <div class="ag-player-name">${escapeHtml(this.partnerDisplayName)}</div>
              <div class="ag-player-strokes">Strokes: <strong id="ag-partner-strokes">${partnerStrokes}</strong></div>
            </div>
            ${!isTurn && !this.isSoloMode ? `<span class="ag-turn-indicator-dot"></span>` : ''}
          </div>
        </div>

        
        <div class="ag-turn-banner ${isTurn ? 'my-turn' : 'partner-turn'}" id="ag-turn-banner">
          ${isTurn
            ? `<span>${GOLF_COPY.TURN_PROMPT}</span> <span class="ag-guide-hint">(Drag back to aim & shoot!)</span>`
            : `<span>${escapeHtml(GOLF_COPY.PARTNER_TURN(this.partnerDisplayName))}</span>`}
        </div>

        
        <div class="ag-canvas-container" id="ag-canvas-box">
          <canvas id="ag-canvas"></canvas>

          
          <div class="ag-power-meter" id="ag-power-meter" style="display: none;">
            <div class="ag-power-fill" id="ag-power-fill"></div>
            <span class="ag-power-label" id="ag-power-label">0%</span>
          </div>
        </div>

        
        <div id="ag-toast" class="ag-toast"></div>

        
        <div class="ag-cheer-chips-row">
          <span class="ag-cheer-label">Cheer:</span>
          ${this.quickChatChips.map(c => `
            <button class="ag-cheer-pill" data-text="${c}">${c}</button>
          `).join('')}
        </div>

      </div>
    `;

    this.setupCanvas();
    this.bindEvents();
    this.startCanvasLoop();
    this.updateHeaderUI();
  }

  getPartnerParticipantId() {
    if (!this.snapshot) return '';
    const p = this.snapshot.participants?.find(part => part.participantId !== this.myParticipantId);
    return p ? p.participantId : '';
  }

  updateHeaderUI() {
    const isTurn = this.isMyTurn();
    const scores = this.snapshot?.scoresByHole?.[this.snapshot?.currentCourseIndex] || {};
    const mine = document.getElementById('ag-my-strokes'), partner = document.getElementById('ag-partner-strokes');
    if (mine) mine.textContent = this.isSoloMode ? this.soloStrokes : (scores[this.myParticipantId]?.strokes || 0);
    if (partner) partner.textContent = this.isSoloMode ? 0 : (scores[this.getPartnerParticipantId()]?.strokes || 0);
    document.querySelectorAll('.ag-player-card').forEach((card,i) => card.classList.toggle('active-turn', i === 0 ? isTurn : !this.isSoloMode && this.snapshot?.phase === 'aiming' && !isTurn));
    const banner = document.getElementById('ag-turn-banner');
    if (banner) {
      banner.className = `ag-turn-banner ${isTurn ? 'my-turn' : 'partner-turn'}`;
      banner.innerHTML = isTurn
        ? `<span>${GOLF_COPY.TURN_PROMPT}</span> <span class="ag-guide-hint">(Drag back to aim & shoot!)</span>`
        : `<span>${escapeHtml(GOLF_COPY.PARTNER_TURN(this.partnerDisplayName))}</span>`;
    }

    if (!this.isSoloMode && this.snapshot) {
      if (this.snapshot.phase === 'hole_result' && this.snapshot.isCurrentHoleDone) {
        this.showHoleResultModal();
      } else if (this.snapshot.phase === 'match_result' || this.snapshot.status === 'completed') {
        this.showMatchResultModal();
      }
    }
  }

  setupCanvas() {
    this.canvas = document.getElementById('ag-canvas');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');

    const course = this.getCurrentCourse();
    const dpr = window.devicePixelRatio || 1;

    const nativeWidth = course.bounds.width;
    const nativeHeight = course.bounds.height;

    const box = document.getElementById('ag-canvas-box');
    const modalBody = document.querySelector('.modal-body');
    const availableTotalHeight = (modalBody && modalBody.clientHeight > 100) ? modalBody.clientHeight : (window.innerHeight - 56);
    const maxAllowedCanvasHeight = Math.max(180, Math.min(340, availableTotalHeight - 170));
    const maxAllowedCanvasWidth = box && box.clientWidth > 100 ? Math.min(box.clientWidth, nativeWidth) : Math.min(window.innerWidth - 24, nativeWidth);

    const scale = Math.min(maxAllowedCanvasWidth / nativeWidth, maxAllowedCanvasHeight / nativeHeight);
    const containerWidth = Math.round(nativeWidth * scale);
    const containerHeight = Math.round(nativeHeight * scale);

    this.canvas.width = nativeWidth * dpr;
    this.canvas.height = nativeHeight * dpr;

    this.canvas.style.width = `${containerWidth}px`;
    this.canvas.style.height = `${containerHeight}px`;

    this.ctx.scale(dpr, dpr);

    this.canvasScale = scale;
    this.nativeWidth = nativeWidth;
    this.nativeHeight = nativeHeight;

    this.attachCanvasListeners();
    window.addEventListener('resize', this._onResize);
  }

  handleResize() {
    this.setupCanvas();
  }

  attachCanvasListeners() {
    if (!this.canvas) return;
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointercancel', this._onPointerUp);
  }

  removeCanvasListeners() {
    if (!this.canvas) return;
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
  }

  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;

    const scaleX = this.nativeWidth / rect.width;
    const scaleY = this.nativeHeight / rect.height;

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  getActiveBall() {
    if (this.isSoloMode) {
      return this.soloBall;
    }
    const myId = this.myParticipantId;
    return this.snapshot?.balls?.[myId] || null;
  }

  onPointerDown(e) {
    if (!this.isMyTurn()) return;
    if (this.activeTrajectory) return;

    const ball = this.getActiveBall();
    if (!ball || ball.state === BALL_STATES.MOVING || ball.state === BALL_STATES.HOLED) return;

    const pt = this.getCanvasCoords(e);
    const d = Math.hypot(pt.x - ball.x, pt.y - ball.y);

    if (d <= 55) {
      this.isAiming = true;
      this.aimStart = { x: ball.x, y: ball.y };
      this.aimCurrent = pt;
      this.calculateAim();
      sounds.playPop();
      if (this.canvas.setPointerCapture) {
        this.canvas.setPointerCapture(e.pointerId);
      }
    }
  }

  onPointerMove(e) {
    if (!this.isAiming) return;
    const pt = this.getCanvasCoords(e);
    this.aimCurrent = pt;
    this.calculateAim();

    if (!this.isSoloMode && this.app?.ws?.readyState === WebSocket.OPEN) {
      try {
        this.app.ws.send(JSON.stringify({
          type: 'ALOO_GOLF_AIMING',
          aimAngle: this.aimAngle,
          aimPower: this.aimPower
        }));
      } catch (err) {}
    }
  }

  calculateAim() {
    const ball = this.getActiveBall();
    if (!ball) return;

    const dx = this.aimCurrent.x - ball.x;
    const dy = this.aimCurrent.y - ball.y;
    const pullDist = Math.hypot(dx, dy);

    const launchAngle = Math.atan2(-dy, -dx);
    const maxPull = 120;
    const power = Math.min(1.0, pullDist / maxPull);

    this.aimAngle = launchAngle;
    this.aimPower = power;

    const meter = document.getElementById('ag-power-meter');
    const fill = document.getElementById('ag-power-fill');
    const label = document.getElementById('ag-power-label');
    if (meter && fill && label) {
      meter.style.display = 'flex';
      const pct = Math.round(power * 100);
      fill.style.width = `${pct}%`;
      label.textContent = `${pct}%`;
    }
  }

  onPointerUp(e) {
    if (!this.isAiming) return;
    this.isAiming = false;

    const meter = document.getElementById('ag-power-meter');
    if (meter) meter.style.display = 'none';

    if (this.aimPower > 0.05) {
      this.executeShot(this.aimAngle, this.aimPower);
    }
  }

  async executeShot(angle, power) {
    sounds.playPop();
    const course = this.getCurrentCourse();

    if (this.isSoloMode) {
      this.soloStrokes++;
      this.soloTotalStrokes++;
      const strokeCountEl = document.querySelector('.ag-player-strokes strong');
      if (strokeCountEl) strokeCountEl.textContent = this.soloStrokes;

      const sim = simulateFullShot(this.soloBall, angle, power, course);
      this.playTrajectory('solo', sim.trajectory, sim.events, sim.isHoled, () => {
        this.soloBall = sim.finalBall;
        if (sim.isHoled) {
          sounds.playChime();
          this.showToast(this.soloStrokes === 1 ? GOLF_COPY.HOLE_IN_ONE : GOLF_COPY.HOLE_SUNK, 'success');
          setTimeout(() => this.showSoloHoleCompleteModal(), 1200);
        } else if (this.soloStrokes >= MAX_STROKES_CAP) {
          this.showToast(GOLF_COPY.STROKE_CAP_REACHED, 'info');
          setTimeout(() => this.showSoloHoleCompleteModal(), 1200);
        }
      });
      return;
    }

    const ball = this.getActiveBall();
    const expectedRevision = this.snapshot?.revision || 0;
    const shotId = 'agshot_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

    const sim = simulateFullShot(ball, angle, power, course);
    this.playTrajectory(this.myParticipantId, sim.trajectory, sim.events, sim.isHoled);

    try {
      const res = await fetch(`/api/games/aloo-golf/matches/${this.matchId}/shot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({
          shotId,
          angle,
          power,
          expectedRevision
        })
      });

      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'aloo_golf') return;
      if (!res.ok) {
        if (data.error === 'STALE_REVISION') {
          this.showToast(data.message, 'info');
        } else {
          this.showToast(data.message || 'Shot could not be placed', 'conflict');
        }
        if (data.snapshot) this.snapshot = data.snapshot;
        this.updateHeaderUI();
        return;
      }

      if (data.snapshot) {
        this.snapshot = data.snapshot;
      }
      this.updateHeaderUI();
    } catch (err) {
      console.warn('Network shot submission error:', err);
      this.showToast('Connection lost. Checking whether your shot was accepted…', 'info');
      this.refreshSnapshot();
    }
  }

  playTrajectory(participantId, trajectory, events, isHoled, onComplete = null) {
    this.activeTrajectory = {
      participantId,
      frames: trajectory,
      events: events || [],
      isHoled,
      onComplete
    };
    this.trajectoryStep = 0;
  }

  startCanvasLoop() {
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    const loop = () => {
      this.renderCanvas();
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  renderCanvas() {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const course = this.getCurrentCourse();

    ctx.clearRect(0, 0, this.nativeWidth, this.nativeHeight);

    const bgGrad = ctx.createRadialGradient(
      this.nativeWidth / 2, this.nativeHeight / 2, 50,
      this.nativeWidth / 2, this.nativeHeight / 2, 400
    );
    bgGrad.addColorStop(0, '#5ea851');
    bgGrad.addColorStop(1, '#447d39');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.nativeWidth, this.nativeHeight);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let y = 0; y < this.nativeHeight; y += 40) {
      ctx.fillRect(0, y, this.nativeWidth, 20);
    }

    ctx.strokeStyle = '#c49a5b';
    ctx.lineWidth = 14;
    ctx.strokeRect(35, 35, this.nativeWidth - 70, this.nativeHeight - 70);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.arc(course.tee.x, course.tee.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (course.walls) {
      for (const wall of course.walls) {
        ctx.save();
        ctx.strokeStyle = '#854d0e';
        ctx.lineWidth = wall.thickness;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(wall.start.x, wall.start.y);
        ctx.lineTo(wall.end.x, wall.end.y);
        ctx.stroke();

        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = wall.thickness - 6;
        ctx.beginPath();
        ctx.moveTo(wall.start.x, wall.start.y);
        ctx.lineTo(wall.end.x, wall.end.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (course.obstacles) {
      for (const obs of course.obstacles) {
        if (obs.type === 'circle') {
          ctx.save();

          ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
          ctx.beginPath();
          ctx.arc(obs.center.x + 3, obs.center.y + 4, obs.radius, 0, Math.PI * 2);
          ctx.fill();

          const bGrad = ctx.createRadialGradient(
            obs.center.x - 4, obs.center.y - 4, 2,
            obs.center.x, obs.center.y, obs.radius
          );
          if (obs.material === 'bumper') {
            bGrad.addColorStop(0, '#f43f5e');
            bGrad.addColorStop(1, '#9f1239');
          } else {
            bGrad.addColorStop(0, '#ca8a04');
            bGrad.addColorStop(1, '#713f12');
          }
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(obs.center.x, obs.center.y, obs.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
          ctx.beginPath();
          ctx.arc(obs.center.x - 3, obs.center.y - 3, obs.radius * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    this.drawHoleAndFlag(ctx, course.hole);

    if (this.activeTrajectory) {
      const traj = this.activeTrajectory;
      if (this.trajectoryStep < traj.frames.length) {
        const frame = traj.frames[this.trajectoryStep];

        if (this.trajectoryStep % 3 === 0) {
          this.spawnParticle(frame.x, frame.y, '#fef08a');
        }

        const evt = traj.events.find(e => e.step === this.trajectoryStep);
        if (evt) {
          sounds.playPop();
          this.spawnBurst(evt.x, evt.y, '#fef3c7');
        }

        if (this.isSoloMode) {
          this.soloBall.x = frame.x;
          this.soloBall.y = frame.y;
          this.soloBall.rotation = frame.rotation;
          this.soloBall.state = frame.state;
        } else if (this.snapshot?.balls?.[traj.participantId]) {
          const b = this.snapshot.balls[traj.participantId];
          b.x = frame.x;
          b.y = frame.y;
          b.rotation = frame.rotation;
          b.state = frame.state;
        }

        this.trajectoryStep++;
      } else {

        const cb = traj.onComplete;
        this.activeTrajectory = null;
        if (cb) cb();
        this.updateHeaderUI();
      }
    }

    this.renderParticles(ctx);

    if (!this.isSoloMode && this.snapshot?.balls) {
      for (const [pid, b] of Object.entries(this.snapshot.balls)) {
        if (pid !== this.myParticipantId && b.state !== BALL_STATES.HOLED) {
          this.drawPotatoBall(ctx, b, '#93c5fd', this.partnerDisplayName);
        }
      }
    }

    const myBall = this.getActiveBall();
    if (myBall && myBall.state !== BALL_STATES.HOLED) {
      this.drawPotatoBall(ctx, myBall, '#fde047', this.myDisplayName);
    }

    if (this.isAiming && myBall) {
      this.drawAimGuide(ctx, myBall, this.aimAngle, this.aimPower);
    }

    if (!this.isSoloMode && this.partnerAim && !this.isMyTurn()) {
      const partnerBall = this.snapshot?.balls?.[this.getPartnerParticipantId()];
      if (partnerBall) {
        this.drawPartnerAimGuide(ctx, partnerBall, this.partnerAim.aimAngle, this.partnerAim.aimPower);
      }
    }
  }

  drawHoleAndFlag(ctx, hole) {
    ctx.save();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hole.x, hole.y);
    ctx.lineTo(hole.x, hole.y - 45);
    ctx.stroke();

    this.flagWaveAngle += 0.04;
    const wave = Math.sin(this.flagWaveAngle) * 3;

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(hole.x, hole.y - 45);
    ctx.lineTo(hole.x + 22 + wave, hole.y - 36);
    ctx.lineTo(hole.x, hole.y - 27);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  drawPotatoBall(ctx, ball, accentColor, label) {
    ctx.save();
    ctx.translate(ball.x, ball.y);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 4, POTATO_RADIUS + 1, POTATO_RADIUS - 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(ball.rotation || 0);

    const pGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, POTATO_RADIUS);
    pGrad.addColorStop(0, '#fef08a');
    pGrad.addColorStop(0.5, '#eab308');
    pGrad.addColorStop(1, '#a16207');

    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, POTATO_RADIUS, POTATO_RADIUS - 1.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(-4, -2, 1.8, 0, Math.PI * 2);
    ctx.arc(4, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
    ctx.beginPath();
    ctx.arc(-7, 1, 2, 0, Math.PI * 2);
    ctx.arc(7, 1, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 1, 3.5, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    ctx.restore();

    if (label) {
      ctx.save();
      ctx.font = '600 11px Outfit, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillText(label, ball.x, ball.y - 20);
      ctx.restore();
    }
  }

  drawAimGuide(ctx, ball, angle, power) {
    ctx.save();
    const length = 40 + power * 140;

    const targetX = ball.x + Math.cos(angle) * length;
    const targetY = ball.y + Math.sin(angle) * length;

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(targetX, targetY);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    const headLen = 12;
    ctx.moveTo(targetX, targetY);
    ctx.lineTo(
      targetX - headLen * Math.cos(angle - Math.PI / 6),
      targetY - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      targetX - headLen * Math.cos(angle + Math.PI / 6),
      targetY - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(this.aimCurrent.x, this.aimCurrent.y);
    ctx.stroke();

    ctx.restore();
  }

  drawPartnerAimGuide(ctx, ball, angle, power) {
    ctx.save();
    const length = 40 + power * 120;
    const targetX = ball.x + Math.cos(angle) * length;
    const targetY = ball.y + Math.sin(angle) * length;

    ctx.strokeStyle = 'rgba(147, 197, 253, 0.6)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(targetX, targetY);
    ctx.stroke();
    ctx.restore();
  }

  spawnParticle(x, y, color = '#fef08a') {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 1.5,
      vy: (Math.random() - 0.5) * 1.5,
      radius: Math.random() * 3 + 1.5,
      alpha: 0.8,
      color
    });
    if (this.particles.length > 50) this.particles.shift();
  }

  spawnBurst(x, y, color = '#fef08a') {
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        radius: Math.random() * 3.5 + 2,
        alpha: 1.0,
        color
      });
    }
  }

  renderParticles(ctx) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= 0.03;

      if (p.alpha <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  showToast(message, type = 'info') {
    const el = document.getElementById('ag-toast');
    if (!el) return;
    el.className = `ag-toast ag-toast-${type} active`;
    el.textContent = message;
    setTimeout(() => {
      if (el) el.classList.remove('active');
    }, 3800);
  }

  showSoloHoleCompleteModal() {
    const course = this.getCurrentCourse();
    const modal = document.createElement('div');
    modal.className = 'ag-modal-overlay';
    modal.innerHTML = `
      <div class="ag-modal-card">
        <div class="ag-modal-sparkle">${ICONS.golf}</div>
        <h3 class="ag-modal-title">Hole Complete!</h3>
        <p class="ag-modal-subtext">You sank the potato on <strong>${course.name}</strong> in <strong>${this.soloStrokes} strokes</strong>!</p>

        <div class="ag-modal-buttons">
          <button class="btn btn-primary" id="btn-next-solo-hole">
            ${this.soloCourseIndex < GOLF_COURSES.length - 1 ? 'Next Course' : 'Play Again'}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector('#btn-next-solo-hole').onclick = () => {
      modal.remove();
      sounds.playPop();
      if (this.soloCourseIndex < GOLF_COURSES.length - 1) {
        this.initSoloPractice(this.soloCourseIndex + 1);
      } else {
        this.initSoloPractice(0);
      }
    };
  }

  showHoleResultModal() {
    if (document.getElementById('ag-hole-result-modal')) return;
    const holeResult = this.snapshot?.holeResult;
    const courseNum = (this.snapshot?.currentCourseIndex || 0) + 1;

    let resultMsg = "A perfectly tied hole!";
    if (holeResult?.status === 'winner') {
      const winnerName = (holeResult.winnerId === this.myParticipantId) ? 'You' : this.partnerDisplayName;
      resultMsg = `${winnerName} took this hole by ${holeResult.diff} stroke(s)!`;
    }

    const modal = document.createElement('div');
    modal.id = 'ag-hole-result-modal';
    modal.className = 'ag-modal-overlay';
    modal.innerHTML = `
      <div class="ag-modal-card">
        <div class="ag-modal-sparkle">${ICONS.sparkles}</div>
        <h3 class="ag-modal-title">Hole ${courseNum} Complete!</h3>
        <p class="ag-modal-subtext">${escapeHtml(resultMsg)}</p>

        <div class="ag-modal-buttons">
          <button class="btn btn-primary" id="btn-next-couple-hole">Next Green</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector('#btn-next-couple-hole').onclick = async () => {
      modal.remove();
      sounds.playPop();
      try {
        const res = await fetch(`/api/games/aloo-golf/matches/${this.matchId}/next-hole`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`,
            'X-Session-Token': this.token
          }
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Could not advance the hole');
        if (this.gm.activeGame !== 'aloo_golf') return;
        this.snapshot = data.snapshot;
        this.renderScreen();
      } catch (e) {
        this.showToast(e.message || 'Could not advance the hole. Please retry.', 'conflict');
        if (this.gm.activeGame === 'aloo_golf') this.updateHeaderUI();
      }
    };
  }

  showMatchResultModal() {
    if (document.getElementById('ag-match-result-modal')) return;
    const matchResult = this.snapshot?.matchResult;

    let title = "Match Completed!";
    let sub = "What a sweet date-night round of mini-golf!";
    if (matchResult?.status === 'tie') {
      title = "Perfect Match!";
      sub = "Equal strokes across all holes — a truly connected couple!";
    } else if (matchResult?.winnerId) {
      const winnerName = (matchResult.winnerId === this.myParticipantId) ? 'You' : this.partnerDisplayName;
      sub = `${winnerName} won with fewer strokes! Incredible putting!`;
    }

    const modal = document.createElement('div');
    modal.id = 'ag-match-result-modal';
    modal.className = 'ag-modal-overlay';
    modal.innerHTML = `
      <div class="ag-modal-card ag-celebration-card">
        <div class="ag-modal-sparkle">${ICONS.trophy}</div>
        <h3 class="ag-modal-title">${title}</h3>
        <p class="ag-modal-subtext">${escapeHtml(sub)}</p>

        <div class="ag-modal-buttons">
          <button class="btn btn-primary" id="btn-ag-rematch">Rematch</button>
          <button class="btn btn-secondary" id="btn-ag-exit">Back to Games</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector('#btn-ag-rematch').onclick = async () => {
      modal.remove();
      sounds.playPop();
      try {
        await fetch(`/api/games/aloo-golf/matches/${this.matchId}/rematch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`,
            'X-Session-Token': this.token
          }
        });
      } catch (e) {}
    };

    modal.querySelector('#btn-ag-exit').onclick = () => {
      modal.remove();
      if (window.rasmalaiGoHome) window.rasmalaiGoHome();
      else if (this.gm?.closeAndGoHome) this.gm.closeAndGoHome();
      else this.gm.close();
    };
  }

  bindEvents() {
    const btnReset = document.getElementById('btn-ag-reset-shot');
    if (btnReset) {
      btnReset.onclick = () => {
        sounds.playPop();
        const course = this.getCurrentCourse();
        if (this.isSoloMode) {
          this.soloBall = createInitialBall(course);
          this.showToast('Ball placed back at the tee!', 'info');
        } else {
          this.showToast('Ball rests at its current green position.', 'info');
        }
      };
    }

    const btnPicker = document.getElementById('btn-ag-course-picker');
    if (btnPicker) {
      btnPicker.onclick = () => {
        this.showCoursePickerModal();
      };
    }

    this.container.querySelectorAll('.ag-cheer-pill').forEach(btn => {
      btn.onclick = async () => {
        const text = btn.dataset.text;
        sounds.playPop();
        this.showToast(`You cheered: "${text}"`, 'cheer');

        if (!this.isSoloMode && this.matchId) {
          try {
            await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/aloo-golf/matches/${this.matchId}/chat`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.token}`,
                'X-Session-Token': this.token
              },
              body: JSON.stringify({ message: text, clientMessageId: crypto.randomUUID() })
            });
          } catch (e) {}
        }
      };
    });
  }

  showCoursePickerModal() {
    const modal = document.createElement('div');
    modal.className = 'ag-modal-overlay';
    modal.innerHTML = `
      <div class="ag-modal-card">
        <h3 class="ag-modal-title">Select Course</h3>
        <p class="ag-modal-subtext">Choose a playful miniature golf hole to put on:</p>
        <div class="ag-courses-list">
          ${GOLF_COURSES.map((c, idx) => `
            <div class="ag-course-item" data-idx="${idx}">
              <div class="ag-course-item-info">
                <h4>${c.name}</h4>
                <p>${c.subtitle}</p>
                <span class="ag-par-tag">Par ${c.par} • ${c.difficulty.toUpperCase()}</span>
              </div>
              <button class="btn btn-primary btn-sm btn-select-course" data-idx="${idx}">Putt Here</button>
            </div>
          `).join('')}
        </div>
        <button class="ag-close-btn" id="btn-close-picker">${ICONS.cross}</button>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector('#btn-close-picker').onclick = () => modal.remove();
    modal.querySelectorAll('.btn-select-course').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.idx, 10);
        modal.remove();
        sounds.playPop();
        this.initSoloPractice(idx);
      };
    });
  }
}
