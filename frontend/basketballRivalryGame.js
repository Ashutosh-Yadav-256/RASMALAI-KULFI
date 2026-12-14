import { ICONS } from './icons.js';
import { sounds } from './audio.js';
import { BASKETBALL_RULES, SHOT_OUTCOMES, OUTCOME_DETAILS } from './basketballRivalryEngine.js';

export class BasketballRivalryGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = document.getElementById('game-modal-body');

    this.matchId = null;
    this.state = null;
    this.soundMuted = false;
    this.isShooting = false;
    this.isAnimating = false;
    this.lastAnimatedShotNumber = 0;
    this.timerInterval = null;
    this.remainingSeconds = 20;

    this.currentAim = 0.0;
    this.currentRelease = 0.50;
    this.isAiming = false;
    this.aimDirection = 1;
    this.aimAnimFrame = null;
    this.powerCharging = false;
    this.powerDirection = 1;
    this.powerAnimFrame = null;

    this.cheerChips = [
      'Nothing but net!',
      'Swish Queen!',
      'That was pure magic!',
      'Rim rolled it out!',
      'You\'ve got this, love!',
      'What a clutch bucket!'
    ];
  }

  getToken() {
    return this.app?.state?.room?.sessionToken || this.app?.sessionToken || (JSON.parse(localStorage.getItem('rasmalai_app_state') || '{}')?.room?.sessionToken) || '';
  }

  getParticipantId() {
    return this.app?.state?.room?.participantId || this.app?.participantId || (JSON.parse(localStorage.getItem('rasmalai_app_state') || '{}')?.room?.participantId) || '';
  }

  async start() {
    this.isShooting = false;
    this.isAnimating = false;
    this.lastAnimatedShotNumber = 0;
    this.renderLoading();

    try {
      const token = this.getToken();
      const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/basketball/matches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        throw new Error('Failed to initialize basketball match');
      }

      this.state = await res.json();
      this.matchId = this.state.matchId;
      this.render();
      this.startTimerCountdown();
      this.startAimOscillation();
    } catch (err) {
      console.error('Basketball Rivalry init error:', err);
      this.renderError('Could not start Basketball Rivalry. Please verify room connectivity.');
    }
  }

  async startSolo() {
    this.isShooting = false;
    this.isAnimating = false;
    this.lastAnimatedShotNumber = 0;
    this.renderLoading();

    try {
      const token = this.getToken();
      const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/basketball/matches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ isSolo: true, forceNew: true })
      });

      if (!res.ok) {
        throw new Error('Failed to initialize solo basketball match');
      }

      this.state = await res.json();
      this.matchId = this.state.matchId;
      this.render();
      this.startTimerCountdown();
      this.startAimOscillation();
    } catch (err) {
      console.error('Basketball Rivalry solo error:', err);
      this.renderError('Could not start solo practice mode.');
    }
  }

  startAimOscillation() {
    this.stopAimOscillation();
    if (!this.state || !this.state.isMyTurn || this.isAnimating) return;

    let aimVal = this.currentAim || 0.0;
    let dir = this.aimDirection || 1;
    const speed = 0.035;

    const tick = () => {
      if (this.powerCharging) return;
      aimVal += speed * dir;
      if (aimVal > 0.95) {
        aimVal = 0.95;
        dir = -1;
      } else if (aimVal < -0.95) {
        aimVal = -0.95;
        dir = 1;
      }
      this.currentAim = aimVal;
      this.aimDirection = dir;

      const cursor = document.getElementById('br-aim-cursor');
      if (cursor) {

        const pct = 50 + (aimVal * 45);
        cursor.style.left = `${pct}%`;
      }

      const guide = document.getElementById('br-aim-guide-line');
      if (guide) {
        const angle = aimVal * 28;
        guide.style.transform = `translateX(-50%) rotate(${angle}deg)`;
      }

      this.aimAnimFrame = requestAnimationFrame(tick);
    };

    this.aimAnimFrame = requestAnimationFrame(tick);
  }

  stopAimOscillation() {
    if (this.aimAnimFrame) {
      cancelAnimationFrame(this.aimAnimFrame);
      this.aimAnimFrame = null;
    }
  }

  startPowerCharge() {
    if (!this.state || !this.state.isMyTurn || this.isShooting || this.isAnimating) return;
    this.powerCharging = true;
    this.currentRelease = 0.05;
    this.powerDirection = 1;
    const speed = 0.038;

    const chargeTick = () => {
      if (!this.powerCharging) return;
      this.currentRelease += speed * this.powerDirection;
      if (this.currentRelease > 0.98) {
        this.currentRelease = 0.98;
        this.powerDirection = -1;
      } else if (this.currentRelease < 0.05) {
        this.currentRelease = 0.05;
        this.powerDirection = 1;
      }

      const bar = document.getElementById('br-power-fill');
      const valText = document.getElementById('br-power-val');
      if (bar) {
        const pct = Math.round(this.currentRelease * 100);
        bar.style.height = `${pct}%`;
        if (pct >= 42 && pct <= 58) {
          bar.className = 'br-power-fill br-sweet-active';
        } else {
          bar.className = 'br-power-fill';
        }
      }
      if (valText) {
        valText.textContent = `${Math.round(this.currentRelease * 100)}%`;
      }

      this.powerAnimFrame = requestAnimationFrame(chargeTick);
    };

    this.powerAnimFrame = requestAnimationFrame(chargeTick);
  }

  stopPowerChargeAndShoot() {
    if (!this.powerCharging) return;
    this.powerCharging = false;
    if (this.powerAnimFrame) {
      cancelAnimationFrame(this.powerAnimFrame);
      this.powerAnimFrame = null;
    }
    this.submitShot(this.currentAim, this.currentRelease);
  }

  async submitShot(aim, release) {
    if (this.isShooting || this.isAnimating || !this.state || !this.state.isMyTurn) return;
    this.isShooting = true;
    this.stopAimOscillation();

    const cmdId = 'bcmd_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const expectedVer = this.state.stateVersion;

    try {
      const token = this.getToken();
      const res = await fetch(`/api/games/basketball/matches/${this.matchId}/shot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          normalizedAim: aim,
          normalizedRelease: release,
          idempotencyKey: cmdId,
          expectedVersion: expectedVer
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Failed to submit shot');
      }

      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'basketball_rivalry') return;
      this.state = data.snapshot;
      this.animateShot(data.shot);
    } catch (err) {
      console.error('Submit shot error:', err);
      this.isShooting = false;
      this.startAimOscillation();
    }
  }

  animateShot(shot) {
    if (!shot) {
      this.isShooting = false;
      this.render();
      return;
    }

    for (const timer of this.animationTimers || []) clearTimeout(timer);
    this.animationTimers = [];
    const activeMatch = this.matchId;
    const stillActive = () => this.matchId === activeMatch && (this.gm.activeGame === undefined || this.gm.activeGame === 'basketball_rivalry');
    this.isAnimating = true;
    this.lastAnimatedShotNumber = shot.shotNumber;

    const ball = document.getElementById('br-active-ball');
    const net = document.getElementById('br-hoop-net');
    const outcomeOverlay = document.getElementById('br-outcome-overlay');
    const details = shot.details || OUTCOME_DETAILS[shot.outcome] || OUTCOME_DETAILS.MADE;

    if (ball) {
      ball.className = `br-ball ${details.trajectoryClass}`;
    }

    this.animationTimers.push(setTimeout(() => {
      if (!stillActive()) return;
      if (net && details.netAnimClass) {
        net.classList.add(details.netAnimClass);
      }
      sounds.playPop();

      if (outcomeOverlay) {
        outcomeOverlay.className = `br-outcome-banner br-show ${shot.pointsAwarded > 0 ? 'br-scored' : 'br-missed'}`;
        outcomeOverlay.innerHTML = `
          <div class="br-banner-badge">${details.badge}</div>
          <div class="br-banner-msg">${details.message}</div>
          <div class="br-banner-pts">${shot.pointsAwarded > 0 ? '+2 POINTS' : '0 PTS'}</div>
        `;
      }
    }, 700));

    this.animationTimers.push(setTimeout(() => {
      if (!stillActive()) return;
      this.isAnimating = false;
      this.isShooting = false;
      this.render();
      this.startAimOscillation();
    }, 2100));
  }

  renderAvatar(avatar, fallback) {
    if (!avatar) return fallback;
    const str = String(avatar).trim();
    if (/^[a-zA-Z0-9_\-\. ]+$/.test(str) && !str.includes('..') && !str.includes('/') && !str.includes('\\')) {
      const src = `/avatar/${encodeURIComponent(str)}`;
      return `<img src="${src}" alt="Avatar" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;" onerror="this.onerror=null; this.src='/avatar/Cheerful%20Felt%20Hoodie%20Avatar.png';">`;
    }
    return String(avatar).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  render() {
    if (!this.container || !this.state) return;
    this.stopAimOscillation();

    const s = this.state;
    const p1 = s.players.player1;
    const p2 = s.players.player2;
    const myId = this.getParticipantId();
    const isMeP1 = myId === p1.id;
    const myPlayer = isMeP1 ? p1 : p2;
    const partnerPlayer = isMeP1 ? p2 : p1;

    const isFinished = s.status === 'finished';
    const isMyTurn = s.isMyTurn;

    this.container.innerHTML = `
      <div class="br-court-container">
        
        <div class="br-scoreboard">
          <div class="br-team br-team-left ${p1.isCurrentShooter && !isFinished ? 'br-turn-active' : ''}">
            <div class="br-avatar-wrapper">
              ${this.renderAvatar(p1.avatar, 'P1')}
              ${p1.isCurrentShooter && !isFinished ? '<span class="br-turn-pulse"></span>' : ''}
            </div>
            <div class="br-team-info">
              <div class="br-team-name">${this.escape(p1.name)}</div>
              <div class="br-team-stats">Acc: ${p1.accuracy}% • Streak: ${p1.currentStreak}</div>
            </div>
            <div class="br-team-score">${p1.score}</div>
          </div>

          <div class="br-match-center">
            <div class="br-shot-badge">${s.isSuddenDeath ? `SUDDEN DEATH #${s.suddenDeathRound}` : `SHOT ${Math.min(s.currentShotNumber, 20)}/20`}</div>
            <div class="br-shot-timer ${this.remainingSeconds <= 5 ? 'br-timer-urgent' : ''}">
              <span class="br-timer-icon">${ICONS.clock}</span> ${this.remainingSeconds}s
            </div>
          </div>

          <div class="br-team br-team-right ${p2.isCurrentShooter && !isFinished ? 'br-turn-active' : ''}">
            <div class="br-team-score">${p2.score}</div>
            <div class="br-team-info">
              <div class="br-team-name">${this.escape(p2.name)}</div>
              <div class="br-team-stats">Acc: ${p2.accuracy}% • Streak: ${p2.currentStreak}</div>
            </div>
            <div class="br-avatar-wrapper">
              ${this.renderAvatar(p2.avatar, 'AI')}
              ${p2.isCurrentShooter && !isFinished ? '<span class="br-turn-pulse"></span>' : ''}
            </div>
          </div>
        </div>

        
        <div class="br-shot-pills-row">
          <div class="br-pills-label">${this.escape(p1.name)}:</div>
          <div class="br-pills-strip">
            ${this.renderShotPills(p1.id, s.completedShots)}
          </div>
          <div class="br-pills-label" style="margin-left: 12px;">${this.escape(p2.name)}:</div>
          <div class="br-pills-strip">
            ${this.renderShotPills(p2.id, s.completedShots)}
          </div>
        </div>

        
        <div class="br-court-viewport" id="br-court-viewport">
          
          <div class="br-skyline-bg">
            <div class="br-sunset-sun"></div>
            <div class="br-city-silhouettes"></div>
            <div class="br-stadium-lights br-light-left"></div>
            <div class="br-stadium-lights br-light-right"></div>
          </div>

          
          <div class="br-asphalt-court">
            <div class="br-court-key"></div>
            <div class="br-court-arc"></div>
          </div>

          
          <div class="br-hoop-stand">
            <div class="br-hoop-pole"></div>
            <div class="br-backboard">
              <div class="br-backboard-inner-square"></div>
            </div>
            <div class="br-rim-assembly">
              <div class="br-rim-bracket"></div>
              <div class="br-rim-ring"></div>
              <div class="br-hoop-net" id="br-hoop-net">
                <svg viewBox="0 0 60 70" class="br-net-svg">
                  <path d="M 5,0 L 15,35 L 25,70 M 55,0 L 45,35 L 35,70 M 15,0 L 25,35 L 30,70 M 45,0 L 35,35 L 30,70 M 30,0 L 30,35 L 30,70" stroke="rgba(255,255,255,0.7)" stroke-width="2" fill="none"/>
                  <path d="M 5,20 Q 30,28 55,20 M 10,40 Q 30,48 50,40 M 18,60 Q 30,65 42,60" stroke="rgba(255,255,255,0.6)" stroke-width="1.8" fill="none"/>
                </svg>
              </div>
            </div>
          </div>

          
          <div class="br-aim-track">
            <div class="br-aim-sweet-zone" title="Swish Sweet Spot"></div>
            <div class="br-aim-cursor" id="br-aim-cursor" style="left: 50%;"></div>
          </div>

          
          <div class="br-aim-guide-line" id="br-aim-guide-line"></div>

          
          <div class="br-ball" id="br-active-ball">
            <div class="br-ball-lines"></div>
            <div class="br-ball-glow"></div>
          </div>

          
          <div class="br-outcome-banner" id="br-outcome-overlay"></div>
        </div>

        
        <div class="br-controls-panel">
          ${isFinished ? `
            <div class="br-finished-banner">
              <h3>MATCH COMPLETED!</h3>
              <p>${this.escape(s.result === 'DRAW' ? 'Epic Rivalry! The match ended in an honourable DRAW!' : (s.winnerId === myPlayer.id ? 'VICTORY! You won the Sunset Shootout!' : `${partnerPlayer.name} wins this round!`))}</p>
              <div class="br-rematch-row">
                <button class="br-btn br-btn-rematch" id="br-rematch-btn">${ICONS.refresh} Play Again (Rematch)</button>
                <button type="button" class="br-btn br-btn-secondary" id="br-exit-btn" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal') ? document.getElementById('btn-close-game-modal').click() : null)">Back to Home Hub</button>
              </div>
            </div>
          ` : `
            <div class="br-interactive-strip">
              
              <div class="br-power-module">
                <div class="br-power-label">POWER</div>
                <div class="br-power-track">
                  <div class="br-power-sweet-marker" title="Sweet Spot [45%-55%]"></div>
                  <div class="br-power-fill" id="br-power-fill" style="height: 50%;"></div>
                </div>
                <div class="br-power-val" id="br-power-val">50%</div>
              </div>

              
              <div class="br-shoot-action-box">
                <div class="br-turn-prompt">
                  ${isMyTurn ? `
                    <span class="br-pulse-dot"></span>
                    <strong>YOUR TURN!</strong> Aim oscillates • Press & Hold to charge power, Release to Shoot!
                  ` : `
                    <span class="br-waiting-icon">${ICONS.clock}</span>
                    <strong>${this.escape(partnerPlayer.name)}'s Turn</strong> • Watch their shot arc!
                  `}
                </div>
                <button
                  class="br-btn br-btn-shoot ${isMyTurn ? 'br-btn-active' : 'br-btn-disabled'}"
                  id="br-shoot-button"
                  ${!isMyTurn ? 'disabled' : ''}
                >
                  <span class="br-btn-icon">${ICONS.target}</span>
                  <span class="br-btn-text">${isMyTurn ? 'HOLD TO CHARGE • RELEASE TO SHOOT' : 'WAITING FOR PARTNER...'}</span>
                </button>
              </div>
            </div>
          `}

          
          <div class="br-cheer-section">
            <div class="br-cheer-title">Sweet Court Banter:</div>
            <div class="br-cheer-chips">
              ${this.cheerChips.map(c => `<button class="br-chip" data-msg="${this.escape(c)}">${this.escape(c)}</button>`).join('')}
            </div>
          </div>
        </div>

        
        <div class="br-footer">
          <button class="br-btn-text-subtle" id="br-rules-btn">${ICONS.book} How to Play</button>
          <button class="br-btn-text-subtle" id="br-resign-btn">${ICONS.flag} Surrender Match</button>
        </div>
      </div>
    `;

    this.bindEvents();
    if (isMyTurn && !isFinished) {
      this.startAimOscillation();
    }
  }

  renderShotPills(playerId, completedShots) {
    const playerShots = (completedShots || []).filter(s => s.playerId === playerId);
    let html = '';
    for (let i = 0; i < 10; i++) {
      if (i < playerShots.length) {
        const s = playerShots[i];
        if (s.pointsAwarded > 0) {
          html += `<span class="br-pill br-pill-scored" title="Shot ${i + 1}: ${s.outcome} (+${s.pointsAwarded})"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4.5" fill="#f97316"/></svg></span>`;
        } else {
          html += `<span class="br-pill br-pill-missed" title="Shot ${i + 1}: ${s.outcome} (0)"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4.5" fill="#94a3b8"/></svg></span>`;
        }
      } else {
        html += `<span class="br-pill br-pill-empty" title="Shot ${i + 1}: Upcoming">•</span>`;
      }
    }
    return html;
  }

  bindEvents() {
    const shootBtn = document.getElementById('br-shoot-button');
    if (shootBtn && this.state && this.state.isMyTurn) {

      const startCharge = (e) => {
        e.preventDefault();
        this.startPowerCharge();
      };

      const releaseShot = (e) => {
        e.preventDefault();
        this.stopPowerChargeAndShoot();
      };

      shootBtn.addEventListener('mousedown', startCharge);
      shootBtn.addEventListener('mouseup', releaseShot);
      shootBtn.addEventListener('touchstart', startCharge, { passive: false });
      shootBtn.addEventListener('touchend', releaseShot, { passive: false });

      const court = document.getElementById('br-court-viewport');
      if (court) {
        court.addEventListener('click', (e) => {
          if (!this.state.isMyTurn || this.isAnimating) return;
          const rect = court.getBoundingClientRect();
          const clickX = e.clientX - rect.left;

          const normAim = ((clickX / rect.width) - 0.5) * 2;
          this.currentAim = Math.max(-0.95, Math.min(0.95, normAim));
          const cursor = document.getElementById('br-aim-cursor');
          if (cursor) {
            cursor.style.left = `${50 + (this.currentAim * 45)}%`;
          }
        });
      }
    }

    const chips = this.container.querySelectorAll('.br-chip');
    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        const msg = chip.getAttribute('data-msg');
        this.sendChat(msg);
      });
    });

    const rematchBtn = document.getElementById('br-rematch-btn');
    if (rematchBtn) {
      rematchBtn.addEventListener('click', () => this.requestRematch());
    }

    const brExitBtn = document.getElementById('br-exit-btn');
    if (brExitBtn) {
      brExitBtn.addEventListener('click', () => {
        if (window.rasmalaiGoHome) {
          window.rasmalaiGoHome();
        } else if (this.gm && typeof this.gm.closeAndGoHome === 'function') {
          this.gm.closeAndGoHome();
        } else if (this.gm && typeof this.gm.close === 'function') {
          this.gm.close();
          if (window.rasmalaiApp?.switchTab) window.rasmalaiApp.switchTab('home');
        } else {
          this.close();
          const globalClose = document.getElementById('btn-close-game-modal');
          if (globalClose) globalClose.click();
        }
      });
    }

    const rulesBtn = document.getElementById('br-rules-btn');
    if (rulesBtn) {
      rulesBtn.addEventListener('click', () => this.showRulesModal());
    }

    const resignBtn = document.getElementById('br-resign-btn');
    if (resignBtn) {
      resignBtn.addEventListener('click', () => this.resignMatch());
    }
  }

  async sendChat(message) {
    if (!message || !this.matchId) return;
    try {
      const token = this.getToken();
      await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/basketball/matches/${this.matchId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message, clientMessageId: crypto.randomUUID() })
      });
      sounds.playPop();
    } catch (err) {
      console.error('Send chat error:', err);
    }
  }

  async requestRematch() {
    if (!this.matchId) return;
    try {
      const token = this.getToken();
      const res = await fetch(`/api/games/basketball/matches/${this.matchId}/rematch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({})
      });
      if (res.ok) {
        this.state = await res.json();
        this.matchId = this.state.matchId;
        this.lastAnimatedShotNumber = 0;
        this.render();
      }
    } catch (err) {
      console.error('Rematch error:', err);
    }
  }

  async resignMatch() {
    if (!confirm('Are you sure you want to surrender this basketball match to your partner?')) return;
    try {
      const token = this.getToken();
      const res = await fetch(`/api/games/basketball/matches/${this.matchId}/resign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({})
      });
      if (res.ok) {
        this.state = await res.json();
        this.render();
      }
    } catch (err) {
      console.error('Resign error:', err);
    }
  }

  startTimerCountdown() {
    this.stopTimerCountdown();
    this.remainingSeconds = 20;

    this.timerInterval = setInterval(() => {
      if (!this.state || this.state.status === 'finished') {
        this.stopTimerCountdown();
        return;
      }

      if (this.state.turnDeadlineAt) {
        const diffMs = this.state.turnDeadlineAt - Date.now();
        this.remainingSeconds = Math.max(0, Math.ceil(diffMs / 1000));
      } else {
        this.remainingSeconds = Math.max(0, this.remainingSeconds - 1);
      }

      const timerEl = document.querySelector('.br-shot-timer');
      if (timerEl) {
        timerEl.innerHTML = `<span class="br-timer-icon"></span> ${this.remainingSeconds}s`;
        if (this.remainingSeconds <= 5) {
          timerEl.classList.add('br-timer-urgent');
        } else {
          timerEl.classList.remove('br-timer-urgent');
        }
      }

      if (this.remainingSeconds === 0 && this.state.isMyTurn && !this.isShooting) {
        this.handleTimeout();
      }
    }, 1000);
  }

  stopTimerCountdown() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  async handleTimeout() {
    if (!this.matchId || this.isShooting) return;
    try {
      const token = this.getToken();
      const res = await fetch(`/api/games/basketball/matches/${this.matchId}/timeout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        this.state = await res.json();
        this.render();
      }
    } catch (err) {
      console.error('Timeout error:', err);
    }
  }

  handleRealtimeAction(actionData) {
    if (!actionData) return;

    if (actionData.type === 'BASKETBALL_SHOT_RESOLVED' || actionData.action === 'HOOP_SHOT') {
      if (actionData.snapshot) {
        this.state = actionData.snapshot;
        if (actionData.shot && actionData.shot.shotNumber !== this.lastAnimatedShotNumber) {
          this.animateShot(actionData.shot);
        } else {
          this.render();
        }
      }
      return;
    }

    if (actionData.type === 'BASKETBALL_MATCH_FINISHED') {
      if (actionData.snapshot) {
        this.state = actionData.snapshot;
        this.render();
      }
      return;
    }

    if (actionData.type === 'BASKETBALL_REMATCH_STARTED') {
      if (actionData.snapshot) {
        this.state = actionData.snapshot;
        this.matchId = this.state.matchId;
        this.lastAnimatedShotNumber = 0;
        this.render();
      }
      return;
    }

    if (actionData.type === 'BASKETBALL_CHAT_MESSAGE') {
      if (this.app && typeof this.app.showToastNotification === 'function') {
        this.app.showToastNotification({
          icon: ICONS.chat,
          title: actionData.message?.senderName || 'Partner',
          body: actionData.message?.message || ''
        });
      }
      return;
    }

    if (actionData.type === 'BASKETBALL_PARTNER_AIMING') {
      const partnerAim = actionData.aim;
      const cursor = document.getElementById('br-aim-cursor');
      if (cursor && !this.state.isMyTurn) {
        cursor.style.left = `${50 + (partnerAim * 45)}%`;
      }
    }
  }

  showRulesModal() {
    alert(
      "HOW TO PLAY BASKETBALL RIVALRY\n\n" +
      "1. Format: Sunset Shootout between 2 partners. 10 shots each (20 shots total), alternating turns!\n" +
      "2. Aim: The aiming reticle oscillates across the hoop. Time your shot so the reticle is centered on the sweet spot!\n" +
      "3. Power: Hold down the shoot button to charge your release power meter into the green zone [45% - 55%].\n" +
      "4. Scoring: A clean basket awards +2 POINTS. Perfect aim + release triggers an epic SWISH!\n" +
      "5. Sudden Death: If tied after 10 shots each, paired sudden-death rounds break the tie!\n\n" +
      "Have fun and shoot your shot together!"
    );
  }

  renderLoading() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="br-loading-container">
        <div class="br-loading-spinner">${ICONS.target}</div>
        <h2>Heading to the Sunset Court...</h2>
        <p>Polishing the backboard and inflating the basketball</p>
      </div>
    `;
  }

  renderError(msg) {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="br-error-container">
        <div class="br-error-icon">${ICONS.warning}</div>
        <h2>Court Connection Issue</h2>
        <p>${this.escape(msg)}</p>
        <button class="br-btn br-btn-primary" onclick="window.location.reload()">Reload App</button>
      </div>
    `;
  }

  close() {
    for (const timer of this.animationTimers || []) clearTimeout(timer);
    this.animationTimers = [];

    this.stopAimOscillation();
    this.stopTimerCountdown();
    this.isShooting = false;
    this.isAnimating = false;
  }

  escape(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
