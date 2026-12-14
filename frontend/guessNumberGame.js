import { sounds } from './audio.js';
import { ICONS } from './icons.js';
import { UI_COPY, calculateRemainingRange, evaluateGuess } from './guessNumberEngine.js';

export class GuessNumberGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = gameManager.container;
    this.gnRoomId = null;
    this.snapshot = null;
    this.pollInterval = null;
    this.lastFeedback = null;
    this.localSecretSelection = 50;
    this.localGuessInput = '';
    this.quickChatChips = [
      "Warmer!",
      "Freezing cold",
      "How did you miss that?",
      "So close, my love!",
      "Think about our anniversary date!",
      "You'll never guess this one"
    ];

    this.isSoloMode = false;
    this.soloBotSecret = null;
    this.soloBotGuesses = [];
    this.soloUserSecret = null;
    this.soloUserGuesses = [];
    this.soloTurn = 'user';
    this.soloWinner = null;
    this.soloBotMin = 1;
    this.soloBotMax = 100;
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

  getSavedState(field) {
    try {
      const raw = localStorage.getItem('rasmalai_app_state') || localStorage.getItem('kulfi_app_state');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.room && parsed.room[field]) return parsed.room[field];
      }
    } catch (e) {}
    return '';
  }

  get myDisplayName() {
    return this.app?.state?.user?.displayName || this.app?.state?.room?.displayName || 'You';
  }

  get partnerDisplayName() {
    return this.app?.state?.partner?.displayName || this.app?.state?.partner?.name || 'Your Partner';
  }

  async start() {
    this.lastFeedback = null;
    this.localGuessInput = '';
    this.isSoloMode = false;

    this.container.innerHTML = `
      <div class="gn-loading-state">
        <div class="gn-heart-spinner">${ICONS.envelope}</div>
        <h3>Loading Guess My Number</h3>
        <p>Connecting to your romantic number vault...</p>
      </div>
    `;

    this.gm.realtimeHandler = (actionData) => this.handleIncomingWsEvent(actionData);

    if (!this.coupleRoomId || this.gm.syncRole == null && !this.app.isAuthorized()) {
      this.initSoloPractice();
      return;
    }

    try {
      await this.initOrFetchRoom();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_number') return;
      this.startPolling();
    } catch (err) {
      if (this.gm.isSynchronized || this.gm.syncSessionId) {
        this.gm.showConnectionFailure(() => this.start());
        return;
      }
      this.initSoloPractice();
    }
  }

  async initOrFetchRoom() {
    const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/guess-number/rooms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`,
        'X-Session-Token': this.token
      },
      body: JSON.stringify({ coupleRoomId: this.coupleRoomId })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Failed to initialize guess number room');
    }

    this.snapshot = await res.json();
    this.gnRoomId = this.snapshot.roomId;
    this.renderCurrentState();
  }

  async refreshSnapshot() {
    if (!this.gnRoomId || this.isSoloMode) return;
    try {
      const res = await fetch(`/api/games/guess-number/rooms/${this.gnRoomId}`, {
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        }
      });
      if (res.ok) {
        const fresh = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_number') return;
        const prevStatus = this.snapshot?.currentRound?.status;
        const prevTurn = this.snapshot?.currentRound?.currentTurnParticipantId;
        const prevGuessesLen = this.snapshot?.allGuesses?.length || 0;
        const newStatus = fresh?.currentRound?.status;
        const newTurn = fresh?.currentRound?.currentTurnParticipantId;
        const newGuessesLen = fresh?.allGuesses?.length || 0;

        this.snapshot = fresh;

        if (prevStatus !== newStatus || prevTurn !== newTurn || prevGuessesLen !== newGuessesLen) {
          this.renderCurrentState();
        }
      }
    } catch (err) {
      console.warn('Snapshot refresh failed:', err);
    }
  }

  startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => this.refreshSnapshot(), 2000);
  }

  stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  close() {
    this.stopPolling();
    this.gm.realtimeHandler = null;
  }

  handleIncomingWsEvent(actionData) {
    if (!actionData) return;
    const type = actionData.type || actionData.action;

    switch (type) {
      case 'GUESS_NUMBER_ROOM_STATE':
      case 'GUESS_NUMBER_SECRET_LOCKED':
      case 'GUESS_NUMBER_ROUND_STARTED':
      case 'GUESS_NUMBER_REMATCH_STARTED':
        sounds.playPop();
        this.refreshSnapshot();
        break;

      case 'GUESS_NUMBER_RESULT':
        sounds.playPop();
        if (actionData.clue === 'CORRECT') {
          sounds.playWin?.() || sounds.playSuccess?.();
        } else if (actionData.clue === 'HIGHER') {
          sounds.playSelect?.();
        } else {
          sounds.playSelect?.();
        }

        if (actionData.guesserId === this.myParticipantId) {
          this.lastFeedback = {
            type: actionData.clue.toLowerCase(),
            message: actionData.message,
            isClose: actionData.isClose
          };
        }
        this.refreshSnapshot();
        break;

      case 'GUESS_NUMBER_ROUND_COMPLETED':
        sounds.playWin?.() || sounds.playSuccess?.();
        this.refreshSnapshot();
        break;

      case 'GUESS_NUMBER_CHAT_MESSAGE':
        sounds.playMessage?.() || sounds.playPop();
        this.refreshSnapshot();
        break;
    }
  }

  renderCurrentState() {
    if (this.isSoloMode) {
      this.renderSoloState();
      return;
    }

    if (!this.snapshot) return;

    const round = this.snapshot.currentRound;
    const status = round ? round.status : this.snapshot.status;

    if (!this.snapshot.guest && this.snapshot.myRole === 'host') {
      this.renderWaitingForPartnerScreen();
      return;
    }

    if (status === 'selecting') {
      this.renderSecretSelectionScreen();
    } else if (status === 'playing') {
      this.renderGameplayScreen();
    } else if (status === 'completed') {
      this.renderVictoryScreen();
    } else {
      this.renderSecretSelectionScreen();
    }
  }

  renderWaitingForPartnerScreen() {
    const inviteUrl = window.location.origin + window.location.pathname + '?join=' + encodeURIComponent(this.coupleRoomId);

    this.container.innerHTML = `
      <div class="gn-screen gn-waiting-partner-screen">
        <div class="gn-badge-pill">Two Hearts • One Secret Number</div>
        <h2 class="gn-screen-title">Guess My Number</h2>
        <p class="gn-screen-subtitle">${UI_COPY.DESCRIPTION}</p>

        <div class="gn-invite-card">
          <div class="gn-invite-icon">${ICONS.envelope}</div>
          <h4>Invite Your Favorite Person</h4>
          <p>Share this private invite link to unlock the game together!</p>
          <div class="gn-invite-input-row">
            <input type="text" class="gn-input" value="${inviteUrl}" readonly id="gn-invite-url" />
            <button class="btn btn-primary" id="gn-copy-invite-btn">Copy Link ${ICONS.link}</button>
          </div>
          <div class="gn-copy-hint" id="gn-copy-hint" style="display:none;">Link copied with love!</div>
        </div>

        <div class="gn-actions-row">
          <button class="btn btn-secondary" id="gn-solo-switch-btn">Practice Solo with AI Partner ${ICONS.bot}</button>
        </div>
      </div>
    `;

    document.getElementById('gn-copy-invite-btn')?.addEventListener('click', () => {
      const input = document.getElementById('gn-invite-url');
      if (input) {
        input.select();
        navigator.clipboard.writeText(input.value);
        const hint = document.getElementById('gn-copy-hint');
        if (hint) {
          hint.style.display = 'block';
          setTimeout(() => { hint.style.display = 'none'; }, 3000);
        }
      }
    });

    document.getElementById('gn-solo-switch-btn')?.addEventListener('click', () => {
      this.initSoloPractice();
    });
  }

  renderSecretSelectionScreen() {
    const isLocked = this.snapshot.myLocked;
    const partnerLocked = this.snapshot.partnerLocked;
    const mySecret = this.snapshot.mySecret;

    let partnerStatusHtml = partnerLocked
      ? `<span class="gn-status-badge gn-status-ready">Ready & Waiting ${ICONS.heart}</span>`
      : `<span class="gn-status-badge gn-status-waiting">Picking a number... ${ICONS.clock}</span>`;

    if (isLocked) {
      this.container.innerHTML = `
        <div class="gn-screen gn-locked-screen">
          <div class="gn-badge-pill">Secret Vault ${ICONS.lock}</div>
          <h2 class="gn-screen-title">Your Secret is Locked!</h2>
          <p class="gn-screen-subtitle">${UI_COPY.WAITING_SECRET}</p>

          <div class="gn-secret-display-card">
            <div class="gn-lock-icon">${ICONS.lock}</div>
            <div class="gn-secret-num-badge">${mySecret}</div>
            <p class="gn-secret-sub">Shhh, keep it private! Your partner will try to guess this number.</p>
          </div>

          <div class="gn-partner-progress-card">
            <div class="gn-partner-avatar-row">
              <div class="gn-avatar">${ICONS.heart}</div>
              <div class="gn-partner-info">
                <h4>${this.escape(this.partnerDisplayName)}</h4>
                <p>${partnerStatusHtml}</p>
              </div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    this.container.innerHTML = `
      <div class="gn-screen gn-select-screen">
        <div class="gn-badge-pill">Step 1 • Pick Your Secret</div>
        <h2 class="gn-screen-title">${UI_COPY.SECRET_SELECTION}</h2>
        <p class="gn-screen-subtitle">Choose a whole number between <strong>1 and 100</strong>. Your partner has to guess it!</p>

        <div class="gn-number-selector-card">
          <div class="gn-selected-number-display" id="gn-number-val">${this.localSecretSelection}</div>

          <input type="range" class="gn-slider" id="gn-secret-slider" min="1" max="100" value="${this.localSecretSelection}" />

          <div class="gn-stepper-row">
            <button class="btn btn-secondary btn-sm" id="gn-step-sub10">-10</button>
            <button class="btn btn-secondary btn-sm" id="gn-step-sub1">-1</button>
            <button class="btn btn-secondary btn-sm" id="gn-step-lucky">Lucky Pick ${ICONS.dice}</button>
            <button class="btn btn-secondary btn-sm" id="gn-step-add1">+1</button>
            <button class="btn btn-secondary btn-sm" id="gn-step-add10">+10</button>
          </div>
        </div>

        <div class="gn-partner-ready-notice">
          <span>Partner status: </span> ${partnerStatusHtml}
        </div>

        <button class="btn btn-primary btn-lg gn-lock-btn" id="gn-lock-secret-btn">
          ${UI_COPY.LOCK_SECRET}
        </button>
      </div>
    `;

    const slider = document.getElementById('gn-secret-slider');
    const display = document.getElementById('gn-number-val');

    const updateVal = (val) => {
      let num = parseInt(val, 10);
      if (isNaN(num)) num = 50;
      num = Math.max(1, Math.min(100, num));
      this.localSecretSelection = num;
      if (slider) slider.value = num;
      if (display) display.textContent = num;
    };

    slider?.addEventListener('input', (e) => updateVal(e.target.value));

    document.getElementById('gn-step-sub10')?.addEventListener('click', () => updateVal(this.localSecretSelection - 10));
    document.getElementById('gn-step-sub1')?.addEventListener('click', () => updateVal(this.localSecretSelection - 1));
    document.getElementById('gn-step-add1')?.addEventListener('click', () => updateVal(this.localSecretSelection + 1));
    document.getElementById('gn-step-add10')?.addEventListener('click', () => updateVal(this.localSecretSelection + 10));
    document.getElementById('gn-step-lucky')?.addEventListener('click', () => {
      sounds.playPop();
      updateVal(Math.floor(Math.random() * 100) + 1);
    });

    document.getElementById('gn-lock-secret-btn')?.addEventListener('click', () => {
      sounds.playSuccess?.() || sounds.playPop();
      this.lockSecretNumber(this.localSecretSelection);
    });
  }

  async lockSecretNumber(secretNum) {
    try {
      const res = await fetch(`/api/games/guess-number/rooms/${this.gnRoomId}/secret`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({ secret: secretNum })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.message || 'Failed to lock secret');
        return;
      }

      const result = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_number') return;
      this.snapshot = result.snapshot;
      this.renderCurrentState();
    } catch (err) {
      alert('Network error while locking secret number');
    }
  }

  renderGameplayScreen() {
    const round = this.snapshot.currentRound;
    const isMyTurn = round.isMyTurn;
    const remaining = this.snapshot.myRemainingRange || { min: 1, max: 100, count: 100 };
    const myGuesses = this.snapshot.myGuesses || [];
    const partnerGuesses = this.snapshot.partnerGuesses || [];
    const lastGuess = myGuesses[myGuesses.length - 1];

    let feedbackHtml = '';
    if (this.lastFeedback) {
      const fbClass = this.lastFeedback.type;
      const icon = fbClass === 'higher' ? ICONS.arrowUp : (fbClass === 'lower' ? ICONS.arrowDown : (fbClass === 'correct' ? ICONS.heart : ICONS.warning));
      feedbackHtml = `
        <div class="gn-feedback-banner gn-fb-${fbClass}">
          <span class="gn-fb-icon">${icon}</span>
          <span class="gn-fb-text">${this.escape(this.lastFeedback.message)}</span>
        </div>
      `;
    }

    this.container.innerHTML = `
      <div class="gn-screen gn-gameplay-screen">
        
        <div class="gn-turn-header ${isMyTurn ? 'gn-my-turn' : 'gn-partner-turn'}">
          <div class="gn-turn-avatar">${isMyTurn ? ICONS.heart : ICONS.clock}</div>
          <div class="gn-turn-text">
            <h3>${isMyTurn ? UI_COPY.YOUR_TURN : UI_COPY.OPPONENT_TURN}</h3>
            <p>${isMyTurn ? "Take your best guess at your partner's number!" : `${this.escape(this.partnerDisplayName)} is guessing your number...`}</p>
          </div>
        </div>

        ${feedbackHtml}

        
        <div class="gn-range-card">
          <div class="gn-range-labels">
            <span>Range: <strong>1</strong></span>
            <span class="gn-range-highlight">Narrowed to: <strong>${remaining.min} – ${remaining.max}</strong> (${remaining.count} left)</span>
            <span><strong>100</strong></span>
          </div>
          <div class="gn-range-bar-track">
            <div class="gn-range-bar-fill" style="left: ${remaining.min}%; width: ${Math.max(2, remaining.max - remaining.min)}%;"></div>
          </div>
        </div>

        
        <div class="gn-input-card ${isMyTurn ? 'active' : 'disabled'}">
          <div class="gn-input-row">
            <input type="number"
                   id="gn-guess-input"
                   class="gn-guess-field"
                   min="1"
                   max="100"
                   placeholder="1 - 100"
                   value="${this.localGuessInput}"
                   ${isMyTurn ? '' : 'disabled'} />
            <button class="btn btn-primary gn-submit-guess-btn" id="gn-submit-guess-btn" ${isMyTurn ? '' : 'disabled'}>
              Make a guess
            </button>
          </div>

          
          <div class="gn-keypad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'Clear', 0, 'Enter'].map(k => `
              <button class="gn-key ${typeof k === 'number' ? 'gn-num-key' : 'gn-action-key'}"
                      data-key="${k}"
                      ${isMyTurn ? '' : 'disabled'}>${k}</button>
            `).join('')}
          </div>
        </div>

        
        <div class="gn-chat-section">
          <div class="gn-chat-chips">
            ${this.quickChatChips.map(c => `
              <button class="gn-chip-btn" data-msg="${c}">${c}</button>
            `).join('')}
          </div>
        </div>

        
        <div class="gn-history-grid">
          <div class="gn-history-col">
            <h4>Your Guesses (${myGuesses.length})</h4>
            <div class="gn-history-list">
              ${myGuesses.length === 0 ? `<p class="gn-empty-history">No guesses yet</p>` : ''}
              ${myGuesses.slice().reverse().map(g => `
                <div class="gn-guess-chip ${g.clue.toLowerCase()}">
                  <span class="gn-chip-num">${g.guess}</span>
                  <span class="gn-chip-clue">${g.clue === 'HIGHER' ? `${ICONS.arrowUp} Higher` : (g.clue === 'LOWER' ? `${ICONS.arrowDown} Lower` : `${ICONS.heart} Found!`)}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="gn-history-col">
            <h4>${this.escape(this.partnerDisplayName)}'s Guesses (${partnerGuesses.length})</h4>
            <div class="gn-history-list">
              ${partnerGuesses.length === 0 ? `<p class="gn-empty-history">Waiting for guesses...</p>` : ''}
              ${partnerGuesses.slice().reverse().map(g => `
                <div class="gn-guess-chip ${g.clue.toLowerCase()}">
                  <span class="gn-chip-num">${g.guess}</span>
                  <span class="gn-chip-clue">${g.clue === 'HIGHER' ? `${ICONS.arrowUp} Higher` : (g.clue === 'LOWER' ? `${ICONS.arrowDown} Lower` : `${ICONS.heart} Found!`)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const input = document.getElementById('gn-guess-input');

    input?.addEventListener('input', (e) => {
      this.localGuessInput = e.target.value;
    });

    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this.submitGuess(input.value);
      }
    });

    document.getElementById('gn-submit-guess-btn')?.addEventListener('click', () => {
      this.submitGuess(input?.value);
    });

    this.container.querySelectorAll('.gn-key').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-key');
        if (key === 'Clear') {
          this.localGuessInput = '';
          if (input) input.value = '';
        } else if (key === 'Enter') {
          this.submitGuess(this.localGuessInput);
        } else {
          if (this.localGuessInput.length < 3) {
            this.localGuessInput += key;
            if (input) input.value = this.localGuessInput;
          }
        }
      });
    });

    this.container.querySelectorAll('.gn-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const msg = btn.getAttribute('data-msg');
        this.sendInGameChat(msg);
      });
    });
  }

  async submitGuess(guessVal) {
    const num = parseInt(guessVal, 10);
    if (isNaN(num) || num < 1 || num > 100) {
      sounds.playPop();
      this.lastFeedback = { type: 'error', message: 'Pick a number between 1 and 100, cutie!' };
      this.renderGameplayScreen();
      return;
    }

    const myGuesses = this.snapshot?.myGuesses || [];
    if (myGuesses.some(g => g.guess === num)) {
      sounds.playPop();
      this.lastFeedback = { type: 'error', message: 'You already guessed that number, silly!' };
      this.renderGameplayScreen();
      return;
    }

    try {
      const res = await fetch(`/api/games/guess-number/rooms/${this.gnRoomId}/guess`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({
          guess: num,
          requestId: 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5)
        })
      });

      this.localGuessInput = '';

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        this.lastFeedback = { type: 'error', message: err.message || 'Guess failed' };
        this.renderGameplayScreen();
        return;
      }

      const result = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_number') return;
      this.lastFeedback = {
        type: result.clue.toLowerCase(),
        message: result.message,
        isClose: result.isClose
      };
      this.snapshot = result.snapshot;
      this.renderCurrentState();
    } catch (err) {
      this.lastFeedback = { type: 'error', message: 'Network error submitting guess' };
      this.renderGameplayScreen();
    }
  }

  async sendInGameChat(msg) {
    try {
      sounds.playPop();
      await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/guess-number/rooms/${this.gnRoomId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({ message: msg, clientMessageId: crypto.randomUUID() })
      });
      if (this.app?.showToastNotification) {
        this.app.showToastNotification({ icon: ICONS.envelope, title: 'Sent Clue', body: msg });
      }
    } catch (e) {
      console.warn('Chat send error:', e);
    }
  }

  renderVictoryScreen() {
    const round = this.snapshot.currentRound;
    const isWinner = (round.winnerParticipantId === this.myParticipantId);
    const winnerName = isWinner ? this.myDisplayName : this.partnerDisplayName;
    const revealed = this.snapshot.revealedSecrets || {};
    const myGuessesCount = this.snapshot.myGuesses?.length || 0;
    const partnerGuessesCount = this.snapshot.partnerGuesses?.length || 0;

    this.container.innerHTML = `
      <div class="gn-screen gn-victory-screen">
        <div class="gn-confetti-hearts">${ICONS.sparkles} ${ICONS.heart} ${ICONS.sparkles}</div>
        <div class="gn-victory-icon">${isWinner ? ICONS.trophy : ICONS.heart}</div>
        <h2 class="gn-screen-title">${isWinner ? UI_COPY.WIN : UI_COPY.LOSE}</h2>
        <p class="gn-screen-subtitle">
          ${isWinner ? `You found ${this.escape(this.partnerDisplayName)}'s secret number in ${myGuessesCount} attempts!` : `${this.escape(winnerName)} guessed your secret number first in ${partnerGuessesCount} attempts!`}
        </p>

        <div class="gn-reveal-grid">
          <div class="gn-reveal-card">
            <h4>${this.escape(this.myDisplayName)}'s Secret</h4>
            <div class="gn-reveal-number">${revealed.hostSecret !== undefined && this.snapshot.myRole === 'host' ? revealed.hostSecret : revealed.guestSecret}</div>
            <p>Guessed in ${partnerGuessesCount} attempts</p>
          </div>

          <div class="gn-reveal-card">
            <h4>${this.escape(this.partnerDisplayName)}'s Secret</h4>
            <div class="gn-reveal-number">${revealed.hostSecret !== undefined && this.snapshot.myRole === 'host' ? revealed.guestSecret : revealed.hostSecret}</div>
            <p>Guessed in ${myGuessesCount} attempts</p>
          </div>
        </div>

        <div class="gn-actions-row">
          <button class="btn btn-primary btn-lg" id="gn-rematch-btn">${UI_COPY.REMATCH}</button>
          <button class="btn btn-secondary" id="gn-exit-btn">Back to Games ${ICONS.home}</button>
        </div>
      </div>
    `;

    document.getElementById('gn-rematch-btn')?.addEventListener('click', async () => {
      sounds.playPop();
      try {
        const res = await fetch(`/api/games/guess-number/rooms/${this.gnRoomId}/rematch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`,
            'X-Session-Token': this.token
          }
        });
        if (res.ok) {
          const result = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_number') return;
          this.snapshot = result.snapshot;
          this.lastFeedback = null;
          this.renderCurrentState();
        }
      } catch (e) {
        alert('Could not start rematch');
      }
    });

    document.getElementById('gn-exit-btn')?.addEventListener('click', () => {
      if (window.rasmalaiGoHome) window.rasmalaiGoHome();
      else if (this.gm?.closeAndGoHome) this.gm.closeAndGoHome();
      else this.gm.close();
    });
  }

  initSoloPractice() {
    this.isSoloMode = true;
    this.soloBotSecret = Math.floor(Math.random() * 100) + 1;
    this.soloUserSecret = null;
    this.soloUserGuesses = [];
    this.soloBotGuesses = [];
    this.soloTurn = 'user';
    this.soloWinner = null;
    this.soloBotMin = 1;
    this.soloBotMax = 100;
    this.renderSoloSelectScreen();
  }

  renderSoloState() {
    if (!this.soloUserSecret) {
      this.renderSoloSelectScreen();
    } else if (this.soloWinner) {
      this.renderSoloVictoryScreen();
    } else {
      this.renderSoloGameplayScreen();
    }
  }

  renderSoloSelectScreen() {
    this.container.innerHTML = `
      <div class="gn-screen gn-select-screen">
        <div class="gn-badge-pill">Solo Practice Mode ${ICONS.bot}</div>
        <h2 class="gn-screen-title">${UI_COPY.SECRET_SELECTION}</h2>
        <p class="gn-screen-subtitle">Choose a secret number (1–100) for your AI Sweetheart partner to guess!</p>

        <div class="gn-number-selector-card">
          <div class="gn-selected-number-display" id="gn-solo-num-val">${this.localSecretSelection}</div>
          <input type="range" class="gn-slider" id="gn-solo-slider" min="1" max="100" value="${this.localSecretSelection}" />
          <div class="gn-stepper-row">
            <button class="btn btn-secondary btn-sm" id="gn-solo-sub10">-10</button>
            <button class="btn btn-secondary btn-sm" id="gn-solo-sub1">-1</button>
            <button class="btn btn-secondary btn-sm" id="gn-solo-lucky">Lucky Pick ${ICONS.dice}</button>
            <button class="btn btn-secondary btn-sm" id="gn-solo-add1">+1</button>
            <button class="btn btn-secondary btn-sm" id="gn-solo-add10">+10</button>
          </div>
        </div>

        <button class="btn btn-primary btn-lg gn-lock-btn" id="gn-solo-lock-btn">
          ${UI_COPY.LOCK_SECRET}
        </button>
      </div>
    `;

    const slider = document.getElementById('gn-solo-slider');
    const display = document.getElementById('gn-solo-num-val');

    const updateVal = (val) => {
      let num = parseInt(val, 10);
      if (isNaN(num)) num = 50;
      num = Math.max(1, Math.min(100, num));
      this.localSecretSelection = num;
      if (slider) slider.value = num;
      if (display) display.textContent = num;
    };

    slider?.addEventListener('input', (e) => updateVal(e.target.value));
    document.getElementById('gn-solo-sub10')?.addEventListener('click', () => updateVal(this.localSecretSelection - 10));
    document.getElementById('gn-solo-sub1')?.addEventListener('click', () => updateVal(this.localSecretSelection - 1));
    document.getElementById('gn-solo-add1')?.addEventListener('click', () => updateVal(this.localSecretSelection + 1));
    document.getElementById('gn-solo-add10')?.addEventListener('click', () => updateVal(this.localSecretSelection + 10));
    document.getElementById('gn-solo-lucky')?.addEventListener('click', () => updateVal(Math.floor(Math.random() * 100) + 1));

    document.getElementById('gn-solo-lock-btn')?.addEventListener('click', () => {
      sounds.playSuccess?.() || sounds.playPop();
      this.soloUserSecret = this.localSecretSelection;
      this.renderSoloGameplayScreen();
    });
  }

  renderSoloGameplayScreen() {
    const isMyTurn = (this.soloTurn === 'user');
    const remaining = calculateRemainingRange(this.soloUserGuesses);

    let feedbackHtml = '';
    if (this.lastFeedback) {
      const fbClass = this.lastFeedback.type;
      const icon = fbClass === 'higher' ? ICONS.arrowUp : (fbClass === 'lower' ? ICONS.arrowDown : (fbClass === 'correct' ? ICONS.heart : ICONS.warning));
      feedbackHtml = `
        <div class="gn-feedback-banner gn-fb-${fbClass}">
          <span class="gn-fb-icon">${icon}</span>
          <span class="gn-fb-text">${this.escape(this.lastFeedback.message)}</span>
        </div>
      `;
    }

    this.container.innerHTML = `
      <div class="gn-screen gn-gameplay-screen">
        <div class="gn-turn-header ${isMyTurn ? 'gn-my-turn' : 'gn-partner-turn'}">
          <div class="gn-turn-avatar">${isMyTurn ? ICONS.heart : ICONS.bot}</div>
          <div class="gn-turn-text">
            <h3>${isMyTurn ? UI_COPY.YOUR_TURN : "Sweetheart Bot is guessing..."}</h3>
            <p>${isMyTurn ? "Guess the bot's secret number (1–100)!" : "Wait a second while the bot calculates a guess..."}</p>
          </div>
        </div>

        ${feedbackHtml}

        <div class="gn-range-card">
          <div class="gn-range-labels">
            <span>Range: <strong>1</strong></span>
            <span class="gn-range-highlight">Narrowed to: <strong>${remaining.min} – ${remaining.max}</strong> (${remaining.count} left)</span>
            <span><strong>100</strong></span>
          </div>
          <div class="gn-range-bar-track">
            <div class="gn-range-bar-fill" style="left: ${remaining.min}%; width: ${Math.max(2, remaining.max - remaining.min)}%;"></div>
          </div>
        </div>

        <div class="gn-input-card ${isMyTurn ? 'active' : 'disabled'}">
          <div class="gn-input-row">
            <input type="number"
                   id="gn-solo-input"
                   class="gn-guess-field"
                   min="1"
                   max="100"
                   placeholder="1 - 100"
                   value="${this.localGuessInput}"
                   ${isMyTurn ? '' : 'disabled'} />
            <button class="btn btn-primary gn-submit-guess-btn" id="gn-solo-submit-btn" ${isMyTurn ? '' : 'disabled'}>
              Make a guess
            </button>
          </div>
        </div>

        <div class="gn-history-grid">
          <div class="gn-history-col">
            <h4>Your Guesses (${this.soloUserGuesses.length})</h4>
            <div class="gn-history-list">
              ${this.soloUserGuesses.length === 0 ? `<p class="gn-empty-history">No guesses yet</p>` : ''}
              ${this.soloUserGuesses.slice().reverse().map(g => `
                <div class="gn-guess-chip ${g.clue.toLowerCase()}">
                  <span class="gn-chip-num">${g.guess}</span>
                  <span class="gn-chip-clue">${g.clue === 'HIGHER' ? `${ICONS.arrowUp} Higher` : (g.clue === 'LOWER' ? `${ICONS.arrowDown} Lower` : `${ICONS.heart} Found!`)}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="gn-history-col">
            <h4>Sweetheart Bot's Guesses (${this.soloBotGuesses.length})</h4>
            <div class="gn-history-list">
              ${this.soloBotGuesses.length === 0 ? `<p class="gn-empty-history">Bot hasn't guessed yet</p>` : ''}
              ${this.soloBotGuesses.slice().reverse().map(g => `
                <div class="gn-guess-chip ${g.clue.toLowerCase()}">
                  <span class="gn-chip-num">${g.guess}</span>
                  <span class="gn-chip-clue">${g.clue === 'HIGHER' ? `${ICONS.arrowUp} Higher` : (g.clue === 'LOWER' ? `${ICONS.arrowDown} Lower` : `${ICONS.heart} Found!`)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const input = document.getElementById('gn-solo-input');
    input?.addEventListener('input', (e) => { this.localGuessInput = e.target.value; });
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.submitSoloUserGuess(input.value);
    });
    document.getElementById('gn-solo-submit-btn')?.addEventListener('click', () => {
      this.submitSoloUserGuess(input?.value);
    });

    if (!isMyTurn) {
      setTimeout(() => this.triggerSoloBotTurn(), 1200);
    }
  }

  submitSoloUserGuess(guessVal) {
    const num = parseInt(guessVal, 10);
    if (isNaN(num) || num < 1 || num > 100) {
      this.lastFeedback = { type: 'error', message: 'Pick a number between 1 and 100!' };
      this.renderSoloGameplayScreen();
      return;
    }
    if (this.soloUserGuesses.some(g => g.guess === num)) {
      this.lastFeedback = { type: 'error', message: 'You already guessed that number, silly!' };
      this.renderSoloGameplayScreen();
      return;
    }

    const evalResult = evaluateGuess(num, this.soloBotSecret);
    this.soloUserGuesses.push({ guess: num, clue: evalResult.clue });
    this.localGuessInput = '';

    if (evalResult.isCorrect) {
      sounds.playWin?.() || sounds.playSuccess?.();
      this.soloWinner = 'user';
      this.renderSoloVictoryScreen();
      return;
    }

    sounds.playPop();
    this.lastFeedback = {
      type: evalResult.clue.toLowerCase(),
      message: evalResult.message,
      isClose: evalResult.isClose
    };
    this.soloTurn = 'bot';
    this.renderSoloGameplayScreen();
  }

  triggerSoloBotTurn() {

    let botGuess = Math.floor((this.soloBotMin + this.soloBotMax) / 2);

    if (this.soloBotGuesses.some(g => g.guess === botGuess)) {
      botGuess = Math.min(100, Math.max(1, botGuess + 1));
    }

    const evalResult = evaluateGuess(botGuess, this.soloUserSecret);
    this.soloBotGuesses.push({ guess: botGuess, clue: evalResult.clue });

    if (evalResult.clue === 'HIGHER') {
      this.soloBotMin = Math.max(this.soloBotMin, botGuess + 1);
    } else if (evalResult.clue === 'LOWER') {
      this.soloBotMax = Math.min(this.soloBotMax, botGuess - 1);
    }

    if (evalResult.isCorrect) {
      sounds.playWin?.();
      this.soloWinner = 'bot';
      this.renderSoloVictoryScreen();
      return;
    }

    sounds.playPop();
    this.soloTurn = 'user';
    this.renderSoloGameplayScreen();
  }

  renderSoloVictoryScreen() {
    const isWinner = (this.soloWinner === 'user');
    this.container.innerHTML = `
      <div class="gn-screen gn-victory-screen">
        <div class="gn-confetti-hearts">${ICONS.sparkles} ${ICONS.heart} ${ICONS.sparkles}</div>
        <div class="gn-victory-icon">${isWinner ? ICONS.trophy : ICONS.bot}</div>
        <h2 class="gn-screen-title">${isWinner ? UI_COPY.WIN : "Sweetheart Bot got it first!"}</h2>
        <p class="gn-screen-subtitle">
          ${isWinner ? `You found the secret number in ${this.soloUserGuesses.length} attempts!` : `Sweetheart Bot found your secret in ${this.soloBotGuesses.length} attempts!`}
        </p>

        <div class="gn-reveal-grid">
          <div class="gn-reveal-card">
            <h4>Your Secret Number</h4>
            <div class="gn-reveal-number">${this.soloUserSecret}</div>
            <p>Bot attempts: ${this.soloBotGuesses.length}</p>
          </div>
          <div class="gn-reveal-card">
            <h4>Bot's Secret Number</h4>
            <div class="gn-reveal-number">${this.soloBotSecret}</div>
            <p>Your attempts: ${this.soloUserGuesses.length}</p>
          </div>
        </div>

        <div class="gn-actions-row">
          <button class="btn btn-primary btn-lg" id="gn-solo-replay-btn">${UI_COPY.REMATCH}</button>
          <button class="btn btn-secondary" id="gn-solo-exit-btn">Back to Games ${ICONS.home}</button>
        </div>
      </div>
    `;

    document.getElementById('gn-solo-replay-btn')?.addEventListener('click', () => {
      this.initSoloPractice();
    });
    document.getElementById('gn-solo-exit-btn')?.addEventListener('click', () => {
      if (window.rasmalaiGoHome) window.rasmalaiGoHome();
      else if (this.gm?.closeAndGoHome) this.gm.closeAndGoHome();
      else this.gm.close();
    });
  }

  escape(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
