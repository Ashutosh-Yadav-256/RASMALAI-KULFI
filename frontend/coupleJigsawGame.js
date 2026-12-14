import { ICONS, getSvgIcon } from './icons.js';
import { sounds } from './audio.js';
import {
  JIGSAW_CATALOG,
  JIGSAW_PACKS,
  getJigsawPuzzleById,
  getJigsawPuzzlesByPack
} from './jigsawCatalog.js';
import {
  generateSeededLayout,
  getGridDimensions,
  calculateBoardGeometry,
  isWithinSnapTolerance,
  evaluatePiecePlacement,
  generatePieceSvgPath,
  computePuzzleStats
} from './coupleJigsawEngine.js';

export class CoupleJigsawGame {
  constructor(gameManager) {
    this.gameManager = gameManager;
    this.app = gameManager.app;
    this.container = gameManager.container;

    this.snapshot = null;
    this.selectedPack = 'all';
    this.searchQuery = '';
    this.filterEdgesOnly = false;
    this.peekActive = false;
    this.currentPieceCount = 24;
    this.currentMode = 'solve_together';
    this.activeDraggedPiece = null;
    this.partnerDragging = null;
    this.timerInterval = null;
    this.hintHighlight = null;
    this.isSoloMode = false;
    this.cachedImageObj = null;

    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
  }

  start() {
    this.isSoloMode = false;
    this.filterEdgesOnly = false;
    this.peekActive = false;
    this.hintHighlight = null;
    if (this.gameManager.restorePath) {
      const restore = this.gameManager.restorePath;
      fetch(restore, { headers: { Authorization: `Bearer ${this.app.state.room?.sessionToken}` } })
        .then(response => { if (!response.ok) throw new Error('Cannot restore puzzle'); return response.json(); })
        .then(snapshot => { if (this.gameManager.activeGame === 'jigsaw' && this.gameManager.restorePath === restore) { this.gameManager.restorePath = null; this.snapshot = snapshot; this.renderGameBoard(); } })
        .catch(() => { if (this.gameManager.activeGame === 'jigsaw') this.gameManager.showConnectionFailure(() => this.start()); });
      return;
    }
    this.snapshot = null;
    this.renderGallery();
  }

  startSolo() {
    this.isSoloMode = true;
    this.filterEdgesOnly = false;
    this.peekActive = false;
    this.hintHighlight = null;
    this.renderGallery();
  }

  close() {
    document.querySelectorAll('.cj-celebration-overlay').forEach(el => el.remove());
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    this.activeDraggedPiece = null;
    this.partnerDragging = null;
  }

  renderGallery() {
    if (!this.container) return;
    this.close();

    const packs = JIGSAW_PACKS;
    let puzzles = JIGSAW_CATALOG;

    if (this.selectedPack && this.selectedPack !== 'all') {
      puzzles = puzzles.filter(p => p.packId === this.selectedPack);
    }

    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase().trim();
      puzzles = puzzles.filter(p =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    }

    const currentPackObj = packs.find(p => p.id === this.selectedPack);
    const packHeading = currentPackObj ? currentPackObj.name : 'All 100 Romantic Puzzles';

    this.container.innerHTML = `
      <div class="cj-gallery-container">
        
        <div class="cj-gallery-header">
          <div class="cj-gallery-title-row">
            <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; margin-bottom: 4px;">
              <button type="button" class="btn btn-xs btn-outline" id="cj-gallery-home-btn" title="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())" style="border-radius: 12px; font-size: 11px; padding: 2px 8px; color: #fff; border-color: rgba(255,255,255,0.25);">
                ← Home
              </button>
              <div class="cj-brand-badge">${ICONS.puzzle} Couple Jigsaw</div>
              <button type="button" class="lh-exit-btn" id="cj-gallery-cross-btn" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())">
              ${ICONS.cross}
            </button>
            </div>
            <h2 class="cj-gallery-heading">Piece Memories Together</h2>
            <p class="cj-gallery-sub">100 curated romantic scenes to solve together in cozy harmony</p>
          </div>

          <div class="cj-gallery-actions">
            <button class="cj-btn-surprise" id="cj-btn-surprise">
              ${ICONS.sparkles} Surprise Us
            </button>
            <div class="cj-search-wrap">
              ${ICONS.search}
              <input type="text" id="cj-search-input" placeholder="Search 100 romantic scenes..." value="${this.sanitize(this.searchQuery)}"/>
            </div>
          </div>
        </div>

        
        <div class="cj-settings-banner">
          <div class="cj-setting-group">
            <span class="cj-setting-label">Mode:</span>
            <div class="cj-pill-selector" id="cj-mode-selector">
              <button class="cj-pill-btn ${this.currentMode === 'solve_together' ? 'active' : ''}" data-mode="solve_together">
                Solve Together
              </button>
              <button class="cj-pill-btn ${this.currentMode === 'take_turns' ? 'active' : ''}" data-mode="take_turns">
                Take Turns
              </button>
            </div>
          </div>

          <div class="cj-setting-group">
            <span class="cj-setting-label">Difficulty:</span>
            <div class="cj-pill-selector" id="cj-diff-selector">
              <button class="cj-pill-btn ${this.currentPieceCount === 12 ? 'active' : ''}" data-count="12">12 Easy</button>
              <button class="cj-pill-btn ${this.currentPieceCount === 24 ? 'active' : ''}" data-count="24">24 Cozy</button>
              <button class="cj-pill-btn ${this.currentPieceCount === 48 ? 'active' : ''}" data-count="48">48 Date Night</button>
              <button class="cj-pill-btn ${this.currentPieceCount === 96 ? 'active' : ''}" data-count="96">96 Challenge</button>
            </div>
          </div>
        </div>

        
        <div class="cj-pack-tabs" id="cj-pack-tabs">
          <button class="cj-pack-tab ${this.selectedPack === 'all' ? 'active' : ''}" data-pack="all">
            <span class="cj-pack-icon">${ICONS.sparkles}</span>
            <span class="cj-pack-name">All (100)</span>
          </button>
          ${packs.map(pk => `
            <button class="cj-pack-tab ${this.selectedPack === pk.id ? 'active' : ''}" data-pack="${pk.id}">
              <span class="cj-pack-icon">${getSvgIcon(pk.icon) || ICONS.heart}</span>
              <span class="cj-pack-name">${pk.name}</span>
              <span class="cj-pack-count">10</span>
            </button>
          `).join('')}
        </div>

        
        <div class="cj-grid-header">
          <h3 class="cj-pack-title">${packHeading}</h3>
          <span class="cj-results-count">${puzzles.length} puzzle${puzzles.length === 1 ? '' : 's'} available</span>
        </div>

        
        <div class="cj-puzzles-grid" id="cj-puzzles-grid">
          ${puzzles.map(pz => `
            <div class="cj-puzzle-card" data-puzzle-id="${pz.id}">
              <div class="cj-card-thumb-wrap">
                <img src="${pz.thumbnailUrl}" alt="${pz.altText}" class="cj-card-thumb" loading="lazy"/>
                <div class="cj-card-badge">${pz.packName}</div>
                <div class="cj-card-id">${pz.id}</div>
              </div>
              <div class="cj-card-content">
                <h4 class="cj-card-title">${pz.title}</h4>
                <p class="cj-card-desc">${pz.description}</p>
                <div class="cj-card-footer">
                  <span class="cj-piece-indicator">${this.currentPieceCount} pieces</span>
                  <button class="cj-btn-play" data-puzzle-id="${pz.id}">
                    Play Together ${ICONS.heart}
                  </button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const searchInput = document.getElementById('cj-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value;
        this.renderGallery();
      });
    }

    const surpriseBtn = document.getElementById('cj-btn-surprise');
    if (surpriseBtn) {
      surpriseBtn.addEventListener('click', () => {
        sounds.playPop();
        const rand = JIGSAW_CATALOG[Math.floor(Math.random() * JIGSAW_CATALOG.length)];
        this.startPuzzleSession(rand.id);
      });
    }

    const packTabs = document.getElementById('cj-pack-tabs');
    if (packTabs) {
      packTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.cj-pack-tab');
        if (btn) {
          sounds.playPop();
          this.selectedPack = btn.dataset.pack;
          this.renderGallery();
        }
      });
    }

    const modeSelector = document.getElementById('cj-mode-selector');
    if (modeSelector) {
      modeSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.cj-pill-btn');
        if (btn) {
          sounds.playPop();
          this.currentMode = btn.dataset.mode;
          this.renderGallery();
        }
      });
    }

    const diffSelector = document.getElementById('cj-diff-selector');
    if (diffSelector) {
      diffSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.cj-pill-btn');
        if (btn) {
          sounds.playPop();
          this.currentPieceCount = Number(btn.dataset.count);
          this.renderGallery();
        }
      });
    }

    const grid = document.getElementById('cj-puzzles-grid');
    if (grid) {
      grid.addEventListener('click', (e) => {
        const card = e.target.closest('.cj-puzzle-card');
        if (card) {
          sounds.playPop();
          const pzId = card.dataset.puzzleId;
          this.startPuzzleSession(pzId);
        }
      });
    }
  }

  async startPuzzleSession(puzzleId) {
    if (this.isSoloMode) {

      const puzzle = getJigsawPuzzleById(puzzleId) || JIGSAW_CATALOG[0];
      const count = this.currentPieceCount;
      const seed = 'solo_' + Math.random().toString(36).slice(2, 8);
      const layout = generateSeededLayout(count, seed);
      const geom = calculateBoardGeometry(count, 800, 500);

      const pieces = layout.pieces.map((p, idx) => ({
        pieceId: idx,
        targetIndex: idx,
        targetX: (idx % geom.cols) * geom.cellWidth,
        targetY: Math.floor(idx / geom.cols) * geom.cellHeight,
        x: (idx % 6) * 105 + 15,
        y: Math.floor(idx / 6) * 85 + 15,
        placement: 'tray',
        isLocked: false,
        isEdge: !!p.isEdge,
        edges: p.edges
      }));

      this.snapshot = {
        sessionId: 'solo_' + Date.now(),
        roomId: 'solo-practice',
        puzzleId: puzzle.id,
        puzzle,
        difficultyPieceCount: count,
        layoutSeed: seed,
        stateVersion: 1,
        mode: this.currentMode,
        status: 'active',
        activeParticipantId: 'me',
        startedAt: Date.now(),
        elapsedMs: 0,
        hintsUsed: 0,
        geometry: geom,
        pieces,
        stats: computePuzzleStats(pieces),
        messages: []
      };

      this.renderGameBoard();
      return;
    }

    try {
      const token = this.app.state.room?.sessionToken || '';
      const resp = await fetch('/api/games/jigsaw/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          puzzleId,
          difficultyPieceCount: this.currentPieceCount,
          mode: this.currentMode,
          forceNew: true
        })
      });

      if (!resp.ok) {
        throw new Error(`Failed to create jigsaw session: ${resp.status}`);
      }

      const nextSnapshot = await resp.json();
      if (this.gameManager.activeGame !== undefined && this.gameManager.activeGame !== 'jigsaw') return;
      this.snapshot = nextSnapshot;
      this.renderGameBoard();
    } catch (err) {
      console.warn('Error creating jigsaw session, falling back to local solo:', err);
      this.app.showToastNotification({ title: 'Puzzle connection failed', body: 'Your shared game was not replaced. Reconnect and choose the puzzle again.' });
      this.renderGallery();
    }
  }

  renderGameBoard() {
    if (!this.container || !this.snapshot) return;
    this.close();

    const snap = this.snapshot;
    const puzzle = snap.puzzle || getJigsawPuzzleById(snap.puzzleId) || JIGSAW_CATALOG[0];
    const stats = snap.stats || computePuzzleStats(snap.pieces);

    const fullImg = new Image();
    fullImg.src = puzzle.imageUrl;
    this.cachedImageObj = fullImg;

    this.container.innerHTML = `
      <div class="cj-game-board-view" id="cj-board-view">
        
        <div class="cj-board-header">
          <div class="cj-header-left">
            <button class="cj-btn-back" id="cj-btn-back">
              ← Gallery
            </button>
            <button type="button" class="btn btn-xs btn-outline" id="cj-btn-home" title="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())" style="border-radius: 12px; font-size: 11px; padding: 2px 8px; color: #fff; border-color: rgba(255,255,255,0.25); margin-left: 4px;">
              ← Home
            </button>
            <div class="cj-puzzle-meta">
              <span class="cj-pack-tag">${puzzle.packName}</span>
              <h3 class="cj-title-tag">${puzzle.title}</h3>
            </div>
          </div>

          <div class="cj-header-center">
            <div class="cj-stat-chip">
              <span class="cj-chip-label">Locked</span>
              <strong id="cj-locked-count">${stats.lockedCount} / ${stats.total}</strong>
            </div>
            <div class="cj-stat-chip">
              <span class="cj-chip-label">Time</span>
              <strong id="cj-timer-display">00:00</strong>
            </div>
            <div class="cj-stat-chip">
              <span class="cj-chip-label">Mode</span>
              <strong id="cj-mode-label">${snap.mode === 'take_turns' ? 'Take Turns' : 'Co-op'}</strong>
            </div>
          </div>

          <div class="cj-header-right">
            <div class="cj-partner-badge" id="cj-partner-badge">
              ${ICONS.twoHearts} <span>${this.isSoloMode ? 'Solo Practice' : 'Partners Playing'}</span>
            </div>
            <button type="button" class="lh-exit-btn" id="cj-btn-exit" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())" style="margin-left: 6px;">
              ${ICONS.cross}
            </button>
          </div>
        </div>

        
        <div class="cj-controls-bar">
          <button class="cj-tool-btn ${this.peekActive ? 'active' : ''}" id="cj-btn-peek">
            ${ICONS.eye} Peek Artwork
          </button>
          <button class="cj-tool-btn" id="cj-btn-hint">
            ${ICONS.bulb} Hint
          </button>
          <button class="cj-tool-btn ${this.filterEdgesOnly ? 'active' : ''}" id="cj-btn-edges">
            ${ICONS.puzzle} Edge Pieces Only
          </button>
          <div class="cj-cheer-chips" id="cj-cheer-chips">
            <button class="cj-cheer-chip" data-msg="You're a puzzle genius!">You're a puzzle genius!</button>
            <button class="cj-cheer-chip" data-msg="Look at how pretty this is!">Look at how pretty this is!</button>
            <button class="cj-cheer-chip" data-msg="We make the best team">We make the best team</button>
            <button class="cj-cheer-chip" data-msg="Found another piece!">Found another piece!</button>
          </div>
        </div>

        
        <div class="cj-canvas-stage-wrapper">
          <div class="cj-board-stage" id="cj-board-stage" style="width: 800px; height: 500px;">
            
            <div class="cj-grid-guide" id="cj-grid-guide"></div>

            
            <div class="cj-ghost-peek ${this.peekActive ? 'visible' : ''}" id="cj-ghost-peek">
              <img src="${puzzle.imageUrl}" alt="Preview" class="cj-ghost-img"/>
            </div>

            
            <div class="cj-hint-target-box" id="cj-hint-box" style="display: none;"></div>

            
            <div class="cj-partner-drag-box" id="cj-partner-drag-box" style="display: none;">
              <span class="cj-partner-drag-tag">Partner moving</span>
            </div>

            
            <div class="cj-locked-pieces-layer" id="cj-locked-layer"></div>
          </div>
        </div>

        
        <div class="cj-tray-wrapper">
          <div class="cj-tray-header">
            <span class="cj-tray-title">${ICONS.puzzle} Piece Tray</span>
            <span class="cj-tray-hint">Drag any piece onto the board to snap</span>
          </div>
          <div class="cj-tray-shelf" id="cj-tray-shelf">
            
          </div>
        </div>
      </div>
    `;

    this.startTimer();

    this.renderGridGuide();

    this.renderPieces();

    this.wireInGameControls();

    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
  }

  renderGridGuide() {
    const guideEl = document.getElementById('cj-grid-guide');
    if (!guideEl || !this.snapshot) return;

    const snap = this.snapshot;
    const geom = snap.geometry || calculateBoardGeometry(snap.difficultyPieceCount, 800, 500);

    guideEl.innerHTML = '';
    guideEl.style.gridTemplateColumns = `repeat(${geom.cols}, 1fr)`;
    guideEl.style.gridTemplateRows = `repeat(${geom.rows}, 1fr)`;

    for (let r = 0; r < geom.rows; r++) {
      for (let c = 0; c < geom.cols; c++) {
        const cell = document.createElement('div');
        cell.className = 'cj-grid-cell';
        cell.dataset.row = r;
        cell.dataset.col = c;
        guideEl.appendChild(cell);
      }
    }
  }

  renderPieces() {
    if (!this.snapshot) return;
    const snap = this.snapshot;
    const lockedLayer = document.getElementById('cj-locked-layer');
    const trayShelf = document.getElementById('cj-tray-shelf');
    if (!lockedLayer || !trayShelf) return;

    lockedLayer.innerHTML = '';
    trayShelf.innerHTML = '';

    const puzzle = snap.puzzle || getJigsawPuzzleById(snap.puzzleId) || JIGSAW_CATALOG[0];
    const geom = snap.geometry || calculateBoardGeometry(snap.difficultyPieceCount, 800, 500);
    const layout = generateSeededLayout(snap.difficultyPieceCount, snap.layoutSeed);

    snap.pieces.forEach((piece) => {
      const layoutPiece = layout.pieces[piece.pieceId] || {};
      const isEdge = !!layoutPiece.isEdge;

      if (this.filterEdgesOnly && !isEdge && piece.placement !== 'locked') {
        return;
      }

      const pieceEl = this.createPieceElement(piece, layoutPiece, geom, puzzle);

      if (piece.placement === 'locked') {
        pieceEl.classList.add('is-locked');
        pieceEl.style.left = `${piece.targetX}px`;
        pieceEl.style.top = `${piece.targetY}px`;
        lockedLayer.appendChild(pieceEl);
      } else {

        pieceEl.classList.add('in-tray');
        trayShelf.appendChild(pieceEl);
      }
    });

    const stats = computePuzzleStats(snap.pieces);
    const lockedCountEl = document.getElementById('cj-locked-count');
    if (lockedCountEl) {
      lockedCountEl.textContent = `${stats.lockedCount} / ${stats.total}`;
    }

    if (stats.isCompleted) {
      this.triggerCelebration();
    }
  }

  createPieceElement(piece, layoutPiece, geom, puzzle) {
    const el = document.createElement('div');
    el.className = 'cj-puzzle-piece';
    el.dataset.pieceId = piece.pieceId;
    el.id = `cj-piece-${piece.pieceId}`;

    const w = geom.cellWidth;
    const h = geom.cellHeight;
    const edges = layoutPiece.edges || piece.edges || { top: 0, right: 0, bottom: 0, left: 0 };
    const pathD = generatePieceSvgPath(w, h, edges);

    const tabPadX = geom.tabSizeX * 1.2;
    const tabPadY = geom.tabSizeY * 1.2;
    const totalW = w + tabPadX * 2;
    const totalH = h + tabPadY * 2;

    const col = piece.pieceId % geom.cols;
    const row = Math.floor(piece.pieceId / geom.cols);

    const bgX = (col * w - tabPadX);
    const bgY = (row * h - tabPadY);

    el.style.width = `${totalW}px`;
    el.style.height = `${totalH}px`;
    el.style.margin = `-${tabPadY}px 0 0 -${tabPadX}px`;

    el.innerHTML = `
      <svg class="cj-piece-svg" viewBox="${-tabPadX} ${-tabPadY} ${totalW} ${totalH}" width="${totalW}" height="${totalH}">
        <defs>
          <clipPath id="clip-piece-${snapId(this.snapshot)}-${piece.pieceId}">
            <path d="${pathD}" />
          </clipPath>
          <filter id="piece-shadow-${piece.pieceId}" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.35"/>
          </filter>
        </defs>
        
        <path d="${pathD}" fill="#000" opacity="0.2" transform="translate(0, 2)"/>
        
        <g clip-path="url(#clip-piece-${snapId(this.snapshot)}-${piece.pieceId})">
          <image href="${puzzle.imageUrl}" x="${-col * w}" y="${-row * h}" width="800" height="500" preserveAspectRatio="none"/>
        </g>
        
        <path d="${pathD}" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
        <path d="${pathD}" fill="none" stroke="rgba(0,0,0,0.25)" stroke-width="0.8"/>
      </svg>
    `;

    if (piece.placement !== 'locked') {
      el.addEventListener('pointerdown', (e) => this.handlePointerDown(e, piece, el));
    }

    return el;
  }

  handlePointerDown(e, piece, pieceEl) {
    if (piece.placement === 'locked') return;
    if (this.snapshot && this.snapshot.status !== 'active') return;

    e.preventDefault();
    sounds.playPop();

    const stage = document.getElementById('cj-board-stage');
    if (!stage) return;

    const stageRect = stage.getBoundingClientRect();
    const pieceRect = pieceEl.getBoundingClientRect();

    this.activeDraggedPiece = {
      piece,
      element: pieceEl,
      pointerId: e.pointerId,
      offsetX: e.clientX - pieceRect.left,
      offsetY: e.clientY - pieceRect.top,
      stageRect
    };

    pieceEl.classList.add('is-dragging');
    document.body.appendChild(pieceEl);
    this.updateDraggedPosition(e.clientX, e.clientY);

    this.broadcastDragState(piece.pieceId, e.clientX, e.clientY, true);
  }

  handlePointerMove(e) {
    if (!this.activeDraggedPiece) return;
    e.preventDefault();
    this.updateDraggedPosition(e.clientX, e.clientY);

    const pId = this.activeDraggedPiece.piece.pieceId;
    this.throttleBroadcastDrag(pId, e.clientX, e.clientY);
  }

  updateDraggedPosition(clientX, clientY) {
    if (!this.activeDraggedPiece) return;
    const { element, offsetX, offsetY } = this.activeDraggedPiece;
    element.style.position = 'fixed';
    element.style.left = `${clientX - offsetX}px`;
    element.style.top = `${clientY - offsetY}px`;
    element.style.zIndex = '9999';
  }

  async handlePointerUp(e) {
    if (!this.activeDraggedPiece) return;
    const { piece, element, stageRect, offsetX, offsetY } = this.activeDraggedPiece;
    this.activeDraggedPiece = null;

    element.classList.remove('is-dragging');
    element.style.position = '';
    element.style.zIndex = '';

    const currentX = (e.clientX - offsetX) - stageRect.left;
    const currentY = (e.clientY - offsetY) - stageRect.top;

    const snap = this.snapshot;
    const geom = snap.geometry || calculateBoardGeometry(snap.difficultyPieceCount, 800, 500);

    const targetCol = piece.pieceId % geom.cols;
    const targetRow = Math.floor(piece.pieceId / geom.cols);
    const targetX = targetCol * geom.cellWidth;
    const targetY = targetRow * geom.cellHeight;

    const isSnapping = isWithinSnapTolerance(currentX, currentY, targetX, targetY, 45);

    if (isSnapping) {

      sounds.playChime();
      await this.commitPiecePlacement(piece.pieceId, targetX, targetY, 'locked');
    } else {

      sounds.playPop();
      this.renderPieces();
    }

    this.broadcastDragState(piece.pieceId, 0, 0, false);
  }

  throttleBroadcastDrag(pieceId, clientX, clientY) {
    if (this.isSoloMode) return;
    const now = Date.now();
    if (this.lastDragBroadcast && now - this.lastDragBroadcast < 60) return;
    this.lastDragBroadcast = now;
    this.broadcastDragState(pieceId, clientX, clientY, true);
  }

  broadcastDragState(pieceId, x, y, isDragging) {
    if (this.isSoloMode || !this.app || typeof this.app.sendWebSocketMessage !== 'function') return;
    this.app.sendWebSocketMessage({
      type: 'JIGSAW_PIECE_DRAG',
      sessionId: this.snapshot?.sessionId,
      pieceId,
      x,
      y,
      isDragging
    });
  }

  async commitPiecePlacement(pieceId, toX, toY, placement = 'locked') {
    if (!this.snapshot) return;

    if (this.isSoloMode) {

      const p = this.snapshot.pieces.find(pc => pc.pieceId === pieceId);
      if (p) {
        p.placement = placement;
        p.x = toX;
        p.y = toY;
        p.isLocked = placement === 'locked';
        this.snapshot.stateVersion++;
        this.snapshot.stats = computePuzzleStats(this.snapshot.pieces);
        if (this.snapshot.stats.isCompleted) {
          this.snapshot.status = 'completed';
          this.snapshot.completedAt = Date.now();
        }
      }
      this.renderPieces();
      return;
    }

    try {
      const token = this.app.state.room?.sessionToken || '';
      const opId = 'jigop_' + Math.random().toString(36).slice(2, 10);
      const resp = await fetch(`/api/games/jigsaw/sessions/${this.snapshot.sessionId}/moves`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          pieceId,
          toX,
          toY,
          placement,
          operationId: opId,
          expectedVersion: this.snapshot.stateVersion
        })
      });

      if (resp.status === 409) {
        console.warn('Version conflict on piece placement, refreshing canonical snapshot...');
        await this.refreshSessionSnapshot();
        return;
      }

      if (!resp.ok) {
        throw new Error(`Failed to commit move: ${resp.status}`);
      }

      const result = await resp.json();
      if (result.snapshot) {
        this.snapshot = result.snapshot;
      }
      this.renderPieces();
    } catch (err) {
      console.warn('Commit piece error:', err);
      this.renderPieces();
    }
  }

  async refreshSessionSnapshot() {
    if (!this.snapshot || this.isSoloMode) return;
    try {
      const token = this.app.state.room?.sessionToken || '';
      const resp = await fetch(`/api/games/jigsaw/sessions/${this.snapshot.sessionId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        const nextSnapshot = await resp.json();
        if (this.gameManager.activeGame !== undefined && this.gameManager.activeGame !== 'jigsaw') return;
        this.snapshot = nextSnapshot;
        this.renderPieces();
      }
    } catch (err) {
      console.warn('Refresh snapshot error:', err);
    }
  }

  handleRealtimeAction(actionData) {
    if (!actionData) return;
    const type = actionData.type || actionData.action;

    if (type === 'PLACE_PIECE' && actionData.data) {
      const payload = actionData.data;
      this.commitPiecePlacement(payload.pieceId, payload.x, payload.y, 'locked');
      return;
    }

    switch (type) {
      case 'JIGSAW_SESSION_READY':
        if (actionData.snapshot) {
          this.snapshot = actionData.snapshot;
          this.renderGameBoard();
        }
        break;

      case 'JIGSAW_MOVE_ACCEPTED':
        if (actionData.snapshot) {
          this.snapshot = actionData.snapshot;
          sounds.playChime();
          this.renderPieces();
        }
        break;

      case 'JIGSAW_PARTNER_DRAGGING':
        this.handlePartnerDragging(actionData);
        break;

      case 'JIGSAW_HINT_USED':
        if (actionData.hint) {
          this.displayHintHighlight(actionData.hint);
          this.refreshSessionSnapshot();
        }
        break;

      case 'JIGSAW_CHAT_MESSAGE':
        if (actionData.message) {
          this.showRomanticCheerBanner(actionData.message.senderName, actionData.message.body);
        }
        break;

      case 'JIGSAW_COMPLETED':
        if (actionData.snapshot) {
          this.snapshot = actionData.snapshot;
          this.renderPieces();
          this.triggerCelebration();
        }
        break;
    }
  }

  handlePartnerDragging(data) {
    const box = document.getElementById('cj-partner-drag-box');
    if (!box) return;

    if (!data.isDragging) {
      box.style.display = 'none';
      return;
    }

    const stage = document.getElementById('cj-board-stage');
    if (!stage) return;

    const stageRect = stage.getBoundingClientRect();
    const x = data.x - stageRect.left;
    const y = data.y - stageRect.top;

    box.style.display = 'block';
    box.style.left = `${Math.max(0, Math.min(x, 720))}px`;
    box.style.top = `${Math.max(0, Math.min(y, 440))}px`;
    box.querySelector('.cj-partner-drag-tag').textContent = `${data.displayName || 'Partner'} moving #${data.pieceId}`;
  }

  wireInGameControls() {
    const backBtn = document.getElementById('cj-btn-back');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        sounds.playPop();
        this.renderGallery();
      });
    }

    const peekBtn = document.getElementById('cj-btn-peek');
    const ghostPeek = document.getElementById('cj-ghost-peek');
    if (peekBtn && ghostPeek) {
      peekBtn.addEventListener('click', () => {
        sounds.playPop();
        this.peekActive = !this.peekActive;
        peekBtn.classList.toggle('active', this.peekActive);
        ghostPeek.classList.toggle('visible', this.peekActive);
      });
    }

    const edgesBtn = document.getElementById('cj-btn-edges');
    if (edgesBtn) {
      edgesBtn.addEventListener('click', () => {
        sounds.playPop();
        this.filterEdgesOnly = !this.filterEdgesOnly;
        edgesBtn.classList.toggle('active', this.filterEdgesOnly);
        this.renderPieces();
      });
    }

    const hintBtn = document.getElementById('cj-btn-hint');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => this.requestHint());
    }

    const cheerChips = document.getElementById('cj-cheer-chips');
    if (cheerChips) {
      cheerChips.addEventListener('click', (e) => {
        const chip = e.target.closest('.cj-cheer-chip');
        if (chip) {
          sounds.playPop();
          this.sendCheerMessage(chip.dataset.msg);
        }
      });
    }
  }

  async requestHint() {
    sounds.playPop();
    if (!this.snapshot) return;

    if (this.isSoloMode) {
      const unplaced = this.snapshot.pieces.find(p => p.placement !== 'locked');
      if (!unplaced) return;
      this.displayHintHighlight({
        pieceId: unplaced.pieceId,
        targetX: unplaced.targetX,
        targetY: unplaced.targetY
      });
      return;
    }

    try {
      const token = this.app.state.room?.sessionToken || '';
      const resp = await fetch(`/api/games/jigsaw/sessions/${this.snapshot.sessionId}/hints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ hintType: 'piece' })
      });
      if (resp.ok) {
        const result = await resp.json();
        this.displayHintHighlight(result);
      }
    } catch (err) {
      console.warn('Hint request failed:', err);
    }
  }

  displayHintHighlight(hint) {
    const box = document.getElementById('cj-hint-box');
    if (!box || !this.snapshot) return;

    const geom = this.snapshot.geometry || calculateBoardGeometry(this.snapshot.difficultyPieceCount, 800, 500);
    box.style.display = 'block';
    box.style.left = `${hint.targetX}px`;
    box.style.top = `${hint.targetY}px`;
    box.style.width = `${geom.cellWidth}px`;
    box.style.height = `${geom.cellHeight}px`;

    const pieceEl = document.getElementById(`cj-piece-${hint.pieceId}`);
    if (pieceEl) {
      pieceEl.classList.add('hint-pulse');
      setTimeout(() => pieceEl.classList.remove('hint-pulse'), 4000);
    }

    setTimeout(() => {
      box.style.display = 'none';
    }, 4000);
  }

  async sendCheerMessage(msgText) {
    if (this.isSoloMode || !this.snapshot) {
      this.showRomanticCheerBanner('You', msgText);
      return;
    }

    try {
      const token = this.app.state.room?.sessionToken || '';
      await (this.gameManager.sendGameChat?.bind(this.gameManager) || fetch)(`/api/games/jigsaw/sessions/${this.snapshot.sessionId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: msgText, clientMessageId: crypto.randomUUID() })
      });
    } catch (err) {
      console.warn('Send cheer error:', err);
    }
  }

  showRomanticCheerBanner(senderName, msg) {
    const banner = document.createElement('div');
    banner.className = 'cj-cheer-banner-toast';
    banner.innerHTML = `<strong>${this.sanitize(senderName)}:</strong> ${this.sanitize(msg)}`;
    document.body.appendChild(banner);
    setTimeout(() => {
      banner.classList.add('fade-out');
      setTimeout(() => banner.remove(), 400);
    }, 2800);
  }

  startTimer() {
    if (this.timerInterval) clearInterval(this.timerInterval);
    const start = this.snapshot?.startedAt || Date.now();
    const timerDisplay = document.getElementById('cj-timer-display');

    this.timerInterval = setInterval(() => {
      const now = Date.now();
      const elapsedSec = Math.floor((now - start) / 1000);
      const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const secs = String(elapsedSec % 60).padStart(2, '0');
      if (timerDisplay) {
        timerDisplay.textContent = `${mins}:${secs}`;
      }
    }, 1000);
  }

  triggerCelebration() {
    if (document.querySelector('.cj-celebration-overlay')) return;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    sounds.playSyncMatch();

    const puzzle = this.snapshot.puzzle || getJigsawPuzzleById(this.snapshot.puzzleId) || JIGSAW_CATALOG[0];
    const elapsedSec = Math.floor((this.snapshot.elapsedMs || 30000) / 1000);
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    const timeStr = `${mins}m ${secs}s`;

    const modal = document.createElement('div');
    modal.className = 'cj-celebration-overlay';
    modal.innerHTML = `
      <div class="cj-celebration-card">
        <div class="cj-celeb-sparkles">${ICONS.sparkles} ${ICONS.heart} ${ICONS.sparkles}</div>
        <h2 class="cj-celeb-title">Memory Completed!</h2>
        <p class="cj-celeb-sub">You pieced together this beautiful moment together</p>

        <div class="cj-celeb-art-wrap">
          <img src="${puzzle.imageUrl}" alt="${puzzle.altText}" class="cj-celeb-art"/>
          <div class="cj-celeb-art-title">${puzzle.title}</div>
        </div>

        <div class="cj-celeb-stats-row">
          <div class="cj-celeb-stat">
            <span>Pieces</span>
            <strong>${this.snapshot.difficultyPieceCount}</strong>
          </div>
          <div class="cj-celeb-stat">
            <span>Time Solved</span>
            <strong>${timeStr}</strong>
          </div>
          <div class="cj-celeb-stat">
            <span>Pack</span>
            <strong>${puzzle.packName}</strong>
          </div>
        </div>

        <div class="cj-celeb-actions">
          <button class="cj-btn-modal cj-btn-gallery" id="cj-celeb-btn-gallery">
            ${ICONS.puzzle} Choose Another Memory
          </button>
          <button class="cj-btn-modal cj-btn-next" id="cj-celeb-btn-next">
            ${ICONS.sparkles} Next Puzzle
          </button>
          <button class="btn btn-secondary" id="cj-celeb-btn-home" style="margin-top: 6px; width: 100%;">
            Back to Home Hub ${ICONS.home}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('#cj-celeb-btn-gallery').addEventListener('click', () => {
      sounds.playPop();
      modal.remove();
      this.renderGallery();
    });

    modal.querySelector('#cj-celeb-btn-next').addEventListener('click', () => {
      sounds.playPop();
      modal.remove();
      const nextPz = getNextPuzzle(puzzle.id);
      this.startPuzzleSession(nextPz.id);
    });

    modal.querySelector('#cj-celeb-btn-home')?.addEventListener('click', () => {
      sounds.playPop();
      modal.remove();
      if (window.rasmalaiGoHome) window.rasmalaiGoHome();
      else if (this.gm?.closeAndGoHome) this.gm.closeAndGoHome();
      else (document.getElementById('btn-close-game-modal')?.click());
    });
  }

  sanitize(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

function snapId(snapshot) {
  return (snapshot?.sessionId || 'sess').slice(-6);
}

function getNextPuzzle(currentId) {
  const idx = JIGSAW_CATALOG.findIndex(p => p.id === currentId);
  const nextIdx = (idx + 1) % JIGSAW_CATALOG.length;
  return JIGSAW_CATALOG[nextIdx];
}
