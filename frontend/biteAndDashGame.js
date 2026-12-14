import { sounds } from './audio.js';
import { ICONS } from './icons.js';
import {
  getRpsWinner,
  getTargetWins,
  checkMatchWinner,
  RPS_CHOICES,
  RPS_ICONS,
  LOSER_ACTIONS,
  LOSER_ACTION_LABELS,
  COPY_BANK
} from './biteAndDashEngine.js';

export class BiteAndDashGame {
  constructor(gameManager) {
    this.gm = gameManager;
    this.app = gameManager.app;
    this.container = gameManager.container;

    this.bestOf = 5;
    this.targetWins = 3;
    this.foodType = 'Snacks';
    this.loserAction = LOSER_ACTIONS.WALL_TOUCH;
    this.activeActionChoice = LOSER_ACTIONS.WALL_TOUCH;

    this.round = 1;
    this.scores = [0, 0];
    this.choices = [null, null];
    this.phase = 'intro';
    this.winnerIndex = null;
    this.isTie = false;

    this.playMode = 'shared';
  }

  get p1Name() {
    return this.app?.state?.user?.displayName || this.app?.state?.user?.name || 'You';
  }

  get p2Name() {
    if (this.playMode === 'solo') return 'Sweetheart Bot';
    return this.app?.state?.partner?.displayName || this.app?.state?.partner?.name || 'Partner';
  }

  start() {

    if (this.gm?.isSynchronized && this.app?.isAuthorized?.()) {
      this.playMode = 'live';
    } else {
      this.playMode = 'shared';
    }

    this.round = 1;
    this.scores = [0, 0];
    this.choices = [null, null];
    this.winnerIndex = null;
    this.isTie = false;
    this.phase = 'intro';

    this.gm.realtimeHandler = (actionData) => this.handleRealtimeAction(actionData);

    this.renderIntroScreen();
  }

  close() {
    this.gm.realtimeHandler = null;
  }

  handleRealtimeAction(actionData) {
    if (!actionData) return;
    const type = actionData.action || actionData.type;

    if (type === 'BITE_DASH_LOCK') {
      const { playerIdx, choice } = actionData.data || {};
      if (playerIdx !== undefined && choice) {
        this.choices[playerIdx] = choice;
        if (this.choices[0] && this.choices[1]) {
          this.resolveDuel();
        }
      }
    } else if (type === 'BITE_DASH_NEXT') {
      this.advanceToNextRound();
    } else if (type === 'BITE_DASH_REMATCH') {
      this.startMatch();
    }
  }

  renderIntroScreen() {
    this.phase = 'intro';

    this.container.innerHTML = `
      <div class="bd-screen bd-intro-screen">
        <div class="bd-top-bar" style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <button type="button" class="btn btn-xs btn-outline" id="btn-bd-home" title="Back to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())" style="border-radius: 12px; font-size: 11px; padding: 2px 8px; color: #fff; border-color: rgba(255,255,255,0.25);">
              ← Home
            </button>
            <div class="bd-badge-pill">Couple Challenge • IRL Snack Duel ${ICONS.strawberry}</div>
          </div>
          <button type="button" class="bd-exit-btn" id="btn-bd-intro-exit" title="Exit to Home" aria-label="Exit Game to Home" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())">
            <svg class="kulfi-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
          </button>
        </div>

        <div class="bd-intro-hero">
          <h2 class="bd-screen-title">Ready, set… BITE! ${ICONS.strawberry}</h2>
          <p class="bd-screen-subtitle">Win a bite. Lose a dash. Kiss your dignity goodbye.</p>
        </div>

        
        <div class="bd-steps-strip">
          <div class="bd-step-chip">
            <span class="bd-step-chip-icon">${ICONS.rpsRock}</span>
            <div class="bd-step-chip-info">
              <strong>1. Duel</strong>
              <small>Rock Paper Scissors</small>
            </div>
          </div>
          <div class="bd-step-chip">
            <span class="bd-step-chip-icon">${ICONS.snack}</span>
            <div class="bd-step-chip-info">
              <strong>2. Winner Eats</strong>
              <small>Take delicious bite</small>
            </div>
          </div>
          <div class="bd-step-chip">
            <span class="bd-step-chip-icon">${ICONS.runner}</span>
            <div class="bd-step-chip-info">
              <strong>3. Loser Dashes</strong>
              <small>Wall sprint or dance</small>
            </div>
          </div>
        </div>

        
        <div class="bd-mode-picker-card">
          <div class="bd-mode-label">Select Mode:</div>
          <div class="bd-mode-toggles">
            <button type="button" class="btn ${this.playMode === 'shared' ? 'btn-primary' : 'btn-outline'} btn-sm bd-mode-btn" data-mode="shared">
              Shared Phone ${ICONS.phone}
            </button>
            <button type="button" class="btn ${this.playMode === 'solo' ? 'btn-primary' : 'btn-outline'} btn-sm bd-mode-btn" data-mode="solo">
              Solo vs Bot ${ICONS.bot}
            </button>
            ${this.app?.isAuthorized?.() ? `
              <button type="button" class="btn ${this.playMode === 'live' ? 'btn-primary' : 'btn-outline'} btn-sm bd-mode-btn" data-mode="live">
                2-Phone Live ${ICONS.dot}
              </button>
            ` : ''}
          </div>
        </div>

        
        <div class="bd-actions-row">
          <button type="button" class="btn btn-primary btn-large bd-btn-play-cta" id="bd-btn-play">
            Let's Play ${ICONS.heart}
          </button>
          <button type="button" class="btn btn-secondary bd-btn-setup-cta" id="bd-btn-setup">
            Setup ${ICONS.gear}
          </button>
        </div>

        
        <div class="bd-safety-micro">
          ${ICONS.shield} <span>Clear your room. Swap sprint for a 5s victory dance anytime!</span>
        </div>
      </div>
    `;

    this.container.querySelectorAll('.bd-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playPop();
        this.playMode = btn.dataset.mode;
        this.renderIntroScreen();
      });
    });

    document.getElementById('bd-btn-play')?.addEventListener('click', () => {
      sounds.playSuccess?.() || sounds.playPop();
      this.startMatch();
    });

    document.getElementById('bd-btn-setup')?.addEventListener('click', () => {
      sounds.playPop();
      this.renderSetupScreen();
    });
  }

  renderSetupScreen() {
    this.phase = 'setup';

    this.container.innerHTML = `
      <div class="bd-screen bd-setup-screen">
        <div class="bd-badge-pill">Match Settings ${ICONS.gear}</div>
        <h2 class="bd-screen-title">Customize Your Duel</h2>
        <p class="bd-screen-subtitle">Adjust length and penalties for your date night.</p>

        
        <div class="bd-setup-card">
          <h4>Match Length</h4>
          <div class="bd-pill-selector" id="bd-bestof-pills">
            <button class="bd-pill ${this.bestOf === 3 ? 'active' : ''}" data-val="3">Best of 3 (2 Wins)</button>
            <button class="bd-pill ${this.bestOf === 5 ? 'active' : ''}" data-val="5">Best of 5 (3 Wins) ${ICONS.strawberry}</button>
            <button class="bd-pill ${this.bestOf === 7 ? 'active' : ''}" data-val="7">Best of 7 (4 Wins)</button>
          </div>
        </div>

        
        <div class="bd-setup-card">
          <h4>Food on the Line</h4>
          <div class="bd-pill-selector" id="bd-food-pills">
            <button class="bd-pill ${this.foodType === 'Snacks' ? 'active' : ''}" data-val="Snacks">Snacks ${ICONS.snack}</button>
            <button class="bd-pill ${this.foodType === 'Dessert' ? 'active' : ''}" data-val="Dessert">Dessert ${ICONS.sparkles}</button>
            <button class="bd-pill ${this.foodType === 'Fries' ? 'active' : ''}" data-val="Fries">French Fries ${ICONS.fire}</button>
            <button class="bd-pill ${this.foodType === 'Points Only' ? 'active' : ''}" data-val="Points Only">Points Only ${ICONS.cup}</button>
          </div>
        </div>

        
        <div class="bd-setup-card">
          <h4>Loser Action</h4>
          <div class="bd-pill-selector" id="bd-action-pills">
            <button class="bd-pill ${this.loserAction === LOSER_ACTIONS.WALL_TOUCH ? 'active' : ''}" data-val="${LOSER_ACTIONS.WALL_TOUCH}">
              Wall Touch Sprint ${ICONS.runner}
            </button>
            <button class="bd-pill ${this.loserAction === LOSER_ACTIONS.DANCE ? 'active' : ''}" data-val="${LOSER_ACTIONS.DANCE}">
              5-Sec Dance ${ICONS.sparkles}
            </button>
            <button class="bd-pill ${this.loserAction === LOSER_ACTIONS.SILLY_POSE ? 'active' : ''}" data-val="${LOSER_ACTIONS.SILLY_POSE}">
              Freeze Pose ${ICONS.theatre}
            </button>
            <button class="bd-pill ${this.loserAction === LOSER_ACTIONS.POINTS_ONLY ? 'active' : ''}" data-val="${LOSER_ACTIONS.POINTS_ONLY}">
              Comfy / Skip Action ${ICONS.cup}
            </button>
          </div>
        </div>

        <div class="bd-actions-row">
          <button class="btn btn-primary btn-lg" id="bd-btn-confirm-setup" style="display: inline-flex; align-items: center; gap: 6px;">Start Match ${ICONS.strawberry}</button>
          <button class="btn btn-secondary" id="bd-btn-back-intro">Back</button>
        </div>
      </div>
    `;

    document.querySelectorAll('#bd-bestof-pills .bd-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playPop();
        document.querySelectorAll('#bd-bestof-pills .bd-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.bestOf = parseInt(btn.dataset.val, 10);
        this.targetWins = getTargetWins(this.bestOf);
      });
    });

    document.querySelectorAll('#bd-food-pills .bd-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playPop();
        document.querySelectorAll('#bd-food-pills .bd-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.foodType = btn.dataset.val;
      });
    });

    document.querySelectorAll('#bd-action-pills .bd-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playPop();
        document.querySelectorAll('#bd-action-pills .bd-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.loserAction = btn.dataset.val;
        this.activeActionChoice = this.loserAction;
      });
    });

    document.getElementById('bd-btn-confirm-setup')?.addEventListener('click', () => {
      sounds.playSuccess?.() || sounds.playPop();
      this.startMatch();
    });

    document.getElementById('bd-btn-back-intro')?.addEventListener('click', () => {
      sounds.playPop();
      this.renderIntroScreen();
    });
  }

  startMatch() {
    this.round = 1;
    this.scores = [0, 0];
    this.choices = [null, null];
    this.winnerIndex = null;
    this.isTie = false;
    this.activeActionChoice = this.loserAction;
    this.targetWins = getTargetWins(this.bestOf);

    this.renderDuelScreen(0);
  }

  renderDuelScreen(activePlayerIdx = 0) {
    this.phase = activePlayerIdx === 0 ? 'duel_p1' : 'duel_p2';
    const activePlayerName = activePlayerIdx === 0 ? this.p1Name : this.p2Name;

    if (this.playMode === 'solo' && activePlayerIdx === 1) {
      const keys = [RPS_CHOICES.ROCK, RPS_CHOICES.PAPER, RPS_CHOICES.SCISSORS];
      this.choices[1] = keys[Math.floor(Math.random() * keys.length)];
      this.resolveDuel();
      return;
    }

    this.container.innerHTML = `
      <div class="bd-screen bd-duel-screen">
        
        <div class="bd-duel-header">
          <div class="bd-round-indicator">ROUND ${this.round} OF ${this.bestOf} (First to ${this.targetWins} wins)</div>
          <div class="bd-score-display">
            <span class="bd-player-tag ${activePlayerIdx === 0 ? 'active' : ''}">${this.escape(this.p1Name)}</span>
            <span class="bd-score-badge">${ICONS.strawberry} ${this.scores[0]} — ${this.scores[1]} ${ICONS.strawberry}</span>
            <span class="bd-player-tag ${activePlayerIdx === 1 ? 'active' : ''}">${this.escape(this.p2Name)}</span>
          </div>
        </div>

        
        <div class="bd-turn-hero">
          <div class="bd-turn-avatar">${activePlayerIdx === 0 ? ICONS.heart : ICONS.sparkles}</div>
          <h3 class="bd-turn-name">${this.escape(activePlayerName)}'s Turn</h3>
          <p class="bd-turn-sub">Pick your secret weapon without letting your partner peek! ${ICONS.eye}</p>
        </div>

        
        <div class="bd-rps-grid">
          <button class="bd-rps-btn" data-choice="${RPS_CHOICES.ROCK}">
            <span class="bd-rps-icon">${ICONS.rpsRock}</span>
            <span class="bd-rps-name">Rock</span>
            <span class="bd-rps-sub">Crushes scissors</span>
          </button>
          <button class="bd-rps-btn" data-choice="${RPS_CHOICES.PAPER}">
            <span class="bd-rps-icon">${ICONS.rpsPaper}</span>
            <span class="bd-rps-name">Paper</span>
            <span class="bd-rps-sub">Covers rock</span>
          </button>
          <button class="bd-rps-btn" data-choice="${RPS_CHOICES.SCISSORS}">
            <span class="bd-rps-icon">${ICONS.rpsScissors}</span>
            <span class="bd-rps-name">Scissors</span>
            <span class="bd-rps-sub">Cuts paper</span>
          </button>
        </div>
      </div>
    `;

    this.container.querySelectorAll('.bd-rps-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playPop();
        const choice = btn.dataset.choice;
        this.choices[activePlayerIdx] = choice;

        if (this.playMode === 'shared') {
          if (activePlayerIdx === 0) {

            this.renderHandoffScreen();
          } else {

            this.resolveDuel();
          }
        } else if (this.playMode === 'solo') {

          this.renderDuelScreen(1);
        } else if (this.playMode === 'live') {

          const myRoleIdx = (this.gm.syncRole === 'guest') ? 1 : 0;
          if (this.app?.sendGameRealtimeAction) {
            this.app.sendGameRealtimeAction('BITE_DASH_LOCK', {
              playerIdx: myRoleIdx,
              choice
            });
          }
          this.renderWaitingForPartnerPickScreen();
        }
      });
    });
  }

  renderHandoffScreen() {
    this.phase = 'handoff';

    this.container.innerHTML = `
      <div class="bd-screen bd-handoff-screen">
        <div class="bd-handoff-lock-icon">${ICONS.lock}</div>
        <h2 class="bd-screen-title">${this.escape(this.p1Name)}'s choice is locked!</h2>
        <p class="bd-screen-subtitle">Now pass the device to <strong>${this.escape(this.p2Name)}</strong> without peeking! ${ICONS.eye}</p>

        <div class="bd-handoff-card">
          <div class="bd-handoff-avatar" style="display: inline-flex; align-items: center; justify-content: center; gap: 10px;">${ICONS.heart} &rarr; ${ICONS.sparkles}</div>
          <p>Hand over the phone so they can pick their secret weapon!</p>
          <button class="btn btn-primary btn-lg" id="bd-btn-i-have-device" style="display: inline-flex; align-items: center; gap: 6px;">
            I am ${this.escape(this.p2Name)}! Let's Go ${ICONS.heart}
          </button>
        </div>
      </div>
    `;

    document.getElementById('bd-btn-i-have-device')?.addEventListener('click', () => {
      sounds.playSuccess?.() || sounds.playPop();
      this.renderDuelScreen(1);
    });
  }

  renderWaitingForPartnerPickScreen() {
    this.container.innerHTML = `
      <div class="bd-screen bd-waiting-pick-screen">
        <div class="bd-heart-pulse">${ICONS.envelope}</div>
        <h2 class="bd-screen-title">Choice Locked!</h2>
        <p class="bd-screen-subtitle">Waiting for ${this.escape(this.p2Name)} to lock in their choice...</p>
      </div>
    `;
  }

  resolveDuel() {
    this.phase = 'reveal';
    const c1 = this.choices[0];
    const c2 = this.choices[1];
    const winnerIdx = getRpsWinner(c1, c2);

    this.winnerIndex = winnerIdx;
    this.isTie = (winnerIdx === null);

    if (!this.isTie) {
      this.scores[winnerIdx]++;
    }

    if (this.isTie) {
      sounds.playPop();
    } else {
      sounds.playWin?.() || sounds.playSuccess?.();
    }

    this.renderRevealScreen();
  }

  renderRevealScreen() {
    const c1 = this.choices[0];
    const c2 = this.choices[1];
    const icon1 = c1 === 'rock' ? ICONS.rpsRock : (c1 === 'paper' ? ICONS.rpsPaper : ICONS.rpsScissors);
    const icon2 = c2 === 'rock' ? ICONS.rpsRock : (c2 === 'paper' ? ICONS.rpsPaper : ICONS.rpsScissors);

    if (this.isTie) {
      this.container.innerHTML = `
        <div class="bd-screen bd-reveal-screen bd-tie-screen">
          <div class="bd-round-indicator">ROUND ${this.round} • TIE! ${ICONS.twoHearts}</div>
          <h2 class="bd-screen-title">${COPY_BANK.TIE}</h2>
          <p class="bd-screen-subtitle">Both chose <strong>${c1.toUpperCase()}</strong>! No bites, no sprints—replay this round!</p>

          <div class="bd-clash-duo">
            <div class="bd-clash-side">
              <div class="bd-clash-icon">${icon1}</div>
              <div class="bd-clash-name">${this.escape(this.p1Name)}</div>
            </div>
            <div class="bd-clash-vs">TIE ${ICONS.handWave}</div>
            <div class="bd-clash-side">
              <div class="bd-clash-icon">${icon2}</div>
              <div class="bd-clash-name">${this.escape(this.p2Name)}</div>
            </div>
          </div>

          <div class="bd-actions-row">
            <button class="btn btn-primary btn-lg" id="bd-btn-tie-rematch" style="display: inline-flex; align-items: center; gap: 6px;">
              Run it back! ${ICONS.refresh}
            </button>
          </div>
        </div>
      `;

      document.getElementById('bd-btn-tie-rematch')?.addEventListener('click', () => {
        sounds.playPop();
        this.choices = [null, null];
        this.renderDuelScreen(0);
      });
      return;
    }

    const winnerIdx = this.winnerIndex;
    const loserIdx = winnerIdx === 0 ? 1 : 0;
    const winnerName = winnerIdx === 0 ? this.p1Name : this.p2Name;
    const loserName = loserIdx === 0 ? this.p1Name : this.p2Name;

    const matchWinner = checkMatchWinner(this.scores, this.targetWins);

    this.container.innerHTML = `
      <div class="bd-screen bd-reveal-screen">
        <div class="bd-round-indicator">ROUND ${this.round} RESULT</div>
        <div class="bd-score-display">
          <span>${this.escape(this.p1Name)}: <strong>${this.scores[0]}</strong></span>
          <span class="bd-score-badge">VS</span>
          <span>${this.escape(this.p2Name)}: <strong>${this.scores[1]}</strong></span>
        </div>

        
        <div class="bd-clash-duo">
          <div class="bd-clash-side ${winnerIdx === 0 ? 'winner' : 'loser'}">
            <div class="bd-clash-icon">${icon1}</div>
            <div class="bd-clash-badge">${winnerIdx === 0 ? `WINNER ${ICONS.trophy}` : 'DEFEATED'}</div>
            <div class="bd-clash-name">${this.escape(this.p1Name)} (${c1.toUpperCase()})</div>
          </div>

          <div class="bd-clash-vs">${ICONS.lightning}</div>

          <div class="bd-clash-side ${winnerIdx === 1 ? 'winner' : 'loser'}">
            <div class="bd-clash-icon">${icon2}</div>
            <div class="bd-clash-badge">${winnerIdx === 1 ? `WINNER ${ICONS.trophy}` : 'DEFEATED'}</div>
            <div class="bd-clash-name">${this.escape(this.p2Name)} (${c2.toUpperCase()})</div>
          </div>
        </div>

        
        <div class="bd-action-cards-grid">
          
          <div class="bd-action-card bd-card-bite">
            <div class="bd-action-pill-win">${ICONS.strawberry} BITE TIME</div>
            <h3>${this.escape(winnerName)} gets a bite!</h3>
            <p>${COPY_BANK.WINNER_BITE}</p>
            <div class="bd-action-instruction">Take one small bite of your snack! ${ICONS.snack}</div>
          </div>

          
          <div class="bd-action-card bd-card-dash">
            <div class="bd-action-pill-loss">${ICONS.runner} DASH TIME</div>
            <h3>${this.escape(loserName)}'s penalty!</h3>
            <p id="bd-loser-action-text">${this.getLoserActionText()}</p>

            <div class="bd-action-swapper">
              <span>Too cozy to run? </span>
              <button class="btn btn-outline btn-xs" id="bd-btn-swap-action" style="display: inline-flex; align-items: center; gap: 4px;">
                Switch to Dance ${ICONS.sparkles} / Pose ${ICONS.theatre}
              </button>
            </div>
          </div>
        </div>

        
        <div class="bd-actions-row">
          <button class="btn btn-primary btn-lg" id="bd-btn-next-round" style="display: inline-flex; align-items: center; gap: 6px;">
            ${matchWinner !== null ? `See Final Champion! ${ICONS.trophy}` : "We're back! Next round &rarr;"}
          </button>
        </div>
      </div>
    `;

    document.getElementById('bd-btn-swap-action')?.addEventListener('click', () => {
      sounds.playPop();
      if (this.activeActionChoice === LOSER_ACTIONS.WALL_TOUCH) {
        this.activeActionChoice = LOSER_ACTIONS.DANCE;
      } else if (this.activeActionChoice === LOSER_ACTIONS.DANCE) {
        this.activeActionChoice = LOSER_ACTIONS.SILLY_POSE;
      } else if (this.activeActionChoice === LOSER_ACTIONS.SILLY_POSE) {
        this.activeActionChoice = LOSER_ACTIONS.POINTS_ONLY;
      } else {
        this.activeActionChoice = LOSER_ACTIONS.WALL_TOUCH;
      }

      const txt = document.getElementById('bd-loser-action-text');
      if (txt) txt.textContent = this.getLoserActionText();
    });

    document.getElementById('bd-btn-next-round')?.addEventListener('click', () => {
      sounds.playPop();
      if (matchWinner !== null) {
        this.renderResultsScreen(matchWinner);
      } else {
        this.advanceToNextRound();
        if (this.playMode === 'live' && this.app?.sendGameRealtimeAction) {
          this.app.sendGameRealtimeAction('BITE_DASH_NEXT', {});
        }
      }
    });
  }

  getLoserActionText() {
    if (this.activeActionChoice === LOSER_ACTIONS.WALL_TOUCH) {
      return COPY_BANK.LOSER_DASH;
    } else if (this.activeActionChoice === LOSER_ACTIONS.DANCE) {
      return COPY_BANK.LOSER_DANCE;
    } else if (this.activeActionChoice === LOSER_ACTIONS.SILLY_POSE) {
      return COPY_BANK.LOSER_POSE;
    } else {
      return COPY_BANK.SKIP_ACTION;
    }
  }

  advanceToNextRound() {
    this.round++;
    this.choices = [null, null];
    this.winnerIndex = null;
    this.isTie = false;
    this.activeActionChoice = this.loserAction;
    this.renderDuelScreen(0);
  }

  renderResultsScreen(championIdx) {
    this.phase = 'results';
    sounds.playWin?.();

    const championName = championIdx === 0 ? this.p1Name : this.p2Name;
    const runnerUpName = championIdx === 0 ? this.p2Name : this.p1Name;

    this.container.innerHTML = `
      <div class="bd-screen bd-results-screen">
        <div class="bd-celebration-particles" style="display: flex; justify-content: center; gap: 8px;">${ICONS.strawberry} ${ICONS.heart} ${ICONS.trophy} ${ICONS.snack} ${ICONS.sparkles} ${ICONS.runner}</div>
        <div class="bd-trophy-large" style="display: flex; justify-content: center; margin: 16px 0;">${ICONS.trophy}</div>
        <h2 class="bd-screen-title">${this.escape(championName)} WINS THE DUEL!</h2>
        <p class="bd-screen-subtitle">${COPY_BANK.MATCH_WIN}</p>

        <div class="bd-final-scoreboard">
          <div class="bd-final-score-col ${championIdx === 0 ? 'winner' : ''}">
            <h4>${this.escape(this.p1Name)}</h4>
            <div class="bd-final-num">${this.scores[0]}</div>
            <p style="display: inline-flex; align-items: center; justify-content: center; gap: 4px;">${this.scores[0]} bites secured ${ICONS.snack}</p>
          </div>

          <div class="bd-final-vs">-</div>

          <div class="bd-final-score-col ${championIdx === 1 ? 'winner' : ''}">
            <h4>${this.escape(this.p2Name)}</h4>
            <div class="bd-final-num">${this.scores[1]}</div>
            <p style="display: inline-flex; align-items: center; justify-content: center; gap: 4px;">${this.scores[1]} bites secured ${ICONS.snack}</p>
          </div>
        </div>

        <p class="bd-post-blurb">
          Respect to ${this.escape(runnerUpName)} for surviving those dramatic sprints!
        </p>

        <div class="bd-actions-row">
          <button class="btn btn-primary btn-lg" id="bd-btn-rematch-final">
            ${COPY_BANK.REMATCH}
          </button>
          <button class="btn btn-secondary" id="bd-btn-exit-final" style="display: inline-flex; align-items: center; gap: 6px;" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : (document.getElementById('btn-close-game-modal')?.click())">
            Back to Games Hub ${ICONS.home}
          </button>
        </div>
      </div>
    `;

    document.getElementById('bd-btn-rematch-final')?.addEventListener('click', () => {
      sounds.playSuccess?.() || sounds.playPop();
      if (this.playMode === 'live' && this.app?.sendGameRealtimeAction) {
        this.app.sendGameRealtimeAction('BITE_DASH_REMATCH', {});
      }
      this.startMatch();
    });

    document.getElementById('bd-btn-exit-final')?.addEventListener('click', () => {
      sounds.playPop();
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
