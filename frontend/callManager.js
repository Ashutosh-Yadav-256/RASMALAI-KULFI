import { sounds } from './audio.js';
import { ICONS } from './icons.js';

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class CallManager {
  constructor(app) {
    this.app = app;
    this.peerConnection = null;
    this.localStream = null;
    this.remoteStream = null;

    this.callState = 'IDLE';
    this.callType = 'video';
    this.isMicMuted = false;
    this.isCamMuted = false;
    this.isDeafened = false;
    this.isMinimized = false;
    this.isChatDrawerOpen = false;
    this.callStartTime = null;
    this.callDurationTimer = null;
    this.ringtoneInterval = null;
    this.partnerMediaState = { isMicMuted: false, isCamMuted: false };

    this.pipContainer = null;
    this.incomingModal = null;
    this.squadHud = null;
    this.remoteVideo = null;
    this.localVideo = null;
    this.ingameChatDrawer = null;

    this.cachedIceServers = null;

    this.initDOM();
  }

  initDOM() {
    this.pipContainer = document.getElementById('facetime-pip-container');
    this.incomingModal = document.getElementById('modal-incoming-call');
    this.squadHud = document.getElementById('gaming-squad-hud');
    this.remoteVideo = document.getElementById('call-remote-video');
    this.localVideo = document.getElementById('call-local-video');
    this.ingameChatDrawer = document.getElementById('ingame-chat-drawer');

    this.setupDraggable(this.pipContainer, document.getElementById('pip-drag-handle'));

    const btnVoiceHeader = document.getElementById('btn-header-voice-call');
    const btnVideoHeader = document.getElementById('btn-header-video-call');
    const btnVoiceChat = document.getElementById('btn-chat-voice-call');
    const btnVideoChat = document.getElementById('btn-chat-video-call');

    if (btnVoiceHeader) btnVoiceHeader.addEventListener('click', () => this.startCall('voice'));
    if (btnVideoHeader) btnVideoHeader.addEventListener('click', () => this.startCall('video'));
    if (btnVoiceChat) btnVoiceChat.addEventListener('click', () => this.startCall('voice'));
    if (btnVideoChat) btnVideoChat.addEventListener('click', () => this.startCall('video'));

    const btnAcceptVoice = document.getElementById('btn-accept-call-voice');
    const btnAcceptVideo = document.getElementById('btn-accept-call-video');
    const btnDeclineCall = document.getElementById('btn-decline-call');

    if (btnAcceptVoice) btnAcceptVoice.addEventListener('click', () => this.acceptCall('voice'));
    if (btnAcceptVideo) btnAcceptVideo.addEventListener('click', () => this.acceptCall('video'));
    if (btnDeclineCall) btnDeclineCall.addEventListener('click', () => this.declineCall());

    const btnToggleMic = document.getElementById('btn-pip-toggle-mic');
    const btnToggleCam = document.getElementById('btn-pip-toggle-cam');
    const btnToggleMinimize = document.getElementById('btn-pip-minimize');
    const btnEndCall = document.getElementById('btn-pip-end-call');
    const btnOpenInGameChat = document.getElementById('btn-pip-open-chat');

    if (btnToggleMic) btnToggleMic.addEventListener('click', () => this.toggleMic());
    if (btnToggleCam) btnToggleCam.addEventListener('click', () => this.toggleCam());
    if (btnToggleMinimize) btnToggleMinimize.addEventListener('click', () => this.toggleMinimize());
    if (btnEndCall) btnEndCall.addEventListener('click', () => this.endCall(true));
    if (btnOpenInGameChat) btnOpenInGameChat.addEventListener('click', () => this.toggleInGameChat());

    const btnSquadMic = document.getElementById('btn-squad-mic');
    const btnSquadDeafen = document.getElementById('btn-squad-deafen');
    const btnSquadEnd = document.getElementById('btn-squad-end');
    const btnSquadExpand = document.getElementById('btn-squad-expand');
    const btnSquadChat = document.getElementById('btn-squad-chat');

    if (btnSquadMic) btnSquadMic.addEventListener('click', () => this.toggleMic());
    if (btnSquadDeafen) btnSquadDeafen.addEventListener('click', () => this.toggleDeafen());
    if (btnSquadEnd) btnSquadEnd.addEventListener('click', () => this.endCall(true));
    if (btnSquadExpand) btnSquadExpand.addEventListener('click', () => this.toggleMinimize());
    if (btnSquadChat) btnSquadChat.addEventListener('click', () => this.toggleInGameChat());

    const btnCloseChatDrawer = document.getElementById('btn-close-ingame-chat');
    const inGameChatForm = document.getElementById('ingame-chat-form');
    const inGameChatInput = document.getElementById('ingame-chat-input');

    if (btnCloseChatDrawer) btnCloseChatDrawer.addEventListener('click', () => this.closeInGameChat());
    if (inGameChatForm) {
      inGameChatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = inGameChatInput?.value?.trim();
        if (text) {
          this.sendInGameWhisper(text);
          inGameChatInput.value = '';
        }
      });
    }

    const pills = document.querySelectorAll('.ingame-quick-pill');
    pills.forEach(pill => {
      pill.addEventListener('click', () => {
        const text = pill.dataset.text || pill.textContent;
        this.sendInGameWhisper(text);
      });
    });

    const btnFloatingGameChat = document.getElementById('btn-game-floating-chat');
    if (btnFloatingGameChat) {
      btnFloatingGameChat.addEventListener('click', () => this.toggleInGameChat());
    }
  }

  async acquireMedia(callType = 'video', expectedCallId = this.callId) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access requires a secure browser with media support.');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video' ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' } : false
    });

    if (this.callState === 'IDLE' || this.callId !== expectedCallId) { stream.getTracks().forEach(t => t.stop()); return null; }
    this.localStream = stream;
    return stream;
  }

  mediaFailure(error) {
    this.endCall();
    this.app.showToastNotification({ title: 'Cannot start call', body:
      error.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow access and try again.' : error.message });
  }

  async startCall(callType = 'video') {
    if (!this.app.isAuthorized()) {
      this.app.promptAuthorization('Couple Space Required: Please create or join your space before calling!');
      return;
    }

    if (this.callState !== 'IDLE') return;
    if (!this.app.wsConnected || !this.app.partnerOnline) {
      this.app.showToastNotification({ title: 'Call unavailable', body: 'Reconnect and wait for your partner to be online.' });
      return;
    }

    this.callId = crypto.randomUUID();
    const outgoingCallId = this.callId;
    this.callType = callType;
    this.callState = 'CALLING';
    sounds.playPop();

    this.updateCallUI();
    this.startRingtone();

    try { if (!await this.acquireMedia(callType, outgoingCallId) || this.callState !== 'CALLING') return; } catch (error) { if (this.callId === outgoingCallId) this.mediaFailure(error); return; }
    this.attachLocalStream();

    this.app.ws.send(JSON.stringify({
      type: 'CALL_INITIATE',
          callId: this.callId,
      callType: this.callType
    }));
    this.callTimeout = setTimeout(() => {
      if (this.callState === 'CALLING') { this.endCall(); this.app.showToastNotification({ title: 'No answer', body: 'Your partner did not answer. Try again later.' }); }
    }, 45000);
  }

  handleIncomingCall(data) {
    if (data.callId === this.callId && this.callState !== 'IDLE') return;

    if (this.callState === 'CALLING') this.endCall(false);
    if (this.callState !== 'IDLE') {

      this.app.ws.send(JSON.stringify({
        type: 'CALL_DECLINE',
          callId: data.callId,
        reason: 'busy'
      }));
      return;
    }

    this.callId = data.callId;
    this.callState = 'RINGING';
    this.callType = data.callType || 'video';
    this.startRingtone();

    const callerNameEl = document.getElementById('incoming-caller-name');
    const callTypeBadgeEl = document.getElementById('incoming-call-type-badge');
    const callAvatarEl = document.getElementById('incoming-caller-avatar');

    if (callerNameEl) callerNameEl.textContent = data.callerName || this.app.state.partner?.name || 'Partner';
    if (callTypeBadgeEl) {
      callTypeBadgeEl.innerHTML = (this.callType === 'video') ? `${ICONS.video} FaceTime Video Call` : `${ICONS.phone} Voice Call`;
    }
    if (this.incomingModal) this.incomingModal.classList.add('active');

    this.app.showToastNotification({
      icon: (this.callType === 'video') ? ICONS.video : ICONS.phone,
      title: `Incoming ${this.callType === 'video' ? 'FaceTime' : 'Voice Call'}`,
      body: `${data.callerName || 'Your partner'} is calling you right now!`,
      actionText: `Answer ${ICONS.phone}`,
      onAction: () => this.acceptCall(this.callType)
    });
  }

  async acceptCall(callType = null) {
    if (this.callState !== 'RINGING') return;
    this.stopRingtone();
    if (this.incomingModal) this.incomingModal.classList.remove('active');

    if (callType) this.callType = callType;
    this.callState = 'CONNECTING';
    sounds.playChime();

    try { if (!await this.acquireMedia(this.callType)) return; } catch (error) { this.mediaFailure(error); return; }
    this.attachLocalStream();

    await this.setupPeerConnection(true);

    this.app.ws.send(JSON.stringify({
      type: 'CALL_ACCEPT',
          callId: this.callId,
      callType: this.callType
    }));

    this.updateCallUI();
  }

  declineCall(reason = 'declined') {
    this.stopRingtone();
    if (this.incomingModal) this.incomingModal.classList.remove('active');
    this.callState = 'IDLE';

    this.app.ws.send(JSON.stringify({
      type: 'CALL_DECLINE',
          callId: this.callId,
      reason
    }));

    this.cleanUpCall();
  }

  async handleCallAccepted(data) {
    if (data.callId && data.callId !== this.callId) return;
    if (this.callState !== 'CALLING') return;
    clearTimeout(this.callTimeout);
    this.stopRingtone();
    this.callState = 'CONNECTING';
    sounds.playChime();

    await this.setupPeerConnection(false);
    this.updateCallUI();
  }

  handleCallDeclined(data) {
    if (data.callId && data.callId !== this.callId) return;
    this.stopRingtone();
    this.app.showToastNotification({
      icon: ICONS.phone,
      title: 'Call Ended',
      body: `${data.declinedByName || 'Partner'} is busy or unavailable right now.`,
      actionText: 'OK',
      onAction: null
    });
    this.endCall(false);
  }

  endCall(notifyPartner = true) {
    this.stopRingtone();
    if (this.incomingModal) this.incomingModal.classList.remove('active');

    if (notifyPartner && this.app.ws && this.app.ws.readyState === WebSocket.OPEN) {
      this.app.ws.send(JSON.stringify({
        type: 'CALL_END',
          callId: this.callId
      }));
    }

    sounds.playPop();
    this.cleanUpCall();
  }

  handleCallEnded(data) {
    if (data.callId && data.callId !== this.callId) return;
    this.stopRingtone();
    if (this.incomingModal) this.incomingModal.classList.remove('active');
    this.app.showToastNotification({
      icon: ICONS.phone,
      title: 'Call Disconnected',
      body: 'Your partner ended the call.',
      actionText: 'Dismiss',
      onAction: null
    });
    this.cleanUpCall();
  }

  cleanUpCall() {
    clearTimeout(this.callTimeout);
    clearTimeout(this.connectionTimeout);
    this.pendingIceCandidates = [];
    this.remoteStream = null;
    this.callStartTime = null;
    this.isMicMuted = false;
    this.isCamMuted = false;
    this.isDeafened = false;
    this.callState = 'IDLE';
    this.stopCallDurationTimer();

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }

    if (this.remoteVideo) this.remoteVideo.srcObject = null;
    if (this.localVideo) this.localVideo.srcObject = null;

    if (this.pipContainer) this.pipContainer.style.display = 'none';
    if (this.squadHud) this.squadHud.style.display = 'none';
    if (this.ingameChatDrawer) this.ingameChatDrawer.classList.remove('active');
  }

  async getRTCConfig() {
    if (this.cachedIceServers && Array.isArray(this.cachedIceServers) && this.cachedIceServers.length > 0) {
      return { iceServers: this.cachedIceServers };
    }

    const baseIceServers = [
      { urls: 'stun:stun.relay.metered.ca:80' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];

    try {

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const res = await fetch('/api/turn-credentials', { signal: controller.signal }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        const data = await res.json();
        const iceServers = Array.isArray(data) ? data : (data.iceServers || null);
        if (Array.isArray(iceServers) && iceServers.length > 0) {
          this.cachedIceServers = iceServers;
          return { iceServers: this.cachedIceServers };
        }
      }
    } catch (err) {
      console.warn('Metered dynamic TURN fetch note:', err);
    }

    this.cachedIceServers = baseIceServers;
    return { iceServers: baseIceServers };
  }

  async setupPeerConnection(isCallee = false) {
    const rtcConfig = await this.getRTCConfig();
    if (this.callState === 'IDLE') return;
    if (this.peerConnection) return;
    const pc = this.peerConnection = new RTCPeerConnection(rtcConfig);
    this.pendingIceCandidates ||= [];
    this.connectionTimeout = setTimeout(() => {
      if (this.peerConnection === pc && pc.connectionState !== 'connected') this.mediaFailure(new Error('Audio connection timed out. Please retry.'));
    }, 20000);
    pc.onconnectionstatechange = () => {
      if (this.peerConnection !== pc) return;
      if (pc.connectionState === 'connected') {
        clearTimeout(this.connectionTimeout);
        this.callState = 'CONNECTED';
        this.callStartTime ||= Date.now();
        this.startCallDurationTimer();
      } else if (pc.connectionState === 'disconnected') {
        this.callState = 'RECONNECTING';
        clearTimeout(this.connectionTimeout);
        this.connectionTimeout = setTimeout(() => this.mediaFailure(new Error('Audio connection lost. Please call again.')), 10000);
      } else if (pc.connectionState === 'failed') {
        this.mediaFailure(new Error('Audio connection failed. Check your network and try again.'));
        return;
      }
      this.updateCallUI();
    };

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, this.localStream);
      });
    }

    this.peerConnection.ontrack = (event) => {
      this.remoteStream = event.streams[0];
      if (this.remoteVideo) {
        this.remoteVideo.srcObject = this.remoteStream;
        this.remoteVideo.play().catch(e => console.warn('Remote video play note:', e));
      }
    };

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.app.ws?.readyState === WebSocket.OPEN) {
        this.app.ws.send(JSON.stringify({
          type: 'CALL_ICE_CANDIDATE',
          callId: this.callId,
          candidate: event.candidate
        }));
      }
    };

    if (!isCallee) {
      try {
        const offer = await this.peerConnection.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: (this.callType === 'video')
        });
        await this.peerConnection.setLocalDescription(offer);

        this.app.ws.send(JSON.stringify({
          type: 'CALL_OFFER',
          callId: this.callId,
          callType: this.callType,
          sdp: offer
        }));
      } catch (err) {
        console.error('Error creating WebRTC offer:', err);
      }
    }
  }

  async handleCallOffer(data) {
    if (data.callId && data.callId !== this.callId) return;
    if (!['CONNECTING', 'CONNECTED', 'RECONNECTING'].includes(this.callState)) return;
    if (!this.peerConnection) {
      await this.setupPeerConnection(true);
    }

    try {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(data.sdp));
      await this.flushIceCandidates();
      const answer = await this.peerConnection.createAnswer();
      await this.peerConnection.setLocalDescription(answer);

      this.app.ws.send(JSON.stringify({
        type: 'CALL_ANSWER',
          callId: this.callId,
        sdp: answer
      }));
    } catch (err) {
      console.error('Error handling WebRTC offer:', err);
    }
  }

  async handleCallAnswer(data) {
    if (data.callId && data.callId !== this.callId) return;
    if (this.peerConnection) {
      try {
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(data.sdp));
      await this.flushIceCandidates();
      } catch (err) {
        console.error('Error setting remote description from answer:', err);
      }
    }
  }

  async flushIceCandidates() {
    if (!this.peerConnection?.remoteDescription) return;
    for (const candidate of this.pendingIceCandidates || []) {
      await this.peerConnection.addIceCandidate(candidate);
    }
    this.pendingIceCandidates = [];
  }

  async handleIceCandidate(data) {
    if (data.callId && data.callId !== this.callId) return;
    if (this.callState === 'IDLE' || !data.candidate) return;
    this.pendingIceCandidates ||= [];
    if (this.pendingIceCandidates.length >= 100) return;
    this.pendingIceCandidates.push(data.candidate);
    try { await this.flushIceCandidates(); } catch (error) { this.mediaFailure(error); }
  }

  toggleMic() {
    this.isMicMuted = !this.isMicMuted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach(track => {
        track.enabled = !this.isMicMuted;
      });
    }

    this.updateMediaButtons();
    this.broadcastMediaState();
  }

  toggleCam() {
    this.isCamMuted = !this.isCamMuted;
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach(track => {
        track.enabled = !this.isCamMuted;
      });
    }

    this.updateMediaButtons();
    this.broadcastMediaState();
  }

  toggleDeafen() {
    this.isDeafened = !this.isDeafened;
    if (this.remoteVideo) {
      this.remoteVideo.muted = this.isDeafened;
    }
    this.updateMediaButtons();
    this.broadcastMediaState();
  }

  toggleMinimize() {
    this.isMinimized = !this.isMinimized;
    if (this.pipContainer) {
      if (this.isMinimized) {
        this.pipContainer.classList.add('pip-minimized');
      } else {
        this.pipContainer.classList.remove('pip-minimized');
      }
    }
  }

  broadcastMediaState() {
    if (this.app.ws && this.app.ws.readyState === WebSocket.OPEN) {
      this.app.ws.send(JSON.stringify({
        type: 'CALL_MEDIA_STATE',
          callId: this.callId,
        isMicMuted: this.isMicMuted,
        isCamMuted: this.isCamMuted,
        isDeafened: this.isDeafened
      }));
    }
  }

  handlePartnerMediaState(data) {
    if (data.callId && data.callId !== this.callId) return;
    this.partnerMediaState = data;
    const partnerMutedEl = document.getElementById('pip-partner-muted-badge');
    const partnerCamOffEl = document.getElementById('pip-partner-cam-off-screen');
    const squadWaveform = document.getElementById('squad-waveform-ring');

    if (partnerMutedEl) {
      partnerMutedEl.style.display = data.isMicMuted ? 'inline-flex' : 'none';
    }
    if (partnerCamOffEl) {
      partnerCamOffEl.style.display = data.isCamMuted ? 'flex' : 'none';
    }
    if (squadWaveform) {
      if (data.isMicMuted) {
        squadWaveform.classList.remove('pulsing');
      } else {
        squadWaveform.classList.add('pulsing');
      }
    }
  }

  attachLocalStream() {
    if (this.localVideo && this.localStream) {
      this.localVideo.srcObject = this.localStream;
      this.localVideo.play().catch(e => console.warn('Local video play note:', e));
    }
  }

  updateMediaButtons() {

    const btnMic = document.getElementById('btn-pip-toggle-mic');
    const btnSquadMic = document.getElementById('btn-squad-mic');
    if (btnMic) {
      btnMic.classList.toggle('active-muted', this.isMicMuted);
      btnMic.innerHTML = this.isMicMuted ? `${ICONS.micOff} Unmute` : `${ICONS.mic} Mic`;
    }
    if (btnSquadMic) {
      btnSquadMic.classList.toggle('active-muted', this.isMicMuted);
      btnSquadMic.title = this.isMicMuted ? 'Unmute Mic' : 'Mute Mic';
    }

    const btnCam = document.getElementById('btn-pip-toggle-cam');
    if (btnCam) {
      btnCam.classList.toggle('active-muted', this.isCamMuted);
      btnCam.innerHTML = this.isCamMuted ? `${ICONS.cameraOff} Cam Off` : `${ICONS.video} Cam On`;
    }

    const btnDeafen = document.getElementById('btn-squad-deafen');
    if (btnDeafen) {
      btnDeafen.classList.toggle('active-muted', this.isDeafened);
      btnDeafen.title = this.isDeafened ? 'Undeafen' : 'Deafen Audio';
    }
  }

  updateCallUI() {
    const isVideo = (this.callType === 'video');

    if (this.pipContainer) {
      this.pipContainer.style.display = isVideo ? 'flex' : 'none';
      const statusTitle = document.getElementById('pip-call-status-text');
      if (statusTitle) {
        statusTitle.textContent = this.callState === 'CONNECTED' ? 'FaceTime Connected' : this.callState.toLowerCase() + '…';
      }
    }

    if (this.squadHud) {
      this.squadHud.style.display = 'flex';
      const hudPartnerName = document.getElementById('squad-hud-partner-name');
      const hudStatus = document.getElementById('squad-hud-status');
      if (hudPartnerName) hudPartnerName.textContent = this.app.state.partner?.name || 'Partner';
      if (hudStatus) {
        hudStatus.textContent = this.callState === 'CONNECTED' ? (isVideo ? 'FaceTime Live' : 'Voice Live') : this.callState.toLowerCase() + '…';
      }
    }
  }

  startCallDurationTimer() {
    this.stopCallDurationTimer();
    const timerPip = document.getElementById('pip-call-duration');
    const timerHud = document.getElementById('squad-call-duration');

    this.callDurationTimer = setInterval(() => {
      if (!this.callStartTime) return;
      const elapsed = Math.floor((Date.now() - this.callStartTime) / 1000);
      const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
      const secs = String(elapsed % 60).padStart(2, '0');
      const str = `${mins}:${secs}`;
      if (timerPip) timerPip.textContent = str;
      if (timerHud) timerHud.textContent = str;
    }, 1000);
  }

  stopCallDurationTimer() {
    if (this.callDurationTimer) {
      clearInterval(this.callDurationTimer);
      this.callDurationTimer = null;
    }
  }

  startRingtone() {
    this.stopRingtone();
    sounds.playChime();
    this.ringtoneInterval = setInterval(() => {
      sounds.playChime();
    }, 2800);
  }

  stopRingtone() {
    if (this.ringtoneInterval) {
      clearInterval(this.ringtoneInterval);
      this.ringtoneInterval = null;
    }
  }

  toggleInGameChat() {
    if (this.isChatDrawerOpen) {
      this.closeInGameChat();
    } else {
      this.openInGameChat();
    }
  }

  openInGameChat() {
    this.isChatDrawerOpen = true;
    if (this.ingameChatDrawer) {
      this.ingameChatDrawer.classList.add('active');
      this.renderInGameMessages();
      const input = document.getElementById('ingame-chat-input');
      if (input) setTimeout(() => input.focus(), 150);
    }
  }

  closeInGameChat() {
    this.isChatDrawerOpen = false;
    if (this.ingameChatDrawer) {
      this.ingameChatDrawer.classList.remove('active');
    }
  }

  sendInGameWhisper(text) {
    if (!text || !this.app.state.room) return;
    sounds.playPop();

    this.app.sendChatMessage(this.app.state.user?.name || 'You', text);
    this.renderInGameMessages();
  }

  handleIncomingWhisperWhileGaming(msg) {

    if (this.isChatDrawerOpen) {
      this.renderInGameMessages();
    } else {

      this.showInGameSpeechBubble(msg);
    }
  }

  showInGameSpeechBubble(msg) {
    const bubble = document.getElementById('ingame-floating-speech-bubble');
    const bubbleText = document.getElementById('ingame-speech-text');
    const bubbleAuthor = document.getElementById('ingame-speech-author');

    if (bubble && bubbleText && bubbleAuthor) {
      bubbleAuthor.textContent = msg.senderName || this.app.state.partner?.name || 'Partner';
      bubbleText.textContent = msg.text || msg.body;
      bubble.classList.add('visible');
      sounds.playPop();

      if (this.speechBubbleTimeout) clearTimeout(this.speechBubbleTimeout);
      this.speechBubbleTimeout = setTimeout(() => {
        bubble.classList.remove('visible');
      }, 4500);
    }
  }

  renderInGameMessages() {
    const list = document.getElementById('ingame-chat-messages-list');
    if (!list) return;

    const msgs = this.app.state.chatMessages || [];
    const myId = this.app.state.room?.participantId;

    list.innerHTML = msgs.slice(-25).map(m => {
      const isMe = (m.senderId === myId);
      const author = escapeHtml(isMe ? 'You' : (this.app.state.partner?.name || 'Partner'));
      const text = escapeHtml(m.text || m.body || '');
      return `
        <div class="ingame-bubble ${isMe ? 'mine' : 'theirs'}">
          <span class="ingame-author">${author}</span>
          <div class="ingame-text">${text}</div>
        </div>
      `;
    }).join('');

    list.scrollTop = list.scrollHeight;
  }

  setupDraggable(element, handle) {
    if (!element || !handle) return;
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let initialLeft = 0;
    let initialTop = 0;

    const onMouseDown = (e) => {
      isDragging = true;
      startX = e.clientX || (e.touches && e.touches[0].clientX);
      startY = e.clientY || (e.touches && e.touches[0].clientY);
      const rect = element.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
      document.addEventListener('touchmove', onMouseMove);
      document.addEventListener('touchend', onMouseUp);
    };

    const onMouseMove = (e) => {
      if (!isDragging) return;
      const curX = e.clientX || (e.touches && e.touches[0].clientX);
      const curY = e.clientY || (e.touches && e.touches[0].clientY);
      const dx = curX - startX;
      const dy = curY - startY;

      element.style.left = `${Math.max(10, Math.min(window.innerWidth - 300, initialLeft + dx))}px`;
      element.style.top = `${Math.max(10, Math.min(window.innerHeight - 200, initialTop + dy))}px`;
      element.style.right = 'auto';
      element.style.bottom = 'auto';
    };

    const onMouseUp = () => {
      isDragging = false;
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('touchmove', onMouseMove);
      document.removeEventListener('touchend', onMouseUp);
    };

    handle.addEventListener('mousedown', onMouseDown);
    handle.addEventListener('touchstart', onMouseDown);
  }
}
