import { sounds } from './audio.js';
import { ICONS } from './icons.js';
import {
  toCoords,
  getRowIndices,
  getColIndices,
  getBoxIndices,
  getPeerIndices,
  validateCellInput,
  getCellConflicts,
  isBoardComplete,
  generateHint,
  getPuzzleById,
  getRandomPuzzleByDifficulty,
  PUZZLE_CATALOG,
  DIFFICULTIES,
  MODES,
  UI_COPY
} from './miniSudokuEngine.js';

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class MiniSudokuGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = gameManager.container;

    this.msRoomId = null;
    this.snapshot = null;
    this.pollInterval = null;
    this.timerInterval = null;
    this.elapsedSeconds = 0;
    this.isPaused = false;

    this.selectedCellIndex = null;
    this.partnerSelectedCellIndex = null;
    this.showConflictHighlights = true;
    this.localFeedback = null;
    this.toastTimer = null;

    this.isSoloMode = false;
    this.soloPuzzle = null;
    this.soloBoard = null;
    this.soloGivens = null;
    this.soloRevision = 0;
    this.soloMoveCount = 0;
    this.soloHintCount = 0;
    this.soloMovesHistory = [];
    this.soloDifficulty = DIFFICULTIES.EASY;

    this.quickChatChips = [
      "You're a genius!",
      "Check Row 2!",
      "We got this!",
      "Look at Box 1!",
      "Almost there, lovebug!",
      "Take your time!"
    ];

    this._handleKeyDown = (e) => this.onKeyDown(e);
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
        if (parsed?.room && parsed.room[field]) return parsed.room[field];
      }
    } catch (e) {}
    return '';
  }

  async start() {
    this.cleanupListeners();
    this.isSoloMode = false;
    this.localFeedback = null;
    this.partnerSelectedCellIndex = null;
    this.isPaused = false;
    this.elapsedSeconds = 0;

    this.container.innerHTML = `
      <div class="ms-loading-state">
        <div class="ms-puzzle-spinner">${ICONS.sparkles}</div>
        <h3>Opening Mini Sudoku</h3>
        <p>Connecting your shared 4×4 date-night puzzle...</p>
      </div>
    `;

    this.gm.realtimeHandler = (actionData) => this.handleIncomingWsEvent(actionData);
    window.addEventListener('keydown', this._handleKeyDown);

    if (!this.coupleRoomId || (this.gm.syncRole == null && !this.app.isAuthorized())) {
      this.initSoloPractice();
      return;
    }

    try {
      await this.initOrFetchRoom();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
      this.startPolling();
      this.startTimer();
    } catch (err) {
      console.warn('Mini Sudoku room init failed, falling back to Solo Practice mode:', err);
      this.initSoloPractice();
    }
  }

  startSolo(difficulty = DIFFICULTIES.EASY, puzzleId = null) {
    this.cleanupListeners();
    this.isSoloMode = true;
    this.localFeedback = null;
    this.partnerSelectedCellIndex = null;
    this.isPaused = false;
    this.elapsedSeconds = 0;

    window.addEventListener('keydown', this._handleKeyDown);
    this.initSoloPractice(difficulty, puzzleId);
  }

  close() {
    document.querySelectorAll?.('.ms-dialog-overlay').forEach(el => el.remove());
    this.cleanupListeners();
    this.stopPolling();
    this.stopTimer();
    this.gm.realtimeHandler = null;
  }

  cleanupListeners() {
    window.removeEventListener('keydown', this._handleKeyDown);
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  async initOrFetchRoom(puzzleId = null, difficulty = 'easy') {
    const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/mini-sudoku/rooms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`,
        'X-Session-Token': this.token
      },
      body: JSON.stringify({
        coupleRoomId: this.coupleRoomId,
        puzzleId,
        difficulty,
        mode: 'solve_together'
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Failed to initialize Mini Sudoku room');
    }

    this.snapshot = await res.json();
    this.msRoomId = this.snapshot.roomId;

    this.selectFirstEmptyCell();
    this.renderCurrentState();
  }

  async refreshSnapshot() {
    if (!this.msRoomId || this.isSoloMode || this.isPaused) return;
    try {
      const res = await fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}`, {
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        }
      });
      if (res.ok) {
        const fresh = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
        const prevRev = this.snapshot?.revision;
        const prevStatus = this.snapshot?.status;
        const newRev = fresh?.revision;
        const newStatus = fresh?.status;

        this.snapshot = fresh;

        if (prevRev !== newRev || prevStatus !== newStatus) {
          this.renderCurrentState();
        }
      }
    } catch (err) {
      console.warn('Mini Sudoku snapshot refresh failed:', err);
    }
  }

  startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => this.refreshSnapshot(), 2200);
  }

  stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  startTimer() {
    this.stopTimer();
    this.timerInterval = setInterval(() => {
      if (!this.isPaused && !this.isCompleted()) {
        this.elapsedSeconds++;
        this.updateTimerDisplay();
      }
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  updateTimerDisplay() {
    const timerEl = document.getElementById('ms-timer-val');
    if (timerEl) {
      timerEl.textContent = this.formatTime(this.elapsedSeconds);
    }
  }

  formatTime(secs) {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  selectFirstEmptyCell() {
    const board = this.getBoard();
    if (!board) return;
    const firstEmpty = board.findIndex(val => val === null);
    this.selectedCellIndex = firstEmpty !== -1 ? firstEmpty : 0;
  }

  handleIncomingWsEvent(actionData) {
    if (!actionData) return;
    const type = actionData.type || actionData.action;

    switch (type) {
      case 'MINI_SUDOKU_ROOM_STATE':
        if (actionData.snapshot && actionData.snapshot.roomId === this.msRoomId) {
          this.snapshot = actionData.snapshot;
          this.renderCurrentState();
        }
        break;

      case 'MINI_SUDOKU_MOVE_APPLIED':
        if (actionData.msRoomId === this.msRoomId) {
          sounds.playPop();
          if (actionData.snapshot) {
            this.snapshot = actionData.snapshot;
          } else if (this.snapshot) {
            this.snapshot.board[actionData.cellIndex] = actionData.value;
            this.snapshot.revision = actionData.revision;
            this.snapshot.moveCount = (this.snapshot.moveCount || 0) + 1;
          }
          if (actionData.actorId !== this.myParticipantId) {
            this.showToast(`${actionData.actorName || 'Partner'} placed a ${actionData.value}!`, 'info');
          }
          this.renderCurrentState();
        }
        break;

      case 'MINI_SUDOKU_MOVE_REVERTED':
        if (actionData.msRoomId === this.msRoomId) {
          sounds.playPop();
          if (actionData.snapshot) {
            this.snapshot = actionData.snapshot;
          } else if (this.snapshot) {
            this.snapshot.board[actionData.cellIndex] = actionData.revertedValue;
            this.snapshot.revision = actionData.revision;
          }
          if (actionData.revertedBy !== this.myParticipantId) {
            this.showToast(`${actionData.revertedByName || 'Partner'} undid the last move.`, 'info');
          }
          this.renderCurrentState();
        }
        break;

      case 'MINI_SUDOKU_PRESENCE_UPDATED':
        if (actionData.participantId !== this.myParticipantId) {
          this.partnerSelectedCellIndex = actionData.selectedCellIndex;
          this.updatePartnerPresenceUI(actionData.selectedCellIndex, actionData.participantName);
        }
        break;

      case 'MINI_SUDOKU_COMPLETED':
        if (actionData.msRoomId === this.msRoomId) {
          sounds.playChime();
          if (actionData.snapshot) this.snapshot = actionData.snapshot;
          if (this.snapshot) this.snapshot.status = 'completed';
          this.renderCurrentState();
          this.triggerCompletionCelebration();
        }
        break;

      case 'MINI_SUDOKU_RESET':
        if (actionData.msRoomId === this.msRoomId) {
          sounds.playPop();
          if (actionData.snapshot) this.snapshot = actionData.snapshot;
          this.selectedCellIndex = 0;
          this.elapsedSeconds = 0;
          this.showToast(`${actionData.resetByName || 'Partner'} refreshed the puzzle!`, 'info');
          this.renderCurrentState();
        }
        break;

      case 'MINI_SUDOKU_MODE_CHANGED':
        if (actionData.msRoomId === this.msRoomId) {
          if (actionData.snapshot) this.snapshot = actionData.snapshot;
          this.showToast(`Game mode set to: ${actionData.mode === 'take_turns' ? 'Take Turns' : 'Solve Together'}`, 'info');
          this.renderCurrentState();
        }
        break;

      case 'MINI_SUDOKU_CHAT_MESSAGE':
        if (actionData.msRoomId === this.msRoomId && actionData.message) {
          sounds.playPop();
          this.showPartnerCheer(actionData.message.senderName, actionData.message.body);
        }
        break;
    }
  }

  broadcastPresence(cellIndex) {
    if (this.isSoloMode) return;

    if (this.app?.ws && this.app?.wsConnected) {
      this.app.ws.send(JSON.stringify({
        type: 'MINI_SUDOKU_PRESENCE',
        selectedCellIndex: cellIndex
      }));
    } else if (this.msRoomId) {
      fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}/presence`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({ selectedCellIndex: cellIndex })
      }).catch(() => {});
    }
  }

  initSoloPractice(difficulty = DIFFICULTIES.EASY, puzzleId = null) {
    this.isSoloMode = true;
    this.soloDifficulty = difficulty;
    this.soloPuzzle = puzzleId ? getPuzzleById(puzzleId) : getRandomPuzzleByDifficulty(difficulty);
    this.soloBoard = [...this.soloPuzzle.givens];
    this.soloGivens = [...this.soloPuzzle.givens];
    this.soloRevision = 0;
    this.soloMoveCount = 0;
    this.soloHintCount = 0;
    this.soloMovesHistory = [];
    this.elapsedSeconds = 0;

    this.selectFirstEmptyCell();
    this.renderCurrentState();
    this.startTimer();
  }

  getBoard() {
    return this.isSoloMode ? this.soloBoard : (this.snapshot?.board || []);
  }

  getGivens() {
    return this.isSoloMode ? this.soloGivens : (this.snapshot?.givens || []);
  }

  getSolution() {
    return this.isSoloMode ? this.soloPuzzle.solution : (this.snapshot?.solution || null);
  }

  getPuzzleTitle() {
    if (this.isSoloMode) return this.soloPuzzle?.title || 'Solo Puzzle';
    return this.snapshot?.puzzleTitle || 'Mini Sudoku';
  }

  getDifficulty() {
    if (this.isSoloMode) return this.soloDifficulty;
    return this.snapshot?.difficulty || 'easy';
  }

  getMode() {
    if (this.isSoloMode) return 'solve_together';
    return this.snapshot?.mode || 'solve_together';
  }

  isCompleted() {
    if (this.isSoloMode) {
      return isBoardComplete(this.soloBoard, this.soloPuzzle.solution);
    }
    return this.snapshot?.status === 'completed';
  }

  isMyTurn() {
    if (this.isSoloMode) return true;
    if (this.snapshot?.mode !== 'take_turns') return true;
    return !!this.snapshot?.isMyTurn;
  }

  selectCell(index) {
    if (index < 0 || index >= 16) return;
    this.selectedCellIndex = index;
    sounds.playPop();
    this.broadcastPresence(index);
    this.renderGridOnly();
  }

  async inputNumber(value) {
    if (this.selectedCellIndex === null) {
      this.showToast('Select an empty tile first, cutie!', 'info');
      return;
    }

    const index = this.selectedCellIndex;
    const givens = this.getGivens();

    const valResult = validateCellInput(index, value, givens);
    if (!valResult.valid) {
      sounds.playPop();
      this.showToast(valResult.message, 'conflict');
      return;
    }

    if (!this.isMyTurn() && value !== null) {
      sounds.playPop();
      this.showToast("It's your partner's turn to place a number!", 'info');
      return;
    }

    sounds.playPop();

    if (this.isSoloMode) {
      const prevVal = this.soloBoard[index];
      this.soloBoard[index] = value;
      this.soloRevision++;
      this.soloMoveCount++;
      this.soloMovesHistory.push({ cellIndex: index, value, previousValue: prevVal });

      const conflicts = getCellConflicts(this.soloBoard, index, value);
      if (conflicts.hasConflict && this.showConflictHighlights) {
        this.showToast(conflicts.message, 'conflict', conflicts);
      }

      if (isBoardComplete(this.soloBoard, this.soloPuzzle.solution)) {
        sounds.playChime();
        this.triggerCompletionCelebration();
      }

      this.renderCurrentState();
      return;
    }

    const board = this.getBoard();
    const prevVal = board[index];
    const expectedRevision = this.snapshot?.revision || 0;
    const moveId = 'msmv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

    board[index] = value;
    const conflicts = getCellConflicts(board, index, value);
    if (conflicts.hasConflict && this.showConflictHighlights) {
      this.showToast(conflicts.message, 'conflict', conflicts);
    }
    this.renderGridOnly();

    try {
      const res = await fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}/move`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({
          moveId,
          cellIndex: index,
          value,
          expectedRevision
        })
      });

      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
      if (!res.ok) {
        if (data.error === 'STALE_REVISION') {
          this.showToast(data.message, 'info');
          if (data.snapshot) this.snapshot = data.snapshot;
        } else {
          this.showToast(data.message || 'Move could not be placed', 'conflict');
          board[index] = prevVal;
        }
        this.renderCurrentState();
        return;
      }

      if (data.snapshot) {
        this.snapshot = data.snapshot;
      }

      if (data.isComplete) {
        sounds.playChime();
        this.triggerCompletionCelebration();
      }

      this.renderCurrentState();
    } catch (err) {
      console.warn('Move submission network error:', err);
      this.showToast('Reconnecting... your game is safe!', 'info');
      this.refreshSnapshot();
    }
  }

  eraseSelectedCell() {
    this.inputNumber(null);
  }

  async triggerUndo() {
    sounds.playPop();

    if (this.isSoloMode) {
      if (this.soloMovesHistory.length === 0) {
        this.showToast('No moves to undo yet!', 'info');
        return;
      }
      const last = this.soloMovesHistory.pop();
      this.soloBoard[last.cellIndex] = last.previousValue;
      this.soloRevision++;
      this.renderCurrentState();
      this.showToast('Move undone', 'info');
      return;
    }

    try {
      const res = await fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}/undo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        }
      });
      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
      if (!res.ok || !data.success) {
        this.showToast(data.message || 'No moves to undo!', 'info');
        return;
      }
      if (data.snapshot) this.snapshot = data.snapshot;
      this.showToast('Move undone', 'info');
      this.renderCurrentState();
    } catch (err) {
      this.showToast('Undo failed. Syncing...', 'info');
      this.refreshSnapshot();
    }
  }

  async requestHint(type = 'nudge') {
    sounds.playChime();

    if (this.isSoloMode) {
      const hint = generateHint(this.soloBoard, this.soloGivens, this.soloPuzzle.solution);
      if (!hint.available) {
        this.showToast(hint.message, 'info');
        return;
      }
      this.soloHintCount++;

      if (type === 'reveal') {
        this.soloBoard[hint.cellIndex] = hint.targetValue;
        this.soloRevision++;
        this.selectedCellIndex = hint.cellIndex;
        this.showToast(hint.reveal, 'success');
        if (isBoardComplete(this.soloBoard, this.soloPuzzle.solution)) {
          this.triggerCompletionCelebration();
        }
      } else {
        this.selectedCellIndex = hint.cellIndex;
        this.showHintModal(hint.nudge, hint.cellIndex, hint.targetValue);
      }
      this.renderCurrentState();
      return;
    }

    try {
      const res = await fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}/hint`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({ type })
      });
      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
      if (!res.ok || !data.available) {
        this.showToast(data.message || 'All filled!', 'info');
        return;
      }

      if (data.snapshot) this.snapshot = data.snapshot;

      if (type === 'reveal') {
        this.selectedCellIndex = data.cellIndex;
        this.showToast(data.reveal, 'success');
        if (data.isComplete) {
          this.triggerCompletionCelebration();
        }
      } else {
        this.selectedCellIndex = data.cellIndex;
        this.showHintModal(data.nudge, data.cellIndex, data.targetValue);
      }
      this.renderCurrentState();
    } catch (err) {
      this.showToast('Hint request failed', 'info');
    }
  }

  showHintModal(nudgeText, cellIndex, targetValue) {
    const coords = toCoords(cellIndex);
    const modal = document.createElement('div');
    modal.className = 'ms-dialog-overlay';
    modal.innerHTML = `
      <div class="ms-dialog-card">
        <div class="ms-dialog-header">
          <span class="ms-badge-sparkle">${ICONS.bulb} Cozy Clue</span>
          <button class="ms-dialog-close" id="btn-close-hint">${ICONS.cross}</button>
        </div>
        <p class="ms-dialog-body">${nudgeText}</p>
        <p class="ms-dialog-subtext">Focusing on Row ${coords.row + 1}, Column ${coords.col + 1}</p>
        <div class="ms-dialog-actions">
          <button class="btn btn-outline btn-sm" id="btn-got-it">Got it, thanks!</button>
          <button class="btn btn-primary btn-sm" id="btn-reveal-now">Reveal Number (${targetValue})</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.querySelector('#btn-close-hint').onclick = close;
    modal.querySelector('#btn-got-it').onclick = close;
    modal.querySelector('#btn-reveal-now').onclick = () => {
      close();
      this.inputNumber(targetValue);
    };
  }

  async confirmResetPuzzle() {
    const modal = document.createElement('div');
    modal.className = 'ms-dialog-overlay';
    modal.innerHTML = `
      <div class="ms-dialog-card">
        <div class="ms-dialog-header">
          <span class="ms-badge-sparkle">${ICONS.refresh} Restart Puzzle</span>
          <button class="ms-dialog-close" id="btn-close-reset">${ICONS.cross}</button>
        </div>
        <p class="ms-dialog-body">${this.isSoloMode ? 'Restart this puzzle with a clean board?' : 'Restart this puzzle together with your partner?'}</p>
        <div class="ms-dialog-actions">
          <button class="btn btn-outline btn-sm" id="btn-cancel-reset">Keep Playing</button>
          <button class="btn btn-primary btn-sm" id="btn-do-reset">Yes, Reset Board</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.querySelector('#btn-close-reset').onclick = close;
    modal.querySelector('#btn-cancel-reset').onclick = close;
    modal.querySelector('#btn-do-reset').onclick = async () => {
      close();
      sounds.playPop();
      if (this.isSoloMode) {
        this.soloBoard = [...this.soloGivens];
        this.soloMovesHistory = [];
        this.soloMoveCount = 0;
        this.soloHintCount = 0;
        this.elapsedSeconds = 0;
        this.renderCurrentState();
        this.showToast('Board reset to starting clues!', 'info');
      } else {
        try {
          const res = await fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}/reset`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${this.token}`,
              'X-Session-Token': this.token
            }
          });
          const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
          if (data.snapshot) this.snapshot = data.snapshot;
          this.elapsedSeconds = 0;
          this.showToast('Board reset to starting clues!', 'info');
          this.renderCurrentState();
        } catch (e) {
          this.showToast('Reset failed', 'info');
        }
      }
    };
  }

  showPuzzleCatalogModal() {
    const modal = document.createElement('div');
    modal.className = 'ms-dialog-overlay';
    modal.innerHTML = `
      <div class="ms-dialog-card ms-catalog-card">
        <div class="ms-dialog-header">
          <span class="ms-badge-sparkle">${ICONS.puzzle} Choose a Puzzle</span>
          <button class="ms-dialog-close" id="btn-close-catalog">${ICONS.cross}</button>
        </div>
        <p class="ms-dialog-subtext">Select a curated 4×4 board with cozy, pre-tested difficulty:</p>
        <div class="ms-catalog-list">
          ${PUZZLE_CATALOG.map(p => `
            <div class="ms-catalog-item" data-id="${p.puzzleId}">
              <div class="ms-catalog-info">
                <h4>${p.title}</h4>
                <p>${p.description}</p>
                <div class="ms-catalog-badges">
                  <span class="ms-diff-badge ms-diff-${p.difficulty}">${p.difficulty.toUpperCase()}</span>
                  <span class="ms-clue-badge">${p.clueCount} Clues</span>
                </div>
              </div>
              <button class="btn btn-primary btn-sm btn-pick-puzzle" data-id="${p.puzzleId}">Play</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.querySelector('#btn-close-catalog').onclick = close;
    modal.querySelectorAll('.btn-pick-puzzle').forEach(btn => {
      btn.onclick = async () => {
        const puzzleId = btn.dataset.id;
        close();
        sounds.playPop();
        if (this.isSoloMode) {
          this.initSoloPractice(DIFFICULTIES.EASY, puzzleId);
        } else {
          try {
            const res = await fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}/reset`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.token}`,
                'X-Session-Token': this.token
              },
              body: JSON.stringify({ newPuzzleId: puzzleId })
            });
            const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
            if (data.snapshot) this.snapshot = data.snapshot;
            this.elapsedSeconds = 0;
            this.renderCurrentState();
          } catch (e) {
            this.showToast('Failed to switch puzzle', 'info');
          }
        }
      };
    });
  }

  async toggleGameMode() {
    if (this.isSoloMode) {
      this.showToast('Connect with your person in a couple space to take turns!', 'info');
      return;
    }

    const currentMode = this.getMode();
    const newMode = (currentMode === 'solve_together') ? 'take_turns' : 'solve_together';
    sounds.playPop();

    try {
      const res = await fetch(`/api/games/mini-sudoku/rooms/${this.msRoomId}/mode`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`,
          'X-Session-Token': this.token
        },
        body: JSON.stringify({ mode: newMode })
      });
      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'mini_sudoku') return;
      if (data.snapshot) this.snapshot = data.snapshot;
      this.showToast(`Mode switched to: ${newMode === 'take_turns' ? 'Take Turns' : 'Solve Together'}`, 'info');
      this.renderCurrentState();
    } catch (e) {
      this.showToast('Mode change failed', 'info');
    }
  }

  async sendCheerMessage(text) {
    sounds.playPop();
    this.showToast(`Sent: "${text}"`, 'info');

    if (!this.isSoloMode && this.msRoomId) {
      try {
        await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/mini-sudoku/rooms/${this.msRoomId}/chat`, {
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
  }

  showPartnerCheer(senderName, text) {
    const cheerBanner = document.createElement('div');
    cheerBanner.className = 'ms-cheer-toast';
    cheerBanner.innerHTML = `
      <div class="ms-cheer-content">
        <span class="ms-cheer-sender">${escapeHtml(senderName)} says:</span>
        <span class="ms-cheer-text">"${escapeHtml(text)}"</span>
      </div>
    `;
    document.body.appendChild(cheerBanner);
    setTimeout(() => cheerBanner.classList.add('active'), 10);
    setTimeout(() => {
      cheerBanner.classList.remove('active');
      setTimeout(() => cheerBanner.remove(), 400);
    }, 4000);
  }

  onKeyDown(e) {

    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.key >= '1' && e.key <= '4') {
      e.preventDefault();
      this.inputNumber(parseInt(e.key, 10));
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      this.eraseSelectedCell();
      return;
    }

    if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      this.triggerUndo();
      return;
    }

    if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      this.requestHint('nudge');
      return;
    }

    if (this.selectedCellIndex === null) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        this.selectedCellIndex = 0;
        this.renderGridOnly();
      }
      return;
    }

    const coords = toCoords(this.selectedCellIndex);
    let r = coords.row;
    let c = coords.col;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      r = (r + 3) % 4;
      this.selectCell(r * 4 + c);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      r = (r + 1) % 4;
      this.selectCell(r * 4 + c);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      c = (c + 3) % 4;
      this.selectCell(r * 4 + c);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      c = (c + 1) % 4;
      this.selectCell(r * 4 + c);
    }
  }

  showToast(message, type = 'info', conflicts = null) {
    this.localFeedback = { message, type, conflicts };
    const toastEl = document.getElementById('ms-feedback-toast');
    if (toastEl) {
      toastEl.className = `ms-feedback-toast ms-toast-${type} active`;
      toastEl.textContent = message;
    }
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      const el = document.getElementById('ms-feedback-toast');
      if (el) el.classList.remove('active');
      this.localFeedback = null;
    }, 4500);
  }

  updatePartnerPresenceUI(cellIndex, partnerName) {
    const label = document.getElementById('ms-partner-presence-label');
    if (label) {
      const safePartnerName = escapeHtml(partnerName || 'Partner');
      if (cellIndex !== null && cellIndex !== undefined) {
        const coords = toCoords(cellIndex);
        label.innerHTML = `<span class="ms-presence-dot"></span>${safePartnerName} is looking at Row ${coords.row + 1}, Col ${coords.col + 1}`;
      } else {
        label.innerHTML = `<span class="ms-presence-dot"></span>${safePartnerName} is ready`;
      }
    }
    this.renderGridOnly();
  }

  renderCurrentState() {
    const board = this.getBoard();
    const givens = this.getGivens();
    const puzzleTitle = this.getPuzzleTitle();
    const difficulty = this.getDifficulty();
    const mode = this.getMode();
    const isComplete = this.isCompleted();
    const myTurn = this.isMyTurn();

    const isTakeTurns = (mode === 'take_turns');
    const modeLabel = isTakeTurns ? 'Take Turns' : 'Solve Together';
    const turnMessage = isTakeTurns
      ? (myTurn ? "Your turn, cutie — place a number!" : `${this.partnerDisplayName}'s turn to place a number...`)
      : "Cooperative mode — place numbers together!";

    this.container.innerHTML = `
      <div class="ms-app-wrapper ${isComplete ? 'ms-game-completed' : ''}">

        
        <div class="ms-header-row">
          <div class="ms-header-left">
            <button class="ms-puzzle-badge-btn" id="btn-open-catalog" title="Choose Puzzle">
              <span class="ms-pill-accent">${ICONS.puzzle} ${difficulty.toUpperCase()}</span>
              <span class="ms-puzzle-title-text">${puzzleTitle}</span>
              <span class="ms-badge-arrow">${ICONS.arrowDown}</span>
            </button>
            <button class="ms-mode-pill-btn" id="btn-toggle-mode" title="Toggle Mode">
              ${modeLabel}
            </button>
          </div>

          <div class="ms-header-right">
            <div class="ms-stat-pill" title="Elapsed Time">
              ${ICONS.clock} <span id="ms-timer-val">${this.formatTime(this.elapsedSeconds)}</span>
            </div>
            <div class="ms-stat-pill" title="Move Count">
              <span id="ms-moves-val">${this.isSoloMode ? this.soloMoveCount : (this.snapshot?.moveCount || 0)}</span> moves
            </div>
          </div>
        </div>

        
        <div class="ms-presence-bar">
          <div class="ms-presence-left" id="ms-partner-presence-label">
            ${this.isSoloMode
              ? `<span class="ms-presence-dot solo"></span>Solo Practice Mode`
              : `<span class="ms-presence-dot"></span>${this.partnerDisplayName} is connected`}
          </div>
          <div class="ms-turn-indicator ${isTakeTurns ? (myTurn ? 'my-turn' : 'partner-turn') : 'coop'}">
            ${turnMessage}
          </div>
        </div>

        
        <div class="ms-board-container" id="ms-board-container">
          ${this.generateGridHtml()}
        </div>

        
        <div id="ms-feedback-toast" class="ms-feedback-toast ${this.localFeedback ? 'active ms-toast-' + this.localFeedback.type : ''}">
          ${this.localFeedback ? this.localFeedback.message : ''}
        </div>

        
        <div class="ms-numpad-container">
          <div class="ms-numpad-grid">
            <button class="ms-num-btn ms-num-1" data-val="1" aria-label="Place 1">
              <span class="ms-num-digit">1</span>
            </button>
            <button class="ms-num-btn ms-num-2" data-val="2" aria-label="Place 2">
              <span class="ms-num-digit">2</span>
            </button>
            <button class="ms-num-btn ms-num-3" data-val="3" aria-label="Place 3">
              <span class="ms-num-digit">3</span>
            </button>
            <button class="ms-num-btn ms-num-4" data-val="4" aria-label="Place 4">
              <span class="ms-num-digit">4</span>
            </button>
          </div>
        </div>

        
        <div class="ms-actions-toolbar">
          <button class="ms-tool-btn" id="btn-ms-erase" title="Erase Cell [Del]">
            <span class="ms-tool-icon">${ICONS.eraser}</span>
            <span class="ms-tool-text">Erase</span>
          </button>
          <button class="ms-tool-btn" id="btn-ms-undo" title="Undo Move [Z]">
            <span class="ms-tool-icon">${ICONS.undo}</span>
            <span class="ms-tool-text">Undo</span>
          </button>
          <button class="ms-tool-btn ms-hint-btn" id="btn-ms-hint" title="Request Hint [H]">
            <span class="ms-tool-icon">${ICONS.bulb}</span>
            <span class="ms-tool-text">Hint</span>
          </button>
          <button class="ms-tool-btn" id="btn-ms-reset" title="Restart Board">
            <span class="ms-tool-icon">${ICONS.refresh}</span>
            <span class="ms-tool-text">Reset</span>
          </button>
        </div>

        
        <div class="ms-cheer-chips-row">
          <span class="ms-cheer-label">Cheer:</span>
          ${this.quickChatChips.map(c => `
            <button class="ms-cheer-pill" data-text="${c}">${c}</button>
          `).join('')}
        </div>

      </div>
    `;

    this.bindEvents();

    if (isComplete) {
      this.triggerCompletionCelebration();
    }
  }

  generateGridHtml() {
    const board = this.getBoard();
    const givens = this.getGivens();
    const selectedIdx = this.selectedCellIndex;
    const partnerIdx = this.partnerSelectedCellIndex;

    let selectedCoords = selectedIdx !== null ? toCoords(selectedIdx) : null;
    let peerIndices = selectedIdx !== null ? new Set(getPeerIndices(selectedIdx)) : new Set();

    let html = `<div class="ms-grid-4x4" role="grid" aria-label="Mini Sudoku 4x4 Grid">`;

    for (let i = 0; i < 16; i++) {
      const val = board[i];
      const isGiven = (givens[i] !== null && givens[i] !== undefined);
      const isSelected = (i === selectedIdx);
      const isPartnerSelected = (i === partnerIdx);
      const isPeer = peerIndices.has(i);
      const coords = toCoords(i);

      let cellClasses = ['ms-cell'];
      if (isGiven) cellClasses.push('ms-cell-given');
      if (val !== null) cellClasses.push('ms-cell-filled');
      if (isSelected) cellClasses.push('ms-cell-selected');
      if (isPartnerSelected) cellClasses.push('ms-cell-partner-selected');
      if (isPeer && !isSelected) cellClasses.push('ms-cell-peer');

      if (coords.col === 1) cellClasses.push('ms-border-right-thick');
      if (coords.row === 1) cellClasses.push('ms-border-bottom-thick');

      const digitClass = val ? `ms-digit-${val}` : '';

      html += `
        <div class="${cellClasses.join(' ')} ${digitClass}"
             data-index="${i}"
             role="gridcell"
             tabindex="0"
             aria-rowindex="${coords.row + 1}"
             aria-colindex="${coords.col + 1}"
             aria-label="Row ${coords.row + 1}, Column ${coords.col + 1}, ${val ? 'Number ' + val : 'Empty'}${isGiven ? ', Starting Clue' : ''}">

          ${isPartnerSelected ? `
            <div class="ms-partner-tag" title="${this.partnerDisplayName}'s selection">
              ${ICONS.heart}
            </div>
          ` : ''}

          <div class="ms-cell-content">
            ${val !== null ? `<span class="ms-number-glyph">${val}</span>` : ''}
          </div>

          ${isGiven ? `<span class="ms-given-lock">${ICONS.lock}</span>` : ''}
        </div>
      `;
    }

    html += `</div>`;
    return html;
  }

  renderGridOnly() {
    const container = document.getElementById('ms-board-container');
    if (container) {
      container.innerHTML = this.generateGridHtml();
      this.bindGridEvents();
    }
  }

  bindEvents() {
    this.bindGridEvents();

    this.container.querySelectorAll('.ms-num-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = parseInt(btn.dataset.val, 10);
        this.inputNumber(val);
      });
    });

    const eraseBtn = this.container.querySelector('#btn-ms-erase');
    if (eraseBtn) eraseBtn.addEventListener('click', () => this.eraseSelectedCell());

    const undoBtn = this.container.querySelector('#btn-ms-undo');
    if (undoBtn) undoBtn.addEventListener('click', () => this.triggerUndo());

    const hintBtn = this.container.querySelector('#btn-ms-hint');
    if (hintBtn) hintBtn.addEventListener('click', () => this.requestHint('nudge'));

    const resetBtn = this.container.querySelector('#btn-ms-reset');
    if (resetBtn) resetBtn.addEventListener('click', () => this.confirmResetPuzzle());

    const catalogBtn = this.container.querySelector('#btn-open-catalog');
    if (catalogBtn) catalogBtn.addEventListener('click', () => this.showPuzzleCatalogModal());

    const modeBtn = this.container.querySelector('#btn-toggle-mode');
    if (modeBtn) modeBtn.addEventListener('click', () => this.toggleGameMode());

    this.container.querySelectorAll('.ms-cheer-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        this.sendCheerMessage(btn.dataset.text);
      });
    });
  }

  bindGridEvents() {
    this.container.querySelectorAll('.ms-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const idx = parseInt(cell.dataset.index, 10);
        this.selectCell(idx);
      });
    });
  }

  triggerCompletionCelebration() {
    this.stopTimer();
    if (typeof this.app?.fireConfetti === 'function') {
      this.app.fireConfetti();
    }

    const timeFormatted = this.formatTime(this.elapsedSeconds);
    const moves = this.isSoloMode ? this.soloMoveCount : (this.snapshot?.moveCount || 0);
    const hints = this.isSoloMode ? this.soloHintCount : (this.snapshot?.hintCount || 0);

    const modal = document.createElement('div');
    if (document.querySelector('.ms-celebration-overlay')) return;
    modal.className = 'ms-dialog-overlay ms-celebration-overlay';
    modal.innerHTML = `
      <div class="ms-dialog-card ms-celebration-card">
        <div class="ms-celebration-badge">${ICONS.sparkles} ${ICONS.heart} ${ICONS.trophy}</div>
        <h2 class="ms-celebration-title">${UI_COPY.SOLVED_TITLE}</h2>
        <p class="ms-celebration-subtitle">${UI_COPY.SOLVED_SUBTITLE}</p>

        <div class="ms-stats-grid">
          <div class="ms-stat-card">
            <span class="ms-stat-icon">${ICONS.clock}</span>
            <span class="ms-stat-number">${timeFormatted}</span>
            <span class="ms-stat-desc">Time Taken</span>
          </div>
          <div class="ms-stat-card">
            <span class="ms-stat-icon">${ICONS.sparkles}</span>
            <span class="ms-stat-number">${moves}</span>
            <span class="ms-stat-desc">Moves Placed</span>
          </div>
          <div class="ms-stat-card">
            <span class="ms-stat-icon">${ICONS.bulb}</span>
            <span class="ms-stat-number">${hints}</span>
            <span class="ms-stat-desc">Hints Used</span>
          </div>
        </div>

        <div class="ms-dialog-actions ms-celebration-actions">
          <button class="btn btn-outline btn-sm" id="btn-ms-another">Play Another Puzzle</button>
          <button class="btn btn-primary btn-sm" id="btn-ms-dismiss">Return to Space</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector('#btn-ms-another').onclick = () => {
      modal.remove();
      this.showPuzzleCatalogModal();
    };

    modal.querySelector('#btn-ms-dismiss').onclick = () => {
      modal.remove();
      if (window.rasmalaiGoHome) window.rasmalaiGoHome();
      else if (this.gm?.closeAndGoHome) this.gm.closeAndGoHome();
      else this.gm.close();
    };
  }
}
