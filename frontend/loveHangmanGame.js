import { ICONS, getSvgIcon } from './icons.js?v=39.0';
import { sounds } from './audio.js';
import {
  HANGMAN_CATEGORIES,
  HANGMAN_PHRASES,
  MAX_MISTAKES,
  MAX_HINTS,
  normalizeGuess,
  getVisiblePhrase,
  isPhraseSolved,
  getUnrevealedLetters,
  selectPhrase,
  maskRoundSnapshot
} from './loveHangmanEngine.js';

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class LoveHangmanGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.roundId = null;
    this.snapshot = null;
    this.isSolo = false;
    this.soloRound = null;
    this.isSubmitting = false;
    this.keyboardListener = null;

    this.banterChips = [
      "You got this, love!",
      "I think there's an 'E'!",
      "Brilliant deduction!",
      "Thinking so hard...",
      "Our memories forever",
      "So close, sweetheart!"
    ];
  }

  get container() {
    return this.gm.container;
  }

  async start() {
    this.isSolo = false;
    this.renderLoading('Preparing Love Garden...');
    this.setupKeyboardListener();

    try {
      const res = await (this.gm.fetchGame?.bind(this.gm) || fetch)('/api/games/love-hangman/rounds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.gm.app.state.room?.sessionToken || ''}`
        },
        body: JSON.stringify({ mode: 'solve_together' })
      });

      if (!res.ok) {
        throw new Error(`Failed to initialize Love Hangman: ${res.statusText}`);
      }

      this.snapshot = await res.json();
      this.roundId = this.snapshot.round.roundId;
      this.render();
    } catch (err) {
      if (this.gm.isSynchronized || this.gm.syncSessionId) {
        this.gm.showConnectionFailure(() => this.start());
        return;
      }
      this.startSolo();
    }
  }

  startSolo() {
    this.isSolo = true;
    this.setupKeyboardListener();
    const phrase = selectPhrase();
    this.soloRound = {
      round_id: 'lh_solo_' + Date.now(),
      room_id: 'local_solo',
      created_by: 'me',
      mode: 'solve_together',
      category_id: phrase.categoryId,
      phrase_id: phrase.id,
      phrase_secret: phrase.text,
      clue: phrase.clue,
      difficulty: phrase.difficulty,
      guessed_letters: '[]',
      mistakes_used: 0,
      max_mistakes: MAX_MISTAKES,
      hints_used: 0,
      max_hints: MAX_HINTS,
      active_participant_id: 'me',
      status: 'active',
      winner_team: null,
      version: 1,
      started_at: Date.now(),
      ended_at: null
    };

    this.roundId = this.soloRound.round_id;
    this.snapshot = {
      round: maskRoundSnapshot(this.soloRound),
      guesses: [],
      messages: [],
      participants: [{ id: 'me', name: this.gm.app.state?.user?.name || 'You', role: 'host', isTurn: true }],
      me: { id: 'me', name: this.gm.app.state?.user?.name || 'You', isMyTurn: true }
    };

    this.render();
  }

  setupKeyboardListener() {
    if (this.keyboardListener) return;
    this.keyboardListener = (e) => {

      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key ? e.key.toUpperCase() : '';
      if (key.length === 1 && key >= 'A' && key <= 'Z') {
        this.handleLetterClick(key);
      }
    };
    window.addEventListener('keydown', this.keyboardListener);
  }

  removeKeyboardListener() {
    if (this.keyboardListener) {
      window.removeEventListener('keydown', this.keyboardListener);
      this.keyboardListener = null;
    }
  }

  close() {
    this.removeKeyboardListener();
    this.roundId = null;
    this.snapshot = null;
    this.soloRound = null;
  }

  renderLoading(message) {
    this.container.innerHTML = `
      <div class="lh-container lh-loading-box">
        <div class="lh-spinner"></div>
        <p class="lh-loading-text">${message}</p>
      </div>
    `;
  }

  render() {
    if (!this.snapshot || !this.snapshot.round) {
      this.renderLoading('Tending to the garden...');
      return;
    }

    const { round, guesses, messages, me } = this.snapshot;
    const cat = HANGMAN_CATEGORIES.find(c => c.id === round.categoryId) || HANGMAN_CATEGORIES[0];
    const categoryTitle = cat.title;
    const isTerminal = ['solved', 'out_of_chances', 'forfeited'].includes(round.status);
    const mistakesLeft = Math.max(0, round.maxMistakes - round.mistakesUsed);

    const displayPhrase = isTerminal ? round.fullPhrase || round.visiblePhrase : round.visiblePhrase;
    const words = (displayPhrase || '').split(' ');

    const keyboardRows = [
      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
      ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
      ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
    ];

    const guessedSet = new Set((round.guessedLetters || []).map(l => l.toUpperCase()));
    const correctSet = new Set(
      guesses.filter(g => g.isCorrect).map(g => g.letter.toUpperCase())
    );

    this.container.innerHTML = `
      <div class="lh-container">
        
        <div class="lh-header-card">
          <div class="lh-meta-bar">
            <div class="lh-category-pill" style="display: flex; align-items: center; gap: 6px;">
              <button type="button" class="btn btn-xs btn-outline" id="btn-lh-home" title="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())" style="border-radius: 12px; font-size: 11px; padding: 2px 8px; color: #fff; border-color: rgba(255,255,255,0.25);">
                ← Home
              </button>
              <span class="lh-cat-icon">${ICONS[cat.icon] || ICONS.flower}</span>
              <span class="lh-cat-name">${categoryTitle}</span>
              <span class="lh-difficulty-tag lh-diff-${round.difficulty}">${round.difficulty}</span>
            </div>

            <div class="lh-status-pill">
              <span class="lh-mode-badge">${round.mode === 'take_turns' ? 'Take Turns' : 'Co-op Solvers'}</span>
              ${this.isSolo ? '<span class="badge" style="background: rgba(255, 143, 31, 0.2); color: #ff8f1f; font-size: 11px;">Solo Practice</span>' : ''}
              <button type="button" class="lh-exit-btn" id="btn-lh-header-exit" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())">
                <svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
              </button>
            </div>
          </div>

          
          <div class="lh-garden-stage">
            <div class="lh-garden-trellis">
              <div class="lh-trellis-vine"></div>
              <div class="lh-lanterns-row">
                ${Array.from({ length: round.maxMistakes }).map((_, i) => {
                  const isAlive = i < mistakesLeft;
                  return `
                    <div class="lh-lantern ${isAlive ? 'alive' : 'withered'}" title="${isAlive ? 'Active Love Petal' : 'Withered Petal'}">
                      <div class="lh-lantern-glow"></div>
                      <span class="lh-lantern-icon">${isAlive ? ICONS.flower : ICONS.brokenHeart}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="lh-petals-counter">
              <strong>${mistakesLeft}</strong> of ${round.maxMistakes} love petals remaining in our garden
            </div>
          </div>

          
          ${round.clue ? `
            <div class="lh-clue-banner">
              <span class="lh-clue-icon">${ICONS.sparkles}</span>
              <span class="lh-clue-text"><strong>Clue:</strong> ${round.clue}</span>
            </div>
          ` : ''}

          
          ${round.mode === 'take_turns' && !isTerminal ? `
            <div class="lh-turn-notice ${me.isMyTurn ? 'my-turn' : 'partner-turn'}">
              ${me.isMyTurn ? `It's your turn to pick a letter!` : `Waiting for your partner's guess...`}
            </div>
          ` : ''}
        </div>

        
        <div class="lh-board" id="lh-board">
          ${words.map(word => `
            <div class="lh-word-group">
              ${Array.from(word).map(char => {
                const isUnder = char === '_';
                const isPunct = !isUnder && (char < 'A' || char > 'Z') && (char < 'a' || char > 'z');
                if (isPunct) {
                  return `<span class="lh-punct">${char}</span>`;
                }
                return `
                  <div class="lh-tile ${isUnder ? 'empty' : 'revealed'} ${isTerminal && round.status === 'solved' ? 'solved-tile' : ''}">
                    <span class="lh-letter">${isUnder ? '&nbsp;' : char}</span>
                    <span class="lh-tile-shadow"></span>
                  </div>
                `;
              }).join('')}
            </div>
          `).join('')}
        </div>

        
        ${isTerminal ? this.renderOutcomeBanner(round) : ''}

        
        ${!isTerminal ? `
          <div class="lh-keyboard-section">
            <div class="lh-keyboard" id="lh-keyboard">
              ${keyboardRows.map(row => `
                <div class="lh-keyboard-row">
                  ${row.map(letter => {
                    const isGuessed = guessedSet.has(letter);
                    const isCorrect = correctSet.has(letter);
                    let stateClass = 'untried';
                    if (isGuessed) {
                      stateClass = isCorrect ? 'correct' : 'incorrect';
                    }
                    const isDisabled = isGuessed || (round.mode === 'take_turns' && !me.isMyTurn);
                    return `
                      <button
                        type="button"
                        class="lh-key ${stateClass} ${isDisabled ? 'disabled' : ''}"
                        data-letter="${letter}"
                        ${isDisabled ? 'disabled' : ''}
                      >
                        <span class="lh-key-char">${letter}</span>
                        ${isGuessed ? `<span class="lh-key-badge">${isCorrect ? ICONS.check : ICONS.cross}</span>` : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
              `).join('')}
            </div>

            
            <div class="lh-controls-bar">
              <button
                type="button"
                class="btn btn-outline lh-btn-hint"
                id="lh-btn-hint"
                ${round.remainingHints <= 0 || (round.mode === 'take_turns' && !me.isMyTurn) ? 'disabled' : ''}
              >
                ${ICONS.sparkles} Reveal Hint (${round.remainingHints} left)
              </button>

              <button type="button" class="btn btn-outline lh-btn-forfeit" id="lh-btn-forfeit">
                Give Up / Reveal
              </button>
            </div>
          </div>
        ` : ''}

        
        <div class="lh-banter-section">
          <div class="lh-banter-label">Whisper a sweet cheer:</div>
          <div class="lh-banter-chips">
            ${this.banterChips.map(chip => `
              <button type="button" class="lh-chip-btn" data-chip="${chip}">
                ${chip}
              </button>
            `).join('')}
          </div>

          
          <div class="lh-chat-feed" id="lh-chat-feed">
            ${(messages || []).slice(-3).map(m => `
              <div class="lh-chat-msg ${m.senderParticipantId === me.id ? 'mine' : 'theirs'}">
                <strong>${escapeHtml(m.senderName)}:</strong> ${escapeHtml(m.body)}
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  renderOutcomeBanner(round) {
    if (round.status === 'solved') {
      return `
        <div class="lh-outcome-card lh-solved-banner">
          <div class="lh-outcome-icon">${ICONS.blossom}</div>
          <h2 class="lh-outcome-title">Garden in Full Bloom!</h2>
          <p class="lh-outcome-subtitle">You both solved the romantic phrase together!</p>
          <div class="lh-revealed-phrase">"${round.fullPhrase}"</div>
          <div class="lh-outcome-stats">
            <span>Mistakes: ${round.mistakesUsed}/${round.maxMistakes}</span> •
            <span>Hints: ${round.hintsUsed}/${round.maxHints}</span> •
            <span class="lh-reward-gems">+25 Gems ${ICONS.gem}</span>
          </div>
          <div class="lh-outcome-actions">
            <button type="button" class="btn btn-primary btn-large lh-btn-next" id="lh-btn-next">
              Next Phrase
            </button>
            <button type="button" class="btn btn-secondary lh-btn-home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())">
              Back to Home Hub ${ICONS.home}
            </button>
          </div>
        </div>
      `;
    }

    if (round.status === 'out_of_chances') {
      return `
        <div class="lh-outcome-card lh-lost-banner">
          <div class="lh-outcome-icon">${ICONS.heart}</div>
          <h2 class="lh-outcome-title">So Close, Sweetheart!</h2>
          <p class="lh-outcome-subtitle">Our petals gently rested, but our love never fades.</p>
          <div class="lh-revealed-phrase">The phrase was: <strong>"${round.fullPhrase}"</strong></div>
          <div class="lh-outcome-actions">
            <button type="button" class="btn btn-primary btn-large lh-btn-next" id="lh-btn-next">
              Plant Another Phrase
            </button>
            <button type="button" class="btn btn-secondary lh-btn-home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())">
              Back to Home Hub ${ICONS.home}
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="lh-outcome-card lh-forfeit-banner">
        <div class="lh-outcome-icon">${ICONS.flower}</div>
        <h2 class="lh-outcome-title">Phrase Revealed</h2>
        <div class="lh-revealed-phrase">"${round.fullPhrase}"</div>
        <div class="lh-outcome-actions">
          <button type="button" class="btn btn-primary btn-large lh-btn-next" id="lh-btn-next">
            Next Phrase
          </button>
          <button type="button" class="btn btn-secondary lh-btn-home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())">
            Back to Home Hub ${ICONS.home}
          </button>
        </div>
      </div>
    `;
  }

  bindEvents() {

    const keyboardEl = document.getElementById('lh-keyboard');
    if (keyboardEl) {
      keyboardEl.querySelectorAll('.lh-key:not(.disabled)').forEach(btn => {
        btn.addEventListener('click', () => {
          const letter = btn.dataset.letter;
          this.handleLetterClick(letter);
        });
      });
    }

    const hintBtn = document.getElementById('lh-btn-hint');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => this.handleHintClick());
    }

    const forfeitBtn = document.getElementById('lh-btn-forfeit');
    if (forfeitBtn) {
      forfeitBtn.addEventListener('click', () => {
        if (confirm('Reveal the secret phrase and try another one together?')) {
          this.handleForfeitClick();
        }
      });
    }

    const nextBtn = document.getElementById('lh-btn-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => this.handleNextRoundClick());
    }

    this.container.querySelectorAll('.lh-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.dataset.chip;
        this.sendBanter(text);
      });
    });
  }

  async handleLetterClick(letter) {
    if (this.isSubmitting) return;
    const norm = normalizeGuess(letter);
    if (!norm) return;

    sounds.playPop();

    if (this.isSolo) {
      this.handleSoloGuess(norm);
      return;
    }

    this.isSubmitting = true;
    try {
      const commandId = 'cmd_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
      const res = await fetch(`/api/games/love-hangman/rounds/${this.roundId}/guess`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.gm.app.state.room?.sessionToken || ''}`
        },
        body: JSON.stringify({
          letter: norm,
          commandId,
          expectedVersion: this.snapshot.round.version
        })
      });

      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'hangman') return;
      if (!res.ok) {
        if (res.status === 409) {

          await this.syncSnapshot();
          return;
        }
        alert(data.message || 'Unable to submit guess');
        return;
      }

      this.snapshot = data.snapshot;
      if (data.isCorrect) {
        sounds.playChime();
      }
      if (data.status === 'solved') {
        sounds.playSyncMatch();
        this.gm.app.addGems(25);
      }
      this.render();
    } catch (err) {
      console.error('Error submitting guess:', err);
    } finally {
      this.isSubmitting = false;
    }
  }

  handleSoloGuess(norm) {
    const r = this.soloRound;
    const guessed = JSON.parse(r.guessed_letters || '[]');
    if (guessed.includes(norm)) return;

    guessed.push(norm);
    r.guessed_letters = JSON.stringify(guessed);

    const isCorrect = r.phrase_secret.toUpperCase().includes(norm);
    if (!isCorrect) {
      r.mistakes_used += 1;
    }

    if (isPhraseSolved(r.phrase_secret, guessed)) {
      r.status = 'solved';
      r.ended_at = Date.now();
      sounds.playSyncMatch();
      this.gm.app.addGems(25);
    } else if (r.mistakes_used >= r.max_mistakes) {
      r.status = 'out_of_chances';
      r.ended_at = Date.now();
    } else {
      if (isCorrect) sounds.playChime();
    }

    r.version += 1;
    this.snapshot.round = maskRoundSnapshot(r);
    this.snapshot.guesses.push({
      letter: norm,
      isCorrect,
      createdAt: Date.now()
    });

    this.render();
  }

  async handleHintClick() {
    if (this.isSubmitting) return;

    sounds.playPop();

    if (this.isSolo) {
      const r = this.soloRound;
      const guessed = JSON.parse(r.guessed_letters || '[]');
      const unrevealed = getUnrevealedLetters(r.phrase_secret, guessed);
      if (unrevealed.length === 0 || r.hints_used >= r.max_hints) return;

      const hintLetter = unrevealed[Math.floor(Math.random() * unrevealed.length)];
      guessed.push(hintLetter);
      r.guessed_letters = JSON.stringify(guessed);
      r.hints_used += 1;

      if (isPhraseSolved(r.phrase_secret, guessed)) {
        r.status = 'solved';
        r.ended_at = Date.now();
        sounds.playSyncMatch();
        this.gm.app.addGems(25);
      } else {
        sounds.playChime();
      }

      r.version += 1;
      this.snapshot.round = maskRoundSnapshot(r);
      this.snapshot.guesses.push({
        letter: hintLetter,
        isCorrect: true,
        createdAt: Date.now()
      });
      this.render();
      return;
    }

    this.isSubmitting = true;
    try {
      const commandId = 'hint_' + Date.now();
      const res = await fetch(`/api/games/love-hangman/rounds/${this.roundId}/hint`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.gm.app.state.room?.sessionToken || ''}`
        },
        body: JSON.stringify({
          commandId,
          expectedVersion: this.snapshot.round.version
        })
      });

      const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'hangman') return;
      if (!res.ok) {
        alert(data.message || 'Hint unavailable');
        return;
      }

      this.snapshot = data.snapshot;
      sounds.playChime();
      if (data.status === 'solved') {
        sounds.playSyncMatch();
        this.gm.app.addGems(25);
      }
      this.render();
    } catch (err) {
      console.error('Error requesting hint:', err);
    } finally {
      this.isSubmitting = false;
    }
  }

  async handleForfeitClick() {
    sounds.playPop();
    if (this.isSolo) {
      this.soloRound.status = 'forfeited';
      this.soloRound.ended_at = Date.now();
      this.snapshot.round = maskRoundSnapshot(this.soloRound);
      this.render();
      return;
    }

    try {
      const res = await fetch(`/api/games/love-hangman/rounds/${this.roundId}/forfeit`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.gm.app.state.room?.sessionToken || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'hangman') return;
        this.snapshot = data.snapshot;
        this.render();
      }
    } catch (err) {
      console.error('Error forfeiting round:', err);
    }
  }

  async handleNextRoundClick() {
    sounds.playPop();
    if (this.isSolo) {
      this.startSolo();
      return;
    }

    try {
      this.renderLoading('Planting fresh love phrase...');
      const res = await fetch(`/api/games/love-hangman/rounds/${this.roundId}/next`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.gm.app.state.room?.sessionToken || ''}`
        },
        body: JSON.stringify({ mode: this.snapshot.round.mode })
      });

      if (!res.ok) throw new Error('Failed to create next round');
      this.snapshot = await res.json();
      this.roundId = this.snapshot.round.roundId;
      this.render();
    } catch (err) {
      console.error('Error starting next round:', err);
      this.syncSnapshot();
    }
  }

  async sendBanter(text) {
    sounds.playPop();
    if (this.isSolo) {
      this.snapshot.messages.push({
        id: 'msg_' + Date.now(),
        senderName: 'You',
        body: text,
        createdAt: Date.now()
      });
      this.render();
      return;
    }

    try {
      const res = await (this.gm.sendGameChat?.bind(this.gm) || fetch)(`/api/games/love-hangman/rounds/${this.roundId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.gm.app.state.room?.sessionToken || ''}`
        },
        body: JSON.stringify({ message: text, clientMessageId: crypto.randomUUID() })
      });

      if (res.ok) {
        const msg = await res.json();
      if (this.gm.activeGame !== undefined && this.gm.activeGame !== 'hangman') return;
        if (!this.snapshot.messages.some(m => m.id === msg.id)) {
          this.snapshot.messages.push(msg);
          this.render();
        }
      }
    } catch (err) {
      console.error('Error sending banter chip:', err);
    }
  }

  async syncSnapshot() {
    if (this.isSolo || !this.roundId) return;
    try {
      const res = await fetch(`/api/games/love-hangman/rounds/${this.roundId}`, {
        headers: {
          'Authorization': `Bearer ${this.gm.app.state.room?.sessionToken || ''}`
        }
      });
      if (res.ok) {
        this.snapshot = await res.json();
        this.render();
      }
    } catch (err) {
      console.error('Error syncing snapshot:', err);
    }
  }

  handleRealtimeAction(actionData) {
    if (!actionData) return;

    if (actionData.action === 'GUESS_LETTER' || actionData.type === 'GUESS_LETTER') {
      const payload = actionData.payload || actionData.data || {};
      if (payload.letter && this.snapshot && this.snapshot.round) {
        const norm = normalizeGuess(payload.letter);
        if (norm && !this.snapshot.round.guessedLetters.includes(norm)) {
          this.snapshot.round.guessedLetters.push(norm);
          if (payload.remainingMistakes !== undefined) {
            this.snapshot.round.mistakesUsed = Math.max(0, this.snapshot.round.maxMistakes - payload.remainingMistakes);
          }
          this.render();
        }
      }
      return;
    }

    const type = actionData.type || actionData.action;

    switch (type) {
      case 'HANGMAN_ROUND_STARTED':
      case 'HANGMAN_NEXT_ROUND':
        if (actionData.snapshot) {
          this.snapshot = actionData.snapshot;
          this.roundId = this.snapshot.round.roundId;
          sounds.playChime();
          this.render();
        }
        break;

      case 'HANGMAN_GUESS_ACCEPTED':
        if (actionData.result && actionData.result.snapshot) {
          this.snapshot = actionData.result.snapshot;
          if (actionData.result.isCorrect) {
            sounds.playChime();
          }
          if (actionData.result.status === 'solved') {
            sounds.playSyncMatch();
          }
          this.render();
        } else {
          this.syncSnapshot();
        }
        break;

      case 'HANGMAN_HINT_USED':
        if (actionData.result && actionData.result.snapshot) {
          this.snapshot = actionData.result.snapshot;
          sounds.playChime();
          this.render();
        } else {
          this.syncSnapshot();
        }
        break;

      case 'HANGMAN_ROUND_FORFEITED':
        if (actionData.snapshot) {
          this.snapshot = actionData.snapshot;
          this.render();
        } else {
          this.syncSnapshot();
        }
        break;

      case 'HANGMAN_CHAT_MESSAGE':
        if (actionData.message) {
          if (!this.snapshot.messages.some(m => m.id === actionData.message.id)) {
            this.snapshot.messages.push(actionData.message);
            this.render();
          }
        }
        break;
    }
  }
}
