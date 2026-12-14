import { sounds } from './audio.js';
import { ICONS } from './icons.js';
import { OBJECT_GUESS_CATALOG, getRandomDistinctPair } from './object_guess_catalog.js';
import { validateGuess } from './guessEngine.js';

export class ObjectGuessGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = gameManager.container;
    this.ogRoomId = null;
    this.snapshot = null;
    this.pollInterval = null;
    this.lastFeedback = null;
    this.quickClues = [
      "Is it sweet?",
      "Is it in the house?",
      "Can you wear it?",
      "Is it alive?",
      "Warmer!",
      "Freezing cold!",
      "Is it bigger than a toaster?",
      "Does it make noise?"
    ];

    this.isSoloMode = false;
    this.soloUserAssignment = null;
    this.soloBotAssignment = null;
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
    return this.app?.state?.user?.displayName || this.app?.state?.room?.displayName || 'Me';
  }

  get partnerDisplayName() {
    return this.app?.state?.partner?.displayName || this.app?.state?.partner?.name || 'Partner';
  }

  async start() {
    this.isSoloMode = false;
    this.lastFeedback = null;

    this.container.innerHTML = `
      <div class="og-loading-state">
        <div class="og-spinner">${ICONS.envelope}</div>
        <h3>Loading Guess My Object...</h3>
        <p>Connecting to your romantic mystery room...</p>
      </div>
    `;

    this.gm.realtimeHandler = (actionData) => this.handleIncomingWsEvent(actionData);

    if (!this.gm.isSynchronized && !this.gm.syncSessionId) {
      if (!this.app?.isAuthorized?.() || !this.coupleRoomId || !this.token) {
        this.initSoloPractice();
        return;
      }
    }

    try {
      await this.initOrFetchRoom();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_object') return;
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
    const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/object-guess/rooms', {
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
      throw new Error(errData.message || 'Failed to initialize object guess room');
    }

    this.snapshot = await res.json();
    this.ogRoomId = this.snapshot.roomId;
    this.renderCurrentState();
  }

  async refreshSnapshot() {
    if (!this.ogRoomId || this.isSoloMode) return;
    try {
      const res = await fetch(`/api/games/object-guess/rooms/${this.ogRoomId}`, {
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        }
      });
      if (res.ok) {
        const fresh = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_object') return;
        const prevStatus = this.snapshot?.currentRound?.status;
        const newStatus = fresh?.currentRound?.status;
        this.snapshot = fresh;

        if (prevStatus !== newStatus || prevStatus === 'active') {
          this.renderCurrentState();
        }
      }
    } catch (e) {

    }
  }

  startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => this.refreshSnapshot(), 2500);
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

  handleIncomingWsEvent(event) {
    if (!event) return;
    const type = event.type;

    if (type === 'OBJECT_GUESS_ROOM_STATE' || type === 'OBJECT_GUESS_READY_CHANGED' || type === 'OBJECT_GUESS_ROUND_STARTED' || type === 'OBJECT_GUESS_REMATCH_STARTED') {
      if (event.snapshot) {
        this.snapshot = event.snapshot;
      }
      if (type === 'OBJECT_GUESS_ROUND_STARTED') {
        sounds.playPop();
      }
      this.renderCurrentState();
    } else if (type === 'OBJECT_GUESS_CHAT_MESSAGE') {
      if (event.message && this.snapshot) {
        this.snapshot.messages = this.snapshot.messages || [];
        if (!this.snapshot.messages.some(m => m.id === event.message.id)) {
          this.snapshot.messages.push(event.message);
          this.appendChatMessage(event.message);
          sounds.playPop();
        }
      }
    } else if (type === 'OBJECT_GUESS_RESULT') {
      if (event.guesserId === this.myParticipantId) {
        this.lastFeedback = {
          type: event.isCorrect ? 'correct' : 'wrong',
          message: event.isCorrect ? 'YOU GOT IT!' : 'Nope, not that one! Try again'
        };
      } else {
        this.lastFeedback = {
          type: 'info',
          message: `${event.guesserName} guessed: ${event.isCorrect ? 'CORRECT!' : 'Incorrectly'}`
        };
      }
      this.updateFeedbackUi();
    } else if (type === 'OBJECT_GUESS_ROUND_COMPLETED') {
      sounds.playPop();
      this.refreshSnapshot();
    }
  }

  renderCurrentState() {
    if (!this.snapshot) return;

    const round = this.snapshot.currentRound;
    const roundStatus = round ? round.status : 'waiting_for_ready';

    if (roundStatus === 'completed') {
      this.renderVictoryScreen();
    } else if (roundStatus === 'active') {
      this.renderGameplayScreen();
    } else {
      this.renderWaitingScreen();
    }
  }

  renderWaitingScreen() {
    const round = this.snapshot.currentRound;
    const host = this.snapshot.host;
    const guest = this.snapshot.guest;

    const isHost = (this.snapshot.myRole === 'host');
    const myReady = isHost ? round?.hostReady : round?.guestReady;
    const partnerReady = isHost ? round?.guestReady : round?.hostReady;
    const partnerName = isHost ? (guest?.display_name || 'Partner') : (host?.display_name || 'Partner');
    const partnerJoined = !!guest;

    this.container.innerHTML = `
      <div class="og-screen og-waiting-screen">
        <div class="og-waiting-top">
          <div class="og-header-badge" style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
            <button type="button" class="og-nav-back-btn" id="og-waiting-home-btn" title="Back to Home" aria-label="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
              <svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor" style="width: 13px; height: 13px;"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
              <span>Home</span>
            </button>
            <span class="og-badge-pill">Round ${round?.roundNumber || 1} • Waiting Room</span>
            <button type="button" class="lh-exit-btn" id="og-waiting-cross-btn" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
              ${ICONS.cross}
            </button>
          </div>

          <div class="og-hero-intro">
            <div class="og-mystery-cards-duo">
              <div class="og-card-preview og-card-left">
                <div class="og-card-glow"></div>
                <span class="og-card-q">?</span>
                <span class="og-card-label">Your Secret</span>
              </div>
              <div class="og-heart-sparkle">${ICONS.sparkles}</div>
              <div class="og-card-preview og-card-right">
                <div class="og-card-glow"></div>
                <span class="og-card-q">?</span>
                <span class="og-card-label">Partner's</span>
              </div>
            </div>
            <h2 class="og-title">Guess My Object</h2>
            <p class="og-subtitle">You know each other… but can you guess what's hiding?</p>
          </div>

          
          <div class="og-quick-rules-strip">
            <div class="og-rule-chip"><span class="og-rule-chip-icon">${ICONS.lock}</span><span>Secret assigned to each</span></div>
            <div class="og-rule-chip"><span class="og-rule-chip-icon">${ICONS.chat}</span><span>Flirt & hint in chat</span></div>
            <div class="og-rule-chip"><span class="og-rule-chip-icon">${ICONS.trophy}</span><span>Tap when guessed!</span></div>
          </div>
        </div>

        
        <div class="og-players-card">
          <div class="og-player-slot is-me">
            <div class="og-player-avatar">${ICONS.heart}</div>
            <div class="og-player-meta">
              <span class="og-player-name">${this.escape(this.myDisplayName)} (You)</span>
              <span class="og-ready-pill ${myReady ? 'ready' : 'not-ready'}">
                ${myReady ? `Ready! ${ICONS.heart}` : 'Not Ready Yet'}
              </span>
            </div>
          </div>

          <div class="og-vs-divider">VS</div>

          <div class="og-player-slot is-partner">
            <div class="og-player-avatar">${partnerJoined ? ICONS.heart : ICONS.clock}</div>
            <div class="og-player-meta">
              <span class="og-player-name">${this.escape(partnerName)}</span>
              ${partnerJoined
                ? `<span class="og-ready-pill ${partnerReady ? 'ready' : 'not-ready'}">
                     ${partnerReady ? `Ready! ${ICONS.heart}` : 'Waiting for Ready...'}
                   </span>`
                : `<span class="og-ready-pill not-ready">Waiting for partner...</span>`
              }
            </div>
          </div>
        </div>

        
        <div class="og-waiting-actions">
          <button type="button" class="btn btn-primary og-btn-ready ${myReady ? 'is-ready' : ''}" id="og-btn-toggle-ready">
            ${myReady ? `I'm Ready! ${ICONS.heart} (Tap to unready)` : `Mark Ready to Play ${ICONS.heart}`}
          </button>

          ${!this.isSoloMode ? `
            <button type="button" class="btn btn-secondary og-btn-switch-solo" id="og-btn-switch-solo">
              Practice Solo with AI Partner ${ICONS.bot}
            </button>
          ` : ''}
        </div>
      </div>
    `;

    const readyBtn = document.getElementById('og-btn-toggle-ready');
    if (readyBtn) {
      readyBtn.addEventListener('click', async () => {
        sounds.playPop();
        if (this.isSoloMode) {

          this.snapshot.currentRound.hostReady = true;
          this.snapshot.currentRound.guestReady = true;
          this.snapshot.currentRound.status = 'active';
          this.renderCurrentState();
          return;
        }

        const newReady = !myReady;
        try {
          const res = await fetch(`/api/games/object-guess/rooms/${this.ogRoomId}/ready`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${this.token}`,
              'X-Session-Token': this.token
            },
            body: JSON.stringify({ isReady: newReady })
          });
          if (res.ok) {
            this.snapshot = await res.json();
            this.renderCurrentState();
          }
        } catch (err) {
          console.warn('Failed to toggle ready:', err);
        }
      });
    }

    const soloSwitchBtn = document.getElementById('og-btn-switch-solo');
    if (soloSwitchBtn) {
      soloSwitchBtn.addEventListener('click', () => {
        this.initSoloPractice();
      });
    }
  }

  renderGameplayScreen() {
    const myAssignment = this.snapshot.myAssignment;
    const messages = this.snapshot.messages || [];
    const guesses = this.snapshot.guesses || [];
    const isHost = (this.snapshot.myRole === 'host');
    const partnerName = isHost
      ? (this.snapshot.guest?.display_name || 'Partner')
      : (this.snapshot.host?.display_name || 'Partner');

    this.activeMobileTab = this.activeMobileTab || 'secret';

    this.container.innerHTML = `
      <div class="og-screen og-gameplay-screen ${this.activeMobileTab === 'chat' ? 'show-chat-tab' : 'show-secret-tab'}">
        
        <div class="og-mobile-tabs-bar" style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
          <button type="button" class="og-nav-back-btn" id="og-gameplay-home-btn" title="Back to Home" aria-label="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
            <svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor" style="width: 13px; height: 13px;"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
            <span>Home</span>
          </button>
          <div style="display: flex; gap: 6px; flex: 1;">
            <button type="button" class="og-mobile-tab-btn ${this.activeMobileTab === 'secret' ? 'active' : ''}" id="og-tab-btn-secret" style="flex: 1;">
              ${ICONS.lock} Secret & Winner
            </button>
            <button type="button" class="og-mobile-tab-btn ${this.activeMobileTab === 'chat' ? 'active' : ''}" id="og-tab-btn-chat" style="flex: 1;">
              ${ICONS.chat} Chat (${messages.length})
            </button>
          </div>
          <button type="button" class="lh-exit-btn" id="og-gameplay-cross-btn" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
              ${ICONS.cross}
            </button>
        </div>

        <div class="og-gameplay-layout">
          
          <div class="og-area-secret">
            <div class="og-secret-card">
              <div class="og-secret-card-inner">
                <div class="og-secret-badge">${ICONS.lock} YOUR SECRET OBJECT</div>
                <div class="og-secret-owner-pill">Assigned to: <span class="og-owner-highlight">YOU</span></div>

                <div class="og-secret-art-wrap">
                  ${myAssignment?.svg || `<div class="og-placeholder-art">${ICONS.gift}</div>`}
                </div>

                <div class="og-secret-name-badge">
                  <div class="og-obj-name">${this.escape(myAssignment?.name || 'Secret Object')}</div>
                  ${myAssignment?.category ? `<span class="og-obj-category">${this.escape(myAssignment.category.toUpperCase())}</span>` : ''}
                </div>

                <div class="og-secret-caption">Don't reveal it to ${this.escape(partnerName)}!</div>
                <div class="og-secret-subtext">
                  This is <strong>YOUR secret object</strong>. <strong>${this.escape(partnerName)}</strong> is trying to guess what this is!
                </div>
              </div>
            </div>

            
            <div class="og-area-winner-decision">
              <div class="og-winner-box">
                <div class="og-winner-box-header">
                  <span class="og-winner-box-badge">${ICONS.chat} Chat & Guess</span>
                  <div class="og-winner-box-title">Found the Secret in Chat?</div>
                  <p class="og-winner-box-desc">
                    Ask questions and tease in the chat! Once someone figures it out, tap below:
                  </p>
                </div>

                <div class="og-winner-btn-group">
                  <button type="button" class="btn btn-primary og-btn-partner-won" id="og-btn-partner-won">
                    ${ICONS.trophy} ${this.escape(partnerName)} Guessed Mine!
                  </button>
                  <button type="button" class="btn btn-secondary og-btn-i-won" id="og-btn-i-won">
                    ${ICONS.sparkles} I Guessed ${this.escape(partnerName)}'s!
                  </button>
                  <button type="button" class="btn btn-outline og-btn-reveal-all" id="og-btn-reveal-all">
                    ${ICONS.theatre} Reveal Both (Tie / Draw)
                  </button>
                </div>
              </div>
            </div>
          </div>

          
          <div class="og-area-chat">
            <div class="og-chat-card">
              <div class="og-chat-header">
                <div class="og-chat-title">
                  <span>${ICONS.chat} Couple Clues & Flirt Chat</span>
                  <span class="og-chat-partner">with ${this.escape(partnerName)}</span>
                </div>
              </div>

              
              <div class="og-quick-clues-row">
                ${this.quickClues.map(clue => `
                  <button type="button" class="og-quick-clue-btn" data-clue="${clue}">
                    ${clue}
                  </button>
                `).join('')}
              </div>

              <div class="og-chat-messages" id="og-chat-messages">
                ${messages.length === 0 ? `
                  <div class="og-chat-empty">
                    <span>${ICONS.envelope}</span>
                    <p>No clues exchanged yet. Send a hint or ask a question!</p>
                  </div>
                ` : messages.map(m => `
                  <div class="og-msg-row ${m.sender_participant_id === this.myParticipantId ? 'me' : 'them'}">
                    <div class="og-msg-bubble">
                      <div class="og-msg-sender">${this.escape(m.sender_name)}</div>
                      <div class="og-msg-text">${this.escape(m.body)}</div>
                    </div>
                  </div>
                `).join('')}
              </div>

              <form id="og-chat-form" class="og-chat-form" autocomplete="off">
                <input
                  type="text"
                  id="og-chat-input"
                  class="og-input og-chat-input"
                  placeholder="Ask a clue or tease them..."
                  aria-label="Ask a clue or tease them"
                  maxlength="150"
                  required
                />
                <button type="submit" class="btn btn-secondary og-btn-send-chat">
                  Send ${ICONS.rocket}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    `;

    this.scrollChatToBottom();

    const tabSecret = document.getElementById('og-tab-btn-secret');
    const tabChat = document.getElementById('og-tab-btn-chat');
    if (tabSecret) {
      tabSecret.addEventListener('click', () => {
        this.activeMobileTab = 'secret';
        sounds.playPop();
        const screen = this.container.querySelector('.og-gameplay-screen');
        if (screen) {
          screen.classList.add('show-secret-tab');
          screen.classList.remove('show-chat-tab');
        }
        tabSecret.classList.add('active');
        if (tabChat) tabChat.classList.remove('active');
      });
    }
    if (tabChat) {
      tabChat.addEventListener('click', () => {
        this.activeMobileTab = 'chat';
        sounds.playPop();
        const screen = this.container.querySelector('.og-gameplay-screen');
        if (screen) {
          screen.classList.add('show-chat-tab');
          screen.classList.remove('show-secret-tab');
        }
        tabChat.classList.add('active');
        if (tabSecret) tabSecret.classList.remove('active');
        this.scrollChatToBottom();
      });
    }

    const partnerWonBtn = document.getElementById('og-btn-partner-won');
    const iWonBtn = document.getElementById('og-btn-i-won');
    const revealAllBtn = document.getElementById('og-btn-reveal-all');

    const handleDeclareWinner = async (targetWinnerId) => {
      sounds.playPop();
      if (partnerWonBtn) partnerWonBtn.disabled = true;
      if (iWonBtn) iWonBtn.disabled = true;
      if (revealAllBtn) revealAllBtn.disabled = true;

      if (this.isSoloMode) {
        sounds.playWin?.() || sounds.playSuccess?.();
        this.snapshot.currentRound.status = 'completed';
        this.snapshot.currentRound.winnerParticipantId = (targetWinnerId === 'draw') ? null : targetWinnerId;
        this.renderVictoryScreen();
        return;
      }

      try {
        const res = await fetch(`/api/games/object-guess/rooms/${this.ogRoomId}/declare-winner`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`,
            'X-Session-Token': this.token
          },
          body: JSON.stringify({ winnerParticipantId: targetWinnerId })
        });
        if (res.ok) {
          const fresh = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'guess_my_object') return;
          this.snapshot = fresh.snapshot || fresh;
          this.renderCurrentState();
        }
      } catch (err) {
        console.warn('Failed to declare winner:', err);
      } finally {
        if (partnerWonBtn) partnerWonBtn.disabled = false;
        if (iWonBtn) iWonBtn.disabled = false;
        if (revealAllBtn) revealAllBtn.disabled = false;
      }
    };

    if (partnerWonBtn) {
      partnerWonBtn.addEventListener('click', () => {
        const isHost = (this.snapshot.myRole === 'host');
        const opponentId = isHost ? this.snapshot.guest?.id : this.snapshot.host?.id;
        handleDeclareWinner(opponentId || 'part_sweetheart_bot');
      });
    }

    if (iWonBtn) {
      iWonBtn.addEventListener('click', () => {
        handleDeclareWinner(this.myParticipantId);
      });
    }

    if (revealAllBtn) {
      revealAllBtn.addEventListener('click', () => {
        handleDeclareWinner('draw');
      });
    }

    const chatForm = document.getElementById('og-chat-form');
    const chatInput = document.getElementById('og-chat-input');
    if (chatForm) {
      chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const message = (chatInput.value || '').trim();
        if (!message) return;
        chatInput.value = '';

        if (this.isSoloMode) {
          sounds.playPop();
          this.appendChatMessage({
            sender_participant_id: this.myParticipantId,
            sender_name: this.myDisplayName,
            body: message
          });
          setTimeout(() => {
            const replies = [
              "Warmer!",
              "Freezing cold, baby!",
              "Keep guessing, cutie!",
              "You'll never guess what I'm hiding!"
            ];
            const pick = replies[Math.floor(Math.random() * replies.length)];
            this.appendChatMessage({
              sender_participant_id: 'part_sweetheart_bot',
              sender_name: 'Sweetheart Bot',
              body: pick
            });
          }, 800);
          return;
        }

        try {
          await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/object-guess/rooms/${this.ogRoomId}/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${this.token}`,
              'X-Session-Token': this.token
            },
            body: JSON.stringify({ message, clientMessageId: crypto.randomUUID() })
          });
        } catch (err) {
          console.warn('Chat error:', err);
        }
      });
    }

    document.querySelectorAll('.og-quick-clue-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (chatInput) {
          chatInput.value = btn.dataset.clue || '';
          chatInput.focus();
        }
      });
    });
  }

  updateFeedbackUi() {
    const box = document.getElementById('og-feedback-box');
    if (box && this.lastFeedback) {
      box.innerHTML = `
        <div class="og-feedback-item og-feedback-${this.lastFeedback.type} og-animate-pop">
          ${this.lastFeedback.message}
        </div>
      `;
    }
  }

  appendChatMessage(m) {
    const container = document.getElementById('og-chat-messages');
    if (!container) return;

    const empty = container.querySelector('.og-chat-empty');
    if (empty) empty.remove();

    const row = document.createElement('div');
    row.className = `og-msg-row ${m.sender_participant_id === this.myParticipantId ? 'me' : 'them'} og-animate-fade`;
    row.innerHTML = `
      <div class="og-msg-bubble">
        <div class="og-msg-sender">${this.escape(m.sender_name)}</div>
        <div class="og-msg-text">${this.escape(m.body)}</div>
      </div>
    `;
    container.appendChild(row);
    this.scrollChatToBottom();
  }

  scrollChatToBottom() {
    const container = document.getElementById('og-chat-messages');
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }

  renderVictoryScreen() {
    const round = this.snapshot.currentRound;
    const isWinner = (round?.winnerParticipantId === this.myParticipantId);
    const host = this.snapshot.host;
    const guest = this.snapshot.guest;
    const isHost = (this.snapshot.myRole === 'host');
    const partnerName = isHost ? (guest?.display_name || 'Partner') : (host?.display_name || 'Partner');

    const revealed = this.snapshot.revealedAssignments || {};
    const myObj = this.snapshot.myAssignment || revealed[this.myParticipantId] || this.soloUserAssignment;
    const opponentId = isHost ? guest?.id : host?.id;
    const oppObj = revealed[opponentId] || this.soloBotAssignment;

    const isPartnerWinner = round?.winnerParticipantId && (round?.winnerParticipantId !== this.myParticipantId);
    const isDraw = !round?.winnerParticipantId;

    let bannerIcon = ICONS.trophy;
    let bannerTitle = 'YOU KNOW YOUR PERSON TOO WELL!';
    let bannerSubtitle = `You correctly unmasked ${this.escape(partnerName)}'s secret object in chat!`;

    if (isPartnerWinner) {
      bannerIcon = ICONS.heart;
      bannerTitle = `${this.escape(partnerName)} guessed your secret! Rematch?`;
      bannerSubtitle = `${this.escape(partnerName)} uncovered your secret object in chat! Can you win the next round?`;
    } else if (isDraw) {
      bannerIcon = ICONS.theatre;
      bannerTitle = 'SECRET OBJECTS REVEALED!';
      bannerSubtitle = `You both uncovered each other's secrets in chat! Ready for another round?`;
    }

    this.container.innerHTML = `
      <div class="og-screen og-victory-screen">
        <div class="og-celebration-particles">
          <span>${ICONS.sparkles}</span><span>${ICONS.heart}</span><span>${ICONS.trophy}</span><span>${ICONS.sparkles}</span>
        </div>

        <div class="og-victory-banner">
          <div class="og-trophy-icon">${bannerIcon}</div>
          <h2 class="og-victory-title">${bannerTitle}</h2>
          <p class="og-victory-subtitle">${bannerSubtitle}</p>
        </div>

        
        <div class="og-reveal-grid">
          <div class="og-reveal-card ${isWinner ? 'winner-card' : ''}">
            <div class="og-reveal-badge">Your Object</div>
            <div class="og-reveal-svg">
              ${myObj?.svg || `<div class="og-placeholder-art">${ICONS.gift}</div>`}
            </div>
            <h3 class="og-reveal-name">${myObj?.name || 'Secret Object'}</h3>
            <span class="og-reveal-cat">${myObj?.category ? myObj.category.toUpperCase() : ''}</span>
          </div>

          <div class="og-reveal-card ${isPartnerWinner ? 'winner-card' : ''}">
            <div class="og-reveal-badge">${this.escape(partnerName)}'s Object</div>
            <div class="og-reveal-svg">
              ${oppObj?.svg || `<div class="og-placeholder-art">${ICONS.gift}</div>`}
            </div>
            <h3 class="og-reveal-name">${oppObj?.name || 'Secret Object'}</h3>
            <span class="og-reveal-cat">${oppObj?.category ? oppObj.category.toUpperCase() : ''}</span>
          </div>
        </div>

        <div class="og-victory-actions">
          <button class="btn btn-primary btn-large og-btn-rematch" id="og-btn-rematch">
            Play Again (Rematch) ${ICONS.refresh}
          </button>
          <button class="btn btn-secondary og-btn-exit" id="og-btn-exit" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
            Back to Home Hub ${ICONS.home}
          </button>
        </div>
      </div>
    `;

    const rematchBtn = document.getElementById('og-btn-rematch');
    if (rematchBtn) {
      rematchBtn.addEventListener('click', async () => {
        sounds.playPop();
        if (this.isSoloMode) {
          this.initSoloPractice();
          return;
        }

        rematchBtn.disabled = true;
        rematchBtn.textContent = 'Setting up next round...';
        try {
          const res = await fetch(`/api/games/object-guess/rooms/${this.ogRoomId}/rematch`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${this.token}`,
              'X-Session-Token': this.token
            }
          });
          if (res.ok) {
            this.snapshot = await res.json();
            this.lastFeedback = null;
            this.renderCurrentState();
          }
        } catch (e) {
          console.warn('Rematch error:', e);
        }
      });
    }

    const exitBtn = document.getElementById('og-btn-exit');
    if (exitBtn) {
      exitBtn.addEventListener('click', () => {
        sounds.playPop();
        if (window.rasmalaiGoHome) {
          window.rasmalaiGoHome();
        } else if (this.gm?.closeAndGoHome) {
          this.gm.closeAndGoHome();
        } else {
          this.gm.close();
        }
      });
    }
  }

  initSoloPractice() {
    this.isSoloMode = true;
    const pair = getRandomDistinctPair();
    this.soloUserAssignment = pair[0];
    this.soloBotAssignment = pair[1];

    this.snapshot = {
      roomId: 'ogroom_solo_practice',
      coupleRoomId: 'solo_space',
      status: 'active',
      myRole: 'host',
      myParticipantId: 'part_solo_user',
      host: { id: 'part_solo_user', display_name: this.myDisplayName || 'You' },
      guest: { id: 'part_sweetheart_bot', display_name: 'Sweetheart Bot' },
      myAssignment: this.soloUserAssignment,
      currentRound: {
        id: 'round_solo_1',
        roundNumber: 1,
        status: 'active',
        hostReady: true,
        guestReady: true
      },
      messages: [
        {
          id: 'msg_welcome',
          sender_participant_id: 'part_sweetheart_bot',
          sender_name: 'Sweetheart Bot',
          body: "Hey cutie! I've picked a secret object too! Let's see who can guess it first!"
        }
      ],
      guesses: []
    };

    this.renderCurrentState();
  }

  renderError(msg, details = '') {
    this.container.innerHTML = `
      <div class="og-error-state">
        <div class="og-error-icon">${ICONS.warning}</div>
        <h3>Unable to load game</h3>
        <p>${msg || 'Could not connect to couple game room.'}</p>
        <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 18px;">
          <button class="btn btn-primary" id="og-err-solo-btn">Practice Solo with AI Partner ${ICONS.bot}</button>
          <button class="btn btn-secondary" id="og-err-retry-btn">Try Again ${ICONS.refresh}</button>
          <button class="btn btn-outline" id="og-err-close-btn">Close</button>
        </div>
      </div>
    `;

    document.getElementById('og-err-solo-btn')?.addEventListener('click', () => {
      this.initSoloPractice();
    });

    document.getElementById('og-err-retry-btn')?.addEventListener('click', () => {
      this.start();
    });

    document.getElementById('og-err-close-btn')?.addEventListener('click', () => {
      this.gm.close();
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
