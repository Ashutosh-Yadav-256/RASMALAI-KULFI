import { ICONS } from './icons.js?v=26.0';
import { GameManager } from './games.js?v=47.0';
import { CallManager } from './callManager.js';
import { sounds } from './audio.js';
import { DAILY_QUESTIONS } from './questionsData.js';
import { featureFlags } from './featureFlags.js';
import { telemetry } from './telemetry.js';
import { AVATAR_OPTIONS, getAvatarUrl, renderAvatarSelectorHtml, initAvatarSelectorEvents } from './avatarList.js';

export const GAMES_CATALOG = [
  {
    key: "bite_and_dash",
    title: "Bite & Dash",
    tagline: "Win a bite. Lose a dash. Repeat.",
    category: "insta_viral",
    categoryLabel: "Insta Viral",
    image: "./assets/games/bite_and_dash.png?v=3.0",
    players: "Shared Device or Live",
    isInstaViral: true
  },
  {
    key: "guess_my_number",
    title: "Guess My Number",
    tagline: "Pick a secret number, give Higher/Lower clues",
    category: "insta_viral",
    categoryLabel: "Insta Viral",
    image: "./assets/games/guess_my_number.png?v=3.0",
    players: "2 Players Live",
    isInstaViral: true
  },
  {
    key: "guess_my_object",
    title: "Guess My Object",
    tagline: "Flirt, chat & uncover secret cards",
    category: "insta_viral",
    categoryLabel: "Insta Viral",
    image: "./assets/games/guess_my_object.png?v=3.0",
    players: "2 Players Live",
    isInstaViral: true
  },
  {
    key: "how_well_know_me",
    title: "How Well Do You Know Me?",
    tagline: "Playful prediction & discovery",
    category: "conversational",
    categoryLabel: "Conversational",
    image: "./assets/games/how_well_know_me.png?v=8.0",
    players: "2 Players"
  },
  {
    key: "same_page",
    title: "Same Page",
    tagline: "Matching choices & laughter",
    category: "quick_play",
    categoryLabel: "Quick Play",
    image: "./assets/games/same_page.png?v=9.0",
    players: "Simultaneous"
  },
  {
    key: "date_night_roulette",
    title: "Date Night Roulette",
    tagline: "Spin mini-activities for two",
    category: "quick_play",
    categoryLabel: "Quick Play",
    image: "./assets/games/date_night_roulette.png?v=8.0",
    players: "Co-op Wheel"
  },
  {
    key: "daily_questions",
    title: "Daily Connection",
    tagline: "Heartfelt prompt of the day",
    category: "conversational",
    categoryLabel: "Conversational",
    image: "./assets/games/daily_connection.png?v=9.0",
    players: "Turn-based"
  },
  {
    key: "secret_side_quests",
    title: "Secret Side Quests",
    tagline: "Real-world micro challenges",
    category: "creative",
    categoryLabel: "Creative",
    image: "./assets/games/secret_side_quests.png?v=9.0",
    players: "Co-op Quests"
  },
  {
    key: "decode_my_mood",
    title: "Decode My Mood",
    tagline: "Supportive energy check-in",
    category: "conversational",
    categoryLabel: "Conversational",
    image: "./assets/games/decode_my_mood.png?v=8.0",
    players: "Private Check-in"
  },
  {
    key: "our_story",
    title: "Our Story",
    tagline: "Collaborative sentence chain",
    category: "creative",
    categoryLabel: "Creative",
    image: "./assets/games/our_story.png?v=9.0",
    players: "Co-op Tale"
  },
  {
    key: "sync_or_sink",
    title: "Sync or Sink",
    tagline: "Test your couple telepathy",
    category: "conversational",
    categoryLabel: "Conversational",
    image: "./assets/games/sync_or_sink.png?v=5.0",
    players: "2 Players"
  },

  {
    key: "this_or_that",
    title: "This or That",
    tagline: "Rapid-fire couple choices",
    category: "quick_play",
    categoryLabel: "Quick Play",
    image: "./assets/games/this_or_that.png?v=7.0",
    players: "Fast 1-Min"
  },
  {
    key: "never_have_i_ever",
    title: "Never Have I Ever",
    tagline: "Spicy & playful confessions",
    category: "conversational",
    categoryLabel: "Conversational",
    image: "./assets/games/never_have_i_ever.png?v=7.0",
    players: "2 Players"
  },
  {
    key: "connect_four",
    title: "Connect Four",
    tagline: "Classic 4-in-a-row duel",
    category: "strategy",
    categoryLabel: "Strategy",
    image: "./assets/games/connect_four.png?v=7.0",
    players: "Head-to-head"
  },
  {
    key: "snatch_the_fries",
    title: "Snatch The Fries",
    tagline: "Fast reflex showdown",
    category: "quick_play",
    categoryLabel: "Quick Play",
    image: "./assets/games/snatch_the_fries.png?v=7.0",
    players: "2 Players"
  },
  {
    key: "can_you_draw_this",
    title: "Can You Draw This?",
    tagline: "Draw & guess together",
    category: "creative",
    categoryLabel: "Creative",
    image: "./assets/games/can_you_draw_this.png?v=6.0",
    players: "Co-op"
  },
  {
    key: "bhaag_simran_bhaag",
    title: "Bhaag Simran Bhaag",
    tagline: "Bollywood train chase runner",
    category: "quick_play",
    categoryLabel: "Quick Play",
    image: "./assets/games/bhaag_simran_bhaag.png?v=8.0",
    players: "Arcade"
  },
  {
    key: "mini_sudoku",
    title: "Mini Sudoku",
    tagline: "Speed number puzzles",
    category: "puzzles",
    categoryLabel: "Puzzles",
    image: "./assets/games/mini_sudoku.png?v=6.0",
    players: "Co-op"
  },
  {
    key: "aloo_golf",
    title: "Aloo Golf",
    tagline: "Physics potato putting",
    category: "sports",
    categoryLabel: "Sports",
    image: "./assets/games/aloo_golf.png?v=6.0",
    players: "Turn-based"
  },
  {
    key: "chess",
    title: "Speed Chess",
    tagline: "Romantic grandmaster duel",
    category: "strategy",
    categoryLabel: "Strategy",
    image: "./assets/games/chess.png?v=6.0",
    players: "2 Players"
  },
  {
    key: "hangman",
    title: "Love Hangman",
    tagline: "Guess the hidden phrase",
    category: "puzzles",
    categoryLabel: "Puzzles",
    image: "./assets/games/hangman.png?v=8.0",
    players: "Co-op"
  },
  {
    key: "jigsaw",
    title: "Couple Jigsaw",
    tagline: "Piece memories together",
    category: "puzzles",
    categoryLabel: "Puzzles",
    image: "./assets/games/jigsaw.png?v=7.0",
    players: "Co-op"
  },
  {
    key: "ludo_duel",
    title: "Ludo Duel",
    tagline: "Quick 2-token match",
    category: "strategy",
    categoryLabel: "Strategy",
    image: "./assets/games/ludo_duel.png?v=5.0",
    players: "2 Players"
  },
  {
    key: "penalty",
    title: "Penalty Shootout",
    tagline: "Striker vs Goalkeeper",
    category: "sports",
    categoryLabel: "Sports",
    image: "./assets/games/penalty.png?v=5.0",
    players: "2 Players"
  },
  {
    key: "basketball_rivalry",
    title: "Basketball Rivalry",
    tagline: "Hoop shoot accuracy",
    category: "sports",
    categoryLabel: "Sports",
    image: "./assets/games/basketball_rivalry.png?v=6.0",
    players: "2 Players"
  }
];

export class KulfiApp {
  constructor() {
    this.featureFlags = featureFlags;
    this.telemetry = telemetry;
    this.currentMomentFilter = 'all';
    this.currentMomentSearch = '';
    this.state = this.loadState();
    this.gameManager = new GameManager(this);
    this.callManager = new CallManager(this);

    this.ws = null;
    this.wsConnected = false;
    this.wsReconnectTimer = null;
    this.typingTimeout = null;
    this.partnerOnline = false;
    this.currentNotifFilter = 'all';
    this.pendingGameInvite = null;
    this.incomingGameChallenge = null;
    this.toastTimer = null;
    this.waitingPollInterval = null;
    this.pingInterval = null;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.state.room) {
        this.checkRoomStatus();
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.connectWebSocket();
        }
      }
    });
    window.addEventListener('focus', () => {
      if (this.state.room) {
        this.checkRoomStatus();
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.connectWebSocket();
        }
      }
    });

    this.initClock();
    this.initUI();
    this.initDailyConnectionCard();
    this.renderGamesGrid('all');
    this.renderChatMessages();
    this.renderMomentsJournal();
    this.renderNotificationsList();
    this.updateNotificationBadges();
    this.initConfetti();
    this.initHeroAvatarCycling();

    this.initInviteAndRoom();
  }

  loadState() {
    const defaultState = {
      user: { name: "", avatar: "" },
      partner: { name: "", avatar: "" },
      betterHalfName: "",
      relationship: "",
      streak: { count: 0 },
      gems: 0,
      gamesPlayed: 0,
      dailyAnswers: {},
      room: null,
      chatMessages: [],
      notifications: [],
      gentleSettings: {
        quietHours: true,
        gentleReminders: true,
        graceDaysAvailable: 1
      },
      dailyPromptState: {
        answeredDate: null,
        snoozedDate: null,
        skippedDate: null
      }
    };

    try {
      const saved = localStorage.getItem('rasmalai_app_state') || localStorage.getItem('kulfi_app_state');
      if (saved) {
        const parsed = JSON.parse(saved);
        const state = Object.assign(defaultState, parsed);

        if (state.user?.name === 'Aarav') state.user.name = '';
        if (state.partner?.name === 'Ananya') state.partner.name = '';
        if (!state.room) {
          state.user = { name: "", avatar: state.user?.avatar || "" };
          state.partner = { name: "", avatar: "" };
          state.betterHalfName = "";
          state.relationship = "";
          state.streak = { count: 0 };
          state.gems = 0;
          state.gamesPlayed = 0;
        }
        return state;
      }
    } catch (e) {
      console.warn("Storage load failed", e);
    }
    return defaultState;
  }

  saveState() {
    try {
      localStorage.setItem('rasmalai_app_state', JSON.stringify(this.state));
      localStorage.setItem('kulfi_app_state', JSON.stringify(this.state));
    } catch (e) {
      console.warn("Storage save failed", e);
    }
    this.updateHeaderAndProfile();
  }

  initClock() {
    const clockEl = document.getElementById('status-clock');
    const update = () => {
      const d = new Date();
      let h = d.getHours();
      let m = d.getMinutes();
      const timeStr = `${h % 12 || 12}:${m < 10 ? '0' : ''}${m}`;
      if (clockEl) clockEl.textContent = timeStr;
    };
    update();
    setInterval(update, 1000);
  }

  async initInviteAndRoom() {
    const urlParams = new URLSearchParams(window.location.search);
    const inviteToken = urlParams.get('invite');

    if (inviteToken) {
      await this.showHeroGuestClaim(inviteToken);
      return;
    }

    if (this.state.room && this.state.room.sessionToken && this.state.room.roomId) {
      try {
        const res = await fetch(`/api/rooms/${this.state.room.roomId}`, {
          headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
        });

        if (res.ok) {
          const data = await res.json();
          this.state.room.status = data.room.status;

          const partner = data.participants.find(p => p.id !== this.state.room.participantId && p.role !== this.state.room.role);
          if (partner) {
            this.state.partner.name = partner.displayName;
            if (partner.avatar) this.state.partner.avatar = partner.avatar;
          }
          const self = data.participants.find(p => p.id === this.state.room.participantId);
          if (self && self.avatar) {
            this.state.user.avatar = self.avatar;
          }
          if (data.room?.betterHalfName) {
            this.state.betterHalfName = data.room.betterHalfName;
          }
          if (data.room?.relationshipStage) {
            this.state.relationship = data.room.relationshipStage;
          }

          if (data.activeInvite) {
            const proto = window.location.protocol;
            const host = window.location.host;

            if (!this.state.room.inviteLink && this.state.room.inviteToken) {
              this.state.room.inviteLink = `${proto}//${host}/?invite=${encodeURIComponent(this.state.room.inviteToken)}`;
            }
          }
          this.saveState();
          this.connectWebSocket();
          this.loadMessagesHistory();
          this.loadMomentsHistory();

          if (this.state.room.status === 'waiting' && this.state.room.role === 'host') {
            this.showHeroShareScreen();
          } else {
            this.switchTab('home');
          }
          return;
        } else if (res.status === 401 || res.status === 403 || res.status === 410) {
          console.warn('Existing session invalid or revoked, resetting room state');
          this.state.room = null;
          this.saveState();
        }
      } catch (err) {
        console.warn('Network error checking room, attempting offline WS connect', err);
        this.connectWebSocket();
        if (this.state.room && this.state.room.status === 'waiting') {
          this.showHeroShareScreen();
        } else {
          this.switchTab('home');
        }
        return;
      }
    }

    this.showHeroCreateScreen();
  }

  showHeroCreateScreen() {
    this.stopWaitingPoll();
    this.switchTab('hero');
    const createCard = document.getElementById('hero-create-space-card');
    const shareCard = document.getElementById('hero-share-invite-card');
    const guestCard = document.getElementById('hero-guest-claim-card');

    if (createCard) createCard.style.display = 'block';
    if (shareCard) shareCard.style.display = 'none';
    if (guestCard) guestCard.style.display = 'none';

    const tabCreate = document.getElementById('tab-hero-create');
    const tabJoin = document.getElementById('tab-hero-join');
    const paneCreate = document.getElementById('hero-pane-create');
    const paneJoin = document.getElementById('hero-pane-join');
    if (tabCreate && tabJoin && paneCreate && paneJoin) {
      tabCreate.classList.add('active');
      tabCreate.setAttribute('aria-selected', 'true');
      tabCreate.style.background = '';
      tabCreate.style.color = '';
      tabJoin.classList.remove('active');
      tabJoin.setAttribute('aria-selected', 'false');
      tabJoin.style.background = '';
      tabJoin.style.color = '';
      paneCreate.style.display = 'block';
      paneJoin.style.display = 'none';
    }

    const hostInput = document.getElementById('hero-host-name-input');
    if (hostInput && this.state.user?.name) {
      hostInput.value = this.state.user.name;
    }

    const partnerInput = document.getElementById('hero-partner-name-input');
    if (partnerInput && this.state.betterHalfName) {
      partnerInput.value = this.state.betterHalfName;
    }

    const avatarSlot = document.getElementById('hero-avatar-picker-slot');
    if (avatarSlot) {
      const selectedAvatar = this.state.user?.avatar || AVATAR_OPTIONS[0].file;
      avatarSlot.innerHTML = renderAvatarSelectorHtml('hero-avatar-picker-container', selectedAvatar, 'hero-selected-avatar-input');
      initAvatarSelectorEvents('hero-avatar-picker-container', 'hero-selected-avatar-input', (selectedFile) => {
        sounds.playPop();
        this.state.user.avatar = selectedFile;
      });
    }
  }

  showHeroShareScreen() {
    this.switchTab('hero');
    const createCard = document.getElementById('hero-create-space-card');
    const shareCard = document.getElementById('hero-share-invite-card');
    const guestCard = document.getElementById('hero-guest-claim-card');

    if (createCard) createCard.style.display = 'none';
    if (shareCard) shareCard.style.display = 'block';
    if (guestCard) guestCard.style.display = 'none';

    const linkInput = document.getElementById('hero-share-link-input');
    if (linkInput && this.state.room?.inviteLink) {
      linkInput.value = this.state.room.inviteLink;
    }

    const partnerName = this.state.betterHalfName ||
      (this.state.partner && this.state.partner.name && !this.state.partner.name.includes('Waiting')
        ? this.state.partner.name
        : 'Your Better Half');
    const sharePartnerNameEl = document.getElementById('hero-share-partner-name');
    const sharePartnerSubEl = document.getElementById('hero-share-partner-sub');
    const sharePartnerSub2El = document.getElementById('hero-share-partner-sub2');
    if (sharePartnerNameEl) sharePartnerNameEl.textContent = partnerName;
    if (sharePartnerSubEl) sharePartnerSubEl.textContent = partnerName;
    if (sharePartnerSub2El) sharePartnerSub2El.textContent = partnerName;

    this.startWaitingPoll();
  }

  startWaitingPoll() {
    this.stopWaitingPoll();
    if (!this.state.room || this.state.room.status !== 'waiting') return;

    this.checkRoomStatus();
    this.waitingPollInterval = setInterval(() => {
      if (!this.state.room || this.state.room.status !== 'waiting') {
        this.stopWaitingPoll();
        return;
      }
      this.checkRoomStatus();
    }, 1800);
  }

  stopWaitingPoll() {
    if (this.waitingPollInterval) {
      clearInterval(this.waitingPollInterval);
      this.waitingPollInterval = null;
    }
  }

  async checkRoomStatus() {
    if (!this.state.room || !this.state.room.sessionToken || !this.state.room.roomId) return;
    try {
      const res = await fetch(`/api/rooms/${this.state.room.roomId}`, {
        headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        const prevStatus = this.state.room.status;
        this.state.room.status = data.room.status;

        const partner = data.participants && data.participants.find(p => p.id !== this.state.room.participantId && p.role !== this.state.room.role);
        if (partner) {
          const wasPending = !this.state.partner.name || this.state.partner.name.includes('(Pending)') || this.state.partner.name.includes('Waiting');
          this.state.partner.name = partner.displayName;
          if (partner.avatar) this.state.partner.avatar = partner.avatar;

          if (this.state.room.status === 'active' && (prevStatus === 'waiting' || wasPending)) {
            this.stopWaitingPoll();
            this.saveState();
            sounds.playChime();
            this.fireConfetti();
            this.updateConnectionStatus('connected');
            this.updatePresence([this.state.room.participantId, partner.id]);
            this.updateHeaderAndProfile();

            const heroView = document.getElementById('view-hero');
            if (heroView && heroView.style.display !== 'none') {
              this.switchTab('home');
            }
            return;
          }
        }

        if (this.state.room.status === 'active') {
          this.stopWaitingPoll();
          if (this.state.partner.name && this.state.partner.name.includes('(Pending)')) {
            this.state.partner.name = this.state.partner.name.replace(/\s*\(Pending\)/i, '').trim();
          }
        }

        this.updateHeaderAndProfile();
        this.saveState();
      }
    } catch (e) {
      console.warn('checkRoomStatus poll error', e);
    }
  }

  async showHeroGuestClaim(inviteToken) {
    this.stopWaitingPoll();
    this.switchTab('hero');
    const createCard = document.getElementById('hero-create-space-card');
    const shareCard = document.getElementById('hero-share-invite-card');
    const guestCard = document.getElementById('hero-guest-claim-card');

    if (createCard) createCard.style.display = 'none';
    if (shareCard) shareCard.style.display = 'none';
    if (guestCard) guestCard.style.display = 'block';

    const checkingEl = document.getElementById('hero-guest-checking');
    const validEl = document.getElementById('hero-guest-valid');
    const invalidEl = document.getElementById('hero-guest-invalid');
    const hostNameEl = document.getElementById('hero-invite-hostname');
    const guestInput = document.getElementById('hero-guest-name-input');
    const errTitle = document.getElementById('hero-guest-error-title');
    const errDesc = document.getElementById('hero-guest-error-desc');

    if (checkingEl) checkingEl.style.display = 'block';
    if (validEl) validEl.style.display = 'none';
    if (invalidEl) invalidEl.style.display = 'none';

    try {
      const res = await fetch(`/api/invites/preview?token=${encodeURIComponent(inviteToken)}`);
      const preview = await res.json();

      if (checkingEl) checkingEl.style.display = 'none';

      if (preview.valid) {
        if (validEl) validEl.style.display = 'block';

        const senderImg = document.getElementById('hero-invite-sender-img');
        const hostNameEl = document.getElementById('hero-invite-hostname');
        const greetingEl = document.getElementById('hero-invite-greeting');
        if (senderImg) senderImg.src = getAvatarUrl(preview.hostAvatar);
        if (hostNameEl) hostNameEl.textContent = preview.hostName || 'Your Partner';
        if (greetingEl) {
          greetingEl.textContent = `${preview.hostName || 'Your Partner'} invited you to your private couple space on Rasmalai!`;
        }

        if (guestInput) {
          const hostName = (preview.hostName || '').trim().toLowerCase();
          const savedGuestName = (this.state.user?.name || '').trim();
          const isSavedHost = savedGuestName.toLowerCase() === hostName;

          if (preview.betterHalfName && preview.betterHalfName.trim()) {
            guestInput.value = preview.betterHalfName.trim();
          } else if (savedGuestName && !isSavedHost) {
            guestInput.value = savedGuestName;
          } else {
            guestInput.value = '';
          }
          guestInput.readOnly = false;
          guestInput.disabled = false;
        }

        const guestAvatarSlot = document.getElementById('hero-guest-avatar-picker-slot');
        if (guestAvatarSlot) {
          const defaultAvatar = AVATAR_OPTIONS[1].file;
          guestAvatarSlot.innerHTML = renderAvatarSelectorHtml('hero-guest-avatar-picker-wrap', defaultAvatar, 'hero-guest-selected-avatar-input');
          initAvatarSelectorEvents('hero-guest-avatar-picker-wrap', 'hero-guest-selected-avatar-input', (selectedFile) => {
            sounds.playPop();
          });
        }

        const confirmBtn = document.getElementById('btn-hero-confirm-guest-claim');
        if (confirmBtn) {
          confirmBtn.onclick = async () => {
            const guestDisplayName = (guestInput ? guestInput.value.trim() : '');
            if (!guestDisplayName) {
              alert('Please enter your name to accept the invitation!');
              if (guestInput) guestInput.focus();
              return;
            }
            const guestAvatarInput = document.getElementById('hero-guest-selected-avatar-input');
            const guestAvatar = guestAvatarInput ? guestAvatarInput.value : AVATAR_OPTIONS[1].file;

            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Joining Space...';

            try {
              const claimRes = await fetch('/api/invites/claim', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  inviteToken,
                  displayName: guestDisplayName,
                  avatar: guestAvatar
                })
              });

              const claimData = await claimRes.json();
              if (!claimRes.ok) {
                alert(`Could not join space: ${claimData.message || claimData.error}`);
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Accept Invitation & Enter Space';
                return;
              }

              this.state.user.name = claimData.guestDisplayName;
              this.state.user.avatar = claimData.guestAvatar || guestAvatar;
              this.state.partner.name = claimData.hostDisplayName || preview.hostName || 'Partner';
              this.state.partner.avatar = claimData.hostAvatar || preview.hostAvatar || '';
              this.state.room = {
                roomId: claimData.roomId,
                sessionToken: claimData.guestToken,
                participantId: claimData.guestParticipantId,
                role: 'guest',
                status: 'active'
              };
              this.saveState();

              window.history.replaceState({}, document.title, window.location.pathname);

              sounds.playChime();
              this.fireConfetti();
              this.connectWebSocket();
              this.loadMessagesHistory();
              this.loadMomentsHistory();

              this.switchTab('home');
            } catch (err) {
              alert('Network error while joining. Please try again.');
              confirmBtn.disabled = false;
              confirmBtn.textContent = 'Accept Invitation & Enter Space';
            }
          };
        }
      } else {

        if (invalidEl) invalidEl.style.display = 'block';
        const errMessages = {
          'ROOM_FULL': 'This space is already full (maximum 2 participants reached). Link has been locked.',
          'INVITE_ALREADY_CLAIMED': 'This invitation link has already been claimed.',
          'INVITE_EXPIRED': 'This invitation link has expired.',
          'INVITE_REVOKED': 'This invitation link was revoked by the host.',
          'ROOM_CLOSED': 'This room has been closed by the host.'
        };
        if (errTitle) errTitle.textContent = preview.code === 'ROOM_FULL' ? 'Space is Full (Max 2)' : 'Invitation Unavailable';
        if (errDesc) errDesc.textContent = errMessages[preview.code] || 'This link is no longer valid or has expired.';
      }
    } catch (err) {
      if (checkingEl) checkingEl.style.display = 'none';
      if (invalidEl) invalidEl.style.display = 'block';
      if (errDesc) errDesc.textContent = 'Could not verify invitation. Please check your network connection.';
    }
  }

  async handleInviteLanding(inviteToken) {
    const claimModal = document.getElementById('invite-claim-modal');
    const stateChecking = document.getElementById('invite-state-checking');
    const stateValid = document.getElementById('invite-state-valid');
    const stateInvalid = document.getElementById('invite-state-invalid');
    const hostNameEl = document.getElementById('invite-host-name');
    const guestInput = document.getElementById('claim-guest-name');
    const errorTitle = document.getElementById('invite-error-title');
    const errorDesc = document.getElementById('invite-error-desc');

    if (claimModal) claimModal.classList.add('active');
    if (stateChecking) stateChecking.style.display = 'block';
    if (stateValid) stateValid.style.display = 'none';
    if (stateInvalid) stateInvalid.style.display = 'none';

    try {
      const res = await fetch(`/api/invites/preview?token=${encodeURIComponent(inviteToken)}`);
      const preview = await res.json();

      if (stateChecking) stateChecking.style.display = 'none';

      if (preview.valid) {
        if (stateValid) stateValid.style.display = 'block';
        if (hostNameEl) hostNameEl.textContent = preview.hostName || 'Your Partner';
        const modalHostAvatar = document.getElementById('invite-host-avatar-img');
        if (modalHostAvatar) modalHostAvatar.src = getAvatarUrl(preview.hostAvatar);

        if (guestInput) {
          const hostName = (preview.hostName || '').trim().toLowerCase();
          const savedGuestName = (this.state.user?.name || '').trim();
          const isSavedHost = savedGuestName.toLowerCase() === hostName;

          if (preview.betterHalfName && preview.betterHalfName.trim()) {
            guestInput.value = preview.betterHalfName.trim();
          } else if (savedGuestName && !isSavedHost) {
            guestInput.value = savedGuestName;
          } else {
            guestInput.value = '';
          }
          guestInput.readOnly = false;
          guestInput.disabled = false;
        }

        const modalAvatarSlot = document.getElementById('claim-avatar-picker-slot');
        if (modalAvatarSlot) {
          const defaultAvatar = AVATAR_OPTIONS[1].file;
          modalAvatarSlot.innerHTML = renderAvatarSelectorHtml('claim-avatar-picker-wrap', defaultAvatar, 'claim-selected-avatar-input');
          initAvatarSelectorEvents('claim-avatar-picker-wrap', 'claim-selected-avatar-input');
        }

        const confirmBtn = document.getElementById('btn-confirm-claim');
        if (confirmBtn) {
          confirmBtn.onclick = async () => {
            const guestDisplayName = (guestInput ? guestInput.value.trim() : '');
            if (!guestDisplayName) {
              alert('Please enter your display name to join!');
              if (guestInput) guestInput.focus();
              return;
            }
            const guestAvatarInput = document.getElementById('claim-selected-avatar-input');
            const guestAvatar = guestAvatarInput ? guestAvatarInput.value : AVATAR_OPTIONS[1].file;

            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Joining Space...';

            try {
              const claimRes = await fetch('/api/invites/claim', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  inviteToken,
                  displayName: guestDisplayName,
                  avatar: guestAvatar
                })
              });

              const claimData = await claimRes.json();
              if (!claimRes.ok) {
                alert(`Could not join room: ${claimData.message || claimData.error}`);
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Join Room & Start Chatting';
                return;
              }

              this.state.user.name = claimData.guestDisplayName;
              this.state.user.avatar = claimData.guestAvatar || guestAvatar;
              this.state.partner.name = claimData.hostDisplayName || preview.hostName || 'Partner';
              this.state.partner.avatar = claimData.hostAvatar || preview.hostAvatar || '';
              this.state.room = {
                roomId: claimData.roomId,
                sessionToken: claimData.guestToken,
                participantId: claimData.guestParticipantId,
                role: 'guest',
                status: 'active'
              };
              this.saveState();

              window.history.replaceState({}, document.title, window.location.pathname);
              claimModal.classList.remove('active');

              sounds.playChime();
              this.fireConfetti();
              this.connectWebSocket();
              this.loadMessagesHistory();
              this.loadMomentsHistory();
              this.switchTab('chat');
            } catch (claimErr) {
              alert('Network error while claiming invite. Please try again.');
              confirmBtn.disabled = false;
              confirmBtn.textContent = 'Join Room & Start Chatting';
            }
          };
        }
      } else {

        if (stateInvalid) stateInvalid.style.display = 'block';
        const errorDescriptions = {
          'ROOM_CLOSED': 'This room has already been closed by the host.',
          'INVITE_EXPIRED': 'This invitation link has expired.',
          'INVITE_REVOKED': 'This invitation link was revoked by the host.',
          'INVITE_ALREADY_CLAIMED': 'This invitation has already been claimed by another guest.',
          'ROOM_FULL': 'This room is full (maximum 2 participants).',
          'INVITE_NOT_FOUND': 'This invitation link does not exist or has expired.'
        };
        if (errorTitle) errorTitle.textContent = preview.code === 'ROOM_FULL' ? 'Room is Full' : 'Invitation Unavailable';
        if (errorDesc) errorDesc.textContent = errorDescriptions[preview.code] || 'This invitation is no longer available.';

        const createFreshBtn = document.getElementById('btn-create-fresh-room');
        if (createFreshBtn) {
          createFreshBtn.onclick = () => {
            window.history.replaceState({}, document.title, window.location.pathname);
            claimModal.classList.remove('active');
            const onboardingModal = document.getElementById('onboarding-modal');
            if (onboardingModal) onboardingModal.classList.add('active');
          };
        }
      }
    } catch (err) {
      if (stateChecking) stateChecking.style.display = 'none';
      if (stateInvalid) stateInvalid.style.display = 'block';
      if (errorDesc) errorDesc.textContent = 'Failed to verify invitation link. Please check your connection.';
    }
  }

  async createHostRoom(hostDisplayName, relationshipStage = null, betterHalfName = null, avatar = null) {
    try {
      const chosenAvatar = avatar || this.state.user?.avatar || AVATAR_OPTIONS[0].file;
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: hostDisplayName,
          relationshipStage: relationshipStage,
          betterHalfName: betterHalfName,
          avatar: chosenAvatar
        })
      });

      if (!res.ok) {
        const err = await res.json();
        alert(`Error creating room: ${err.message || err.error}`);
        return false;
      }

      const data = await res.json();
      this.state.user.name = data.hostDisplayName;
      this.state.user.avatar = data.hostAvatar || chosenAvatar;
      this.state.partner.name = data.betterHalfName ? `${data.betterHalfName} (Pending)` : "Waiting for Partner...";
      this.state.betterHalfName = data.betterHalfName || betterHalfName || '';
      if (relationshipStage) {
        this.state.relationship = relationshipStage;
      }
      this.state.room = {
        roomId: data.roomId,
        sessionToken: data.hostToken,
        participantId: data.hostParticipantId,
        role: 'host',
        inviteToken: data.inviteToken,
        inviteLink: `${window.location.origin}/?invite=${encodeURIComponent(data.inviteToken)}`,
        status: 'waiting'
      };
      this.saveState();
      this.connectWebSocket();
      this.loadMessagesHistory();
      this.loadMomentsHistory();
      this.startWaitingPoll();
      return true;
    } catch (err) {
      console.error('Failed to create host room', err);
      alert('Network error creating room. Please try again.');
      return false;
    }
  }

  connectWebSocket() {
    if (!this.state.room || !this.state.room.sessionToken) return;

    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onmessage = null;
      try { this.ws.close(); } catch (e) {}
      this.ws = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let wsHost = window.location.host;
    if (window.location.hostname.endsWith('workers.dev') || window.location.hostname.endsWith('pages.dev')) {
      wsHost = 'rasmalai-tujv.onrender.com';
    }
    const wsUrl = `${proto}//${wsHost}`;

    this.updateConnectionStatus('connecting');

    try {
      const socket = this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        if (this.ws !== socket) return;
        this.lastPongAt = Date.now();
        this.updateConnectionStatus('authenticating');

        if (this.state.room?.sessionToken) {
          try {
            this.ws.send(JSON.stringify({
              type: 'AUTH',
              token: this.state.room.sessionToken
            }));
          } catch (e) {}
        }

        if (this.pingInterval) clearInterval(this.pingInterval);
        this.pingInterval = setInterval(() => {
          if (this.ws === socket && socket.readyState === WebSocket.OPEN) {
            if (Date.now() - this.lastPongAt > 45000) { socket.close(); return; }
            try { socket.send(JSON.stringify({ type: 'PING' })); } catch (e) {}
          }
        }, 20000);

        if (this.state.room?.status === 'waiting') {
          this.checkRoomStatus();
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleWebSocketMessage(data);
        } catch (e) {
          console.warn('WS parse error', e);
        }
      };

      this.ws.onclose = () => {
        if (this.ws !== socket) return;
        this.wsConnected = false;
        if (this.callManager?.callState !== 'IDLE') this.callManager?.endCall(false);
        if (this.pingInterval) {
          clearInterval(this.pingInterval);
          this.pingInterval = null;
        }
        this.updateConnectionStatus('disconnected');

        if (!this.wsReconnectTimer) {
          this.wsReconnectTimer = setTimeout(() => {
            this.wsReconnectTimer = null;
            if (this.state.room && this.state.room.sessionToken) {
              this.connectWebSocket();
            }
          }, Math.min(15000, 1000 * 2 ** (this.reconnectAttempts || 0)) + Math.random() * 500);
          this.reconnectAttempts = Math.min(4, (this.reconnectAttempts || 0) + 1);
        }
      };

      this.ws.onerror = (err) => {
        console.warn('WS error', err);
      };
    } catch (e) {
      console.warn('WS connection setup failed', e);
      this.updateConnectionStatus('disconnected');
    }
  }

  async recoverActiveGame() {
    if (!this.state.room?.sessionToken) return;
    const room = this.state.room;
    try {
      const response = await fetch('/api/games/current', { headers: { Authorization: `Bearer ${room.sessionToken}` } });
      if (!response.ok) return;
      const { snapshot } = await response.json();
      if (this.state.room !== room) return;
      if (!snapshot) { if (this.gameManager.isSynchronized) this.gameManager.close(false); return; }
      if (this.gameManager.liveGame?.id === snapshot.id) this.gameManager.liveGame.update(snapshot);
      else if (!this.gameManager.activeGame || (this.gameManager.isSynchronized && this.gameManager.syncSessionId !== snapshot.id)) this.gameManager.startSynchronized(snapshot.key, snapshot.id, room.participantId, { liveSnapshot: snapshot, recovery: true });
      else await this.gameManager.reconcileDedicated();
    } catch {  }
  }

  updateConnectionStatus(status) {
    const dot = document.getElementById('chat-connection-dot');
    const text = document.getElementById('chat-connection-status-text');
    if (dot) {
      dot.className = `connection-status-dot ${status}`;
    }
    if (text) {
      if (status === 'connected') {
        text.textContent = this.state.room?.status === 'waiting' ? 'Waiting for Partner' : 'Live Sync Active';
      } else if (status === 'connecting') {
        text.textContent = 'Connecting...';
      } else {
        text.textContent = 'Offline (Reconnecting)';
      }
    }
  }

  notifyRealtimeEvent(data) {
    if (!this.state.room) return;
    const gameEvent = /^(MINI_SUDOKU|ALOO_GOLF|SPEED_CHESS|HANGMAN|JIGSAW|LUDO|PENALTY|BASKETBALL|OBJECT_GUESS|GUESS_NUMBER)_/.test(data.type);
    if (gameEvent && /CHAT_MESSAGE$/.test(data.type) && data.message) {
      const message = data.message;
      const sender = message.senderParticipantId || message.senderId;
      if (sender !== this.state.room.participantId) this.addNotification({ type: 'chat', eventId: message.id,
        title: `Game whisper from ${message.senderName || 'Partner'}`, body: message.body || message.message || 'New game message' });
      return;
    }
    const relevantGameEvent = gameEvent && !/CHAT|PRESENCE|AIMING|SQUARE|DRAGGING/.test(data.type);
    const callEvent = /^CALL_(INCOMING|ACCEPTED|DECLINED|ENDED)$/.test(data.type);
    if (!relevantGameEvent && !callEvent && data.type !== 'GAME_START_SYNC') return;
    const snapshot = data.snapshot || data.result?.snapshot;
    const record = snapshot?.round || snapshot?.session || snapshot;
    const version = record?.version ?? record?.revision ?? record?.stateVersion ?? data.hint?.snapshot?.stateVersion;
    const id = data.callId || data.matchId || data.roundId || data.sessionId || data.ogRoomId || data.gnRoomId || data.msRoomId || record?.matchId || record?.roomId || '';
    const eventId = data.eventId || `${data.type}:${id}:${version ?? data.roundNumber ?? data.timestamp ?? data.inviteId ?? ''}`;
    const completed = /COMPLETED|FINISHED|ENDED|FORFEITED/.test(data.type);
    const actor = data.participantId || data.actorId || data.guesserId;
    if (!completed && actor === this.state.room.participantId) return;
    this.addNotification({ type: callEvent ? 'call' : 'game', eventId,
      title: callEvent ? data.type.replace('CALL_', 'Call ').toLowerCase() : completed ? 'Game results ready' : data.type === 'GAME_START_SYNC' ? 'Game started' : 'Partner game update',
      body: callEvent ? 'Open the call controls for details.' : completed ? 'Your shared result has been saved.' : 'Your shared game has updated.' });
  }

  handleWebSocketMessage(data) {
    this.notifyRealtimeEvent(data);
    switch (data.type) {
      case 'GAME_INVITE_EXPIRED':
        if (this.pendingGameInvite?.inviteId === data.inviteId || this.incomingGameChallenge?.inviteId === data.inviteId) {
          document.getElementById('modal-game-waiting')?.classList.remove('active');
          document.getElementById('modal-game-incoming-challenge')?.classList.remove('active');
          this.pendingGameInvite = null;
          this.incomingGameChallenge = null;
          this.addNotification({ type: 'game', eventId: `expired:${data.inviteId}`, title: 'Game invitation expired', body: 'Send a new challenge when you are ready.' });
        }
        break;
      case 'PONG':
        this.lastPongAt = Date.now();
        break;
      case 'READY':
        this.reconnectAttempts = 0;
        this.wsConnected = true;
        this.loadMessagesHistory();
        this.recoverActiveGame();
        this.updateConnectionStatus('connected');
        if (this.wsReconnectTimer) {
          clearTimeout(this.wsReconnectTimer);
          this.wsReconnectTimer = null;
        }
        this.updateHeaderAndProfile();
        if (data.onlineParticipantIds) {
          this.updatePresence(data.onlineParticipantIds);
        }
        break;

      case 'PRESENCE_STATE':
        if (data.onlineParticipantIds) {
          this.updatePresence(data.onlineParticipantIds);
        }
        break;

      case 'CHAT_MESSAGE':
        this.receiveChatMessage(data.message);
        break;

      case 'CHAT_ACK':
        this.acknowledgeMessage(data.clientMessageId, data.sequenceNo, data.messageId);
        break;

      case 'PARTICIPANT_JOINED':
        if (data.participant && data.participant.id !== this.state.room?.participantId) {
          this.stopWaitingPoll();
          this.state.partner.name = data.participant.displayName;
          if (data.participant.avatar) {
            this.state.partner.avatar = data.participant.avatar;
          }
          if (this.state.room) this.state.room.status = 'active';
          this.saveState();
          sounds.playChime();
          this.fireConfetti();
          this.updateConnectionStatus('connected');
          this.updatePresence([this.state.room?.participantId, data.participant.id]);
          this.updateHeaderAndProfile();

          const heroView = document.getElementById('view-hero');
          if (heroView && heroView.style.display !== 'none') {
            this.switchTab('home');
          }
        }
        break;

      case 'PARTICIPANT_DISCONNECTED':
        this.updatePresence([this.state.room?.participantId]);
        const statusText = document.getElementById('chat-connection-status-text');
        if (statusText) statusText.textContent = 'Partner is away';
        break;

      case 'GAME_INVITE_RECEIVED':
        this.incomingGameChallenge = data;
        sounds.playChime();
        this.addNotification({
          type: 'game',
          eventId: `invite:${data.inviteId}`,
          title: `Game Challenge: ${data.gameTitle}`,
          body: `${data.inviterName} challenged you to play right now!`,
          actionType: 'accept_game',
          actionData: data
        });
        this.showToastNotification({
          icon: ICONS.gamepad,
          title: `Game Challenge: ${data.gameTitle}`,
          body: `${data.inviterName} challenged you to play right now!`,
          actionText: `Play Now ${ICONS.rocket}`,
          onAction: () => this.acceptGameChallenge(data)
        });

        const inModal = document.getElementById('modal-game-incoming-challenge');
        const inInviter = document.getElementById('incoming-challenge-inviter');
        const inGame = document.getElementById('incoming-challenge-game');
        if (inInviter) inInviter.textContent = data.inviterName || 'Partner';
        if (inGame) inGame.textContent = data.gameTitle || 'Couple Game';
        if (inModal) inModal.classList.add('active');
        break;

      case 'GAME_INVITE_CANCELLED':
        this.addNotification({ type: 'game', eventId: `cancelled:${data.inviteId}`, title: 'Game invitation cancelled', body: 'Your partner cancelled the challenge.' });
        const incomingM = document.getElementById('modal-game-incoming-challenge');
        if (incomingM) incomingM.classList.remove('active');
        this.incomingGameChallenge = null;
        this.showToastNotification({
          icon: ICONS.shield,
          title: 'Challenge Cancelled',
          body: 'Your partner cancelled the game challenge.',
          actionText: 'Dismiss',
          onAction: null
        });
        break;

      case 'GAME_INVITE_DECLINED':
        this.addNotification({ type: 'game', eventId: `declined:${data.inviteId}`, title: 'Game invitation declined', body: 'Your partner is unavailable right now.' });
        const waitingM = document.getElementById('modal-game-waiting');
        if (waitingM) waitingM.classList.remove('active');
        const prevGameKey = this.pendingGameInvite?.gameKey;
        this.pendingGameInvite = null;
        this.showToastNotification({
          icon: ICONS.clock,
          title: 'Partner is Away',
          body: `${data.declinerName || 'Partner'} is busy right now. You can play Solo Practice!`,
          actionText: `Practice ${ICONS.target}`,
          onAction: () => {
            if (prevGameKey) this.gameManager.startSolo(prevGameKey);
          }
        });
        break;

      case 'GAME_STATE_UPDATED':
        this.gameManager.liveGame?.update(data.snapshot);
        break;

      case 'GAME_START_SYNC':
        const waitM = document.getElementById('modal-game-waiting');
        const inChallM = document.getElementById('modal-game-incoming-challenge');
        if (waitM) waitM.classList.remove('active');
        if (inChallM) inChallM.classList.remove('active');
        this.pendingGameInvite = null;
        this.incomingGameChallenge = null;
        sounds.playChime();
        this.gameManager.startSynchronized(data.gameKey, data.sessionId, this.state.room?.participantId, data);
        break;

      case 'OBJECT_GUESS_READY_CHANGED':
      case 'OBJECT_GUESS_ROUND_STARTED':
      case 'OBJECT_GUESS_RESULT':
      case 'OBJECT_GUESS_ROUND_COMPLETED':
      case 'OBJECT_GUESS_CHAT_MESSAGE':
      case 'OBJECT_GUESS_REMATCH_STARTED':
      case 'GUESS_NUMBER_SECRET_LOCKED':
      case 'GUESS_NUMBER_ROUND_STARTED':
      case 'GUESS_NUMBER_RESULT':
      case 'GUESS_NUMBER_ROUND_COMPLETED':
      case 'GUESS_NUMBER_REMATCH_STARTED':
      case 'GUESS_NUMBER_CHAT_MESSAGE':
      case 'GAME_REALTIME_ACTION':
      case 'MINI_SUDOKU_ROOM_STATE':
      case 'MINI_SUDOKU_MOVE_APPLIED':
      case 'MINI_SUDOKU_MOVE_REVERTED':
      case 'MINI_SUDOKU_RESET':
      case 'MINI_SUDOKU_MODE_CHANGED':
      case 'MINI_SUDOKU_PRESENCE_UPDATED':
      case 'MINI_SUDOKU_COMPLETED':
      case 'MINI_SUDOKU_CHAT_MESSAGE':
      case 'ALOO_GOLF_MATCH_READY':
      case 'ALOO_GOLF_SHOT_RESOLVED':
      case 'ALOO_GOLF_HOLE_ADVANCED':
      case 'ALOO_GOLF_REMATCH':
      case 'ALOO_GOLF_MATCH_COMPLETED':
      case 'ALOO_GOLF_CHAT_MESSAGE':
      case 'ALOO_GOLF_AIMING_UPDATED':
      case 'SPEED_CHESS_MATCH_READY':
      case 'SPEED_CHESS_MOVE_ACCEPTED':
      case 'SPEED_CHESS_DRAW_OFFERED':
      case 'SPEED_CHESS_DRAW_RESPONDED':
      case 'SPEED_CHESS_ENDED':
      case 'SPEED_CHESS_REMATCH_STARTED':
      case 'SPEED_CHESS_CHAT_MESSAGE':
      case 'SPEED_CHESS_PARTNER_SQUARE':
      case 'HANGMAN_ROUND_STARTED':
      case 'HANGMAN_GUESS_ACCEPTED':
      case 'HANGMAN_HINT_USED':
      case 'HANGMAN_ROUND_FORFEITED':
      case 'HANGMAN_NEXT_ROUND':
      case 'HANGMAN_CHAT_MESSAGE':
      case 'GUESS_LETTER':
      case 'JIGSAW_SESSION_READY':
      case 'JIGSAW_MOVE_ACCEPTED':
      case 'JIGSAW_PARTNER_DRAGGING':
      case 'JIGSAW_PARTNER_PLACED':
      case 'JIGSAW_COMPLETED':
      case 'JIGSAW_HINT_USED':
      case 'JIGSAW_CHAT_MESSAGE':
      case 'PLACE_PIECE':
      case 'LUDO_MATCH_READY':
      case 'LUDO_DICE_ROLLED':
      case 'LUDO_TOKEN_MOVED':
      case 'LUDO_MATCH_FINISHED':
      case 'LUDO_REMATCH_STARTED':
      case 'LUDO_CHAT_MESSAGE':
      case 'LUDO_STATE_UPDATE':
      case 'ROLL_DICE':
      case 'MOVE_TOKEN':
      case 'PENALTY_MATCH_READY':
      case 'PENALTY_CHOICE_LOCKED':
      case 'PENALTY_KICK_RESOLVED':
      case 'PENALTY_MATCH_FINISHED':
      case 'PENALTY_REMATCH_STARTED':
      case 'PENALTY_CHAT_MESSAGE':
      case 'PENALTY_STATE_UPDATE':
      case 'SHOOT_BALL':
      case 'COMMIT_CHOICE':
      case 'BASKETBALL_MATCH_READY':
      case 'BASKETBALL_SHOT_RESOLVED':
      case 'BASKETBALL_MATCH_FINISHED':
      case 'BASKETBALL_REMATCH_STARTED':
      case 'BASKETBALL_CHAT_MESSAGE':
      case 'BASKETBALL_STATE_UPDATE':
      case 'BASKETBALL_PARTNER_AIMING':
      case 'HOOP_SHOT':
      case 'SUBMIT_SHOT':
        this.gameManager.handleRealtimeAction(data);
        break;

      case 'TYPING':
        const typingEl = document.getElementById('chat-typing-indicator');
        const typingName = document.getElementById('chat-typing-name');
        if (typingEl && typingName) {
          typingName.textContent = data.displayName || this.state.partner.name || 'Partner';
          typingEl.style.display = data.isTyping ? 'flex' : 'none';
        }
        break;

      case 'CALL_INCOMING':
        if (this.callManager) this.callManager.handleIncomingCall(data);
        break;

      case 'CALL_ACCEPTED':
        if (this.callManager) this.callManager.handleCallAccepted(data);
        break;

      case 'CALL_DECLINED':
        if (this.callManager) this.callManager.handleCallDeclined(data);
        break;

      case 'CALL_OFFER':
        if (this.callManager) this.callManager.handleCallOffer(data);
        break;

      case 'CALL_ANSWER':
        if (this.callManager) this.callManager.handleCallAnswer(data);
        break;

      case 'CALL_ICE_CANDIDATE':
        if (this.callManager) this.callManager.handleIceCandidate(data);
        break;

      case 'CALL_ENDED':
        if (this.callManager) this.callManager.handleCallEnded(data);
        break;

      case 'CALL_MEDIA_STATE':
        if (this.callManager) this.callManager.handlePartnerMediaState(data);
        break;

      case 'ROOM_CLOSED':
        if (this.state.room) this.state.room.status = 'closed';
        this.saveState();
        alert('This room has been closed by the host.');
        this.updateHeaderAndProfile();
        break;

      case 'ROOM_DETACHED':
        if (this.ws) {
          try { this.ws.close(); } catch (e) {}
          this.ws = null;
          this.wsConnected = false;
        }
        localStorage.removeItem('rasmalai_app_state');
        localStorage.removeItem('kulfi_app_state');
        localStorage.clear();
        sessionStorage.clear();
        this.state = this.loadState();
        this.updateHeaderAndProfile();
        alert('Your partner has disconnected from this couple space.');
        window.location.href = '/';
        break;

      case 'GAME_SESSION_STARTED':
        if (data.createdBy !== this.state.room?.participantId) {
          sounds.playChime();
          this.gameManager.handlePartnerStartedGame(data);
        }
        break;

      case 'MOMENT_SAVED':
        sounds.playChime();
        this.loadMomentsHistory();
        break;

      case 'MOMENT_DELETED':
        this.loadMomentsHistory();
        break;

      case 'PARTNER_MOOD_SHARED':
        sounds.playChime();
        this.showPartnerMoodBanner(data);
        break;

      case 'PARTNER_MOOD_REACTION':
        sounds.playChime();
        this.showPartnerMoodReaction(data);
        break;

      case 'ERROR':
        if (data.code === 'INVITE_EXPIRED' || data.code === 'GAME_START_FAILED') {
          document.getElementById('modal-game-waiting')?.classList.remove('active');
          document.getElementById('modal-game-incoming-challenge')?.classList.remove('active');
          this.addNotification({ type: 'game', title: 'Challenge could not start', body: data.message });
        }
        if (data.code === 'REVOKED_PARTICIPANT' || data.code === 'ROOM_CLOSED' || data.code === 'REVOKED' || data.code === 'AUTH_FAILED') {
          if (this.wsReconnectTimer) {
            clearTimeout(this.wsReconnectTimer);
            this.wsReconnectTimer = null;
          }
          this.wsConnected = false;
          this.updateConnectionStatus('disconnected');
          if (data.code === 'REVOKED_PARTICIPANT' || data.code === 'ROOM_CLOSED' || data.code === 'REVOKED' || data.code === 'AUTH_FAILED') {
            this.state.room = null;
            this.saveState();
            alert(`Session ended: ${data.message || 'Access revoked'}`);
            window.location.reload();
          }
        } else if (data.clientMessageId || data.action === 'CHAT') {
          this.failChatMessage(data.clientMessageId, data.message || 'Message delivery failed');
        }
        break;
    }
  }

  updatePresence(onlineIds = []) {
    const myId = this.state.room?.participantId;
    const partnerIsOnline = Array.isArray(onlineIds) && onlineIds.some(id => id && id !== myId);
    const wasOnline = this.partnerOnline;
    this.partnerOnline = partnerIsOnline;

    const headerIndicator = document.getElementById('header-presence-indicator');
    const headerText = document.getElementById('header-presence-text');
    const cleanPartner = (this.state.partner.name || 'Partner').replace(/\s*\(Pending\)/i, '').trim();
    const isKnownPartner = cleanPartner && !cleanPartner.includes('Waiting');

    if (headerIndicator && headerText) {
      if (partnerIsOnline) {
        headerIndicator.className = 'presence-badge online';
        const dot = headerIndicator.querySelector('span:first-child');
        if (dot) dot.style.background = 'var(--accent-green)';
        headerText.textContent = `${cleanPartner} Online`;
        headerIndicator.title = `${cleanPartner} is currently online in your private space`;
      } else {
        headerIndicator.className = 'presence-badge offline';
        const dot = headerIndicator.querySelector('span:first-child');
        if (dot) dot.style.background = '#94a3b8';
        if (this.state.room?.status === 'waiting') {
          headerText.textContent = 'Waiting for Partner';
          headerIndicator.title = 'Waiting for your partner to claim your invitation link';
        } else {
          headerText.textContent = isKnownPartner ? `${cleanPartner} Offline` : 'Partner Offline';
          headerIndicator.title = `${isKnownPartner ? cleanPartner : 'Your partner'} is currently offline`;
        }
      }
    }

    const notifIndicator = document.getElementById('notif-live-presence-indicator');
    const notifText = document.getElementById('notif-presence-text');
    if (notifIndicator && notifText) {
      if (partnerIsOnline) {
        notifIndicator.className = 'presence-badge online';
        const dot = notifIndicator.querySelector('span:first-child');
        if (dot) dot.style.background = 'var(--accent-green)';
        notifText.textContent = `${cleanPartner} Online`;
      } else {
        notifIndicator.className = 'presence-badge offline';
        const dot = notifIndicator.querySelector('span:first-child');
        if (dot) dot.style.background = '#94a3b8';
        notifText.textContent = isKnownPartner ? `${cleanPartner} Offline` : 'Partner Offline';
      }
    }

    if (wasOnline && !partnerIsOnline) {
      this.addNotification({ type: 'presence', title: `${cleanPartner} disconnected`, body: 'Their connection was lost. Saved game progress is kept.' });
    }
    if (!wasOnline && partnerIsOnline && this.state.partner.name && this.state.partner.name !== 'Waiting for Partner...') {
      this.addNotification({
        type: 'presence',
        title: `${this.state.partner.name} is Online`,
        body: 'Your partner is now connected to your private 2-player space',
        actionType: 'open_chat',
        actionData: null
      });
      this.showToastNotification({
        icon: ICONS.sparkles,
        title: `${this.state.partner.name} is Online`,
        body: 'Your partner just entered your couple space.',
        actionText: 'Say Hi',
        onAction: () => {
          this.switchTab('chat');
          const input = document.getElementById('chat-input-text');
          if (input) input.focus();
        }
      });
    }
  }

  addNotification({ type = 'chat', title, body, actionType = null, actionData = null, eventId = null }) {
    if (!this.state.notifications) this.state.notifications = [];
    if (eventId && this.state.notifications.some(n => n.eventId === eventId)) return;
    const notif = {
      eventId,
      id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      type,
      title,
      body,
      actionType,
      actionData,
      time: 'Just now',
      timestamp: Date.now(),
      unread: true
    };
    this.state.notifications.unshift(notif);
    if (this.state.notifications.length > 50) {
      this.state.notifications = this.state.notifications.slice(0, 50);
    }
    this.saveState();
    this.updateNotificationBadges();
    this.renderNotificationsList();
  }

  updateNotificationBadges() {
    const unreadCount = (this.state.notifications || []).filter(n => n.unread).length;
    const desktopBadge = document.getElementById('nav-notif-badge');
    const headerBadge = document.getElementById('header-notif-badge');
    const bottomBadge = document.getElementById('bottom-notif-badge');

    const updateEl = (el) => {
      if (!el) return;
      if (unreadCount > 0) {
        const text = unreadCount > 9 ? '9+' : String(unreadCount);
        el.textContent = text;
        if (text.length > 1) {
          el.classList.add('badge-pill');
        } else {
          el.classList.remove('badge-pill');
        }
        el.style.display = 'inline-flex';
      } else {
        el.style.display = 'none';
      }
    };

    updateEl(desktopBadge);
    updateEl(headerBadge);
    updateEl(bottomBadge);
  }

  showToastNotification({ icon = ICONS.envelope, title, body, actionText = 'View', onAction = null }) {
    const hour = new Date().getHours();
    if (this.state.gentleSettings?.quietHours && (hour >= 22 || hour < 8)) return;
    const banner = document.getElementById('toast-notification-banner');
    const iconEl = document.getElementById('toast-icon');
    const titleEl = document.getElementById('toast-title');
    const bodyEl = document.getElementById('toast-body');
    const actionBtn = document.getElementById('toast-action-btn');
    const closeBtn = document.getElementById('toast-close-btn');

    if (!banner || !titleEl || !bodyEl) return;

    if (iconEl) {
      if (typeof icon === 'string' && icon.trim().startsWith('<svg')) {
        iconEl.innerHTML = icon;
      } else {
        iconEl.textContent = icon;
      }
    }
    titleEl.textContent = title;
    bodyEl.textContent = body;

    if (actionBtn) {
      if (typeof actionText === 'string' && actionText.includes('<svg')) {
        actionBtn.innerHTML = actionText;
      } else {
        actionBtn.textContent = actionText;
      }
      actionBtn.onclick = () => {
        banner.style.display = 'none';
        if (onAction) onAction();
      };
    }

    if (closeBtn) {
      closeBtn.onclick = () => {
        banner.style.display = 'none';
      };
    }

    banner.style.display = 'flex';
    sounds.playChime();

    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      banner.style.display = 'none';
    }, 7000);
  }

  renderNotificationsList() {
    const list = document.getElementById('notifications-list');
    if (!list) return;

    const notifs = this.state.notifications || [];
    const filter = this.currentNotifFilter || 'all';
    const filtered = filter === 'all' ? notifs : notifs.filter(n => n.type === filter);

    if (filtered.length === 0) {
      list.innerHTML = `
        <div id="notifications-empty-state" class="compare-box text-center" style="padding: 40px 20px; border-radius: 16px;">
          <div style="font-size: 38px; margin-bottom: 10px; color: var(--accent-gold);">${ICONS.bell}</div>
          <h4 style="color: #fff; margin: 0 0 6px;">No Notifications Yet</h4>
          <p class="small text-muted" style="max-width: 320px; margin: 0 auto 16px;">
            When your partner whispers a message, joins a game, or comes online, you'll receive real-time alerts right here.
          </p>
          <button class="btn btn-primary btn-sm" id="btn-notif-send-whisper" style="display: inline-flex; align-items: center; gap: 6px;">
            Send a Whisper to Partner ${ICONS.envelope}
          </button>
        </div>
      `;
      const btn = document.getElementById('btn-notif-send-whisper');
      if (btn) {
        btn.onclick = () => {
          this.switchTab('chat');
          const input = document.getElementById('chat-input-text');
          if (input) input.focus();
        };
      }
      return;
    }

    const iconMap = {
      chat: ICONS.envelope,
      game: ICONS.gamepad,
      presence: ICONS.dot
    };

    list.innerHTML = filtered.map(n => {
      const icon = iconMap[n.type] || ICONS.bell;
      const timeStr = n.timestamp ? this.formatTimeAgo(n.timestamp) : n.time;
      const safeId = this.escapeHtml(n.id);
      return `
        <div class="notif-card ${n.unread ? 'unread' : ''}" data-id="${safeId}">
          <div class="notif-card-icon">${icon}</div>
          <div class="notif-card-content">
            <div class="notif-card-title">${this.escapeHtml(n.title)}</div>
            <div class="notif-card-body">${this.escapeHtml(n.body)}</div>
            <div class="notif-card-time">${this.escapeHtml(timeStr)}</div>
          </div>
          ${n.actionType === 'accept_game' ? `
            <button class="btn btn-primary btn-sm notif-btn-action" data-id="${safeId}" style="display: inline-flex; align-items: center; gap: 4px;">Play ${ICONS.rocket}</button>
          ` : n.actionType === 'open_chat' ? `
            <button class="btn btn-outline btn-sm notif-btn-action" data-id="${safeId}" style="display: inline-flex; align-items: center; gap: 4px;">Reply ${ICONS.chat}</button>
          ` : ''}
        </div>
      `;
    }).join('');

    list.querySelectorAll('.notif-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const id = card.dataset.id;
        const item = this.state.notifications.find(n => n.id === id);
        if (item) {
          item.unread = false;
          this.saveState();
          this.updateNotificationBadges();
          card.classList.remove('unread');
        }

        const isAction = e.target.classList.contains('notif-btn-action');
        if (item && (isAction || item.actionType)) {
          if (item.actionType === 'accept_game' && item.actionData) {
            this.acceptGameChallenge(item.actionData);
          } else if (item.actionType === 'open_chat') {
            this.switchTab('chat');
            const input = document.getElementById('chat-input-text');
            if (input) input.focus();
          }
        }
      });
    });
  }

  formatTimeAgo(ts) {
    const diff = Math.floor((Date.now() - ts) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  requestGamePlay(gameKey) {
    if (gameKey === 'bhaag_simran_bhaag' && this.isAuthorized()) { this.gameManager.start(gameKey); return; }
    if (!this.isAuthorized()) {
      this.promptAuthorization();
      return;
    }

    const game = GAMES_CATALOG.find(g => g.key === gameKey) || { key: gameKey, title: 'Couple Game' };

    if (!this.state.partner.name || this.state.partner.name === 'Waiting for Partner...' || this.state.room?.status === 'waiting') {
      alert('Your partner has not joined this private space yet! Share your invite link so they can join and play with you.');
      this.switchTab('profile');
      return;
    }

    sounds.playPop();

    if (!this.partnerOnline) {

      const modal = document.getElementById('modal-partner-offline');
      const partnerNameEl = document.getElementById('offline-partner-name');
      const subtitleEl = document.getElementById('offline-partner-msg');
      if (partnerNameEl) partnerNameEl.textContent = this.state.partner.name || 'Your partner';
      if (subtitleEl) {
        subtitleEl.textContent = '';
        const strongEl = document.createElement('strong');
        strongEl.textContent = this.state.partner.name || 'Your partner';
        subtitleEl.appendChild(strongEl);
        subtitleEl.appendChild(document.createTextNode(' is not online right now. You can send an invitation whisper in chat to notify them, or practice solo while you wait!'));
      }

      const whisperBtn = document.getElementById('btn-offline-send-whisper');
      const soloBtn = document.getElementById('btn-offline-solo-practice');
      const dismissBtn = document.getElementById('btn-offline-dismiss');
      const closeBtn = document.getElementById('btn-close-offline-modal');

      if (whisperBtn) {
        whisperBtn.onclick = () => {
          modal.classList.remove('active');
          const inviteText = `Hey love! I'd love to play "${game.title}" with you when you come online!`;
          this.sendChatMessage(this.state.user.name, inviteText);
          this.switchTab('chat');
        };
      }

      if (soloBtn) {
        soloBtn.onclick = () => {
          modal.classList.remove('active');
          this.gameManager.startSolo(gameKey);
        };
      }

      const closeAction = () => modal.classList.remove('active');
      if (dismissBtn) dismissBtn.onclick = closeAction;
      if (closeBtn) closeBtn.onclick = closeAction;

      if (modal) modal.classList.add('active');
      return;
    }

    const inviteId = 'ginv_' + Date.now();
    this.pendingGameInvite = { inviteId, gameKey, gameTitle: game.title };

    if (this.ws && this.wsConnected) {
      this.ws.send(JSON.stringify({
        type: 'GAME_INVITE_SEND',
        inviteId,
        gameKey,
        gameTitle: game.title
      }));
    }

    const waitingModal = document.getElementById('modal-game-waiting');
    const waitingTitle = document.getElementById('waiting-game-title');
    const waitingPartner = document.getElementById('waiting-partner-name');
    if (waitingTitle) waitingTitle.textContent = game.title;
    if (waitingPartner) waitingPartner.textContent = this.state.partner.name || 'Partner';

    const cancelBtn = document.getElementById('btn-cancel-game-invite');
    const cancelX = document.getElementById('btn-cancel-game-invite-x');
    const doCancel = () => {
      if (this.ws && this.wsConnected && this.pendingGameInvite) {
        this.ws.send(JSON.stringify({
          type: 'GAME_INVITE_CANCEL',
          inviteId: this.pendingGameInvite.inviteId
        }));
      }
      this.pendingGameInvite = null;
      if (waitingModal) waitingModal.classList.remove('active');
    };

    if (cancelBtn) cancelBtn.onclick = doCancel;
    if (cancelX) cancelX.onclick = doCancel;

    if (waitingModal) waitingModal.classList.add('active');
  }

  acceptGameChallenge(challengeData) {
    const modal = document.getElementById('modal-game-incoming-challenge');
    if (modal) modal.classList.remove('active');

    if (this.ws && this.wsConnected) {
      this.ws.send(JSON.stringify({
        type: 'GAME_INVITE_ACCEPT',
        inviteId: challengeData.inviteId,
        gameKey: challengeData.gameKey,
        gameTitle: challengeData.gameTitle
      }));
    }
  }

  declineGameChallenge(challengeData) {
    const modal = document.getElementById('modal-game-incoming-challenge');
    if (modal) modal.classList.remove('active');

    if (this.ws && this.wsConnected) {
      this.ws.send(JSON.stringify({
        type: 'GAME_INVITE_DECLINE',
        inviteId: challengeData.inviteId
      }));
    }
  }

  sendGameRealtimeAction(action, data = {}) {
    if (this.ws && this.wsConnected) {
      this.ws.send(JSON.stringify({
        type: 'GAME_REALTIME_ACTION',
        gameKey: this.gameManager.activeGame,
        sessionId: this.gameManager.syncSessionId,
        action,
        data
      }));
    }
  }

  async loadMessagesHistory() {
    if (!this.state.room || !this.state.room.sessionToken) return;
    const room = this.state.room;
    const lastKnown = Math.max(0, ...(this.state.chatMessages || []).map(m => m.sequenceNo || 0));

    try {
      const res = await fetch(`/api/rooms/${this.state.room.roomId}/messages?limit=50`, {
        headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (this.state.room !== room) return;

        let page = data.messages;
        while (lastKnown > 0 && page?.length === 50 && page[0].sequenceNo > lastKnown + 1) {
          const older = await fetch(`/api/rooms/${room.roomId}/messages?limit=50&beforeSeq=${page[0].sequenceNo}`, { headers: { Authorization: `Bearer ${room.sessionToken}` } });
          if (!older.ok) throw new Error('Unable to recover missed messages');
          page = (await older.json()).messages;
          if (!page?.length) break;
          data.messages = [...page, ...data.messages];
        }
        if (this.state.room !== room) return;
        if (data.messages) {
          const myParticipantId = this.state.room.participantId;
          const localMessages = this.state.chatMessages || [];
          const history = data.messages.map(m => {
            const isMe = myParticipantId ? (m.senderId === myParticipantId) : (m.senderName === this.state.user.name);
            const d = new Date(m.createdAt);
            const time = `${d.getHours() % 12 || 12}:${d.getMinutes() < 10 ? '0' : ''}${d.getMinutes()}`;
            return {
              id: m.id,
              clientMessageId: m.clientMessageId,
              sequenceNo: m.sequenceNo,
              sender: m.senderName,
              isMe,
              text: m.body,
              time,
              pending: false,
              failed: false
            };
          });

          const ids = new Set(history.map(m => m.id));
          const clientIds = new Set(history.filter(m => m.isMe).map(m => m.clientMessageId));
          this.state.chatMessages = [...history, ...localMessages.filter(m =>
            !ids.has(m.id) && !(m.isMe && clientIds.has(m.clientMessageId)) &&
            (m.pending || m.failed || m.sequenceNo > (history.at(-1)?.sequenceNo || 0)))];
          for (const message of history) {
            if (!message.isMe && !localMessages.some(m => m.id === message.id)) {
              this.addNotification({ type: 'chat', eventId: message.id, title: `Whisper from ${message.sender || 'Partner'}`,
                body: this.parseVoiceNote(message.text) ? 'Sent you a voice note' : message.text, actionType: 'open_chat' });
            }
          }
          this.sortChatMessages();
          this.saveState();
          this.renderChatMessages();
        }
      } else {
        throw new Error('Failed to load message history from server');
      }
    } catch (e) {
      console.warn('Failed to load message history', e);
      const list = document.getElementById('chat-messages-list');
      if (list && (!this.state.chatMessages || this.state.chatMessages.length === 0)) {
        list.innerHTML = `
          <div class="text-center" style="padding: 30px 16px;">
            <p style="color: var(--accent-coral); font-size: 13px; margin-bottom: 8px;">Couldn't load chat history.</p>
            <button type="button" class="btn btn-outline btn-xs" id="btn-retry-chat-history">Retry</button>
          </div>
        `;
        document.getElementById('btn-retry-chat-history')?.addEventListener('click', () => this.loadMessagesHistory());
      }
    }
  }

  sendChatMessage(sender, text) {
    if (!this.state.room || !this.state.room.sessionToken) {
      alert('Please create or join a room first!');
      return;
    }

    if (typeof text !== 'string' || !text.trim()) return;
    text = text.trim();
    if (text.length > (this.parseVoiceNote(text) ? 2000000 : 5000)) {
      alert('Message is too long. Text messages allow up to 5000 characters.');
      return;
    }
    const d = new Date();
    const time = `${d.getHours() % 12 || 12}:${d.getMinutes() < 10 ? '0' : ''}${d.getMinutes()}`;
    const clientMessageId = 'cmsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

    const optimisticMsg = {
      id: 'pending_' + Date.now(),
      clientMessageId,
      sender,
      isMe: true,
      text,
      time,
      pending: true,
      failed: false,
      errorReason: null
    };

    this.state.chatMessages.push(optimisticMsg);
    this.renderChatMessages();

    if (!this.pendingMsgTimers) this.pendingMsgTimers = new Map();
    const timer = setTimeout(() => {
      const target = this.state.chatMessages.find(x => x.clientMessageId === clientMessageId);
      if (target && target.pending) {
        target.pending = false;
        target.failed = true;
        target.errorReason = 'Delivery timed out';
        this.renderChatMessages();
      }
    }, 12000);
    this.pendingMsgTimers.set(clientMessageId, timer);

    if (this.ws && this.wsConnected && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'CHAT',
        text,
        clientMessageId
      }));
    } else {

      fetch(`/api/rooms/${this.state.room.roomId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.state.room.sessionToken}`
        },
        body: JSON.stringify({ text, clientMessageId })
      }).then(async r => {
        if (!r.ok) {
          const errData = await r.json().catch(() => ({}));
          throw new Error(errData.message || 'Server rejected message');
        }
        return r.json();
      }).then(saved => {
        this.acknowledgeMessage(clientMessageId, saved.sequenceNo, saved.id);
      }).catch(err => {
        console.warn('REST message fallback failed', err);
        this.failChatMessage(clientMessageId, err.message);
      });
    }
  }

  retryChatMessage(clientMessageId) {
    const msg = this.state.chatMessages.find(m => m.clientMessageId === clientMessageId);
    if (!msg) return;

    msg.pending = true;
    msg.failed = false;
    msg.errorReason = null;
    this.renderChatMessages();

    if (!this.pendingMsgTimers) this.pendingMsgTimers = new Map();
    if (this.pendingMsgTimers.has(clientMessageId)) {
      clearTimeout(this.pendingMsgTimers.get(clientMessageId));
    }
    const timer = setTimeout(() => {
      const target = this.state.chatMessages.find(x => x.clientMessageId === clientMessageId);
      if (target && target.pending) {
        target.pending = false;
        target.failed = true;
        target.errorReason = 'Delivery timed out';
        this.renderChatMessages();
      }
    }, 12000);
    this.pendingMsgTimers.set(clientMessageId, timer);

    if (this.ws && this.wsConnected && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'CHAT',
        text: msg.text,
        clientMessageId
      }));
    } else {
      fetch(`/api/rooms/${this.state.room.roomId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.state.room.sessionToken}`
        },
        body: JSON.stringify({ text: msg.text, clientMessageId })
      }).then(async r => {
        if (!r.ok) {
          const errData = await r.json().catch(() => ({}));
          throw new Error(errData.message || 'Server rejected message');
        }
        return r.json();
      }).then(saved => {
        this.acknowledgeMessage(clientMessageId, saved.sequenceNo, saved.id);
      }).catch(err => {
        this.failChatMessage(clientMessageId, err.message);
      });
    }
  }

  failChatMessage(clientMessageId, reason = 'Failed to send') {
    if (this.pendingMsgTimers?.has(clientMessageId)) {
      clearTimeout(this.pendingMsgTimers.get(clientMessageId));
      this.pendingMsgTimers.delete(clientMessageId);
    }
    const msg = this.state.chatMessages.find(m => m.clientMessageId === clientMessageId);
    if (msg) {
      msg.pending = false;
      msg.failed = true;
      msg.errorReason = reason;
      this.renderChatMessages();
    }
  }

  sortChatMessages() {
    this.state.chatMessages.sort((a, b) => (a.sequenceNo || Infinity) - (b.sequenceNo || Infinity));
  }

  acknowledgeMessage(clientMessageId, sequenceNo, messageId) {
    if (this.pendingMsgTimers?.has(clientMessageId)) {
      clearTimeout(this.pendingMsgTimers.get(clientMessageId));
      this.pendingMsgTimers.delete(clientMessageId);
    }
    const msg = this.state.chatMessages.find(m => m.clientMessageId === clientMessageId);
    if (msg) {
      msg.pending = false;
      msg.failed = false;
      msg.sequenceNo = sequenceNo;
      msg.id = messageId;
      this.sortChatMessages();
      this.saveState();
      this.renderChatMessages();
    }
  }

  receiveChatMessage(serverMsg) {

    const existing = this.state.chatMessages.find(m =>
      (m.isMe && serverMsg.senderId === this.state.room?.participantId && m.clientMessageId === serverMsg.clientMessageId) || m.id === serverMsg.id
    );

    if (existing) {
      existing.pending = false;
      existing.failed = false;
      existing.id = serverMsg.id;
      existing.sequenceNo = serverMsg.sequenceNo;
      this.sortChatMessages();
      this.saveState();
      this.renderChatMessages();
      return;
    }

    const myParticipantId = this.state.room?.participantId;
    const isMe = myParticipantId ? (serverMsg.senderId === myParticipantId) : (serverMsg.senderName === this.state.user.name);
    const d = new Date(serverMsg.createdAt);
    const time = `${d.getHours() % 12 || 12}:${d.getMinutes() < 10 ? '0' : ''}${d.getMinutes()}`;

    const newMsg = {
      id: serverMsg.id,
      clientMessageId: serverMsg.clientMessageId,
      sequenceNo: serverMsg.sequenceNo,
      sender: serverMsg.senderName,
      isMe,
      text: serverMsg.body,
      time,
      pending: false
    };

    this.state.chatMessages.push(newMsg);
    this.sortChatMessages();
    this.saveState();
    this.renderChatMessages();

    if (this.callManager) {
      this.callManager.renderInGameMessages();
      if (!isMe) {
        this.callManager.handleIncomingWhisperWhileGaming(serverMsg);
      }
    }

    if (!isMe) {
      sounds.playChime();
      const voice = this.parseVoiceNote(serverMsg.body);
      const displayBody = voice ? `Voice note (${this.formatDuration(voice.duration || 0)})` : serverMsg.body;
      this.addNotification({
        type: 'chat',
        title: `Whisper from ${serverMsg.senderName || 'Partner'}`,
        eventId: serverMsg.id,
        body: displayBody,
        actionType: 'open_chat',
        actionData: null
      });

      const chatView = document.getElementById('view-chat');
      const isChatVisible = chatView && chatView.style.display !== 'none';
      if (!isChatVisible) {
        this.showToastNotification({
          icon: voice ? `<svg viewBox="0 0 24 24" fill="currentColor" style="width:20px;height:20px;color:var(--accent-warm);"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg>` : ICONS.envelope,
          title: `Whisper from ${serverMsg.senderName || 'Partner'}`,
          body: displayBody,
          actionText: `Reply ${ICONS.chat}`,
          onAction: () => {
            this.switchTab('chat');
            const input = document.getElementById('chat-input-text');
            if (input) input.focus();
          }
        });
      }
    }
  }

  parseVoiceNote(text) {
    if (typeof text !== 'string') return null;
    if (text.startsWith('{"type":"voice_note"') || text.startsWith('{"audio"') || text.includes('"type":"voice_note"')) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && (parsed.type === 'voice_note' || parsed.audio)) {
          return parsed;
        }
      } catch {}
    }
    return null;
  }

  formatDuration(sec) {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  generateWaveformBars(count = 22) {
    const heights = [35, 65, 90, 50, 75, 100, 40, 70, 95, 80, 55, 85, 60, 90, 45, 75, 60, 85, 45, 70, 35, 55];
    let html = '';
    for (let i = 0; i < count; i++) {
      const h = heights[i % heights.length];
      html += `<span class="v-bar" style="height: ${h}%;"></span>`;
    }
    return html;
  }

  bindVoiceNotePlayers(container) {
    if (!container) return;
    const bubbles = container.querySelectorAll('.voice-note-bubble');
    bubbles.forEach(bubble => {
      const playBtn = bubble.querySelector('.voice-play-toggle');
      const playIcon = bubble.querySelector('.voice-icon-play');
      const pauseIcon = bubble.querySelector('.voice-icon-pause');
      const timeDisplay = bubble.querySelector('.voice-time-display');
      const speedBtn = bubble.querySelector('.voice-speed-pill');
      const waveformWrap = bubble.querySelector('.voice-waveform-preview');
      const bars = bubble.querySelectorAll('.v-bar');
      const audioSrc = playBtn ? playBtn.getAttribute('data-audio-src') : null;

      if (!playBtn || !audioSrc) return;

      const speedRates = [1, 1.5, 2];
      let speedIdx = 0;

      if (speedBtn) {
        speedBtn.onclick = (e) => {
          e.stopPropagation();
          speedIdx = (speedIdx + 1) % speedRates.length;
          const rate = speedRates[speedIdx];
          speedBtn.textContent = `${rate}x`;
          if (this.currentVoicePlayer && this.currentVoicePlayer.bubble === bubble && this.currentVoicePlayer.audio) {
            this.currentVoicePlayer.audio.playbackRate = rate;
          }
        };
      }

      if (waveformWrap) {
        waveformWrap.onclick = (e) => {
          e.stopPropagation();
          if (this.currentVoicePlayer && this.currentVoicePlayer.bubble === bubble && this.currentVoicePlayer.audio) {
            const rect = waveformWrap.getBoundingClientRect();
            const clickPos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            if (!isNaN(this.currentVoicePlayer.audio.duration)) {
              this.currentVoicePlayer.audio.currentTime = clickPos * this.currentVoicePlayer.audio.duration;
            }
          }
        };
      }

      playBtn.onclick = (e) => {
        e.stopPropagation();

        if (this.currentVoicePlayer && this.currentVoicePlayer.bubble === bubble) {
          if (this.currentVoicePlayer.isPlaying) {
            this.currentVoicePlayer.audio.pause();
            this.currentVoicePlayer.isPlaying = false;
            if (playIcon) playIcon.style.display = 'block';
            if (pauseIcon) pauseIcon.style.display = 'none';
          } else {
            this.currentVoicePlayer.audio.play().catch(console.warn);
            this.currentVoicePlayer.isPlaying = true;
            if (playIcon) playIcon.style.display = 'none';
            if (pauseIcon) pauseIcon.style.display = 'block';
          }
          return;
        }

        if (this.currentVoicePlayer) {
          try {
            this.currentVoicePlayer.audio.pause();
            if (this.currentVoicePlayer.onReset) this.currentVoicePlayer.onReset();
          } catch {}
          this.currentVoicePlayer = null;
        }

        const audio = new Audio(audioSrc);
        const rate = speedRates[speedIdx] || 1;
        audio.playbackRate = rate;

        const onReset = () => {
          if (playIcon) playIcon.style.display = 'block';
          if (pauseIcon) pauseIcon.style.display = 'none';
          bars.forEach(b => b.classList.remove('played'));
          if (timeDisplay && !isNaN(audio.duration) && audio.duration > 0) {
            timeDisplay.textContent = this.formatDuration(audio.duration);
          }
        };

        audio.addEventListener('timeupdate', () => {
          if (!audio.duration || isNaN(audio.duration)) return;
          const progress = audio.currentTime / audio.duration;
          const barCount = bars.length;
          bars.forEach((b, idx) => {
            if (idx / barCount <= progress) {
              b.classList.add('played');
            } else {
              b.classList.remove('played');
            }
          });
          if (timeDisplay) {
            timeDisplay.textContent = this.formatDuration(audio.currentTime);
          }
        });

        audio.addEventListener('ended', () => {
          if (this.currentVoicePlayer && this.currentVoicePlayer.bubble === bubble) {
            this.currentVoicePlayer.isPlaying = false;
          }
          onReset();
        });

        audio.addEventListener('error', (err) => {
          console.warn('Voice note playback error:', err);
          onReset();
        });

        audio.play().then(() => {
          if (playIcon) playIcon.style.display = 'none';
          if (pauseIcon) pauseIcon.style.display = 'block';
          this.currentVoicePlayer = {
            bubble,
            audio,
            isPlaying: true,
            onReset
          };
        }).catch(err => {
          console.warn('Voice note play error:', err);
          onReset();
        });
      };
    });
  }

  renderChatMessages() {
    const list = document.getElementById('chat-messages-list');
    if (!list) return;

    if (this.state.chatMessages.length === 0) {
      list.innerHTML = `
        <div class="text-center" style="padding: 40px 16px; opacity: 0.7;">
          <div style="margin-bottom: 8px;">${ICONS.envelope}</div>
          <h4 style="font-size: 15px; color: #fff; margin-bottom: 4px;">Two-Person Private Chat</h4>
          <p class="small text-muted">Messages here sync directly between you and your partner in real time.</p>
        </div>
      `;
      return;
    }

    list.innerHTML = this.state.chatMessages.map(m => {
      const voice = this.parseVoiceNote(m.text);
      const safeMsgId = this.escapeHtml(m.id || m.clientMessageId);
      return `
        <div class="chat-bubble ${m.isMe ? 'outgoing' : 'incoming'} ${voice ? 'voice-bubble-wrap' : ''}">
          ${!m.isMe ? `<div style="font-size: 11px; font-weight: 600; color: var(--accent-peach); margin-bottom: 2px;">${this.escapeHtml(m.sender)}</div>` : ''}
          ${voice ? `
            <div class="voice-note-bubble" data-msg-id="${safeMsgId}">
              <div class="voice-player-main">
                <button type="button" class="voice-play-toggle" data-audio-src="${this.escapeHtml(voice.audio)}" aria-label="Play Voice Note">
                  <svg class="voice-icon-play" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  <svg class="voice-icon-pause" style="display: none;" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                </button>
                <div class="voice-scrub-container">
                  <div class="voice-waveform-preview">
                    ${this.generateWaveformBars(22)}
                  </div>
                  <div class="voice-meta-row">
                    <span class="voice-time-display">${this.formatDuration(voice.duration || 0)}</span>
                    <button type="button" class="voice-speed-pill" title="Playback Speed">1x</button>
                  </div>
                </div>
              </div>
            </div>
          ` : `
            <div class="msg-text">${this.escapeHtml(m.text)}</div>
          `}
          <div class="msg-footer">
            <span>${this.escapeHtml(m.time)}</span>
            ${m.isMe ? (
              m.failed ? `<span class="chat-msg-failed-status" style="color: #ff6b8b; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;" aria-label="Message not sent. Click to retry.">Not sent · <button type="button" class="btn-chat-msg-retry" data-client-id="${this.escapeHtml(m.clientMessageId)}" style="background: none; border: none; color: #ff85a1; text-decoration: underline; cursor: pointer; padding: 0; font-size: 11px;">Retry</button></span>` :
              m.pending ? ICONS.clock :
              `<span class="msg-status" title="Accepted and saved by server; recipient delivery and read status are not tracked">Sent</span><svg class="msg-ticks" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18 7l-1.41-1.41-6.34 6.34 1.41 1.41L18 7zm4.24-1.41L11.66 16.17 7.41 11.93l-1.41 1.41 5.66 5.66 12-12-1.42-1.41zM.41 13.41L6.07 19.07l1.41-1.41L1.83 12 .41 13.41z"/>
              </svg>`
            ) : ''}
          </div>
        </div>
      `;
    }).join('');

    list.querySelectorAll('.btn-chat-msg-retry').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = btn.dataset.clientId;
        this.retryChatMessage(cid);
      });
    });

    this.bindVoiceNotePlayers(list);
    list.scrollTop = list.scrollHeight;
  }

  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    const s = String(str);
    return s.replace(/[&<>'"]/g,
      tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }

  initVoiceRecorder() {
    const micBtn = document.getElementById('btn-chat-mic');
    const normalBar = document.getElementById('chat-composer-normal');
    const recBar = document.getElementById('chat-voice-recorder');
    const timerEl = document.getElementById('voice-rec-timer');
    const cancelBtn = document.getElementById('btn-voice-cancel');
    const sendRecBtn = document.getElementById('btn-voice-send');

    if (!micBtn || !normalBar || !recBar) return;

    let mediaRecorder = null;
    let audioStream = null;
    let audioChunks = [];
    let recStartTime = 0;
    let recTimerInterval = null;
    let isCancelled = false;
    let recordedVoicePayload = null;
    let previewAudio = null;

    const stopStream = () => {
      if (audioStream) {
        try {
          audioStream.getTracks().forEach(track => track.stop());
        } catch {}
        audioStream = null;
      }
    };

    const resetUI = () => {
      if (recTimerInterval) {
        clearInterval(recTimerInterval);
        recTimerInterval = null;
      }
      stopStream();
      mediaRecorder = null;
      recordedVoicePayload = null;
      if (previewAudio) { previewAudio.pause(); previewAudio.remove(); previewAudio = null; }
      audioChunks = [];
      if (timerEl) timerEl.textContent = '0:00';
      recBar.style.display = 'none';
      normalBar.style.display = 'flex';
    };

    micBtn.addEventListener('click', async () => {
      if (!this.state.room || !this.state.room.sessionToken) {
        alert('Please create or join a room first!');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Audio recording is not supported in this browser environment.');
        return;
      }

      try {
        isCancelled = false;
        recordedVoicePayload = null;
        sendRecBtn?.setAttribute('aria-label', 'Stop and preview voice note');
        if (sendRecBtn) sendRecBtn.title = 'Stop and preview voice note';
        audioChunks = [];
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });

        let mimeType = 'audio/webm;codecs=opus';
        if (typeof MediaRecorder !== 'undefined') {
          if (!MediaRecorder.isTypeSupported(mimeType)) {
            mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' :
                       MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' :
                       MediaRecorder.isTypeSupported('audio/ogg') ? 'audio/ogg' : '';
          }
        }

        const options = mimeType ? { mimeType } : {};
        mediaRecorder = new MediaRecorder(audioStream, options);

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunks.push(e.data);
          }
        };

        mediaRecorder.onstop = () => {
          const durationSec = Math.min(180, Math.max(1, (Date.now() - recStartTime) / 1000));
          clearInterval(recTimerInterval);
          stopStream();
          if (isCancelled || audioChunks.length === 0) {
            resetUI();
            return;
          }

          const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64Audio = reader.result;
            if (isCancelled) { resetUI(); return; }
            recordedVoicePayload = JSON.stringify({
              type: 'voice_note',
              audio: base64Audio,
              duration: Math.round(durationSec)
            });
            previewAudio = document.createElement('audio');
            previewAudio.controls = true;
            previewAudio.src = base64Audio;
            previewAudio.setAttribute('aria-label', 'Voice note preview');
            previewAudio.style.maxWidth = '180px';
            recBar.appendChild(previewAudio);
            sendRecBtn?.setAttribute('aria-label', 'Send voice note');
            if (sendRecBtn) sendRecBtn.title = 'Send voice note';
          };
          reader.readAsDataURL(blob);
        };

        mediaRecorder.start(250);
        recStartTime = Date.now();

        normalBar.style.display = 'none';
        recBar.style.display = 'flex';
        sounds.playPop();

        recTimerInterval = setInterval(() => {
          const elapsed = Math.floor((Date.now() - recStartTime) / 1000);
          const m = Math.floor(elapsed / 60);
          const s = elapsed % 60;
          if (timerEl) {
            timerEl.textContent = `${m}:${s < 10 ? '0' : ''}${s}`;
          }
          if (elapsed >= 180) {
            if (mediaRecorder && mediaRecorder.state === 'recording') {
              mediaRecorder.stop();
            }
          }
        }, 1000);

      } catch (err) {
        console.warn('Microphone access denied or error:', err);
        resetUI();
        alert('Microphone access was denied or is not available. Please allow microphone permission to send voice notes.');
      }
    });

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        isCancelled = true;
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          mediaRecorder.stop();
        } else {
          resetUI();
        }
      });
    }

    if (sendRecBtn) {
      sendRecBtn.addEventListener('click', () => {
        isCancelled = false;
        if (recordedVoicePayload) {
          this.sendChatMessage(this.state.user.name, recordedVoicePayload);
          resetUI();
        } else if (mediaRecorder && mediaRecorder.state === 'recording') {
          mediaRecorder.stop();
        }
      });
    }
  }

  initHeroAvatarCycling() {
    const leftEl = document.getElementById('hero-showcase-user-avatar');
    const rightEl = document.getElementById('hero-showcase-partner-avatar');
    const heartEl = document.getElementById('hero-showcase-heart');
    const labelEl = document.getElementById('hero-couple-pair-label');
    const container = document.getElementById('hero-showcase-avatar-pair');

    if (!leftEl || !rightEl) return;

    const BLUE_AVATAR = {
      src: './assets/characters/pairing_user_avatar.png',
      border: '3px solid var(--accent-warm)',
      boxShadow: '0 0 20px rgba(255, 143, 31, 0.45)'
    };

    const RED_AVATAR = {
      src: './assets/characters/pairing_partner_avatar.png',
      border: '3px solid var(--accent-coral)',
      boxShadow: '0 0 20px rgba(255, 88, 88, 0.45)'
    };

    const CUTE_RAINBOW_SVG = `<svg viewBox="0 0 22 14" fill="none" style="width: 15px; height: 11px; display: inline-block; vertical-align: middle;"><path d="M2 12C2 6.5 6.5 2 12 2C17.5 2 22 6.5 22 12" stroke="#ff5c8a" stroke-width="1.8" stroke-linecap="round"/><path d="M5 12C5 8.1 8.1 5 12 5C15.9 5 19 8.1 19 12" stroke="#ffb703" stroke-width="1.8" stroke-linecap="round"/><path d="M8 12C8 9.8 9.8 8 12 8C14.2 8 16 9.8 16 12" stroke="#06d6a0" stroke-width="1.8" stroke-linecap="round"/></svg>`;

    const COMBOS = [
      { left: BLUE_AVATAR, right: RED_AVATAR, label: 'For Every Love Story' },
      { left: BLUE_AVATAR, right: BLUE_AVATAR, label: 'Every Couple Welcome' },
      { left: RED_AVATAR, right: RED_AVATAR, label: 'Every Couple Welcome' },
      { left: RED_AVATAR, right: BLUE_AVATAR, label: 'For Every Love Story' }
    ];

    let comboIndex = 0;

    const applyCombo = (index, animate = true) => {
      const combo = COMBOS[index % COMBOS.length];

      if (animate) {
        leftEl.style.opacity = '0.35';
        leftEl.style.transform = 'scale(0.88) rotate(-3deg)';
        rightEl.style.opacity = '0.35';
        rightEl.style.transform = 'scale(0.88) rotate(3deg)';

        if (heartEl) {
          heartEl.style.transform = 'scale(1.35)';
        }

        setTimeout(() => {
          leftEl.src = combo.left.src;
          leftEl.style.border = combo.left.border;
          leftEl.style.boxShadow = combo.left.boxShadow;

          rightEl.src = combo.right.src;
          rightEl.style.border = combo.right.border;
          rightEl.style.boxShadow = combo.right.boxShadow;

          leftEl.style.opacity = '1';
          leftEl.style.transform = 'scale(1) rotate(0deg)';
          rightEl.style.opacity = '1';
          rightEl.style.transform = 'scale(1) rotate(0deg)';

          if (labelEl) {
            labelEl.innerHTML = `${CUTE_RAINBOW_SVG} <span>${combo.label}</span>`;
          }

          if (heartEl) {
            setTimeout(() => {
              heartEl.style.transform = 'scale(1)';
            }, 180);
          }
        }, 150);
      } else {
        leftEl.src = combo.left.src;
        leftEl.style.border = combo.left.border;
        leftEl.style.boxShadow = combo.left.boxShadow;

        rightEl.src = combo.right.src;
        rightEl.style.border = combo.right.border;
        rightEl.style.boxShadow = combo.right.boxShadow;
      }
    };

    if (this.heroAvatarCycleInterval) clearInterval(this.heroAvatarCycleInterval);
    this.heroAvatarCycleInterval = setInterval(() => {

      const heroView = document.getElementById('view-hero');
      if (heroView && heroView.style.display === 'none') return;

      comboIndex = (comboIndex + 1) % COMBOS.length;
      applyCombo(comboIndex, true);
    }, 2000);

    if (container) {
      container.addEventListener('click', () => {
        sounds.playPop();
        comboIndex = (comboIndex + 1) % COMBOS.length;
        applyCombo(comboIndex, true);
      });
    }
  }

  initUI() {
    this.updateHeaderAndProfile();

    const heroCreateBtn = document.getElementById('btn-hero-create-room');
    if (heroCreateBtn) {
      heroCreateBtn.addEventListener('click', async () => {
        sounds.playPop();
        const hostNameInput = document.getElementById('hero-host-name-input');
        const stageSelect = document.getElementById('hero-stage-select');
        const partnerNameInput = document.getElementById('hero-partner-name-input');
        const avatarInput = document.getElementById('hero-selected-avatar-input');

        const hostName = hostNameInput ? hostNameInput.value.trim() : '';
        if (!hostName) {
          alert('Please enter your name to create your private couple space!');
          if (hostNameInput) hostNameInput.focus();
          return;
        }
        const partnerName = partnerNameInput ? partnerNameInput.value.trim() : '';
        if (!partnerName) {
          alert("Please enter your better half's name so we can personalize their invitation!");
          if (partnerNameInput) partnerNameInput.focus();
          return;
        }
        const stage = stageSelect ? stageSelect.value : 'In a Relationship';
        const avatar = avatarInput ? avatarInput.value : (this.state.user?.avatar || AVATAR_OPTIONS[0].file);

        heroCreateBtn.disabled = true;
        heroCreateBtn.textContent = 'Creating Space...';
        const wakeTimer = setTimeout(() => {
          if (heroCreateBtn && heroCreateBtn.disabled) {
            heroCreateBtn.textContent = 'Connecting to server, please wait...';
          }
        }, 2500);

        try {
          const success = await this.createHostRoom(hostName, stage, partnerName, avatar);
          clearTimeout(wakeTimer);
          heroCreateBtn.disabled = false;
          heroCreateBtn.textContent = 'Create space and get invite link';

          if (success) {
            sounds.playChime();
            this.fireConfetti();
            this.showHeroShareScreen();
          }
        } catch (e) {
          clearTimeout(wakeTimer);
          heroCreateBtn.disabled = false;
          heroCreateBtn.textContent = 'Create space and get invite link';
        }
      });
    }

    const tabCreate = document.getElementById('tab-hero-create');
    const tabJoin = document.getElementById('tab-hero-join');
    const paneCreate = document.getElementById('hero-pane-create');
    const paneJoin = document.getElementById('hero-pane-join');

    if (tabCreate && tabJoin && paneCreate && paneJoin) {
      tabCreate.addEventListener('click', () => {
        sounds.playPop();
        tabCreate.classList.add('active');
        tabCreate.setAttribute('aria-selected', 'true');
        tabCreate.style.background = '';
        tabCreate.style.color = '';
        tabJoin.classList.remove('active');
        tabJoin.setAttribute('aria-selected', 'false');
        tabJoin.style.background = '';
        tabJoin.style.color = '';
        paneCreate.style.display = 'block';
        paneJoin.style.display = 'none';
      });

      tabJoin.addEventListener('click', () => {
        sounds.playPop();
        tabJoin.classList.add('active');
        tabJoin.setAttribute('aria-selected', 'true');
        tabJoin.style.background = '';
        tabJoin.style.color = '';
        tabCreate.classList.remove('active');
        tabCreate.setAttribute('aria-selected', 'false');
        tabCreate.style.background = '';
        tabCreate.style.color = '';
        paneJoin.style.display = 'block';
        paneCreate.style.display = 'none';
      });
    }

    const heroJoinTokenInput = document.getElementById('hero-join-token-input');
    const heroJoinNameInput = document.getElementById('hero-join-name-input');
    if (heroJoinTokenInput && heroJoinNameInput) {
      const handleTokenLookup = async () => {
        let raw = heroJoinTokenInput.value.trim();
        if (!raw) return;
        if (raw.includes('invite=')) {
          const match = raw.match(/invite=([^&]+)/);
          if (match) raw = decodeURIComponent(match[1]);
        }
        if (raw.length >= 10) {
          try {
            const previewRes = await fetch(`/api/invites/preview?token=${encodeURIComponent(raw)}`);
            if (previewRes.ok) {
              const previewData = await previewRes.json();
              if (previewData.valid && previewData.betterHalfName && !heroJoinNameInput.value.trim()) {
                heroJoinNameInput.value = previewData.betterHalfName;
              }
            }
          } catch (e) {}
        }
      };
      heroJoinTokenInput.addEventListener('input', handleTokenLookup);
      heroJoinTokenInput.addEventListener('paste', () => setTimeout(handleTokenLookup, 50));
    }

    const heroJoinSubmitBtn = document.getElementById('btn-hero-join-submit');
    if (heroJoinSubmitBtn) {
      heroJoinSubmitBtn.addEventListener('click', async () => {
        sounds.playPop();
        const tokenInput = document.getElementById('hero-join-token-input');
        const nameInput = document.getElementById('hero-join-name-input');
        let tokenRaw = tokenInput ? tokenInput.value.trim() : '';
        const displayName = nameInput ? nameInput.value.trim() : '';

        if (!tokenRaw) {
          alert('Please enter an invitation link or token to join!');
          if (tokenInput) tokenInput.focus();
          return;
        }

        if (!displayName) {
          alert('Please enter your display name!');
          if (nameInput) nameInput.focus();
          return;
        }

        let inviteToken = tokenRaw;
        if (tokenRaw.includes('invite=')) {
          const match = tokenRaw.match(/invite=([^&]+)/);
          if (match) inviteToken = decodeURIComponent(match[1]);
        }

        heroJoinSubmitBtn.disabled = true;
        heroJoinSubmitBtn.textContent = 'Verifying & Joining...';

        try {
          const res = await fetch('/api/invites/claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ inviteToken, displayName })
          });

          const data = await res.json();
          heroJoinSubmitBtn.disabled = false;
          heroJoinSubmitBtn.textContent = 'Verify & Enter Couple Space';

          if (!res.ok) {
            alert(data.error || 'Unable to join couple space with this invite.');
            return;
          }

          this.state.user.name = displayName;
          this.state.partner.name = data.hostDisplayName || 'Partner';
          this.state.room = {
            roomId: data.roomId,
            sessionToken: data.sessionToken,
            participantId: data.participantId,
            role: 'guest',
            status: 'active'
          };
          this.saveState();
          this.connectWebSocket();
          this.loadMessagesHistory();
          this.loadMomentsHistory();

          sounds.playChime();
          this.fireConfetti();
          this.switchTab('home');
        } catch (err) {
          heroJoinSubmitBtn.disabled = false;
          heroJoinSubmitBtn.textContent = 'Verify & Enter Couple Space';
          console.error('Join error', err);
          alert('Network connection error while joining couple space.');
        }
      });
    }

    const authModal = document.getElementById('auth-required-modal');
    const btnAuthCreate = document.getElementById('btn-auth-create-space');
    const btnAuthJoin = document.getElementById('btn-auth-join-space');
    const btnAuthClose = document.getElementById('btn-close-auth-modal');

    if (btnAuthCreate) {
      btnAuthCreate.addEventListener('click', () => {
        if (authModal) authModal.classList.remove('active');
        this.showHeroCreateScreen();
        if (tabCreate) tabCreate.click();
        const hostInput = document.getElementById('hero-host-name-input');
        if (hostInput) hostInput.focus();
      });
    }

    if (btnAuthJoin) {
      btnAuthJoin.addEventListener('click', () => {
        if (authModal) authModal.classList.remove('active');
        this.showHeroCreateScreen();
        if (tabJoin) tabJoin.click();
        const joinInput = document.getElementById('hero-join-token-input');
        if (joinInput) joinInput.focus();
      });
    }

    if (btnAuthClose) {
      btnAuthClose.addEventListener('click', () => {
        if (authModal) authModal.classList.remove('active');
        this.showHeroCreateScreen();
      });
    }

    const heroCopyBtn = document.getElementById('btn-hero-copy-share-link');
    if (heroCopyBtn) {
      heroCopyBtn.addEventListener('click', () => {
        sounds.playPop();
        const linkInput = document.getElementById('hero-share-link-input');
        const link = (linkInput && linkInput.value) || this.state.room?.inviteLink || window.location.href;
        navigator.clipboard?.writeText(link);
        const originalText = heroCopyBtn.textContent;
        heroCopyBtn.textContent = 'Copied!';
        setTimeout(() => { heroCopyBtn.textContent = originalText; }, 2000);
      });
    }

    const heroExploreBtn = document.getElementById('btn-hero-explore-games');
    if (heroExploreBtn) {
      heroExploreBtn.addEventListener('click', async () => {
        sounds.playPop();
        await this.checkRoomStatus();
        this.switchTab('home');
      });
    }

    const heroFreshBtn = document.getElementById('btn-hero-guest-create-fresh');
    if (heroFreshBtn) {
      heroFreshBtn.addEventListener('click', () => {
        sounds.playPop();
        window.history.replaceState({}, document.title, window.location.pathname);
        this.state.room = null;
        this.saveState();
        this.showHeroCreateScreen();
      });
    }

    const finishBtn = document.getElementById('btn-finish-onboarding');
    if (finishBtn) {
      finishBtn.addEventListener('click', async () => {
        const u = document.getElementById('setup-user-name').value.trim();
        if (!u) {
          alert('Please enter your name!');
          return;
        }
        const r = document.getElementById('setup-relationship-stage').value;
        const p = document.getElementById('setup-partner-name')?.value.trim() || '';
        const avInput = document.getElementById('onboarding-selected-avatar-input');
        const av = avInput ? avInput.value : (this.state.user?.avatar || AVATAR_OPTIONS[0].file);

        this.state.user.name = u;
        this.state.user.avatar = av;
        this.state.relationship = r;
        this.state.betterHalfName = p;
        localStorage.setItem('kulfi_onboarding_done', 'true');
        document.getElementById('onboarding-modal').classList.remove('active');

        await this.createHostRoom(u, r, p, av);
        this.fireConfetti();
        sounds.playChime();
      });
    }

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playPop();
        const tab = btn.dataset.tab;
        this.switchTab(tab);
      });
    });

    const headerLogo = document.getElementById('header-logo');
    if (headerLogo) {
      headerLogo.addEventListener('click', () => {
        sounds.playPop();
        if (!this.isAuthorized()) {
          this.showHeroCreateScreen();
        } else {
          this.switchTab('home');
        }
      });
    }

    const spotlightCard = document.getElementById('spotlight-card');
    if (spotlightCard) {
      spotlightCard.addEventListener('click', () => {
        const gameKey = spotlightCard.dataset.game;
        this.requestGamePlay(gameKey);
      });
    }

    const notifShortcut = document.getElementById('btn-notifications-shortcut');
    if (notifShortcut) {
      notifShortcut.addEventListener('click', () => {
        sounds.playPop();
        this.switchTab('notifications');
      });
    }

    document.querySelectorAll('#view-notifications .filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        sounds.playPop();
        document.querySelectorAll('#view-notifications .filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.currentNotifFilter = chip.dataset.filter || 'all';
        this.renderNotificationsList();
      });
    });

    const clearNotifsBtn = document.getElementById('btn-clear-notifications');
    if (clearNotifsBtn) {
      clearNotifsBtn.addEventListener('click', () => {
        sounds.playPop();
        this.state.notifications = [];
        this.saveState();
        this.updateNotificationBadges();
        this.renderNotificationsList();
      });
    }

    const acceptChallengeBtn = document.getElementById('btn-accept-game-challenge');
    if (acceptChallengeBtn) {
      acceptChallengeBtn.addEventListener('click', () => {
        if (this.incomingGameChallenge) {
          this.acceptGameChallenge(this.incomingGameChallenge);
        }
      });
    }
    const declineChallengeBtn = document.getElementById('btn-decline-game-challenge');
    const declineChallengeX = document.getElementById('btn-decline-game-challenge-x');
    const doDecline = () => {
      if (this.incomingGameChallenge) {
        this.declineGameChallenge(this.incomingGameChallenge);
      }
    };
    if (declineChallengeBtn) declineChallengeBtn.addEventListener('click', doDecline);
    if (declineChallengeX) declineChallengeX.addEventListener('click', doDecline);

    document.querySelectorAll('.category-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        sounds.playPop();
        document.querySelectorAll('.category-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const cat = chip.dataset.category;
        this.renderGamesGrid(cat);
      });
    });

    const soundBtn = document.getElementById('btn-toggle-sound');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        const muted = sounds.toggleMute();
        soundBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
        if (!muted) sounds.playPop();
      });
    }

    const backGameBtn = document.getElementById('btn-back-game-modal');
    if (backGameBtn) {
      backGameBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.rasmalaiGoHome) {
          window.rasmalaiGoHome();
        } else {
          this.gameManager.closeAndGoHome();
        }
      });
    }

    const closeGameBtn = document.getElementById('btn-close-game-modal');
    if (closeGameBtn) {
      closeGameBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (window.rasmalaiGoHome) {
          window.rasmalaiGoHome();
        } else {
          this.gameManager.closeAndGoHome();
        }
      });
    }

    const gameModalEl = document.getElementById('game-modal');
    if (gameModalEl) {
      gameModalEl.addEventListener('click', (e) => {
        if (e.target === gameModalEl) {
          if (window.rasmalaiGoHome) {
            window.rasmalaiGoHome();
          } else {
            this.gameManager.closeAndGoHome();
          }
        }
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const activeGameModal = document.getElementById('game-modal');
        if (activeGameModal && activeGameModal.classList.contains('active')) {
          if (window.rasmalaiGoHome) {
            window.rasmalaiGoHome();
          } else {
            this.gameManager.closeAndGoHome();
          }
          return;
        }

        const dismissibleModalIds = [
          'room-details-modal',
          'daily-prompt-modal',
          'detach-confirm-modal',
          'modal-partner-offline',
          'modal-game-waiting',
          'modal-game-incoming-challenge',
          'modal-incoming-call',
          'auth-required-modal'
        ];
        for (const mid of dismissibleModalIds) {
          const el = document.getElementById(mid);
          if (el && (el.classList.contains('active') || (el.style.display && el.style.display !== 'none'))) {
            const closeBtn = el.querySelector('.modal-close-btn, [id^="btn-close-"], [id^="btn-cancel-"], [id^="btn-decline-"]');
            if (closeBtn) {
              closeBtn.click();
            } else {
              el.classList.remove('active');
              el.style.display = 'none';
            }
            break;
          }
        }
      }
    });

    const closeRoomDetailsBtn = document.getElementById('btn-close-room-details');
    if (closeRoomDetailsBtn) {
      closeRoomDetailsBtn.addEventListener('click', () => {
        document.getElementById('room-details-modal').classList.remove('active');
      });
    }

    const openRoomModalBtn = document.getElementById('btn-open-room-modal');
    if (openRoomModalBtn) {
      openRoomModalBtn.addEventListener('click', () => this.openRoomDetailsModal());
    }

    const btnChatBack = document.getElementById('btn-chat-back-home');
    if (btnChatBack) {
      btnChatBack.addEventListener('click', () => {
        sounds.playPop();
        this.switchTab('home');
      });
    }

    const sendBtn = document.getElementById('btn-chat-send');
    const chatInput = document.getElementById('chat-input-text');
    const send = () => {
      const text = chatInput.value.trim();
      if (!text) return;
      sounds.playPop();
      this.sendChatMessage(this.state.user.name, text);
      chatInput.value = '';

      if (this.ws && this.wsConnected) {
        this.ws.send(JSON.stringify({ type: 'TYPING', isTyping: false }));
      }
    };

    if (sendBtn) sendBtn.addEventListener('click', send);
    if (chatInput) {
      chatInput.addEventListener('focus', () => {
        document.body.classList.add('chat-keyboard-open');
      });
      chatInput.addEventListener('blur', () => {
        document.body.classList.remove('chat-keyboard-open');
      });
      chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          send();
        } else {

          if (this.ws && this.wsConnected) {
            this.ws.send(JSON.stringify({ type: 'TYPING', isTyping: true }));
            if (this.typingTimeout) clearTimeout(this.typingTimeout);
            this.typingTimeout = setTimeout(() => {
              if (this.ws && this.wsConnected) {
                this.ws.send(JSON.stringify({ type: 'TYPING', isTyping: false }));
              }
            }, 2000);
          }
        }
      });
    }

    this.initVoiceRecorder();

    const profileShortcut = document.getElementById('btn-profile-shortcut');
    if (profileShortcut) {
      profileShortcut.addEventListener('click', () => {
        if (!this.isAuthorized()) {
          this.showHeroCreateScreen();
        } else {
          this.switchTab('profile');
        }
      });
    }

    const editBtn = document.getElementById('btn-edit-profiles');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        const avatarSlot = document.getElementById('onboarding-avatar-picker-slot');
        if (avatarSlot) {
          avatarSlot.innerHTML = renderAvatarSelectorHtml('onboarding-avatar-picker-wrap', this.state.user?.avatar || AVATAR_OPTIONS[0].file, 'onboarding-selected-avatar-input');
          initAvatarSelectorEvents('onboarding-avatar-picker-wrap', 'onboarding-selected-avatar-input');
        }
        const nameInput = document.getElementById('setup-user-name');
        if (nameInput) nameInput.value = this.state.user?.name || '';
        const partnerInput = document.getElementById('setup-partner-name');
        if (partnerInput) partnerInput.value = this.state.betterHalfName || (this.state.partner && !this.state.partner.name.includes('Waiting') ? this.state.partner.name : '');
        document.getElementById('onboarding-modal').classList.add('active');
      });
    }

    const copyLinkBtn = document.getElementById('btn-copy-room-link');
    if (copyLinkBtn) {
      copyLinkBtn.addEventListener('click', () => this.copyInviteLink(copyLinkBtn));
    }
    const modalCopyBtn = document.getElementById('btn-modal-copy-link');
    if (modalCopyBtn) {
      modalCopyBtn.addEventListener('click', () => this.copyInviteLink(modalCopyBtn));
    }

    const rotateBtn = document.getElementById('btn-rotate-invite');
    if (rotateBtn) {
      rotateBtn.addEventListener('click', async () => {
        if (!this.state.room || this.state.room.role !== 'host') {
          alert('Only the room host can rotate invite links.');
          return;
        }
        try {
          const res = await fetch(`/api/rooms/${this.state.room.roomId}/invites`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
          });
          const data = await res.json();
          if (res.ok) {
            this.state.room.inviteLink = data.inviteLink;
            this.state.room.inviteToken = data.inviteToken;
            this.saveState();
            alert('New invitation link generated! Old unused invite revoked.');
          } else {
            alert(`Rotate failed: ${data.message || data.error}`);
          }
        } catch (e) {
          alert('Network error rotating invite.');
        }
      });
    }

    const revokeBtn = document.getElementById('btn-revoke-invite');
    if (revokeBtn) {
      revokeBtn.addEventListener('click', async () => {
        if (!this.state.room || this.state.room.role !== 'host') {
          alert('Only the room host can revoke invites.');
          return;
        }
        if (confirm('Revoke current active invite? Uninvited guests will no longer be able to claim.')) {
          try {
            const res = await fetch(`/api/rooms/${this.state.room.roomId}/invites/revoke`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
            });
            if (res.ok) {
              alert('Active invitation link revoked.');
            } else {
              const data = await res.json();
              alert(`Revoke failed: ${data.message || data.error}`);
            }
          } catch (e) {
            alert('Network error revoking invite.');
          }
        }
      });
    }

    const closeBtn = document.getElementById('btn-close-room');
    if (closeBtn) {
      closeBtn.addEventListener('click', async () => {
        if (!this.state.room || this.state.room.role !== 'host') {
          alert('Only the room host can close the room.');
          return;
        }
        if (confirm('Are you sure you want to close this room? Both participants will be disconnected.')) {
          try {
            const res = await fetch(`/api/rooms/${this.state.room.roomId}/close`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
            });
            if (res.ok) {
              this.state.room.status = 'closed';
              this.saveState();
              alert('Room has been closed.');
            }
          } catch (e) {
            alert('Network error closing room.');
          }
        }
      });
    }

    const leaveModalBtn = document.getElementById('btn-modal-leave-room');
    if (leaveModalBtn) {
      leaveModalBtn.addEventListener('click', async () => {
        if (!this.state.room) return;
        if (confirm('Leave this room? Your slot remains occupied, but you will not be able to reconnect with this session.')) {
          try {
            await fetch(`/api/rooms/${this.state.room.roomId}/leave`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
            });
          } catch (e) {}
          this.state.room = null;
          this.saveState();
          window.location.reload();
        }
      });
    }

    const resetBtn = document.getElementById('btn-reset-data');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (confirm("Reset couple progress and restart onboarding?")) {
          localStorage.clear();
          window.location.reload();
        }
      });
    }

    const answerDailyBtn = document.getElementById('btn-answer-daily');
    const dailyModal = document.getElementById('daily-prompt-modal');
    const closeDailyModalBtn = document.getElementById('btn-close-daily-modal');
    const submitDailyModalBtn = document.getElementById('btn-submit-daily-modal');
    const remindDailyBtn = document.getElementById('btn-remind-daily');
    const skipDailyBtn = document.getElementById('btn-skip-daily');

    if (answerDailyBtn && dailyModal) {
      answerDailyBtn.addEventListener('click', () => {
        sounds.playPop();
        const p = this.todayDailyPrompt || DAILY_QUESTIONS[0];
        const modalQ = document.getElementById('daily-modal-question');
        const modalTag = document.getElementById('daily-modal-tag');
        const modalInput = document.getElementById('daily-modal-answer-input');
        if (modalQ) modalQ.textContent = p.question;
        if (modalTag) modalTag.textContent = p.tag;
        if (modalInput) modalInput.value = '';
        dailyModal.classList.add('active');
        if (modalInput) modalInput.focus();
      });
    }

    if (closeDailyModalBtn && dailyModal) {
      closeDailyModalBtn.addEventListener('click', () => {
        dailyModal.classList.remove('active');
      });
    }

    if (submitDailyModalBtn && dailyModal) {
      submitDailyModalBtn.addEventListener('click', () => {
        const input = document.getElementById('daily-modal-answer-input');
        const ans = input ? input.value.trim() : '';
        if (!ans) {
          alert('Please write a heartfelt answer before submitting!');
          return;
        }
        this.handleDailyAnswerSubmit(ans);
        dailyModal.classList.remove('active');
      });
    }

    if (remindDailyBtn) {
      remindDailyBtn.addEventListener('click', () => {
        sounds.playPop();
        const todayDateStr = new Date().toISOString().slice(0, 10);
        if (!this.state.dailyPromptState) this.state.dailyPromptState = {};
        this.state.dailyPromptState.snoozedDate = todayDateStr;
        this.saveState();
        this.initDailyConnectionCard();
        alert('Daily prompt snoozed for later! We will keep it ready without any pressure.');
      });
    }

    if (skipDailyBtn) {
      skipDailyBtn.addEventListener('click', () => {
        sounds.playPop();
        const todayDateStr = new Date().toISOString().slice(0, 10);
        if (!this.state.dailyPromptState) this.state.dailyPromptState = {};
        this.state.dailyPromptState.skippedDate = todayDateStr;
        this.saveState();
        this.initDailyConnectionCard();
        alert('Skipped for today! Your connection streak is completely shielded by your Grace Day.');
      });
    }

    const quietHoursCheck = document.getElementById('setting-quiet-hours');
    if (quietHoursCheck) {
      quietHoursCheck.checked = !!this.state.gentleSettings?.quietHours;
      quietHoursCheck.addEventListener('change', (e) => {
        if (!this.state.gentleSettings) this.state.gentleSettings = {};
        this.state.gentleSettings.quietHours = e.target.checked;
        this.saveState();
      });
    }

    const gentleRemindersCheck = document.getElementById('setting-gentle-reminders');
    if (gentleRemindersCheck) {
      gentleRemindersCheck.checked = !!this.state.gentleSettings?.gentleReminders;
      gentleRemindersCheck.addEventListener('change', (e) => {
        if (!this.state.gentleSettings) this.state.gentleSettings = {};
        this.state.gentleSettings.gentleReminders = e.target.checked;
        this.saveState();
      });
    }

    const filterChips = document.querySelectorAll('#moments-filter-bar .pill-chip');
    filterChips.forEach(chip => {
      chip.addEventListener('click', () => {
        sounds.playPop();
        filterChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.currentMomentFilter = chip.dataset.momentTag || 'all';
        this.renderMomentsJournal(this.currentMomentFilter, this.currentMomentSearch);
      });
    });

    const searchInput = document.getElementById('moments-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.currentMomentSearch = e.target.value;
        this.renderMomentsJournal(this.currentMomentFilter, this.currentMomentSearch);
      });
    }

    const exportMomentsBtn = document.getElementById('btn-export-moments-journal');
    if (exportMomentsBtn) {
      exportMomentsBtn.addEventListener('click', () => this.exportMemoriesData());
    }

    const exportAllBtn = document.getElementById('btn-export-all-data');
    if (exportAllBtn) {
      exportAllBtn.addEventListener('click', () => this.exportMemoriesData());
    }

    const detachModal = document.getElementById('detach-confirm-modal');
    const openDetachBtn = document.getElementById('btn-open-detach-modal');
    const closeDetachBtn = document.getElementById('btn-close-detach-modal');
    const cancelDetachBtn = document.getElementById('btn-cancel-detach');
    const confirmDetachBtn = document.getElementById('btn-confirm-detach');

    if (openDetachBtn && detachModal) {
      openDetachBtn.addEventListener('click', () => {
        sounds.playPop();
        detachModal.classList.add('active');
      });
    }

    if (closeDetachBtn && detachModal) {
      closeDetachBtn.addEventListener('click', () => {
        detachModal.classList.remove('active');
      });
    }

    if (cancelDetachBtn && detachModal) {
      cancelDetachBtn.addEventListener('click', () => {
        detachModal.classList.remove('active');
      });
    }

    if (confirmDetachBtn && detachModal) {
      confirmDetachBtn.addEventListener('click', async () => {
        sounds.playPop();
        const wipe = document.getElementById('detach-wipe-checkbox')?.checked || false;
        detachModal.classList.remove('active');
        await this.handleDetachRoom(wipe);
      });
    }
  }

  initDailyConnectionCard() {
    const card = document.getElementById('daily-prompt-card');
    if (!card) return;

    const todayDateStr = new Date().toISOString().slice(0, 10);
    const dayIndex = (new Date().getFullYear() * 365 + new Date().getMonth() * 31 + new Date().getDate()) % DAILY_QUESTIONS.length;
    const prompt = DAILY_QUESTIONS[dayIndex];
    this.todayDailyPrompt = prompt;

    const qEl = document.getElementById('daily-prompt-question');
    const tagEl = document.getElementById('daily-prompt-tag');
    const answeredState = document.getElementById('daily-prompt-answered-state');
    const actions = document.getElementById('daily-prompt-actions');

    if (qEl) qEl.textContent = prompt.question;
    if (tagEl) tagEl.textContent = prompt.tag;

    const isAnswered = !!(this.state.dailyAnswers && this.state.dailyAnswers[prompt.id]);
    const isSnoozed = this.state.dailyPromptState?.snoozedDate === todayDateStr;

    if (isAnswered) {
      if (actions) actions.style.display = 'none';
      if (answeredState) {
        answeredState.style.display = 'flex';
        answeredState.innerHTML = `<span>${ICONS.check} Locked in! Secret answer saved to Love Journal</span>`;
      }
    } else if (isSnoozed) {
      if (actions) actions.style.display = 'none';
      if (answeredState) {
        answeredState.style.display = 'flex';
        answeredState.innerHTML = `<span>${ICONS.clock} Snoozed for later today. Take your time!</span>`;
      }
    } else {
      if (actions) actions.style.display = 'flex';
      if (answeredState) answeredState.style.display = 'none';
    }
  }

  handleDailyAnswerSubmit(answerText) {
    if (!answerText || !answerText.trim()) return;
    const prompt = this.todayDailyPrompt || DAILY_QUESTIONS[0];
    const cleanText = answerText.trim();
    const todayDateStr = new Date().toISOString().slice(0, 10);

    if (!this.state.dailyAnswers) this.state.dailyAnswers = {};
    this.state.dailyAnswers[prompt.id] = {
      userAns: cleanText,
      partnerAns: "Locked until partner answers",
      answeredAt: Date.now()
    };
    if (!this.state.dailyPromptState) this.state.dailyPromptState = {};
    this.state.dailyPromptState.answeredDate = todayDateStr;

    this.state.gems = (this.state.gems || 240) + 20;

    if (this.state.room && this.state.room.sessionToken) {
      fetch('/api/moments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.state.room.sessionToken}`
        },
        body: JSON.stringify({
          sourceType: 'daily_connection',
          title: prompt.tag + ': ' + prompt.question.slice(0, 45) + '...',
          content: {
            question: prompt.question,
            tag: prompt.tag,
            answer: cleanText,
            answeredBy: this.state.user.name
          },
          tags: 'daily,connection'
        })
      }).then(() => this.loadMomentsHistory()).catch(e => console.warn(e));
    }

    this.saveState();
    this.initDailyConnectionCard();
    this.renderMomentsJournal();
    this.fireConfetti();
    sounds.playChime();
    this.telemetry.logEvent('daily_prompt_submitted', { promptId: prompt.id });
  }

  exportMemoriesData() {
    sounds.playChime();
    if (this.state.room && this.state.room.sessionToken) {
      fetch(`/api/rooms/${this.state.room.roomId}/export`, {
        headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
      }).then(res => {
        if (res.ok) return res.blob();
        throw new Error('Export API returned error');
      }).then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `kulfi_our_memories_${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.telemetry.logEvent('data_exported', { format: 'json', source: 'server' });
        alert('Couple Memories downloaded successfully!');
      }).catch(err => {
        console.warn('Server export error, falling back to local', err);
        this.exportLocalMemories();
      });
      return;
    }
    this.exportLocalMemories();
  }

  exportLocalMemories() {
    const localExport = {
      app: 'Rasmalai: Games for Couples',
      exportVersion: '1.0',
      exportedAt: Date.now(),
      couple: {
        user: this.state.user.name,
        partner: this.state.partner.name,
        relationship: this.state.relationship,
        streak: this.state.streak.count
      },
      savedMoments: this.state.localMoments || [],
      dailyAnswers: this.state.dailyAnswers || {},
      chatMessages: this.state.chatMessages || []
    };
    const blob = new Blob([JSON.stringify(localExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kulfi_our_memories_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.telemetry.logEvent('data_exported', { format: 'json', source: 'local' });
    alert('Couple Memories downloaded successfully!');
  }

  async handleDetachRoom(wipeData = false) {
    if (this.state.room && this.state.room.sessionToken) {
      try {
        await fetch(`/api/rooms/${this.state.room.roomId}/detach`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.state.room.sessionToken}`
          },
          body: JSON.stringify({ wipeData })
        });
      } catch (e) {
        console.warn('Detach request error', e);
      }
    }

    this.telemetry.logEvent('room_detached', { wiped: wipeData });

    if (this.ws) {
      try { this.ws.close(); } catch (e) {}
      this.ws = null;
      this.wsConnected = false;
    }

    localStorage.removeItem('rasmalai_app_state');
    localStorage.removeItem('kulfi_app_state');
    localStorage.clear();
    sessionStorage.clear();

    this.state = this.loadState();
    this.updateHeaderAndProfile();

    alert('You have disconnected from this couple space. You can create a fresh room anytime.');
    window.location.href = '/';
  }

  copyInviteLink(btnEl) {
    sounds.playPop();
    const link = this.state.room?.inviteLink || window.location.href;
    navigator.clipboard?.writeText(link);
    const originalText = btnEl.textContent;
    btnEl.textContent = 'Copied!';
    setTimeout(() => { btnEl.textContent = originalText; }, 2000);
  }

  openRoomDetailsModal() {
    const modal = document.getElementById('room-details-modal');
    if (!modal) return;

    const roomIdLabel = document.getElementById('modal-room-id-label');
    const participantsList = document.getElementById('modal-participants-list');
    const inviteInput = document.getElementById('modal-invite-link-input');
    const inviteBox = document.getElementById('modal-invite-box');

    if (roomIdLabel) roomIdLabel.textContent = `Room ID: ${this.state.room?.roomId || 'None'}`;
    if (inviteInput) inviteInput.value = this.state.room?.inviteLink || 'No active link';

    if (inviteBox) {
      inviteBox.style.display = this.state.room?.role === 'host' ? 'block' : 'none';
    }

    if (participantsList) {
      const user = this.state.user.name || 'You';
      const partner = this.state.partner.name || 'Partner';
      const role = this.state.room?.role || 'host';
      participantsList.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.06);">
          <span><strong>${this.escapeHtml(user)}</strong> (${role === 'host' ? 'Host' : 'Guest'})</span>
          <span style="color: var(--accent-green); font-size: 11px;">● You</span>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 0;">
          <span><strong>${this.escapeHtml(partner)}</strong> (${role === 'host' ? 'Guest' : 'Host'})</span>
          <span style="color: ${this.state.room?.status === 'active' ? 'var(--accent-green)' : 'var(--text-muted)'}; font-size: 11px;">
            ${this.state.room?.status === 'active' ? '● Joined' : '○ Pending'}
          </span>
        </div>
      `;
    }

    modal.classList.add('active');
  }

  updateHeaderAndProfile() {
    const user = (this.state.user?.name || "").trim();
    let partner = (this.state.partner?.name || "").trim();
    const hasRoom = !!this.state.room;
    const isWaiting = this.state.room?.status === 'waiting';

    if (this.state.room?.status === 'active' && partner.includes('(Pending)')) {
      partner = partner.replace(/\s*\(Pending\)/i, '').trim();
      this.state.partner.name = partner;
    }

    const headerNames = document.getElementById('header-couple-names');
    if (headerNames) {
      if (user && partner) {
        headerNames.textContent = `${user} & ${partner}`;
      } else if (user && isWaiting) {
        headerNames.textContent = `${user} & Waiting...`;
      } else if (user) {
        headerNames.textContent = user;
      } else {
        headerNames.textContent = "Create Space";
      }
    }

    const profileNames = document.getElementById('profile-pair-names');
    if (profileNames) {
      if (user && partner) {
        profileNames.textContent = `${user} & ${partner}`;
      } else if (user) {
        profileNames.textContent = `${user}'s Space`;
      } else {
        profileNames.textContent = "Private Couple Space";
      }
    }

    const chatPartnerHeader = document.getElementById('chat-partner-header-name');
    if (chatPartnerHeader) {
      chatPartnerHeader.textContent = partner || (isWaiting ? 'Waiting for Partner...' : 'Private Chat');
    }

    const streakCount = document.getElementById('header-streak-count');
    const streakPill = document.getElementById('header-streak-pill');
    const currentStreak = this.state.streak?.count || 0;
    if (streakCount) streakCount.textContent = currentStreak;
    if (streakPill) {
      streakPill.style.display = (hasRoom && currentStreak > 0) ? 'inline-flex' : 'none';
    }

    const profileStreakCount = document.getElementById('profile-streak-count');
    if (profileStreakCount) profileStreakCount.textContent = currentStreak;

    const gemsCount = document.getElementById('moments-gems-count');
    if (gemsCount) gemsCount.textContent = this.state.gems || 0;

    const gamesCount = document.getElementById('stats-games-count');
    if (gamesCount) gamesCount.textContent = `${this.state.gamesPlayed || 0} Matches`;

    const relBadge = document.getElementById('profile-relationship-stage');
    if (relBadge) {
      if (this.state.relationship) {
        relBadge.textContent = this.state.relationship;
        relBadge.style.display = 'inline-block';
      } else {
        relBadge.style.display = 'none';
      }
    }

    const roomBadge = document.getElementById('profile-room-status-badge');
    const roomInput = document.getElementById('profile-invite-link-input');
    const inviteWrap = document.getElementById('profile-invite-link-wrap');
    const rotateBtn = document.getElementById('btn-rotate-invite');
    const revokeBtn = document.getElementById('btn-revoke-invite');
    const closeBtn = document.getElementById('btn-close-room');

    if (roomBadge) {
      const status = this.state.room?.status || 'No Room';
      roomBadge.textContent = status.toUpperCase();
      roomBadge.style.background = status === 'active' ? 'var(--accent-green)' : (status === 'waiting' ? 'var(--accent-gold)' : 'var(--accent-coral)');
    }

    if (roomInput) {
      roomInput.value = (this.state.room && this.state.room.inviteLink) ? this.state.room.inviteLink : '';
    }

    const isHost = this.state.room?.role === 'host';
    if (inviteWrap) inviteWrap.style.display = (isHost && this.state.room) ? 'block' : 'none';
    if (rotateBtn) rotateBtn.style.display = (isHost && this.state.room) ? 'inline-block' : 'none';
    if (revokeBtn) revokeBtn.style.display = (isHost && this.state.room) ? 'inline-block' : 'none';
    if (closeBtn) closeBtn.style.display = (isHost && this.state.room) ? 'inline-block' : 'none';

    const profileShortcut = document.getElementById('btn-profile-shortcut');
    if (profileShortcut) {
      profileShortcut.style.display = this.isAuthorized() ? 'inline-flex' : 'none';
    }

    const headerAvatar = document.getElementById('header-avatar-user');
    if (headerAvatar && this.state.user?.avatar) {
      headerAvatar.src = getAvatarUrl(this.state.user.avatar);
    }
    const profileUserAvatar = document.getElementById('profile-user-avatar');
    if (profileUserAvatar && this.state.user?.avatar) {
      profileUserAvatar.src = getAvatarUrl(this.state.user.avatar);
    }
    const profilePartnerAvatar = document.getElementById('profile-partner-avatar');
    if (profilePartnerAvatar && this.state.partner?.avatar) {
      profilePartnerAvatar.src = getAvatarUrl(this.state.partner.avatar);
    }
  }

  isAuthorized() {
    return !!(this.state.room && this.state.room.sessionToken && this.state.room.roomId);
  }

  promptAuthorization(message = 'Rasmalai is an exclusive 2-person space. Please create your space or join with your partner\'s invite link first to unlock games, whispers, and moments!') {
    sounds.playPop();
    const modal = document.getElementById('auth-required-modal');
    const msgEl = document.getElementById('auth-required-msg');
    if (msgEl && message) msgEl.textContent = message;
    if (modal) {
      modal.classList.add('active');
    } else {
      alert(message);
      this.showHeroCreateScreen();
    }
  }

  switchTab(tab) {

    if (tab !== 'hero' && !this.isAuthorized()) {
      this.promptAuthorization();
      return;
    }

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    document.querySelectorAll('.view-tab').forEach(v => {
      v.style.display = 'none';
    });

    const activeView = document.getElementById(`view-${tab}`);
    if (activeView) activeView.style.display = tab === 'chat' ? 'flex' : 'block';

    const bottomNav = document.querySelector('.bottom-nav');
    if (tab === 'chat') {
      document.body.classList.add('in-chat-view');
      document.documentElement.classList.add('in-chat-view');
      if (bottomNav) {
        bottomNav.style.display = 'none';
      }
    } else {
      document.body.classList.remove('in-chat-view');
      document.documentElement.classList.remove('in-chat-view');
      if (bottomNav) {
        bottomNav.style.removeProperty('display');
      }
    }

    if (tab === 'chat') {
      const list = document.getElementById('chat-messages-list');
      if (list) list.scrollTop = list.scrollHeight;

      if (!this.wsConnected && this.state.room) {
        this.connectWebSocket();
      }
    }

    if (tab === 'notifications') {
      (this.state.notifications || []).forEach(n => n.unread = false);
      this.saveState();
      this.updateNotificationBadges();
      this.renderNotificationsList();
    }
  }

  renderGamesGrid(filter = 'all') {
    const grid = document.getElementById('games-grid-container');
    if (!grid) return;

    const filtered = filter === 'all'
      ? GAMES_CATALOG
      : (filter === 'insta_viral' || filter === 'co_op')
        ? GAMES_CATALOG.filter(g => g.category === 'insta_viral' || g.isInstaViral)
        : GAMES_CATALOG.filter(g => g.category === filter);

    const countEl = document.getElementById('games-count');
    if (countEl) countEl.textContent = `${filtered.length} Games`;

    grid.innerHTML = filtered.map(game => `
      <div class="game-card" data-key="${game.key}">
        <div class="game-card-banner">
          <img src="${game.image}" class="game-card-img" alt="${game.title}" loading="lazy">
        </div>
        <div class="game-card-content">
          <div class="game-card-header">
            <span class="badge category-badge ${game.category === 'insta_viral' ? 'badge-insta-viral' : ''}">${game.categoryLabel}</span>
            <span class="game-players-badge">${game.players}</span>
          </div>
          <h3 class="game-title">${game.title}</h3>
          <p class="game-desc">${game.tagline}</p>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('.game-card').forEach(card => {
      card.addEventListener('click', () => {
        const key = card.dataset.key;
        this.requestGamePlay(key);
      });
    });
  }

  addGems(amt) {
    this.state.gems = (this.state.gems || 0) + amt;
    this.saveState();
  }

  recordGamePlayed() {
    this.state.gamesPlayed = (this.state.gamesPlayed || 0) + 1;
    this.saveState();
  }

  getDailyAnswer(qId) {
    return this.state.dailyAnswers[qId];
  }

  saveDailyAnswer(qId, data) {
    this.state.dailyAnswers[qId] = data;
    this.saveState();
    this.renderMomentsJournal();
  }

  async saveMomentToJournal({ sourceType, title, content, tags = '' }) {
    if (this.state.room && this.state.room.roomId && this.state.room.sessionToken) {
      try {
        const res = await fetch('/api/moments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.state.room.sessionToken}`
          },
          body: JSON.stringify({ sourceType, title, content, tags })
        });
        if (res.ok) {
          const saved = await res.json();
          await this.loadMomentsHistory();
          return saved;
        }
      } catch (e) {
        console.warn('Network error saving moment', e);
      }
    }

    if (!this.state.localMoments) this.state.localMoments = [];
    const localMoment = {
      id: 'local_' + Date.now(),
      sourceType,
      title,
      content,
      tags,
      creatorName: this.state.user.name,
      createdAt: Date.now()
    };
    this.state.localMoments.unshift(localMoment);
    this.saveState();
    this.renderMomentsJournal();
    return localMoment;
  }

  async loadMomentsHistory() {
    if (!this.state.room || !this.state.room.sessionToken) {
      this.renderMomentsJournal();
      return;
    }

    try {
      const res = await fetch('/api/moments?limit=50', {
        headers: { 'Authorization': `Bearer ${this.state.room.sessionToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        this.serverMoments = data.moments || [];
        this.renderMomentsJournal();
      }
    } catch (e) {
      console.warn('Failed to load moments from server', e);
      this.renderMomentsJournal();
    }
  }

  showPartnerMoodBanner(data) {
    let banner = document.getElementById('partner-mood-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'partner-mood-banner';
      banner.className = 'mood-toast-banner';
      document.body.appendChild(banner);
    }

    banner.innerHTML = `
      <div class="mood-toast-card">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 13px; font-weight: 700; color: #fff; display: inline-flex; align-items: center; gap: 4px;">${ICONS.heart} ${this.escapeHtml(data.displayName)}'s Check-in</span>
          <button class="mood-toast-close" onclick="this.parentElement.parentElement.parentElement.remove()">${ICONS.close}</button>
        </div>
        <p style="font-size: 14px; margin: 6px 0; color: var(--accent-peach);">
          <strong>${this.escapeHtml(data.mood)}</strong>
        </p>
        <p style="font-size: 12px; color: var(--text-secondary); margin: 0;">
          Preferred support: ${this.escapeHtml(data.support)}
        </p>
        <div class="mood-quick-reactions mt-2" style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button class="pill-chip btn-mood-react" data-text="Sending you a giant warm hug">Hug</button>
          <button class="pill-chip btn-mood-react" data-text="I'm right here for you">Here for you</button>
          <button class="pill-chip btn-mood-react" data-text="Take all the rest you need">Rest up</button>
        </div>
      </div>
    `;

    banner.querySelectorAll('.btn-mood-react').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.dataset.text;
        sounds.playPop();
        if (this.ws && this.wsConnected) {
          this.ws.send(JSON.stringify({
            type: 'DECODE_MOOD_REACT',
            reactionText: text
          }));
          this.ws.send(JSON.stringify({
            type: 'CHAT',
            text: `Supportive reaction: ${text}`
          }));
        }
        btn.textContent = 'Sent!';
        setTimeout(() => { if (banner) banner.remove(); }, 1200);
      });
    });
  }

  showPartnerMoodReaction(data) {
    sounds.playChime();
    alert(`${data.displayName} sent support: "${data.reactionText}"`);
  }

  renderMomentsJournal(filterTag = this.currentMomentFilter || 'all', searchQuery = this.currentMomentSearch || '') {
    const container = document.getElementById('moments-journal-list');
    if (!container) return;

    let moments = this.serverMoments || this.state.localMoments || [];
    let dailyEntries = Object.entries(this.state.dailyAnswers || {});

    if (filterTag && filterTag !== 'all') {
      if (filterTag === 'game_result') {
        moments = moments.filter(m => m.sourceType === 'how_well_know_me' || m.sourceType === 'same_page' || m.sourceType === 'game_result');
        dailyEntries = [];
      } else if (filterTag === 'date_plan') {
        moments = moments.filter(m => m.sourceType === 'date_night_roulette' || m.sourceType === 'date_plan');
        dailyEntries = [];
      } else if (filterTag === 'story') {
        moments = moments.filter(m => m.sourceType === 'our_story' || m.sourceType === 'story');
        dailyEntries = [];
      } else if (filterTag === 'daily') {
        moments = moments.filter(m => m.sourceType === 'daily_connection' || m.sourceType === 'daily_question' || m.sourceType === 'daily');
      }
    }

    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      moments = moments.filter(m => {
        const titleMatch = (m.title || '').toLowerCase().includes(q);
        const contentMatch = JSON.stringify(m.content || {}).toLowerCase().includes(q);
        return titleMatch || contentMatch;
      });
      dailyEntries = dailyEntries.filter(([id, item]) => {
        const qObj = DAILY_QUESTIONS.find(x => x.id === parseInt(id));
        return (qObj?.question || '').toLowerCase().includes(q) ||
               (item.userAns || '').toLowerCase().includes(q) ||
               (item.partnerAns || '').toLowerCase().includes(q);
      });
    }

    if (moments.length === 0 && dailyEntries.length === 0) {
      container.innerHTML = `
        <div class="compare-box text-center" style="padding: 24px 16px;">
          <div style="margin-bottom: 8px;">${ICONS.book}</div>
          <p class="small text-muted">${searchQuery ? 'No moments match your search.' : 'No moments saved yet.'}</p>
          <p style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">
            Play "How Well Do You Know Me?", "Date Night Roulette", or "Same Page" to save your first memory!
          </p>
          <button class="btn btn-primary btn-sm mt-3" onclick="window.rasmalaiApp.gameManager.start('how_well_know_me')">
            Play Couples Game
          </button>
        </div>
      `;
      return;
    }

    let html = '';

    if (moments.length > 0) {
      html += moments.map(m => {
        const dateStr = new Date(m.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const c = m.content || {};

        let detailsHtml = '';
        if (m.sourceType === 'how_well_know_me') {
          detailsHtml = `
            <p style="font-size: 13px; color: var(--text-primary); margin: 4px 0;"><strong>Q:</strong> ${this.escapeHtml(c.question || '')}</p>
            <div style="font-size: 12px; color: var(--text-secondary); margin-top: 6px;">
              <p>• Answer: <span style="color: var(--accent-warm);">${this.escapeHtml(c.userAnswer || '')}</span></p>
              <p>• Prediction: <span style="color: var(--accent-coral);">${this.escapeHtml(c.partnerPrediction || '')}</span></p>
              ${c.isMatch ? `<span class="badge" style="background: rgba(0,185,126,0.15); color: var(--accent-green); margin-top: 4px; display: inline-flex; align-items: center; gap: 4px;">${ICONS.target} In Perfect Sync</span>` : ''}
            </div>
          `;
        } else if (m.sourceType === 'same_page') {
          detailsHtml = `
            <p style="font-size: 13px; color: var(--text-primary); margin: 4px 0;"><strong>Scenario:</strong> ${this.escapeHtml(c.scenario || '')}</p>
            <div style="font-size: 12px; color: var(--text-secondary); margin-top: 6px;">
              <p>• Picks: ${this.escapeHtml(c.userPick || '')} &amp; ${this.escapeHtml(c.partnerPick || '')}</p>
              ${c.isMatch ? `<span class="badge" style="background: rgba(0,185,126,0.15); color: var(--accent-green); margin-top: 4px; display: inline-flex; align-items: center; gap: 4px;">${ICONS.target} 100% Same Page</span>` : ''}
            </div>
          `;
        } else if (m.sourceType === 'date_night_roulette') {
          detailsHtml = `
            <div style="display: flex; gap: 8px; align-items: center; margin: 4px 0;">
              <span style="display: inline-flex;">${ICONS.glasses}</span>
              <div>
                <p style="font-size: 14px; font-weight: 700; color: #fff; margin: 0;">${this.escapeHtml(c.title || '')}</p>
                <p style="font-size: 12px; color: var(--text-secondary); margin: 2px 0;">${this.escapeHtml(c.description || '')}</p>
              </div>
            </div>
            <div style="display: flex; gap: 6px; margin-top: 6px;">
              <span class="badge round-badge" style="font-size: 10px; display: inline-flex; align-items: center; gap: 3px;">${ICONS.clock} ${this.escapeHtml(c.time || '')}</span>
              <span class="badge round-badge" style="font-size: 10px; display: inline-flex; align-items: center; gap: 3px;">${ICONS.target} ${this.escapeHtml(c.setting || '')}</span>
            </div>
          `;
        } else if (m.sourceType === 'secret_side_quest') {
          detailsHtml = `
            <p style="font-size: 13px; color: var(--text-primary); margin: 4px 0;">Completed: <strong>${this.escapeHtml(c.quest || '')}</strong></p>
            <span class="badge" style="background: rgba(248,189,0,0.15); color: var(--accent-gold); display: inline-flex; align-items: center; gap: 4px; margin-top: 4px;">${ICONS.trophy} ${this.escapeHtml(c.badge || '')}</span>
          `;
        } else if (m.sourceType === 'our_story') {
          const lines = c.lines || [];
          detailsHtml = `
            <div style="font-size: 13px; color: var(--text-secondary); margin-top: 6px; display: flex; flex-direction: column; gap: 4px;">
              ${lines.slice(0, 4).map(l => `<p style="margin: 0;"><strong>${this.escapeHtml(l.author)}:</strong> "${this.escapeHtml(l.text)}"</p>`).join('')}
              ${lines.length > 4 ? `<span style="font-size: 11px; color: var(--text-muted);">+ ${lines.length - 4} more lines...</span>` : ''}
            </div>
          `;
        } else {
          detailsHtml = `<p style="font-size: 13px; color: var(--text-secondary);">${this.escapeHtml(typeof c === 'string' ? c : JSON.stringify(c))}</p>`;
        }

        return `
          <div class="compare-box" style="text-align: left; padding: 14px; position: relative;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span class="badge category-badge" style="font-size: 10px;">${this.escapeHtml(m.sourceType.replace(/_/g, ' '))}</span>
              <span style="font-size: 11px; color: var(--text-muted);">${this.escapeHtml(dateStr)}</span>
            </div>
            <h4 style="font-size: 15px; margin: 4px 0 8px; color: #fff;">${this.escapeHtml(m.title)}</h4>
            ${detailsHtml}
          </div>
        `;
      }).join('');
    }

    if (dailyEntries.length > 0) {
      html += dailyEntries.map(([id, item]) => {
        const q = DAILY_QUESTIONS.find(x => x.id === parseInt(id)) || { question: "Daily Question", tag: "Love" };
        return `
          <div class="compare-box" style="text-align: left; padding: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span class="badge category-badge">${this.escapeHtml(q.tag)}</span>
              <span style="font-size: 11px; color: var(--text-muted);">Daily Prompt</span>
            </div>
            <h4 style="font-size: 15px; margin: 6px 0; color: #fff;">${this.escapeHtml(q.question)}</h4>
            <div style="font-size: 13px; line-height: 1.5; color: var(--text-secondary);">
              <p><strong>${this.escapeHtml(this.state.user.name)}:</strong> "${this.escapeHtml(item.userAns)}"</p>
              <p class="mt-2"><strong>${this.escapeHtml(this.state.partner.name)}:</strong> "${this.escapeHtml(item.partnerAns)}"</p>
            </div>
          </div>
        `;
      }).join('');
    }

    container.innerHTML = html;
  }

  initConfetti() {
    this.canvas = document.getElementById('confetti-canvas');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.particles = [];

    const resize = () => {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);
  }

  fireConfetti() {
    if (!this.canvas) return;
    const colors = ['#ff8f1f', '#ff5858', '#ffd469', '#00b97e', '#587dbd', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      this.particles.push({
        x: this.canvas.width / 2,
        y: this.canvas.height / 2,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.7) * 16,
        size: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        vr: (Math.random() - 0.5) * 10,
        opacity: 1
      });
    }

    if (!this.confettiRunning) {
      this.confettiRunning = true;
      this.animateConfetti();
    }
  }

  animateConfetti() {
    if (this.particles.length === 0) {
      this.confettiRunning = false;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.35;
      p.rotation += p.vr;
      p.opacity -= 0.012;

      if (p.opacity <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.globalAlpha = p.opacity;
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate((p.rotation * Math.PI) / 180);
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      this.ctx.restore();
    }

    requestAnimationFrame(() => this.animateConfetti());
  }
}

function initModalObserver() {
  const syncModalState = () => {
    const hasActiveModal = !!document.querySelector('.game-modal.active');
    document.body.classList.toggle('modal-open', hasActiveModal);
  };
  syncModalState();
  const observer = new MutationObserver(syncModalState);
  observer.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class', 'style'] });
}

function startApp() {
  if (!window.kulfiApp) {
    window.kulfiApp = new KulfiApp();
    window.rasmalaiApp = window.kulfiApp;
    initModalObserver();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}
