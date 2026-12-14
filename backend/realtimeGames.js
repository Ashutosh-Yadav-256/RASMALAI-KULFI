import crypto from 'node:crypto';
import { SYNC_OR_SINK_QUESTIONS, HOW_WELL_DO_YOU_KNOW_ME_PACK, SAME_PAGE_SCENARIOS,
  THIS_OR_THAT_CARDS, NEVER_HAVE_I_EVER, DAILY_QUESTIONS, DRAW_PROMPTS,
  OUR_STORY_PROMPTS, DATE_NIGHT_ROULETTE_ACTIVITIES, SECRET_SIDE_QUESTS_PACK,
  DECODE_MY_MOOD_CONFIG } from '../frontend/questionsData.js';

export const LIVE_GAMES = new Set(['bite_and_dash', 'how_well_know_me', 'same_page', 'sync_or_sink',
  'this_or_that', 'never_have_i_ever', 'connect_four', 'snatch_the_fries', 'can_you_draw_this',
  'our_story', 'daily_questions', 'date_night_roulette', 'secret_side_quests', 'decode_my_mood']);
const banks = { sync_or_sink: SYNC_OR_SINK_QUESTIONS, how_well_know_me: HOW_WELL_DO_YOU_KNOW_ME_PACK,
  same_page: SAME_PAGE_SCENARIOS, this_or_that: THIS_OR_THAT_CARDS, never_have_i_ever: NEVER_HAVE_I_EVER,
  daily_questions: DAILY_QUESTIONS };
const fail = (message, code = 'INVALID_ACTION', statusCode = 400) => { throw Object.assign(new Error(message), { code, statusCode }); };
const pick = list => structuredClone(list[crypto.randomInt(list.length)]);
function promptFor(key, round = 1) {
  if (key === 'bite_and_dash') return { question: 'Rock, paper, scissors — winner takes a bite!', options: ['Rock', 'Paper', 'Scissors'] };
  if (key === 'can_you_draw_this') return { question: 'Draw the secret prompt for your partner', secret: pick(DRAW_PROMPTS) };
  if (key === 'our_story') { const p = pick(OUR_STORY_PROMPTS); return { question: p.starter, genre: p.genre, twists: p.twists }; }
  if (key === 'date_night_roulette') return { question: 'Spin for your next date night' };
  if (key === 'secret_side_quests') { const p = pick(SECRET_SIDE_QUESTS_PACK); return { question: p.title, description: p.description }; }
  if (key === 'decode_my_mood') return { question: 'Share how you feel', options: DECODE_MY_MOOD_CONFIG.moods.map(m => m.label) };
  if (!banks[key]) return { question: key === 'connect_four' ? 'Connect Four' : 'Snatch The Fries' };
  const p = key === 'sync_or_sink' ? pick(banks[key]) : structuredClone(banks[key][(round - 1) % banks[key].length]);
  if (key === 'this_or_that') return { question: 'Which would you choose?', options: [p.optionA, p.optionB] };
  if (key === 'never_have_i_ever') return { question: typeof p === 'string' ? p : p.text || p.statement, options: ['I have', 'Never'] };
  return { question: p.question || p.scenario, predictQuestion: p.predictQuestion, options: p.options };
}
function initial(key, players) {
  return { key, players, totalRounds: ['how_well_know_me', 'same_page', 'this_or_that', 'never_have_i_ever'].includes(key) ? banks[key].length : 1, round: 1, version: 1, status: 'active', phase: 'playing',
    prompt: promptFor(key), answers: {}, scores: Object.fromEntries(players.map(p => [p.id, 0])),
    board: Array.from({ length: 6 }, () => Array(7).fill(0)), turn: players[0].id,
    strokes: [], strokeColors: [], story: [], winner: null, readyAt: null, nextVotes: [], restartVotes: [], epoch: 0, matches: 0, event: 'started' };
}
function text(value, max = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail('Enter a non-empty answer within the length limit');
  return value.trim();
}
function choice(value, options) {
  if (!Number.isInteger(value) || value < 0 || value >= options.length) fail('Invalid choice');
  return value;
}
function reduce(s, actor, action, data, now) {
  const index = s.players.findIndex(p => p.id === actor);
  const other = s.players[1 - index].id;
  if (action === 'pause') { if (s.status !== 'active') fail('Game is not active'); s.status = 'paused'; return; }
  if (action === 'resume') { if (s.status !== 'paused') fail('Game is not paused'); s.status = 'active'; s.readyAt = null; return; }
  if (action === 'restart') {

    s.restartVotes = [...new Set([...(s.restartVotes || []), actor])];
    if (s.restartVotes.length === 2) {
      const version = s.version, epoch = (s.epoch || 0) + 1, fresh = initial(s.key, s.players);
      for (const key of Object.keys(s)) delete s[key];
      Object.assign(s, fresh, { version, epoch });
    }
    return;
  }
  if (s.status !== 'active') fail('Game is paused or complete');
  if (action === 'next') {
    if (s.phase !== 'revealed') fail('Round is not complete');
    s.nextVotes = [...new Set([...s.nextVotes, actor])];
    if (s.nextVotes.length === 2) {
      s.round++; s.phase = 'playing'; s.answers = {}; s.prompt = promptFor(s.key, s.round);
      s.nextVotes = []; s.strokes = []; s.strokeColors = []; s.readyAt = null;
      s.turn = s.players[(s.round - 1) % 2].id;
    }
    return;
  }
  if (s.phase === 'revealed') fail('Continue to the next round first');
  if (s.key === 'connect_four') {
    if (action !== 'drop' || s.turn !== actor) fail('Wait for your turn');
    const col = choice(data.column, Array(7));
    let row = 5; while (row >= 0 && s.board[row][col]) row--;
    if (row < 0) fail('Column is full');
    const disc = index + 1; s.board[row][col] = disc;
    for (const [dy, dx] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      let count = 1;
      for (const dir of [-1, 1]) {
        for (let n = 1; n < 4; n++) {
          if (s.board[row + dy * n * dir]?.[col + dx * n * dir] !== disc) break;
          count++;
        }
      }
      if (count >= 4) { s.status = 'completed'; s.winner = actor; s.scores[actor] = 1; }
    }
    if (!s.board[0].includes(0)) s.status = 'completed';
    s.turn = other;
    return;
  }
  if (s.key === 'snatch_the_fries') {
    if (action === 'ready') { if (s.readyAt) fail('Round already started'); s.readyAt = now + 1800 + crypto.randomInt(3000); return; }
    if (action !== 'snatch' || !s.readyAt || now < s.readyAt) fail('Wait for the fries');
    s.scores[actor]++; s.winner = actor; s.phase = 'revealed'; s.readyAt = null;
    if (s.scores[actor] === 3) s.status = 'completed';
    return;
  }
  if (s.key === 'can_you_draw_this') {
    if (action === 'stroke') {
      if (actor !== s.turn) fail('Only the drawer can draw');
      if (s.strokes.length >= 2000) fail('Drawing is full; clear the canvas');
      const points = data.points;
      if (!Array.isArray(points) || points.length < 1 || points.length > 100 || points.some(p => !Array.isArray(p) || p.length !== 2 || p.some(n => !Number.isFinite(n) || n < 0 || n > 1))) fail('Invalid drawing points');
      const color = data.color || '#32305a';
      if (!/^#[0-9a-f]{6}$/i.test(color)) fail('Invalid drawing color');
      s.strokes.push(points); (s.strokeColors ||= []).push(color); return;
    }
    if (action === 'clear' && actor === s.turn) { s.strokes = []; s.strokeColors = []; return; }
    if (action !== 'guess' || actor === s.turn) fail('Only your partner can guess');
    s.lastGuess = text(data.text, 100);
    if (s.lastGuess.toLowerCase() === s.prompt.secret.toLowerCase()) {
      s.players.forEach(p => s.scores[p.id] += 40); s.phase = 'revealed';
      s.status = 'completed';
    }
    return;
  }
  if (s.key === 'our_story') {
    if (action === 'finish') { if (s.story.length < 2) fail('Add both players’ sentences first'); s.status = 'completed'; return; }
    if (action === 'twist') { if (s.story.length >= 1000) fail('Story is full'); s.story.push({ actor: 'twist', text: pick(s.prompt.twists) }); return; }
    if (action !== 'answer' || actor !== s.turn) fail('Wait for your turn');
    if (s.story.length >= 1000) fail('Story is full; save it and start another');
    s.story.push({ actor, text: text(data.text, 300) }); s.turn = other;
    return;
  }
  if (s.key === 'secret_side_quests' && action === 'skip') { s.prompt = promptFor(s.key); s.answers = {}; return; }
  if (s.key === 'date_night_roulette' && (action === 'spin' || action === 'reroll')) {
    if (Object.keys(s.answers).length) fail('A player has already accepted this date');
    const filters = data.filters || {};
    for (const [key, value] of Object.entries(filters)) {
      if (!['time','budget','setting','energy'].includes(key) || typeof value !== 'string' || value.length > 30) fail('Invalid date filter');
    }
    const matches = DATE_NIGHT_ROULETTE_ACTIVITIES.filter(a => Object.entries(filters).every(([k,v]) => v === 'all' || a[k] === v));
    if (!matches.length) fail('No dates match these filters. Try another combination');
    const pool = [...matches], picks = [];
    while (pool.length && picks.length < 3) picks.push(pool.splice(crypto.randomInt(pool.length), 1)[0]);
    s.filters = filters; s.datePicks = picks; s.activity = picks[0]; return;
  }
  if (s.key === 'date_night_roulette' && action === 'choose') {
    if (Object.keys(s.answers).length) fail('A player has already accepted this date');
    const selected = choice(data.choice, s.datePicks || []);
    s.activity = s.datePicks[selected]; return;
  }
  if (action !== 'answer') fail('Unsupported action');
  if (s.key === 'how_well_know_me' && actor !== s.turn && !Object.hasOwn(s.answers, s.turn)) fail('Wait for your partner to lock their secret');
  if (Object.hasOwn(s.answers, actor)) fail('Your answer is already locked');
  if (s.key === 'daily_questions') s.answers[actor] = text(data.text);
  else if (s.key === 'date_night_roulette' || s.key === 'secret_side_quests') {
    if (s.key === 'date_night_roulette' && !s.activity) fail('Spin first');
    s.answers[actor] = 'Done';
  } else if (s.key === 'decode_my_mood') {
    const mood = choice(data.choice, s.prompt.options);
    const support = choice(data.support ?? 0, DECODE_MY_MOOD_CONFIG.supportOptions);
    s.answers[actor] = `${s.prompt.options[mood]} — ${DECODE_MY_MOOD_CONFIG.supportOptions[support].label}`;
  } else s.answers[actor] = choice(data.choice, s.prompt.options || []);
  if (Object.keys(s.answers).length < 2) return;
  const [a, b] = s.players.map(p => s.answers[p.id]);
  if (a === b) s.matches = (s.matches || 0) + 1;
  s.phase = 'revealed';
  if (s.key === 'bite_and_dash') {
    const winner = a === b ? null : ((a - b + 3) % 3 === 1 ? s.players[0].id : s.players[1].id);
    s.winner = winner; if (winner) s.scores[winner]++;
    if (winner && s.scores[winner] === 3) s.status = 'completed';
  } else {
    const reward = { sync_or_sink: 50, how_well_know_me: 40, same_page: 35, daily_questions: 30, secret_side_quests: 30 }[s.key] || 0;
    if (a === b || ['daily_questions', 'secret_side_quests'].includes(s.key)) s.players.forEach(p => s.scores[p.id] += reward);
    if (s.round === s.totalRounds || ['daily_questions', 'secret_side_quests', 'decode_my_mood', 'date_night_roulette'].includes(s.key)) s.status = 'completed';
  }
}

export class RealtimeGames {
  constructor(db) {
    this.db = db;
    db.db.exec(`CREATE TABLE IF NOT EXISTS realtime_games (
      id TEXT PRIMARY KEY REFERENCES game_sessions(id) ON DELETE CASCADE,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      game_key TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, state_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS realtime_commands (
      session_id TEXT NOT NULL REFERENCES realtime_games(id) ON DELETE CASCADE,
      actor TEXT NOT NULL, command_id TEXT NOT NULL, request_json TEXT NOT NULL,
      PRIMARY KEY(session_id, actor, command_id));`);
  }
  start(roomId, actor, key, id) {
    this.db.assertRoomMembership(roomId, actor);
    const players = this.db.db.prepare("SELECT id, display_name AS name FROM participants WHERE room_id=? AND revoked_at IS NULL ORDER BY CASE role WHEN 'host' THEN 0 ELSE 1 END").all(roomId);
    if (players.length !== 2) fail('Both players must join first');
    const state = initial(key, players);
    this.db.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.db.prepare('UPDATE realtime_games SET active=0 WHERE room_id=?').run(roomId);
      this.db.db.prepare('INSERT INTO realtime_games(id,room_id,game_key,state_json) VALUES(?,?,?,?)').run(id, roomId, key, JSON.stringify(state));
      this.db.db.exec('COMMIT');
    } catch (e) { this.db.db.exec('ROLLBACK'); throw e; }
  }
  get(id, actor) {
    const row = this.db.db.prepare('SELECT * FROM realtime_games WHERE id=?').get(id);
    if (!row) fail('Game not found', 'NOT_FOUND', 404);
    this.db.assertRoomMembership(row.room_id, actor);
    const state = JSON.parse(row.state_json);
    if (state.phase !== 'revealed' && state.status !== 'completed') {
      state.locked = Object.keys(state.answers);
      if (state.key !== 'decode_my_mood') state.answers = Object.fromEntries(Object.entries(state.answers).filter(([p]) => p === actor));
      if (state.key === 'can_you_draw_this' && state.turn !== actor) delete state.prompt.secret;
    }
    return { ...state, id, roomId: row.room_id, active: !!row.active, authoritative: LIVE_GAMES.has(state.key), serverTime: Date.now() };
  }
  current(roomId, actor) {
    const row = this.db.db.prepare('SELECT id FROM realtime_games WHERE room_id=? AND active=1').get(roomId);
    return row ? this.get(row.id, actor) : null;
  }
  linkDedicated(roomId, key, path) {
    const row = this.db.db.prepare('SELECT id,state_json FROM realtime_games WHERE room_id=? AND active=1 AND game_key=?').get(roomId, key);
    if (!row) return;
    const state = JSON.parse(row.state_json);
    if (state.dedicatedPath === path) return;
    state.dedicatedPath = path;
    this.db.db.prepare('UPDATE realtime_games SET state_json=? WHERE id=?').run(JSON.stringify(state), row.id);
  }
  apply(id, actor, command) {
    if (typeof command.commandId !== 'string' || !/^[\w-]{1,100}$/.test(command.commandId)) fail('A unique command ID is required');
    const request = JSON.stringify({ action: command.action, data: command.data || {}, version: command.version });
    this.db.db.exec('BEGIN IMMEDIATE');
    try {
      const row = this.db.db.prepare('SELECT * FROM realtime_games WHERE id=?').get(id);
      if (!row) fail('Game not found', 'NOT_FOUND', 404);
      this.db.assertRoomMembership(row.room_id, actor);
      const prior = this.db.db.prepare('SELECT request_json FROM realtime_commands WHERE session_id=? AND actor=? AND command_id=?').get(id, actor, command.commandId);
      if (prior) {
        if (prior.request_json !== request) fail('Command ID reused with a different action', 'COMMAND_CONFLICT', 409);
        this.db.db.exec('COMMIT'); return { duplicate: true, snapshot: this.get(id, actor) };
      }
      if (!row.active) fail('This session has ended', 'SESSION_ENDED', 409);
      const s = JSON.parse(row.state_json);
      if (command.version !== s.version) fail('State changed; review the latest state and retry', 'STALE_VERSION', 409);
      if (command.action === 'close') row.active = 0;
      else {
        if (!LIVE_GAMES.has(s.key)) fail('Use the dedicated game endpoint');
        reduce(s, actor, command.action, command.data || {}, Date.now());
      }
      s.version++; s.event = command.action; s.actor = actor;
      this.db.db.prepare('UPDATE realtime_games SET state_json=?,active=? WHERE id=?').run(JSON.stringify(s), row.active, id);
      this.db.db.prepare('INSERT INTO realtime_commands VALUES(?,?,?,?)').run(id, actor, command.commandId, request);
      this.db.db.exec('COMMIT');
      return { duplicate: false, snapshot: this.get(id, actor) };
    } catch (e) { if (this.db.db.isTransaction) this.db.db.exec('ROLLBACK'); throw e; }
  }
}
