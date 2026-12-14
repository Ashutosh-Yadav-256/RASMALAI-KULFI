import { DATE_NIGHT_ROULETTE_ACTIVITIES, DECODE_MY_MOOD_CONFIG } from './questionsData.js';

export class LiveGame {
  constructor(manager) { this.gm = manager; this.app = manager.app; this.pending = null; }
  async start(snapshot) {
    this.close();
    this.snapshot = null;
    this.id = snapshot.id;
    this.update(snapshot);
    this.poll = setInterval(() => this.refresh(), 3000);
  }
  close() { clearInterval(this.poll); clearInterval(this.countdown); this.id = null; this.pending = null; }
  async refresh() {
    const id = this.id;
    if (!id) return;
    try {
      const res = await fetch(`/api/games/live/${encodeURIComponent(id)}`, { headers: this.headers });
      if (res.ok && this.id === id) this.update(await res.json());
    } catch {  }
  }
  get headers() { return { 'Content-Type': 'application/json', Authorization: `Bearer ${this.app.state.room.sessionToken}` }; }
  update(snapshot) {
    if (snapshot.id !== this.id || (this.snapshot && snapshot.version <= this.snapshot.version)) return;
    if (!snapshot.active) {
      if (snapshot.actor !== this.app.state.room.participantId) this.app.addNotification({ type: 'game', eventId: `${snapshot.id}:${snapshot.version}`, title: 'Partner left the game', body: 'This shared game has ended.' });
      this.gm.close(false); return;
    }
    const previous = this.snapshot;
    this.snapshot = snapshot;

    const ledger = this.app.state.liveRewards ||= {};
    const rewardKey = `${snapshot.id}:${snapshot.epoch || 0}`;
    const priorReward = ledger[rewardKey] || { points: 0, played: false };
    const rewardGames = ['sync_or_sink','how_well_know_me','same_page','daily_questions','secret_side_quests','can_you_draw_this'];
    const points = rewardGames.includes(snapshot.key) ? snapshot.scores[this.app.state.room.participantId] || 0 : 0;
    if (points > priorReward.points) this.app.state.gems = (this.app.state.gems || 0) + points - priorReward.points;
    if (snapshot.status === 'completed' && !priorReward.played) this.app.state.gamesPlayed = (this.app.state.gamesPlayed || 0) + 1;
    ledger[rewardKey] = { points, played: priorReward.played || snapshot.status === 'completed' };
    this.app.saveState();
    this.serverOffset = snapshot.serverTime - Date.now();
    const roundCompleted = previous?.phase !== 'revealed' && snapshot.phase === 'revealed';
    if (previous && (snapshot.actor !== this.app.state.room.participantId || snapshot.status === 'completed' || roundCompleted) && snapshot.event !== 'stroke') {
      this.app.addNotification({ type: 'game', eventId: `${snapshot.id}:${snapshot.version}`,
        title: snapshot.status === 'completed' ? 'Game completed' : roundCompleted ? 'Round completed' : ({ pause: 'Game paused', resume: 'Game resumed', next: 'Round ready', restart: 'Rematch requested', answer: 'Partner answered' }[snapshot.event] || 'Game updated'),
        body: snapshot.status === 'completed' ? 'Your shared results are ready.' : 'Your partner’s action has been saved.' });
    }
    this.render();
  }
  async command(action, data = {}) {
    if (this.busy || !this.id) return false;
    if (this.pending && action !== this.pending.action) {
      const status = this.gm.container.querySelector('#live-action-status');
      if (status) status.textContent = 'Retry the previous action before starting another action.';
      return false;
    }
    const command = this.pending || { action, data, commandId: crypto.randomUUID(), version: this.snapshot.version };
    this.pending = command; this.busy = true;
    const id = this.id;
    try {
      const res = await fetch(`/api/games/live/${encodeURIComponent(id)}/commands`, {
        method: 'POST', headers: this.headers, body: JSON.stringify(command)
      });
      const result = await res.json();
      if (this.id !== id) return;
      if (!res.ok) {
        this.pending = null;
        await this.refresh();
        throw new Error(result.message || 'Action rejected');
      }
      this.pending = null; this.update(result.snapshot);
      return true;
    } catch (error) {
      if (this.id !== id) return;
      const status = this.gm.container.querySelector('#live-action-status');
      if (status) {
        status.textContent = this.pending ? 'Connection interrupted. Retry to check whether your action was saved.' : error.message;
        if (this.pending) {
          const retry = document.createElement('button'); retry.className = 'btn btn-secondary'; retry.textContent = 'Retry action';
          retry.onclick = () => this.command(action, data); status.appendChild(retry);
        }
      }
      return false;
    } finally { this.busy = false; }
  }
  render() {
    clearInterval(this.countdown);
    const s = this.snapshot, me = this.app.state.room.participantId;
    const esc = value => this.app.escapeHtml(String(value ?? ''));
    const btn = (action, label, disabled = false) => `<button class="btn btn-primary" data-live-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
    const finished = s.status === 'completed', revealed = s.phase === 'revealed';
    let body = '';
    if (s.status === 'paused') body = '<p>The game is paused.</p>' + btn('resume', 'Resume');
    else if (s.key === 'connect_four') {
      body = `<p>${finished ? (s.winner ? esc(s.players.find(p => p.id === s.winner).name) + ' wins!' : 'Draw!') : esc(s.players.find(p => p.id === s.turn).name) + '’s turn'}</p>
        <div class="c4-board">${s.board.map(row => `<div class="c4-row">${row.map((cell, col) => `<button class="c4-cell" data-column="${col}" aria-label="Drop in column ${col + 1}" ${finished || s.turn !== me ? 'disabled' : ''}><span class="c4-disc ${cell === 1 ? 'disc-red' : cell === 2 ? 'disc-yellow' : ''}"></span></button>`).join('')}</div>`).join('')}</div>`;
    } else if (s.key === 'can_you_draw_this') {
      body = `<p>${s.turn === me || revealed || finished ? 'Secret prompt: ' + esc(s.prompt.secret) : 'Guess what your partner is drawing'}</p>
        <canvas id="live-drawing" width="600" height="360" style="width:100%;max-width:600px;background:white;touch-action:none;border-radius:16px"></canvas>
        ${!finished && !revealed ? s.turn === me ? '<label>Ink <input id="live-ink" type="color" value="#32305a"></label>' + btn('clear', 'Clear') : '<input id="live-text" maxlength="100" aria-label="Your guess">' + btn('guess', 'Submit guess') : ''}
        <p>${s.lastGuess ? 'Last guess: ' + esc(s.lastGuess) : ''}</p>`;
    } else if (s.key === 'snatch_the_fries') {
      body = revealed || finished ? `<p>${esc(s.players.find(p => p.id === s.winner)?.name)} snatched the fry!</p>` : s.readyAt ? '<p id="live-countdown">Wait for the fries…</p>' + btn('snatch', 'Snatch!', true) : btn('ready', 'Start round');
    } else if (s.key === 'our_story') {
      body = s.story.map(line => `<p><strong>${esc(s.players.find(p => p.id === line.actor)?.name || 'Plot twist')}:</strong> ${esc(line.text)}</p>`).join('');
      if (!finished) body += s.turn === me ? '<textarea id="live-text" maxlength="300" aria-label="Next sentence"></textarea>' + btn('answer', 'Add sentence') : '<p>Waiting for your partner’s sentence…</p>';
      if (!finished) body += btn('twist', 'Surprise plot twist') + btn('finish', 'Finish story', s.story.length < 2);
    } else if (revealed || finished) {
      body = s.players.map(p => `<div class="compare-box"><strong>${esc(p.name)}</strong>: ${esc(s.prompt.options?.[s.answers[p.id]] ?? s.answers[p.id])}</div>`).join('');
    } else if (s.key === 'date_night_roulette') {
      body = s.activity ? (s.datePicks || [s.activity]).map((a,i) => `<button class="option-card" data-date-choice="${i}" ${s.locked?.length ? 'disabled' : ''}>${a.id === s.activity.id ? '[Selected] ' : ''}${esc(a.title)}</button>`).join('') + `<h3>${esc(s.activity.title)}</h3><p>${esc(s.activity.description)}</p>` + btn('answer', 'Let’s do it', (s.locked || []).includes(me)) + btn('reroll', 'Spin again', !!s.locked?.length) :
        ['time','budget','setting','energy'].map(k => `<label>${k}<select data-date-filter="${k}"><option value="all">Any</option>${[...new Set(DATE_NIGHT_ROULETTE_ACTIVITIES.map(a => a[k]))].map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}</select></label>`).join('') + btn('spin', 'Spin the wheel');
    } else if (s.key === 'secret_side_quests') {
      body = `<p>${esc(s.prompt.description)}</p>` + btn('answer', 'Quest completed', (s.locked || []).includes(me)) + btn('skip', 'Give us another quest', !!s.locked?.length);
    } else if (s.key === 'decode_my_mood' && !(s.locked || []).includes(me)) {
      body = `<label>Your mood<select id="live-mood">${s.prompt.options.map((o,i) => `<option value="${i}">${esc(o)}</option>`).join('')}</select></label><label>Preferred support<select id="live-support">${DECODE_MY_MOOD_CONFIG.supportOptions.map((o,i) => `<option value="${i}">${esc(o.label)}</option>`).join('')}</select></label><button class="btn btn-primary" id="live-share-mood">Share with partner</button><button class="btn btn-secondary" id="live-private">Save privately on this device</button>`;
    } else if (s.key === 'how_well_know_me' && s.turn !== me && !(s.locked || []).includes(s.turn)) {
      body = '<p>Waiting for your partner to lock their secret answer…</p>';
    } else if ((s.locked || []).includes(me)) {
      body = '<p>Your answer is locked. Waiting for your partner…</p>';
    } else if (s.key === 'daily_questions') {
      body = '<textarea id="live-text" maxlength="1000" aria-label="Your answer"></textarea>' + btn('answer', 'Lock answer');
    } else {
      body = `<div class="options-grid">${(s.prompt.options || []).map((o, i) => `<button class="option-card" data-choice="${i}">${esc(o)}</button>`).join('')}</div>`;
    }
    this.gm.container.innerHTML = `<div class="game-view live-game" data-session-id="${esc(s.id)}" data-version="${s.version}">
      <div class="game-header-tag"><span class="badge">Live • Round ${s.round}</span><span class="badge">${esc(s.status)}</span></div>
      <h2 class="game-title">${esc(s.key === 'how_well_know_me' && s.turn !== me && !revealed ? s.prompt.predictQuestion || s.prompt.question : s.prompt.question)}</h2>
      <div class="snatch-scoreboard">${s.players.map(p => `<div class="score-pill">${esc(p.name)}: <strong data-score-player="${esc(p.id)}">${s.scores[p.id]}</strong></div>`).join('')}</div>
      ${body}${s.key === 'decode_my_mood' && !finished ? s.players.filter(p => p.id !== me && s.answers[p.id]).map(p => `<p><strong>${esc(p.name)}:</strong> ${esc(s.answers[p.id])}</p>`).join('') : ''}${s.key === 'this_or_that' && finished ? `<p>Couple harmony: ${Math.round((s.matches || 0) / s.totalRounds * 100)}%</p>` : ''}
      ${(revealed || finished || s.key === 'our_story') ? '<button class="btn btn-secondary" id="live-save-moment">Save to Moments</button>' : ''}<p id="live-action-status" role="status"></p>
      <div class="result-actions">${finished ? '<h3>Final results</h3>' + btn('restart', 'Request rematch', (s.restartVotes || []).includes(me)) : revealed ? btn('next', 'Next round', s.nextVotes.includes(me)) : s.status === 'active' ? btn('pause', 'Pause') : ''}
      ${btn('close', 'Exit game')}</div></div>`;
    this.gm.container.querySelectorAll('[data-live-action]').forEach(b => b.onclick = () => this.command(b.dataset.liveAction, { text: this.gm.container.querySelector('#live-text')?.value, filters: Object.fromEntries([...this.gm.container.querySelectorAll('[data-date-filter]')].map(e => [e.dataset.dateFilter, e.value])) }));
    this.gm.container.querySelectorAll('[data-choice]').forEach(b => b.onclick = () => this.command('answer', { choice: Number(b.dataset.choice), support: Number(this.gm.container.querySelector('#live-support')?.value || 0) }));
    this.gm.container.querySelectorAll('[data-date-choice]').forEach(b => b.onclick = () => this.command('choose', { choice: Number(b.dataset.dateChoice) }));
    const shareMood = this.gm.container.querySelector('#live-share-mood');
    if (shareMood) shareMood.onclick = () => this.command('answer', { choice: Number(this.gm.container.querySelector('#live-mood').value), support: Number(this.gm.container.querySelector('#live-support').value) });
    const privateButton = this.gm.container.querySelector('#live-private');
    if (privateButton) privateButton.onclick = () => {
      const choice = Number(this.gm.container.querySelector('#live-mood').value);
      const logs = this.app.state.privateMoodLog ||= [];
      logs.push({ mood: s.prompt.options[choice], support: DECODE_MY_MOOD_CONFIG.supportOptions[Number(this.gm.container.querySelector('#live-support').value)].label, at: Date.now() });
      if (logs.length > 100) logs.shift();
      this.app.saveState(); privateButton.textContent = 'Saved privately on this device';
    };
    const save = this.gm.container.querySelector('#live-save-moment');
    if (save) save.onclick = async () => {
      save.disabled = true;
      const saved = await this.app.saveMomentToJournal({ sourceType: s.key, title: s.prompt.question,
        content: { activity: s.activity, story: s.story, answers: s.answers, scores: s.scores, sessionId: s.id }, tags: 'game,shared' });
      save.textContent = saved?.id?.startsWith('local_') ? 'Saved on this device; shared save unavailable' : 'Saved to Moments';
    };
    this.gm.container.querySelectorAll('[data-column]').forEach(b => b.onclick = () => this.command('drop', { column: Number(b.dataset.column) }));
    if (s.key === 'can_you_draw_this') this.drawCanvas();
    if (s.readyAt && !revealed && !finished && s.status === 'active') {
      const tick = () => {
        const ready = Date.now() + this.serverOffset >= s.readyAt;
        const button = this.gm.container.querySelector('[data-live-action="snatch"]');
        if (button) button.disabled = !ready;
        const status = this.gm.container.querySelector('#live-countdown');
        if (status) status.textContent = ready ? 'SNATCH NOW!' : 'Wait for the fries…';
      };
      tick(); this.countdown = setInterval(tick, 50);
    }
  }
  drawCanvas() {
    const canvas = this.gm.container.querySelector('#live-drawing'); if (!canvas) return;
    const ctx = canvas.getContext('2d'); ctx.strokeStyle = '#32305a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    const draw = (points, color = '#32305a') => { ctx.strokeStyle = color; ctx.beginPath(); points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * 600, y * 360)); ctx.stroke(); };
    this.snapshot.strokes.forEach((points,i) => draw(points, this.snapshot.strokeColors?.[i]));
    if (this.snapshot.turn !== this.app.state.room.participantId || this.snapshot.phase === 'revealed') return;
    let points = null, color;
    const point = e => { const r = canvas.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    canvas.onpointerdown = e => { color = this.gm.container.querySelector('#live-ink').value; points = [point(e)]; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => { if (points && points.length < 100) { points.push(point(e)); draw(points, color); } };
    canvas.onpointerup = () => { if (points) this.command('stroke', { points, color }); points = null; };
  }
}
