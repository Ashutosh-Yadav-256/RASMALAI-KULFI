import { ICONS } from './icons.js';
import { sounds } from './audio.js';
import { PENALTY_ZONES, ZONE_DETAILS } from './penaltyShootoutEngine.js';

export class PenaltyShootoutGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = document.getElementById('game-modal-body');

    this.matchId = null;
    this.state = null;
    this.soundMuted = false;
    this.selectedZone = null;
    this.isLocking = false;
    this.isAnimating = false;
    this.lastAnimatedKickNumber = 0;
    this.timerInterval = null;
    this.remainingSeconds = 20;

    this.cheerChips = [
      'What a save, love!',
      'Too easy, superstar!',
      'Your turn, star striker!',
      'I knew you\'d dive there!',
      'You are unbeatable today!'
    ];
  }

  getToken() {
    return this.app?.state?.room?.sessionToken || this.app?.sessionToken || (JSON.parse(localStorage.getItem('rasmalai_app_state') || '{}')?.room?.sessionToken) || '';
  }

  getParticipantId() {
    return this.app?.state?.room?.participantId || this.app?.participantId || (JSON.parse(localStorage.getItem('rasmalai_app_state') || '{}')?.room?.participantId) || '';
  }

  async start() {
    this.selectedZone = null;
    this.isLocking = false;
    this.isAnimating = false;
    this.lastAnimatedKickNumber = 0;
    this.renderLoading();

    try {
      const token = this.getToken();
      const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/penalty/matches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        throw new Error('Failed to initialize penalty shootout');
      }

      this.state = await res.json();
      this.matchId = this.state.matchId;
      this.render();
      this.startCountdown();
    } catch (err) {
      console.error('Penalty Shootout init error:', err);
      this.renderError(err.message);
    }
  }

  startSolo() {
    this.start();
  }

  renderLoading() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="ps-loading-container">
        <div class="ps-loading-ball"><svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5"/></svg></div>
        <h3 class="ps-loading-title">Warming up on the pitch...</h3>
        <p class="ps-loading-subtitle">Preparing the golden hour stadium duel</p>
      </div>
    `;
  }

  renderError(msg) {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="ps-error-container">
        <div class="ps-error-icon">${ICONS.warning}</div>
        <h3>Unable to load match</h3>
        <p>${msg}</p>
        <div style="display: flex; gap: 8px; justify-content: center; margin-top: 12px;">
          <button class="btn btn-primary ps-retry-btn" id="ps-retry-btn">Try Again</button>
          <button type="button" class="btn btn-secondary" id="ps-error-exit-btn" onclick="window.rasmalaiApp?.gameManager?.close ? window.rasmalaiApp.gameManager.close() : (document.getElementById('btn-close-game-modal') ? document.getElementById('btn-close-game-modal').click() : null)">Back to Games</button>
        </div>
      </div>
    `;
    const btn = document.getElementById('ps-retry-btn');
    if (btn) btn.addEventListener('click', () => this.start());
    const errExitBtn = document.getElementById('ps-error-exit-btn');
    if (errExitBtn) errExitBtn.addEventListener('click', () => this.handleExit());
  }

  render() {
    this.syncCountdown();
    if (!this.container || !this.state) return;

    const myId = this.getParticipantId();
    const isPlayer1 = myId === this.state.players.player1.id;
    const p1 = this.state.players.player1;
    const p2 = this.state.players.player2;
    const me = isPlayer1 ? p1 : p2;
    const partner = isPlayer1 ? p2 : p1;

    const myRole = this.state.myRole;
    const isShooter = myRole === 'shooter';
    const kickNum = this.state.currentKickNumber;
    const isSuddenDeath = this.state.isSuddenDeath;
    const suddenDeathRound = this.state.suddenDeathRound;

    const myChoiceLocked = this.state.myChoiceLocked;
    const oppChoiceLocked = this.state.opponentChoiceLocked;
    const isGameOver = this.state.status === 'finished';

    this.container.innerHTML = `
      <div class="ps-game-wrapper">
        
        <header class="ps-header">
          <div class="ps-header-left">
            <button type="button" class="ps-btn-home" id="ps-home-btn" title="Back to Home" aria-label="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
              <svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor" style="width: 13px; height: 13px;"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
              <span>Home</span>
            </button>
            <span class="ps-badge-category">SPORTS · 1v1 DUEL</span>
            <span class="ps-kick-badge">
              ${isSuddenDeath ? `Sudden Death Round ${suddenDeathRound}` : `Kick ${kickNum} of 10`}
            </span>
          </div>
          <div class="ps-header-right">
            <button class="ps-btn-icon" id="ps-sound-toggle" title="${this.soundMuted ? 'Unmute' : 'Mute'}">
              ${this.soundMuted ? ICONS.soundOff : ICONS.soundOn}
            </button>
            <button class="ps-btn-icon" id="ps-rules-btn" title="How to Play">${ICONS.clue}</button>
            <button type="button" class="ps-btn-icon ps-btn-exit" id="ps-exit-btn" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">${ICONS.cross}</button>
          </div>
        </header>

        
        <section class="ps-scoreboard">
          
          <div class="ps-player-card ${p1.isShooter ? 'is-active-role' : ''} ${isPlayer1 ? 'is-me' : ''}">
            <div class="ps-player-avatar">${this.renderAvatar(p1.avatar, 'P1')}</div>
            <div class="ps-player-info">
              <span class="ps-player-name">${this.escapeHtml(p1.name)} ${isPlayer1 ? '(You)' : ''}</span>
              <span class="ps-player-role-badge ${p1.role}">
                ${p1.role === 'shooter' ? 'Striker' : 'Goalkeeper'}
              </span>
            </div>
            <div class="ps-player-score">
              <span class="ps-goals-val">${p1.goals}</span>
              <span class="ps-saves-label">${p1.saves} sv</span>
            </div>
          </div>

          <div class="ps-vs-divider">
            <span class="ps-vs-text">VS</span>
            <div class="ps-timer-pill" id="ps-timer-pill">${ICONS.clock} ${this.remainingSeconds}s</div>
          </div>

          
          <div class="ps-player-card ${p2.isShooter ? 'is-active-role' : ''} ${!isPlayer1 ? 'is-me' : ''}">
            <div class="ps-player-score">
              <span class="ps-goals-val">${p2.goals}</span>
              <span class="ps-saves-label">${p2.saves} sv</span>
            </div>
            <div class="ps-player-info ps-info-right">
              <span class="ps-player-name">${this.escapeHtml(p2.name)} ${!isPlayer1 ? '(You)' : ''}</span>
              <span class="ps-player-role-badge ${p2.role}">
                ${p2.role === 'shooter' ? 'Striker' : 'Goalkeeper'}
              </span>
            </div>
            <div class="ps-player-avatar">${this.renderAvatar(p2.avatar, (this.state.isSoloPractice ? 'AI' : 'P2'))}</div>
          </div>
        </section>

        
        <div class="ps-history-strip">
          ${this.renderHistoryPills(p1.id, p2.id)}
        </div>

        
        <main class="ps-pitch-container">
          <div class="ps-stadium-bg">
            <div class="ps-stadium-lights"></div>
            <div class="ps-sun-glow"></div>
            <div class="ps-crowd"></div>
          </div>

          <div class="ps-goal-frame" id="ps-goal-frame">
            
            <div class="ps-goal-net"></div>
            <div class="ps-crossbar"></div>
            <div class="ps-post-left"></div>
            <div class="ps-post-right"></div>

            
            <div class="ps-goalkeeper-sprite" id="ps-keeper-sprite">
              <div class="ps-keeper-body">
                <span class="ps-keeper-icon">${ICONS.shield}</span>
              </div>
            </div>

            
            <div class="ps-ball-sprite" id="ps-ball-sprite">
              <div class="ps-ball-inner"><svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5"/></svg></div>
            </div>

            
            <div class="ps-zones-grid">
              ${this.renderTargetZones(isShooter, myChoiceLocked)}
            </div>

            
            <div class="ps-outcome-overlay" id="ps-outcome-overlay">
              <div class="ps-outcome-banner" id="ps-outcome-banner"></div>
            </div>
          </div>
        </main>

        
        <footer class="ps-footer">
          <div class="ps-status-bar">
            ${this.renderStatusMessage(myRole, myChoiceLocked, oppChoiceLocked, partner.name)}
          </div>

          ${!myChoiceLocked && !isGameOver ? `
            <div class="ps-action-controls">
              <button
                class="btn btn-primary ps-lock-btn ${!this.selectedZone ? 'disabled' : ''}"
                id="ps-lock-btn"
                ${!this.selectedZone || this.isLocking ? 'disabled' : ''}>
                ${isShooter ? 'Lock In Strike' : 'Lock In Dive'}
              </button>
            </div>
          ` : ''}

          
          <div class="ps-cheer-chips">
            ${this.cheerChips.map(chip => `
              <button class="ps-cheer-chip" data-msg="${this.escapeHtml(chip)}">${chip}</button>
            `).join('')}
          </div>
        </footer>

        
        ${isGameOver ? this.renderVictoryModal() : ''}
      </div>
    `;

    this.bindEvents();
  }

  renderAvatar(avatar, fallback = 'P1') {
    if (!avatar) return fallback;
    const str = String(avatar).trim();
    if (str.includes('.png') || str.includes('.jpg') || str.includes('.svg') || str.includes('/') || str.includes('Badge') || str.includes('Avatar') || str.includes('felt') || str.includes('plush') || str.includes('boy') || str.includes('girl')) {
      const src = str.startsWith('.') || str.startsWith('/') || str.startsWith('http') ? str : `/avatar/${encodeURIComponent(str)}`;
      return `<img src="${src}" class="ps-avatar-img" alt="avatar" onerror="this.outerHTML='${fallback}'">`;
    }
    return str;
  }

  renderHistoryPills(p1Id, p2Id) {
    const totalReg = 5;
    const kicks = this.state.completedKicks || [];

    const p1Kicks = kicks.filter(k => k.shooterId === p1Id);
    const p2Kicks = kicks.filter(k => k.shooterId === p2Id);

    const renderPillsForPlayer = (playerKicks) => {
      const pills = [];
      for (let i = 0; i < totalReg; i++) {
        const k = playerKicks[i];
        if (!k) {
          pills.push(`<span class="ps-history-peg upcoming"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4.5" fill="#64748b"/></svg></span>`);
        } else if (k.result === 'GOAL') {
          pills.push(`<span class="ps-history-peg goal" title="Goal!"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4.5" fill="#22c55e"/></svg></span>`);
        } else {
          pills.push(`<span class="ps-history-peg save" title="Saved"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4.5" fill="#ef4444"/></svg></span>`);
        }
      }
      return pills.join('');
    };

    return `
      <div class="ps-team-history">
        <span class="ps-history-label">P1:</span>
        ${renderPillsForPlayer(p1Kicks)}
      </div>
      <div class="ps-team-history">
        <span class="ps-history-label">P2:</span>
        ${renderPillsForPlayer(p2Kicks)}
      </div>
    `;
  }

  renderTargetZones(isShooter, myChoiceLocked) {
    return PENALTY_ZONES.map(zoneId => {
      const details = ZONE_DETAILS[zoneId];
      const isSelected = this.selectedZone === zoneId;
      const isCommitted = this.state.mySelectedZone === zoneId;

      return `
        <div
          class="ps-zone-cell ps-zone-${details.shortLabel.toLowerCase()} ${isSelected ? 'selected' : ''} ${isCommitted ? 'committed' : ''} ${myChoiceLocked ? 'locked' : ''}"
          data-zone="${zoneId}"
          tabindex="${myChoiceLocked ? -1 : 0}"
          role="button"
          aria-label="${details.label}">
          <div class="ps-zone-content">
            <span class="ps-zone-icon">${isShooter ? ICONS.target : ICONS.shield}</span>
            <span class="ps-zone-label">${details.label}</span>
          </div>
          <div class="ps-zone-crosshair"></div>
        </div>
      `;
    }).join('');
  }

  renderStatusMessage(myRole, myChoiceLocked, oppChoiceLocked, partnerName) {
    if (this.state.status === 'finished') {
      const winnerId = this.state.winnerId;
      const myId = this.getParticipantId();
      const won = winnerId === myId;
      return `<div class="ps-status-pill win">${won ? 'Champion performance! You won the shootout!' : `${partnerName} won this shootout! Rematch?`}</div>`;
    }

    if (myChoiceLocked && !oppChoiceLocked) {
      return `<div class="ps-status-pill waiting">Your choice is locked! Waiting for ${this.escapeHtml(partnerName)} to decide...</div>`;
    }

    if (myChoiceLocked && oppChoiceLocked) {
      return `<div class="ps-status-pill locked">Both choices locked in! Resolving kick...</div>`;
    }

    if (myRole === 'shooter') {
      return `<div class="ps-status-pill action">You are the Striker! Pick a target corner to shoot.</div>`;
    } else {
      return `<div class="ps-status-pill action">You are the Goalkeeper! Predict where the shot will go and dive!</div>`;
    }
  }

  renderVictoryModal() {
    const winnerId = this.state.winnerId;
    const myId = this.getParticipantId();
    const won = winnerId === myId;

    return `
      <div class="ps-modal-overlay">
        <div class="ps-victory-card">
          <div class="ps-trophy-icon">${ICONS.trophy}</div>
          <h2 class="ps-victory-title">${won ? 'Sensational Victory!' : 'A Close Match!'}</h2>
          <p class="ps-victory-desc">
            ${won
              ? 'You clinical finish and sharp reflexes sealed the shootout victory!'
              : 'What a thrilling match between two football stars! Ready to take your revenge?'}
          </p>
          <div class="ps-final-score-display">
            <span>${this.escapeHtml(this.state.players.player1.name)}: ${this.state.players.player1.goals}</span>
            <span class="ps-score-sep">-</span>
            <span>${this.escapeHtml(this.state.players.player2.name)}: ${this.state.players.player2.goals}</span>
          </div>
          <div class="ps-victory-actions">
            <button class="btn btn-primary ps-btn-rematch" id="ps-rematch-btn">${ICONS.refresh} Sweet Rematch</button>
            <button type="button" class="btn btn-secondary ps-btn-close-modal" id="ps-close-finish-btn" onclick="window.rasmalaiApp?.gameManager?.close ? window.rasmalaiApp.gameManager.close() : (document.getElementById('btn-close-game-modal') ? document.getElementById('btn-close-game-modal').click() : null)">Back to Room</button>
          </div>
        </div>
      </div>
    `;
  }

  bindEvents() {

    const cells = this.container.querySelectorAll('.ps-zone-cell:not(.locked)');
    cells.forEach(cell => {
      cell.addEventListener('click', () => {
        if (this.state.myChoiceLocked || this.isAnimating) return;
        const zone = cell.dataset.zone;
        this.selectedZone = zone;
        sounds.playPop();
        this.render();
      });
    });

    const lockBtn = document.getElementById('ps-lock-btn');
    if (lockBtn) {
      lockBtn.addEventListener('click', () => this.handleLockIn());
    }

    const soundToggle = document.getElementById('ps-sound-toggle');
    if (soundToggle) {
      soundToggle.addEventListener('click', () => {
        this.soundMuted = !this.soundMuted;
        this.render();
      });
    }

    const rulesBtn = document.getElementById('ps-rules-btn');
    if (rulesBtn) {
      rulesBtn.addEventListener('click', () => this.showRulesModal());
    }

    const homeBtn = document.getElementById('ps-home-btn');
    if (homeBtn) homeBtn.onclick = () => this.handleExit();
    const exitBtn = document.getElementById('ps-exit-btn');
    if (exitBtn) {
      exitBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.handleExit();
      });
    }

    const rematchBtn = document.getElementById('ps-rematch-btn');
    if (rematchBtn) {
      rematchBtn.addEventListener('click', () => this.handleRematch());
    }

    const closeFinishBtn = document.getElementById('ps-close-finish-btn');
    if (closeFinishBtn) {
      closeFinishBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.handleExit();
      });
    }

    const chips = this.container.querySelectorAll('.ps-cheer-chip');
    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        const msg = chip.dataset.msg;
        this.sendChat(msg);
      });
    });
  }

  async handleLockIn() {
    if (!this.selectedZone || this.isLocking || this.state.myChoiceLocked) return;
    this.isLocking = true;
    sounds.playPop();

    try {
      const token = this.getToken();
      const res = await fetch(`/api/games/penalty/matches/${this.matchId}/choice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          role: this.state.myRole,
          clientCommandId: crypto.randomUUID(),
          zone: this.selectedZone,
          expectedVersion: this.state.stateVersion
        })
      });

      if (!res.ok) {
        const errJson = await res.json();
        if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'penalty') return;
        if (res.status === 409) {
          const current = await fetch(`/api/games/penalty/matches/${this.matchId}`, { headers: { Authorization: `Bearer ${token}` } });
          if (current.ok) this.state = await current.json();
        }
        throw new Error(errJson.message || 'Failed to lock choice');
      }

      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'penalty') return;
      this.state = data.snapshot;
      this.isLocking = false;
      this.selectedZone = null;

      if (this.state.lastResolvedKick && this.state.lastResolvedKick.kickNumber !== this.lastAnimatedKickNumber) {
        this.triggerResolutionAnimation(this.state.lastResolvedKick);
      } else {
        this.render();
      }
    } catch (err) {
      this.isLocking = false;
      console.error('Lock choice error:', err);
      this.render();
      this.showToast(err.message + '. Review the current kick and retry.');
    }
  }

  triggerResolutionAnimation(resolvedKick) {
    for (const timer of this.animationTimers || []) clearTimeout(timer);
    this.animationTimers = [];
    const activeMatch = this.matchId;
    const stillActive = () => this.matchId === activeMatch && (this.gm.activeGame === undefined || this.gm.activeGame === 'penalty');
    this.isAnimating = true;
    this.lastAnimatedKickNumber = resolvedKick.kickNumber;

    const ball = document.getElementById('ps-ball-sprite');
    const keeper = document.getElementById('ps-keeper-sprite');
    const overlay = document.getElementById('ps-outcome-overlay');
    const banner = document.getElementById('ps-outcome-banner');

    if (!ball || !keeper) {
      this.isAnimating = false;
      this.render();
      return;
    }

    const shotDetails = ZONE_DETAILS[resolvedKick.shotZone];
    const diveDetails = ZONE_DETAILS[resolvedKick.diveZone];

    if (!this.soundMuted) sounds.playPop();

    keeper.classList.add(diveDetails.keeperDive);

    ball.classList.add(shotDetails.ballFlight);

    this.animationTimers.push(setTimeout(() => {
      if (!stillActive()) return;
      if (overlay && banner) {
        overlay.classList.add('active');
        if (resolvedKick.isGoal) {
          banner.className = 'ps-outcome-banner goal';
          banner.innerHTML = 'GOAL!';
          if (!this.soundMuted) sounds.playSyncMatch();
        } else {
          banner.className = 'ps-outcome-banner save';
          banner.innerHTML = 'WHAT A SAVE!';
          if (!this.soundMuted) sounds.playPop();
        }
      }
    }, 700));

    this.animationTimers.push(setTimeout(() => {
      if (!stillActive()) return;
      this.isAnimating = false;
      this.render();
    }, 2000));
  }

  syncCountdown() {
    if (!this.state) return;
    if (Number.isFinite(this.state.serverTime) && this.clockSnapshot !== this.state) {
      this.clockOffset = this.state.serverTime - Date.now();
      this.clockSnapshot = this.state;
    }
    if (Number.isFinite(this.state.kickStartedAt)) {
      this.remainingSeconds = Math.max(0, Math.ceil((this.state.kickStartedAt + 20000 - Date.now() - (this.clockOffset || 0)) / 1000));
    }
  }

  startCountdown() {
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.syncCountdown();
    this.timerInterval = setInterval(() => {
      this.syncCountdown();
      const pill = document.getElementById('ps-timer-pill');
      if (pill) pill.innerHTML = `${ICONS.clock} ${this.remainingSeconds}s`;
    }, 250);
  }

  async sendChat(msg) {
    if (!this.matchId) return;
    try {
      const token = this.getToken();
      await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/penalty/matches/${this.matchId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: msg, clientMessageId: crypto.randomUUID() })
      });
      this.showToast(`Sent: "${msg}"`);
    } catch (e) {
      console.error('Chat error:', e);
    }
  }

  handleExit() {
    sounds.playPop();
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    if (this.matchId && this.state && this.state.status === 'active') {
      try {
        const token = this.getToken();
        fetch(`/api/games/penalty/matches/${this.matchId}/resign`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({})
        }).catch(() => {});
      } catch (e) {}
    }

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
  }

  async confirmResign() {
    this.handleExit();
  }

  async handleRematch() {
    try {
      const token = this.getToken();
      const res = await fetch(`/api/games/penalty/matches/${this.matchId}/rematch`, {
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
        this.selectedZone = null;
        this.isLocking = false;
        this.isAnimating = false;
        this.render();
        this.startCountdown();
      }
    } catch (e) {
      console.error('Rematch error:', e);
    }
  }

  showRulesModal() {
    alert(
      "HOW TO PLAY PENALTY SHOOTOUT\n\n" +
      "1. Mind Game: 1v1 duel between Striker and Goalkeeper.\n" +
      "2. 5 Zones: Upper Left, Upper Right, Center, Lower Left, Lower Right.\n" +
      "3. Striker secretly picks where to shoot; Goalkeeper secretly picks where to dive.\n" +
      "4. Outcome: If Goalkeeper dives to the same zone = SAVE! Otherwise = GOAL!\n" +
      "5. Regulation: 5 kicks each as striker (10 total kicks). Roles alternate after every kick.\n" +
      "6. Sudden Death: If tied after 10 kicks, paired sudden-death rounds decide the champion!"
    );
  }

  showToast(text) {
    const toast = document.createElement('div');
    toast.className = 'ps-toast-msg';
    toast.textContent = text;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('visible'), 20);
    setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 300);
    }, 2500);
  }

  handleRealtimeAction(actionData) {
    if (!actionData) return;

    if (actionData.type === 'PENALTY_MATCH_READY' || actionData.type === 'PENALTY_STATE_UPDATE') {
      if (actionData.snapshot) {
        this.state = actionData.snapshot;
        this.render();
      }
    } else if (actionData.type === 'PENALTY_CHOICE_LOCKED') {
      if (actionData.snapshot) {
        this.state = actionData.snapshot;
        this.render();
        return;
      }
      if (this.state) {
        const oppId = (this.getParticipantId() === this.state.players.player1.id)
          ? this.state.players.player2.id
          : this.state.players.player1.id;

        if (actionData.participantId === oppId) {
          this.state.opponentChoiceLocked = true;
          this.render();
        }
      }
    } else if (actionData.type === 'PENALTY_KICK_RESOLVED' || actionData.type === 'PENALTY_MATCH_FINISHED') {
      if (actionData.snapshot) {
        this.state = actionData.snapshot;
        if (actionData.resolvedKick && actionData.resolvedKick.kickNumber !== this.lastAnimatedKickNumber) {
          this.triggerResolutionAnimation(actionData.resolvedKick);
        } else {
          this.render();
        }
      }
    } else if (actionData.type === 'PENALTY_REMATCH_STARTED') {
      if (actionData.snapshot) {
        this.state = actionData.snapshot;
        this.matchId = this.state.matchId;
        this.selectedZone = null;
        this.isLocking = false;
        this.isAnimating = false;
        this.render();
        this.startCountdown();
      }
    } else if (actionData.type === 'PENALTY_CHAT_MESSAGE') {
      if (actionData.message) {
        this.showToast(`${actionData.message.senderName}: "${actionData.message.message}"`);
      }
    }
  }

  close() {
    for (const timer of this.animationTimers || []) clearTimeout(timer);
    this.animationTimers = [];

    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    this.isLocking = false;
    this.isAnimating = false;
    this.selectedZone = null;
    const modal = document.getElementById('game-modal');
    if (modal) {
      modal.classList.remove('active');
      modal.classList.remove('has-custom-header');
    }
    if (typeof document !== 'undefined') {
      if (document.body?.classList?.remove) {
        document.body.classList.remove('in-game-modal');
      }
      if (document.documentElement?.classList?.remove) {
        document.documentElement.classList.remove('in-game-modal');
      }
      const bottomNav = document.querySelector('.bottom-nav');
      if (bottomNav?.style?.removeProperty) bottomNav.style.removeProperty('display');
      const desktopNav = document.querySelector('.desktop-nav');
      if (desktopNav?.style?.removeProperty) desktopNav.style.removeProperty('display');
      const appHeader = document.querySelector('.app-header');
      if (appHeader?.style?.removeProperty) appHeader.style.removeProperty('display');
    }
  }

  escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
