import { sounds } from './audio.js';
import { ICONS } from './icons.js';
import {
  CHESS_PRESETS,
  STARTING_FEN,
  applyChessMove,
  calculateClocks,
  getCapturedPieces,
  createChessInstance
} from './speedChessEngine.js';

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CHESS_PIECES_SVG = {

  w: {
    k: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="none" fill-rule="evenodd" stroke="#78350f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" stroke="#fef3c7" stroke-width="2"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#fef3c7" stroke="#78350f"/><path d="M12.5 37c5.5 3.5 14.5 3.5 20 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V23.5c-2.5-7.5-12-10.5-16-4-3 6 6 10.5 6 10.5v7z" fill="#fef3c7" stroke="#78350f"/><path d="M12.5 30c5.5-3 14.5-3 20 0m-20 3.5c5.5-3 14.5-3 20 0m-20 3.5c5.5-3 14.5-3 20 0" stroke="#b45309"/></g></svg>`,
    q: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="#fef3c7" fill-rule="evenodd" stroke="#78350f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.5-14-8 14-8-14-.5 14-7.5-11.5L9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 2-1 .5-2.5 0 0 0-1.5-1.5-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><circle cx="6" cy="12" r="2"/><circle cx="14" cy="9" r="2"/><circle cx="22.5" cy="8" r="2"/><circle cx="31" cy="9" r="2"/><circle cx="39" cy="12" r="2"/></g></svg>`,
    r: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="#fef3c7" fill-rule="evenodd" stroke="#78350f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zm3-3v-4.5h21V36H12zm2-4.5l1.5-14.5h14l1.5 14.5H14zM11 14h23v-5H30v3h-3v-3h-4v3h-3v-3h-4v3h-3v-3H11v5z" stroke-linecap="butt"/><path d="M12 35.5h21m-20-4h19m-18-2h17m-17-13h17" stroke="#b45309" stroke-width="1"/></g></svg>`,
    b: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="none" fill-rule="evenodd" stroke="#78350f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><g fill="#fef3c7" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.46 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="#78350f"/></g></svg>`,
    n: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="none" fill-rule="evenodd" stroke="#78350f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#fef3c7"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0-.932 1.48-2 2.5-1 1-2.5 1.5-2.5 1.5s.5-2 .5-3.5c0-1.5-1.5-2.5-1.5-2.5 1-1.5 2.5-.5 3-.5 2 .5 2-1 2.5-2.5.5-1.5 1.5-2.5 1.5-2.5s-.5-.5-.5-1.5c0-.5 1-1.5 1.5-1.5 1.5 0 3-1 4-2.5 1-1.5 1.5-3 1.5-3s2.5 1.5 3 2.5c.5 1 .5 2 1.5 2.5 1 .5 1.5 1.5 2.5 2z" fill="#fef3c7"/><circle cx="9.5" cy="25.5" r="1" fill="#78350f"/><path d="M15 15.5c2.5-1 4.5-.5 5 1" stroke="#b45309"/></g></svg>`,
    p: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="#fef3c7" stroke="#78350f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-2.78-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/></g></svg>`
  },

  b: {
    k: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="none" fill-rule="evenodd" stroke="#f43f5e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" stroke="#f43f5e" stroke-width="2"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#1e1b4b" stroke="#f43f5e"/><path d="M12.5 37c5.5 3.5 14.5 3.5 20 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V23.5c-2.5-7.5-12-10.5-16-4-3 6 6 10.5 6 10.5v7z" fill="#1e1b4b" stroke="#f43f5e"/><path d="M12.5 30c5.5-3 14.5-3 20 0m-20 3.5c5.5-3 14.5-3 20 0m-20 3.5c5.5-3 14.5-3 20 0" stroke="#fda4af"/></g></svg>`,
    q: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="#1e1b4b" fill-rule="evenodd" stroke="#f43f5e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.5-14-8 14-8-14-.5 14-7.5-11.5L9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 2-1 .5-2.5 0 0 0-1.5-1.5-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><circle cx="6" cy="12" r="2"/><circle cx="14" cy="9" r="2"/><circle cx="22.5" cy="8" r="2"/><circle cx="31" cy="9" r="2"/><circle cx="39" cy="12" r="2"/></g></svg>`,
    r: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="#1e1b4b" fill-rule="evenodd" stroke="#f43f5e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zm3-3v-4.5h21V36H12zm2-4.5l1.5-14.5h14l1.5 14.5H14zM11 14h23v-5H30v3h-3v-3h-4v3h-3v-3h-4v3h-3v-3H11v5z" stroke-linecap="butt"/><path d="M12 35.5h21m-20-4h19m-18-2h17m-17-13h17" stroke="#fda4af" stroke-width="1"/></g></svg>`,
    b: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="none" fill-rule="evenodd" stroke="#f43f5e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><g fill="#1e1b4b" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.46 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="#f43f5e"/></g></svg>`,
    n: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="none" fill-rule="evenodd" stroke="#f43f5e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#1e1b4b"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0-.932 1.48-2 2.5-1 1-2.5 1.5-2.5 1.5s.5-2 .5-3.5c0-1.5-1.5-2.5-1.5-2.5 1-1.5 2.5-.5 3-.5 2 .5 2-1 2.5-2.5.5-1.5 1.5-2.5 1.5-2.5s-.5-.5-.5-1.5c0-.5 1-1.5 1.5-1.5 1.5 0 3-1 4-2.5 1-1.5 1.5-3 1.5-3s2.5 1.5 3 2.5c.5 1 .5 2 1.5 2.5 1 .5 1.5 1.5 2.5 2z" fill="#1e1b4b"/><circle cx="9.5" cy="25.5" r="1" fill="#f43f5e"/><path d="M15 15.5c2.5-1 4.5-.5 5 1" stroke="#fda4af"/></g></svg>`,
    p: `<svg viewBox="0 0 45 45" class="chess-piece-svg"><g fill="#1e1b4b" stroke="#f43f5e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-2.78-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/></g></svg>`
  }
};

export class SpeedChessGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = gameManager.container;

    this.matchId = null;
    this.snapshot = null;
    this.pollInterval = null;
    this.clockInterval = null;
    this.isSoloMode = false;
    this.isMuted = false;
    this.isFlipped = false;

    this.selectedSquare = null;
    this.legalDestinations = [];
    this.lastMoveSquares = null;
    this.partnerHoverSquare = null;
    this.pendingPromotion = null;

    this.localWhiteRemainingMs = 180000;
    this.localBlackRemainingMs = 180000;
    this.lastLocalTick = Date.now();

    this.quickChatChips = [
      "Brilliant move!",
      "Checkmate incoming?",
      "Thinking so deeply",
      "Take your time, love",
      "A clever little check!",
      "You make chess look romantic"
    ];
  }

  get token() {
    return this.app?.state?.room?.sessionToken ||
           this.app?.state?.room?.token ||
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
        return parsed[field] || parsed?.room?.[field] || '';
      }
    } catch (e) {}
    return '';
  }

  async start() {
    this.isSoloMode = false;
    this.renderLoading('Setting the chess board for your romantic duel...');

    try {
      const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/speed-chess/matches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ preset: 'cozy_blitz' })
      });

      if (!res.ok) {
        const err = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'chess') return;
        throw new Error(err.message || 'Failed to start Speed Chess');
      }

      this.snapshot = await res.json();
      this.matchId = this.snapshot.matchId;

      if (this.snapshot.myColor === 'b') {
        this.isFlipped = true;
      }

      this.initClocks();
      this.render();
      this.startPolling();
    } catch (err) {
      if (this.gm.isSynchronized || this.gm.syncSessionId) {
        this.gm.showConnectionFailure(() => this.start());
        return;
      }
      this.startSolo();
    }
  }

  startSolo() {
    this.isSoloMode = true;
    this.matchId = 'sc_solo_' + Date.now();
    this.snapshot = {
      matchId: this.matchId,
      status: 'active',
      preset: 'cozy_blitz',
      initialTimeMs: 180000,
      incrementMs: 2000,
      whiteRemainingMs: 180000,
      blackRemainingMs: 180000,
      activeColor: 'w',
      turnStartedAt: Date.now(),
      fen: STARTING_FEN,
      inCheck: false,
      myColor: 'w',
      isMyTurn: true,
      pendingDrawOfferBy: null,
      winnerParticipantId: null,
      winnerName: null,
      resultReason: null,
      version: 1,
      whitePlayer: { id: 'p1', name: this.app?.state?.user?.name || 'You', avatar: 'Cheerful Felt Hoodie Avatar.png' },
      blackPlayer: { id: 'p2', name: 'Partner / Solo', avatar: 'Joyful Felt Girl Badge.png' },
      moves: [],
      captured: { capturedByWhite: [], capturedByBlack: [], whiteAdvantage: 0, blackAdvantage: 0 },
      chatMessages: []
    };

    this.isFlipped = false;
    this.initClocks();
    this.render();
  }

  close() {
    if (this.pollInterval) clearInterval(this.pollInterval);
    if (this.clockInterval) clearInterval(this.clockInterval);
    this.pollInterval = null;
    this.clockInterval = null;
  }

  startPolling() {
    if (this.pollInterval) clearInterval(this.pollInterval);
    this.pollInterval = setInterval(async () => {
      if (!this.matchId || this.isSoloMode) return;
      try {
        const res = await fetch(`/api/games/speed-chess/matches/${this.matchId}`, {
          headers: { 'Authorization': `Bearer ${this.token}` }
        });
        if (res.ok) {
          const fresh = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'chess') return;

          if (fresh.version !== this.snapshot?.version || fresh.status !== this.snapshot?.status) {
            this.snapshot = fresh;
            this.syncClocks(fresh);
            this.render();
          }
        }
      } catch (e) {}
    }, 2500);
  }

  initClocks() {
    if (this.clockInterval) clearInterval(this.clockInterval);
    this.localWhiteRemainingMs = this.snapshot.whiteRemainingMs;
    this.localBlackRemainingMs = this.snapshot.blackRemainingMs;
    this.lastLocalTick = Date.now();

    this.clockInterval = setInterval(() => {
      if (this.snapshot.status !== 'active') return;

      const now = Date.now();
      const delta = now - this.lastLocalTick;
      this.lastLocalTick = now;

      if (this.snapshot.activeColor === 'w') {
        this.localWhiteRemainingMs = Math.max(0, this.localWhiteRemainingMs - delta);
        if (this.localWhiteRemainingMs <= 0) {
          this.handleFlagFall('w');
        }
      } else {
        this.localBlackRemainingMs = Math.max(0, this.localBlackRemainingMs - delta);
        if (this.localBlackRemainingMs <= 0) {
          this.handleFlagFall('b');
        }
      }

      this.updateClockDisplayOnly();
    }, 100);
  }

  syncClocks(snapshot) {
    this.localWhiteRemainingMs = snapshot.whiteRemainingMs;
    this.localBlackRemainingMs = snapshot.blackRemainingMs;
    this.lastLocalTick = Date.now();
  }

  handleFlagFall(color) {
    if (this.isSoloMode) {
      this.snapshot.status = 'ended';
      this.snapshot.resultReason = 'timeout';
      this.snapshot.winnerName = color === 'w' ? 'Black' : 'White';
      this.render();
      return;
    }

    fetch(`/api/games/speed-chess/matches/${this.matchId}`, {
      headers: { 'Authorization': `Bearer ${this.token}` }
    }).then(r => r.json()).then(fresh => {
      this.snapshot = fresh;
      this.syncClocks(fresh);
      this.render();
    }).catch(e => {});
  }

  formatTime(ms) {
    const totalSeconds = Math.max(0, ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = Math.floor(totalSeconds % 60);

    if (totalSeconds < 20) {
      const tenths = Math.floor((ms % 1000) / 100);
      return `${mins}:${secs < 10 ? '0' : ''}${secs}.${tenths}`;
    }
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  updateClockDisplayOnly() {
    const topClockEl = document.getElementById('sc-top-clock');
    const bottomClockEl = document.getElementById('sc-bottom-clock');

    const topIsWhite = this.isFlipped;
    const topMs = topIsWhite ? this.localWhiteRemainingMs : this.localBlackRemainingMs;
    const bottomMs = topIsWhite ? this.localBlackRemainingMs : this.localWhiteRemainingMs;

    if (topClockEl) {
      topClockEl.textContent = this.formatTime(topMs);
      if (topMs < 10000) topClockEl.classList.add('sc-clock-danger');
      else topClockEl.classList.remove('sc-clock-danger');
    }
    if (bottomClockEl) {
      bottomClockEl.textContent = this.formatTime(bottomMs);
      if (bottomMs < 10000) bottomClockEl.classList.add('sc-clock-danger');
      else bottomClockEl.classList.remove('sc-clock-danger');
    }
  }

  onSquareClick(sq) {
    if (this.snapshot.status !== 'active') return;

    if (!this.snapshot.isMyTurn && !this.isSoloMode) {
      this.showToast("It's your partner's move, love!");
      return;
    }

    const chess = createChessInstance(this.snapshot.fen);
    const pieceOnSquare = chess.get(sq);

    if (this.selectedSquare && this.legalDestinations.includes(sq)) {
      this.executeMove(this.selectedSquare, sq);
      return;
    }

    if (pieceOnSquare && (pieceOnSquare.color === this.snapshot.activeColor)) {

      if (this.selectedSquare === sq) {
        this.selectedSquare = null;
        this.legalDestinations = [];
        this.renderBoardOnly();
        return;
      }

      this.selectedSquare = sq;
      const validMoves = chess.moves({ square: sq, verbose: true });
      this.legalDestinations = validMoves.map(m => m.to);

      if (!this.isMuted) sounds.playPop();

      if (!this.isSoloMode && this.app?.ws && this.app?.wsConnected) {
        this.app.ws.send(JSON.stringify({
          type: 'SPEED_CHESS_HOVER_SQUARE',
          matchId: this.matchId,
          square: sq,
          piece: pieceOnSquare.type
        }));
      }

      this.renderBoardOnly();
      return;
    }

    this.selectedSquare = null;
    this.legalDestinations = [];
    this.renderBoardOnly();
  }

  async executeMove(from, to, promotion = null) {
    const chess = createChessInstance(this.snapshot.fen);
    const piece = chess.get(from);

    if (piece && piece.type === 'p') {
      const targetRank = to[1];
      if ((piece.color === 'w' && targetRank === '8') || (piece.color === 'b' && targetRank === '1')) {
        if (!promotion) {
          this.pendingPromotion = { from, to };
          this.renderPromotionModal(piece.color);
          return;
        }
      }
    }

    this.selectedSquare = null;
    this.legalDestinations = [];
    this.lastMoveSquares = { from, to };

    if (!this.isMuted) sounds.playPop();

    if (this.isSoloMode) {
      const res = applyChessMove(this.snapshot.fen, from, to, promotion);
      if (!res.ok) {
        this.showToast(res.message);
        return;
      }

      const nextPly = this.snapshot.moves.length + 1;
      this.snapshot.moves.push({
        ply: nextPly,
        from_sq: from,
        to_sq: to,
        san: res.san,
        fen_after: res.fenAfter
      });
      this.snapshot.fen = res.fenAfter;
      this.snapshot.activeColor = this.snapshot.activeColor === 'w' ? 'b' : 'w';
      this.snapshot.version++;
      this.snapshot.inCheck = res.inCheck;
      this.snapshot.captured = getCapturedPieces(res.fenAfter);

      if (res.isCheckmate) {
        this.snapshot.status = 'ended';
        this.snapshot.resultReason = 'checkmate';
        this.snapshot.winnerName = piece.color === 'w' ? 'White' : 'Black';
        if (!this.isMuted) sounds.playChime();
      } else if (res.isDraw) {
        this.snapshot.status = 'ended';
        this.snapshot.resultReason = res.drawReason || 'stalemate';
      }

      this.render();
      return;
    }

    const clientMoveId = 'sc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const expectedVersion = this.snapshot.version;

    try {
      const res = await fetch(`/api/games/speed-chess/matches/${this.matchId}/move`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({
          clientMoveId,
          expectedVersion,
          from,
          to,
          promotion
        })
      });

      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'chess') return;
      if (!res.ok) {
        throw new Error(data.message || 'Move failed');
      }

      this.snapshot = data.snapshot;
      this.syncClocks(data.snapshot);

      if (data.move?.isCheckmate) {
        if (!this.isMuted) sounds.playChime();
      }

      this.render();
    } catch (err) {
      console.warn('Move error:', err);
      this.showToast(err.message || 'Illegal move');

      this.refreshSnapshot();
    }
  }

  async refreshSnapshot() {
    if (this.isSoloMode || !this.matchId) return;
    try {
      const res = await fetch(`/api/games/speed-chess/matches/${this.matchId}`, {
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        this.snapshot = await res.json();
        this.syncClocks(this.snapshot);
        this.render();
      }
    } catch (e) {}
  }

  async offerDraw() {
    if (this.isSoloMode) {
      this.snapshot.status = 'ended';
      this.snapshot.resultReason = 'draw_agreement';
      this.render();
      return;
    }

    try {
      const res = await fetch(`/api/games/speed-chess/matches/${this.matchId}/draw-offer`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        this.snapshot = await res.json();
        this.showToast('Draw offered to your partner!');
        this.render();
      }
    } catch (e) {
      this.showToast('Failed to offer draw.');
    }
  }

  async respondDraw(accept) {
    if (this.isSoloMode) return;
    try {
      const res = await fetch(`/api/games/speed-chess/matches/${this.matchId}/draw-respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ accept })
      });
      if (res.ok) {
        this.snapshot = await res.json();
        if (accept) {
          if (!this.isMuted) sounds.playChime();
        }
        this.render();
      }
    } catch (e) {
      this.showToast('Failed to respond to draw.');
    }
  }

  async resignGame() {
    if (confirm('Resign this romantic duel to your sweetheart?')) {
      if (this.isSoloMode) {
        this.snapshot.status = 'ended';
        this.snapshot.resultReason = 'resignation';
        this.snapshot.winnerName = this.snapshot.activeColor === 'w' ? 'Black' : 'White';
        this.render();
        return;
      }

      try {
        const res = await fetch(`/api/games/speed-chess/matches/${this.matchId}/resign`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${this.token}` }
        });
        if (res.ok) {
          this.snapshot = await res.json();
          this.render();
        }
      } catch (e) {
        this.showToast('Failed to resign match.');
      }
    }
  }

  async rematchGame() {
    if (this.isSoloMode) {
      this.startSolo();
      return;
    }

    try {
      const res = await fetch(`/api/games/speed-chess/matches/${this.matchId}/rematch`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${this.token}` }
      });
      if (res.ok) {
        this.snapshot = await res.json();
        this.isFlipped = this.snapshot.myColor === 'b';
        this.lastMoveSquares = null;
        this.selectedSquare = null;
        this.legalDestinations = [];
        this.initClocks();
        this.render();
        this.showToast('Colors swapped! New romantic duel begins!');
      }
    } catch (e) {
      this.showToast('Failed to start rematch.');
    }
  }

  async sendCheer(message) {
    if (!this.isMuted) sounds.playPop();

    if (this.isSoloMode) {
      this.snapshot.chatMessages.push({
        id: 'msg_' + Date.now(),
        senderName: 'You',
        body: message,
        createdAt: Date.now()
      });
      this.renderChatList();
      return;
    }

    try {
      const res = await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/speed-chess/matches/${this.matchId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        },
        body: JSON.stringify({ message, clientMessageId: crypto.randomUUID() })
      });
      if (res.ok) {
        const chatMsg = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'chess') return;
        if (!this.snapshot.chatMessages.some(m => m.id === chatMsg.id)) this.snapshot.chatMessages.push(chatMsg);
        this.renderChatList();
      }
    } catch (e) {}
  }

  handleRealtimeAction(data) {
    if (data.type === 'SPEED_CHESS_MATCH_READY' || data.type === 'SPEED_CHESS_REMATCH_STARTED') {
      if (data.snapshot && data.matchId === this.matchId) {
        this.snapshot = data.snapshot;
        this.isFlipped = this.snapshot.myColor === 'b';
        this.lastMoveSquares = null;
        this.syncClocks(data.snapshot);
        this.render();
      }
    } else if (data.type === 'SPEED_CHESS_MOVE_ACCEPTED') {
      if (data.snapshot && data.matchId === this.matchId) {
        this.snapshot = data.snapshot;
        this.syncClocks(data.snapshot);
        if (data.move) {
          this.lastMoveSquares = { from: data.move.from, to: data.move.to };
        }
        if (!this.isMuted) {
          if (data.move?.isCheckmate) sounds.playChime();
          else sounds.playPop();
        }
        this.render();
      }
    } else if (data.type === 'SPEED_CHESS_ENDED') {
      if (data.snapshot && data.matchId === this.matchId) {
        this.snapshot = data.snapshot;
        if (!this.isMuted) sounds.playChime();
        this.render();
      }
    } else if (data.type === 'SPEED_CHESS_DRAW_OFFERED') {
      if (data.snapshot && data.matchId === this.matchId) {
        this.snapshot = data.snapshot;
        this.render();
      }
    } else if (data.type === 'SPEED_CHESS_DRAW_RESPONDED') {
      if (data.snapshot && data.matchId === this.matchId) {
        this.snapshot = data.snapshot;
        this.render();
      }
    } else if (data.type === 'SPEED_CHESS_CHAT_MESSAGE') {
      if (data.message && data.matchId === this.matchId) {
        if (!this.snapshot.chatMessages.some(m => m.id === data.message.id)) this.snapshot.chatMessages.push(data.message);
        this.renderChatList();
      }
    } else if (data.type === 'SPEED_CHESS_PARTNER_SQUARE') {
      this.partnerHoverSquare = data.square;
      this.renderBoardOnly();
      setTimeout(() => {
        if (this.partnerHoverSquare === data.square) {
          this.partnerHoverSquare = null;
          this.renderBoardOnly();
        }
      }, 3500);
    }
  }

  renderLoading(msg = 'Preparing chessboard...') {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="sc-loading-card">
        <div class="sc-pulse-ring">${ICONS.chess || ICONS.sparkles}</div>
        <h3 class="sc-title">Speed Chess</h3>
        <p class="sc-subtitle">${msg}</p>
      </div>
    `;
  }

  render() {
    if (!this.container || !this.snapshot) return;

    const snap = this.snapshot;
    const topIsWhite = this.isFlipped;
    const topPlayer = topIsWhite ? snap.whitePlayer : snap.blackPlayer;
    const bottomPlayer = topIsWhite ? snap.blackPlayer : snap.whitePlayer;

    const topColor = topIsWhite ? 'w' : 'b';
    const bottomColor = topIsWhite ? 'b' : 'w';

    const isTopActive = snap.status === 'active' && snap.activeColor === topColor;
    const isBottomActive = snap.status === 'active' && snap.activeColor === bottomColor;

    const captured = snap.captured || { capturedByWhite: [], capturedByBlack: [], whiteAdvantage: 0, blackAdvantage: 0 };
    const topCaptured = topColor === 'w' ? captured.capturedByWhite : captured.capturedByBlack;
    const bottomCaptured = bottomColor === 'w' ? captured.capturedByWhite : captured.capturedByBlack;

    const topAdvantage = topColor === 'w' ? captured.whiteAdvantage : captured.blackAdvantage;
    const bottomAdvantage = bottomColor === 'w' ? captured.whiteAdvantage : captured.blackAdvantage;

    const showDrawOfferModal = snap.pendingDrawOfferBy && snap.pendingDrawOfferBy !== this.myParticipantId;

    this.container.innerHTML = `
      <div class="sc-wrapper">
        
        <div class="sc-header">
          <div class="sc-header-left">
            <button type="button" class="sc-home-btn" id="btn-sc-home" title="Back to Home" aria-label="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
              <svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor" style="width: 14px; height: 14px;"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
              <span>Home</span>
            </button>
            <span class="sc-badge"><svg class="kulfi-icon icon-chess" viewBox="0 0 24 24" fill="currentColor"><path d="M19 22H5v-2h14v2zm-2.85-6.83L15.3 9.4A5.5 5.5 0 0 0 10.82 4H9.5A3.5 3.5 0 0 0 6 7.5v2.24l2.12 2.12a2 2 0 0 1 .59 1.42V18h8.85l-1.41-2.83zM11 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/></svg> Speed Chess</span>
            <span class="sc-sub-badge">${CHESS_PRESETS[snap.preset]?.name || 'Cozy Blitz'}</span>
          </div>
          <div class="sc-header-right">
            <button type="button" class="sc-icon-btn" id="btn-sc-flip" title="Flip Board Orientation">
              ${ICONS.refresh}
            </button>
            <button type="button" class="sc-icon-btn ${this.isMuted ? 'muted' : ''}" id="btn-sc-mute" title="Toggle Sound">
              ${this.isMuted ? ICONS.soundOff : ICONS.soundOn}
            </button>
            <button type="button" class="sc-icon-btn" id="btn-sc-exit" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (window.rasmalaiApp?.gameManager?.closeAndGoHome ? window.rasmalaiApp.gameManager.closeAndGoHome() : (document.getElementById('btn-close-game-modal')?.click()))">
              ${ICONS.cross}
            </button>
          </div>
        </div>

        
        ${showDrawOfferModal ? `
          <div class="sc-draw-offer-banner">
            <span>${ICONS.heart} Your partner offers a peaceful Draw. Accept?</span>
            <div class="sc-draw-offer-btns">
              <button class="btn btn-primary btn-xs" id="btn-accept-draw">${ICONS.check} Accept</button>
              <button class="btn btn-outline btn-xs" id="btn-decline-draw">${ICONS.cross} Decline</button>
            </div>
          </div>
        ` : ''}

        
        <div class="sc-player-strip ${isTopActive ? 'sc-active-strip' : ''}">
          <div class="sc-player-info">
            <img src="/avatar/${topPlayer?.avatar || 'Joyful Felt Girl Badge.png'}" class="sc-avatar" alt="${topPlayer?.name || 'Partner'}">
            <div>
              <div class="sc-player-name">
                ${topPlayer?.name || 'Partner'}
                <span class="sc-color-pill ${topColor === 'w' ? 'pill-white' : 'pill-black'}">${topColor === 'w' ? 'White' : 'Black'}</span>
              </div>
              <div class="sc-captured-tray">
                ${topCaptured.map(p => `<span class="sc-cap-piece">${p.toUpperCase()}</span>`).join('')}
                ${topAdvantage > 0 ? `<span class="sc-advantage">+${topAdvantage}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="sc-clock-box ${isTopActive ? 'sc-clock-active' : ''}" id="sc-top-clock">
            ${this.formatTime(topColor === 'w' ? this.localWhiteRemainingMs : this.localBlackRemainingMs)}
          </div>
        </div>

        
        <div class="sc-board-container" id="sc-board-container">
          
        </div>

        
        <div class="sc-player-strip ${isBottomActive ? 'sc-active-strip' : ''}">
          <div class="sc-player-info">
            <img src="/avatar/${bottomPlayer?.avatar || 'Cheerful Felt Hoodie Avatar.png'}" class="sc-avatar" alt="${bottomPlayer?.name || 'You'}">
            <div>
              <div class="sc-player-name">
                ${bottomPlayer?.name || 'You'}
                <span class="sc-color-pill ${bottomColor === 'w' ? 'pill-white' : 'pill-black'}">${bottomColor === 'w' ? 'White' : 'Black'}</span>
                ${snap.isMyTurn ? `<span class="sc-turn-tag">${ICONS.sparkles} Your Turn</span>` : ''}
              </div>
              <div class="sc-captured-tray">
                ${bottomCaptured.map(p => `<span class="sc-cap-piece">${p.toUpperCase()}</span>`).join('')}
                ${bottomAdvantage > 0 ? `<span class="sc-advantage">+${bottomAdvantage}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="sc-clock-box ${isBottomActive ? 'sc-clock-active' : ''}" id="sc-bottom-clock">
            ${this.formatTime(bottomColor === 'w' ? this.localWhiteRemainingMs : this.localBlackRemainingMs)}
          </div>
        </div>

        
        <div class="sc-controls-bar">
          <button type="button" class="btn btn-outline btn-sm" id="btn-sc-draw" ${snap.status !== 'active' ? 'disabled' : ''}>
            ${ICONS.handWave} Offer Draw
          </button>
          <button type="button" class="btn btn-outline btn-sm sc-btn-resign" id="btn-sc-resign" ${snap.status !== 'active' ? 'disabled' : ''}>
            ${ICONS.brokenHeart} Resign
          </button>
        </div>

        
        <div class="sc-history-bar" id="sc-history-bar">
          <span class="sc-history-label">Moves:</span>
          <div class="sc-history-list" id="sc-history-list">
            ${snap.moves.length === 0 ? '<span class="sc-history-empty">Game begins! White to move.</span>' : ''}
            ${snap.moves.map(m => `
              <span class="sc-history-item ${m.ply % 2 === 1 ? 'sc-white-move' : 'sc-black-move'}">
                ${m.ply % 2 === 1 ? `${Math.ceil(m.ply / 2)}.` : ''} ${m.san}
              </span>
            `).join('')}
          </div>
        </div>

        
        <div class="sc-banter-section">
          <div class="sc-banter-chips">
            ${this.quickChatChips.map(chip => `
              <button type="button" class="sc-chip-btn" data-msg="${chip}">${chip}</button>
            `).join('')}
          </div>
          <div class="sc-banter-history" id="sc-banter-history">
            
          </div>
        </div>

        
        ${snap.status === 'ended' ? this.renderResultModalHtml() : ''}

        
        <div id="sc-promotion-modal" class="sc-modal-overlay" style="display: none;"></div>
      </div>
    `;

    this.renderBoardOnly();
    this.renderChatList();
    this.attachEvents();
  }

  renderBoardOnly() {
    const boardEl = document.getElementById('sc-board-container');
    if (!boardEl || !this.snapshot) return;

    const chess = createChessInstance(this.snapshot.fen);
    const ranks = this.isFlipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const files = this.isFlipped ? ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

    let html = '<div class="sc-board-grid">';

    for (const rank of ranks) {
      for (const file of files) {
        const sq = `${file}${rank}`;
        const isDark = (file.charCodeAt(0) - 97 + rank) % 2 === 0;
        const squareClass = isDark ? 'sc-sq-dark' : 'sc-sq-light';

        const piece = chess.get(sq);
        const isSelected = this.selectedSquare === sq;
        const isLegalDest = this.legalDestinations.includes(sq);
        const isLastMove = this.lastMoveSquares && (this.lastMoveSquares.from === sq || this.lastMoveSquares.to === sq);
        const isKingInCheck = this.snapshot.inCheck && piece && piece.type === 'k' && piece.color === this.snapshot.activeColor;
        const isPartnerHover = this.partnerHoverSquare === sq;

        let pieceSvg = '';
        if (piece) {
          pieceSvg = CHESS_PIECES_SVG[piece.color]?.[piece.type] || '';
        }

        html += `
          <div class="sc-square ${squareClass} ${isSelected ? 'sc-sq-selected' : ''} ${isLastMove ? 'sc-sq-last-move' : ''} ${isKingInCheck ? 'sc-sq-in-check' : ''}"
               data-sq="${sq}" role="button" aria-label="${sq}">
            ${(file === (this.isFlipped ? 'h' : 'a')) ? `<span class="sc-coord-rank">${rank}</span>` : ''}
            ${(rank === (this.isFlipped ? 8 : 1)) ? `<span class="sc-coord-file">${file}</span>` : ''}

            ${pieceSvg}

            ${isLegalDest && !piece ? `<div class="sc-dest-dot"></div>` : ''}
            ${isLegalDest && piece ? `<div class="sc-dest-ring"></div>` : ''}
            ${isPartnerHover ? `<div class="sc-partner-pulse" title="Partner is considering this square">${ICONS.sparkles}</div>` : ''}
          </div>
        `;
      }
    }

    html += '</div>';
    boardEl.innerHTML = html;

    boardEl.querySelectorAll('.sc-square').forEach(sqEl => {
      sqEl.addEventListener('click', () => {
        const sq = sqEl.dataset.sq;
        this.onSquareClick(sq);
      });
    });
  }

  renderPromotionModal(color = 'w') {
    const modalEl = document.getElementById('sc-promotion-modal');
    if (!modalEl) return;

    const pieces = [
      { type: 'q', name: 'Queen' },
      { type: 'n', name: 'Knight' },
      { type: 'r', name: 'Rook' },
      { type: 'b', name: 'Bishop' }
    ];

    modalEl.style.display = 'flex';
    modalEl.innerHTML = `
      <div class="sc-promo-card">
        <h4 class="sc-promo-title">${ICONS.sparkles} Promote Your Pawn</h4>
        <p class="sc-promo-subtitle">Choose your grandmaster transformation:</p>
        <div class="sc-promo-choices">
          ${pieces.map(p => `
            <button type="button" class="sc-promo-btn" data-promo="${p.type}" title="${p.name}">
              ${CHESS_PIECES_SVG[color][p.type]}
              <span>${p.name}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    modalEl.querySelectorAll('.sc-promo-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const promo = btn.dataset.promo;
        modalEl.style.display = 'none';
        if (this.pendingPromotion) {
          const { from, to } = this.pendingPromotion;
          this.pendingPromotion = null;
          this.executeMove(from, to, promo);
        }
      });
    });
  }

  renderResultModalHtml() {
    const snap = this.snapshot;
    let title = 'Game Finished';
    let subtitle = 'A wonderful match together.';
    let icon = ICONS.trophy;

    if (snap.resultReason === 'checkmate') {
      title = `${snap.winnerName || 'Winner'} Achieves Checkmate!`;
      subtitle = 'A brilliant, romantic tactical duel.';
      icon = ICONS.trophy;
    } else if (snap.resultReason === 'timeout') {
      title = `Time Out! ${snap.winnerName || 'Winner'} Wins`;
      subtitle = 'Every second spent with you flies like a heartbeat.';
      icon = ICONS.clock;
    } else if (snap.resultReason === 'draw_agreement') {
      title = 'Draw by Mutual Agreement';
      subtitle = 'A harmonious, perfectly balanced soulmate match.';
      icon = ICONS.heart;
    } else if (snap.resultReason === 'stalemate') {
      title = 'Stalemate — A Gentle Draw';
      subtitle = 'No legal moves remain. Neither can part from each other!';
      icon = ICONS.sparkles;
    } else if (snap.resultReason === 'threefold_repetition') {
      title = 'Draw by Repetition';
      subtitle = 'The exact position repeated three times.';
      icon = ICONS.refresh;
    } else if (snap.resultReason === 'insufficient_material') {
      title = 'Draw — Insufficient Material';
      subtitle = 'Neither side has enough pieces to deliver checkmate.';
      icon = ICONS.sparkles;
    } else if (snap.resultReason === 'resignation') {
      title = `${snap.winnerName || 'Winner'} Wins by Resignation`;
      subtitle = 'A graceful bow to your lovely opponent.';
      icon = ICONS.heart;
    }

    return `
      <div class="sc-result-overlay">
        <div class="sc-result-card">
          <div class="sc-result-icon">${icon}</div>
          <h2 class="sc-result-title">${title}</h2>
          <p class="sc-result-desc">${subtitle}</p>
          <div class="sc-result-moves-count">Total Moves: ${snap.moves.length}</div>
          <div class="sc-result-actions">
            <button type="button" class="btn btn-primary" id="btn-sc-rematch">
              ${ICONS.refresh} Rematch &amp; Swap Colors
            </button>
            <button type="button" class="btn btn-outline" id="btn-sc-result-exit">
              Return to Games Hub
            </button>
          </div>
        </div>
      </div>
    `;
  }

  renderChatList() {
    const listEl = document.getElementById('sc-banter-history');
    if (!listEl || !this.snapshot?.chatMessages) return;

    listEl.innerHTML = this.snapshot.chatMessages.slice(-5).map(m => `
      <div class="sc-banter-bubble">
        <span class="sc-banter-sender">${escapeHtml(m.senderName)}:</span>
        <span class="sc-banter-body">${escapeHtml(m.body)}</span>
      </div>
    `).join('');
    listEl.scrollTop = listEl.scrollHeight;
  }

  attachEvents() {

    const flipBtn = document.getElementById('btn-sc-flip');
    if (flipBtn) {
      flipBtn.onclick = () => {
        this.isFlipped = !this.isFlipped;
        this.render();
      };
    }

    const muteBtn = document.getElementById('btn-sc-mute');
    if (muteBtn) {
      muteBtn.onclick = () => {
        this.isMuted = !this.isMuted;
        muteBtn.classList.toggle('muted', this.isMuted);
      };
    }

    const exitBtn = document.getElementById('btn-sc-exit');
    if (exitBtn) {
      exitBtn.onclick = () => {
        if (window.rasmalaiGoHome) window.rasmalaiGoHome();
        else this.gm.closeAndGoHome ? this.gm.closeAndGoHome() : this.gm.close();
      };
    }

    const homeBtn = document.getElementById('btn-sc-home');
    if (homeBtn) {
      homeBtn.onclick = () => {
        if (window.rasmalaiGoHome) window.rasmalaiGoHome();
        else this.gm.closeAndGoHome ? this.gm.closeAndGoHome() : this.gm.close();
      };
    }

    const drawBtn = document.getElementById('btn-sc-draw');
    if (drawBtn) {
      drawBtn.onclick = () => this.offerDraw();
    }

    const resignBtn = document.getElementById('btn-sc-resign');
    if (resignBtn) {
      resignBtn.onclick = () => this.resignGame();
    }

    const acceptDrawBtn = document.getElementById('btn-accept-draw');
    if (acceptDrawBtn) {
      acceptDrawBtn.onclick = () => this.respondDraw(true);
    }
    const declineDrawBtn = document.getElementById('btn-decline-draw');
    if (declineDrawBtn) {
      declineDrawBtn.onclick = () => this.respondDraw(false);
    }

    const rematchBtn = document.getElementById('btn-sc-rematch');
    if (rematchBtn) {
      rematchBtn.onclick = () => this.rematchGame();
    }
    const resultExitBtn = document.getElementById('btn-sc-result-exit');
    if (resultExitBtn) {
      resultExitBtn.onclick = () => {
        if (window.rasmalaiGoHome) window.rasmalaiGoHome();
        else this.gm.closeAndGoHome ? this.gm.closeAndGoHome() : this.gm.close();
      };
    }

    this.container.querySelectorAll('.sc-chip-btn').forEach(chip => {
      chip.addEventListener('click', () => {
        const msg = chip.dataset.msg;
        this.sendCheer(msg);
      });
    });
  }

  showToast(msg) {
    if (this.app && typeof this.app.showToastNotification === 'function') {
      this.app.showToastNotification({
        icon: ICONS.chess || ICONS.sparkles,
        title: 'Speed Chess',
        body: msg
      });
    }
  }
}
