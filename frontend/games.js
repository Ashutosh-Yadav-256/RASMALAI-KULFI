import { guardSnapshot } from './snapshotGuard.js';
import { LiveGame } from './liveGame.js';
import { ICONS } from './icons.js';
import {
  SYNC_OR_SINK_QUESTIONS,
  DAILY_QUESTIONS,
  THIS_OR_THAT_CARDS,
  NEVER_HAVE_I_EVER,
  DRAW_PROMPTS,
  HOW_WELL_DO_YOU_KNOW_ME_PACK,
  SAME_PAGE_SCENARIOS,
  DATE_NIGHT_ROULETTE_ACTIVITIES,
  SECRET_SIDE_QUESTS_PACK,
  DECODE_MY_MOOD_CONFIG,
  OUR_STORY_PROMPTS
} from './questionsData.js';
import { sounds } from './audio.js';
import { ObjectGuessGame } from './objectGuessGame.js?v=47.0';
import { GuessNumberGame } from './guessNumberGame.js?v=47.0';
import { BiteAndDashGame } from './biteAndDashGame.js?v=47.0';
import { MiniSudokuGame } from './miniSudokuGame.js?v=47.0';
import { AlooGolfGame } from './alooGolfGame.js?v=47.0';
import { SpeedChessGame } from './speedChessGame.js?v=47.0';
import { LoveHangmanGame } from './loveHangmanGame.js?v=47.0';
import { CoupleJigsawGame } from './coupleJigsawGame.js?v=47.0';
import { LudoDuelGame } from './ludoDuelGame.js?v=47.0';
import { PenaltyShootoutGame } from './penaltyShootoutGame.js?v=47.0';
import { BasketballRivalryGame } from './basketballRivalryGame.js?v=47.0';

export class GameManager {
  constructor(app) {
    this.app = app;
    this.close = this.close.bind(this);
    this.closeAndGoHome = this.closeAndGoHome.bind(this);
    this.liveGame = new LiveGame(this);
    this.activeGame = null;
    this.container = document.getElementById('game-modal-body');
    this.isSynchronized = false;
    this.syncSessionId = null;
    this.syncRole = null;
    this.realtimeHandler = null;
    this.objectGuessGame = new ObjectGuessGame(this);
    this.guessNumberGame = new GuessNumberGame(this);
    this.biteAndDashGame = new BiteAndDashGame(this);
    this.miniSudokuGame = new MiniSudokuGame(this);
    this.alooGolfGame = new AlooGolfGame(this);
    this.speedChessGame = new SpeedChessGame(this);
    this.loveHangmanGame = new LoveHangmanGame(this);
    this.coupleJigsawGame = new CoupleJigsawGame(this);
    this.ludoDuelGame = new LudoDuelGame(this);
    this.penaltyShootoutGame = new PenaltyShootoutGame(this);
    this.basketballRivalryGame = new BasketballRivalryGame(this);
    for (const game of [this.objectGuessGame, this.guessNumberGame, this.miniSudokuGame,
      this.alooGolfGame, this.speedChessGame, this.loveHangmanGame, this.coupleJigsawGame,
      this.ludoDuelGame, this.penaltyShootoutGame, this.basketballRivalryGame]) {
      for (const field of ['snapshot', 'state', 'matchState']) if (field in game) guardSnapshot(game, field);
    }
  }

  _showGameModal(gameKey) {
    const modal = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('game-modal') : null;
    if (modal?.classList) {
      if (typeof modal.classList.add === 'function') {
        modal.classList.add('active');
      }
      if (typeof modal.classList.remove === 'function') {
        modal.classList.remove('has-custom-header');
      }
    }
    if (typeof document !== 'undefined') {
      if (typeof document.body?.classList?.add === 'function') document.body.classList.add('in-game-modal');
      if (typeof document.documentElement?.classList?.add === 'function') document.documentElement.classList.add('in-game-modal');
      const bottomNav = typeof document.querySelector === 'function' ? document.querySelector('.bottom-nav') : null;
      if (bottomNav?.style?.setProperty) bottomNav.style.setProperty('display', 'none', 'important');
      const desktopNav = typeof document.querySelector === 'function' ? document.querySelector('.desktop-nav') : null;
      if (desktopNav?.style?.setProperty) desktopNav.style.setProperty('display', 'none', 'important');
      const appHeader = typeof document.querySelector === 'function' ? document.querySelector('.app-header') : null;
      if (appHeader?.style?.setProperty) appHeader.style.setProperty('display', 'none', 'important');
    }
  }

  start(gameKey) {
    if (this.app && !this.app.isAuthorized()) {
      this.app.promptAuthorization('Couple Space Required: Please create your space or join with an invite link to play games!');
      return;
    }
    sounds.playPop();
    this.isSynchronized = false;
    this.syncSessionId = null;
    this.activeGame = gameKey;
    this._showGameModal(gameKey);

    switch (gameKey) {
      case 'guess_my_object':
        this.objectGuessGame.start();
        break;
      case 'guess_my_number':
        this.guessNumberGame.start();
        break;
      case 'bite_and_dash':
        this.biteAndDashGame.start();
        break;
      case 'mini_sudoku':
        this.miniSudokuGame.start();
        break;
      case 'aloo_golf':
        this.alooGolfGame.start();
        break;
      case 'chess':
        this.speedChessGame.start();
        break;
      case 'hangman':
        this.loveHangmanGame.start();
        break;
      case 'jigsaw':
        this.coupleJigsawGame.start();
        break;
      case 'ludo_duel':
        this.ludoDuelGame.start();
        break;
      case 'penalty':
      case 'penalty_shootout':
        this.penaltyShootoutGame.start();
        break;
      case 'basketball_rivalry':
      case 'basketball':
        this.basketballRivalryGame.start();
        break;
      case 'how_well_know_me':
        this.renderHowWellDoYouKnowMe();
        break;
      case 'same_page':
        this.renderSamePage();
        break;
      case 'date_night_roulette':
        this.renderDateNightRoulette();
        break;
      case 'secret_side_quests':
        this.renderSecretSideQuests();
        break;
      case 'decode_my_mood':
        this.renderDecodeMyMood();
        break;
      case 'our_story':
        this.renderOurStory();
        break;
      case 'sync_or_sink':
        this.renderSyncOrSink();
        break;
      case 'daily_questions':
        this.renderDailyQuestions();
        break;
      case 'this_or_that':
        this.renderThisOrThat();
        break;
      case 'never_have_i_ever':
        this.renderNeverHaveIEver();
        break;
      case 'connect_four':
        this.renderConnectFour();
        break;
      case 'snatch_the_fries':
        this.renderSnatchFries();
        break;
      case 'can_you_draw_this':
        this.renderDrawGuess();
        break;
      case 'bhaag_simran_bhaag':
        this.renderBhaagSimran();
        break;
      default:
        this.renderGenericGame(gameKey);
        break;
    }
  }

  startSynchronized(gameKey, sessionId, myParticipantId, data) {
    this.close(false);
    sounds.playPop();
    this.isSynchronized = true;
    this.syncSessionId = sessionId;
    this.syncRole = (this.app.state.room?.role === 'host') ? 'host' : 'guest';
    this.activeGame = gameKey;
    this.restorePath = data?.recovery ? data.liveSnapshot?.dedicatedPath : null;
    this._showGameModal(gameKey);

    const badge = document.getElementById('modal-game-badge');
    if (badge) badge.innerHTML = `2-Player Live Sync ${ICONS.dot}`;

    if (data?.liveSnapshot?.authoritative) {
      this.liveGame.start(data.liveSnapshot);
      return;
    }

    switch (gameKey) {
      case 'guess_my_object':
        this.objectGuessGame.start();
        break;
      case 'guess_my_number':
        this.guessNumberGame.start();
        break;
      case 'bite_and_dash':
        this.biteAndDashGame.start();
        break;
      case 'mini_sudoku':
        this.miniSudokuGame.start();
        break;
      case 'aloo_golf':
        this.alooGolfGame.start();
        break;
      case 'chess':
        this.speedChessGame.start();
        break;
      case 'hangman':
        this.loveHangmanGame.start();
        break;
      case 'jigsaw':
        this.coupleJigsawGame.start();
        break;
      case 'ludo_duel':
        this.ludoDuelGame.start();
        break;
      case 'penalty':
      case 'penalty_shootout':
        this.penaltyShootoutGame.start();
        break;
      case 'basketball_rivalry':
      case 'basketball':
        this.basketballRivalryGame.start();
        break;
      case 'how_well_know_me':
        this.renderHowWellDoYouKnowMe();
        break;
      case 'same_page':
        this.renderSamePage();
        break;
      default:
        this.start(gameKey);
        break;
    }
  }

  async sendGameChat(url, options) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message || 'Message was not accepted. Please retry.');
      }
      return response;
    } catch (error) {
      this.app.showToastNotification?.({ title: 'Game message not sent', body: error.message });
      throw error;
    }
  }

  showConnectionFailure(retry) {
    this.container.innerHTML = '<div class="game-view"><h2>Could not load the shared game</h2><p>Your session is still saved. Check your connection and retry.</p><button class="btn btn-primary" id="retry-game-load">Retry connection</button></div>';
    this.container.querySelector('#retry-game-load').onclick = retry;
  }

  async fetchGame(url, options) {
    const restore = this.restorePath;
    if (restore?.startsWith(url + '/')) {
      const response = await fetch(restore, { headers: options.headers });
      if (response.ok && this.restorePath === restore) this.restorePath = null;
      return response;
    }
    return fetch(url, options);
  }

  async reconcileDedicated() {
    const games = { guess_my_object: this.objectGuessGame, guess_my_number: this.guessNumberGame,
      mini_sudoku: this.miniSudokuGame, aloo_golf: this.alooGolfGame, chess: this.speedChessGame,
      hangman: this.loveHangmanGame, jigsaw: this.coupleJigsawGame, ludo_duel: this.ludoDuelGame,
      penalty: this.penaltyShootoutGame, basketball_rivalry: this.basketballRivalryGame };
    const game = games[this.activeGame];
    if (!game || !this.syncSessionId) return;
    const room = this.app.state.room;
    const response = await fetch('/api/games/current', { headers: { Authorization: `Bearer ${room.sessionToken}` } });
    if (!response.ok) return;
    const { snapshot } = await response.json();
    if (!snapshot || snapshot.id !== this.syncSessionId || !snapshot.dedicatedPath) return;
    const responseState = await fetch(snapshot.dedicatedPath, { headers: { Authorization: `Bearer ${this.app.state.room.sessionToken}` } });
    if (!responseState.ok || games[this.activeGame] !== game || this.app.state.room !== room || this.syncSessionId !== snapshot.id) return;
    const state = await responseState.json();
    if ('matchState' in game) { game.updateState(state); return; }
    if ('snapshot' in game) game.snapshot = state;
    else game.state = state;
    if (game.renderCurrentState) game.renderCurrentState();
    else if (game.renderPieces) { if (document.getElementById('cj-board-stage')) game.renderPieces(); else game.renderGameBoard(); }
    else if (game.renderScreen) game.renderScreen();
    else game.render();
  }

  startSolo(gameKey) {
    sounds.playPop();
    this.isSynchronized = false;
    this.syncSessionId = null;
    this.syncRole = null;
    this.activeGame = gameKey;
    this._showGameModal(gameKey);

    const badge = document.getElementById('modal-game-badge');
    if (badge) badge.innerHTML = `Solo Practice ${ICONS.target}`;

    switch (gameKey) {
      case 'guess_my_object':
        this.objectGuessGame.start();
        break;
      case 'guess_my_number':
        this.guessNumberGame.start();
        break;
      case 'bite_and_dash':
        this.biteAndDashGame.start();
        break;
      case 'mini_sudoku':
        this.miniSudokuGame.startSolo();
        break;
      case 'aloo_golf':
        this.alooGolfGame.startSolo();
        break;
      case 'chess':
        this.speedChessGame.startSolo();
        break;
      case 'hangman':
        this.loveHangmanGame.startSolo();
        break;
      case 'jigsaw':
        this.coupleJigsawGame.startSolo();
        break;
      case 'ludo_duel':
        this.ludoDuelGame.startSolo();
        break;
      case 'penalty':
      case 'penalty_shootout':
        this.penaltyShootoutGame.startSolo();
        break;
      case 'basketball_rivalry':
      case 'basketball':
        this.basketballRivalryGame.startSolo();
        break;
      case 'how_well_know_me':
        this.renderHowWellDoYouKnowMe();
        break;
      case 'same_page':
        this.renderSamePage();
        break;
      default:
        this.start(gameKey);
        break;
    }
  }

  handleRealtimeAction(actionData) {
    if (actionData.message?.id && /CHAT_MESSAGE$/.test(actionData.type)) {
      const seen = this.gameChatEvents ||= new Set();
      if (seen.has(actionData.message.id)) return;
      seen.add(actionData.message.id);
    }
    if (actionData.type === 'GAME_REALTIME_ACTION' && (actionData.gameKey !== this.activeGame || (actionData.sessionId && actionData.sessionId !== this.syncSessionId))) return;
    if (actionData.action === 'GAME_CLOSED') {
      this.close(false);
      if (this.app && typeof this.app.showToastNotification === 'function') {
        const sender = actionData.data?.sender || 'Partner';
        this.app.showToastNotification({
          icon: ICONS.handWave,
          title: 'Game Exited',
          body: `${sender} closed the game session.`
        });
      }
      return;
    }
    if (this.realtimeHandler) {
      this.realtimeHandler(actionData);
    }
    if (this.miniSudokuGame && this.activeGame === 'mini_sudoku') {
      if (!this.realtimeHandler) this.miniSudokuGame.handleIncomingWsEvent(actionData);
    }
    if (this.alooGolfGame && this.activeGame === 'aloo_golf') {
      this.alooGolfGame.handleRealtimeAction(actionData);
    }
    if (this.speedChessGame && this.activeGame === 'chess') {
      this.speedChessGame.handleRealtimeAction(actionData);
    }
    if (this.loveHangmanGame && this.activeGame === 'hangman') {
      this.loveHangmanGame.handleRealtimeAction(actionData);
    }
    if (this.coupleJigsawGame && ["jigsaw"].includes(this.activeGame)) {
      this.coupleJigsawGame.handleRealtimeAction(actionData);
    }
    if (this.ludoDuelGame && ["ludo_duel"].includes(this.activeGame)) {
      this.ludoDuelGame.handleRealtimeAction(actionData);
    }
    if (this.penaltyShootoutGame && ["penalty", "penalty_shootout"].includes(this.activeGame)) {
      this.penaltyShootoutGame.handleRealtimeAction(actionData);
    }
    if (this.basketballRivalryGame && ["basketball_rivalry", "basketball"].includes(this.activeGame)) {
      this.basketballRivalryGame.handleRealtimeAction(actionData);
    }
  }

  close(notifyPartner = true) {
    if (notifyPartner && this.liveGame?.id) {
      return this.liveGame.command('close');
    }
    this.liveGame?.close();
    sounds.playPop();
    if (this.objectGuessGame) {
      this.objectGuessGame.close();
    }
    if (this.guessNumberGame) {
      this.guessNumberGame.close();
    }
    if (this.biteAndDashGame) {
      this.biteAndDashGame.close();
    }
    if (this.miniSudokuGame) {
      this.miniSudokuGame.close();
    }
    if (this.alooGolfGame) {
      this.alooGolfGame.close();
    }
    if (this.speedChessGame) {
      this.speedChessGame.close();
    }
    if (this.loveHangmanGame) {
      this.loveHangmanGame.close();
    }
    if (this.coupleJigsawGame) {
      this.coupleJigsawGame.close();
    }
    if (this.ludoDuelGame) {
      this.ludoDuelGame.close();
    }
    if (this.penaltyShootoutGame) {
      this.penaltyShootoutGame.close();
    }
    if (this.basketballRivalryGame) {
      this.basketballRivalryGame.close();
    }
    const modal = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('game-modal') : null;
    if (modal?.classList && typeof modal.classList.remove === 'function') {
      modal.classList.remove('active');
      modal.classList.remove('has-custom-header');
    }
    if (typeof document !== 'undefined') {
      if (typeof document.body?.classList?.remove === 'function') document.body.classList.remove('in-game-modal');
      if (typeof document.documentElement?.classList?.remove === 'function') document.documentElement.classList.remove('in-game-modal');
      const bottomNav = typeof document.querySelector === 'function' ? document.querySelector('.bottom-nav') : null;
      if (bottomNav?.style?.removeProperty) bottomNav.style.removeProperty('display');
      const desktopNav = typeof document.querySelector === 'function' ? document.querySelector('.desktop-nav') : null;
      if (desktopNav?.style?.removeProperty) desktopNav.style.removeProperty('display');
      const appHeader = typeof document.querySelector === 'function' ? document.querySelector('.app-header') : null;
      if (appHeader?.style?.removeProperty) appHeader.style.removeProperty('display');
    }
    if (this.cleanupCurrentGame) {
      this.cleanupCurrentGame();
      this.cleanupCurrentGame = null;
    }
    if (notifyPartner && this.isSynchronized && this.app && typeof this.app.sendGameRealtimeAction === 'function') {
      this.app.sendGameRealtimeAction('GAME_CLOSED', {
        sender: this.app.state?.user?.name || 'Partner'
      });
    }
    this.realtimeHandler = null;
    this.isSynchronized = false;
    this.syncSessionId = null;
    this.activeGame = null;

    if (this.app && typeof this.app.switchTab === 'function') {
      const target = (this.app.isAuthorized && this.app.isAuthorized()) ? 'home' : 'hero';
      this.app.switchTab(target);
      const homeView = typeof document !== 'undefined' ? document.getElementById('view-home') : null;
      if (homeView) homeView.scrollTop = 0;
    }
  }

  closeAndGoHome(notifyPartner = true) {
    this.close(notifyPartner);
    if (this.app && typeof this.app.switchTab === 'function') {
      const target = (this.app.isAuthorized && this.app.isAuthorized()) ? 'home' : 'hero';
      this.app.switchTab(target);
      const homeView = typeof document !== 'undefined' ? document.getElementById('view-home') : null;
      if (homeView) homeView.scrollTop = 0;
    }
  }

  handlePartnerStartedGame(data) {
    sounds.playPop();
    this.activeGame = data.gameId;
    this._showGameModal(data.gameId);

    switch (data.gameId) {
      case 'how_well_know_me':
        this.renderHowWellDoYouKnowMe(data.snapshot);
        break;
      case 'same_page':
        this.renderSamePage(data.snapshot);
        break;
      case 'date_night_roulette':
        this.renderDateNightRoulette();
        break;
      case 'secret_side_quests':
        this.renderSecretSideQuests();
        break;
      case 'decode_my_mood':
        this.renderDecodeMyMood();
        break;
      case 'our_story':
        this.renderOurStory();
        break;
      default:
        this.start(data.gameId);
        break;
    }
  }

  renderHowWellDoYouKnowMe(existingSnapshot = null) {
    const rounds = HOW_WELL_DO_YOU_KNOW_ME_PACK;
    let currentRoundIdx = 0;
    const escapeHtml = (s) => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[m]);
    const user = escapeHtml(this.app.state.user.name || "You");
    const partner = escapeHtml(this.app.state.partner.name || "Partner");

    const renderRound = () => {
      const q = rounds[currentRoundIdx];
      let selfChoice = null;
      let predictChoice = null;

      if (this.isSynchronized) {

        const isTarget = (currentRoundIdx % 2 === 0) ? (this.syncRole === 'host') : (this.syncRole === 'guest');
        const targetName = (currentRoundIdx % 2 === 0)
          ? (this.syncRole === 'host' ? user : partner)
          : (this.syncRole === 'host' ? partner : user);
        const predictorName = (currentRoundIdx % 2 === 0)
          ? (this.syncRole === 'host' ? partner : user)
          : (this.syncRole === 'host' ? user : partner);

        let lockedTargetChoice = null;

        this.realtimeHandler = (actionMsg) => {
          if (actionMsg.action === 'TARGET_LOCKED' && !isTarget) {
            sounds.playChime();
            lockedTargetChoice = actionMsg.data.targetChoice;
            renderSyncPredictTurn();
          } else if (actionMsg.action === 'PREDICT_SUBMITTED') {
            sounds.playChime();
            const chosenTarget = isTarget ? selfChoice : actionMsg.data.targetChoice;
            renderSyncReveal(chosenTarget, actionMsg.data.predictChoice);
          } else if (actionMsg.action === 'NEXT_ROUND') {
            currentRoundIdx = actionMsg.data.roundIdx;
            if (currentRoundIdx < rounds.length) {
              renderRound();
            } else {
              this.app.recordGamePlayed();
              this.close();
            }
          }
        };

        if (isTarget) {

          this.container.innerHTML = `
            <div class="game-view">
              <div class="game-header-tag">
                <span class="badge category-badge">${q.category}</span>
                <span class="badge round-badge">Round ${currentRoundIdx + 1} of ${rounds.length}</span>
              </div>
              <h2 class="game-title">${q.question}</h2>
              <p class="game-turn-prompt"><strong>${user}</strong>, pick what recharges YOU privately!</p>
              <div class="options-grid">
                ${q.options.map((opt, i) => `
                  <button class="option-card" data-idx="${i}">
                    <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                    <span class="opt-text">${opt}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          `;

          this.container.querySelectorAll('.option-card').forEach(btn => {
            btn.addEventListener('click', () => {
              sounds.playPop();
              selfChoice = parseInt(btn.dataset.idx, 10);

              this.app.sendGameRealtimeAction('TARGET_LOCKED', {
                roundIdx: currentRoundIdx,
                targetChoice: selfChoice
              });

              this.container.innerHTML = `
                <div class="game-view text-center" style="padding: 40px 16px;">
                  <div style="font-size: 40px; margin-bottom: 14px; color: var(--accent-green);">${ICONS.lock}</div>
                  <h3 class="game-title">Your secret choice is locked in!</h3>
                  <div class="compare-box mt-3 mb-4" style="display: inline-block; padding: 10px 18px;">
                    You chose: <strong>${q.options[selfChoice]}</strong>
                  </div>
                  <p class="small text-muted">Waiting for <strong>${partner}</strong> to predict your answer on their screen...</p>
                </div>
              `;
            });
          });
        } else {

          this.container.innerHTML = `
            <div class="game-view text-center" style="padding: 40px 16px;">
              <div class="radar-pulse" style="position: relative; margin: 0 auto 16px;"></div>
              <h3 class="game-title">Waiting for ${partner}...</h3>
              <p class="small text-muted" style="max-width: 320px; margin: 10px auto 0;">
                <strong>${partner}</strong> is currently choosing their secret answer to:<br>
                <em>"${q.question}"</em>
              </p>
            </div>
          `;
        }

        const renderSyncPredictTurn = () => {
          this.container.innerHTML = `
            <div class="game-view">
              <div class="game-header-tag">
                <span class="badge category-badge">Your Prediction</span>
                <span class="badge round-badge">Round ${currentRoundIdx + 1}</span>
              </div>
              <h2 class="game-title">${q.predictQuestion}</h2>
              <p class="game-turn-prompt"><strong>${user}</strong>, what do you think ${partner} picked?</p>
              <div class="options-grid">
                ${q.options.map((opt, i) => `
                  <button class="option-card" data-idx="${i}">
                    <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                    <span class="opt-text">${opt}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          `;

          this.container.querySelectorAll('.option-card').forEach(btn => {
            btn.addEventListener('click', () => {
              sounds.playPop();
              predictChoice = parseInt(btn.dataset.idx, 10);

              this.app.sendGameRealtimeAction('PREDICT_SUBMITTED', {
                roundIdx: currentRoundIdx,
                predictChoice,
                targetChoice: lockedTargetChoice
              });
              renderSyncReveal(lockedTargetChoice, predictChoice);
            });
          });
        };

        const renderSyncReveal = (targetVal, predVal) => {
          const isMatch = targetVal === predVal;
          if (isMatch) {
            sounds.playSyncMatch();
            this.app.addGems(40);
            this.app.fireConfetti();
          } else {
            sounds.playChime();
          }

          this.container.innerHTML = `
            <div class="game-view result-screen text-center">
              <div class="result-badge ${isMatch ? 'match' : 'sink'}">
                ${isMatch ? 'SPOT ON PREDICTION!' : 'A SWEET DISCOVERY!'}
              </div>
              <h2 class="game-title" style="font-size: 22px;">
                ${isMatch ? 'You Know Your Partner Inside Out!' : 'Now You Know For Next Time!'}
              </h2>

              <div class="comparison-cards mt-3">
                <div class="compare-box">
                  <span class="avatar-label">${targetName} chose:</span>
                  <div class="choice-bubble">${q.options[targetVal]}</div>
                </div>
                <div class="compare-divider">${isMatch ? ICONS.heart : ICONS.sparkles}</div>
                <div class="compare-box">
                  <span class="avatar-label">${predictorName} predicted:</span>
                  <div class="choice-bubble">${q.options[predVal]}</div>
                </div>
              </div>

              <div class="compare-box mt-3" style="text-align: left; padding: 12px 14px; background: rgba(255,143,31,0.08); border-color: rgba(255,143,31,0.25);">
                <span style="font-size: 13px; color: var(--accent-peach); display: inline-flex; align-items: center; gap: 4px;">${ICONS.chat} Talk About It:</span>
                <p style="font-size: 13px; color: var(--text-primary); margin-top: 4px;">${q.followUp}</p>
              </div>

              <div style="display: flex; gap: 10px; margin-top: 20px;">
                <button class="btn btn-outline flex-1" id="btn-save-moment" style="font-size: 13px;">
                  Save to Moments
                </button>
                <button class="btn btn-primary flex-1" id="btn-next-round" style="font-size: 13px;">
                  ${currentRoundIdx + 1 < rounds.length ? 'Next Question →' : 'Finish Game'}
                </button>
              </div>
            </div>
          `;

          const saveBtn = document.getElementById('btn-save-moment');
          if (saveBtn) {
            saveBtn.addEventListener('click', async () => {
              sounds.playPop();
              saveBtn.disabled = true;
              saveBtn.textContent = 'Saving...';
              await this.app.saveMomentToJournal({
                sourceType: 'how_well_know_me',
                title: `How Well Do You Know Me? (${q.category})`,
                content: {
                  question: q.question,
                  targetAnswer: q.options[targetVal],
                  prediction: q.options[predVal],
                  isMatch,
                  followUp: q.followUp
                },
                tags: 'game,quiz'
              });
              saveBtn.textContent = 'Saved to Moments!';
            });
          }

          const nextBtn = document.getElementById('btn-next-round');
          if (nextBtn) {
            nextBtn.addEventListener('click', () => {
              sounds.playPop();
              if (currentRoundIdx + 1 < rounds.length) {
                this.app.sendGameRealtimeAction('NEXT_ROUND', { roundIdx: currentRoundIdx + 1 });
                currentRoundIdx++;
                renderRound();
              } else {
                this.app.recordGamePlayed();
                this.close();
              }
            });
          }
        };

        return;
      }

      const renderLocalTurn1 = () => {
        this.container.innerHTML = `
          <div class="game-view">
            <div class="game-header-tag">
              <span class="badge category-badge">${q.category}</span>
              <span class="badge round-badge">Round ${currentRoundIdx + 1} of ${rounds.length}</span>
            </div>
            <h2 class="game-title">${q.question}</h2>
            <p class="game-turn-prompt"><strong>${user}</strong>, pick what recharges YOU privately!</p>
            <div class="options-grid">
              ${q.options.map((opt, i) => `
                <button class="option-card" data-idx="${i}">
                  <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                  <span class="opt-text">${opt}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;
        this.container.querySelectorAll('.option-card').forEach(btn => {
          btn.addEventListener('click', () => {
            sounds.playPop();
            selfChoice = parseInt(btn.dataset.idx);
            renderLocalPass();
          });
        });
      };

      const renderLocalPass = () => {
        this.container.innerHTML = `
          <div class="game-view text-center" style="padding: 30px 10px;">
            <div style="margin-bottom: 16px;">${ICONS.heart}</div>
            <h2 class="game-title">Pass the phone to ${partner}!</h2>
            <p class="game-subtitle mt-2">No peeking! ${partner} will now predict what ${user} chose.</p>
            <button class="btn btn-primary mt-4" id="btn-partner-ready" style="padding: 14px 28px; font-size: 16px;">
              I'm ${partner}, Let's Predict!
            </button>
          </div>
        `;
        document.getElementById('btn-partner-ready').addEventListener('click', () => {
          sounds.playPop();
          renderLocalTurn2();
        });
      };

      const renderLocalTurn2 = () => {
        this.container.innerHTML = `
          <div class="game-view">
            <div class="game-header-tag">
              <span class="badge category-badge">Partner Prediction</span>
              <span class="badge round-badge">Round ${currentRoundIdx + 1}</span>
            </div>
            <h2 class="game-title">${q.predictQuestion}</h2>
            <p class="game-turn-prompt"><strong>${partner}</strong>, what do you think ${user} picked?</p>
            <div class="options-grid">
              ${q.options.map((opt, i) => `
                <button class="option-card" data-idx="${i}">
                  <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                  <span class="opt-text">${opt}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;
        this.container.querySelectorAll('.option-card').forEach(btn => {
          btn.addEventListener('click', () => {
            sounds.playPop();
            predictChoice = parseInt(btn.dataset.idx);
            renderReveal();
          });
        });
      };

      const renderReveal = () => {
        const isMatch = selfChoice === predictChoice;
        if (isMatch) {
          sounds.playSyncMatch();
          this.app.addGems(40);
          this.app.fireConfetti();
        } else {
          sounds.playChime();
        }

        this.container.innerHTML = `
          <div class="game-view result-screen text-center">
            <div class="result-badge ${isMatch ? 'match' : 'sink'}">
              ${isMatch ? 'SPOT ON PREDICTION!' : 'A SWEET DISCOVERY!'}
            </div>
            <h2 class="game-title" style="font-size: 22px;">
              ${isMatch ? 'You Know Your Partner Inside Out!' : 'Now You Know For Next Time!'}
            </h2>

            <div class="comparison-cards mt-3">
              <div class="compare-box">
                <span class="avatar-label">${user} chose:</span>
                <div class="choice-bubble">${q.options[selfChoice]}</div>
              </div>
              <div class="compare-divider">${isMatch ? ICONS.heart : ICONS.sparkles}</div>
              <div class="compare-box">
                <span class="avatar-label">${partner} predicted:</span>
                <div class="choice-bubble">${q.options[predictChoice]}</div>
              </div>
            </div>

            <div class="compare-box mt-3" style="text-align: left; padding: 12px 14px; background: rgba(255,143,31,0.08); border-color: rgba(255,143,31,0.25);">
              <span style="font-size: 13px; color: var(--accent-peach); display: inline-flex; align-items: center; gap: 4px;">${ICONS.chat} Talk About It:</span>
              <p style="font-size: 13px; color: var(--text-primary); margin-top: 4px;">${q.followUp}</p>
            </div>

            <div style="display: flex; gap: 10px; margin-top: 20px;">
              <button class="btn btn-outline flex-1" id="btn-save-moment" style="font-size: 13px;">
                Save to Moments
              </button>
              <button class="btn btn-primary flex-1" id="btn-next-round" style="font-size: 13px;">
                ${currentRoundIdx + 1 < rounds.length ? 'Next Question →' : 'Finish Game'}
              </button>
            </div>
          </div>
        `;

        const saveBtn = document.getElementById('btn-save-moment');
        saveBtn.addEventListener('click', async () => {
          sounds.playPop();
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving...';
          await this.app.saveMomentToJournal({
            sourceType: 'how_well_know_me',
            title: `How Well Do You Know Me? (${q.category})`,
            content: {
              question: q.question,
              userAnswer: q.options[selfChoice],
              partnerPrediction: q.options[predictChoice],
              isMatch,
              followUp: q.followUp
            },
            tags: 'game,quiz'
          });
          saveBtn.textContent = 'Saved to Moments!';
        });

        document.getElementById('btn-next-round').addEventListener('click', () => {
          sounds.playPop();
          if (currentRoundIdx + 1 < rounds.length) {
            currentRoundIdx++;
            renderRound();
          } else {
            this.app.recordGamePlayed();
            this.close();
          }
        });
      };

      renderLocalTurn1();
    };

    renderRound();
  }

  renderSamePage(existingSnapshot = null) {
    const scenarios = SAME_PAGE_SCENARIOS;
    let currentIdx = 0;
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    const renderScenario = () => {
      const item = scenarios[currentIdx];
      let p1Pick = null;
      let p2Pick = null;

      if (this.isSynchronized) {
        let myPick = null;
        let partnerPick = null;

        this.realtimeHandler = (actionMsg) => {
          if (actionMsg.action === 'SAMEPAGE_PICK') {
            partnerPick = actionMsg.data.pick;
            if (myPick !== null) {
              renderSyncReveal(myPick, partnerPick);
            }
          } else if (actionMsg.action === 'SAMEPAGE_NEXT') {
            currentIdx = actionMsg.data.scenarioIdx;
            if (currentIdx < scenarios.length) {
              renderScenario();
            } else {
              this.app.recordGamePlayed();
              this.close();
            }
          }
        };

        this.container.innerHTML = `
          <div class="game-view">
            <div class="game-header-tag">
              <span class="badge category-badge">${item.category}</span>
              <span class="badge round-badge">Scenario ${currentIdx + 1} of ${scenarios.length}</span>
            </div>
            <h2 class="game-title" style="font-size: 20px;">${item.scenario}</h2>
            <p class="game-turn-prompt"><strong>${user}</strong>, pick your choice simultaneously!</p>
            <div class="options-grid">
              ${item.options.map((opt, i) => `
                <button class="option-card" data-idx="${i}">
                  <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                  <span class="opt-text">${opt}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;

        this.container.querySelectorAll('.option-card').forEach(btn => {
          btn.addEventListener('click', () => {
            sounds.playPop();
            myPick = parseInt(btn.dataset.idx, 10);
            this.app.sendGameRealtimeAction('SAMEPAGE_PICK', {
              scenarioIdx: currentIdx,
              pick: myPick
            });

            if (partnerPick !== null) {
              renderSyncReveal(myPick, partnerPick);
            } else {
              this.container.innerHTML = `
                <div class="game-view text-center" style="padding: 40px 16px;">
                  <div style="font-size: 40px; margin-bottom: 14px; color: var(--accent-green);">${ICONS.lock}</div>
                  <h3 class="game-title">Your answer is locked in!</h3>
                  <div class="compare-box mt-3 mb-4" style="display: inline-block; padding: 10px 18px;">
                    You chose: <strong>${item.options[myPick]}</strong>
                  </div>
                  <p class="small text-muted">Waiting for <strong>${partner}</strong> to lock in their choice on their screen...</p>
                </div>
              `;
            }
          });
        });

        const renderSyncReveal = (myVal, partnerVal) => {
          const isMatch = myVal === partnerVal;
          if (isMatch) {
            sounds.playSyncMatch();
            this.app.addGems(35);
            this.app.fireConfetti();
          } else {
            sounds.playChime();
          }

          this.container.innerHTML = `
            <div class="game-view result-screen text-center">
              <div class="result-badge ${isMatch ? 'match' : 'sink'}">
                ${isMatch ? 'SAME PAGE!' : 'COMPLEMENTARY MINDS!'}
              </div>
              <h2 class="game-title">
                ${isMatch ? item.matchReaction : item.diffReaction}
              </h2>

              <div class="comparison-cards mt-3">
                <div class="compare-box">
                  <span class="avatar-label">${user} chose:</span>
                  <div class="choice-bubble">${item.options[myVal]}</div>
                </div>
                <div class="compare-divider">${isMatch ? ICONS.heart : ICONS.lightning}</div>
                <div class="compare-box">
                  <span class="avatar-label">${partner} chose:</span>
                  <div class="choice-bubble">${item.options[partnerVal]}</div>
                </div>
              </div>

              <div style="display: flex; gap: 10px; margin-top: 24px;">
                <button class="btn btn-outline flex-1" id="btn-save-samepage" style="font-size: 13px;">
                  Save to Moments
                </button>
                <button class="btn btn-primary flex-1" id="btn-next-samepage" style="font-size: 13px;">
                  ${currentIdx + 1 < scenarios.length ? 'Next Scenario →' : 'Finish Game'}
                </button>
              </div>
            </div>
          `;

          const saveBtn = document.getElementById('btn-save-samepage');
          if (saveBtn) {
            saveBtn.addEventListener('click', async () => {
              sounds.playPop();
              saveBtn.disabled = true;
              saveBtn.textContent = 'Saving...';
              await this.app.saveMomentToJournal({
                sourceType: 'same_page',
                title: `Same Page: ${item.category}`,
                content: {
                  scenario: item.scenario,
                  userPick: item.options[myVal],
                  partnerPick: item.options[partnerVal],
                  isMatch
                },
                tags: 'game,samepage'
              });
              saveBtn.textContent = 'Saved to Moments!';
            });
          }

          const nextBtn = document.getElementById('btn-next-samepage');
          if (nextBtn) {
            nextBtn.addEventListener('click', () => {
              sounds.playPop();
              if (currentIdx + 1 < scenarios.length) {
                this.app.sendGameRealtimeAction('SAMEPAGE_NEXT', { scenarioIdx: currentIdx + 1 });
                currentIdx++;
                renderScenario();
              } else {
                this.app.recordGamePlayed();
                this.close();
              }
            });
          }
        };

        return;
      }

      const renderTurn1 = () => {
        this.container.innerHTML = `
          <div class="game-view">
            <div class="game-header-tag">
              <span class="badge category-badge">${item.category}</span>
              <span class="badge round-badge">Scenario ${currentIdx + 1} of ${scenarios.length}</span>
            </div>
            <h2 class="game-title" style="font-size: 20px;">${item.scenario}</h2>
            <p class="game-turn-prompt"><strong>${user}</strong>, lock in your choice privately!</p>
            <div class="options-grid">
              ${item.options.map((opt, i) => `
                <button class="option-card" data-idx="${i}">
                  <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                  <span class="opt-text">${opt}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;

        this.container.querySelectorAll('.option-card').forEach(btn => {
          btn.addEventListener('click', () => {
            sounds.playPop();
            p1Pick = parseInt(btn.dataset.idx);
            renderPass();
          });
        });
      };

      const renderPass = () => {
        this.container.innerHTML = `
          <div class="game-view text-center" style="padding: 30px 10px;">
            <div style="margin-bottom: 16px;">${ICONS.target}</div>
            <h2 class="game-title">Pass to ${partner}!</h2>
            <p class="game-subtitle mt-2">${user}'s choice is hidden! Now ${partner} picks.</p>
            <button class="btn btn-primary mt-4" id="btn-p2-start" style="padding: 14px 28px; font-size: 16px;">
              Ready ${partner}!
            </button>
          </div>
        `;
        document.getElementById('btn-p2-start').addEventListener('click', () => {
          sounds.playPop();
          renderTurn2();
        });
      };

      const renderTurn2 = () => {
        this.container.innerHTML = `
          <div class="game-view">
            <div class="game-header-tag">
              <span class="badge category-badge">${item.category}</span>
              <span class="badge round-badge">Scenario ${currentIdx + 1}</span>
            </div>
            <h2 class="game-title" style="font-size: 20px;">${item.scenario}</h2>
            <p class="game-turn-prompt"><strong>${partner}</strong>, lock in your pick!</p>
            <div class="options-grid">
              ${item.options.map((opt, i) => `
                <button class="option-card" data-idx="${i}">
                  <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                  <span class="opt-text">${opt}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;

        this.container.querySelectorAll('.option-card').forEach(btn => {
          btn.addEventListener('click', () => {
            sounds.playPop();
            p2Pick = parseInt(btn.dataset.idx);
            renderReveal();
          });
        });
      };

      const renderReveal = () => {
        const isMatch = p1Pick === p2Pick;
        if (isMatch) {
          sounds.playSyncMatch();
          this.app.addGems(35);
          this.app.fireConfetti();
        } else {
          sounds.playChime();
        }

        this.container.innerHTML = `
          <div class="game-view result-screen text-center">
            <div class="result-badge ${isMatch ? 'match' : 'sink'}">
              ${isMatch ? 'SAME PAGE!' : 'COMPLEMENTARY MINDS!'}
            </div>
            <h2 class="game-title">
              ${isMatch ? item.matchReaction : item.diffReaction}
            </h2>

            <div class="comparison-cards mt-3">
              <div class="compare-box">
                <span class="avatar-label">${user} chose:</span>
                <div class="choice-bubble">${item.options[p1Pick]}</div>
              </div>
              <div class="compare-divider">${isMatch ? ICONS.heart : ICONS.lightning}</div>
              <div class="compare-box">
                <span class="avatar-label">${partner} chose:</span>
                <div class="choice-bubble">${item.options[p2Pick]}</div>
              </div>
            </div>

            <div style="display: flex; gap: 10px; margin-top: 24px;">
              <button class="btn btn-outline flex-1" id="btn-save-samepage" style="font-size: 13px;">
                Save to Moments
              </button>
              <button class="btn btn-primary flex-1" id="btn-next-samepage" style="font-size: 13px;">
                ${currentIdx + 1 < scenarios.length ? 'Next Scenario →' : 'Finish Game'}
              </button>
            </div>
          </div>
        `;

        const saveBtn = document.getElementById('btn-save-samepage');
        saveBtn.addEventListener('click', async () => {
          sounds.playPop();
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving...';
          await this.app.saveMomentToJournal({
            sourceType: 'same_page',
            title: `Same Page: ${item.category}`,
            content: {
              scenario: item.scenario,
              userPick: item.options[p1Pick],
              partnerPick: item.options[p2Pick],
              isMatch
            },
            tags: 'game,samepage'
          });
          saveBtn.textContent = 'Saved to Moments!';
        });

        document.getElementById('btn-next-samepage').addEventListener('click', () => {
          sounds.playPop();
          if (currentIdx + 1 < scenarios.length) {
            currentIdx++;
            renderScenario();
          } else {
            this.app.recordGamePlayed();
            this.close();
          }
        });
      };

      renderTurn1();
    };

    renderScenario();
  }

  renderDateNightRoulette() {
    let selectedTime = 'all';
    let selectedBudget = 'all';
    let selectedSetting = 'all';
    let selectedEnergy = 'all';

    const renderFilterScreen = () => {
      this.container.innerHTML = `
        <div class="game-view">
          <div class="game-header-tag">
            <span class="badge category-badge">Quick Play & Planning</span>
            <span class="badge round-badge">Date Roulette</span>
          </div>
          <h2 class="game-title">Date Night Roulette</h2>
          <p class="game-subtitle">Filter your mood and spin for tailored mini-activities!</p>

          <div style="display: flex; flex-direction: column; gap: 14px; margin-top: 10px;">
            
            <div>
              <label class="small text-muted" style="display: inline-flex; align-items: center; gap: 4px; margin-bottom: 6px;">${ICONS.clock} How much time do you have?</label>
              <div class="filter-pills-row" id="time-pills" style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button class="pill-chip active" data-val="all">Any</button>
                <button class="pill-chip" data-val="10-15m">10-15m</button>
                <button class="pill-chip" data-val="30-60m">30-60m</button>
                <button class="pill-chip" data-val="evening">Evening</button>
              </div>
            </div>

            
            <div>
              <label class="small text-muted" style="display: block; margin-bottom: 6px;">Budget preference:</label>
              <div class="filter-pills-row" id="budget-pills" style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button class="pill-chip active" data-val="all">Any</button>
                <button class="pill-chip" data-val="free">Free</button>
                <button class="pill-chip" data-val="low">Low Cost</button>
              </div>
            </div>

            
            <div>
              <label class="small text-muted" style="display: block; margin-bottom: 6px;">Where are you two?</label>
              <div class="filter-pills-row" id="setting-pills" style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button class="pill-chip active" data-val="all">Any</button>
                <button class="pill-chip" data-val="home">At Home</button>
                <button class="pill-chip" data-val="outdoors">Outdoors</button>
                <button class="pill-chip" data-val="call">Video Call</button>
              </div>
            </div>

            
            <div>
              <label class="small text-muted" style="display: block; margin-bottom: 6px;">Couple Energy:</label>
              <div class="filter-pills-row" id="energy-pills" style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button class="pill-chip active" data-val="all">Any</button>
                <button class="pill-chip" data-val="low-key">Low-Key</button>
                <button class="pill-chip" data-val="playful">Playful</button>
                <button class="pill-chip" data-val="creative">Creative</button>
              </div>
            </div>
          </div>

          <button class="btn btn-primary mt-4" id="btn-spin-roulette" style="padding: 16px; font-size: 17px; font-weight: 700;">
            Spin The Date Wheel!
          </button>
        </div>
      `;

      const setupPills = (containerId, onSelect) => {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.querySelectorAll('.pill-chip').forEach(chip => {
          chip.addEventListener('click', () => {
            sounds.playPop();
            container.querySelectorAll('.pill-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            onSelect(chip.dataset.val);
          });
        });
      };

      setupPills('time-pills', val => { selectedTime = val; });
      setupPills('budget-pills', val => { selectedBudget = val; });
      setupPills('setting-pills', val => { selectedSetting = val; });
      setupPills('energy-pills', val => { selectedEnergy = val; });

      document.getElementById('btn-spin-roulette').addEventListener('click', () => {
        sounds.playChime();
        renderSpinAnimation();
      });
    };

    const renderSpinAnimation = () => {
      this.container.innerHTML = `
        <div class="game-view text-center" style="padding: 50px 10px;">
          <div class="roulette-wheel-spin" style="font-size: 64px;">
            ${ICONS.dice}
          </div>
          <h2 class="game-title mt-3">Spinning Date Ideas...</h2>
          <p class="game-subtitle mt-1">Finding the most romantic match...</p>
        </div>
      `;

      setTimeout(() => {
        renderResults();
      }, 1000);
    };

    const renderResults = () => {
      let filtered = DATE_NIGHT_ROULETTE_ACTIVITIES.filter(act => {
        if (selectedTime !== 'all' && act.time !== selectedTime) return false;
        if (selectedBudget !== 'all' && act.budget !== selectedBudget) return false;
        if (selectedSetting !== 'all' && act.setting !== selectedSetting) return false;
        if (selectedEnergy !== 'all' && act.energy !== selectedEnergy) return false;
        return true;
      });

      if (filtered.length === 0) {
        filtered = DATE_NIGHT_ROULETTE_ACTIVITIES.slice(0, 3);
      }

      const top3 = filtered.slice(0, 3);

      this.container.innerHTML = `
        <div class="game-view">
          <div class="game-header-tag">
            <span class="badge category-badge">Roulette Results</span>
            <span class="badge round-badge">${top3.length} Matches Found</span>
          </div>
          <h2 class="game-title">Your Date Night Picks!</h2>
          <p class="game-subtitle">Tap an activity to pick it together or save as a plan.</p>

          <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 10px;">
            ${top3.map(act => `
              <div class="compare-box" style="text-align: left; padding: 14px; position: relative;">
                <div style="display: flex; gap: 12px; align-items: flex-start;">
                  <span style="display: inline-flex; align-items: center;">${ICONS[act.icon] || ICONS.heart}</span>
                  <div style="flex: 1;">
                    <h3 style="font-size: 15px; font-weight: 700; color: #fff;">${act.title}</h3>
                    <p style="font-size: 13px; color: var(--text-secondary); margin-top: 4px; line-height: 1.4;">
                      ${act.description}
                    </p>
                    <div style="display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap;">
                      <span class="badge round-badge" style="font-size: 10px; display: inline-flex; align-items: center; gap: 4px;">${ICONS.clock} ${act.time}</span>
                      <span class="badge round-badge" style="font-size: 10px; display: inline-flex; align-items: center; gap: 4px;">${ICONS.target} ${act.setting}</span>
                      <span class="badge round-badge" style="font-size: 10px; display: inline-flex; align-items: center; gap: 4px;">${ICONS.sparkles} ${act.energy}</span>
                    </div>
                  </div>
                </div>
                <button class="btn btn-primary btn-sm btn-pick-activity mt-3" data-id="${act.id}" style="width: 100%; font-size: 13px; font-weight: 700;">
                  We Pick This One!
                </button>
              </div>
            `).join('')}
          </div>

          <button class="btn btn-secondary mt-3" id="btn-spin-again">
            Spin Again with Other Filters
          </button>
        </div>
      `;

      this.container.querySelectorAll('.btn-pick-activity').forEach(btn => {
        btn.addEventListener('click', async () => {
          sounds.playSyncMatch();
          this.app.fireConfetti();
          const actId = btn.dataset.id;
          const chosen = top3.find(a => a.id === actId);

          btn.disabled = true;
          btn.textContent = 'Saving Date Plan...';

          await this.app.saveMomentToJournal({
            sourceType: 'date_night_roulette',
            title: `Date Plan: ${chosen.title}`,
            content: {
              title: chosen.title,
              description: chosen.description,
              time: chosen.time,
              setting: chosen.setting,
              icon: chosen.icon,
              plannedAt: new Date().toLocaleDateString()
            },
            tags: 'date,roulette,plan'
          });

          if (this.app.ws && this.app.wsConnected) {
            this.app.ws.send(JSON.stringify({
              type: 'CHAT',
              text: `Date Night Roulette: We picked "${chosen.title}"! Can't wait for our date!`
            }));
          }

          btn.textContent = 'Saved to Date Plans & Chat!';
          setTimeout(() => {
            this.close();
            this.app.switchTab('moments');
          }, 1000);
        });
      });

      document.getElementById('btn-spin-again').addEventListener('click', () => {
        sounds.playPop();
        renderFilterScreen();
      });
    };

    renderFilterScreen();
  }

  renderSecretSideQuests() {
    const quests = SECRET_SIDE_QUESTS_PACK;
    let questIdx = 0;
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    const renderQuest = () => {
      const q = quests[questIdx];

      this.container.innerHTML = `
        <div class="game-view text-center">
          <div class="game-header-tag">
            <span class="badge category-badge">${q.tag}</span>
            <span class="badge round-badge" style="display: inline-flex; align-items: center; gap: 4px;">${ICONS.clock} ${q.duration}</span>
          </div>
          <h2 class="game-title" style="margin-top: 8px;">${q.title}</h2>

          <div class="spotlight-card mt-3" style="flex-direction: column; text-align: left; background: var(--bg-card); border: 1px solid var(--border-subtle); padding: 20px;">
            <p style="font-size: 15px; line-height: 1.5; color: var(--text-primary);">
              ${q.description}
            </p>
            <div style="display: flex; align-items: center; gap: 8px; margin-top: 14px; color: var(--accent-gold); font-size: 13px; font-weight: 600;">
              <span>${ICONS.trophy} Reward:</span>
              <span class="badge" style="background: rgba(248,189,0,0.15); color: var(--accent-gold);">${q.rewardBadge}</span>
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 20px;">
            <button class="btn btn-primary" id="btn-complete-quest" style="padding: 14px; font-size: 15px; font-weight: 700;">
              Complete Together (+30 Gems)
            </button>
            <button class="btn btn-secondary" id="btn-next-quest" style="font-size: 13px;">
              Give Us Another Quest
            </button>
          </div>
        </div>
      `;

      document.getElementById('btn-complete-quest').addEventListener('click', async () => {
        sounds.playSyncMatch();
        this.app.fireConfetti();
        this.app.addGems(30);

        const btn = document.getElementById('btn-complete-quest');
        btn.disabled = true;
        btn.textContent = 'Quest Completed!';

        await this.app.saveMomentToJournal({
          sourceType: 'secret_side_quest',
          title: `Side Quest: ${q.title}`,
          content: {
            quest: q.title,
            badge: q.rewardBadge,
            completedBy: `${user} & ${partner}`,
            completedAt: new Date().toLocaleDateString()
          },
          tags: 'quest,badge'
        });

        if (this.app.ws && this.app.wsConnected) {
          this.app.ws.send(JSON.stringify({
            type: 'CHAT',
            text: `Side Quest Completed: "${q.title}"! Unlocked reward: ${q.rewardBadge}`
          }));
        }

        setTimeout(() => {
          this.close();
        }, 1200);
      });

      document.getElementById('btn-next-quest').addEventListener('click', () => {
        sounds.playPop();
        questIdx = (questIdx + 1) % quests.length;
        renderQuest();
      });
    };

    renderQuest();
  }

  renderDecodeMyMood() {
    const config = DECODE_MY_MOOD_CONFIG;
    let selectedMood = config.moods[0].key;
    let selectedSupport = config.supportOptions[0].key;
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    this.container.innerHTML = `
      <div class="game-view">
        <div class="game-header-tag">
          <span class="badge category-badge">Supportive Connection</span>
          <span class="badge round-badge">Private Check-in</span>
        </div>
        <h2 class="game-title">Decode My Mood</h2>
        <p class="game-subtitle">A gentle check-in to help your partner respond supportively.</p>

        
        <div style="margin-top: 14px;">
          <label class="small text-muted" style="display: block; margin-bottom: 8px;">1. How is your energy right now?</label>
          <div style="display: flex; flex-direction: column; gap: 8px;" id="mood-options-list">
            ${config.moods.map(m => `
              <button class="option-card mood-card ${m.key === selectedMood ? 'active' : ''}" data-key="${m.key}" style="padding: 12px 14px;">
                <div style="display: flex; flex-direction: column; gap: 2px;">
                  <span style="font-size: 14px; font-weight: 700; color: #fff;">${m.label}</span>
                  <span style="font-size: 12px; color: var(--text-muted);">${m.desc}</span>
                </div>
              </button>
            `).join('')}
          </div>
        </div>

        
        <div style="margin-top: 16px;">
          <label class="small text-muted" style="display: block; margin-bottom: 8px;">2. What kind of support would feel nicest?</label>
          <div style="display: flex; flex-direction: column; gap: 8px;" id="support-options-list">
            ${config.supportOptions.map(s => `
              <button class="option-card support-card ${s.key === selectedSupport ? 'active' : ''}" data-key="${s.key}" style="padding: 12px 14px;">
                <span style="font-size: 14px; color: #fff;">${s.label}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div style="display: flex; gap: 10px; margin-top: 24px;">
          <button class="btn btn-outline flex-1" id="btn-save-private" style="font-size: 13px;">
            Save Privately
          </button>
          <button class="btn btn-primary flex-1" id="btn-share-partner" style="font-size: 13px;">
            Share with ${partner}
          </button>
        </div>
      </div>
    `;

    this.container.querySelectorAll('.mood-card').forEach(card => {
      card.addEventListener('click', () => {
        sounds.playPop();
        this.container.querySelectorAll('.mood-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        selectedMood = card.dataset.key;
      });
    });

    this.container.querySelectorAll('.support-card').forEach(card => {
      card.addEventListener('click', () => {
        sounds.playPop();
        this.container.querySelectorAll('.support-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        selectedSupport = card.dataset.key;
      });
    });

    const getSelectionData = () => {
      const moodObj = config.moods.find(m => m.key === selectedMood);
      const supObj = config.supportOptions.find(s => s.key === selectedSupport);
      return { moodObj, supObj };
    };

    document.getElementById('btn-save-private').addEventListener('click', () => {
      sounds.playPop();
      alert('Mood check-in saved to your private device log.');
      this.close();
    });

    document.getElementById('btn-share-partner').addEventListener('click', () => {
      sounds.playChime();
      const { moodObj, supObj } = getSelectionData();

      if (this.app.ws && this.app.wsConnected) {
        this.app.ws.send(JSON.stringify({
          type: 'DECODE_MOOD_SHARE',
          mood: moodObj.label,
          support: supObj.label
        }));

        this.app.ws.send(JSON.stringify({
          type: 'CHAT',
          text: `Mood Check-in: I'm ${moodObj.label}. What feels best right now: ${supObj.label}`
        }));
      }

      alert(`Shared with ${partner}! They'll receive your check-in with care.`);
      this.close();
      this.app.switchTab('chat');
    });
  }

  renderOurStory() {
    const stories = OUR_STORY_PROMPTS;
    let selectedStory = stories[0];
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    let lines = [
      { author: "Prompt", text: selectedStory.starter }
    ];
    let turn = user;

    const renderStoryView = () => {
      this.container.innerHTML = `
        <div class="game-view">
          <div class="game-header-tag">
            <span class="badge category-badge">${selectedStory.genre}</span>
            <span class="badge round-badge">${lines.length} Sentences</span>
          </div>
          <h2 class="game-title">Our Story Chain</h2>
          <p class="game-subtitle">Take turns adding one sentence to build our shared tale!</p>

          <div class="chat-messages" style="max-height: 240px; overflow-y: auto; background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 14px; display: flex; flex-direction: column; gap: 10px;" id="story-lines-container">
            ${lines.map((l, i) => `
              <div style="display: flex; flex-direction: column; gap: 3px;">
                <span class="small" style="font-size: 11px; color: ${l.author === user ? 'var(--accent-warm)' : (l.author === 'Prompt' ? 'var(--text-muted)' : 'var(--accent-coral)')}; font-weight: 700;">
                  ${l.author === 'Prompt' ? 'Story Starter' : `${l.author}:`}
                </span>
                <p style="font-size: 14px; color: var(--text-primary); line-height: 1.4; margin: 0;">
                  ${l.text}
                </p>
              </div>
            `).join('')}
          </div>

          <div style="margin-top: 10px;">
            <p class="game-turn-prompt" style="text-align: left; margin-bottom: 6px;">
              <strong>${turn}'s Turn:</strong> Add the next sentence...
            </p>
            <div style="display: flex; gap: 8px;">
              <input type="text" id="story-input-sentence" class="chat-input" placeholder="What happens next?..." style="flex: 1;">
              <button class="btn btn-primary" id="btn-add-sentence" style="padding: 10px 16px;">
                Add Sentence
              </button>
            </div>
          </div>

          <div style="display: flex; gap: 8px; margin-top: 10px;">
            <button class="btn btn-secondary flex-1" id="btn-surprise-twist" style="font-size: 12px;">
              Surprise Plot Twist!
            </button>
            <button class="btn btn-outline flex-1" id="btn-save-story" style="font-size: 12px;">
              Save to Moments
            </button>
          </div>
        </div>
      `;

      const box = document.getElementById('story-lines-container');
      if (box) box.scrollTop = box.scrollHeight;

      document.getElementById('btn-add-sentence').addEventListener('click', () => {
        const input = document.getElementById('story-input-sentence');
        const text = input ? input.value.trim() : '';
        if (!text) return;
        sounds.playPop();

        lines.push({ author: turn, text });
        turn = (turn === user ? partner : user);
        renderStoryView();
      });

      document.getElementById('btn-surprise-twist').addEventListener('click', () => {
        sounds.playChime();
        const twist = selectedStory.twists[Math.floor(Math.random() * selectedStory.twists.length)];
        lines.push({ author: "Twist", text: twist });
        renderStoryView();
      });

      document.getElementById('btn-save-story').addEventListener('click', async () => {
        sounds.playSyncMatch();
        this.app.fireConfetti();
        const btn = document.getElementById('btn-save-story');
        btn.disabled = true;
        btn.textContent = 'Saving...';

        await this.app.saveMomentToJournal({
          sourceType: 'our_story',
          title: `Our Story: ${selectedStory.genre}`,
          content: {
            genre: selectedStory.genre,
            lines,
            savedAt: new Date().toLocaleDateString()
          },
          tags: 'story,creative'
        });

        btn.textContent = 'Saved to Moments Scrapbook!';
      });
    };

    renderStoryView();
  }

  renderSyncOrSink() {

    const qIndex = Math.floor(Math.random() * SYNC_OR_SINK_QUESTIONS.length);
    const q = SYNC_OR_SINK_QUESTIONS[qIndex];
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    let p1Choice = null;
    let p2Choice = null;
    let turn = 1;

    const renderStep = () => {
      if (turn === 1) {
        this.container.innerHTML = `
          <div class="game-view sync-game">
            <div class="game-header-tag">
              <span class="badge category-badge">${q.category}</span>
              <span class="badge round-badge">Sync or Sink</span>
            </div>
            <h2 class="game-title">${q.question}</h2>
            <p class="game-turn-prompt"><strong>${user}</strong>, pick your answer secretly!</p>
            <div class="options-grid">
              ${q.options.map((opt, i) => `
                <button class="option-card" data-idx="${i}">
                  <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                  <span class="opt-text">${opt}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;

        this.container.querySelectorAll('.option-card').forEach(btn => {
          btn.addEventListener('click', () => {
            sounds.playPop();
            p1Choice = parseInt(btn.dataset.idx);
            turn = 2;
            renderPassPhone();
          });
        });
      }
    };

    const renderPassPhone = () => {
      this.container.innerHTML = `
        <div class="game-view pass-screen text-center">
          <div class="pass-icon">${ICONS.sparkles}</div>
          <h2 class="game-title">Pass the phone to ${partner}!</h2>
          <p class="game-subtitle">No peeking! Let's see if your minds are connected.</p>
          <button class="btn btn-primary btn-large" id="btn-ready-p2">
            I'm ${partner}, Ready!
          </button>
        </div>
      `;
      document.getElementById('btn-ready-p2').addEventListener('click', () => {
        sounds.playPop();
        renderPartnerTurn();
      });
    };

    const renderPartnerTurn = () => {
      this.container.innerHTML = `
        <div class="game-view sync-game">
          <div class="game-header-tag">
            <span class="badge category-badge">${q.category}</span>
            <span class="badge round-badge">Sync or Sink</span>
          </div>
          <h2 class="game-title">${q.question}</h2>
          <p class="game-turn-prompt"><strong>${partner}</strong>, what do you choose?</p>
          <div class="options-grid">
            ${q.options.map((opt, i) => `
              <button class="option-card" data-idx="${i}">
                <span class="opt-num">${['A', 'B', 'C', 'D'][i]}</span>
                <span class="opt-text">${opt}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;

      this.container.querySelectorAll('.option-card').forEach(btn => {
        btn.addEventListener('click', () => {
          p2Choice = parseInt(btn.dataset.idx);
          renderReveal();
        });
      });
    };

    const renderReveal = () => {
      const isMatch = p1Choice === p2Choice;
      if (isMatch) {
        sounds.playSyncMatch();
        this.app.addGems(50);
        this.app.fireConfetti();
      } else {
        sounds.playSink();
      }

      this.container.innerHTML = `
        <div class="game-view result-screen text-center">
          <div class="result-badge ${isMatch ? 'match' : 'sink'}">
            ${isMatch ? '100% IN SYNC!' : 'YOU SANK!'}
          </div>
          <h2 class="game-title">${isMatch ? 'Telepathic Love!' : 'Opposites Attract!'}</h2>

          <div class="comparison-cards">
            <div class="compare-box">
              <span class="avatar-label">${user} chose:</span>
              <div class="choice-bubble">${q.options[p1Choice]}</div>
            </div>
            <div class="compare-divider">${isMatch ? ICONS.heart : ICONS.lightning}</div>
            <div class="compare-box">
              <span class="avatar-label">${partner} chose:</span>
              <div class="choice-bubble">${q.options[p2Choice]}</div>
            </div>
          </div>

          <p class="result-footnote">
            ${isMatch ? 'You earned <strong>+50 Couple Gems</strong>!' : 'Try another question to test your synergy!'}
          </p>

          <div class="result-actions">
            <button class="btn btn-secondary" id="btn-next-sync">Play Another Question</button>
            <button class="btn btn-primary" id="btn-share-chat">Send Result to Chat</button>
          </div>
        </div>
      `;

      document.getElementById('btn-next-sync').addEventListener('click', () => {
        this.renderSyncOrSink();
      });

      document.getElementById('btn-share-chat').addEventListener('click', () => {
        sounds.playPop();
        const msg = isMatch
          ? `We played Sync or Sink and we both picked: "${q.options[p1Choice]}"! 100% in sync!`
          : `We played Sync or Sink! I picked "${q.options[p1Choice]}" and you picked "${q.options[p2Choice]}"`;
        this.app.sendChatMessage(user, msg);
        this.close();
        this.app.switchTab('chat');
      });
    };

    renderStep();
  }

  renderDailyQuestions() {
    const qIndex = (this.app.state.streak.count || 0) % DAILY_QUESTIONS.length;
    const q = DAILY_QUESTIONS[qIndex];
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    const savedAnswers = this.app.getDailyAnswer(q.id) || { userAns: '', partnerAns: '', revealed: false };

    const render = () => {
      this.container.innerHTML = `
        <div class="game-view daily-q-view">
          <div class="game-header-tag">
            <span class="badge category-badge">${q.tag}</span>
            <span class="badge round-badge">Question of the Day</span>
          </div>
          <h2 class="game-title">${q.question}</h2>

          <div class="answer-blocks">
            <div class="answer-card">
              <div class="answer-header">
                <strong>${user}'s Answer</strong>
                ${savedAnswers.userAns ? `<span class="status-tick" style="display: inline-flex; align-items: center; gap: 4px;">${ICONS.check} Submitted</span>` : '<span class="status-pending">Writing...</span>'}
              </div>
              ${savedAnswers.revealed || savedAnswers.userAns ? `
                <div class="answer-display">${savedAnswers.userAns || '<i>No answer yet</i>'}</div>
              ` : `
                <textarea id="daily-user-input" class="daily-textarea" placeholder="${q.placeholder}"></textarea>
                <button class="btn btn-primary btn-sm mt-2" id="btn-submit-daily">Submit My Answer</button>
              `}
            </div>

            <div class="answer-card">
              <div class="answer-header">
                <strong>${partner}'s Answer</strong>
                ${savedAnswers.partnerAns ? `<span class="status-tick" style="display: inline-flex; align-items: center; gap: 4px;">${ICONS.check} Submitted</span>` : '<span class="status-pending">Waiting...</span>'}
              </div>
              ${savedAnswers.revealed ? `
                <div class="answer-display">${savedAnswers.partnerAns}</div>
              ` : `
                <div class="blur-box">
                  <div class="blur-lock">${ICONS.lock} Hidden until both answer</div>
                  ${!savedAnswers.partnerAns ? `
                    <button class="btn btn-outline btn-sm mt-2" id="btn-mock-partner-ans">
                      (Pass & Play: Enter ${partner}'s answer)
                    </button>
                  ` : `<p class="text-muted small">${partner} has submitted!</p>`}
                </div>
              `}
            </div>
          </div>

          ${savedAnswers.userAns && savedAnswers.partnerAns && !savedAnswers.revealed ? `
            <div class="reveal-prompt text-center mt-3">
              <button class="btn btn-accent btn-large" id="btn-reveal-daily">
                Both Answered! Tap to Reveal!
              </button>
            </div>
          ` : ''}

          ${savedAnswers.revealed ? `
            <div class="text-center mt-3">
              <p class="saved-journal-tag">Saved to your Couple Moments Journal</p>
              <button class="btn btn-secondary mt-2" id="btn-daily-to-chat">Discuss in Chat</button>
            </div>
          ` : ''}
        </div>
      `;

      const submitBtn = document.getElementById('btn-submit-daily');
      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          const text = document.getElementById('daily-user-input').value.trim();
          if (!text) return;
          sounds.playPop();
          savedAnswers.userAns = text;
          this.app.saveDailyAnswer(q.id, savedAnswers);
          render();
        });
      }

      const mockPartnerBtn = document.getElementById('btn-mock-partner-ans');
      if (mockPartnerBtn) {
        mockPartnerBtn.addEventListener('click', () => {
          const ans = prompt(`Enter ${partner}'s answer for today:`);
          if (ans && ans.trim()) {
            sounds.playPop();
            savedAnswers.partnerAns = ans.trim();
            this.app.saveDailyAnswer(q.id, savedAnswers);
            render();
          }
        });
      }

      const revealBtn = document.getElementById('btn-reveal-daily');
      if (revealBtn) {
        revealBtn.addEventListener('click', () => {
          sounds.playSyncMatch();
          this.app.fireConfetti();
          this.app.addGems(30);
          savedAnswers.revealed = true;
          this.app.saveDailyAnswer(q.id, savedAnswers);
          render();
        });
      }

      const chatBtn = document.getElementById('btn-daily-to-chat');
      if (chatBtn) {
        chatBtn.addEventListener('click', () => {
          this.app.sendChatMessage(user, `Today's Daily Question: "${q.question}"\n\nMy Answer: ${savedAnswers.userAns}`);
          this.close();
          this.app.switchTab('chat');
        });
      }
    };

    render();
  }

  renderThisOrThat() {
    let index = 0;
    let matches = 0;
    const cards = THIS_OR_THAT_CARDS;
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    const renderCard = () => {
      if (index >= cards.length) {
        const harmonyPct = Math.round((matches / cards.length) * 100);
        sounds.playSyncMatch();
        this.app.fireConfetti();
        this.container.innerHTML = `
          <div class="game-view result-screen text-center">
            <div class="result-badge match">COMPLETED!</div>
            <h2 class="game-title">Couple Harmony: ${harmonyPct}%</h2>
            <p class="game-subtitle">You agreed on ${matches} out of ${cards.length} romantic dilemmas!</p>
            <div class="meter-bar-container">
              <div class="meter-bar-fill" style="width: ${harmonyPct}%"></div>
            </div>
            <div class="result-actions mt-4">
              <button class="btn btn-primary" id="btn-tot-restart">Play Again</button>
              <button class="btn btn-secondary" id="btn-tot-done">Back to Games</button>
            </div>
          </div>
        `;
        document.getElementById('btn-tot-restart').addEventListener('click', () => {
          this.renderThisOrThat();
        });
        document.getElementById('btn-tot-done').addEventListener('click', () => {
          this.close();
        });
        return;
      }

      const c = cards[index];
      this.container.innerHTML = `
        <div class="game-view tot-view">
          <div class="game-header-tag">
            <span class="badge round-badge">Round ${index + 1} of ${cards.length}</span>
            <span class="badge category-badge">This or That</span>
          </div>
          <h2 class="game-title text-center">Which one would you two choose?</h2>

          <div class="tot-split-container">
            <button class="tot-choice-card choice-a" id="tot-a">
              <span class="tot-icon" style="font-weight: 800; font-size: 16px; color: var(--accent-warm);">A</span>
              <span class="tot-text">${c.optionA}</span>
            </button>
            <div class="tot-vs-circle">VS</div>
            <button class="tot-choice-card choice-b" id="tot-b">
              <span class="tot-icon" style="font-weight: 800; font-size: 16px; color: var(--accent-coral);">B</span>
              <span class="tot-text">${c.optionB}</span>
            </button>
          </div>
          <p class="text-center text-muted small mt-3">Tap your immediate gut feeling!</p>
        </div>
      `;

      const pick = (chosen) => {
        sounds.playPop();

        const partnerPick = Math.random() > 0.25 ? chosen : (chosen === 'A' ? 'B' : 'A');
        if (chosen === partnerPick) matches++;
        index++;
        renderCard();
      };

      document.getElementById('tot-a').addEventListener('click', () => pick('A'));
      document.getElementById('tot-b').addEventListener('click', () => pick('B'));
    };

    renderCard();
  }

  renderNeverHaveIEver() {
    let index = 0;
    const items = NEVER_HAVE_I_EVER;
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    const render = () => {
      if (index >= items.length) {
        this.container.innerHTML = `
          <div class="game-view result-screen text-center">
            <div class="result-badge match">SPICY SECRETS UNLOCKED!</div>
            <h2 class="game-title">Deck Completed!</h2>
            <p class="game-subtitle">You survived all ${items.length} wild confessions together!</p>
            <button class="btn btn-primary mt-3" id="nhie-restart">Shuffle & Play Again</button>
          </div>
        `;
        document.getElementById('nhie-restart').addEventListener('click', () => {
          this.renderNeverHaveIEver();
        });
        return;
      }

      const item = items[index];
      this.container.innerHTML = `
        <div class="game-view nhie-view text-center">
          <div class="game-header-tag">
            <span class="badge category-badge">${item.tag}</span>
            <span class="badge round-badge">${index + 1} / ${items.length}</span>
          </div>

          <div class="nhie-card-front">
            <div class="nhie-quote-icon">&ldquo;</div>
            <h2 class="nhie-statement">${item.statement}</h2>
            <div class="nhie-quote-icon">&rdquo;</div>
          </div>

          <div class="nhie-action-buttons">
            <button class="btn btn-have" id="btn-have">I Have!</button>
            <button class="btn btn-never" id="btn-never">Never!</button>
          </div>
        </div>
      `;

      const select = (ans) => {
        sounds.playPop();
        index++;
        render();
      };

      document.getElementById('btn-have').addEventListener('click', () => select('have'));
      document.getElementById('btn-never').addEventListener('click', () => select('never'));
    };

    render();
  }

  renderConnectFour() {
    const ROWS = 6;
    const COLS = 7;
    let board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    let currentPlayer = 1;
    let winner = null;

    const user = this.app.state.user.name || "Player 1";
    const partner = this.app.state.partner.name || "Player 2";

    const checkWin = (r, c) => {
      const p = board[r][c];
      const directions = [
        [[0, 1], [0, -1]],
        [[1, 0], [-1, 0]],
        [[1, 1], [-1, -1]],
        [[1, -1], [-1, 1]]
      ];

      for (let dir of directions) {
        let count = 1;
        for (let [dr, dc] of dir) {
          let currR = r + dr;
          let currC = c + dc;
          while (currR >= 0 && currR < ROWS && currC >= 0 && currC < COLS && board[currR][currC] === p) {
            count++;
            currR += dr;
            currC += dc;
          }
        }
        if (count >= 4) return true;
      }
      return false;
    };

    const render = () => {
      this.container.innerHTML = `
        <div class="game-view connect-four-view">
          <div class="game-header-tag">
            <span class="badge round-badge">4-in-a-Row</span>
            <span class="badge category-badge">Strategy</span>
          </div>

          <div class="c4-turn-indicator ${winner ? 'winner-banner' : ''}">
            ${winner ? (winner === 1 ? `${ICONS.trophy} ${user} Wins!` : `${ICONS.trophy} ${partner} Wins!`) : `
              Turn: <span class="c4-player-badge p${currentPlayer}">
                ${currentPlayer === 1 ? `${user} (Red)` : `${partner} (Yellow)`}
              </span>
            `}
          </div>

          <div class="c4-board" id="c4-board">
            ${board.map((row, r) => `
              <div class="c4-row">
                ${row.map((cell, c) => `
                  <div class="c4-cell" data-col="${c}">
                    <div class="c4-disc ${cell === 1 ? 'disc-red' : cell === 2 ? 'disc-yellow' : ''}"></div>
                  </div>
                `).join('')}
              </div>
            `).join('')}
          </div>

          <div class="text-center mt-3">
            <button class="btn btn-secondary btn-sm" id="btn-c4-reset">Restart Game</button>
          </div>
        </div>
      `;

      if (!winner) {
        this.container.querySelectorAll('.c4-cell').forEach(cell => {
          cell.addEventListener('click', () => {
            const col = parseInt(cell.dataset.col);
            for (let r = ROWS - 1; r >= 0; r--) {
              if (board[r][col] === 0) {
                board[r][col] = currentPlayer;
                sounds.playDrop();
                if (checkWin(r, col)) {
                  winner = currentPlayer;
                  sounds.playSyncMatch();
                  this.app.fireConfetti();
                } else {
                  currentPlayer = currentPlayer === 1 ? 2 : 1;
                }
                render();
                break;
              }
            }
          });
        });
      }

      document.getElementById('btn-c4-reset').addEventListener('click', () => {
        sounds.playPop();
        board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
        currentPlayer = 1;
        winner = null;
        render();
      });
    };

    render();
  }

  renderSnatchFries() {
    let p1Score = 0;
    let p2Score = 0;
    let roundState = 'idle';
    let timer = null;
    let startTime = 0;
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    const render = (message = "Tap 'Start Round' to begin!") => {
      this.container.innerHTML = `
        <div class="game-view snatch-fries-view text-center">
          <div class="game-header-tag">
            <span class="badge category-badge">Fast Reflexes</span>
            <span class="badge round-badge">Snatch The Fries</span>
          </div>

          <div class="snatch-scoreboard">
            <div class="score-pill">${user}: <strong>${p1Score}</strong></div>
            <div class="score-vs">VS</div>
            <div class="score-pill">${partner}: <strong>${p2Score}</strong></div>
          </div>

          
          <div class="snatch-player-zone top-zone">
            <button class="btn btn-snatch" id="btn-snatch-p2" ${roundState !== 'ready' ? 'disabled' : ''}>
              ${partner} Snatch!
            </button>
          </div>

          
          <div class="snatch-arena ${roundState}">
            <div class="snatch-fries-wrapper">
              <img src="./assets/games/pack_of_fries.png" alt="Crispy French Fries" class="snatch-fries-img">
            </div>
            <div class="snatch-status-text" id="snatch-status">${message}</div>
          </div>

          
          <div class="snatch-player-zone bottom-zone">
            <button class="btn btn-snatch" id="btn-snatch-p1" ${roundState !== 'ready' ? 'disabled' : ''}>
              ${user} Snatch!
            </button>
          </div>

          ${roundState === 'idle' ? `
            <button class="btn btn-accent btn-large mt-3" id="btn-start-snatch">Start Round</button>
          ` : ''}
        </div>
      `;

      const startBtn = document.getElementById('btn-start-snatch');
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          sounds.playPop();
          roundState = 'waiting';
          render("Hands off the fries! Ready...");
          const delay = Math.floor(Math.random() * 3000) + 1800;

          timer = setTimeout(() => {
            roundState = 'ready';
            startTime = performance.now();
            sounds.playChime();
            render("SNATCH NOW!");
          }, delay);
        });
      }

      const handleSnatch = (player) => {
        if (roundState !== 'ready') return;
        const reactionMs = Math.round(performance.now() - startTime);
        sounds.playSnatch();
        roundState = 'idle';

        if (player === 1) {
          p1Score++;
          render(`${user} snatched the fry in ${reactionMs}ms!`);
        } else {
          p2Score++;
          render(`${partner} snatched the fry in ${reactionMs}ms!`);
        }

        if (p1Score >= 3 || p2Score >= 3) {
          sounds.playSyncMatch();
          this.app.fireConfetti();
          const champ = p1Score >= 3 ? user : partner;
          setTimeout(() => {
            alert(`${champ} is the Official Fry Snatching Champion!`);
            p1Score = 0;
            p2Score = 0;
            render();
          }, 300);
        }
      };

      const p1Btn = document.getElementById('btn-snatch-p1');
      const p2Btn = document.getElementById('btn-snatch-p2');
      if (p1Btn) p1Btn.addEventListener('click', () => handleSnatch(1));
      if (p2Btn) p2Btn.addEventListener('click', () => handleSnatch(2));
    };

    this.cleanupCurrentGame = () => {
      if (timer) clearTimeout(timer);
    };

    render();
  }

  renderDrawGuess() {
    const promptWord = DRAW_PROMPTS[Math.floor(Math.random() * DRAW_PROMPTS.length)];
    const user = this.app.state.user.name || "You";
    const partner = this.app.state.partner.name || "Partner";

    this.container.innerHTML = `
      <div class="game-view draw-view text-center">
        <div class="game-header-tag">
          <span class="badge category-badge">Creative</span>
          <span class="badge round-badge">Can You Draw This?</span>
        </div>

        <div class="draw-secret-card">
          <span class="small text-muted">Secret Prompt for ${user}:</span>
          <h3 class="secret-word">"${promptWord}"</h3>
        </div>

        <div class="canvas-wrap">
          <canvas id="draw-canvas" width="340" height="260"></canvas>
        </div>

        <div class="canvas-toolbar">
          <div class="color-palette">
            <button class="color-dot active" style="background: #ffffff" data-color="#ffffff"></button>
            <button class="color-dot" style="background: #ff5858" data-color="#ff5858"></button>
            <button class="color-dot" style="background: #ff8f1f" data-color="#ff8f1f"></button>
            <button class="color-dot" style="background: #ffd469" data-color="#ffd469"></button>
            <button class="color-dot" style="background: #00b97e" data-color="#00b97e"></button>
            <button class="color-dot" style="background: #587dbd" data-color="#587dbd"></button>
          </div>
          <button class="btn btn-outline btn-sm" id="btn-clear-canvas">Clear</button>
        </div>

        <div class="guess-input-box mt-3">
          <input type="text" id="guess-input" placeholder="${partner}'s guess..." class="daily-textarea" style="min-height: 44px; text-align: center;">
          <button class="btn btn-primary mt-2" id="btn-check-guess">Submit Guess</button>
        </div>
      </div>
    `;

    const canvas = document.getElementById('draw-canvas');
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';

    let painting = false;

    const startDraw = (e) => {
      if (e.type === 'touchstart' && e.cancelable) e.preventDefault();
      painting = true;
      draw(e);
    };
    const endDraw = () => {
      painting = false;
      ctx.beginPath();
    };
    const draw = (e) => {
      if (!painting) return;
      if (e.type === 'touchmove' && e.cancelable) e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX || (e.touches && e.touches[0].clientX)) - rect.left;
      const y = (e.clientY || (e.touches && e.touches[0].clientY)) - rect.top;

      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
    };

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mouseup', endDraw);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('touchstart', startDraw);
    canvas.addEventListener('touchend', endDraw);
    canvas.addEventListener('touchmove', draw);

    this.container.querySelectorAll('.color-dot').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playPop();
        this.container.querySelectorAll('.color-dot').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        ctx.strokeStyle = btn.dataset.color;
      });
    });

    document.getElementById('btn-clear-canvas').addEventListener('click', () => {
      sounds.playPop();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    });

    document.getElementById('btn-check-guess').addEventListener('click', () => {
      const input = document.getElementById('guess-input').value.trim().toLowerCase();
      if (!input) return;

      if (promptWord.toLowerCase().includes(input) || input.includes(promptWord.toLowerCase())) {
        sounds.playSyncMatch();
        this.app.fireConfetti();
        alert(`CORRECT! The prompt was "${promptWord}"! +40 Couple Gems!`);
        this.app.addGems(40);
        this.close();
      } else {
        sounds.playSink();
        alert(`Almost! Keep guessing or try another detail!`);
      }
    });
  }

  renderBhaagSimran() {
    this.container.innerHTML = `
      <div class="game-view runner-view text-center">
        <div class="game-header-tag">
          <span class="badge category-badge">Bollywood Arcade</span>
          <span class="badge round-badge">Bhaag Simran Bhaag</span>
        </div>
        <p class="small text-muted mb-2">Tap Screen or Press Space to Jump over the luggage & chai kettles!</p>

        <div class="runner-canvas-wrap">
          <canvas id="runner-canvas" width="340" height="180"></canvas>
        </div>

        <div class="runner-controls mt-3">
          <button class="btn btn-accent btn-large" id="btn-runner-jump">JUMP!</button>
        </div>
      </div>
    `;

    const canvas = document.getElementById('runner-canvas');
    const ctx = canvas.getContext('2d');
    let animationId = null;

    let simranY = 120;
    let simranVy = 0;
    const gravity = 0.6;
    let isJumping = false;
    let score = 0;
    let obstacles = [{ x: 380, width: 22, height: 26, type: 'suitcase' }];
    let gameOver = false;

    const jump = () => {
      if (!isJumping && !gameOver) {
        simranVy = -10.5;
        isJumping = true;
        sounds.playJump();
      }
      if (gameOver) {
        restart();
      }
    };

    const restart = () => {
      simranY = 120;
      simranVy = 0;
      isJumping = false;
      score = 0;
      obstacles = [{ x: 380, width: 22, height: 26, type: 'suitcase' }];
      gameOver = false;
      loop();
    };

    document.getElementById('btn-runner-jump').addEventListener('click', jump);
    const runnerKeyDown = (e) => {
      if (e.code === 'Space') jump();
    };
    window.addEventListener('keydown', runnerKeyDown);

    const loop = () => {
      if (gameOver) return;

      simranVy += gravity;
      simranY += simranVy;
      if (simranY >= 120) {
        simranY = 120;
        simranVy = 0;
        isJumping = false;
      }

      for (let ob of obstacles) {
        ob.x -= 3.8;
      }

      if (obstacles[0].x < -30) {
        obstacles.shift();
        score += 10;
        const nextDist = Math.floor(Math.random() * 120) + 220;
        obstacles.push({ x: 340 + nextDist, width: 22, height: 26 });
      }

      for (let ob of obstacles) {
        if (ob.x < 55 && ob.x + ob.width > 35 && simranY + 28 > 146 - ob.height) {
          gameOver = true;
          sounds.playSink();
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#ff5858';
          ctx.font = 'bold 18px KulfiExo2';
          ctx.textAlign = 'center';
          ctx.fillText('Simran Missed the Train!', 170, 80);
          ctx.fillStyle = '#ffffff';
          ctx.font = '14px KulfiExo2';
          ctx.fillText(`Distance: ${score} meters`, 170, 110);
          ctx.fillText('Tap Jump to Run Again!', 170, 140);
          return;
        }
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#2e3d52';
      ctx.fillRect(0, 146, canvas.width, 34);
      ctx.fillStyle = '#ff8f1f';
      ctx.fillRect(0, 146, canvas.width, 3);

      ctx.fillStyle = '#ff5277';
      ctx.beginPath();
      ctx.arc(45, simranY + 8, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8f1f';
      ctx.fillRect(41, simranY + 15, 8, 12);

      for (let ob of obstacles) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(ob.x, 132, 18, 14);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ob.x, 132, 18, 14);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(ob.x + 6, 129, 6, 3);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px KulfiExo2';
      ctx.textAlign = 'right';
      ctx.fillText(`Distance: ${score}m`, 320, 24);

      animationId = requestAnimationFrame(loop);
    };

    this.cleanupCurrentGame = () => {
      window.removeEventListener('keydown', runnerKeyDown);
      if (animationId) cancelAnimationFrame(animationId);
    };

    loop();
  }

  renderGenericGame(key) {
    this.container.innerHTML = `
      <div class="game-view text-center">
        <h2 class="game-title">Launching ${key.replace(/_/g, ' ')}</h2>
        <p class="game-subtitle">Preparing 2-player couple lobby...</p>
        <button class="btn btn-primary mt-3" onclick="window.rasmalaiGoHome ? window.rasmalaiGoHome() : document.getElementById('game-modal').classList.remove('active')">
          Close & Back to Home
        </button>
      </div>
    `;
  }
}

if (typeof window !== 'undefined') {
  window.rasmalaiGoHome = function() {
    try {
      if (window.rasmalaiApp?.gameManager?.closeAndGoHome) {
        window.rasmalaiApp.gameManager.closeAndGoHome();
      } else if (window.rasmalaiApp?.gameManager?.close) {
        window.rasmalaiApp.gameManager.close();
        if (window.rasmalaiApp?.switchTab) {
          window.rasmalaiApp.switchTab(window.rasmalaiApp.isAuthorized && window.rasmalaiApp.isAuthorized() ? 'home' : 'hero');
        }
      } else if (window.rasmalaiApp?.switchTab) {
        window.rasmalaiApp.switchTab('home');
      }
      const modal = document.getElementById('game-modal');
      if (modal) {
        modal.classList.remove('active');
        modal.classList.remove('has-custom-header');
      }
      if (document.body) document.body.classList.remove('in-game-modal');
      if (document.documentElement) document.documentElement.classList.remove('in-game-modal');
      const bottomNav = document.querySelector('.bottom-nav');
      if (bottomNav) bottomNav.style.removeProperty('display');
      const homeView = document.getElementById('view-home');
      if (homeView) homeView.scrollTop = 0;
    } catch (err) {
      console.error('Error during rasmalaiGoHome:', err);
    }
  };
}
