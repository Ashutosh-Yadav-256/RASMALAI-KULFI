import { ICONS } from './icons.js';
import { sounds } from './audio.js';
import {
  BOARD_CONSTANTS,
  TRACK_COORDINATES,
  HOME_STRETCH_COORDINATES,
  YARD_COORDINATES,
  getTokenCoordinates,
  getGlobalTrackTile,
  isSafeTile,
  getLegalMoves,
  calculateAiMove,
  rollDice
} from './ludoDuelEngine.js';

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class LudoDuelGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = null;
    this.matchId = null;
    this.matchState = null;
    this.isSolo = false;
    this.theme = 'sunset_picnic';
    this.isRolling = false;
    this.lastRollAnimation = null;
    this.soundEnabled = true;
    this.clientCommandCounter = 0;
    this.botTimeout = null;
  }

  start() {
    this.isSolo = false;
    this.initGameUI();
    this.loadOrCreateSession();
  }

  startSolo() {
    this.isSolo = true;
    this.initGameUI();
    this.createSoloSession();
  }

  close() {
    document.querySelectorAll('#ld-celebration-modal').forEach(el => el.remove());
    if (this.botTimeout) {
      clearTimeout(this.botTimeout);
      this.botTimeout = null;
    }
    this.matchState = null;
    this.matchId = null;
    if (this.container) {
      this.container.innerHTML = '';
    }
  }

  initGameUI() {
    this.container = document.getElementById('game-modal-body');
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="ld-game-wrapper theme-${this.theme}" id="ld-wrapper">
        
        <header class="ld-header">
          <div class="ld-header-left">
            <span class="ld-badge"><span class="ld-badge-icon">${ICONS.dice}</span> Ludo Duel</span>
            <span class="ld-mode-pill ${this.isSolo ? 'solo' : 'coop'}">
              ${this.isSolo ? `${ICONS.target} Solo Practice` : `${ICONS.heart} 2-Player Match`}
            </span>
          </div>

          <div class="ld-header-center" id="ld-turn-banner">
            <span class="ld-turn-text">Connecting to board...</span>
          </div>

          <div class="ld-header-right">
            <select class="ld-theme-select" id="ld-theme-select" aria-label="Board Theme">
              <option value="sunset_picnic" ${this.theme === 'sunset_picnic' ? 'selected' : ''}>Sunset Picnic</option>
              <option value="garden_date" ${this.theme === 'garden_date' ? 'selected' : ''}>Garden Date</option>
              <option value="cozy_evening" ${this.theme === 'cozy_evening' ? 'selected' : ''}>Cozy Evening</option>
            </select>
            <button class="ld-btn-icon" id="ld-btn-sound" title="Toggle Sound">
              ${this.soundEnabled ? ICONS.soundOn : ICONS.soundOff}
            </button>
            <button class="ld-btn-icon" id="ld-btn-resign" title="Resign Match">
              ${ICONS.flag}
            </button>
          </div>
        </header>

        
        <main class="ld-arena">
          
          <section class="ld-player-card ld-player-1" id="ld-card-p1">
            <div class="ld-player-avatar" id="ld-avatar-p1">${ICONS.heart}</div>
            <div class="ld-player-meta">
              <span class="ld-player-name" id="ld-name-p1">Player 1</span>
              <span class="ld-player-role">Coral · Heart</span>
            </div>
            <div class="ld-player-tokens-status" id="ld-tokens-p1">
              <span class="ld-token-chip" id="chip-p1-T1">T1: Yard</span>
              <span class="ld-token-chip" id="chip-p1-T2">T2: Yard</span>
            </div>
          </section>

          
          <section class="ld-board-stage">
            <div class="ld-board-container" id="ld-board-container">
              
              <svg class="ld-svg-board" id="ld-svg-board" viewBox="0 0 600 600" aria-label="Ludo Duel Board"></svg>
            </div>

            
            <div class="ld-controls-panel">
              <div class="ld-dice-box" id="ld-dice-box" title="Click to Roll Dice">
                <div class="ld-dice" id="ld-dice-cube">
                  <div class="ld-dice-face ld-dice-face-1" id="ld-dice-val">
                    <span class="ld-pip"></span>
                  </div>
                </div>
              </div>

              <div class="ld-action-buttons">
                <button class="ld-btn-roll" id="ld-btn-roll">
                  <span class="ld-btn-icon">${ICONS.dice}</span>
                  <span id="ld-roll-label">Roll Dice</span>
                </button>
              </div>

              <div class="ld-status-msg" id="ld-status-msg">
                Ready for a tiny race? Roll a 6 to bring a token onto the track!
              </div>
            </div>
          </section>

          
          <section class="ld-player-card ld-player-2" id="ld-card-p2">
            <div class="ld-player-avatar" id="ld-avatar-p2">${ICONS.star}</div>
            <div class="ld-player-meta">
              <span class="ld-player-name" id="ld-name-p2">Partner</span>
              <span class="ld-player-role">Blue · Star</span>
            </div>
            <div class="ld-player-tokens-status" id="ld-tokens-p2">
              <span class="ld-token-chip" id="chip-p2-T1">T1: Yard</span>
              <span class="ld-token-chip" id="chip-p2-T2">T2: Yard</span>
            </div>
          </section>
        </main>

        
        <footer class="ld-cheer-bar">
          <span class="ld-cheer-label">Send Cheer:</span>
          <button class="ld-cheer-chip" data-msg="Your turn, love!">Your turn, love!</button>
          <button class="ld-cheer-chip" data-msg="Nice roll!">Nice roll!</button>
          <button class="ld-cheer-chip" data-msg="Watch out for my token!">Watch out for my token!</button>
          <button class="ld-cheer-chip" data-msg="We are so close!">We are so close!</button>
          <button class="ld-cheer-chip" data-msg="We make the best team!">We make the best team!</button>
        </footer>

        
        <div class="ld-toast" id="ld-toast"></div>
      </div>
    `;

    this.bindEvents();
    this.renderSvgBoard();
  }

  bindEvents() {
    const themeSelect = document.getElementById('ld-theme-select');
    if (themeSelect) {
      themeSelect.onchange = (e) => {
        this.theme = e.target.value;
        const wrapper = document.getElementById('ld-wrapper');
        if (wrapper) {
          wrapper.className = `ld-game-wrapper theme-${this.theme}`;
        }
        this.renderSvgBoard();
      };
    }

    const soundBtn = document.getElementById('ld-btn-sound');
    if (soundBtn) {
      soundBtn.onclick = () => {
        this.soundEnabled = !this.soundEnabled;
        soundBtn.innerHTML = this.soundEnabled ? ICONS.soundOn : ICONS.soundOff;
      };
    }

    const rollBtn = document.getElementById('ld-btn-roll');
    const diceBox = document.getElementById('ld-dice-box');
    const doRoll = () => this.handleRollClick();

    if (rollBtn) rollBtn.onclick = doRoll;
    if (diceBox) diceBox.onclick = doRoll;

    const resignBtn = document.getElementById('ld-btn-resign');
    if (resignBtn) {
      resignBtn.onclick = () => this.promptResign();
    }

    const cheerChips = this.container.querySelectorAll('.ld-cheer-chip');
    cheerChips.forEach(chip => {
      chip.onclick = () => {
        const msg = chip.getAttribute('data-msg');
        this.sendChat(msg);
      };
    });

    this.keyHandler = (e) => {
      if (e.code === 'Space' && !e.target.matches('input, textarea, select')) {
        e.preventDefault();
        this.handleRollClick();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  renderSvgBoard() {
    const svg = document.getElementById('ld-svg-board');
    if (!svg) return;

    const size = 600;
    const cellSize = size / 15;

    let html = `
      <defs>
        
        <linearGradient id="grad-p1-yard" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="var(--ld-p1-bg-start, #ff758c)" />
          <stop offset="100%" stop-color="var(--ld-p1-bg-end, #ff7eb3)" />
        </linearGradient>
        <linearGradient id="grad-p2-yard" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="var(--ld-p2-bg-start, #4facfe)" />
          <stop offset="100%" stop-color="var(--ld-p2-bg-end, #00f2fe)" />
        </linearGradient>
        <linearGradient id="grad-p1-token" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ff4b72" />
          <stop offset="100%" stop-color="#e01e4a" />
        </linearGradient>
        <linearGradient id="grad-p2-token" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#00c6ff" />
          <stop offset="100%" stop-color="#0072ff" />
        </linearGradient>
        
        <filter id="ld-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity="0.35"/>
        </filter>
        <filter id="ld-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      
      <rect x="0" y="0" width="${size}" height="${size}" rx="20" class="ld-board-bg" />

      
      
      <g class="ld-yard ld-yard-p1">
        <rect x="0" y="0" width="${cellSize * 6}" height="${cellSize * 6}" rx="16" fill="url(#grad-p1-yard)" />
        <rect x="${cellSize * 0.8}" y="${cellSize * 0.8}" width="${cellSize * 4.4}" height="${cellSize * 4.4}" rx="12" class="ld-yard-inner" />
        <text x="${cellSize * 3}" y="${cellSize * 1.5}" text-anchor="middle" class="ld-yard-title">Coral Retreat</text>
        
        <circle cx="${cellSize * 2}" cy="${cellSize * 2.8}" r="${cellSize * 0.65}" class="ld-yard-base ld-yard-base-p1" />
        <circle cx="${cellSize * 4}" cy="${cellSize * 4}" r="${cellSize * 0.65}" class="ld-yard-base ld-yard-base-p1" />
      </g>

      
      <g class="ld-yard ld-yard-p2">
        <rect x="${cellSize * 9}" y="${cellSize * 9}" width="${cellSize * 6}" height="${cellSize * 6}" rx="16" fill="url(#grad-p2-yard)" />
        <rect x="${cellSize * 9.8}" y="${cellSize * 9.8}" width="${cellSize * 4.4}" height="${cellSize * 4.4}" rx="12" class="ld-yard-inner" />
        <text x="${cellSize * 12}" y="${cellSize * 10.5}" text-anchor="middle" class="ld-yard-title">Azure Haven</text>
        
        <circle cx="${cellSize * 11}" cy="${cellSize * 11}" r="${cellSize * 0.65}" class="ld-yard-base ld-yard-base-p2" />
        <circle cx="${cellSize * 13}" cy="${cellSize * 12.2}" r="${cellSize * 0.65}" class="ld-yard-base ld-yard-base-p2" />
      </g>

      
      <g class="ld-yard ld-yard-decor-top">
        <rect x="${cellSize * 9}" y="0" width="${cellSize * 6}" height="${cellSize * 6}" rx="16" class="ld-decor-yard" />
        <circle cx="${cellSize * 12}" cy="${cellSize * 3}" r="${cellSize * 2}" class="ld-decor-circle" />
        <polygon points="${cellSize*12},${cellSize*2.6} ${cellSize*12.2},${cellSize*3.1} ${cellSize*12.7},${cellSize*3.1} ${cellSize*12.3},${cellSize*3.4} ${cellSize*12.45},${cellSize*3.9} ${cellSize*12},${cellSize*3.6} ${cellSize*11.55},${cellSize*3.9} ${cellSize*11.7},${cellSize*3.4} ${cellSize*11.3},${cellSize*3.1} ${cellSize*11.8},${cellSize*3.1}" fill="currentColor" class="ld-decor-icon" />
      </g>

      <g class="ld-yard ld-yard-decor-bottom">
        <rect x="0" y="${cellSize * 9}" width="${cellSize * 6}" height="${cellSize * 6}" rx="16" class="ld-decor-yard" />
        <circle cx="${cellSize * 3}" cy="${cellSize * 12}" r="${cellSize * 2}" class="ld-decor-circle" />
        <circle cx="${cellSize * 3}" cy="${cellSize * 12}" r="${cellSize * 0.45}" fill="currentColor" class="ld-decor-icon" />
      </g>

      
      <g id="ld-track-tiles">
    `;

    TRACK_COORDINATES.forEach((coord, index) => {
      const x = coord.gx * cellSize;
      const y = coord.gy * cellSize;
      const isSafe = isSafeTile(index);
      const isP1Start = index === 0;
      const isP2Start = index === 26;

      let tileClass = 'ld-tile';
      if (isP1Start) tileClass += ' ld-tile-p1-start';
      else if (isP2Start) tileClass += ' ld-tile-p2-start';
      else if (isSafe) tileClass += ' ld-tile-safe';

      html += `
        <g class="${tileClass}" data-tile-index="${index}" transform="translate(${x}, ${y})">
          <rect width="${cellSize - 2}" height="${cellSize - 2}" rx="6" class="ld-tile-rect" />
          ${isP1Start ? `<text x="${cellSize/2 - 1}" y="${cellSize/2 + 5}" text-anchor="middle" class="ld-tile-icon p1-star">P1</text>` : ''}
          ${isP2Start ? `<text x="${cellSize/2 - 1}" y="${cellSize/2 + 5}" text-anchor="middle" class="ld-tile-icon p2-star">P2</text>` : ''}
          ${(!isP1Start && !isP2Start && isSafe) ? `<text x="${cellSize/2 - 1}" y="${cellSize/2 + 5}" text-anchor="middle" class="ld-tile-icon star">*</text>` : ''}
        </g>
      `;
    });

    HOME_STRETCH_COORDINATES.player1.slice(0, 5).forEach((coord, step) => {
      const x = coord.gx * cellSize;
      const y = coord.gy * cellSize;
      html += `
        <g class="ld-tile ld-tile-p1-home-stretch" transform="translate(${x}, ${y})">
          <rect width="${cellSize - 2}" height="${cellSize - 2}" rx="6" class="ld-home-stretch-rect p1" />
          <text x="${cellSize/2 - 1}" y="${cellSize/2 + 4}" text-anchor="middle" class="ld-step-num">${step + 1}</text>
        </g>
      `;
    });

    HOME_STRETCH_COORDINATES.player2.slice(0, 5).forEach((coord, step) => {
      const x = coord.gx * cellSize;
      const y = coord.gy * cellSize;
      html += `
        <g class="ld-tile ld-tile-p2-home-stretch" transform="translate(${x}, ${y})">
          <rect width="${cellSize - 2}" height="${cellSize - 2}" rx="6" class="ld-home-stretch-rect p2" />
          <text x="${cellSize/2 - 1}" y="${cellSize/2 + 4}" text-anchor="middle" class="ld-step-num">${step + 1}</text>
        </g>
      `;
    });

    const cx = cellSize * 6;
    const cy = cellSize * 6;
    const cSize = cellSize * 3;
    html += `
      </g>

      
      <g class="ld-center-home" transform="translate(${cx}, ${cy})">
        
        <rect width="${cSize}" height="${cSize}" rx="8" class="ld-center-bg" />

        
        <polygon points="0,0 ${cSize/2},${cSize/2} 0,${cSize}" class="ld-tri-p1" />
        
        <polygon points="${cSize},0 ${cSize/2},${cSize/2} ${cSize},${cSize}" class="ld-tri-p2" />
        
        <polygon points="0,0 ${cSize},0 ${cSize/2},${cSize/2}" class="ld-tri-top" />
        <polygon points="0,${cSize} ${cSize},${cSize} ${cSize/2},${cSize/2}" class="ld-tri-bot" />

        
        <circle cx="${cSize/2}" cy="${cSize/2}" r="${cellSize * 0.85}" class="ld-center-emblem" />
        <text x="${cSize/2}" y="${cSize/2 + 6}" text-anchor="middle" class="ld-center-icon">HOME</text>
      </g>

      
      <g id="ld-tokens-layer"></g>

      
      <g id="ld-legal-overlays"></g>
    `;

    svg.innerHTML = html;
  }

  async loadOrCreateSession() {
    const roomId = this.app.state.room?.roomId;
    const participantId = this.app.state.room?.participantId;

    if (!roomId || !participantId) {
      this.startSolo();
      return;
    }

    try {
      const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/ludo/matches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.app.state.room?.sessionToken}`
        },
        body: JSON.stringify({ theme: this.theme })
      });

      if (!res.ok) {
        throw new Error('Failed to join match');
      }

      const snapshot = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'ludo_duel') return;
      this.matchId = snapshot.matchId;
      this.updateState(snapshot);
    } catch (err) {
      console.warn('Network match unavailable, falling back to Solo practice:', err);
      this.startSolo();
    }
  }

  createSoloSession() {
    this.isSolo = true;
    const myName = this.app.state.user?.name || 'You';
    const partnerName = this.app.state.partner?.name || 'Sweet Honey';

    this.matchId = 'solo_' + Date.now();
    this.matchState = {
      matchId: this.matchId,
      status: 'active',
      activePlayerId: 'player1',
      activePlayerKey: 'player1',
      turnPhase: 'awaiting_roll',
      lastRoll: null,
      consecutiveSixes: 0,
      turnNumber: 1,
      theme: this.theme,
      version: 1,
      winnerId: null,
      players: {
        player1: {
          id: 'player1',
          name: myName,
          avatar: null,
          color: 'coral',
          role: 'player1',
          tokens: {
            T1: { id: 'T1', state: 'yard', progress: -1 },
            T2: { id: 'T2', state: 'yard', progress: -1 }
          }
        },
        player2: {
          id: 'player2',
          name: partnerName,
          avatar: null,
          color: 'blue',
          role: 'player2',
          tokens: {
            T1: { id: 'T1', state: 'yard', progress: -1 },
            T2: { id: 'T2', state: 'yard', progress: -1 }
          }
        }
      },
      legalMoves: [],
      recentMoves: [],
      recentMessages: [],
      isMyTurn: true
    };

    this.updateState(this.matchState);
  }

  updateState(snapshot) {
    if (!snapshot) return;
    this.matchState = snapshot;

    const p1 = snapshot.players.player1;
    const p2 = snapshot.players.player2;

    const nameP1 = document.getElementById('ld-name-p1');
    const nameP2 = document.getElementById('ld-name-p2');
    if (nameP1) nameP1.textContent = p1.name;
    if (nameP2) nameP2.textContent = p2.name;

    const cardP1 = document.getElementById('ld-card-p1');
    const cardP2 = document.getElementById('ld-card-p2');
    if (cardP1) cardP1.classList.toggle('active', snapshot.activePlayerKey === 'player1' && snapshot.status === 'active');
    if (cardP2) cardP2.classList.toggle('active', snapshot.activePlayerKey === 'player2' && snapshot.status === 'active');

    this.updateTokenChips('p1', p1.tokens);
    this.updateTokenChips('p2', p2.tokens);

    this.renderTokensOnBoard();

    this.updateTurnControls();

    if (snapshot.status === 'finished' && snapshot.winnerId) {
      this.showCelebrationModal(snapshot);
    }

    if (this.isSolo && snapshot.status === 'active' && snapshot.activePlayerKey === 'player2') {
      this.triggerBotTurn();
    }
  }

  updateTokenChips(playerPrefix, tokens) {
    const chipT1 = document.getElementById(`chip-${playerPrefix}-T1`);
    const chipT2 = document.getElementById(`chip-${playerPrefix}-T2`);

    const formatProgress = (t) => {
      if (t.state === 'yard') return 'Yard';
      if (t.state === 'track') return `Track (${t.progress})`;
      if (t.state === 'home_stretch') return `Home (${t.progress}/5)`;
      if (t.state === 'home') return 'Home!';
      return t.state;
    };

    if (chipT1) chipT1.textContent = `T1: ${formatProgress(tokens.T1)}`;
    if (chipT2) chipT2.textContent = `T2: ${formatProgress(tokens.T2)}`;
  }

  updateTurnControls() {
    const s = this.matchState;
    if (!s) return;

    const banner = document.getElementById('ld-turn-banner');
    const rollBtn = document.getElementById('ld-btn-roll');
    const diceBox = document.getElementById('ld-dice-box');
    const rollLabel = document.getElementById('ld-roll-label');
    const statusMsg = document.getElementById('ld-status-msg');
    const diceVal = document.getElementById('ld-dice-val');

    const isMyTurn = this.isSolo ? (s.activePlayerKey === 'player1') : s.isMyTurn;
    const activePlayer = s.players[s.activePlayerKey];

    if (banner) {
      if (s.status === 'finished') {
        banner.innerHTML = `<span class="ld-turn-text ld-winner-text">Match Finished!</span>`;
      } else if (isMyTurn) {
        banner.innerHTML = `<span class="ld-turn-text my-turn">${ICONS.sparkles} Your Turn!</span>`;
      } else {
        banner.innerHTML = `<span class="ld-turn-text partner-turn">${escapeHtml(activePlayer?.name || 'Partner')}'s turn...</span>`;
      }
    }

    if (diceVal && s.lastRoll) {
      diceVal.className = `ld-dice-face ld-dice-face-${s.lastRoll}`;
      diceVal.innerHTML = this.getDicePipsHtml(s.lastRoll);
    }

    if (rollBtn && diceBox) {
      if (s.status === 'active' && isMyTurn && s.turnPhase === 'awaiting_roll') {
        rollBtn.disabled = false;
        diceBox.classList.add('clickable');
        if (rollLabel) rollLabel.textContent = 'Roll Dice';
      } else if (s.status === 'active' && isMyTurn && s.turnPhase === 'awaiting_move') {
        rollBtn.disabled = true;
        diceBox.classList.remove('clickable');
        if (rollLabel) rollLabel.textContent = `Select a Token (Rolled ${s.lastRoll})`;
      } else {
        rollBtn.disabled = true;
        diceBox.classList.remove('clickable');
        if (rollLabel) rollLabel.textContent = s.status === 'finished' ? 'Game Over' : 'Waiting...';
      }
    }

    if (statusMsg) {
      if (s.notice) {
        statusMsg.textContent = s.notice;
      } else if (s.status === 'finished') {
        statusMsg.textContent = 'Match complete! Sweet Rematch?';
      } else if (isMyTurn) {
        if (s.turnPhase === 'awaiting_roll') {
          statusMsg.textContent = s.consecutiveSixes > 0
            ? `Lucky six! Roll again (${s.consecutiveSixes}/2)`
            : 'Your turn to roll the dice!';
        } else if (s.turnPhase === 'awaiting_move') {
          statusMsg.textContent = `You rolled a ${s.lastRoll}! Tap a highlighted token to move.`;
        }
      } else {
        statusMsg.textContent = `${activePlayer?.name || 'Partner'} is rolling...`;
      }
    }
  }

  getDicePipsHtml(val) {
    let pips = '';
    for (let i = 0; i < val; i++) {
      pips += '<span class="ld-pip"></span>';
    }
    return pips;
  }

  renderTokensOnBoard() {
    const layer = document.getElementById('ld-tokens-layer');
    if (!layer || !this.matchState) return;

    const cellSize = 600 / 15;
    const s = this.matchState;
    const isMyTurn = this.isSolo ? (s.activePlayerKey === 'player1') : s.isMyTurn;
    const legalTokenIds = (isMyTurn && s.turnPhase === 'awaiting_move')
      ? (s.legalMoves || []).map(m => m.tokenId)
      : [];

    let html = '';

    ['player1', 'player2'].forEach(playerKey => {
      const player = s.players[playerKey];
      if (!player || !player.tokens) return;

      const isP1 = playerKey === 'player1';
      const tokenColorClass = isP1 ? 'token-coral' : 'token-blue';
      const tokenEmblem = isP1 ? '1' : '2';

      ['T1', 'T2'].forEach(tokenId => {
        const token = player.tokens[tokenId];
        if (!token) return;

        const coords = getTokenCoordinates(playerKey, token.state, token.progress, tokenId);
        const cx = coords.gx * cellSize + cellSize / 2;
        const cy = coords.gy * cellSize + cellSize / 2;
        const r = cellSize * 0.42;

        const isLegal = (playerKey === s.activePlayerKey) && legalTokenIds.includes(tokenId);

        html += `
          <g class="ld-token ${tokenColorClass} ${isLegal ? 'is-legal' : ''}"
             id="token-${playerKey}-${tokenId}"
             data-player="${playerKey}"
             data-token-id="${tokenId}"
             style="transform: translate(${cx}px, ${cy}px);"
             filter="url(#ld-shadow)">

            
            ${isLegal ? `<circle r="${r + 7}" class="ld-token-halo" filter="url(#ld-glow)" />` : ''}

            
            <circle r="${r}" class="ld-token-body" />
            
            <circle r="${r * 0.72}" class="ld-token-inner" />

            
            <text y="${r * 0.35}" text-anchor="middle" class="ld-token-label">${tokenId}</text>
          </g>
        `;
      });
    });

    layer.innerHTML = html;

    if (isMyTurn && s.turnPhase === 'awaiting_move') {
      legalTokenIds.forEach(tokenId => {
        const tokenEl = document.getElementById(`token-${s.activePlayerKey}-${tokenId}`);
        if (tokenEl) {
          tokenEl.onclick = () => this.handleTokenClick(tokenId);
        }
      });
    }
  }

  async handleRollClick() {
    const s = this.matchState;
    if (!s || s.status !== 'active') return;

    const isMyTurn = this.isSolo ? (s.activePlayerKey === 'player1') : s.isMyTurn;
    if (!isMyTurn || s.turnPhase !== 'awaiting_roll' || this.isRolling) return;

    this.isRolling = true;
    if (this.soundEnabled) sounds.playPop();

    const diceBox = document.getElementById('ld-dice-box');
    if (diceBox) diceBox.classList.add('rolling');

    setTimeout(async () => {
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'ludo_duel') return;
      if (diceBox) diceBox.classList.remove('rolling');
      this.isRolling = false;

      if (this.isSolo) {

        this.executeSoloRoll();
      } else {

        this.executeServerRoll();
      }
    }, 450);
  }

  async executeServerRoll() {
    try {
      this.clientCommandCounter++;
      const commandId = `roll_${Date.now()}_${this.clientCommandCounter}`;

      const res = await fetch(`/api/games/ludo/matches/${this.matchId}/roll`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.app.state.room?.sessionToken}`
        },
        body: JSON.stringify({
          clientCommandId: commandId,
          expectedVersion: this.matchState.version
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Roll failed');
      }

      const snapshot = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'ludo_duel') return;
      this.updateState(snapshot);
    } catch (err) {
      console.warn('Server roll error:', err.message);
      this.showToast(err.message || 'Unable to roll dice');
    }
  }

  executeSoloRoll() {
    const s = this.matchState;
    const rollVal = rollDice();
    const activeKey = s.activePlayerKey;
    const opponentKey = activeKey === 'player1' ? 'player2' : 'player1';

    let consec = (rollVal === 6) ? (s.consecutiveSixes + 1) : 0;
    s.lastRoll = rollVal;

    if (consec >= 3) {
      s.consecutiveSixes = 0;
      s.activePlayerKey = opponentKey;
      s.activePlayerId = opponentKey;
      s.turnPhase = 'awaiting_roll';
      s.turnNumber++;
      s.version++;
      s.notice = 'Three sixes in a row! Turn passes to partner.';
      this.updateState(s);
      return;
    }

    const legal = getLegalMoves(s, activeKey, rollVal);
    s.legalMoves = legal;
    s.consecutiveSixes = consec;

    if (legal.length === 0) {
      s.consecutiveSixes = 0;
      s.activePlayerKey = opponentKey;
      s.activePlayerId = opponentKey;
      s.turnPhase = 'awaiting_roll';
      s.turnNumber++;
      s.version++;
      s.notice = 'No legal moves — turn passes to partner.';
      this.updateState(s);
      return;
    }

    s.turnPhase = 'awaiting_move';
    s.notice = null;
    this.updateState(s);
  }

  async handleTokenClick(tokenId) {
    const s = this.matchState;
    if (!s || s.status !== 'active') return;

    const isMyTurn = this.isSolo ? (s.activePlayerKey === 'player1') : s.isMyTurn;
    if (!isMyTurn || s.turnPhase !== 'awaiting_move') return;

    if (this.soundEnabled) sounds.playPop();

    if (this.isSolo) {
      this.executeSoloMove(tokenId);
    } else {
      this.executeServerMove(tokenId);
    }
  }

  async executeServerMove(tokenId) {
    try {
      this.clientCommandCounter++;
      const commandId = `move_${Date.now()}_${this.clientCommandCounter}`;

      const res = await fetch(`/api/games/ludo/matches/${this.matchId}/move`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.app.state.room?.sessionToken}`
        },
        body: JSON.stringify({
          tokenId,
          clientCommandId: commandId,
          expectedVersion: this.matchState.version
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Move failed');
      }

      const snapshot = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'ludo_duel') return;
      this.updateState(snapshot);
    } catch (err) {
      console.warn('Server move error:', err.message);
      this.showToast(err.message || 'Unable to move token');
    }
  }

  executeSoloMove(tokenId) {
    const s = this.matchState;
    const activeKey = s.activePlayerKey;
    const opponentKey = activeKey === 'player1' ? 'player2' : 'player1';

    const chosenMove = (s.legalMoves || []).find(m => m.tokenId === tokenId);
    if (!chosenMove) return;

    const playerTokens = s.players[activeKey].tokens;
    playerTokens[tokenId].state = chosenMove.toState;
    playerTokens[tokenId].progress = chosenMove.toProgress;

    if (chosenMove.isCapture && chosenMove.capturedTokenId) {
      const oppTokens = s.players[opponentKey].tokens;
      oppTokens[chosenMove.capturedTokenId].state = 'yard';
      oppTokens[chosenMove.capturedTokenId].progress = -1;
      this.showToast('Capture! Detour back to the yard!');
    }

    const won = Object.values(playerTokens).every(t => t.state === 'home');
    if (won) {
      s.status = 'finished';
      s.winnerId = activeKey;
      s.turnPhase = 'game_over';
      s.version++;
      this.updateState(s);
      return;
    }

    const extraRoll = (s.lastRoll === 6 && s.consecutiveSixes < 3) ||
                       chosenMove.isCapture ||
                       chosenMove.toState === 'home';

    if (extraRoll) {
      s.turnPhase = 'awaiting_roll';
      this.showToast('Extra roll granted!');
    } else {
      s.activePlayerKey = opponentKey;
      s.activePlayerId = opponentKey;
      s.consecutiveSixes = 0;
      s.turnNumber++;
      s.turnPhase = 'awaiting_roll';
    }

    s.version++;
    s.legalMoves = [];
    this.updateState(s);
  }

  triggerBotTurn() {
    if (this.botTimeout) clearTimeout(this.botTimeout);

    this.botTimeout = setTimeout(() => {
      const s = this.matchState;
      if (!s || s.status !== 'finished' && s.activePlayerKey === 'player2') {

        if (s.turnPhase === 'awaiting_roll') {
          this.executeSoloRoll();

          this.botTimeout = setTimeout(() => {
            const current = this.matchState;
            if (current && current.turnPhase === 'awaiting_move' && current.legalMoves?.length > 0) {
              const bestMove = calculateAiMove(current, 'player2', current.legalMoves);
              if (bestMove) {
                this.executeSoloMove(bestMove.tokenId);
              }
            }
          }, 600);
        }
      }
    }, 800);
  }

  handleRealtimeAction(actionData) {
    if (!actionData) return;
    const type = actionData.type || actionData.action;

    switch (type) {
      case 'LUDO_MATCH_READY':
      case 'LUDO_DICE_ROLLED':
      case 'LUDO_TOKEN_MOVED':
      case 'LUDO_MATCH_FINISHED':
      case 'LUDO_REMATCH_STARTED':
      case 'LUDO_STATE_UPDATE':
        if (actionData.snapshot) {
          if (this.soundEnabled && type === 'LUDO_DICE_ROLLED') sounds.playPop();
          if (this.soundEnabled && type === 'LUDO_MATCH_FINISHED') sounds.playChime();
          this.updateState(actionData.snapshot);
        }
        break;

      case 'ROLL_DICE':
        if (actionData.snapshot) {
          this.updateState(actionData.snapshot);
        } else if (actionData.payload) {

          this.showToast(`Partner rolled ${actionData.payload.diceVal || 6}!`);
        }
        break;

      case 'LUDO_CHAT_MESSAGE':
        if (actionData.message) {
          this.showToast(`${actionData.message.senderName}: "${actionData.message.message}"`);
        }
        break;
    }
  }

  async sendChat(message) {
    if (!message) return;
    if (this.soundEnabled) sounds.playPop();

    if (!this.isSolo && this.matchId) {
      try {
        await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/ludo/matches/${this.matchId}/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.app.state.room?.sessionToken}`
          },
          body: JSON.stringify({ message, clientMessageId: crypto.randomUUID() })
        });
        this.showToast(`Sent: "${message}"`);
      } catch (ignore) {}
    }
  }

  promptResign() {
    if (confirm('Are you sure you want to resign this friendly match?')) {
      if (this.isSolo) {
        this.matchState.status = 'finished';
        this.matchState.winnerId = 'player2';
        this.updateState(this.matchState);
      } else {
        fetch(`/api/games/ludo/matches/${this.matchId}/resign`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.app.state.room?.sessionToken}`
          },
          body: JSON.stringify({})
        }).catch(console.warn);
      }
    }
  }

  showCelebrationModal(snapshot) {
    if (document.getElementById('ld-celebration-modal')) return;
    const isP1Winner = snapshot.winnerId === snapshot.players.player1.id;
    const winnerName = isP1Winner ? snapshot.players.player1.name : snapshot.players.player2.name;
    const homeCount = Object.values((isP1Winner ? snapshot.players.player1 : snapshot.players.player2).tokens).filter(t => t.state === 'home').length;

    const modal = document.createElement('div');
    modal.className = 'ld-modal-overlay active';
    modal.id = 'ld-celebration-modal';

    modal.innerHTML = `
      <div class="ld-modal-card">
        <div class="ld-modal-confetti">${ICONS.sparkles}</div>
        <h2 class="ld-modal-title">Match Complete!</h2>
        <p class="ld-modal-sub">
          <strong>${escapeHtml(winnerName)}</strong> won this Ludo Duel.
        </p>

        <div class="ld-modal-stats">
          <div class="ld-stat-box">
            <span class="ld-stat-num">${snapshot.turnNumber || 12}</span>
            <span class="ld-stat-label">Total Turns</span>
          </div>
          <div class="ld-stat-box">
            <span class="ld-stat-num">${homeCount} / 2</span>
            <span class="ld-stat-label">Tokens Home</span>
          </div>
          <div class="ld-stat-box">
            <span class="ld-stat-num">100%</span>
            <span class="ld-stat-label">Love Synergy</span>
          </div>
        </div>

        <div class="ld-modal-actions">
          <button class="ld-btn-primary" id="ld-btn-rematch">
            <span class="ld-btn-icon">${ICONS.refresh}</span> Sweet Rematch
          </button>
          <button class="ld-btn-secondary" id="ld-btn-exit">
            Return to Hub
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('#ld-btn-rematch').onclick = () => {
      modal.remove();
      this.handleRematch();
    };

    modal.querySelector('#ld-btn-exit').onclick = () => {
      modal.remove();
      if (window.rasmalaiGoHome) window.rasmalaiGoHome();
      else if (this.gm?.closeAndGoHome) this.gm.closeAndGoHome();
      else this.gm.close();
    };
  }

  async handleRematch() {
    if (this.isSolo) {
      this.createSoloSession();
    } else {
      try {
        const res = await fetch(`/api/games/ludo/matches/${this.matchId}/rematch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.app.state.room?.sessionToken}`
          },
          body: JSON.stringify({})
        });
        if (!res.ok) throw new Error('Could not start a shared rematch. Please retry.');
        const snapshot = await res.json();
        if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'ludo_duel') return;
        this.matchId = snapshot.matchId;
        this.updateState(snapshot);
      } catch (err) {
        if (this.gm.activeGame !== 'ludo_duel') return;
        this.showToast(err.message || 'Connection lost. Please retry the shared rematch.');
        if (this.matchState?.status === 'finished') this.showCelebrationModal(this.matchState);
      }
    }
  }

  showToast(text) {
    const toast = document.getElementById('ld-toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('visible');
    setTimeout(() => {
      toast.classList.remove('visible');
    }, 2800);
  }
}
