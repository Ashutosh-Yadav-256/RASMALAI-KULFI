import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OBJECT_GUESS_CATALOG, getObjectById, getRandomDistinctPair } from './data/object_guess_catalog.js';
import { validateGuess, normalizeGuess } from '../frontend/guessEngine.js';
import { validateNumberInput, evaluateGuess, calculateRemainingRange, CLUES, UI_COPY } from '../frontend/guessNumberEngine.js';
import {
  validateCellInput,
  getCellConflicts,
  isBoardComplete,
  generateHint,
  getPuzzleById,
  getRandomPuzzleByDifficulty,
  PUZZLE_CATALOG,
  DIFFICULTIES,
  MODES,
  UI_COPY as SUDOKU_UI_COPY
} from '../frontend/miniSudokuEngine.js';
import {
  GOLF_COURSES,
  getCourseById,
  createInitialBall,
  simulateFullShot,
  validateShotParams,
  getNextPlayerId,
  isHoleComplete,
  getHoleResult,
  getMatchResult,
  GOLF_MODES,
  GOLF_PHASES,
  BALL_STATES,
  MAX_STROKES_CAP
} from '../frontend/alooGolfEngine.js';
import {
  CHESS_PRESETS,
  STARTING_FEN,
  applyChessMove,
  calculateClocks,
  getCapturedPieces,
  createChessInstance
} from '../frontend/speedChessEngine.js';
import {
  selectPhrase,
  maskRoundSnapshot,
  normalizeGuess as normalizeHangmanGuess,
  isPhraseSolved,
  getUnrevealedLetters,
  MAX_MISTAKES as HANGMAN_MAX_MISTAKES,
  MAX_HINTS as HANGMAN_MAX_HINTS
} from '../frontend/loveHangmanEngine.js';
import {
  generateSeededLayout,
  getGridDimensions,
  calculateBoardGeometry,
  isWithinSnapTolerance,
  evaluatePiecePlacement,
  isPuzzleCompleted,
  computePuzzleStats,
  getJigsawPuzzleById
} from '../frontend/coupleJigsawEngine.js';
import {
  BOARD_CONSTANTS as LUDO_BOARD_CONSTANTS,
  getLegalMoves as getLudoLegalMoves,
  checkWinner as checkLudoWinner,
  rollDice as rollLudoDiceRng,
  getGlobalTrackTile,
  isSafeTile
} from '../frontend/ludoDuelEngine.js';
import {
  PENALTY_ZONES,
  isValidZone,
  resolveKickOutcome,
  getKickRoles,
  evaluateMatchProgress,
  calculateAiChoice
} from '../frontend/penaltyShootoutEngine.js';
import {
  BASKETBALL_RULES,
  SHOT_OUTCOMES,
  OUTCOME_DETAILS,
  validateAndNormalizeInput,
  resolveShotOutcome,
  getActiveShooter,
  evaluateMatchProgress as evaluateBasketballProgress,
  calculateAiShot
} from '../frontend/basketballRivalryEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateCryptoToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex');
}

const ALLOWED_AVATARS = new Set([
  'felt-hoodie', 'joyful-girl', 'plush-heart-gesture', 'needle-felt-heart',
  'felt-boy', 'plush-finger-heart', 'plush-boy-peace', 'winking-plush',
  'plush-boy-thumbs', 'felt-girl-waving',
  'Cheerful Felt Hoodie Avatar.png', 'Joyful Felt Girl Badge.png',
  'Cute Plush Heart Gesture Avatar.png', 'Needle-Felt Heart Gesture Avatar.png',
  'Cute Felt Boy Avatar Badge.png', 'Plush Finger-Heart Avatar Badge.png',
  'Plush Boy Peace Sign Avatar (1).png', 'Winking Plush Avatar Badge.png',
  'Cheerful Plush Boy Thumbs-Up Badge.png', 'Cheerful Felt Girl Waving Badge.png'
]);

export function sanitizeDisplayName(name, defaultName = 'Participant') {
  if (typeof name !== 'string') {
    if (name === null || name === undefined) name = defaultName;
    else name = String(name);
  }
  const trimmed = name.trim();
  if (!trimmed) {
    const err = new Error('Display name is required');
    err.code = 'INVALID_NAME';
    err.statusCode = 400;
    throw err;
  }
  return trimmed.slice(0, 50);
}

export function sanitizeAvatar(avatar) {
  if (!avatar || typeof avatar !== 'string') return null;
  const clean = avatar.trim();
  if (ALLOWED_AVATARS.has(clean)) return clean;
  if (/^[a-zA-Z0-9_\-\. ]{1,60}$/.test(clean) && !clean.includes('..') && !clean.includes('/') && !clean.includes('\\') && !clean.includes('<') && !clean.includes('>')) {
    return clean;
  }
  return null;
}

export class RasmalaiDatabase {
  constructor(dbPath = null) {
    if (dbPath === ':memory:') {
      this.db = new DatabaseSync(':memory:');
    } else {
      const dataDir = path.join(__dirname, 'data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const actualPath = dbPath || path.join(dataDir, 'rasmalai.db');
      this.db = new DatabaseSync(actualPath);
    }

    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  assertRoomMembership(roomId, participantId) {
    if (!roomId || !participantId) {
      const err = new Error('Room ID and Participant ID are required');
      err.code = 'ROOM_ACCESS_DENIED';
      err.statusCode = 403;
      throw err;
    }
    const member = this.db.prepare(`
      SELECT id, role, display_name, avatar FROM participants
      WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(participantId, roomId);

    if (!member) {
      const err = new Error('Participant is not an active member of this room');
      err.code = 'ROOM_ACCESS_DENIED';
      err.statusCode = 403;
      throw err;
    }
    return member;
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL CHECK(status IN ('waiting', 'active', 'closed')) DEFAULT 'waiting',
        relationship_stage TEXT,
        better_half_name TEXT,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        closed_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS participants (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('host', 'guest')),
        display_name TEXT NOT NULL,
        avatar TEXT,
        session_token_hash TEXT NOT NULL UNIQUE,
        joined_at INTEGER NOT NULL,
        revoked_at INTEGER,
        CONSTRAINT unique_room_role UNIQUE(room_id, role)
      );

      CREATE TABLE IF NOT EXISTS invitations (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        claimed_by TEXT REFERENCES participants(id),
        claimed_at INTEGER,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL REFERENCES participants(id),
        client_message_id TEXT NOT NULL,
        sequence_no INTEGER NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        deleted_at INTEGER,
        CONSTRAINT unique_room_client_msg UNIQUE(room_id, client_message_id),
        CONSTRAINT unique_room_seq UNIQUE(room_id, sequence_no)
      );

      CREATE INDEX IF NOT EXISTS idx_messages_room_seq ON messages(room_id, sequence_no);
      CREATE INDEX IF NOT EXISTS idx_participants_session ON participants(session_token_hash);
      CREATE INDEX IF NOT EXISTS idx_invitations_token ON invitations(token_hash);

      CREATE TABLE IF NOT EXISTS game_sessions (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        game_id TEXT NOT NULL,
        game_mode TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('created', 'waiting_for_partner', 'active', 'completed', 'cancelled')) DEFAULT 'active',
        current_round INTEGER NOT NULL DEFAULT 1,
        total_rounds INTEGER NOT NULL DEFAULT 1,
        created_by TEXT NOT NULL REFERENCES participants(id),
        state_version INTEGER NOT NULL DEFAULT 1,
        metadata_json TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS game_rounds (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
        round_index INTEGER NOT NULL,
        prompt_data_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'revealed', 'skipped')) DEFAULT 'pending',
        revealed_at INTEGER,
        created_at INTEGER NOT NULL,
        CONSTRAINT unique_session_round UNIQUE(session_id, round_index)
      );

      CREATE TABLE IF NOT EXISTS game_submissions (
        id TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES game_rounds(id) ON DELETE CASCADE,
        session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        submission_payload_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('submitted', 'skipped')) DEFAULT 'submitted',
        idempotency_key TEXT,
        created_at INTEGER NOT NULL,
        CONSTRAINT unique_round_participant UNIQUE(round_id, participant_id)
      );

      CREATE TABLE IF NOT EXISTS saved_moments (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        creator_id TEXT NOT NULL REFERENCES participants(id),
        source_type TEXT NOT NULL,
        title TEXT NOT NULL,
        content_json TEXT NOT NULL,
        tags TEXT,
        created_at INTEGER NOT NULL,
        deleted_at INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_game_sessions_room ON game_sessions(room_id);
      CREATE INDEX IF NOT EXISTS idx_game_rounds_session ON game_rounds(session_id, round_index);
      CREATE INDEX IF NOT EXISTS idx_game_subs_round ON game_submissions(round_id);
      CREATE INDEX IF NOT EXISTS idx_saved_moments_room ON saved_moments(room_id);

      CREATE TABLE IF NOT EXISTS object_guess_rooms (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        host_participant_id TEXT NOT NULL REFERENCES participants(id),
        guest_participant_id TEXT REFERENCES participants(id),
        status TEXT NOT NULL CHECK(status IN ('waiting_for_partner', 'waiting_for_ready', 'active', 'completed', 'cancelled')) DEFAULT 'waiting_for_partner',
        current_round_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS object_guess_rounds (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES object_guess_rooms(id) ON DELETE CASCADE,
        round_number INTEGER NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('waiting_for_ready', 'active', 'completed', 'cancelled')) DEFAULT 'waiting_for_ready',
        host_ready INTEGER NOT NULL DEFAULT 0,
        guest_ready INTEGER NOT NULL DEFAULT 0,
        winner_participant_id TEXT REFERENCES participants(id),
        started_at INTEGER,
        completed_at INTEGER,
        resolution_version INTEGER NOT NULL DEFAULT 1,
        CONSTRAINT unique_og_room_round_num UNIQUE(room_id, round_number)
      );

      CREATE TABLE IF NOT EXISTS object_guess_assignments (
        id TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES object_guess_rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        object_id TEXT NOT NULL,
        CONSTRAINT unique_og_round_part UNIQUE(round_id, participant_id),
        CONSTRAINT unique_og_round_obj UNIQUE(round_id, object_id)
      );

      CREATE TABLE IF NOT EXISTS object_guess_messages (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES object_guess_rooms(id) ON DELETE CASCADE,
        round_id TEXT NOT NULL REFERENCES object_guess_rounds(id) ON DELETE CASCADE,
        sender_participant_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS object_guess_guesses (
        id TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES object_guess_rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        raw_guess TEXT NOT NULL,
        normalized_guess TEXT NOT NULL,
        result TEXT NOT NULL CHECK(result IN ('correct', 'incorrect')),
        created_at INTEGER NOT NULL,
        request_id TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_og_rooms_couple ON object_guess_rooms(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_og_rounds_room ON object_guess_rounds(room_id);
      CREATE INDEX IF NOT EXISTS idx_og_assignments_round ON object_guess_assignments(round_id);
      CREATE INDEX IF NOT EXISTS idx_og_messages_round ON object_guess_messages(round_id);
      CREATE INDEX IF NOT EXISTS idx_og_guesses_round ON object_guess_guesses(round_id);

      CREATE TABLE IF NOT EXISTS guess_number_rooms (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        host_participant_id TEXT NOT NULL REFERENCES participants(id),
        guest_participant_id TEXT REFERENCES participants(id),
        status TEXT NOT NULL CHECK(status IN ('waiting_for_partner', 'selecting', 'playing', 'completed', 'cancelled')) DEFAULT 'waiting_for_partner',
        current_round_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS guess_number_rounds (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES guess_number_rooms(id) ON DELETE CASCADE,
        round_number INTEGER NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('selecting', 'playing', 'completed', 'cancelled')) DEFAULT 'selecting',
        current_turn_participant_id TEXT REFERENCES participants(id),
        host_secret INTEGER,
        guest_secret INTEGER,
        host_locked INTEGER NOT NULL DEFAULT 0,
        guest_locked INTEGER NOT NULL DEFAULT 0,
        winner_participant_id TEXT REFERENCES participants(id),
        started_at INTEGER,
        completed_at INTEGER,
        resolution_version INTEGER NOT NULL DEFAULT 1,
        CONSTRAINT unique_gn_room_round_num UNIQUE(room_id, round_number)
      );

      CREATE TABLE IF NOT EXISTS guess_number_guesses (
        id TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES guess_number_rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        guess INTEGER NOT NULL,
        clue TEXT NOT NULL CHECK(clue IN ('HIGHER', 'LOWER', 'CORRECT')),
        is_close INTEGER NOT NULL DEFAULT 0,
        sequence INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        request_id TEXT
      );

      CREATE TABLE IF NOT EXISTS guess_number_messages (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES guess_number_rooms(id) ON DELETE CASCADE,
        round_id TEXT NOT NULL REFERENCES guess_number_rounds(id) ON DELETE CASCADE,
        sender_participant_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_gn_rooms_couple ON guess_number_rooms(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_gn_rounds_room ON guess_number_rounds(room_id);
      CREATE INDEX IF NOT EXISTS idx_gn_guesses_round ON guess_number_guesses(round_id);
      CREATE INDEX IF NOT EXISTS idx_gn_messages_round ON guess_number_messages(round_id);

      CREATE TABLE IF NOT EXISTS mini_sudoku_rooms (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        host_participant_id TEXT NOT NULL REFERENCES participants(id),
        guest_participant_id TEXT REFERENCES participants(id),
        puzzle_id TEXT NOT NULL,
        puzzle_version INTEGER NOT NULL DEFAULT 1,
        difficulty TEXT NOT NULL DEFAULT 'easy',
        mode TEXT NOT NULL CHECK(mode IN ('solve_together', 'take_turns')) DEFAULT 'solve_together',
        status TEXT NOT NULL CHECK(status IN ('waiting_for_partner', 'active', 'completed', 'abandoned')) DEFAULT 'waiting_for_partner',
        board TEXT NOT NULL,
        givens TEXT NOT NULL,
        solution TEXT NOT NULL,
        revision INTEGER NOT NULL DEFAULT 0,
        move_count INTEGER NOT NULL DEFAULT 0,
        hint_count INTEGER NOT NULL DEFAULT 0,
        current_turn_participant_id TEXT REFERENCES participants(id),
        started_at INTEGER NOT NULL,
        completed_at INTEGER,
        elapsed_seconds INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mini_sudoku_moves (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES mini_sudoku_rooms(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        cell_index INTEGER NOT NULL,
        value INTEGER,
        previous_value INTEGER,
        revision INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mini_sudoku_messages (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES mini_sudoku_rooms(id) ON DELETE CASCADE,
        sender_participant_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_ms_rooms_couple ON mini_sudoku_rooms(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_ms_moves_room ON mini_sudoku_moves(room_id);
      CREATE INDEX IF NOT EXISTS idx_ms_messages_room ON mini_sudoku_messages(room_id);

      CREATE TABLE IF NOT EXISTS aloo_golf_matches (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        host_participant_id TEXT NOT NULL REFERENCES participants(id),
        guest_participant_id TEXT REFERENCES participants(id),
        mode TEXT NOT NULL CHECK(mode IN ('couple_match', 'shared_potato', 'practice')) DEFAULT 'couple_match',
        status TEXT NOT NULL CHECK(status IN ('waiting_for_partner', 'active', 'completed', 'abandoned')) DEFAULT 'waiting_for_partner',
        phase TEXT NOT NULL CHECK(phase IN ('lobby', 'ready', 'aiming', 'simulating', 'turn_result', 'hole_result', 'match_result', 'paused')) DEFAULT 'ready',
        course_ids TEXT NOT NULL,
        current_course_index INTEGER NOT NULL DEFAULT 0,
        current_turn_participant_id TEXT REFERENCES participants(id),
        turn_number INTEGER NOT NULL DEFAULT 1,
        revision INTEGER NOT NULL DEFAULT 0,
        winner_participant_id TEXT REFERENCES participants(id),
        started_at INTEGER NOT NULL,
        completed_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS aloo_golf_player_scores (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES aloo_golf_matches(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        course_id TEXT NOT NULL,
        hole_index INTEGER NOT NULL,
        strokes INTEGER NOT NULL DEFAULT 0,
        is_holed INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        CONSTRAINT unique_ag_player_hole UNIQUE(match_id, participant_id, hole_index)
      );

      CREATE TABLE IF NOT EXISTS aloo_golf_shots (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES aloo_golf_matches(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        course_id TEXT NOT NULL,
        hole_index INTEGER NOT NULL,
        turn_number INTEGER NOT NULL,
        angle REAL NOT NULL,
        power REAL NOT NULL,
        start_x REAL NOT NULL,
        start_y REAL NOT NULL,
        end_x REAL NOT NULL,
        end_y REAL NOT NULL,
        is_holed INTEGER NOT NULL DEFAULT 0,
        revision INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS aloo_golf_balls (
        match_id TEXT NOT NULL REFERENCES aloo_golf_matches(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        x REAL NOT NULL,
        y REAL NOT NULL,
        vx REAL NOT NULL DEFAULT 0,
        vy REAL NOT NULL DEFAULT 0,
        rotation REAL NOT NULL DEFAULT 0,
        state TEXT NOT NULL DEFAULT 'ready',
        last_safe_x REAL NOT NULL,
        last_safe_y REAL NOT NULL,
        PRIMARY KEY (match_id, participant_id)
      );

      CREATE TABLE IF NOT EXISTS aloo_golf_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES aloo_golf_matches(id) ON DELETE CASCADE,
        sender_participant_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_ag_matches_couple ON aloo_golf_matches(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_ag_scores_match ON aloo_golf_player_scores(match_id);
      CREATE INDEX IF NOT EXISTS idx_ag_shots_match ON aloo_golf_shots(match_id);
      CREATE INDEX IF NOT EXISTS idx_ag_messages_match ON aloo_golf_messages(match_id);

      CREATE TABLE IF NOT EXISTS speed_chess_matches (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK(status IN ('waiting', 'ready', 'active', 'ended', 'abandoned')) DEFAULT 'waiting',
        white_participant_id TEXT REFERENCES participants(id),
        black_participant_id TEXT REFERENCES participants(id),
        preset TEXT NOT NULL DEFAULT 'cozy_blitz',
        initial_time_ms INTEGER NOT NULL DEFAULT 180000,
        increment_ms INTEGER NOT NULL DEFAULT 2000,
        white_remaining_ms INTEGER NOT NULL DEFAULT 180000,
        black_remaining_ms INTEGER NOT NULL DEFAULT 180000,
        active_color TEXT NOT NULL DEFAULT 'w',
        turn_started_at INTEGER,
        position_fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        pending_draw_offer_by TEXT REFERENCES participants(id),
        winner_participant_id TEXT REFERENCES participants(id),
        result_reason TEXT CHECK(result_reason IN ('checkmate', 'timeout', 'resignation', 'draw_agreement', 'stalemate', 'threefold_repetition', 'fifty_move_rule', 'insufficient_material', 'abandoned')),
        version INTEGER NOT NULL DEFAULT 1,
        started_at INTEGER,
        ended_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS speed_chess_moves (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES speed_chess_matches(id) ON DELETE CASCADE,
        ply INTEGER NOT NULL,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        from_sq TEXT NOT NULL,
        to_sq TEXT NOT NULL,
        promotion TEXT,
        san TEXT NOT NULL,
        fen_after TEXT NOT NULL,
        white_remaining_ms INTEGER NOT NULL,
        black_remaining_ms INTEGER NOT NULL,
        client_move_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        CONSTRAINT unique_sc_match_client_move UNIQUE(match_id, client_move_id)
      );

      CREATE TABLE IF NOT EXISTS speed_chess_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES speed_chess_matches(id) ON DELETE CASCADE,
        sender_participant_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sc_matches_couple ON speed_chess_matches(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_sc_moves_match ON speed_chess_moves(match_id);
      CREATE INDEX IF NOT EXISTS idx_sc_messages_match ON speed_chess_messages(match_id);

      CREATE TABLE IF NOT EXISTS love_hangman_rounds (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        created_by TEXT NOT NULL REFERENCES participants(id),
        mode TEXT NOT NULL CHECK(mode IN ('solve_together', 'take_turns')) DEFAULT 'solve_together',
        category_id TEXT NOT NULL DEFAULT 'sweet_things',
        phrase_id TEXT,
        phrase_secret TEXT NOT NULL,
        clue TEXT,
        difficulty TEXT NOT NULL DEFAULT 'easy',
        guessed_letters TEXT NOT NULL DEFAULT '[]',
        mistakes_used INTEGER NOT NULL DEFAULT 0,
        max_mistakes INTEGER NOT NULL DEFAULT 6,
        hints_used INTEGER NOT NULL DEFAULT 0,
        max_hints INTEGER NOT NULL DEFAULT 2,
        active_participant_id TEXT REFERENCES participants(id),
        status TEXT NOT NULL CHECK(status IN ('active', 'solved', 'out_of_chances', 'forfeited')) DEFAULT 'active',
        winner_team TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS love_hangman_guesses (
        id TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES love_hangman_rounds(id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL REFERENCES participants(id),
        letter TEXT NOT NULL,
        is_correct INTEGER NOT NULL,
        mistakes_after INTEGER NOT NULL,
        client_command_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        CONSTRAINT unique_lh_round_client_cmd UNIQUE(round_id, client_command_id)
      );

      CREATE TABLE IF NOT EXISTS love_hangman_messages (
        id TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES love_hangman_rounds(id) ON DELETE CASCADE,
        sender_participant_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_lh_rounds_couple ON love_hangman_rounds(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_lh_guesses_round ON love_hangman_guesses(round_id);
      CREATE INDEX IF NOT EXISTS idx_lh_messages_round ON love_hangman_messages(round_id);

      CREATE TABLE IF NOT EXISTS jigsaw_sessions (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        puzzle_id TEXT NOT NULL,
        difficulty_piece_count INTEGER NOT NULL DEFAULT 24,
        layout_seed TEXT NOT NULL,
        state_version INTEGER NOT NULL DEFAULT 1,
        mode TEXT NOT NULL CHECK(mode IN ('solve_together', 'take_turns')) DEFAULT 'solve_together',
        status TEXT NOT NULL CHECK(status IN ('waiting', 'active', 'completed', 'abandoned')) DEFAULT 'active',
        active_participant_id TEXT REFERENCES participants(id),
        created_by TEXT REFERENCES participants(id),
        started_at INTEGER NOT NULL,
        completed_at INTEGER,
        elapsed_ms INTEGER DEFAULT 0,
        hints_used INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS jigsaw_pieces (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES jigsaw_sessions(id) ON DELETE CASCADE,
        piece_id INTEGER NOT NULL,
        target_index INTEGER NOT NULL,
        x REAL NOT NULL,
        y REAL NOT NULL,
        placement TEXT NOT NULL CHECK(placement IN ('tray', 'board', 'locked')) DEFAULT 'tray',
        placed_by TEXT REFERENCES participants(id),
        updated_at_version INTEGER NOT NULL DEFAULT 1,
        CONSTRAINT unique_session_piece UNIQUE(session_id, piece_id)
      );

      CREATE TABLE IF NOT EXISTS jigsaw_moves (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES jigsaw_sessions(id) ON DELETE CASCADE,
        participant_id TEXT REFERENCES participants(id),
        piece_id INTEGER NOT NULL,
        from_x REAL NOT NULL,
        from_y REAL NOT NULL,
        to_x REAL NOT NULL,
        to_y REAL NOT NULL,
        placement TEXT NOT NULL,
        client_operation_id TEXT UNIQUE,
        state_version_after INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS jigsaw_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES jigsaw_sessions(id) ON DELETE CASCADE,
        sender_participant_id TEXT REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_jigsaw_sessions_room ON jigsaw_sessions(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_jigsaw_pieces_session ON jigsaw_pieces(session_id);
      CREATE INDEX IF NOT EXISTS idx_jigsaw_moves_session ON jigsaw_moves(session_id);
      CREATE INDEX IF NOT EXISTS idx_jigsaw_messages_session ON jigsaw_messages(session_id);

      CREATE TABLE IF NOT EXISTS ludo_matches (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        player1_id TEXT NOT NULL REFERENCES participants(id),
        player1_name TEXT NOT NULL,
        player1_avatar TEXT,
        player1_color TEXT NOT NULL DEFAULT 'coral',
        player2_id TEXT,
        player2_name TEXT,
        player2_avatar TEXT,
        player2_color TEXT NOT NULL DEFAULT 'blue',
        active_player_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('waiting', 'active', 'finished', 'abandoned')) DEFAULT 'active',
        winner_id TEXT,
        last_roll INTEGER,
        turn_phase TEXT NOT NULL CHECK(turn_phase IN ('awaiting_roll', 'awaiting_move', 'turn_passed', 'game_over')) DEFAULT 'awaiting_roll',
        consecutive_sixes INTEGER NOT NULL DEFAULT 0,
        turn_number INTEGER NOT NULL DEFAULT 1,
        theme TEXT NOT NULL DEFAULT 'sunset_picnic',
        state_version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        completed_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS ludo_tokens (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES ludo_matches(id) ON DELETE CASCADE,
        player_key TEXT NOT NULL CHECK(player_key IN ('player1', 'player2')),
        player_id TEXT,
        token_id TEXT NOT NULL CHECK(token_id IN ('T1', 'T2')),
        state TEXT NOT NULL CHECK(state IN ('yard', 'track', 'home_stretch', 'home')) DEFAULT 'yard',
        progress INTEGER NOT NULL DEFAULT -1,
        updated_at_version INTEGER NOT NULL DEFAULT 1,
        CONSTRAINT unique_match_player_token UNIQUE(match_id, player_key, token_id)
      );

      CREATE TABLE IF NOT EXISTS ludo_moves (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES ludo_matches(id) ON DELETE CASCADE,
        client_command_id TEXT UNIQUE,
        player_id TEXT NOT NULL,
        action_type TEXT NOT NULL,
        roll_val INTEGER,
        token_id TEXT,
        from_state TEXT,
        from_progress INTEGER,
        to_state TEXT,
        to_progress INTEGER,
        is_capture INTEGER NOT NULL DEFAULT 0,
        captured_player_id TEXT,
        captured_token_id TEXT,
        resulting_version INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ludo_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES ludo_matches(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_ludo_matches_room ON ludo_matches(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_ludo_tokens_match ON ludo_tokens(match_id);
      CREATE INDEX IF NOT EXISTS idx_ludo_moves_match ON ludo_moves(match_id);
      CREATE INDEX IF NOT EXISTS idx_ludo_messages_match ON ludo_messages(match_id);

      CREATE TABLE IF NOT EXISTS penalty_matches (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        player1_id TEXT NOT NULL REFERENCES participants(id),
        player1_name TEXT NOT NULL,
        player1_avatar TEXT,
        player2_id TEXT,
        player2_name TEXT,
        player2_avatar TEXT,
        first_shooter_id TEXT NOT NULL,
        current_kick_number INTEGER NOT NULL DEFAULT 1,
        regulation_kicks_per_player INTEGER NOT NULL DEFAULT 5,
        player1_goals INTEGER NOT NULL DEFAULT 0,
        player2_goals INTEGER NOT NULL DEFAULT 0,
        player1_saves INTEGER NOT NULL DEFAULT 0,
        player2_saves INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK(status IN ('waiting', 'active', 'finished', 'abandoned')) DEFAULT 'active',
        is_sudden_death INTEGER NOT NULL DEFAULT 0,
        sudden_death_round INTEGER NOT NULL DEFAULT 0,
        winner_id TEXT,
        last_resolved_kick_id TEXT,
        state_version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        completed_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS penalty_kicks (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES penalty_matches(id) ON DELETE CASCADE,
        kick_number INTEGER NOT NULL,
        shooter_id TEXT NOT NULL,
        goalkeeper_id TEXT NOT NULL,
        shot_zone TEXT NOT NULL,
        dive_zone TEXT NOT NULL,
        result TEXT NOT NULL CHECK(result IN ('GOAL', 'SAVE')),
        is_sudden_death INTEGER NOT NULL DEFAULT 0,
        sudden_death_round INTEGER NOT NULL DEFAULT 0,
        state_version_after INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        CONSTRAINT unique_match_kick UNIQUE(match_id, kick_number)
      );

      CREATE TABLE IF NOT EXISTS penalty_actions (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES penalty_matches(id) ON DELETE CASCADE,
        kick_number INTEGER NOT NULL,
        player_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('shooter', 'goalkeeper')),
        zone TEXT NOT NULL,
        client_command_id TEXT,
        created_at INTEGER NOT NULL,
        CONSTRAINT unique_match_kick_player_action UNIQUE(match_id, kick_number, player_id)
      );

      CREATE TABLE IF NOT EXISTS penalty_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES penalty_matches(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_penalty_matches_room ON penalty_matches(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_penalty_kicks_match ON penalty_kicks(match_id);
      CREATE INDEX IF NOT EXISTS idx_penalty_actions_match ON penalty_actions(match_id);
      CREATE INDEX IF NOT EXISTS idx_penalty_messages_match ON penalty_messages(match_id);

      CREATE TABLE IF NOT EXISTS basketball_matches (
        id TEXT PRIMARY KEY,
        couple_room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        player1_id TEXT NOT NULL REFERENCES participants(id),
        player1_name TEXT NOT NULL,
        player1_avatar TEXT,
        player2_id TEXT,
        player2_name TEXT,
        player2_avatar TEXT,
        first_shooter_id TEXT NOT NULL,
        current_shot_number INTEGER NOT NULL DEFAULT 1,
        shots_per_player INTEGER NOT NULL DEFAULT 10,
        player1_score INTEGER NOT NULL DEFAULT 0,
        player2_score INTEGER NOT NULL DEFAULT 0,
        player1_shots INTEGER NOT NULL DEFAULT 0,
        player2_shots INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK(status IN ('waiting', 'active', 'finished', 'abandoned')) DEFAULT 'active',
        phase TEXT NOT NULL CHECK(phase IN ('AIMING', 'SHOT_RESOLVING', 'TURN_TRANSITION', 'SUDDEN_DEATH', 'COMPLETED')) DEFAULT 'AIMING',
        is_sudden_death INTEGER NOT NULL DEFAULT 0,
        sudden_death_round INTEGER NOT NULL DEFAULT 0,
        winner_id TEXT,
        result TEXT CHECK(result IN ('PLAYER_A_WIN', 'PLAYER_B_WIN', 'DRAW')),
        last_resolved_shot_id TEXT,
        turn_deadline_at INTEGER,
        state_version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        completed_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS basketball_shots (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES basketball_matches(id) ON DELETE CASCADE,
        shot_number INTEGER NOT NULL,
        player_id TEXT NOT NULL,
        player_shot_number INTEGER NOT NULL,
        phase TEXT NOT NULL,
        normalized_aim REAL NOT NULL,
        normalized_release REAL NOT NULL,
        outcome TEXT NOT NULL CHECK(outcome IN ('SWISH', 'MADE', 'RIM_OUT', 'SHORT', 'LONG', 'OFF_TARGET', 'TIMEOUT_MISS')),
        points_awarded INTEGER NOT NULL,
        idempotency_key TEXT,
        state_version_after INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        CONSTRAINT unique_match_shot UNIQUE(match_id, shot_number)
      );

      CREATE TABLE IF NOT EXISTS basketball_actions (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES basketball_matches(id) ON DELETE CASCADE,
        client_command_id TEXT UNIQUE,
        player_id TEXT NOT NULL,
        shot_number INTEGER NOT NULL,
        action_type TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS basketball_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES basketball_matches(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL REFERENCES participants(id),
        sender_name TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_basketball_matches_room ON basketball_matches(couple_room_id);
      CREATE INDEX IF NOT EXISTS idx_basketball_shots_match ON basketball_shots(match_id);
      CREATE INDEX IF NOT EXISTS idx_basketball_actions_match ON basketball_actions(match_id);
      CREATE INDEX IF NOT EXISTS idx_basketball_messages_match ON basketball_messages(match_id);
    `);

    this.db.exec(`CREATE TABLE IF NOT EXISTS game_chat_commands (
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      game_key TEXT NOT NULL, game_id TEXT NOT NULL, actor TEXT NOT NULL,
      command_id TEXT NOT NULL, body TEXT NOT NULL, result_json TEXT NOT NULL,
      PRIMARY KEY(game_key,game_id,actor,command_id));`);

    try { this.db.exec("ALTER TABLE participants ADD COLUMN avatar TEXT;"); } catch (e) {}
    try { this.db.exec("ALTER TABLE rooms ADD COLUMN relationship_stage TEXT;"); } catch (e) {}
    try { this.db.exec("ALTER TABLE rooms ADD COLUMN better_half_name TEXT;"); } catch (e) {}

    for (const prefix of ['object_guess', 'guess_number']) {
      if (!this.db.prepare(`PRAGMA table_info(${prefix}_rooms)`).all().some(c => c.name === 'state_version')) {
        this.db.exec(`ALTER TABLE ${prefix}_rooms ADD COLUMN state_version INTEGER NOT NULL DEFAULT 1`);
      }
      this.db.exec(`CREATE TRIGGER IF NOT EXISTS ${prefix}_room_revision
        AFTER UPDATE OF status,current_round_id,guest_participant_id,updated_at ON ${prefix}_rooms
        BEGIN UPDATE ${prefix}_rooms SET state_version=state_version+1 WHERE id=NEW.id; END;`);
      for (const table of ['rounds', 'messages', 'guesses', ...(prefix === 'object_guess' ? ['assignments'] : [])]) {
        const roomId = ['rounds', 'messages'].includes(table) ? 'NEW.room_id' : `(SELECT room_id FROM ${prefix}_rounds WHERE id=NEW.round_id)`;
        for (const operation of ['INSERT', 'UPDATE']) {
          this.db.exec(`CREATE TRIGGER IF NOT EXISTS ${prefix}_${table}_${operation.toLowerCase()}_revision
            AFTER ${operation} ON ${prefix}_${table}
            BEGIN UPDATE ${prefix}_rooms SET state_version=state_version+1 WHERE id=${roomId}; END;`);
        }
      }
    }
  }

  createRoom(hostDisplayName, { roomTtlMs = 86400000 * 7, inviteTtlMs = 86400000 * 2, avatar = null, relationshipStage = null, betterHalfName = null } = {}) {
    const trimmedName = sanitizeDisplayName(hostDisplayName, 'Host');
    const safeAvatar = sanitizeAvatar(avatar);

    const now = Date.now();
    const roomId = 'room_' + crypto.randomUUID();
    const hostParticipantId = 'part_' + crypto.randomUUID();
    const hostSessionToken = generateCryptoToken(32);
    const hostSessionHash = hashToken(hostSessionToken);

    const inviteId = 'inv_' + crypto.randomUUID();
    const inviteToken = generateCryptoToken(32);
    const inviteTokenHash = hashToken(inviteToken);

    const roomExpiresAt = now + roomTtlMs;
    const inviteExpiresAt = now + inviteTtlMs;

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      const insertRoom = this.db.prepare(`
        INSERT INTO rooms (id, status, relationship_stage, better_half_name, created_at, expires_at)
        VALUES (?, 'waiting', ?, ?, ?, ?)
      `);
      insertRoom.run(roomId, relationshipStage || null, betterHalfName || null, now, roomExpiresAt);

      const insertHost = this.db.prepare(`
        INSERT INTO participants (id, room_id, role, display_name, avatar, session_token_hash, joined_at)
        VALUES (?, ?, 'host', ?, ?, ?, ?)
      `);
      insertHost.run(hostParticipantId, roomId, trimmedName, safeAvatar, hostSessionHash, now);

      const insertInvite = this.db.prepare(`
        INSERT INTO invitations (id, room_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      insertInvite.run(inviteId, roomId, inviteTokenHash, inviteExpiresAt, now);

      this.db.exec('COMMIT;');

      return {
        roomId,
        hostParticipantId,
        hostSessionToken,
        hostDisplayName: trimmedName,
        hostAvatar: safeAvatar,
        betterHalfName: betterHalfName || null,
        relationshipStage: relationshipStage || null,
        inviteToken,
        expiresAt: inviteExpiresAt
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  getInvitePreview(rawInviteToken) {
    if (!rawInviteToken) return { valid: false, code: 'INVITE_NOT_FOUND', status: 'invalid' };

    const tokenHash = hashToken(rawInviteToken);
    const query = this.db.prepare(`
      SELECT
        i.id as invite_id,
        i.room_id,
        i.expires_at as invite_expires_at,
        i.revoked_at as invite_revoked_at,
        i.claimed_by,
        r.status as room_status,
        r.expires_at as room_expires_at,
        r.relationship_stage,
        r.better_half_name,
        p.display_name as host_name,
        p.avatar as host_avatar
      FROM invitations i
      JOIN rooms r ON i.room_id = r.id
      JOIN participants p ON p.room_id = r.id AND p.role = 'host'
      WHERE i.token_hash = ?
    `);

    const row = query.get(tokenHash);
    if (!row) {
      return { valid: false, code: 'INVITE_NOT_FOUND', status: 'not_found' };
    }

    const now = Date.now();
    if (row.room_status === 'closed') {
      return { valid: false, code: 'ROOM_CLOSED', status: 'closed', hostName: row.host_name, hostAvatar: row.host_avatar || null };
    }
    if (row.room_expires_at <= now || row.invite_expires_at <= now) {
      return { valid: false, code: 'INVITE_EXPIRED', status: 'expired', hostName: row.host_name, hostAvatar: row.host_avatar || null };
    }
    if (row.invite_revoked_at) {
      return { valid: false, code: 'INVITE_REVOKED', status: 'revoked', hostName: row.host_name, hostAvatar: row.host_avatar || null };
    }
    if (row.claimed_by) {
      return { valid: false, code: 'INVITE_ALREADY_CLAIMED', status: 'claimed', hostName: row.host_name, hostAvatar: row.host_avatar || null };
    }

    const guestCheck = this.db.prepare(`SELECT id FROM participants WHERE room_id = ? AND role = 'guest'`).get(row.room_id);
    if (guestCheck) {
      return { valid: false, code: 'ROOM_FULL', status: 'full', hostName: row.host_name, hostAvatar: row.host_avatar || null };
    }

    return {
      valid: true,
      status: 'waiting',
      hostName: row.host_name,
      hostAvatar: row.host_avatar || null,
      betterHalfName: row.better_half_name || null,
      relationshipStage: row.relationship_stage || null,
      expiresAt: row.invite_expires_at
    };
  }

  claimInvite(rawInviteToken, guestDisplayName, { avatar = null } = {}) {
    if (!rawInviteToken) {
      const err = new Error('Invite token is required');
      err.code = 'INVITE_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    const trimmedName = sanitizeDisplayName(guestDisplayName, 'Guest');
    const safeAvatar = sanitizeAvatar(avatar);

    const tokenHash = hashToken(rawInviteToken);
    const now = Date.now();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const query = this.db.prepare(`
        SELECT
          i.id as invite_id,
          i.room_id,
          i.expires_at as invite_expires_at,
          i.revoked_at as invite_revoked_at,
          i.claimed_by,
          r.status as room_status,
          r.expires_at as room_expires_at
        FROM invitations i
        JOIN rooms r ON i.room_id = r.id
        WHERE i.token_hash = ?
      `);

      const invite = query.get(tokenHash);
      if (!invite) {
        const err = new Error('Invitation not found');
        err.code = 'INVITE_NOT_FOUND';
        err.statusCode = 404;
        throw err;
      }

      if (invite.room_status === 'closed') {
        const err = new Error('Room is closed');
        err.code = 'ROOM_CLOSED';
        err.statusCode = 410;
        throw err;
      }

      if (invite.room_expires_at <= now || invite.invite_expires_at <= now) {
        const err = new Error('Invitation has expired');
        err.code = 'INVITE_EXPIRED';
        err.statusCode = 410;
        throw err;
      }

      if (invite.invite_revoked_at) {
        const err = new Error('Invitation has been revoked');
        err.code = 'INVITE_REVOKED';
        err.statusCode = 410;
        throw err;
      }

      if (invite.claimed_by) {
        const err = new Error('Invitation has already been claimed');
        err.code = 'INVITE_ALREADY_CLAIMED';
        err.statusCode = 409;
        throw err;
      }

      const existingGuest = this.db.prepare(`
        SELECT id FROM participants WHERE room_id = ? AND role = 'guest'
      `).get(invite.room_id);

      if (existingGuest) {
        const err = new Error('Room already has a guest participant');
        err.code = 'ROOM_FULL';
        err.statusCode = 409;
        throw err;
      }

      const guestParticipantId = 'part_' + crypto.randomUUID();
      const guestSessionToken = generateCryptoToken(32);
      const guestSessionHash = hashToken(guestSessionToken);

      const insertGuest = this.db.prepare(`
        INSERT INTO participants (id, room_id, role, display_name, avatar, session_token_hash, joined_at)
        VALUES (?, ?, 'guest', ?, ?, ?, ?)
      `);
      insertGuest.run(guestParticipantId, invite.room_id, trimmedName, safeAvatar, guestSessionHash, now);

      const updateInvite = this.db.prepare(`
        UPDATE invitations
        SET claimed_by = ?, claimed_at = ?
        WHERE id = ?
      `);
      updateInvite.run(guestParticipantId, now, invite.invite_id);

      const updateRoom = this.db.prepare(`
        UPDATE rooms SET status = 'active' WHERE id = ?
      `);
      updateRoom.run(invite.room_id);

      const host = this.db.prepare(`
        SELECT display_name, avatar FROM participants WHERE room_id = ? AND role = 'host'
      `).get(invite.room_id);

      this.db.exec('COMMIT;');

      return {
        roomId: invite.room_id,
        guestParticipantId,
        guestSessionToken,
        guestDisplayName: trimmedName,
        guestAvatar: safeAvatar,
        hostDisplayName: host?.display_name || 'Host',
        hostAvatar: host?.avatar || null
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  authenticateSession(rawSessionToken) {
    if (!rawSessionToken) return null;
    const sessionHash = hashToken(rawSessionToken);

    const query = this.db.prepare(`
      SELECT
        p.id as participant_id,
        p.room_id,
        p.role,
        p.display_name,
        p.avatar,
        p.revoked_at as participant_revoked_at,
        r.status as room_status,
        r.expires_at as room_expires_at,
        r.closed_at as room_closed_at,
        r.relationship_stage,
        r.better_half_name
      FROM participants p
      JOIN rooms r ON p.room_id = r.id
      WHERE p.session_token_hash = ?
    `);

    const row = query.get(sessionHash);
    if (!row) return null;

    if (row.participant_revoked_at) {
      return { error: 'REVOKED_PARTICIPANT', statusCode: 403 };
    }
    if (row.room_status === 'closed') {
      return { error: 'ROOM_CLOSED', statusCode: 410 };
    }
    if (row.room_expires_at <= Date.now()) {
      return { error: 'ROOM_EXPIRED', statusCode: 410 };
    }

    return {
      participantId: row.participant_id,
      roomId: row.room_id,
      role: row.role,
      displayName: row.display_name,
      avatar: row.avatar || null,
      relationshipStage: row.relationship_stage || null,
      betterHalfName: row.better_half_name || null,
      roomStatus: row.room_status
    };
  }

  getRoomDetails(roomId, authorizedParticipantId) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId);
    if (!room) return null;

    const participants = this.db.prepare(`
      SELECT id, role, display_name, avatar, joined_at, revoked_at
      FROM participants
      WHERE room_id = ?
    `).all(roomId);

    const self = participants.find(p => p.id === authorizedParticipantId);
    if (!self) return null;

    const activeInvite = this.db.prepare(`
      SELECT id, expires_at, created_at, claimed_at, revoked_at
      FROM invitations
      WHERE room_id = ? AND revoked_at IS NULL
      ORDER BY created_at DESC LIMIT 1
    `).get(roomId);

    return {
      room: {
        id: room.id,
        status: room.status,
        relationshipStage: room.relationship_stage || null,
        betterHalfName: room.better_half_name || null,
        createdAt: room.created_at,
        expiresAt: room.expires_at,
        closedAt: room.closed_at
      },
      participants: participants.map(p => ({
        id: p.id,
        role: p.role,
        displayName: p.display_name,
        avatar: p.avatar || null,
        joinedAt: p.joined_at,
        isRevoked: !!p.revoked_at
      })),
      activeInvite: activeInvite || null
    };
  }

  rotateInvite(roomId, hostParticipantId, { inviteTtlMs = 86400000 * 2 } = {}) {
    const host = this.db.prepare(`
      SELECT role FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(hostParticipantId, roomId);

    if (!host || host.role !== 'host') {
      const err = new Error('Only the room host can create or rotate invites');
      err.code = 'ROOM_ACCESS_DENIED';
      err.statusCode = 403;
      throw err;
    }

    const now = Date.now();
    const inviteId = 'inv_' + crypto.randomUUID();
    const newInviteToken = generateCryptoToken(32);
    const newInviteHash = hashToken(newInviteToken);
    const expiresAt = now + inviteTtlMs;

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      this.db.prepare(`
        UPDATE invitations
        SET revoked_at = ?
        WHERE room_id = ? AND claimed_by IS NULL AND revoked_at IS NULL
      `).run(now, roomId);

      this.db.prepare(`
        INSERT INTO invitations (id, room_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(inviteId, roomId, newInviteHash, expiresAt, now);

      this.db.exec('COMMIT;');
      return { inviteToken: newInviteToken, expiresAt };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  revokeInvite(roomId, hostParticipantId) {
    const host = this.db.prepare(`
      SELECT role FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(hostParticipantId, roomId);

    if (!host || host.role !== 'host') {
      const err = new Error('Only the room host can revoke invites');
      err.code = 'ROOM_ACCESS_DENIED';
      err.statusCode = 403;
      throw err;
    }

    const now = Date.now();
    this.db.prepare(`
      UPDATE invitations
      SET revoked_at = ?
      WHERE room_id = ? AND claimed_by IS NULL AND revoked_at IS NULL
    `).run(now, roomId);

    return { success: true };
  }

  closeRoom(roomId, hostParticipantId) {
    const host = this.db.prepare(`
      SELECT role FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(hostParticipantId, roomId);

    if (!host || host.role !== 'host') {
      const err = new Error('Only the room host can close the room');
      err.code = 'ROOM_ACCESS_DENIED';
      err.statusCode = 403;
      throw err;
    }

    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        UPDATE rooms SET status = 'closed', closed_at = ? WHERE id = ?
      `).run(now, roomId);

      this.db.prepare(`
        UPDATE invitations SET revoked_at = ? WHERE room_id = ? AND revoked_at IS NULL
      `).run(now, roomId);

      this.db.exec('COMMIT;');
      return { success: true };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  leaveRoom(roomId, participantId) {
    const participant = this.db.prepare(`
      SELECT id, role FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(participantId, roomId);

    if (!participant) {
      const err = new Error('Participant not found or already left');
      err.code = 'ROOM_ACCESS_DENIED';
      err.statusCode = 403;
      throw err;
    }

    const now = Date.now();
    this.db.prepare(`
      UPDATE participants SET revoked_at = ? WHERE id = ?
    `).run(now, participantId);

    return { success: true, participantId, role: participant.role };
  }

  assertGameMembership(table, id, participantId) {
    const tables = new Set(['object_guess_rooms', 'guess_number_rooms', 'mini_sudoku_rooms',
      'aloo_golf_matches', 'speed_chess_matches', 'love_hangman_rounds', 'jigsaw_sessions',
      'ludo_matches', 'penalty_matches', 'basketball_matches']);
    if (!tables.has(table)) throw new Error('Unknown game storage');
    const game = this.db.prepare(`SELECT couple_room_id FROM ${table} WHERE id=?`).get(id);
    if (!game) throw Object.assign(new Error('Game not found'), { statusCode: 404, code: 'GAME_NOT_FOUND' });
    this.assertRoomMembership(game.couple_room_id, participantId);
  }

  validateGameMessage(body, max) {
    if (typeof body !== 'string' || !body.trim() || body.trim().length > max) {
      throw Object.assign(new Error(`Enter a message of 1–${max} characters`), { statusCode: 400, code: 'INVALID_PAYLOAD' });
    }
    return body.trim();
  }

  onceGameChat(table, id, actor, commandId, body, save) {
    if (typeof commandId !== 'string' || !/^[\w-]{1,128}$/.test(commandId)) {
      throw Object.assign(new Error('Invalid message ID'), { statusCode: 400, code: 'INVALID_PAYLOAD' });
    }
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const prior = this.db.prepare('SELECT body,result_json FROM game_chat_commands WHERE game_key=? AND game_id=? AND actor=? AND command_id=?').get(table,id,actor,commandId);
      if (prior) {
        if (prior.body !== body) throw Object.assign(new Error('Message ID reused with different text'), { statusCode: 409, code: 'MESSAGE_ID_CONFLICT' });
        this.db.exec('COMMIT'); return JSON.parse(prior.result_json);
      }
      const result = save();
      const room = this.db.prepare(`SELECT couple_room_id FROM ${table} WHERE id=?`).get(id);
      this.db.prepare('INSERT INTO game_chat_commands VALUES(?,?,?,?,?,?,?)').run(room.couple_room_id,table,id,actor,commandId,body,JSON.stringify(result));
      this.db.exec('COMMIT'); return result;
    } catch(error) { if(this.db.isTransaction)this.db.exec('ROLLBACK'); throw error; }
  }

  saveMessage(roomId, senderParticipantId, clientMessageId, body) {
    if (typeof clientMessageId !== 'string' || !clientMessageId.trim() || clientMessageId.length > 128) {
      throw Object.assign(new Error('A message ID of 1–128 characters is required'), { code: 'INVALID_PAYLOAD', statusCode: 400 });
    }
    if (typeof body !== 'string' || !body.trim()) {
      const err = new Error('Message body cannot be empty');
      err.code = 'INVALID_PAYLOAD';
      err.statusCode = 400;
      throw err;
    }

    const trimmedBody = body.trim();
    let isVoiceOrMedia = false;
    if (trimmedBody.startsWith('data:audio/')) {
      isVoiceOrMedia = true;
    } else if (trimmedBody.startsWith('{') && trimmedBody.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmedBody);
        if (parsed && typeof parsed === 'object' && parsed.type === 'voice_note' && typeof parsed.audio === 'string' && parsed.audio.startsWith('data:audio/')) {
          if (!Number.isFinite(parsed.duration) || parsed.duration < 1 || parsed.duration > 180 || !/^data:audio\/(webm|mp4|ogg|mpeg|wav)(?:;codecs=[\w.,-]+)?;base64,[a-zA-Z0-9+/=]+$/.test(parsed.audio)) {
            throw Object.assign(new Error('Voice notes require supported audio and a duration of 1–180 seconds'), { code: 'INVALID_PAYLOAD', statusCode: 400 });
          }
          isVoiceOrMedia = true;
        }
      } catch (error) { if (error.code === 'INVALID_PAYLOAD') throw error; }
    }
    const maxAllowed = isVoiceOrMedia ? 2000000 : 5000;
    if (trimmedBody.length > maxAllowed) {
      const err = new Error('Message body exceeds maximum size');
      err.code = 'PAYLOAD_TOO_LARGE';
      err.statusCode = 413;
      throw err;
    }

    const id = 'msg_' + crypto.randomUUID();
    const now = Date.now();

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      const room = this.db.prepare(`SELECT status, expires_at FROM rooms WHERE id = ?`).get(roomId);
      if (!room || room.status === 'closed' || room.expires_at <= now) {
        const err = new Error('Room is closed or expired');
        err.code = 'ROOM_CLOSED';
        err.statusCode = 410;
        throw err;
      }

      const sender = this.db.prepare(`
        SELECT id, display_name, revoked_at FROM participants WHERE id = ? AND room_id = ?
      `).get(senderParticipantId, roomId);

      if (!sender || sender.revoked_at) {
        const err = new Error('Participant is revoked or unauthorized');
        err.code = 'ROOM_ACCESS_DENIED';
        err.statusCode = 403;
        throw err;
      }

      const existing = this.db.prepare(`
        SELECT m.id, m.room_id, m.sender_id, m.client_message_id, m.sequence_no, m.body, m.created_at, p.display_name as sender_name
        FROM messages m
        JOIN participants p ON m.sender_id = p.id
        WHERE m.room_id = ? AND m.client_message_id = ?
      `).get(roomId, clientMessageId);

      if (existing) {
        if (existing.sender_id !== senderParticipantId || existing.body !== trimmedBody) {
          const err = new Error('Message ID already belongs to a different send');
          err.code = 'MESSAGE_ID_CONFLICT';
          err.statusCode = 409;
          throw err;
        }
        this.db.exec('COMMIT;');
        return {
          id: existing.id,
          roomId: existing.room_id,
          senderId: existing.sender_id,
          senderName: existing.sender_name,
          clientMessageId: existing.client_message_id,
          sequenceNo: existing.sequence_no,
          body: existing.body,
          createdAt: existing.created_at,
          isDuplicate: true
        };
      }

      const seqRow = this.db.prepare(`
        SELECT COALESCE(MAX(sequence_no), 0) + 1 as next_seq FROM messages WHERE room_id = ?
      `).get(roomId);
      const sequenceNo = seqRow.next_seq;

      const insertMsg = this.db.prepare(`
        INSERT INTO messages (id, room_id, sender_id, client_message_id, sequence_no, body, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertMsg.run(id, roomId, senderParticipantId, clientMessageId, sequenceNo, trimmedBody, now);

      this.db.exec('COMMIT;');

      return {
        id,
        roomId,
        senderId: senderParticipantId,
        senderName: sender.display_name,
        clientMessageId,
        sequenceNo,
        body: trimmedBody,
        createdAt: now,
        isDuplicate: false
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  deleteMessage(roomId, authorizedParticipantId, messageId) {
    this.assertRoomMembership(roomId, authorizedParticipantId);
    const msg = this.db.prepare('SELECT id, room_id, sender_id, deleted_at FROM messages WHERE id = ? AND room_id = ?').get(messageId, roomId);
    if (!msg) {
      const err = new Error('Message not found');
      err.code = 'MESSAGE_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }
    const now = Date.now();
    this.db.prepare('UPDATE messages SET deleted_at = ? WHERE id = ?').run(now, messageId);
    return { success: true, messageId, deletedAt: now };
  }

  getMessages(roomId, authorizedParticipantId, { limit = 50, beforeSeq = null } = {}) {

    const member = this.db.prepare(`
      SELECT id, revoked_at FROM participants WHERE id = ? AND room_id = ?
    `).get(authorizedParticipantId, roomId);

    if (!member || member.revoked_at) {
      const err = new Error('Participant is revoked or unauthorized');
      err.code = 'ROOM_ACCESS_DENIED';
      err.statusCode = 403;
      throw err;
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);

    let rows;
    if (beforeSeq) {
      rows = this.db.prepare(`
        SELECT m.id, m.room_id, m.sender_id, m.client_message_id, m.sequence_no, m.body, m.created_at, p.display_name as sender_name
        FROM messages m
        JOIN participants p ON m.sender_id = p.id
        WHERE m.room_id = ? AND m.deleted_at IS NULL AND m.sequence_no < ?
        ORDER BY m.sequence_no DESC
        LIMIT ?
      `).all(roomId, beforeSeq, safeLimit);
    } else {
      rows = this.db.prepare(`
        SELECT m.id, m.room_id, m.sender_id, m.client_message_id, m.sequence_no, m.body, m.created_at, p.display_name as sender_name
        FROM messages m
        JOIN participants p ON m.sender_id = p.id
        WHERE m.room_id = ? AND m.deleted_at IS NULL
        ORDER BY m.sequence_no DESC
        LIMIT ?
      `).all(roomId, safeLimit);
    }

    return rows.reverse().map(r => ({
      id: r.id,
      roomId: r.room_id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      clientMessageId: r.client_message_id,
      sequenceNo: r.sequence_no,
      body: r.body,
      createdAt: r.created_at
    }));
  }

  createGameSession(roomId, participantId, { gameId, gameMode = 'simultaneous_submit_reveal', rounds = [], totalRounds = 1, metadata = {} } = {}) {
    const member = this.db.prepare(`
      SELECT p.id, p.room_id, r.status as room_status
      FROM participants p
      JOIN rooms r ON p.room_id = r.id
      WHERE p.id = ? AND p.room_id = ? AND p.revoked_at IS NULL
    `).get(participantId, roomId);

    if (!member) {
      const err = new Error('Participant unauthorized to create session in this room');
      err.code = 'UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }
    if (member.room_status === 'closed') {
      const err = new Error('Room is closed');
      err.code = 'ROOM_CLOSED';
      err.statusCode = 410;
      throw err;
    }

    if (!gameId || typeof gameId !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(gameId.trim())) {
      const err = new Error('Invalid or missing gameId');
      err.code = 'VALIDATION_ERROR';
      err.statusCode = 400;
      throw err;
    }
    if (!Array.isArray(rounds) || rounds.length > 50) {
      const err = new Error('Rounds must be an array with at most 50 items');
      err.code = 'VALIDATION_ERROR';
      err.statusCode = 400;
      throw err;
    }
    let metadataJson;
    try {
      metadataJson = typeof metadata === 'string' ? metadata : JSON.stringify(metadata || {});
      if (metadataJson.length > 65536) {
        const err = new Error('Metadata exceeds maximum size of 64KB');
        err.code = 'PAYLOAD_TOO_LARGE';
        err.statusCode = 413;
        throw err;
      }
    } catch (e) {
      if (e.code === 'PAYLOAD_TOO_LARGE') throw e;
      const err = new Error('Metadata must be serializable JSON');
      err.code = 'VALIDATION_ERROR';
      err.statusCode = 400;
      throw err;
    }

    const sessionId = 'gsess_' + crypto.randomUUID();
    const now = Date.now();
    const safeTotalRounds = Math.max(rounds.length || totalRounds || 1, 1);

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        INSERT INTO game_sessions (id, room_id, game_id, game_mode, status, current_round, total_rounds, created_by, state_version, metadata_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'active', 1, ?, ?, 1, ?, ?, ?)
      `).run(sessionId, roomId, gameId.trim(), gameMode, safeTotalRounds, participantId, metadataJson, now, now);

      const insertRoundStmt = this.db.prepare(`
        INSERT INTO game_rounds (id, session_id, round_index, prompt_data_json, status, created_at)
        VALUES (?, ?, ?, ?, 'pending', ?)
      `);

      if (rounds.length > 0) {
        rounds.forEach((prompt, idx) => {
          const roundId = 'ground_' + crypto.randomUUID();
          insertRoundStmt.run(roundId, sessionId, idx + 1, JSON.stringify(prompt), now);
        });
      } else {
        const roundId = 'ground_' + crypto.randomUUID();
        insertRoundStmt.run(roundId, sessionId, 1, JSON.stringify({ round: 1 }), now);
      }

      this.db.exec('COMMIT;');

      return this.getGameSessionSnapshot(sessionId, participantId);
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  getGameSessionSnapshot(sessionId, authorizedParticipantId) {
    const session = this.db.prepare(`
      SELECT * FROM game_sessions WHERE id = ?
    `).get(sessionId);

    if (!session) {
      const err = new Error('Game session not found');
      err.code = 'SESSION_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    const member = this.db.prepare(`
      SELECT id, display_name, role FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(authorizedParticipantId, session.room_id);

    if (!member) {
      const err = new Error('Participant unauthorized to access this session');
      err.code = 'UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }

    const rounds = this.db.prepare(`
      SELECT id, session_id, round_index, prompt_data_json, status, revealed_at, created_at
      FROM game_rounds
      WHERE session_id = ?
      ORDER BY round_index ASC
    `).all(sessionId);

    const submissions = this.db.prepare(`
      SELECT s.id, s.round_id, s.session_id, s.participant_id, s.submission_payload_json, s.status, s.created_at, p.display_name
      FROM game_submissions s
      JOIN participants p ON s.participant_id = p.id
      WHERE s.session_id = ?
    `).all(sessionId);

    const activeParticipants = this.db.prepare(`
      SELECT id, display_name, role FROM participants WHERE room_id = ? AND revoked_at IS NULL
    `).all(session.room_id);

    const subsByRound = new Map();
    for (const sub of submissions) {
      if (!subsByRound.has(sub.round_id)) {
        subsByRound.set(sub.round_id, []);
      }
      subsByRound.get(sub.round_id).push(sub);
    }

    const formattedRounds = rounds.map(r => {
      const roundSubs = subsByRound.get(r.id) || [];
      const isRevealed = (r.status === 'revealed' || r.status === 'skipped');

      const maskedSubmissions = roundSubs.map(s => {
        let payload = null;
        if (isRevealed || s.participant_id === authorizedParticipantId) {
          try {
            payload = JSON.parse(s.submission_payload_json);
          } catch (e) {
            payload = s.submission_payload_json;
          }
        } else {

          payload = { submitted: true };
        }

        return {
          id: s.id,
          participantId: s.participant_id,
          displayName: s.display_name,
          status: s.status,
          payload,
          createdAt: s.created_at
        };
      });

      let promptData = {};
      try {
        promptData = JSON.parse(r.prompt_data_json);
      } catch (e) {
        promptData = { raw: r.prompt_data_json };
      }

      return {
        id: r.id,
        roundIndex: r.round_index,
        prompt: promptData,
        status: r.status,
        revealedAt: r.revealed_at,
        submissions: maskedSubmissions,
        allSubmitted: roundSubs.length >= Math.max(activeParticipants.length, 1)
      };
    });

    let metadata = {};
    try {
      metadata = JSON.parse(session.metadata_json || '{}');
    } catch (e) {}

    return {
      id: session.id,
      roomId: session.room_id,
      gameId: session.game_id,
      gameMode: session.game_mode,
      status: session.status,
      currentRound: session.current_round,
      totalRounds: session.total_rounds,
      stateVersion: session.state_version,
      createdBy: session.created_by,
      metadata,
      rounds: formattedRounds,
      activeParticipants: activeParticipants.map(p => ({
        id: p.id,
        displayName: p.display_name,
        role: p.role
      })),
      createdAt: session.created_at,
      updatedAt: session.updated_at
    };
  }

  submitGameRound(sessionId, roundIndex, participantId, payload, { idempotencyKey = null, status = 'submitted' } = {}) {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const session = this.db.prepare(`
        SELECT * FROM game_sessions WHERE id = ?
      `).get(sessionId);

      if (!session) {
        const err = new Error('Game session not found');
        err.code = 'SESSION_NOT_FOUND';
        err.statusCode = 404;
        throw err;
      }

      if (session.status !== 'active') {
        const err = new Error(`Session is not active (status: ${session.status})`);
        err.code = 'SESSION_INACTIVE';
        err.statusCode = 400;
        throw err;
      }

      const participant = this.db.prepare(`
        SELECT id, display_name FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
      `).get(participantId, session.room_id);

      if (!participant) {
        const err = new Error('Participant unauthorized');
        err.code = 'UNAUTHORIZED';
        err.statusCode = 403;
        throw err;
      }

      const round = this.db.prepare(`
        SELECT * FROM game_rounds WHERE session_id = ? AND round_index = ?
      `).get(sessionId, roundIndex);

      if (!round) {
        const err = new Error(`Round ${roundIndex} not found`);
        err.code = 'ROUND_NOT_FOUND';
        err.statusCode = 404;
        throw err;
      }

      const existing = this.db.prepare(`
        SELECT * FROM game_submissions WHERE round_id = ? AND participant_id = ?
      `).get(round.id, participantId);

      const now = Date.now();
      if (!existing) {
        const subId = 'gsub_' + crypto.randomUUID();
        this.db.prepare(`
          INSERT INTO game_submissions (id, round_id, session_id, participant_id, submission_payload_json, status, idempotency_key, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(subId, round.id, sessionId, participantId, JSON.stringify(payload), status, idempotencyKey, now);
      }

      const activeParticipants = this.db.prepare(`
        SELECT id, display_name FROM participants WHERE room_id = ? AND revoked_at IS NULL
      `).all(session.room_id);

      const currentSubmissions = this.db.prepare(`
        SELECT s.*, p.display_name FROM game_submissions s
        JOIN participants p ON s.participant_id = p.id
        WHERE s.round_id = ?
      `).all(round.id);

      const requiredCount = Math.max(activeParticipants.length, 1);
      const isRoundComplete = currentSubmissions.length >= requiredCount;

      let isRevealed = false;
      let isGameComplete = false;

      if (isRoundComplete && round.status === 'pending') {
        this.db.prepare(`
          UPDATE game_rounds SET status = 'revealed', revealed_at = ? WHERE id = ?
        `).run(now, round.id);
        isRevealed = true;

        if (roundIndex >= session.total_rounds) {
          this.db.prepare(`
            UPDATE game_sessions SET status = 'completed', state_version = state_version + 1, updated_at = ? WHERE id = ?
          `).run(now, sessionId);
          isGameComplete = true;
        } else {
          this.db.prepare(`
            UPDATE game_sessions SET current_round = ?, state_version = state_version + 1, updated_at = ? WHERE id = ?
          `).run(roundIndex + 1, now, sessionId);
        }
      } else {
        this.db.prepare(`
          UPDATE game_sessions SET state_version = state_version + 1, updated_at = ? WHERE id = ?
        `).run(now, sessionId);
      }

      this.db.exec('COMMIT;');

      const fullSubmissions = currentSubmissions.map(s => {
        let parsed = null;
        try { parsed = JSON.parse(s.submission_payload_json); } catch (e) { parsed = s.submission_payload_json; }
        return {
          id: s.id,
          participantId: s.participant_id,
          displayName: s.display_name,
          status: s.status,
          payload: parsed,
          createdAt: s.created_at
        };
      });

      return {
        sessionId,
        roomId: session.room_id,
        roundIndex,
        roundId: round.id,
        isRevealed,
        isGameComplete,
        participantId,
        participantName: participant.display_name,
        allSubmitted: isRoundComplete,
        submissions: isRevealed ? fullSubmissions : undefined
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  skipGameRound(sessionId, roundIndex, participantId, { idempotencyKey = null } = {}) {
    return this.submitGameRound(sessionId, roundIndex, participantId, { skipped: true }, { idempotencyKey, status: 'skipped' });
  }

  saveMoment(roomId, creatorId, { sourceType, title, content, tags = '' }) {
    const member = this.db.prepare(`
      SELECT id, display_name FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(creatorId, roomId);

    if (!member) {
      const err = new Error('Participant unauthorized to save moments in this room');
      err.code = 'UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }

    if (sourceType && (typeof sourceType !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(sourceType.trim()))) {
      const err = new Error('Invalid sourceType format');
      err.code = 'VALIDATION_ERROR';
      err.statusCode = 400;
      throw err;
    }

    if (title !== undefined && title !== null && typeof title !== 'string') {
      const err = new Error('Title must be a string');
      err.code = 'VALIDATION_ERROR';
      err.statusCode = 400;
      throw err;
    }
    const cleanTitle = (title ? String(title).slice(0, 256) : 'Moment').trim();

    if (tags !== undefined && tags !== null && typeof tags !== 'string') {
      const err = new Error('Tags must be a string');
      err.code = 'VALIDATION_ERROR';
      err.statusCode = 400;
      throw err;
    }
    const cleanTags = (tags ? String(tags).slice(0, 256) : '').trim();

    let contentJson;
    try {
      contentJson = typeof content === 'string' ? content : JSON.stringify(content || {});
      if (contentJson.length > 65536) {
        const err = new Error('Moment content exceeds maximum size of 64KB');
        err.code = 'PAYLOAD_TOO_LARGE';
        err.statusCode = 413;
        throw err;
      }
    } catch (e) {
      if (e.code === 'PAYLOAD_TOO_LARGE') throw e;
      const err = new Error('Content must be valid serializable JSON');
      err.code = 'VALIDATION_ERROR';
      err.statusCode = 400;
      throw err;
    }

    const now = Date.now();
    const id = 'moment_' + crypto.randomUUID();
    const cleanSourceType = (sourceType && typeof sourceType === 'string') ? sourceType.trim() : 'general';

    this.db.prepare(`
      INSERT INTO saved_moments (id, room_id, creator_id, source_type, title, content_json, tags, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, roomId, creatorId, cleanSourceType, cleanTitle, contentJson, cleanTags, now);

    return {
      id,
      roomId,
      creatorId,
      creatorName: member.display_name,
      sourceType: cleanSourceType,
      title: cleanTitle,
      content,
      tags: cleanTags,
      createdAt: now
    };
  }

  getSavedMoments(roomId, authorizedParticipantId, { limit = 50 } = {}) {
    const member = this.db.prepare(`
      SELECT id FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(authorizedParticipantId, roomId);

    if (!member) {
      const err = new Error('Participant unauthorized');
      err.code = 'UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
    const rows = this.db.prepare(`
      SELECT m.*, p.display_name as creator_name
      FROM saved_moments m
      JOIN participants p ON m.creator_id = p.id
      WHERE m.room_id = ? AND m.deleted_at IS NULL
      ORDER BY m.created_at DESC
      LIMIT ?
    `).all(roomId, safeLimit);

    return rows.map(r => {
      let content = {};
      try { content = JSON.parse(r.content_json); } catch (e) { content = r.content_json; }
      return {
        id: r.id,
        roomId: r.room_id,
        creatorId: r.creator_id,
        creatorName: r.creator_name,
        sourceType: r.source_type,
        title: r.title,
        content,
        tags: r.tags,
        createdAt: r.created_at
      };
    });
  }

  deleteMoment(roomId, authorizedParticipantId, momentId) {
    const member = this.db.prepare(`
      SELECT id FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(authorizedParticipantId, roomId);

    if (!member) {
      const err = new Error('Participant unauthorized');
      err.code = 'UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }

    const now = Date.now();
    const res = this.db.prepare(`
      UPDATE saved_moments SET deleted_at = ? WHERE id = ? AND room_id = ? AND deleted_at IS NULL
    `).run(now, momentId, roomId);

    return { success: res.changes > 0, momentId };
  }

  exportRoomData(roomId, authorizedParticipantId) {
    const member = this.db.prepare(`
      SELECT id, role, display_name FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(authorizedParticipantId, roomId);

    if (!member) {
      const err = new Error('Participant unauthorized for this room');
      err.code = 'UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }

    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId);
    if (!room) {
      const err = new Error('Room not found');
      err.code = 'ROOM_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    const participants = this.db.prepare(`
      SELECT id, role, display_name, joined_at, revoked_at FROM participants WHERE room_id = ?
    `).all(roomId);

    const messages = this.db.prepare(`
      SELECT m.id, m.client_message_id, m.sender_id, p.display_name as sender_name, p.role as sender_role,
             m.body, m.sequence_no, m.created_at
      FROM messages m
      JOIN participants p ON m.sender_id = p.id
      WHERE m.room_id = ?
      ORDER BY m.sequence_no ASC
    `).all(roomId);

    const moments = this.db.prepare(`
      SELECT m.id, m.creator_id, p.display_name as creator_name, m.source_type, m.title,
             m.content_json, m.tags, m.created_at
      FROM saved_moments m
      JOIN participants p ON m.creator_id = p.id
      WHERE m.room_id = ? AND m.deleted_at IS NULL
      ORDER BY m.created_at ASC
    `).all(roomId).map(r => {
      let content = {};
      try { content = JSON.parse(r.content_json); } catch (e) { content = r.content_json; }
      return {
        id: r.id,
        sourceType: r.source_type,
        title: r.title,
        content,
        tags: r.tags,
        creatorName: r.creator_name,
        createdAt: r.created_at
      };
    });

    const sessions = this.db.prepare(`
      SELECT id, game_id, game_mode, status, current_round, total_rounds, created_at, updated_at
      FROM game_sessions
      WHERE room_id = ?
      ORDER BY created_at ASC
    `).all(roomId);

    const detailedSessions = sessions.map(s => {
      const rounds = this.db.prepare(`
        SELECT id, round_index, prompt_data_json, status, revealed_at, created_at
        FROM game_rounds
        WHERE session_id = ?
        ORDER BY round_index ASC
      `).all(s.id).map(r => {
        let promptData = {};
        try { promptData = JSON.parse(r.prompt_data_json); } catch (e) { promptData = r.prompt_data_json; }

        const submissions = this.db.prepare(`
          SELECT s.id, s.participant_id, p.display_name as participant_name, p.role as participant_role,
                 s.submission_payload_json, s.status
          FROM game_submissions s
          JOIN participants p ON s.participant_id = p.id
          WHERE s.round_id = ?
        `).all(r.id).map(sub => {
          let payload = {};
          try { payload = JSON.parse(sub.submission_payload_json); } catch (e) { payload = sub.submission_payload_json; }
          return {
            id: sub.id,
            participantId: sub.participant_id,
            participantName: sub.participant_name,
            role: sub.participant_role,
            status: sub.status,
            payload
          };
        });

        return {
          id: r.id,
          roundIndex: r.round_index,
          status: r.status,
          revealedAt: r.revealed_at,
          promptData,
          submissions
        };
      });

      return {
        ...s,
        rounds
      };
    });

    const daysConnected = Math.max(1, Math.ceil((Date.now() - room.created_at) / (1000 * 60 * 60 * 24)));

    return {
      app: 'Rasmalai: Games for Couples',
      exportVersion: '1.0',
      exportedAt: Date.now(),
      exportedBy: {
        id: member.id,
        name: member.display_name,
        role: member.role
      },
      room: {
        id: room.id,
        status: room.status,
        createdAt: room.created_at,
        closedAt: room.closed_at
      },
      participants: participants.map(p => ({
        id: p.id,
        role: p.role,
        displayName: p.display_name,
        joinedAt: p.joined_at,
        isRevoked: !!p.revoked_at
      })),
      statistics: {
        daysConnected,
        totalMessages: messages.length,
        totalMoments: moments.length,
        totalGameSessions: sessions.length
      },
      messages: messages.map(m => ({
        id: m.id,
        senderName: m.sender_name,
        role: m.sender_role,
        text: m.body,
        sequence: m.sequence_no,
        createdAt: m.created_at
      })),
      moments,
      gameSessions: detailedSessions
    };
  }

  detachRoom(roomId, authorizedParticipantId, { wipeData = false } = {}) {
    const member = this.db.prepare(`
      SELECT id, role, display_name FROM participants WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(authorizedParticipantId, roomId);

    if (!member) {
      const err = new Error('Participant unauthorized for this room');
      err.code = 'UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }

    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE;');
    try {

      this.db.prepare(`
        UPDATE rooms SET status = 'closed', closed_at = ? WHERE id = ?
      `).run(now, roomId);

      this.db.prepare(`
        UPDATE participants SET revoked_at = ? WHERE room_id = ? AND revoked_at IS NULL
      `).run(now, roomId);

      this.db.prepare(`
        UPDATE invitations SET revoked_at = ? WHERE room_id = ? AND revoked_at IS NULL
      `).run(now, roomId);

      if (wipeData) {
        this.db.prepare(`
          UPDATE saved_moments
          SET deleted_at = ?, title = '', content_json = '{}', tags = ''
          WHERE room_id = ?
        `).run(now, roomId);
        this.db.prepare(`DELETE FROM messages WHERE room_id = ?`).run(roomId);
        this.db.prepare(`
          DELETE FROM game_submissions WHERE session_id IN (SELECT id FROM game_sessions WHERE room_id = ?)
        `).run(roomId);
        this.db.prepare(`
          DELETE FROM game_rounds WHERE session_id IN (SELECT id FROM game_sessions WHERE room_id = ?)
        `).run(roomId);
        this.db.prepare(`DELETE FROM game_sessions WHERE room_id = ?`).run(roomId);

        this.db.prepare(`DELETE FROM object_guess_rooms WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM guess_number_rooms WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM mini_sudoku_rooms WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM aloo_golf_matches WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM speed_chess_matches WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM love_hangman_rounds WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM jigsaw_sessions WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM ludo_matches WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM penalty_matches WHERE couple_room_id = ?`).run(roomId);
        this.db.prepare(`DELETE FROM basketball_matches WHERE couple_room_id = ?`).run(roomId);
      }

      this.db.exec('COMMIT;');
      return {
        success: true,
        roomId,
        detachedBy: member.display_name,
        wiped: !!wipeData,
        closedAt: now
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  getOrCreateObjectGuessRoom(coupleRoomId, participantId) {
    const part = this.db.prepare(`
      SELECT id, room_id, role, display_name FROM participants
      WHERE id = ? AND room_id = ? AND revoked_at IS NULL
    `).get(participantId, coupleRoomId);

    if (!part) {
      const err = new Error('Participant not authorized in this room');
      err.statusCode = 403;
      err.code = 'UNAUTHORIZED_PARTICIPANT';
      throw err;
    }

    const allParts = this.db.prepare(`
      SELECT id, role, display_name FROM participants
      WHERE room_id = ? AND revoked_at IS NULL
    `).all(coupleRoomId);

    const hostPart = allParts.find(p => p.role === 'host');
    const guestPart = allParts.find(p => p.role === 'guest');

    let ogRoom = this.db.prepare(`
      SELECT * FROM object_guess_rooms WHERE couple_room_id = ?
    `).get(coupleRoomId);

    const now = Date.now();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      if (!ogRoom) {
        const ogRoomId = 'ogroom_' + crypto.randomUUID();
        const firstRoundId = 'oground_' + crypto.randomUUID();
        const initialStatus = guestPart ? 'waiting_for_ready' : 'waiting_for_partner';

        this.db.prepare(`
          INSERT INTO object_guess_rooms (id, couple_room_id, host_participant_id, guest_participant_id, status, current_round_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(ogRoomId, coupleRoomId, hostPart ? hostPart.id : participantId, guestPart ? guestPart.id : null, initialStatus, firstRoundId, now, now);

        this.db.prepare(`
          INSERT INTO object_guess_rounds (id, room_id, round_number, status, host_ready, guest_ready, resolution_version)
          VALUES (?, ?, 1, 'waiting_for_ready', 0, 0, 1)
        `).run(firstRoundId, ogRoomId);

        const [obj1, obj2] = getRandomDistinctPair();
        const hId = hostPart ? hostPart.id : participantId;
        this.db.prepare(`
          INSERT INTO object_guess_assignments (id, round_id, participant_id, object_id)
          VALUES (?, ?, ?, ?)
        `).run('ogass_' + crypto.randomUUID(), firstRoundId, hId, obj1.id);

        if (guestPart) {
          this.db.prepare(`
            INSERT INTO object_guess_assignments (id, round_id, participant_id, object_id)
            VALUES (?, ?, ?, ?)
          `).run('ogass_' + crypto.randomUUID(), firstRoundId, guestPart.id, obj2.id);
        }

        this.db.exec('COMMIT;');
        return this.getObjectGuessRoomSnapshot(ogRoomId, participantId);
      } else {

        if (!ogRoom.guest_participant_id && guestPart) {
          this.db.prepare(`
            UPDATE object_guess_rooms
            SET guest_participant_id = ?, status = 'waiting_for_ready', updated_at = ?
            WHERE id = ?
          `).run(guestPart.id, now, ogRoom.id);

          const existingGuestAss = this.db.prepare(`
            SELECT * FROM object_guess_assignments
            WHERE round_id = ? AND participant_id = ?
          `).get(ogRoom.current_round_id, guestPart.id);

          if (!existingGuestAss) {
            const hostAss = this.db.prepare(`
              SELECT object_id FROM object_guess_assignments WHERE round_id = ?
            `).get(ogRoom.current_round_id);
            let [objA, objB] = getRandomDistinctPair();
            let guestObj = (hostAss && objA.id === hostAss.object_id) ? objB : objA;
            this.db.prepare(`
              INSERT INTO object_guess_assignments (id, round_id, participant_id, object_id)
              VALUES (?, ?, ?, ?)
            `).run('ogass_' + crypto.randomUUID(), ogRoom.current_round_id, guestPart.id, guestObj.id);
          }
        }

        this.db.exec('COMMIT;');
        return this.getObjectGuessRoomSnapshot(ogRoom.id, participantId);
      }
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  setObjectGuessReady(ogRoomId, participantId, isReady) {
    this.assertGameMembership('object_guess_rooms', ogRoomId, participantId);
    const ogRoom = this.db.prepare(`SELECT * FROM object_guess_rooms WHERE id = ?`).get(ogRoomId);
    if (!ogRoom) {
      const err = new Error('Object guess room not found');
      err.statusCode = 404;
      throw err;
    }

    const round = this.db.prepare(`SELECT * FROM object_guess_rounds WHERE id = ?`).get(ogRoom.current_round_id);
    if (!round) {
      const err = new Error('Active round not found');
      err.statusCode = 404;
      throw err;
    }

    if (round.status !== 'waiting_for_ready') {
      return this.getObjectGuessRoomSnapshot(ogRoomId, participantId);
    }

    const isHost = (participantId === ogRoom.host_participant_id);
    const isGuest = (participantId === ogRoom.guest_participant_id);
    if (!isHost && !isGuest) {
      const err = new Error('Participant not in this game room');
      err.statusCode = 403;
      throw err;
    }

    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      if (isHost) {
        this.db.prepare(`UPDATE object_guess_rounds SET host_ready = ? WHERE id = ?`).run(isReady ? 1 : 0, round.id);
      } else {
        this.db.prepare(`UPDATE object_guess_rounds SET guest_ready = ? WHERE id = ?`).run(isReady ? 1 : 0, round.id);
      }

      const updatedRound = this.db.prepare(`SELECT * FROM object_guess_rounds WHERE id = ?`).get(round.id);

      if (updatedRound.host_ready === 1 && updatedRound.guest_ready === 1 && ogRoom.host_participant_id && ogRoom.guest_participant_id) {

        const assCount = this.db.prepare(`
          SELECT COUNT(*) as count FROM object_guess_assignments WHERE round_id = ?
        `).get(round.id).count;

        if (assCount < 2) {
          const [obj1, obj2] = getRandomDistinctPair();
          this.db.prepare(`DELETE FROM object_guess_assignments WHERE round_id = ?`).run(round.id);
          this.db.prepare(`
            INSERT INTO object_guess_assignments (id, round_id, participant_id, object_id)
            VALUES (?, ?, ?, ?), (?, ?, ?, ?)
          `).run(
            'ogass_' + crypto.randomUUID(), round.id, ogRoom.host_participant_id, obj1.id,
            'ogass_' + crypto.randomUUID(), round.id, ogRoom.guest_participant_id, obj2.id
          );
        }

        this.db.prepare(`
          UPDATE object_guess_rounds SET status = 'active', started_at = ? WHERE id = ?
        `).run(now, round.id);

        this.db.prepare(`
          UPDATE object_guess_rooms SET status = 'active', updated_at = ? WHERE id = ?
        `).run(now, ogRoom.id);
      }

      this.db.exec('COMMIT;');
      return this.getObjectGuessRoomSnapshot(ogRoomId, participantId);
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  submitObjectGuess(ogRoomId, participantId, rawGuess, { requestId = null } = {}) {
    this.assertGameMembership('object_guess_rooms', ogRoomId, participantId);
    const ogRoom = this.db.prepare(`SELECT * FROM object_guess_rooms WHERE id = ?`).get(ogRoomId);
    if (!ogRoom) {
      const err = new Error('Object guess room not found');
      err.statusCode = 404;
      throw err;
    }

    const round = this.db.prepare(`SELECT * FROM object_guess_rounds WHERE id = ?`).get(ogRoom.current_round_id);
    if (!round) {
      const err = new Error('Round not found');
      err.statusCode = 404;
      throw err;
    }

    if (round.status === 'completed') {
      return {
        isCorrect: false,
        roundStatus: 'completed',
        winnerParticipantId: round.winner_participant_id,
        alreadyCompleted: true,
        message: 'This round is already over!'
      };
    }

    if (round.status !== 'active') {
      return {
        isCorrect: false,
        roundStatus: round.status,
        message: 'Waiting for both players to be ready!'
      };
    }

    if (participantId !== ogRoom.host_participant_id && participantId !== ogRoom.guest_participant_id) {
      return {
        isCorrect: false,
        roundStatus: round.status,
        message: 'You are not a participant in this room!'
      };
    }

    const isHost = (participantId === ogRoom.host_participant_id);
    const opponentId = isHost ? ogRoom.guest_participant_id : ogRoom.host_participant_id;

    if (!opponentId) {
      return {
        isCorrect: false,
        roundStatus: round.status,
        message: 'Waiting for your partner to join!'
      };
    }

    const opponentAss = this.db.prepare(`
      SELECT object_id FROM object_guess_assignments
      WHERE round_id = ? AND participant_id = ?
    `).get(round.id, opponentId);

    if (!opponentAss) {
      const err = new Error('Opponent secret assignment missing');
      err.statusCode = 500;
      throw err;
    }

    const targetObject = getObjectById(opponentAss.object_id);
    const validation = validateGuess(rawGuess, targetObject);
    const now = Date.now();
    const guessId = 'ogguess_' + crypto.randomUUID();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        INSERT INTO object_guess_guesses (id, round_id, participant_id, raw_guess, normalized_guess, result, created_at, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        guessId,
        round.id,
        participantId,
        (rawGuess || '').substring(0, 100),
        validation.normalizedGuess,
        validation.isCorrect ? 'correct' : 'incorrect',
        now,
        requestId
      );

      if (validation.isCorrect) {

        const updateResult = this.db.prepare(`
          UPDATE object_guess_rounds
          SET status = 'completed',
              winner_participant_id = ?,
              completed_at = ?,
              resolution_version = resolution_version + 1
          WHERE id = ? AND status = 'active' AND winner_participant_id IS NULL
        `).run(participantId, now, round.id);

        if (updateResult.changes === 1) {

          this.db.prepare(`
            UPDATE object_guess_rooms SET status = 'completed', updated_at = ? WHERE id = ?
          `).run(now, ogRoom.id);

          this.db.exec('COMMIT;');
          return {
            guessId,
            isCorrect: true,
            roundStatus: 'completed',
            winnerParticipantId: participantId,
            isWinner: true,
            message: 'YOU GOT IT!',
            snapshot: this.getObjectGuessRoomSnapshot(ogRoom.id, participantId)
          };
        } else {

          const latestRound = this.db.prepare(`SELECT * FROM object_guess_rounds WHERE id = ?`).get(round.id);
          this.db.exec('COMMIT;');
          return {
            guessId,
            isCorrect: true,
            roundStatus: 'completed',
            winnerParticipantId: latestRound.winner_participant_id,
            isWinner: (latestRound.winner_participant_id === participantId),
            message: 'Round already resolved!',
            snapshot: this.getObjectGuessRoomSnapshot(ogRoom.id, participantId)
          };
        }
      }

      this.db.exec('COMMIT;');
      return {
        guessId,
        isCorrect: false,
        roundStatus: 'active',
        message: 'Nope, not that one! Try again'
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  declareObjectGuessWinner(ogRoomId, callerParticipantId, winnerParticipantId) {
    this.assertGameMembership('object_guess_rooms', ogRoomId, callerParticipantId);
    const ogRoom = this.db.prepare(`SELECT * FROM object_guess_rooms WHERE id = ?`).get(ogRoomId);
    if (!ogRoom) {
      const err = new Error('Object guess room not found');
      err.statusCode = 404;
      throw err;
    }

    if (callerParticipantId !== ogRoom.host_participant_id && callerParticipantId !== ogRoom.guest_participant_id) {
      const err = new Error('Not authorized for this room');
      err.statusCode = 403;
      throw err;
    }

    const round = this.db.prepare(`
      SELECT * FROM object_guess_rounds
      WHERE room_id = ? AND status = 'active'
      ORDER BY round_number DESC LIMIT 1
    `).get(ogRoom.id);

    if (!round) {
      const err = new Error('No active round found');
      err.statusCode = 400;
      throw err;
    }

    const now = Date.now();
    const finalWinnerId = (winnerParticipantId === 'draw' || !winnerParticipantId) ? null : winnerParticipantId;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const updateResult = this.db.prepare(`
        UPDATE object_guess_rounds
        SET status = 'completed',
            winner_participant_id = ?,
            completed_at = ?,
            resolution_version = resolution_version + 1
        WHERE id = ? AND status = 'active'
      `).run(finalWinnerId, now, round.id);

      if (updateResult.changes === 1) {
        this.db.prepare(`
          UPDATE object_guess_rooms SET status = 'completed', updated_at = ? WHERE id = ?
        `).run(now, ogRoom.id);
      }

      this.db.exec('COMMIT;');

      return {
        roundStatus: 'completed',
        winnerParticipantId: finalWinnerId,
        isWinner: (finalWinnerId === callerParticipantId),
        isDraw: !finalWinnerId,
        snapshot: this.getObjectGuessRoomSnapshot(ogRoom.id, callerParticipantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  sendObjectGuessChat(ogRoomId, participantId, body, clientMessageId = null) {
    this.assertGameMembership('object_guess_rooms', ogRoomId, participantId);
    body = this.validateGameMessage(body, 500);
    if (clientMessageId !== null) return this.onceGameChat('object_guess_rooms', ogRoomId, participantId, clientMessageId, body, () => this.sendObjectGuessChat(ogRoomId, participantId, body));
    const ogRoom = this.db.prepare(`SELECT * FROM object_guess_rooms WHERE id = ?`).get(ogRoomId);
    if (!ogRoom) throw new Error('Room not found');
    this.assertRoomMembership(ogRoom.couple_room_id, participantId);

    const trimmed = (body || '').trim().substring(0, 500);
    if (!trimmed) throw new Error('Message body cannot be empty');

    const part = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = part ? part.display_name : 'Partner';
    const now = Date.now();
    const msgId = 'ogmsg_' + crypto.randomUUID();

    this.db.prepare(`
      INSERT INTO object_guess_messages (id, room_id, round_id, sender_participant_id, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(msgId, ogRoom.id, ogRoom.current_round_id, participantId, senderName, trimmed, now);

    return {
      id: msgId,
      roomId: ogRoom.id,
      roundId: ogRoom.current_round_id,
      senderParticipantId: participantId,
      senderName,
      body: trimmed,
      createdAt: now
    };
  }

  requestObjectGuessRematch(ogRoomId, participantId) {
    this.assertGameMembership('object_guess_rooms', ogRoomId, participantId);
    const ogRoom = this.db.prepare(`SELECT * FROM object_guess_rooms WHERE id = ?`).get(ogRoomId);
    if (!ogRoom) throw new Error('Room not found');
    this.assertRoomMembership(ogRoom.couple_room_id, participantId);

    const currentRound = this.db.prepare(`SELECT * FROM object_guess_rounds WHERE id = ?`).get(ogRoom.current_round_id);
    if (!currentRound) throw new Error('Round not found');

    const now = Date.now();
    const newRoundId = 'oground_' + crypto.randomUUID();
    const newRoundNumber = currentRound.round_number + 1;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        INSERT INTO object_guess_rounds (id, room_id, round_number, status, host_ready, guest_ready, resolution_version)
        VALUES (?, ?, ?, 'waiting_for_ready', 0, 0, 1)
      `).run(newRoundId, ogRoom.id, newRoundNumber);

      const [obj1, obj2] = getRandomDistinctPair();
      this.db.prepare(`
        INSERT INTO object_guess_assignments (id, round_id, participant_id, object_id)
        VALUES (?, ?, ?, ?), (?, ?, ?, ?)
      `).run(
        'ogass_' + crypto.randomUUID(), newRoundId, ogRoom.host_participant_id, obj1.id,
        'ogass_' + crypto.randomUUID(), newRoundId, ogRoom.guest_participant_id, obj2.id
      );

      this.db.prepare(`
        UPDATE object_guess_rooms SET current_round_id = ?, status = 'waiting_for_ready', updated_at = ?
        WHERE id = ?
      `).run(newRoundId, now, ogRoom.id);

      this.db.exec('COMMIT;');
      return this.getObjectGuessRoomSnapshot(ogRoom.id, participantId);
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  getObjectGuessRoomSnapshot(ogRoomId, requestingParticipantId) {
    const room = this.db.prepare(`SELECT * FROM object_guess_rooms WHERE id = ?`).get(ogRoomId);
    if (!room) return null;
    this.assertRoomMembership(room.couple_room_id, requestingParticipantId);

    const host = room.host_participant_id
      ? this.db.prepare(`SELECT id, display_name, role FROM participants WHERE id = ?`).get(room.host_participant_id)
      : null;

    const guest = room.guest_participant_id
      ? this.db.prepare(`SELECT id, display_name, role FROM participants WHERE id = ?`).get(room.guest_participant_id)
      : null;

    const round = this.db.prepare(`SELECT * FROM object_guess_rounds WHERE id = ?`).get(room.current_round_id);

    const messages = this.db.prepare(`
      SELECT id, sender_participant_id, sender_name, body, created_at
      FROM object_guess_messages
      WHERE room_id = ? AND round_id = ?
      ORDER BY created_at ASC LIMIT 100
    `).all(room.id, room.current_round_id);

    const guesses = this.db.prepare(`
      SELECT id, participant_id, raw_guess, result, created_at
      FROM object_guess_guesses
      WHERE round_id = ?
      ORDER BY created_at DESC LIMIT 50
    `).all(room.current_round_id);

    let myAssignment = null;
    let revealedAssignments = null;

    const myAssRecord = this.db.prepare(`
      SELECT object_id FROM object_guess_assignments WHERE round_id = ? AND participant_id = ?
    `).get(room.current_round_id, requestingParticipantId);

    if (myAssRecord) {
      myAssignment = getObjectById(myAssRecord.object_id);
    }

    if (round && round.status === 'completed') {
      const allAss = this.db.prepare(`
        SELECT participant_id, object_id FROM object_guess_assignments WHERE round_id = ?
      `).all(room.current_round_id);

      revealedAssignments = {};
      allAss.forEach(a => {
        revealedAssignments[a.participant_id] = getObjectById(a.object_id);
      });
    }

    return {
      roomId: room.id,
      coupleRoomId: room.couple_room_id,
      status: room.status,
      currentRound: round ? {
        id: round.id,
        roundNumber: round.round_number,
        status: round.status,
        hostReady: !!round.host_ready,
        guestReady: !!round.guest_ready,
        winnerParticipantId: round.winner_participant_id,
        startedAt: round.started_at,
        completedAt: round.completed_at
      } : null,
      host,
      guest,
      myParticipantId: requestingParticipantId,
      myRole: (host && host.id === requestingParticipantId) ? 'host' : 'guest',
      myAssignment,
      version: room.state_version,
      revealedAssignments,
      messages,
      guesses
    };
  }

  getOrCreateGuessNumberRoom(coupleRoomId, requestingParticipantId) {
    const coupleRoom = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(coupleRoomId);
    if (!coupleRoom) throw new Error('Couple room not found');

    const participants = this.db.prepare(`
      SELECT id, role, display_name FROM participants
      WHERE room_id = ? AND revoked_at IS NULL
    `).all(coupleRoomId);

    const host = participants.find(p => p.role === 'host');
    const guest = participants.find(p => p.role === 'guest');

    if (!host) throw new Error('Couple room has no active host');

    let gnRoom = this.db.prepare(`
      SELECT * FROM guess_number_rooms WHERE couple_room_id = ?
    `).get(coupleRoomId);

    const now = Date.now();

    if (!gnRoom) {
      const gnRoomId = 'gnr_' + crypto.randomUUID();
      const firstRoundId = 'gnrnd_' + crypto.randomUUID();
      const initialStatus = guest ? 'selecting' : 'waiting_for_partner';

      this.db.exec('BEGIN TRANSACTION;');
      try {
        this.db.prepare(`
          INSERT INTO guess_number_rooms (id, couple_room_id, host_participant_id, guest_participant_id, status, current_round_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(gnRoomId, coupleRoomId, host.id, guest ? guest.id : null, initialStatus, firstRoundId, now, now);

        this.db.prepare(`
          INSERT INTO guess_number_rounds (id, room_id, round_number, status, host_locked, guest_locked, resolution_version)
          VALUES (?, ?, 1, 'selecting', 0, 0, 1)
        `).run(firstRoundId, gnRoomId);

        this.db.exec('COMMIT;');
        gnRoom = this.db.prepare(`SELECT * FROM guess_number_rooms WHERE id = ?`).get(gnRoomId);
      } catch (err) {
        this.db.exec('ROLLBACK;');
        throw err;
      }
    } else {

      if (!gnRoom.guest_participant_id && guest) {
        this.db.prepare(`
          UPDATE guess_number_rooms
          SET guest_participant_id = ?, status = 'selecting', updated_at = ?
          WHERE id = ?
        `).run(guest.id, now, gnRoom.id);
        gnRoom = this.db.prepare(`SELECT * FROM guess_number_rooms WHERE id = ?`).get(gnRoom.id);
      }
    }

    return this.getGuessNumberRoomSnapshot(gnRoom.id, requestingParticipantId);
  }

  lockGuessNumberSecret(gnRoomId, participantId, secretInput) {
    this.assertGameMembership('guess_number_rooms', gnRoomId, participantId);
    const val = validateNumberInput(secretInput);
    if (!val.valid) {
      const err = new Error(val.message);
      err.code = val.error;
      throw err;
    }
    const secretNum = val.number;

    const gnRoom = this.db.prepare(`SELECT * FROM guess_number_rooms WHERE id = ?`).get(gnRoomId);
    if (!gnRoom) throw new Error('Guess number room not found');

    const round = this.db.prepare(`SELECT * FROM guess_number_rounds WHERE id = ?`).get(gnRoom.current_round_id);
    if (!round) throw new Error('Active round not found');

    if (round.status !== 'selecting') {
      const err = new Error('Secret numbers can only be chosen in the selecting phase');
      err.code = 'INVALID_ROUND_STATE';
      throw err;
    }

    const isHost = (participantId === gnRoom.host_participant_id);
    const isGuest = (participantId === gnRoom.guest_participant_id);
    if (!isHost && !isGuest) {
      const err = new Error('Participant is not a member of this couple game');
      err.code = 'UNAUTHORIZED_PARTICIPANT';
      throw err;
    }

    if (isHost && round.host_locked) {
      const err = new Error('You already locked your secret number!');
      err.code = 'SECRET_ALREADY_LOCKED';
      throw err;
    }
    if (isGuest && round.guest_locked) {
      const err = new Error('You already locked your secret number!');
      err.code = 'SECRET_ALREADY_LOCKED';
      throw err;
    }

    this.db.exec('BEGIN TRANSACTION;');
    try {
      if (isHost) {
        this.db.prepare(`
          UPDATE guess_number_rounds
          SET host_secret = ?, host_locked = 1
          WHERE id = ?
        `).run(secretNum, round.id);
      } else {
        this.db.prepare(`
          UPDATE guess_number_rounds
          SET guest_secret = ?, guest_locked = 1
          WHERE id = ?
        `).run(secretNum, round.id);
      }

      const updatedRound = this.db.prepare(`SELECT * FROM guess_number_rounds WHERE id = ?`).get(round.id);
      let roundStarted = false;

      if (updatedRound.host_locked && updatedRound.guest_locked) {
        roundStarted = true;
        const now = Date.now();

        const startingTurn = (updatedRound.round_number % 2 !== 0)
          ? gnRoom.host_participant_id
          : (gnRoom.guest_participant_id || gnRoom.host_participant_id);

        this.db.prepare(`
          UPDATE guess_number_rounds
          SET status = 'playing', current_turn_participant_id = ?, started_at = ?, resolution_version = resolution_version + 1
          WHERE id = ?
        `).run(startingTurn, now, round.id);

        this.db.prepare(`
          UPDATE guess_number_rooms
          SET status = 'playing', updated_at = ?
          WHERE id = ?
        `).run(now, gnRoom.id);
      }

      this.db.exec('COMMIT;');
      return {
        roundStarted,
        snapshot: this.getGuessNumberRoomSnapshot(gnRoom.id, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  submitGuessNumberGuess(gnRoomId, participantId, guessInput, requestId = null) {
    this.assertGameMembership('guess_number_rooms', gnRoomId, participantId);
    const gnRoom = this.db.prepare(`SELECT * FROM guess_number_rooms WHERE id = ?`).get(gnRoomId);
    if (!gnRoom) throw new Error('Guess number room not found');

    const round = this.db.prepare(`SELECT * FROM guess_number_rounds WHERE id = ?`).get(gnRoom.current_round_id);
    if (!round) throw new Error('Round not found');

    if (round.status === 'completed') {
      const err = new Error('This round is already completed!');
      err.code = 'ROUND_ALREADY_COMPLETED';
      throw err;
    }

    if (round.status !== 'playing') {
      const err = new Error('Game is not currently active');
      err.code = 'GAME_NOT_ACTIVE';
      throw err;
    }

    if (requestId) {
      const existingGuess = this.db.prepare(`
        SELECT * FROM guess_number_guesses
        WHERE round_id = ? AND participant_id = ? AND request_id = ?
      `).get(round.id, participantId, requestId);
      if (existingGuess) {
        return {
          idempotent: true,
          guessId: existingGuess.id,
          guess: existingGuess.guess,
          clue: existingGuess.clue,
          isClose: !!existingGuess.is_close,
          message: existingGuess.clue === CLUES.CORRECT ? UI_COPY.CORRECT : (existingGuess.clue === CLUES.HIGHER ? UI_COPY.HIGHER : UI_COPY.LOWER),
          isWinner: (existingGuess.clue === CLUES.CORRECT && round.winner_participant_id === participantId),
          snapshot: this.getGuessNumberRoomSnapshot(gnRoom.id, participantId)
        };
      }
    }

    if (round.current_turn_participant_id !== participantId) {
      const err = new Error(UI_COPY.OPPONENT_TURN);
      err.code = 'NOT_YOUR_TURN';
      throw err;
    }

    const val = validateNumberInput(guessInput);
    if (!val.valid) {
      const err = new Error(val.message);
      err.code = val.error;
      throw err;
    }
    const guessNum = val.number;

    const duplicate = this.db.prepare(`
      SELECT id FROM guess_number_guesses
      WHERE round_id = ? AND participant_id = ? AND guess = ?
    `).get(round.id, participantId, guessNum);

    if (duplicate) {
      const err = new Error("You already guessed that number, silly!");
      err.code = 'DUPLICATE_GUESS';
      throw err;
    }

    const isHost = (participantId === gnRoom.host_participant_id);
    const targetSecret = isHost ? round.guest_secret : round.host_secret;

    if (targetSecret == null) {
      const err = new Error("Partner secret has not been registered");
      err.code = 'MISSING_TARGET_SECRET';
      throw err;
    }

    const evalResult = evaluateGuess(guessNum, targetSecret);
    const guessId = 'gng_' + crypto.randomUUID();
    const now = Date.now();

    this.db.exec('BEGIN TRANSACTION;');
    try {
      const seqRow = this.db.prepare(`
        SELECT COUNT(*) as cnt FROM guess_number_guesses WHERE round_id = ?
      `).get(round.id);
      const sequence = (seqRow?.cnt || 0) + 1;

      this.db.prepare(`
        INSERT INTO guess_number_guesses (id, round_id, participant_id, guess, clue, is_close, sequence, created_at, request_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(guessId, round.id, participantId, guessNum, evalResult.clue, evalResult.isClose ? 1 : 0, sequence, now, requestId);

      let isWinner = false;

      if (evalResult.isCorrect) {

        const updateResult = this.db.prepare(`
          UPDATE guess_number_rounds
          SET status = 'completed', winner_participant_id = ?, completed_at = ?, resolution_version = resolution_version + 1
          WHERE id = ? AND status = 'playing' AND winner_participant_id IS NULL
        `).run(participantId, now, round.id);

        if (updateResult.changes > 0) {
          isWinner = true;
          this.db.prepare(`
            UPDATE guess_number_rooms SET status = 'completed', updated_at = ? WHERE id = ?
          `).run(now, gnRoom.id);
        }
      } else {

        const nextTurn = isHost ? gnRoom.guest_participant_id : gnRoom.host_participant_id;
        this.db.prepare(`
          UPDATE guess_number_rounds
          SET current_turn_participant_id = ?, resolution_version = resolution_version + 1
          WHERE id = ?
        `).run(nextTurn, round.id);
      }

      this.db.exec('COMMIT;');

      return {
        guessId,
        guess: guessNum,
        clue: evalResult.clue,
        isClose: evalResult.isClose,
        message: evalResult.message,
        isWinner,
        snapshot: this.getGuessNumberRoomSnapshot(gnRoom.id, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  sendGuessNumberChat(gnRoomId, participantId, body, clientMessageId = null) {
    this.assertGameMembership('guess_number_rooms', gnRoomId, participantId);
    body = this.validateGameMessage(body, 500);
    if (clientMessageId !== null) return this.onceGameChat('guess_number_rooms', gnRoomId, participantId, clientMessageId, body, () => this.sendGuessNumberChat(gnRoomId, participantId, body));
    const trimmed = (body || '').trim();
    if (!trimmed) throw new Error('Message body cannot be empty');

    const gnRoom = this.db.prepare(`SELECT * FROM guess_number_rooms WHERE id = ?`).get(gnRoomId);
    if (!gnRoom) throw new Error('Room not found');
    this.assertRoomMembership(gnRoom.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Partner';

    const msgId = 'gnm_' + crypto.randomUUID();
    const now = Date.now();

    this.db.prepare(`
      INSERT INTO guess_number_messages (id, room_id, round_id, sender_participant_id, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(msgId, gnRoom.id, gnRoom.current_round_id, participantId, senderName, trimmed, now);

    return {
      id: msgId,
      roomId: gnRoom.id,
      roundId: gnRoom.current_round_id,
      senderParticipantId: participantId,
      senderName,
      body: trimmed,
      createdAt: now
    };
  }

  requestGuessNumberRematch(gnRoomId, participantId) {
    this.assertGameMembership('guess_number_rooms', gnRoomId, participantId);
    const gnRoom = this.db.prepare(`SELECT * FROM guess_number_rooms WHERE id = ?`).get(gnRoomId);
    if (!gnRoom) throw new Error('Room not found');
    this.assertRoomMembership(gnRoom.couple_room_id, participantId);

    const currentRound = this.db.prepare(`SELECT * FROM guess_number_rounds WHERE id = ?`).get(gnRoom.current_round_id);
    if (!currentRound) throw new Error('Current round not found');

    const newRoundId = 'gnrnd_' + crypto.randomUUID();
    const nextRoundNumber = currentRound.round_number + 1;
    const now = Date.now();

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.prepare(`
        INSERT INTO guess_number_rounds (id, room_id, round_number, status, host_locked, guest_locked, resolution_version)
        VALUES (?, ?, ?, 'selecting', 0, 0, 1)
      `).run(newRoundId, gnRoom.id, nextRoundNumber);

      this.db.prepare(`
        UPDATE guess_number_rooms
        SET current_round_id = ?, status = 'selecting', updated_at = ?
        WHERE id = ?
      `).run(newRoundId, now, gnRoom.id);

      this.db.exec('COMMIT;');
      return {
        newRoundId,
        roundNumber: nextRoundNumber,
        snapshot: this.getGuessNumberRoomSnapshot(gnRoom.id, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  getGuessNumberRoomSnapshot(gnRoomId, requestingParticipantId) {
    const room = this.db.prepare(`SELECT * FROM guess_number_rooms WHERE id = ?`).get(gnRoomId);
    if (!room) return null;
    this.assertRoomMembership(room.couple_room_id, requestingParticipantId);

    const host = room.host_participant_id
      ? this.db.prepare(`SELECT id, display_name, role FROM participants WHERE id = ?`).get(room.host_participant_id)
      : null;

    const guest = room.guest_participant_id
      ? this.db.prepare(`SELECT id, display_name, role FROM participants WHERE id = ?`).get(room.guest_participant_id)
      : null;

    const round = this.db.prepare(`SELECT * FROM guess_number_rounds WHERE id = ?`).get(room.current_round_id);

    const messages = this.db.prepare(`
      SELECT id, sender_participant_id, sender_name, body, created_at
      FROM guess_number_messages
      WHERE room_id = ? AND round_id = ?
      ORDER BY created_at ASC LIMIT 100
    `).all(room.id, room.current_round_id);

    const guesses = this.db.prepare(`
      SELECT id, participant_id, guess, clue, is_close, sequence, created_at
      FROM guess_number_guesses
      WHERE round_id = ?
      ORDER BY sequence ASC LIMIT 100
    `).all(room.current_round_id);

    const isHost = (host && host.id === requestingParticipantId);
    const isGuest = (guest && guest.id === requestingParticipantId);
    if (!isHost && !isGuest) {
      return {
        success: false,
        error: 'ACCESS_DENIED',
        message: 'You are not a participant in this room.'
      };
    }
    const myRole = isHost ? 'host' : 'guest';

    let mySecret = null;
    let myLocked = false;
    let partnerLocked = false;
    let revealedSecrets = null;

    if (round) {
      if (isHost) {
        mySecret = round.host_secret;
        myLocked = !!round.host_locked;
        partnerLocked = !!round.guest_locked;
      } else if (isGuest) {
        mySecret = round.guest_secret;
        myLocked = !!round.guest_locked;
        partnerLocked = !!round.host_locked;
      }

      if (round.status === 'completed') {
        revealedSecrets = {
          hostSecret: round.host_secret,
          guestSecret: round.guest_secret
        };
      }
    }

    const myGuesses = guesses.filter(g => g.participant_id === requestingParticipantId);
    const partnerGuesses = guesses.filter(g => g.participant_id !== requestingParticipantId);
    const myRemainingRange = calculateRemainingRange(myGuesses);

    const isMyTurn = round ? (round.status === 'playing' && round.current_turn_participant_id === requestingParticipantId) : false;

    return {
      roomId: room.id,
      coupleRoomId: room.couple_room_id,
      status: room.status,
      currentRound: round ? {
        id: round.id,
        roundNumber: round.round_number,
        status: round.status,
        currentTurnParticipantId: round.current_turn_participant_id,
        isMyTurn,
        hostLocked: !!round.host_locked,
        guestLocked: !!round.guest_locked,
        winnerParticipantId: round.winner_participant_id,
        startedAt: round.started_at,
        completedAt: round.completed_at
      } : null,
      host,
      guest,
      myParticipantId: requestingParticipantId,
      myRole,
      mySecret,
      version: room.state_version,
      myLocked,
      partnerLocked,
      revealedSecrets,
      myRemainingRange,
      myGuesses,
      partnerGuesses,
      allGuesses: guesses,
      messages
    };
  }

  getOrCreateMiniSudokuRoom(coupleRoomId, participantId, { puzzleId = null, difficulty = 'easy', mode = 'solve_together' } = {}) {
    const coupleRoom = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(coupleRoomId);
    if (!coupleRoom) throw new Error('Couple room not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, coupleRoomId);
    if (!participant) throw new Error('Participant does not belong to this couple room');

    let msRoom = this.db.prepare(`
      SELECT * FROM mini_sudoku_rooms
      WHERE couple_room_id = ? AND status != 'abandoned'
      ORDER BY updated_at DESC LIMIT 1
    `).get(coupleRoomId);

    const now = Date.now();

    if (!msRoom) {

      const puzzle = puzzleId ? getPuzzleById(puzzleId) : getRandomPuzzleByDifficulty(difficulty);
      const hostPartId = (participant.role === 'host') ? participantId : coupleRoom.host_participant_id || participantId;
      const guestPart = this.db.prepare(`SELECT id FROM participants WHERE room_id = ? AND role = 'guest'`).get(coupleRoomId);
      const guestPartId = guestPart ? guestPart.id : (participant.role === 'guest' ? participantId : null);

      const newRoomId = 'ms_' + crypto.randomUUID();
      const initialBoardJson = JSON.stringify(puzzle.givens);
      const givensJson = JSON.stringify(puzzle.givens);
      const solutionJson = JSON.stringify(puzzle.solution);

      this.db.prepare(`
        INSERT INTO mini_sudoku_rooms (
          id, couple_room_id, host_participant_id, guest_participant_id,
          puzzle_id, puzzle_version, difficulty, mode, status,
          board, givens, solution, revision, move_count, hint_count,
          current_turn_participant_id, started_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, 0, 0, 0, ?, ?, ?, ?)
      `).run(
        newRoomId, coupleRoomId, hostPartId, guestPartId,
        puzzle.puzzleId, puzzle.version, puzzle.difficulty, mode,
        initialBoardJson, givensJson, solutionJson, hostPartId, now, now, now
      );

      msRoom = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(newRoomId);
    } else {

      if (!msRoom.guest_participant_id && participant.role === 'guest') {
        this.db.prepare(`
          UPDATE mini_sudoku_rooms
          SET guest_participant_id = ?, updated_at = ?
          WHERE id = ?
        `).run(participantId, now, msRoom.id);
        msRoom.guest_participant_id = participantId;
      }
    }

    return this.getMiniSudokuRoomSnapshot(msRoom.id, participantId);
  }

  getMiniSudokuRoomSnapshot(msRoomId, requestingParticipantId) {
    const room = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(msRoomId);
    if (!room) throw new Error('Mini Sudoku room not found');
    this.assertRoomMembership(room.couple_room_id, requestingParticipantId);

    const host = this.db.prepare(`SELECT id, display_name, avatar FROM participants WHERE id = ?`).get(room.host_participant_id);
    const guest = room.guest_participant_id
      ? this.db.prepare(`SELECT id, display_name, avatar FROM participants WHERE id = ?`).get(room.guest_participant_id)
      : null;

    const isHost = (requestingParticipantId === room.host_participant_id);
    const isGuest = (requestingParticipantId === room.guest_participant_id);
    const myRole = isHost ? 'host' : (isGuest ? 'guest' : 'spectator');

    const board = JSON.parse(room.board);
    const givens = JSON.parse(room.givens);
    const solution = (room.status === 'completed') ? JSON.parse(room.solution) : null;
    const puzzle = getPuzzleById(room.puzzle_id);

    const isMyTurn = (room.mode === 'take_turns')
      ? (room.current_turn_participant_id === requestingParticipantId)
      : true;

    const recentMoves = this.db.prepare(`
      SELECT m.*, p.display_name as actor_name
      FROM mini_sudoku_moves m
      LEFT JOIN participants p ON m.participant_id = p.id
      WHERE m.room_id = ?
      ORDER BY m.created_at DESC LIMIT 15
    `).all(msRoomId);

    const messages = this.db.prepare(`
      SELECT * FROM mini_sudoku_messages
      WHERE room_id = ?
      ORDER BY created_at ASC LIMIT 30
    `).all(msRoomId);

    return {
      roomId: room.id,
      coupleRoomId: room.couple_room_id,
      puzzleId: room.puzzle_id,
      puzzleVersion: room.puzzle_version,
      puzzleTitle: puzzle ? puzzle.title : 'Mini Sudoku',
      difficulty: room.difficulty,
      theme: puzzle ? puzzle.theme : 'Co-op',
      description: puzzle ? puzzle.description : '',
      mode: room.mode,
      status: room.status,
      board,
      givens,
      solution,
      revision: room.revision,
      moveCount: room.move_count,
      hintCount: room.hint_count,
      currentTurnParticipantId: room.current_turn_participant_id,
      isMyTurn,
      startedAt: room.started_at,
      completedAt: room.completed_at,
      elapsedSeconds: room.elapsed_seconds,
      host,
      guest,
      myParticipantId: requestingParticipantId,
      myRole,
      recentMoves,
      messages
    };
  }

  submitMiniSudokuMove(msRoomId, participantId, { moveId, cellIndex, value, expectedRevision }) {
    this.assertGameMembership('mini_sudoku_rooms', msRoomId, participantId);
    const room = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(msRoomId);
    if (!room) throw new Error('Mini Sudoku room not found');

    const isHost = (participantId === room.host_participant_id);
    const isGuest = (participantId === room.guest_participant_id);
    if (!isHost && !isGuest) {
      const err = new Error('Participant is not a member of this game room');
      err.code = 'NOT_A_SESSION_MEMBER';
      throw err;
    }

    if (moveId) {
      const existing = this.db.prepare(`SELECT * FROM mini_sudoku_moves WHERE id = ?`).get(moveId);
      if (existing) {
        return {
          success: true,
          isDuplicate: true,
          moveId,
          revision: room.revision,
          snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
        };
      }
    }

    if (room.status === 'completed' || room.status === 'abandoned') {
      const err = new Error('This puzzle session is already complete!');
      err.code = 'SESSION_NOT_ACTIVE';
      throw err;
    }

    const board = JSON.parse(room.board);
    const givens = JSON.parse(room.givens);
    const solution = JSON.parse(room.solution);

    const valResult = validateCellInput(cellIndex, value, givens);
    if (!valResult.valid) {
      const err = new Error(valResult.message);
      err.code = valResult.error;
      throw err;
    }

    if (expectedRevision !== undefined && expectedRevision !== null && expectedRevision !== room.revision) {
      const err = new Error("The board was just updated by your partner, love. Syncing the latest board!");
      err.code = 'STALE_REVISION';
      err.latestRevision = room.revision;
      err.snapshot = this.getMiniSudokuRoomSnapshot(msRoomId, participantId);
      throw err;
    }

    if (room.mode === 'take_turns' && value !== null) {
      if (room.current_turn_participant_id && room.current_turn_participant_id !== participantId) {
        const err = new Error("It's your partner's turn to place a number!");
        err.code = 'NOT_YOUR_TURN';
        throw err;
      }
    }

    const previousValue = board[cellIndex];
    board[cellIndex] = value;

    const conflicts = getCellConflicts(board, cellIndex, value);

    const isComplete = isBoardComplete(board, solution);
    const now = Date.now();
    const newRevision = room.revision + 1;
    const newMoveCount = room.move_count + 1;
    const newStatus = isComplete ? 'completed' : room.status;
    const completedAt = isComplete ? now : null;

    let nextTurnId = room.current_turn_participant_id;
    if (room.mode === 'take_turns' && value !== null) {
      nextTurnId = (participantId === room.host_participant_id)
        ? (room.guest_participant_id || room.host_participant_id)
        : room.host_participant_id;
    }

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.prepare(`
        UPDATE mini_sudoku_rooms
        SET board = ?, revision = ?, move_count = ?, status = ?,
            completed_at = ?, current_turn_participant_id = ?, updated_at = ?
        WHERE id = ?
      `).run(
        JSON.stringify(board), newRevision, newMoveCount, newStatus,
        completedAt, nextTurnId, now, msRoomId
      );

      const actualMoveId = moveId || ('msmv_' + crypto.randomUUID());
      this.db.prepare(`
        INSERT INTO mini_sudoku_moves (
          id, room_id, participant_id, cell_index, value, previous_value, revision, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        actualMoveId, msRoomId, participantId, cellIndex, value, previousValue, newRevision, now
      );

      this.db.exec('COMMIT;');

      return {
        success: true,
        moveId: actualMoveId,
        cellIndex,
        value,
        previousValue,
        revision: newRevision,
        conflicts,
        isComplete,
        snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  undoMiniSudokuMove(msRoomId, participantId) {
    this.assertGameMembership('mini_sudoku_rooms', msRoomId, participantId);
    const room = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(msRoomId);
    if (!room) throw new Error('Mini Sudoku room not found');

    if (room.status === 'completed' || room.status === 'abandoned') {
      const err = new Error('Cannot undo in a completed puzzle!');
      err.code = 'SESSION_NOT_ACTIVE';
      throw err;
    }

    const lastMove = this.db.prepare(`
      SELECT * FROM mini_sudoku_moves
      WHERE room_id = ?
      ORDER BY created_at DESC LIMIT 1
    `).get(msRoomId);

    if (!lastMove) {
      return {
        success: false,
        message: 'No moves to undo yet!',
        snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
      };
    }

    const board = JSON.parse(room.board);
    const givens = JSON.parse(room.givens);
    const targetIdx = lastMove.cell_index;

    if (givens[targetIdx] !== null) {
      return {
        success: false,
        message: 'Cannot undo a given clue cell.',
        snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
      };
    }

    const revertedValue = lastMove.previous_value;
    const currentValue = board[targetIdx];
    board[targetIdx] = revertedValue;

    const now = Date.now();
    const newRevision = room.revision + 1;
    const undoMoveId = 'msundo_' + crypto.randomUUID();

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.prepare(`
        UPDATE mini_sudoku_rooms
        SET board = ?, revision = ?, updated_at = ?
        WHERE id = ?
      `).run(JSON.stringify(board), newRevision, now, msRoomId);

      this.db.prepare(`
        INSERT INTO mini_sudoku_moves (
          id, room_id, participant_id, cell_index, value, previous_value, revision, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        undoMoveId, msRoomId, participantId, targetIdx, revertedValue, currentValue, newRevision, now
      );

      this.db.exec('COMMIT;');

      return {
        success: true,
        cellIndex: targetIdx,
        revertedValue,
        revision: newRevision,
        snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  requestMiniSudokuHint(msRoomId, participantId, { type = 'nudge' } = {}) {
    this.assertGameMembership('mini_sudoku_rooms', msRoomId, participantId);
    const room = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(msRoomId);
    if (!room) throw new Error('Mini Sudoku room not found');

    if (room.status === 'completed' || room.status === 'abandoned') {
      const err = new Error('Puzzle is already complete!');
      err.code = 'SESSION_NOT_ACTIVE';
      throw err;
    }

    const board = JSON.parse(room.board);
    const givens = JSON.parse(room.givens);
    const solution = JSON.parse(room.solution);

    const hint = generateHint(board, givens, solution);
    if (!hint.available) {
      return {
        available: false,
        message: hint.message,
        snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
      };
    }

    const now = Date.now();
    let newRevision = room.revision;
    let isComplete = false;

    this.db.exec('BEGIN TRANSACTION;');
    try {
      if (type === 'reveal' && hint.cellIndex !== undefined) {
        board[hint.cellIndex] = hint.targetValue;
        newRevision = room.revision + 1;
        isComplete = isBoardComplete(board, solution);

        const newStatus = isComplete ? 'completed' : room.status;
        const completedAt = isComplete ? now : null;

        this.db.prepare(`
          UPDATE mini_sudoku_rooms
          SET board = ?, revision = ?, move_count = move_count + 1, hint_count = hint_count + 1,
              status = ?, completed_at = ?, updated_at = ?
          WHERE id = ?
        `).run(
          JSON.stringify(board), newRevision, newStatus, completedAt, now, msRoomId
        );

        this.db.prepare(`
          INSERT INTO mini_sudoku_moves (
            id, room_id, participant_id, cell_index, value, previous_value, revision, created_at
          ) VALUES (?, ?, ?, ?, ?, null, ?, ?)
        `).run(
          'mshint_' + crypto.randomUUID(), msRoomId, participantId, hint.cellIndex, hint.targetValue, newRevision, now
        );
      } else {

        this.db.prepare(`
          UPDATE mini_sudoku_rooms
          SET hint_count = hint_count + 1, updated_at = ?
          WHERE id = ?
        `).run(now, msRoomId);
      }

      this.db.exec('COMMIT;');

      return {
        available: true,
        type,
        cellIndex: hint.cellIndex,
        targetValue: hint.targetValue,
        nudge: hint.nudge,
        reveal: hint.reveal,
        applied: type === 'reveal',
        isComplete,
        snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  resetMiniSudokuRoom(msRoomId, participantId, { newPuzzleId = null, difficulty = null } = {}) {
    this.assertGameMembership('mini_sudoku_rooms', msRoomId, participantId);
    const room = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(msRoomId);
    if (!room) throw new Error('Mini Sudoku room not found');

    let puzzle;
    if (newPuzzleId) {
      puzzle = getPuzzleById(newPuzzleId);
    } else if (difficulty) {
      puzzle = getRandomPuzzleByDifficulty(difficulty);
    } else {
      puzzle = getPuzzleById(room.puzzle_id);
    }

    const now = Date.now();
    const newRevision = room.revision + 1;
    const initialBoardJson = JSON.stringify(puzzle.givens);
    const givensJson = JSON.stringify(puzzle.givens);
    const solutionJson = JSON.stringify(puzzle.solution);

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.prepare(`
        UPDATE mini_sudoku_rooms
        SET puzzle_id = ?, puzzle_version = ?, difficulty = ?, status = 'active',
            board = ?, givens = ?, solution = ?, revision = ?,
            move_count = 0, hint_count = 0, started_at = ?, completed_at = NULL,
            current_turn_participant_id = host_participant_id, updated_at = ?
        WHERE id = ?
      `).run(
        puzzle.puzzleId, puzzle.version, puzzle.difficulty,
        initialBoardJson, givensJson, solutionJson, newRevision,
        now, now, msRoomId
      );

      this.db.prepare(`DELETE FROM mini_sudoku_moves WHERE room_id = ?`).run(msRoomId);

      this.db.exec('COMMIT;');

      return {
        success: true,
        snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  changeMiniSudokuMode(msRoomId, participantId, mode) {
    this.assertGameMembership('mini_sudoku_rooms', msRoomId, participantId);
    if (mode !== 'solve_together' && mode !== 'take_turns') {
      throw new Error('Invalid game mode for Mini Sudoku');
    }

    const room = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(msRoomId);
    if (!room) throw new Error('Mini Sudoku room not found');

    const now = Date.now();
    const newRevision = room.revision + 1;

    this.db.prepare(`
      UPDATE mini_sudoku_rooms
      SET mode = ?, current_turn_participant_id = host_participant_id, revision = ?, updated_at = ?
      WHERE id = ?
    `).run(mode, newRevision, now, msRoomId);

    return {
      success: true,
      snapshot: this.getMiniSudokuRoomSnapshot(msRoomId, participantId)
    };
  }

  sendMiniSudokuChat(msRoomId, participantId, body, clientMessageId = null) {
    this.assertGameMembership('mini_sudoku_rooms', msRoomId, participantId);
    body = this.validateGameMessage(body, 200);
    if (clientMessageId !== null) return this.onceGameChat('mini_sudoku_rooms', msRoomId, participantId, clientMessageId, body, () => this.sendMiniSudokuChat(msRoomId, participantId, body));
    const room = this.db.prepare(`SELECT * FROM mini_sudoku_rooms WHERE id = ?`).get(msRoomId);
    if (!room) throw new Error('Mini Sudoku room not found');
    this.assertRoomMembership(room.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Player';

    const now = Date.now();
    const msgId = 'msmsg_' + crypto.randomUUID();

    this.db.prepare(`
      INSERT INTO mini_sudoku_messages (id, room_id, sender_participant_id, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, msRoomId, participantId, senderName, (body || '').trim().slice(0, 200), now);

    return {
      id: msgId,
      roomId: msRoomId,
      senderParticipantId: participantId,
      senderName,
      body,
      createdAt: now
    };
  }

  getOrCreateAlooGolfMatch(coupleRoomId, participantId, { mode = 'couple_match', courseIds = ['sunny_start', 'little_bridge', 'picnic_path'] } = {}) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(coupleRoomId);
    if (!room) throw new Error('Couple room not found');

    const participants = this.db.prepare(`
      SELECT id, display_name, role FROM participants WHERE room_id = ? ORDER BY joined_at ASC
    `).all(coupleRoomId);

    const hostP = participants.find(p => p.role === 'host') || participants[0];
    const guestP = participants.find(p => p.role === 'guest') || (participants.length > 1 ? participants[1] : null);

    let match = this.db.prepare(`
      SELECT * FROM aloo_golf_matches
      WHERE couple_room_id = ? AND status IN ('waiting_for_partner', 'active')
      ORDER BY created_at DESC LIMIT 1
    `).get(coupleRoomId);

    const now = Date.now();

    if (!match) {
      const matchId = 'agmatch_' + crypto.randomUUID();
      const initialStatus = guestP ? 'active' : 'waiting_for_partner';
      const initialPhase = 'aiming';
      const coursesJson = JSON.stringify(courseIds);
      const starterCourse = getCourseById(courseIds[0]);

      this.db.exec('BEGIN TRANSACTION;');
      try {
        this.db.prepare(`
          INSERT INTO aloo_golf_matches (
            id, couple_room_id, host_participant_id, guest_participant_id,
            mode, status, phase, course_ids, current_course_index,
            current_turn_participant_id, turn_number, revision,
            started_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          matchId, coupleRoomId, hostP ? hostP.id : participantId, guestP ? guestP.id : null,
          mode, initialStatus, initialPhase, coursesJson, 0,
          hostP ? hostP.id : participantId, 1, 0,
          now, now, now
        );

        for (const p of participants) {
          const ball = createInitialBall(starterCourse);
          this.db.prepare(`
            INSERT INTO aloo_golf_balls (
              match_id, participant_id, x, y, vx, vy, rotation, state, last_safe_x, last_safe_y
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            matchId, p.id, ball.x, ball.y, ball.vx, ball.vy, ball.rotation, ball.state, ball.lastSafeX, ball.lastSafeY
          );

          this.db.prepare(`
            INSERT INTO aloo_golf_player_scores (
              id, match_id, participant_id, course_id, hole_index, strokes, is_holed, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            'agsc_' + crypto.randomUUID(), matchId, p.id, starterCourse.id, 0, 0, 0, now, now
          );
        }

        this.db.exec('COMMIT;');
        return this.getAlooGolfSnapshot(matchId, participantId);
      } catch (err) {
        this.db.exec('ROLLBACK;');
        throw err;
      }
    }

    if (guestP && !match.guest_participant_id) {
      this.db.prepare(`
        UPDATE aloo_golf_matches
        SET guest_participant_id = ?, status = 'active', updated_at = ?
        WHERE id = ?
      `).run(guestP.id, now, match.id);

      const starterCourse = getCourseById(JSON.parse(match.course_ids)[match.current_course_index]);
      const hasBall = this.db.prepare(`
        SELECT 1 FROM aloo_golf_balls WHERE match_id = ? AND participant_id = ?
      `).get(match.id, guestP.id);

      if (!hasBall) {
        const ball = createInitialBall(starterCourse);
        this.db.prepare(`
          INSERT INTO aloo_golf_balls (
            match_id, participant_id, x, y, vx, vy, rotation, state, last_safe_x, last_safe_y
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          match.id, guestP.id, ball.x, ball.y, ball.vx, ball.vy, ball.rotation, ball.state, ball.lastSafeX, ball.lastSafeY
        );
      }

      const hasScore = this.db.prepare(`
        SELECT 1 FROM aloo_golf_player_scores WHERE match_id = ? AND participant_id = ? AND hole_index = ?
      `).get(match.id, guestP.id, match.current_course_index);

      if (!hasScore) {
        this.db.prepare(`
          INSERT INTO aloo_golf_player_scores (
            id, match_id, participant_id, course_id, hole_index, strokes, is_holed, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          'agsc_' + crypto.randomUUID(), match.id, guestP.id, starterCourse.id, match.current_course_index, 0, 0, now, now
        );
      }
    }

    return this.getAlooGolfSnapshot(match.id, participantId);
  }

  getAlooGolfSnapshot(matchId, participantId) {
    const match = this.db.prepare(`SELECT * FROM aloo_golf_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Aloo Golf match not found');
    this.assertRoomMembership(match.couple_room_id, participantId);

    const courseIds = JSON.parse(match.course_ids);
    const currentCourse = getCourseById(courseIds[match.current_course_index]);

    const participants = this.db.prepare(`
      SELECT p.id, p.display_name, p.role, p.avatar
      FROM participants p
      WHERE p.room_id = ?
      ORDER BY p.joined_at ASC
    `).all(match.couple_room_id);

    const ballsRows = this.db.prepare(`
      SELECT * FROM aloo_golf_balls WHERE match_id = ?
    `).all(matchId);

    const balls = {};
    for (const b of ballsRows) {
      balls[b.participant_id] = {
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        rotation: b.rotation,
        state: b.state,
        lastSafeX: b.last_safe_x,
        lastSafeY: b.last_safe_y
      };
    }

    const scoresRows = this.db.prepare(`
      SELECT * FROM aloo_golf_player_scores WHERE match_id = ? ORDER BY hole_index ASC
    `).all(matchId);

    const scoresByHole = {};
    const totalStrokes = {};

    for (const p of participants) {
      totalStrokes[p.id] = 0;
    }

    for (const s of scoresRows) {
      if (!scoresByHole[s.hole_index]) scoresByHole[s.hole_index] = {};
      scoresByHole[s.hole_index][s.participant_id] = {
        strokes: s.strokes,
        isHoled: Boolean(s.is_holed)
      };
      totalStrokes[s.participant_id] = (totalStrokes[s.participant_id] || 0) + s.strokes;
    }

    const recentShots = this.db.prepare(`
      SELECT * FROM aloo_golf_shots WHERE match_id = ? ORDER BY created_at DESC LIMIT 10
    `).all(matchId);

    const messages = this.db.prepare(`
      SELECT * FROM aloo_golf_messages WHERE match_id = ? ORDER BY created_at ASC LIMIT 30
    `).all(matchId);

    const isCurrentHoleDone = isHoleComplete(
      participants.map(p => ({ id: p.id })),
      scoresByHole[match.current_course_index] || {}
    );

    const holeResult = isCurrentHoleDone
      ? getHoleResult(participants.map(p => ({ id: p.id, name: p.display_name })), scoresByHole[match.current_course_index] || {})
      : null;

    const matchResult = (match.phase === 'match_result' || match.status === 'completed')
      ? getMatchResult(participants.map(p => ({ id: p.id, name: p.display_name })), totalStrokes)
      : null;

    return {
      matchId: match.id,
      coupleRoomId: match.couple_room_id,
      mode: match.mode,
      status: match.status,
      phase: match.phase,
      courseIds,
      currentCourseIndex: match.current_course_index,
      currentCourse,
      currentTurnParticipantId: match.current_turn_participant_id,
      turnNumber: match.turn_number,
      revision: match.revision,
      winnerParticipantId: match.winner_participant_id,
      participants: participants.map(p => ({
        participantId: p.id,
        displayName: p.display_name,
        role: p.role,
        avatar: p.avatar,
        totalStrokes: totalStrokes[p.id] || 0
      })),
      balls,
      scoresByHole,
      totalStrokes,
      isCurrentHoleDone,
      holeResult,
      matchResult,
      recentShots,
      messages: messages.map(m => ({
        id: m.id,
        senderParticipantId: m.sender_participant_id,
        senderName: m.sender_name,
        body: m.body,
        createdAt: m.created_at
      }))
    };
  }

  submitAlooGolfShot(matchId, participantId, { shotId, angle, power, expectedRevision } = {}) {
    this.assertGameMembership('aloo_golf_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM aloo_golf_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Aloo Golf match not found');

    if (shotId !== undefined && (typeof shotId !== 'string' || !shotId.trim() || shotId.length > 128)) {
      throw new Error('Invalid shot ID');
    }
    if (!validateShotParams(angle, power).valid) throw new Error('Invalid shot parameters');
    if (shotId) {
      const existing = this.db.prepare('SELECT * FROM aloo_golf_shots WHERE id = ?').get(shotId);
      if (existing) {
        if (existing.match_id !== matchId || existing.participant_id !== participantId || existing.angle !== angle || existing.power !== power) {
          throw new Error('Shot ID already used for a different action');
        }
        return { success: true, idempotent: true, snapshot: this.getAlooGolfSnapshot(matchId, participantId) };
      }
    }

    if (match.status !== 'active' || match.phase !== 'aiming') {
      return {
        success: false,
        error: 'MATCH_NOT_ACTIVE',
        message: 'Shots are not accepted in the current match phase.',
        snapshot: this.getAlooGolfSnapshot(matchId, participantId)
      };
    }

    const score = this.db.prepare('SELECT strokes, is_holed FROM aloo_golf_player_scores WHERE match_id = ? AND participant_id = ? AND hole_index = ?').get(matchId, participantId, match.current_course_index);
    if (score && (score.is_holed || score.strokes >= MAX_STROKES_CAP)) {
      return { success: false, error: 'HOLE_ALREADY_FINISHED', message: 'Your hole is complete. Wait for the next green.', snapshot: this.getAlooGolfSnapshot(matchId, participantId) };
    }

    if (match.current_turn_participant_id && match.current_turn_participant_id !== participantId) {
      return {
        success: false,
        error: 'NOT_YOUR_TURN',
        message: "Wait your turn, cutie! Your partner is putting",
        snapshot: this.getAlooGolfSnapshot(matchId, participantId)
      };
    }

    if (expectedRevision !== undefined && expectedRevision !== null && expectedRevision !== match.revision) {
      return {
        success: false,
        error: 'STALE_REVISION',
        message: 'The golf course updated. Resyncing state!',
        snapshot: this.getAlooGolfSnapshot(matchId, participantId)
      };
    }

    const courseIds = JSON.parse(match.course_ids);
    const currentCourse = getCourseById(courseIds[match.current_course_index]);

    let ballRow = this.db.prepare(`
      SELECT * FROM aloo_golf_balls WHERE match_id = ? AND participant_id = ?
    `).get(matchId, participantId);

    let currentBall;
    if (!ballRow) {
      currentBall = createInitialBall(currentCourse);
    } else {
      currentBall = {
        x: ballRow.x,
        y: ballRow.y,
        vx: ballRow.vx,
        vy: ballRow.vy,
        rotation: ballRow.rotation,
        state: ballRow.state,
        lastSafeX: ballRow.last_safe_x,
        lastSafeY: ballRow.last_safe_y
      };
    }

    const sim = simulateFullShot(currentBall, angle, power, currentCourse);
    const finalBall = sim.finalBall;
    const isHoled = sim.isHoled;

    const now = Date.now();
    const newRevision = match.revision + 1;
    const finalShotId = shotId || ('agshot_' + crypto.randomUUID());

    this.db.exec('BEGIN TRANSACTION;');
    try {

      this.db.prepare(`
        INSERT INTO aloo_golf_balls (
          match_id, participant_id, x, y, vx, vy, rotation, state, last_safe_x, last_safe_y
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(match_id, participant_id) DO UPDATE SET
          x = excluded.x,
          y = excluded.y,
          vx = excluded.vx,
          vy = excluded.vy,
          rotation = excluded.rotation,
          state = excluded.state,
          last_safe_x = excluded.last_safe_x,
          last_safe_y = excluded.last_safe_y
      `).run(
        matchId, participantId,
        finalBall.x, finalBall.y, finalBall.vx, finalBall.vy, finalBall.rotation,
        finalBall.state, finalBall.lastSafeX, finalBall.lastSafeY
      );

      let scoreRow = this.db.prepare(`
        SELECT * FROM aloo_golf_player_scores
        WHERE match_id = ? AND participant_id = ? AND hole_index = ?
      `).get(matchId, participantId, match.current_course_index);

      const currentStrokes = scoreRow ? scoreRow.strokes : 0;
      const newStrokes = currentStrokes + 1;
      const holedFlag = (isHoled || (scoreRow && scoreRow.is_holed)) ? 1 : 0;

      if (scoreRow) {
        this.db.prepare(`
          UPDATE aloo_golf_player_scores
          SET strokes = ?, is_holed = ?, updated_at = ?
          WHERE id = ?
        `).run(newStrokes, holedFlag, now, scoreRow.id);
      } else {
        this.db.prepare(`
          INSERT INTO aloo_golf_player_scores (
            id, match_id, participant_id, course_id, hole_index, strokes, is_holed, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          'agsc_' + crypto.randomUUID(), matchId, participantId, currentCourse.id,
          match.current_course_index, newStrokes, holedFlag, now, now
        );
      }

      this.db.prepare(`
        INSERT INTO aloo_golf_shots (
          id, match_id, participant_id, course_id, hole_index, turn_number,
          angle, power, start_x, start_y, end_x, end_y, is_holed, revision, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        finalShotId, matchId, participantId, currentCourse.id, match.current_course_index, match.turn_number,
        angle, power, currentBall.x, currentBall.y, finalBall.x, finalBall.y, isHoled ? 1 : 0, newRevision, now
      );

      const participants = this.db.prepare(`
        SELECT id, display_name FROM participants WHERE room_id = ? ORDER BY joined_at ASC
      `).all(match.couple_room_id);

      const allScores = this.db.prepare(`
        SELECT participant_id, strokes, is_holed FROM aloo_golf_player_scores
        WHERE match_id = ? AND hole_index = ?
      `).all(matchId, match.current_course_index);

      const scoresMap = {};
      for (const s of allScores) {
        scoresMap[s.participant_id] = { strokes: s.strokes, isHoled: Boolean(s.is_holed) };
      }

      const holeDone = isHoleComplete(participants, scoresMap);
      let nextPhase = 'aiming';
      let matchStatus = match.status;
      let nextPlayerId = match.current_turn_participant_id;
      let winnerId = null;

      if (holeDone) {
        if (match.current_course_index < courseIds.length - 1) {
          nextPhase = 'hole_result';
        } else {
          nextPhase = 'match_result';
          matchStatus = 'completed';

          const totalScoresRows = this.db.prepare(`
            SELECT participant_id, SUM(strokes) as total FROM aloo_golf_player_scores
            WHERE match_id = ? GROUP BY participant_id
          `).all(matchId);
          const totals = {};
          for (const r of totalScoresRows) totals[r.participant_id] = r.total;
          const res = getMatchResult(participants.map(p => ({ id: p.id, name: p.display_name })), totals);
          if (res.winnerId) winnerId = res.winnerId;
        }
      } else {
        nextPlayerId = getNextPlayerId(participants, participantId, scoresMap);
      }

      this.db.prepare(`
        UPDATE aloo_golf_matches
        SET phase = ?, status = ?, current_turn_participant_id = ?,
            turn_number = turn_number + 1, revision = ?, winner_participant_id = ?, updated_at = ?
        WHERE id = ?
      `).run(nextPhase, matchStatus, nextPlayerId, newRevision, winnerId, now, matchId);

      this.db.exec('COMMIT;');

      return {
        success: true,
        shotId: finalShotId,
        trajectory: sim.trajectory,
        events: sim.events,
        isHoled,
        strokes: newStrokes,
        revision: newRevision,
        snapshot: this.getAlooGolfSnapshot(matchId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  advanceAlooGolfHole(matchId, participantId) {
    this.assertGameMembership('aloo_golf_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM aloo_golf_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Aloo Golf match not found');

    if (match.status !== 'active' || match.phase !== 'hole_result' || !this.getAlooGolfSnapshot(matchId, participantId).isCurrentHoleDone) {
      throw new Error('Both players must finish this hole before advancing');
    }

    const courseIds = JSON.parse(match.course_ids);
    if (match.current_course_index >= courseIds.length - 1) {
      return {
        success: true,
        snapshot: this.getAlooGolfSnapshot(matchId, participantId)
      };
    }

    const nextIndex = match.current_course_index + 1;
    const nextCourse = getCourseById(courseIds[nextIndex]);
    const now = Date.now();
    const newRevision = match.revision + 1;

    this.db.exec('BEGIN TRANSACTION;');
    try {
      const participants = this.db.prepare(`
        SELECT id FROM participants WHERE room_id = ?
      `).all(match.couple_room_id);

      for (const p of participants) {
        const ball = createInitialBall(nextCourse);
        this.db.prepare(`
          UPDATE aloo_golf_balls
          SET x = ?, y = ?, vx = 0, vy = 0, rotation = 0, state = 'ready', last_safe_x = ?, last_safe_y = ?
          WHERE match_id = ? AND participant_id = ?
        `).run(ball.x, ball.y, ball.lastSafeX, ball.lastSafeY, matchId, p.id);

        this.db.prepare(`
          INSERT INTO aloo_golf_player_scores (
            id, match_id, participant_id, course_id, hole_index, strokes, is_holed, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(match_id, participant_id, hole_index) DO NOTHING
        `).run('agsc_' + crypto.randomUUID(), matchId, p.id, nextCourse.id, nextIndex, 0, 0, now, now);
      }

      this.db.prepare(`
        UPDATE aloo_golf_matches
        SET current_course_index = ?, phase = 'aiming',
            current_turn_participant_id = host_participant_id,
            revision = ?, updated_at = ?
        WHERE id = ?
      `).run(nextIndex, newRevision, now, matchId);

      this.db.exec('COMMIT;');

      return {
        success: true,
        snapshot: this.getAlooGolfSnapshot(matchId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  rematchAlooGolf(matchId, participantId) {
    this.assertGameMembership('aloo_golf_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM aloo_golf_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Aloo Golf match not found');

    const courseIds = JSON.parse(match.course_ids);
    const starterCourse = getCourseById(courseIds[0]);
    const now = Date.now();
    const newRevision = match.revision + 1;

    this.db.exec('BEGIN TRANSACTION;');
    try {
      const participants = this.db.prepare(`
        SELECT id FROM participants WHERE room_id = ?
      `).all(match.couple_room_id);

      this.db.prepare(`DELETE FROM aloo_golf_player_scores WHERE match_id = ?`).run(matchId);
      this.db.prepare(`DELETE FROM aloo_golf_shots WHERE match_id = ?`).run(matchId);

      for (const p of participants) {
        const ball = createInitialBall(starterCourse);
        this.db.prepare(`
          UPDATE aloo_golf_balls
          SET x = ?, y = ?, vx = 0, vy = 0, rotation = 0, state = 'ready', last_safe_x = ?, last_safe_y = ?
          WHERE match_id = ? AND participant_id = ?
        `).run(ball.x, ball.y, ball.lastSafeX, ball.lastSafeY, matchId, p.id);

        this.db.prepare(`
          INSERT INTO aloo_golf_player_scores (
            id, match_id, participant_id, course_id, hole_index, strokes, is_holed, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run('agsc_' + crypto.randomUUID(), matchId, p.id, starterCourse.id, 0, 0, 0, now, now);
      }

      this.db.prepare(`
        UPDATE aloo_golf_matches
        SET current_course_index = 0, phase = 'aiming', status = 'active',
            current_turn_participant_id = host_participant_id, turn_number = 1,
            winner_participant_id = NULL, revision = ?, updated_at = ?
        WHERE id = ?
      `).run(newRevision, now, matchId);

      this.db.exec('COMMIT;');

      return {
        success: true,
        snapshot: this.getAlooGolfSnapshot(matchId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  sendAlooGolfChat(matchId, participantId, body, clientMessageId = null) {
    this.assertGameMembership('aloo_golf_matches', matchId, participantId);
    body = this.validateGameMessage(body, 200);
    if (clientMessageId !== null) return this.onceGameChat('aloo_golf_matches', matchId, participantId, clientMessageId, body, () => this.sendAlooGolfChat(matchId, participantId, body));
    const match = this.db.prepare(`SELECT * FROM aloo_golf_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Aloo Golf match not found');
    this.assertRoomMembership(match.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Player';

    const now = Date.now();
    const msgId = 'agmsg_' + crypto.randomUUID();

    this.db.prepare(`
      INSERT INTO aloo_golf_messages (id, match_id, sender_participant_id, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, matchId, participantId, senderName, (body || '').trim().slice(0, 200), now);

    return {
      id: msgId,
      matchId,
      senderParticipantId: participantId,
      senderName,
      body,
      createdAt: now
    };
  }

  getOrCreateSpeedChessMatch(roomId, participantId, options = {}) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId);
    if (!room) throw new Error('Couple room not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, roomId);
    if (!participant) throw new Error('Participant not in room');

    const participants = this.db.prepare(`
      SELECT id, display_name, avatar, role FROM participants WHERE room_id = ? ORDER BY joined_at ASC
    `).all(roomId);

    const existing = this.db.prepare(`
      SELECT * FROM speed_chess_matches
      WHERE couple_room_id = ? AND status IN ('waiting', 'ready', 'active')
      ORDER BY created_at DESC LIMIT 1
    `).get(roomId);

    if (existing) {

      if (!existing.black_participant_id && participants.length > 1) {
        const other = participants.find(p => p.id !== existing.white_participant_id);
        if (other) {
          const now = Date.now();
          this.db.prepare(`
            UPDATE speed_chess_matches
            SET black_participant_id = ?, status = 'active', started_at = ?, turn_started_at = ?, version = version + 1, updated_at = ?
            WHERE id = ?
          `).run(other.id, now, now, now, existing.id);
        }
      }
      return this.getSpeedChessSnapshot(existing.id, participantId);
    }

    const presetKey = options.preset || 'cozy_blitz';
    const presetCfg = CHESS_PRESETS[presetKey] || CHESS_PRESETS.cozy_blitz;
    const now = Date.now();
    const matchId = 'sc_' + crypto.randomUUID();

    let whiteId = participantId;
    let blackId = null;

    if (participants.length > 1) {
      const other = participants.find(p => p.id !== participantId);
      if (options.colorPreference === 'b') {
        blackId = participantId;
        whiteId = other.id;
      } else if (options.colorPreference === 'random' && Math.random() < 0.5) {
        blackId = participantId;
        whiteId = other.id;
      } else {
        whiteId = participantId;
        blackId = other.id;
      }
    }

    const initialStatus = 'active';

    this.db.prepare(`
      INSERT INTO speed_chess_matches (
        id, couple_room_id, status, white_participant_id, black_participant_id,
        preset, initial_time_ms, increment_ms, white_remaining_ms, black_remaining_ms,
        active_color, turn_started_at, position_fen, version, started_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'w', ?, ?, 1, ?, ?, ?)
    `).run(
      matchId, roomId, initialStatus, whiteId, blackId,
      presetCfg.id, presetCfg.timeMs, presetCfg.incMs, presetCfg.timeMs, presetCfg.timeMs,
      now, STARTING_FEN, now, now, now
    );

    return this.getSpeedChessSnapshot(matchId, participantId);
  }

  getSpeedChessSnapshot(matchId, participantId) {
    const match = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Speed Chess match not found');
    this.assertRoomMembership(match.couple_room_id, participantId);

    const now = Date.now();
    let clocks = calculateClocks(match, now);

    if (clocks.isTimedOut && match.status === 'active') {
      const winnerId = clocks.timedOutColor === 'w' ? match.black_participant_id : match.white_participant_id;
      this.db.prepare(`
        UPDATE speed_chess_matches
        SET status = 'ended', winner_participant_id = ?, result_reason = 'timeout',
            white_remaining_ms = ?, black_remaining_ms = ?, version = version + 1, ended_at = ?, updated_at = ?
        WHERE id = ?
      `).run(winnerId, clocks.whiteRemainingMs, clocks.blackRemainingMs, now, now, matchId);

      const updated = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
      Object.assign(match, updated);
      clocks = calculateClocks(match, now);
    }

    const whitePlayer = match.white_participant_id
      ? this.db.prepare(`SELECT id, display_name, avatar FROM participants WHERE id = ?`).get(match.white_participant_id)
      : null;

    const blackPlayer = match.black_participant_id
      ? this.db.prepare(`SELECT id, display_name, avatar FROM participants WHERE id = ?`).get(match.black_participant_id)
      : null;

    const winner = match.winner_participant_id
      ? this.db.prepare(`SELECT id, display_name FROM participants WHERE id = ?`).get(match.winner_participant_id)
      : null;

    const moves = this.db.prepare(`
      SELECT ply, participant_id, from_sq, to_sq, promotion, san, fen_after, white_remaining_ms, black_remaining_ms, client_move_id, created_at
      FROM speed_chess_moves
      WHERE match_id = ?
      ORDER BY ply ASC
    `).all(matchId);

    const messages = this.db.prepare(`
      SELECT id, sender_participant_id, sender_name, body, created_at
      FROM speed_chess_messages
      WHERE match_id = ?
      ORDER BY created_at ASC LIMIT 50
    `).all(matchId);

    const captured = getCapturedPieces(match.position_fen);
    let inCheck = false;
    try {
      inCheck = createChessInstance(match.position_fen).inCheck();
    } catch (e) {}

    const myColor = participantId === match.white_participant_id
      ? 'w'
      : (participantId === match.black_participant_id ? 'b' : null);

    const isMyTurn = match.status === 'active' && (
      (match.active_color === 'w' && participantId === match.white_participant_id) ||
      (match.active_color === 'b' && participantId === match.black_participant_id) ||
      (!match.black_participant_id && participantId === match.white_participant_id)
    );

    return {
      matchId: match.id,
      roomId: match.couple_room_id,
      status: match.status,
      preset: match.preset,
      initialTimeMs: match.initial_time_ms,
      incrementMs: match.increment_ms,
      whiteRemainingMs: clocks.whiteRemainingMs,
      blackRemainingMs: clocks.blackRemainingMs,
      activeColor: match.active_color,
      turnStartedAt: match.turn_started_at,
      fen: match.position_fen,
      inCheck,
      myColor,
      isMyTurn,
      pendingDrawOfferBy: match.pending_draw_offer_by,
      winnerParticipantId: match.winner_participant_id,
      winnerName: winner ? winner.display_name : null,
      resultReason: match.result_reason,
      version: match.version,
      whitePlayer: whitePlayer ? { id: whitePlayer.id, name: whitePlayer.display_name, avatar: whitePlayer.avatar } : null,
      blackPlayer: blackPlayer ? { id: blackPlayer.id, name: blackPlayer.display_name, avatar: blackPlayer.avatar } : null,
      moves,
      captured,
      chatMessages: messages
    };
  }

  submitSpeedChessMove(matchId, participantId, moveData) {
    this.assertGameMembership('speed_chess_matches', matchId, participantId);
    const { clientMoveId, expectedVersion, from, to, promotion } = moveData;

    const existingMove = this.db.prepare(`
      SELECT * FROM speed_chess_moves WHERE match_id = ? AND client_move_id = ?
    `).get(matchId, clientMoveId);
    if (existingMove) {
      return {
        success: true,
        idempotent: true,
        move: existingMove,
        snapshot: this.getSpeedChessSnapshot(matchId, participantId)
      };
    }

    const match = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Speed Chess match not found');

    if (match.status !== 'active') {
      const err = new Error('Match is not active.');
      err.code = 'GAME_NOT_ACTIVE';
      throw err;
    }

    const isWhite = participantId === match.white_participant_id;
    const isBlack = participantId === match.black_participant_id;
    if (!isWhite && !isBlack) {
      const err = new Error('You are not a player in this match.');
      err.code = 'NOT_A_PLAYER';
      throw err;
    }

    if (match.black_participant_id) {
      const activePlayerId = match.active_color === 'w' ? match.white_participant_id : match.black_participant_id;
      if (participantId !== activePlayerId) {
        const err = new Error('It is not your turn to move.');
        err.code = 'NOT_YOUR_TURN';
        throw err;
      }
    }

    if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== match.version) {
      const err = new Error(`State version mismatch (server is version ${match.version}, client sent ${expectedVersion}).`);
      err.code = 'STALE_REVISION';
      throw err;
    }

    const now = Date.now();
    const clocks = calculateClocks(match, now);
    if (clocks.isTimedOut) {
      const winnerId = clocks.timedOutColor === 'w' ? match.black_participant_id : match.white_participant_id;
      this.db.prepare(`
        UPDATE speed_chess_matches
        SET status = 'ended', winner_participant_id = ?, result_reason = 'timeout',
            white_remaining_ms = ?, black_remaining_ms = ?, version = version + 1, ended_at = ?, updated_at = ?
        WHERE id = ?
      `).run(winnerId, clocks.whiteRemainingMs, clocks.blackRemainingMs, now, now, matchId);

      const err = new Error('Time expired on active clock.');
      err.code = 'TIMEOUT';
      throw err;
    }

    const moveRes = applyChessMove(match.position_fen, from, to, promotion);
    if (!moveRes.ok) {
      const err = new Error(moveRes.message || 'Illegal chess move.');
      err.code = moveRes.error || 'ILLEGAL_MOVE';
      throw err;
    }

    const elapsed = match.turn_started_at ? Math.max(0, now - match.turn_started_at) : 0;
    let newWhiteRemaining = match.white_remaining_ms;
    let newBlackRemaining = match.black_remaining_ms;

    if (match.active_color === 'w') {
      newWhiteRemaining = Math.max(0, newWhiteRemaining - elapsed) + match.increment_ms;
    } else {
      newBlackRemaining = Math.max(0, newBlackRemaining - elapsed) + match.increment_ms;
    }

    let newStatus = 'active';
    let winnerId = null;
    let resultReason = null;
    let newActiveColor = match.active_color === 'w' ? 'b' : 'w';

    if (moveRes.isCheckmate) {
      newStatus = 'ended';
      winnerId = participantId;
      resultReason = 'checkmate';
    } else if (moveRes.isDraw) {
      newStatus = 'ended';
      winnerId = null;
      resultReason = moveRes.drawReason || 'stalemate';
    }

    this.db.exec('BEGIN TRANSACTION;');
    try {
      const nextPly = (this.db.prepare('SELECT COUNT(*) as count FROM speed_chess_moves WHERE match_id = ?').get(matchId)?.count || 0) + 1;
      const moveId = 'scmv_' + crypto.randomUUID();

      this.db.prepare(`
        INSERT INTO speed_chess_moves (
          id, match_id, ply, participant_id, from_sq, to_sq, promotion, san, fen_after,
          white_remaining_ms, black_remaining_ms, client_move_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        moveId, matchId, nextPly, participantId, from, to, promotion || null,
        moveRes.san, moveRes.fenAfter, newWhiteRemaining, newBlackRemaining, clientMoveId, now
      );

      const newVersion = match.version + 1;
      this.db.prepare(`
        UPDATE speed_chess_matches
        SET position_fen = ?, active_color = ?, turn_started_at = ?,
            white_remaining_ms = ?, black_remaining_ms = ?,
            status = ?, winner_participant_id = ?, result_reason = ?,
            pending_draw_offer_by = NULL,
            version = ?, ended_at = ?, updated_at = ?
        WHERE id = ?
      `).run(
        moveRes.fenAfter, newActiveColor, (newStatus === 'active' ? now : null),
        newWhiteRemaining, newBlackRemaining,
        newStatus, winnerId, resultReason,
        newVersion, (newStatus === 'ended' ? now : null), now, matchId
      );

      this.db.exec('COMMIT;');

      return {
        success: true,
        move: {
          id: moveId,
          ply: nextPly,
          san: moveRes.san,
          from,
          to,
          promotion,
          fenAfter: moveRes.fenAfter,
          whiteRemainingMs: newWhiteRemaining,
          blackRemainingMs: newBlackRemaining,
          inCheck: moveRes.inCheck,
          isCheckmate: moveRes.isCheckmate,
          isDraw: moveRes.isDraw
        },
        snapshot: this.getSpeedChessSnapshot(matchId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  offerSpeedChessDraw(matchId, participantId) {
    this.assertGameMembership('speed_chess_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Match not found');
    if (match.status !== 'active') throw new Error('Match is not active');

    const now = Date.now();
    this.db.prepare(`
      UPDATE speed_chess_matches
      SET pending_draw_offer_by = ?, version = version + 1, updated_at = ?
      WHERE id = ?
    `).run(participantId, now, matchId);

    return this.getSpeedChessSnapshot(matchId, participantId);
  }

  respondSpeedChessDraw(matchId, participantId, accept) {
    this.assertGameMembership('speed_chess_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Match not found');
    if (match.status !== 'active') throw new Error('Match is not active');

    if (!match.pending_draw_offer_by || match.pending_draw_offer_by === participantId) {
      throw new Error('No pending draw offer to respond to.');
    }

    const now = Date.now();
    if (accept) {
      this.db.prepare(`
        UPDATE speed_chess_matches
        SET status = 'ended', winner_participant_id = NULL, result_reason = 'draw_agreement',
            pending_draw_offer_by = NULL, version = version + 1, ended_at = ?, updated_at = ?
        WHERE id = ?
      `).run(now, now, matchId);
    } else {
      this.db.prepare(`
        UPDATE speed_chess_matches
        SET pending_draw_offer_by = NULL, version = version + 1, updated_at = ?
        WHERE id = ?
      `).run(now, matchId);
    }

    return this.getSpeedChessSnapshot(matchId, participantId);
  }

  resignSpeedChess(matchId, participantId) {
    this.assertGameMembership('speed_chess_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Match not found');
    if (match.status !== 'active') throw new Error('Match is not active');

    const winnerId = participantId === match.white_participant_id
      ? match.black_participant_id
      : match.white_participant_id;

    const now = Date.now();
    this.db.prepare(`
      UPDATE speed_chess_matches
      SET status = 'ended', winner_participant_id = ?, result_reason = 'resignation',
          version = version + 1, ended_at = ?, updated_at = ?
      WHERE id = ?
    `).run(winnerId, now, now, matchId);

    return this.getSpeedChessSnapshot(matchId, participantId);
  }

  rematchSpeedChess(matchId, participantId) {
    this.assertGameMembership('speed_chess_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Match not found');

    const now = Date.now();

    const newWhiteId = match.black_participant_id || match.white_participant_id;
    const newBlackId = match.black_participant_id ? match.white_participant_id : null;

    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.prepare(`DELETE FROM speed_chess_moves WHERE match_id = ?`).run(matchId);

      this.db.prepare(`
        UPDATE speed_chess_matches
        SET white_participant_id = ?, black_participant_id = ?,
            white_remaining_ms = initial_time_ms, black_remaining_ms = initial_time_ms,
            active_color = 'w', turn_started_at = ?, position_fen = ?,
            status = 'active', winner_participant_id = NULL, result_reason = NULL,
            pending_draw_offer_by = NULL, version = version + 1, started_at = ?, ended_at = NULL, updated_at = ?
        WHERE id = ?
      `).run(newWhiteId, newBlackId, now, STARTING_FEN, now, now, matchId);

      this.db.exec('COMMIT;');
      return this.getSpeedChessSnapshot(matchId, participantId);
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  sendSpeedChessChat(matchId, participantId, body, clientMessageId = null) {
    this.assertGameMembership('speed_chess_matches', matchId, participantId);
    body = this.validateGameMessage(body, 200);
    if (clientMessageId !== null) return this.onceGameChat('speed_chess_matches', matchId, participantId, clientMessageId, body, () => this.sendSpeedChessChat(matchId, participantId, body));
    const match = this.db.prepare(`SELECT * FROM speed_chess_matches WHERE id = ?`).get(matchId);
    if (!match) throw new Error('Speed Chess match not found');
    this.assertRoomMembership(match.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Player';

    const now = Date.now();
    const msgId = 'scmsg_' + crypto.randomUUID();

    this.db.prepare(`
      INSERT INTO speed_chess_messages (id, match_id, sender_participant_id, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, matchId, participantId, senderName, (body || '').trim().slice(0, 200), now);

    return {
      id: msgId,
      matchId,
      senderParticipantId: participantId,
      senderName,
      body,
      createdAt: now
    };
  }

  getOrCreateLoveHangmanRound(roomId, participantId, options = {}) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId);
    if (!room) throw new Error('Couple room not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, roomId);
    if (!participant) throw new Error('Participant not in room');

    const existing = this.db.prepare(`
      SELECT * FROM love_hangman_rounds
      WHERE couple_room_id = ? AND status = 'active'
      ORDER BY created_at DESC LIMIT 1
    `).get(roomId);

    if (existing) {
      return this.getLoveHangmanSnapshot(existing.id, participantId);
    }

    const phrase = selectPhrase({
      categoryId: options.categoryId,
      difficulty: options.difficulty
    });

    const now = Date.now();
    const roundId = 'lh_' + crypto.randomUUID();
    const mode = options.mode === 'take_turns' ? 'take_turns' : 'solve_together';

    this.db.prepare(`
      INSERT INTO love_hangman_rounds (
        id, couple_room_id, created_by, mode, category_id, phrase_id, phrase_secret, clue, difficulty,
        guessed_letters, mistakes_used, max_mistakes, hints_used, max_hints, active_participant_id,
        status, winner_team, version, started_at, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?,
        '[]', 0, 6, 0, 2, ?,
        'active', NULL, 1, ?, ?, ?
      )
    `).run(
      roundId, roomId, participantId, mode, phrase.categoryId, phrase.id, phrase.text, phrase.clue, phrase.difficulty,
      participantId, now, now, now
    );

    return this.getLoveHangmanSnapshot(roundId, participantId);
  }

  getLoveHangmanSnapshot(roundId, participantId) {
    const round = this.db.prepare(`SELECT * FROM love_hangman_rounds WHERE id = ?`).get(roundId);
    if (!round) throw new Error('Love Hangman round not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, round.couple_room_id);
    if (!participant) throw new Error('Unauthorized: Participant not in couple room');

    const participants = this.db.prepare(`
      SELECT id, display_name, avatar, role FROM participants WHERE room_id = ? ORDER BY joined_at ASC
    `).all(round.couple_room_id);

    const guesses = this.db.prepare(`
      SELECT * FROM love_hangman_guesses WHERE round_id = ? ORDER BY created_at ASC
    `).all(roundId);

    const messages = this.db.prepare(`
      SELECT * FROM love_hangman_messages WHERE round_id = ? ORDER BY created_at ASC LIMIT 50
    `).all(roundId);

    const masked = maskRoundSnapshot(round);

    return {
      round: masked,
      guesses: guesses.map(g => ({
        id: g.id,
        roundId: g.round_id,
        participantId: g.participant_id,
        letter: g.letter,
        isCorrect: Boolean(g.is_correct),
        mistakesAfter: g.mistakes_after,
        clientCommandId: g.client_command_id,
        createdAt: g.created_at
      })),
      messages: messages.map(m => ({
        id: m.id,
        roundId: m.round_id,
        senderParticipantId: m.sender_participant_id,
        senderName: m.sender_name,
        body: m.body,
        createdAt: m.created_at
      })),
      participants: participants.map(p => ({
        id: p.id,
        name: p.display_name,
        avatar: p.avatar,
        role: p.role,
        isTurn: round.mode === 'take_turns' ? (p.id === round.active_participant_id) : true
      })),
      me: {
        id: participant.id,
        name: participant.display_name,
        avatar: participant.avatar,
        role: participant.role,
        isMyTurn: round.mode === 'take_turns' ? (participant.id === round.active_participant_id) : true
      }
    };
  }

  submitLoveHangmanGuess(roundId, participantId, { letter, commandId, expectedVersion }) {
    this.assertGameMembership('love_hangman_rounds', roundId, participantId);
    const round = this.db.prepare(`SELECT * FROM love_hangman_rounds WHERE id = ?`).get(roundId);
    if (!round) throw new Error('Love Hangman round not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, round.couple_room_id);
    if (!participant) throw new Error('Participant not in room');

    if (round.status !== 'active') {
      throw new Error(`Round is already ${round.status}`);
    }

    if (round.mode === 'take_turns' && round.active_participant_id && round.active_participant_id !== participantId) {
      const turnErr = new Error('Not your turn to guess');
      turnErr.status = 403;
      throw turnErr;
    }

    if (commandId) {
      const existingCmd = this.db.prepare(`SELECT * FROM love_hangman_guesses WHERE round_id = ? AND client_command_id = ?`).get(roundId, commandId);
      if (existingCmd) {
        return {
          isDuplicate: true,
          accepted: true,
          letter: existingCmd.letter,
          isCorrect: Boolean(existingCmd.is_correct),
          snapshot: this.getLoveHangmanSnapshot(roundId, participantId)
        };
      }
    }

    if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== round.version) {
      const conflictErr = new Error(`Stale round revision. Expected ${expectedVersion}, but round is at ${round.version}`);
      conflictErr.status = 409;
      conflictErr.code = 'STALE_VERSION';
      throw conflictErr;
    }

    const normLetter = normalizeHangmanGuess(letter);
    if (!normLetter) {
      const err = new Error('Invalid guess. Must be a single letter from A to Z.');
      err.status = 400;
      throw err;
    }

    const guessed = JSON.parse(round.guessed_letters || '[]');
    if (guessed.includes(normLetter)) {
      return {
        alreadyGuessed: true,
        letter: normLetter,
        snapshot: this.getLoveHangmanSnapshot(roundId, participantId)
      };
    }

    const now = Date.now();
    const newGuessed = [...guessed, normLetter];
    const isCorrect = round.phrase_secret.toUpperCase().includes(normLetter);
    const newMistakes = isCorrect ? round.mistakes_used : round.mistakes_used + 1;

    let newStatus = 'active';
    let winnerTeam = null;
    let endedAt = null;

    if (isPhraseSolved(round.phrase_secret, newGuessed)) {
      newStatus = 'solved';
      winnerTeam = 'couples';
      endedAt = now;
    } else if (newMistakes >= round.max_mistakes) {
      newStatus = 'out_of_chances';
      endedAt = now;
    }

    let nextActiveId = round.active_participant_id;
    if (round.mode === 'take_turns' && newStatus === 'active') {
      const parts = this.db.prepare(`SELECT id FROM participants WHERE room_id = ? ORDER BY joined_at ASC`).all(round.couple_room_id);
      if (parts.length > 1) {
        const other = parts.find(p => p.id !== participantId);
        if (other) nextActiveId = other.id;
      }
    }

    const guessId = 'lhg_' + crypto.randomUUID();
    const newVersion = round.version + 1;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        INSERT INTO love_hangman_guesses (id, round_id, participant_id, letter, is_correct, mistakes_after, client_command_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(guessId, roundId, participantId, normLetter, isCorrect ? 1 : 0, newMistakes, commandId || guessId, now);

      this.db.prepare(`
        UPDATE love_hangman_rounds
        SET guessed_letters = ?, mistakes_used = ?, active_participant_id = ?,
            status = ?, winner_team = ?, version = ?, ended_at = ?, updated_at = ?
        WHERE id = ?
      `).run(JSON.stringify(newGuessed), newMistakes, nextActiveId, newStatus, winnerTeam, newVersion, endedAt, now, roundId);

      this.db.exec('COMMIT;');
      return {
        accepted: true,
        letter: normLetter,
        isCorrect,
        mistakesUsed: newMistakes,
        status: newStatus,
        snapshot: this.getLoveHangmanSnapshot(roundId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  useLoveHangmanHint(roundId, participantId, { commandId, expectedVersion } = {}) {
    this.assertGameMembership('love_hangman_rounds', roundId, participantId);
    const round = this.db.prepare(`SELECT * FROM love_hangman_rounds WHERE id = ?`).get(roundId);
    if (!round) throw new Error('Love Hangman round not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, round.couple_room_id);
    if (!participant) throw new Error('Participant not in room');

    if (round.status !== 'active') {
      throw new Error(`Round is already ${round.status}`);
    }

    if (round.hints_used >= round.max_hints) {
      const err = new Error('No hints remaining for this round');
      err.status = 400;
      throw err;
    }

    if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== round.version) {
      const conflictErr = new Error(`Stale round revision. Expected ${expectedVersion}, but round is at ${round.version}`);
      conflictErr.status = 409;
      conflictErr.code = 'STALE_VERSION';
      throw conflictErr;
    }

    const guessed = JSON.parse(round.guessed_letters || '[]');
    const unrevealed = getUnrevealedLetters(round.phrase_secret, guessed);
    if (unrevealed.length === 0) {
      throw new Error('All letters are already revealed');
    }

    const hintLetter = unrevealed[Math.floor(Math.random() * unrevealed.length)];
    const newGuessed = [...guessed, hintLetter];
    const newHintsUsed = round.hints_used + 1;
    const now = Date.now();

    let newStatus = 'active';
    let winnerTeam = null;
    let endedAt = null;

    if (isPhraseSolved(round.phrase_secret, newGuessed)) {
      newStatus = 'solved';
      winnerTeam = 'couples';
      endedAt = now;
    }

    const guessId = 'lhg_hint_' + crypto.randomUUID();
    const newVersion = round.version + 1;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        INSERT INTO love_hangman_guesses (id, round_id, participant_id, letter, is_correct, mistakes_after, client_command_id, created_at)
        VALUES (?, ?, ?, ?, 1, ?, ?, ?)
      `).run(guessId, roundId, participantId, hintLetter, round.mistakes_used, commandId || guessId, now);

      this.db.prepare(`
        UPDATE love_hangman_rounds
        SET guessed_letters = ?, hints_used = ?, status = ?, winner_team = ?, version = ?, ended_at = ?, updated_at = ?
        WHERE id = ?
      `).run(JSON.stringify(newGuessed), newHintsUsed, newStatus, winnerTeam, newVersion, endedAt, now, roundId);

      this.db.exec('COMMIT;');
      return {
        accepted: true,
        hintLetter,
        hintsUsed: newHintsUsed,
        status: newStatus,
        snapshot: this.getLoveHangmanSnapshot(roundId, participantId)
      };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  forfeitLoveHangmanRound(roundId, participantId) {
    this.assertGameMembership('love_hangman_rounds', roundId, participantId);
    const round = this.db.prepare(`SELECT * FROM love_hangman_rounds WHERE id = ?`).get(roundId);
    if (!round) throw new Error('Love Hangman round not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, round.couple_room_id);
    if (!participant) throw new Error('Participant not in room');

    if (round.status !== 'active') {
      return this.getLoveHangmanSnapshot(roundId, participantId);
    }

    const now = Date.now();
    this.db.prepare(`
      UPDATE love_hangman_rounds
      SET status = 'forfeited', version = version + 1, ended_at = ?, updated_at = ?
      WHERE id = ?
    `).run(now, now, roundId);

    return this.getLoveHangmanSnapshot(roundId, participantId);
  }

  nextLoveHangmanRound(roomId, participantId, options = {}) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId);
    if (!room) throw new Error('Couple room not found');

    const participant = this.db.prepare(`SELECT * FROM participants WHERE id = ? AND room_id = ?`).get(participantId, roomId);
    if (!participant) throw new Error('Participant not in room');

    const currentRound = this.db.prepare(`
      SELECT * FROM love_hangman_rounds
      WHERE couple_room_id = ?
      ORDER BY created_at DESC LIMIT 1
    `).get(roomId);

    const now = Date.now();
    if (currentRound && currentRound.status === 'active') {
      this.db.prepare(`
        UPDATE love_hangman_rounds SET status = 'forfeited', ended_at = ?, updated_at = ? WHERE id = ?
      `).run(now, now, currentRound.id);
    }

    const excludePhraseId = currentRound ? currentRound.phrase_id : null;
    const phrase = selectPhrase({
      categoryId: options.categoryId || (currentRound ? currentRound.category_id : undefined),
      difficulty: options.difficulty,
      excludePhraseId
    });

    const roundId = 'lh_' + crypto.randomUUID();
    const mode = options.mode || (currentRound ? currentRound.mode : 'solve_together');

    this.db.prepare(`
      INSERT INTO love_hangman_rounds (
        id, couple_room_id, created_by, mode, category_id, phrase_id, phrase_secret, clue, difficulty,
        guessed_letters, mistakes_used, max_mistakes, hints_used, max_hints, active_participant_id,
        status, winner_team, version, started_at, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?,
        '[]', 0, 6, 0, 2, ?,
        'active', NULL, 1, ?, ?, ?
      )
    `).run(
      roundId, roomId, participantId, mode, phrase.categoryId, phrase.id, phrase.text, phrase.clue, phrase.difficulty,
      participantId, now, now, now
    );

    return this.getLoveHangmanSnapshot(roundId, participantId);
  }

  sendLoveHangmanChat(roundId, participantId, body, clientMessageId = null) {
    this.assertGameMembership('love_hangman_rounds', roundId, participantId);
    body = this.validateGameMessage(body, 200);
    if (clientMessageId !== null) return this.onceGameChat('love_hangman_rounds', roundId, participantId, clientMessageId, body, () => this.sendLoveHangmanChat(roundId, participantId, body));
    const round = this.db.prepare(`SELECT * FROM love_hangman_rounds WHERE id = ?`).get(roundId);
    if (!round) throw new Error('Love Hangman round not found');
    this.assertRoomMembership(round.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Player';

    const now = Date.now();
    const msgId = 'lhmsg_' + crypto.randomUUID();

    this.db.prepare(`
      INSERT INTO love_hangman_messages (id, round_id, sender_participant_id, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, roundId, participantId, senderName, (body || '').trim().slice(0, 200), now);

    return {
      id: msgId,
      roundId,
      senderParticipantId: participantId,
      senderName,
      body,
      createdAt: now
    };
  }

  getOrCreateJigsawSession(roomId, participantId, options = {}) {
    const participant = this.db.prepare(`
      SELECT p.id, p.display_name, p.room_id
      FROM participants p
      WHERE p.id = ? AND p.room_id = ?
    `).get(participantId, roomId);

    if (!participant) {
      throw new Error('Unauthorized room participant for Jigsaw');
    }

    if (!options.forceNew) {
      const existing = this.db.prepare(`
        SELECT * FROM jigsaw_sessions
        WHERE couple_room_id = ? AND status = 'active'
        ORDER BY created_at DESC LIMIT 1
      `).get(roomId);

      if (existing) {
        return this.getJigsawSnapshot(existing.id, participantId);
      }
    }

    const puzzleId = (options.puzzleId || 'cj-001').trim();
    const puzzle = getJigsawPuzzleById(puzzleId) || getJigsawPuzzleById('cj-001');
    const pieceCount = [12, 24, 48, 96].includes(Number(options.difficultyPieceCount))
      ? Number(options.difficultyPieceCount)
      : 24;
    const mode = (options.mode === 'take_turns') ? 'take_turns' : 'solve_together';
    const layoutSeed = options.layoutSeed || ('seed_' + crypto.randomUUID().slice(0, 8));
    const sessionId = 'jigsess_' + crypto.randomUUID();
    const now = Date.now();

    const layout = generateSeededLayout(pieceCount, layoutSeed);

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      this.db.prepare(`
        UPDATE jigsaw_sessions SET status = 'abandoned', updated_at = ?
        WHERE couple_room_id = ? AND status = 'active'
      `).run(now, roomId);

      this.db.prepare(`
        INSERT INTO jigsaw_sessions (
          id, couple_room_id, puzzle_id, difficulty_piece_count, layout_seed,
          state_version, mode, status, active_participant_id, created_by,
          started_at, completed_at, elapsed_ms, hints_used, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?,
          1, ?, 'active', ?, ?,
          ?, NULL, 0, 0, ?, ?
        )
      `).run(
        sessionId, roomId, puzzle.id, pieceCount, layoutSeed,
        mode, participantId, participantId,
        now, now, now
      );

      const insertPieceStmt = this.db.prepare(`
        INSERT INTO jigsaw_pieces (
          id, session_id, piece_id, target_index, x, y, placement, placed_by, updated_at_version
        ) VALUES (?, ?, ?, ?, ?, ?, 'tray', NULL, 1)
      `);

      for (let i = 0; i < layout.pieces.length; i++) {
        const pId = 'jigp_' + sessionId.slice(-8) + '_' + i;
        const trayCol = i % 6;
        const trayRow = Math.floor(i / 6);
        const trayX = trayCol * 105 + 15;
        const trayY = trayRow * 85 + 15;
        insertPieceStmt.run(pId, sessionId, i, i, trayX, trayY);
      }

      this.db.exec('COMMIT;');
    } catch (txErr) {
      this.db.exec('ROLLBACK;');
      throw txErr;
    }

    return this.getJigsawSnapshot(sessionId, participantId);
  }

  getJigsawSnapshot(sessionId, participantId) {
    const session = this.db.prepare(`SELECT * FROM jigsaw_sessions WHERE id = ?`).get(sessionId);
    if (!session) {
      throw new Error('Jigsaw session not found');
    }

    const participant = this.db.prepare(`
      SELECT id, display_name, role FROM participants WHERE id = ? AND room_id = ?
    `).get(participantId, session.couple_room_id);

    if (!participant) {
      throw new Error('Unauthorized access to Jigsaw session');
    }

    const puzzle = getJigsawPuzzleById(session.puzzle_id) || getJigsawPuzzleById('cj-001');
    const layout = generateSeededLayout(session.difficulty_piece_count, session.layout_seed);
    const geom = calculateBoardGeometry(session.difficulty_piece_count, 800, 500);

    const piecesRows = this.db.prepare(`
      SELECT * FROM jigsaw_pieces WHERE session_id = ? ORDER BY piece_id ASC
    `).all(sessionId);

    const movesRows = this.db.prepare(`
      SELECT * FROM jigsaw_moves WHERE session_id = ? ORDER BY created_at ASC LIMIT 100
    `).all(sessionId);

    const messagesRows = this.db.prepare(`
      SELECT * FROM jigsaw_messages WHERE session_id = ? ORDER BY created_at ASC LIMIT 50
    `).all(sessionId);

    const pieces = piecesRows.map(p => {
      const layoutPiece = layout.pieces[p.piece_id] || {};
      const targetCol = p.piece_id % geom.cols;
      const targetRow = Math.floor(p.piece_id / geom.cols);
      const targetX = targetCol * geom.cellWidth;
      const targetY = targetRow * geom.cellHeight;

      return {
        pieceId: p.piece_id,
        targetIndex: p.target_index,
        targetX,
        targetY,
        x: p.x,
        y: p.y,
        placement: p.placement,
        isLocked: p.placement === 'locked',
        isEdge: !!layoutPiece.isEdge,
        edges: layoutPiece.edges || { top: 0, right: 0, bottom: 0, left: 0 },
        placedBy: p.placed_by,
        updatedAtVersion: p.updated_at_version
      };
    });

    const stats = computePuzzleStats(pieces);

    return {
      sessionId: session.id,
      roomId: session.couple_room_id,
      puzzleId: session.puzzle_id,
      puzzle,
      difficultyPieceCount: session.difficulty_piece_count,
      layoutSeed: session.layout_seed,
      stateVersion: session.state_version,
      mode: session.mode,
      status: session.status,
      activeParticipantId: session.active_participant_id,
      createdBy: session.created_by,
      startedAt: session.started_at,
      completedAt: session.completed_at,
      elapsedMs: session.elapsed_ms || (session.completed_at ? session.completed_at - session.started_at : 0),
      hintsUsed: session.hints_used,
      geometry: geom,
      pieces,
      stats,
      moves: movesRows.map(m => ({
        pieceId: m.piece_id,
        participantId: m.participant_id,
        toX: m.to_x,
        toY: m.to_y,
        placement: m.placement,
        operationId: m.client_operation_id,
        versionAfter: m.state_version_after,
        createdAt: m.created_at
      })),
      messages: messagesRows.map(m => ({
        id: m.id,
        senderParticipantId: m.sender_participant_id,
        senderName: m.sender_name,
        body: m.body,
        createdAt: m.created_at
      }))
    };
  }

  commitJigsawMove(sessionId, participantId, { pieceId, toX, toY, placement, operationId, expectedVersion }) {
    this.assertGameMembership('jigsaw_sessions', sessionId, participantId);
    const session = this.db.prepare(`SELECT * FROM jigsaw_sessions WHERE id = ?`).get(sessionId);
    if (!session) throw new Error('Jigsaw session not found');

    if (session.status !== 'active') {
      throw new Error(`Jigsaw session is ${session.status}`);
    }

    if (operationId) {
      const existingOp = this.db.prepare(`
        SELECT * FROM jigsaw_moves WHERE session_id = ? AND client_operation_id = ?
      `).get(sessionId, operationId);

      if (existingOp) {
        return {
          status: 'ACCEPTED_DUPLICATE',
          pieceId,
          snapshot: this.getJigsawSnapshot(sessionId, participantId)
        };
      }
    }

    if (expectedVersion !== undefined && expectedVersion !== null) {
      if (Number(expectedVersion) !== Number(session.state_version)) {
        const err = new Error(`Optimistic lock conflict: expected version ${expectedVersion}, current ${session.state_version}`);
        err.code = 'STALE_VERSION';
        err.statusCode = 409;
        throw err;
      }
    }

    if (session.mode === 'take_turns' && session.active_participant_id && session.active_participant_id !== participantId) {
      throw new Error("It's your partner's turn to place a piece!");
    }

    const pNum = Number(pieceId);
    const piece = this.db.prepare(`
      SELECT * FROM jigsaw_pieces WHERE session_id = ? AND piece_id = ?
    `).get(sessionId, pNum);

    if (!piece) {
      throw new Error(`Piece ${pieceId} not found in this session`);
    }

    if (piece.placement === 'locked') {
      return {
        status: 'ALREADY_LOCKED',
        pieceId: pNum,
        snapshot: this.getJigsawSnapshot(sessionId, participantId)
      };
    }

    const geom = calculateBoardGeometry(session.difficulty_piece_count, 800, 500);
    const targetCol = pNum % geom.cols;
    const targetRow = Math.floor(pNum / geom.cols);
    const targetX = targetCol * geom.cellWidth;
    const targetY = targetRow * geom.cellHeight;

    const evaluation = evaluatePiecePlacement({
      pieceId: pNum,
      x: Number(toX) || 0,
      y: Number(toY) || 0,
      targetX,
      targetY,
      snapTolerance: 45,
      allowBoardPlacement: true
    });

    const isNowLocked = (placement === 'locked') || evaluation.locked;
    const finalPlacement = isNowLocked ? 'locked' : (placement || evaluation.placement);
    const finalX = isNowLocked ? targetX : evaluation.x;
    const finalY = isNowLocked ? targetY : evaluation.y;

    const now = Date.now();
    const newVersion = session.state_version + 1;
    let isCompleted = false;

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      this.db.prepare(`
        UPDATE jigsaw_pieces
        SET x = ?, y = ?, placement = ?, placed_by = ?, updated_at_version = ?
        WHERE session_id = ? AND piece_id = ?
      `).run(finalX, finalY, finalPlacement, participantId, newVersion, sessionId, pNum);

      const moveId = 'jigmov_' + crypto.randomUUID();
      this.db.prepare(`
        INSERT INTO jigsaw_moves (
          id, session_id, participant_id, piece_id, from_x, from_y, to_x, to_y,
          placement, client_operation_id, state_version_after, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        moveId, sessionId, participantId, pNum, piece.x, piece.y, finalX, finalY,
        finalPlacement, operationId || null, newVersion, now
      );

      const remainingRow = this.db.prepare(`
        SELECT COUNT(*) as remainingCount
        FROM jigsaw_pieces
        WHERE session_id = ? AND placement != 'locked'
      `).get(sessionId);

      if (remainingRow && remainingRow.remainingCount === 0) {
        isCompleted = true;
        const elapsed = now - session.started_at;
        this.db.prepare(`
          UPDATE jigsaw_sessions
          SET status = 'completed', completed_at = ?, elapsed_ms = ?, state_version = ?, updated_at = ?
          WHERE id = ?
        `).run(now, elapsed, newVersion, now, sessionId);
      } else {

        let nextTurn = session.active_participant_id;
        if (session.mode === 'take_turns') {
          const other = this.db.prepare(`
            SELECT id FROM participants WHERE room_id = ? AND id != ? LIMIT 1
          `).get(session.couple_room_id, participantId);
          if (other) nextTurn = other.id;
        }

        this.db.prepare(`
          UPDATE jigsaw_sessions
          SET state_version = ?, active_participant_id = ?, updated_at = ?
          WHERE id = ?
        `).run(newVersion, nextTurn, now, sessionId);
      }

      this.db.exec('COMMIT;');
    } catch (txErr) {
      this.db.exec('ROLLBACK;');
      throw txErr;
    }

    return {
      status: 'ACCEPTED',
      pieceId: pNum,
      placement: finalPlacement,
      x: finalX,
      y: finalY,
      isLocked: isNowLocked,
      isCompleted,
      snapshot: this.getJigsawSnapshot(sessionId, participantId)
    };
  }

  useJigsawHint(sessionId, participantId, { hintType = 'piece', pieceId = null } = {}) {
    this.assertGameMembership('jigsaw_sessions', sessionId, participantId);
    const session = this.db.prepare(`SELECT * FROM jigsaw_sessions WHERE id = ?`).get(sessionId);
    if (!session) throw new Error('Jigsaw session not found');
    if (session.status !== 'active') throw new Error('Jigsaw session is not active');

    const geom = calculateBoardGeometry(session.difficulty_piece_count, 800, 500);
    const layout = generateSeededLayout(session.difficulty_piece_count, session.layout_seed);

    let targetPiece = null;
    if (pieceId !== null && pieceId !== undefined) {
      targetPiece = this.db.prepare(`
        SELECT * FROM jigsaw_pieces WHERE session_id = ? AND piece_id = ?
      `).get(sessionId, Number(pieceId));
    } else {

      const unplaced = this.db.prepare(`
        SELECT * FROM jigsaw_pieces WHERE session_id = ? AND placement != 'locked' ORDER BY piece_id ASC
      `).all(sessionId);

      if (unplaced.length === 0) {
        return { hintType: 'none', message: 'All pieces are already placed!', snapshot: this.getJigsawSnapshot(sessionId, participantId) };
      }

      const edgeCandidate = unplaced.find(p => layout.pieces[p.piece_id]?.isEdge);
      targetPiece = edgeCandidate || unplaced[0];
    }

    if (!targetPiece) {
      return { hintType: 'none', message: 'No hint piece found', snapshot: this.getJigsawSnapshot(sessionId, participantId) };
    }

    const pNum = targetPiece.piece_id;
    const targetCol = pNum % geom.cols;
    const targetRow = Math.floor(pNum / geom.cols);
    const targetX = targetCol * geom.cellWidth;
    const targetY = targetRow * geom.cellHeight;

    const now = Date.now();
    this.db.prepare(`
      UPDATE jigsaw_sessions SET hints_used = hints_used + 1, updated_at = ? WHERE id = ?
    `).run(now, sessionId);

    return {
      hintType,
      pieceId: pNum,
      targetCol,
      targetRow,
      targetX,
      targetY,
      snapshot: this.getJigsawSnapshot(sessionId, participantId)
    };
  }

  restartJigsawSession(sessionId, participantId, options = {}) {
    this.assertGameMembership('jigsaw_sessions', sessionId, participantId);
    const session = this.db.prepare(`SELECT * FROM jigsaw_sessions WHERE id = ?`).get(sessionId);
    if (!session) throw new Error('Jigsaw session not found');

    return this.getOrCreateJigsawSession(session.couple_room_id, participantId, {
      puzzleId: session.puzzle_id,
      difficultyPieceCount: session.difficulty_piece_count,
      mode: session.mode,
      forceNew: true,
      ...options
    });
  }

  nextJigsawSession(roomId, participantId, options = {}) {
    return this.getOrCreateJigsawSession(roomId, participantId, {
      forceNew: true,
      ...options
    });
  }

  sendJigsawChat(sessionId, participantId, body, clientMessageId = null) {
    this.assertGameMembership('jigsaw_sessions', sessionId, participantId);
    body = this.validateGameMessage(body, 200);
    if (clientMessageId !== null) return this.onceGameChat('jigsaw_sessions', sessionId, participantId, clientMessageId, body, () => this.sendJigsawChat(sessionId, participantId, body));
    const session = this.db.prepare(`SELECT * FROM jigsaw_sessions WHERE id = ?`).get(sessionId);
    if (!session) throw new Error('Jigsaw session not found');
    this.assertRoomMembership(session.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Partner';

    const now = Date.now();
    const msgId = 'jigmsg_' + crypto.randomUUID();

    this.db.prepare(`
      INSERT INTO jigsaw_messages (id, session_id, sender_participant_id, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, sessionId, participantId, senderName, (body || '').trim().slice(0, 200), now);

    return {
      id: msgId,
      sessionId,
      senderParticipantId: participantId,
      senderName,
      body,
      createdAt: now
    };
  }

  getOrCreateLudoMatch(coupleRoomId, participantId, options = {}) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(coupleRoomId);
    if (!room) {
      const err = new Error('Room not found');
      err.statusCode = 404;
      err.code = 'ROOM_NOT_FOUND';
      throw err;
    }

    const participants = this.db.prepare(`SELECT * FROM participants WHERE room_id = ? ORDER BY joined_at ASC`).all(coupleRoomId);
    const me = participants.find(p => p.id === participantId);
    if (!me) {
      const err = new Error('Participant not in room');
      err.statusCode = 403;
      err.code = 'NOT_ROOM_MEMBER';
      throw err;
    }

    if (!options.forceNew) {
      const existing = this.db.prepare(`
        SELECT id FROM ludo_matches
        WHERE couple_room_id = ? AND status = 'active'
        ORDER BY updated_at DESC LIMIT 1
      `).get(coupleRoomId);

      if (existing) {
        return this.getLudoSnapshot(existing.id, participantId);
      }
    }

    const p1 = participants[0] || me;
    const p2 = participants[1] || (participants.length > 1 ? participants[1] : null);

    const player1Id = p1.id;
    const player1Name = p1.display_name || 'Player 1';
    const player1Avatar = p1.avatar || null;
    const player1Color = 'coral';

    const player2Id = p2 ? p2.id : (me.id === player1Id ? 'bot_partner' : me.id);
    const player2Name = p2 ? (p2.display_name || 'Partner') : (me.id === player1Id ? 'Sweet Honey' : me.display_name);
    const player2Avatar = p2 ? p2.avatar : null;
    const player2Color = 'blue';

    const matchId = 'ludo_' + crypto.randomUUID();
    const now = Date.now();
    const theme = options.theme || 'sunset_picnic';
    const startingPlayerId = options.startingPlayerId || player1Id;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        INSERT INTO ludo_matches (
          id, couple_room_id, player1_id, player1_name, player1_avatar, player1_color,
          player2_id, player2_name, player2_avatar, player2_color,
          active_player_id, status, last_roll, turn_phase, consecutive_sixes,
          turn_number, theme, state_version, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, 'active', NULL, 'awaiting_roll', 0,
          1, ?, 1, ?, ?
        )
      `).run(
        matchId, coupleRoomId, player1Id, player1Name, player1Avatar, player1Color,
        player2Id, player2Name, player2Avatar, player2Color,
        startingPlayerId, theme, now, now
      );

      const insertTokenStmt = this.db.prepare(`
        INSERT INTO ludo_tokens (id, match_id, player_key, player_id, token_id, state, progress, updated_at_version)
        VALUES (?, ?, ?, ?, ?, 'yard', -1, 1)
      `);

      insertTokenStmt.run(`${matchId}_p1_T1`, matchId, 'player1', player1Id, 'T1');
      insertTokenStmt.run(`${matchId}_p1_T2`, matchId, 'player1', player1Id, 'T2');
      insertTokenStmt.run(`${matchId}_p2_T1`, matchId, 'player2', player2Id, 'T1');
      insertTokenStmt.run(`${matchId}_p2_T2`, matchId, 'player2', player2Id, 'T2');

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getLudoSnapshot(matchId, participantId);
  }

  getLudoSnapshot(matchId, participantId) {
    const match = this.db.prepare(`SELECT * FROM ludo_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Ludo match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }
    this.assertRoomMembership(match.couple_room_id, participantId);

    const tokens = this.db.prepare(`SELECT * FROM ludo_tokens WHERE match_id = ?`).all(matchId);
    const moves = this.db.prepare(`SELECT * FROM ludo_moves WHERE match_id = ? ORDER BY created_at DESC LIMIT 10`).all(matchId);
    const messages = this.db.prepare(`SELECT * FROM ludo_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT 15`).all(matchId);

    const tokensByPlayerKey = {
      player1: {},
      player2: {}
    };
    for (const t of tokens) {
      const key = t.player_key || (t.player_id === match.player1_id ? 'player1' : 'player2');
      if (tokensByPlayerKey[key]) {
        tokensByPlayerKey[key][t.token_id] = {
          id: t.token_id,
          state: t.state,
          progress: t.progress,
          updatedAtVersion: t.updated_at_version
        };
      }
    }

    const p1Tokens = tokensByPlayerKey.player1;
    if (!p1Tokens.T1) p1Tokens.T1 = { id: 'T1', state: 'yard', progress: -1 };
    if (!p1Tokens.T2) p1Tokens.T2 = { id: 'T2', state: 'yard', progress: -1 };

    const p2Tokens = tokensByPlayerKey.player2;
    if (!p2Tokens.T1) p2Tokens.T1 = { id: 'T1', state: 'yard', progress: -1 };
    if (!p2Tokens.T2) p2Tokens.T2 = { id: 'T2', state: 'yard', progress: -1 };

    const formattedPlayers = {
      player1: {
        id: match.player1_id,
        name: match.player1_name,
        avatar: match.player1_avatar,
        color: match.player1_color,
        role: 'player1',
        tokens: p1Tokens
      },
      player2: {
        id: match.player2_id,
        name: match.player2_name,
        avatar: match.player2_avatar,
        color: match.player2_color,
        role: 'player2',
        tokens: p2Tokens
      }
    };

    const activePlayerKey = match.active_player_id === match.player1_id ? 'player1' : 'player2';

    let legalMoves = [];
    if (match.status === 'active' && match.turn_phase === 'awaiting_move' && match.last_roll) {
      const tempState = { players: formattedPlayers };
      legalMoves = getLudoLegalMoves(tempState, activePlayerKey, match.last_roll);
    }

    return {
      matchId: match.id,
      roomId: match.couple_room_id,
      status: match.status,
      activePlayerId: match.active_player_id,
      activePlayerKey,
      turnPhase: match.turn_phase,
      lastRoll: match.last_roll,
      consecutiveSixes: match.consecutive_sixes,
      turnNumber: match.turn_number,
      theme: match.theme,
      version: match.state_version,
      winnerId: match.winner_id,
      completedAt: match.completed_at,
      createdAt: match.created_at,
      players: formattedPlayers,
      legalMoves,
      recentMoves: moves.map(m => ({
        id: m.id,
        playerId: m.player_id,
        actionType: m.action_type,
        rollVal: m.roll_val,
        tokenId: m.token_id,
        fromState: m.from_state,
        toState: m.to_state,
        isCapture: Boolean(m.is_capture),
        createdAt: m.created_at
      })),
      recentMessages: messages.map(msg => ({
        id: msg.id,
        senderId: msg.sender_id,
        senderName: msg.sender_name,
        message: msg.message,
        createdAt: msg.created_at
      })),
      isMyTurn: match.status === 'active' && match.active_player_id === participantId
    };
  }

  rollLudoDice(matchId, participantId, clientCommandId = null, expectedVersion = null) {
    this.assertGameMembership('ludo_matches', matchId, participantId);

    if (clientCommandId) {
      const existing = this.db.prepare(`SELECT * FROM ludo_moves WHERE match_id = ? AND client_command_id = ?`).get(matchId, clientCommandId);
      if (existing) {
        return this.getLudoSnapshot(matchId, participantId);
      }
    }

    const match = this.db.prepare(`SELECT * FROM ludo_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Ludo match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    if (match.status !== 'active') {
      const err = new Error('Match is not active');
      err.statusCode = 400;
      err.code = 'MATCH_NOT_ACTIVE';
      throw err;
    }

    if (match.active_player_id !== participantId) {
      const err = new Error('Not your turn to roll');
      err.statusCode = 403;
      err.code = 'NOT_YOUR_TURN';
      throw err;
    }

    if (expectedVersion !== null && expectedVersion !== undefined && expectedVersion !== match.state_version) {
      const err = new Error(`State version mismatch. Expected ${expectedVersion}, got ${match.state_version}`);
      err.statusCode = 409;
      err.code = 'STALE_VERSION';
      throw err;
    }

    if (match.turn_phase !== 'awaiting_roll') {
      const err = new Error('Dice already rolled for this turn');
      err.statusCode = 400;
      err.code = 'ALREADY_ROLLED';
      throw err;
    }

    const activePlayerKey = match.active_player_id === match.player1_id ? 'player1' : 'player2';
    const opponentId = activePlayerKey === 'player1' ? match.player2_id : match.player1_id;

    const rollVal = rollLudoDiceRng();
    const now = Date.now();
    const cmdId = clientCommandId || ('cmd_' + crypto.randomUUID());
    const moveId = 'mov_' + crypto.randomUUID();

    let consecutiveSixes = (rollVal === 6) ? (match.consecutive_sixes + 1) : 0;

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      if (consecutiveSixes >= 3) {
        const nextVersion = match.state_version + 1;
        this.db.prepare(`
          UPDATE ludo_matches
          SET last_roll = 6,
              consecutive_sixes = 0,
              active_player_id = ?,
              turn_phase = 'awaiting_roll',
              turn_number = turn_number + 1,
              state_version = ?,
              updated_at = ?
          WHERE id = ?
        `).run(opponentId, nextVersion, now, matchId);

        this.db.prepare(`
          INSERT INTO ludo_moves (
            id, match_id, client_command_id, player_id, action_type,
            roll_val, token_id, from_state, from_progress, to_state, to_progress,
            is_capture, resulting_version, created_at
          ) VALUES (?, ?, ?, ?, 'THREE_SIXES_PASS', 6, NULL, NULL, NULL, NULL, NULL, 0, ?, ?)
        `).run(moveId, matchId, cmdId, participantId, nextVersion, now);

        this.db.exec('COMMIT;');
        const snap = this.getLudoSnapshot(matchId, participantId);
        snap.notice = 'Three sixes in a row! Turn passes to partner.';
        return snap;
      }

      const currentSnapshot = this.getLudoSnapshot(matchId, participantId);
      const legalMoves = getLudoLegalMoves(currentSnapshot, activePlayerKey, rollVal);

      if (legalMoves.length === 0) {

        const nextVersion = match.state_version + 1;
        this.db.prepare(`
          UPDATE ludo_matches
          SET last_roll = ?,
              consecutive_sixes = 0,
              active_player_id = ?,
              turn_phase = 'awaiting_roll',
              turn_number = turn_number + 1,
              state_version = ?,
              updated_at = ?
          WHERE id = ?
        `).run(rollVal, opponentId, nextVersion, now, matchId);

        this.db.prepare(`
          INSERT INTO ludo_moves (
            id, match_id, client_command_id, player_id, action_type,
            roll_val, token_id, from_state, from_progress, to_state, to_progress,
            is_capture, resulting_version, created_at
          ) VALUES (?, ?, ?, ?, 'NO_MOVE_PASS', ?, NULL, NULL, NULL, NULL, NULL, 0, ?, ?)
        `).run(moveId, matchId, cmdId, participantId, rollVal, nextVersion, now);

        this.db.exec('COMMIT;');
        const snap = this.getLudoSnapshot(matchId, participantId);
        snap.notice = 'No legal moves this turn — turn passes to partner.';
        return snap;
      }

      const nextVersion = match.state_version + 1;
      this.db.prepare(`
        UPDATE ludo_matches
        SET last_roll = ?,
            consecutive_sixes = ?,
            turn_phase = 'awaiting_move',
            state_version = ?,
            updated_at = ?
        WHERE id = ?
      `).run(rollVal, consecutiveSixes, nextVersion, now, matchId);

      this.db.prepare(`
        INSERT INTO ludo_moves (
          id, match_id, client_command_id, player_id, action_type,
          roll_val, token_id, from_state, from_progress, to_state, to_progress,
          is_capture, resulting_version, created_at
        ) VALUES (?, ?, ?, ?, 'ROLL_DICE', ?, NULL, NULL, NULL, NULL, NULL, 0, ?, ?)
      `).run(moveId, matchId, cmdId, participantId, rollVal, nextVersion, now);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getLudoSnapshot(matchId, participantId);
  }

  moveLudoToken(matchId, participantId, tokenId, clientCommandId = null, expectedVersion = null) {
    this.assertGameMembership('ludo_matches', matchId, participantId);
    if (clientCommandId) {
      const existing = this.db.prepare(`SELECT * FROM ludo_moves WHERE match_id = ? AND client_command_id = ?`).get(matchId, clientCommandId);
      if (existing) {
        return this.getLudoSnapshot(matchId, participantId);
      }
    }

    const match = this.db.prepare(`SELECT * FROM ludo_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Ludo match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    if (match.status !== 'active') {
      const err = new Error('Match is not active');
      err.statusCode = 400;
      err.code = 'MATCH_NOT_ACTIVE';
      throw err;
    }

    if (match.active_player_id !== participantId) {
      const err = new Error('Not your turn to move');
      err.statusCode = 403;
      err.code = 'NOT_YOUR_TURN';
      throw err;
    }

    if (expectedVersion !== null && expectedVersion !== undefined && expectedVersion !== match.state_version) {
      const err = new Error(`State version mismatch. Expected ${expectedVersion}, got ${match.state_version}`);
      err.statusCode = 409;
      err.code = 'STALE_VERSION';
      throw err;
    }

    if (match.turn_phase !== 'awaiting_move' || !match.last_roll) {
      const err = new Error('Must roll the dice first');
      err.statusCode = 400;
      err.code = 'AWAITING_ROLL';
      throw err;
    }

    const activePlayerKey = match.active_player_id === match.player1_id ? 'player1' : 'player2';
    const opponentKey = activePlayerKey === 'player1' ? 'player2' : 'player1';
    const opponentId = activePlayerKey === 'player1' ? match.player2_id : match.player1_id;

    const currentSnapshot = this.getLudoSnapshot(matchId, participantId);
    const legalMoves = getLudoLegalMoves(currentSnapshot, activePlayerKey, match.last_roll);

    const chosenMove = legalMoves.find(m => m.tokenId === tokenId);
    if (!chosenMove) {
      const err = new Error(`Token ${tokenId} has no legal move for roll ${match.last_roll}`);
      err.statusCode = 400;
      err.code = 'ILLEGAL_MOVE';
      throw err;
    }

    const now = Date.now();
    const cmdId = clientCommandId || ('cmd_' + crypto.randomUUID());
    const moveId = 'mov_' + crypto.randomUUID();
    const nextVersion = match.state_version + 1;

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      this.db.prepare(`
        UPDATE ludo_tokens
        SET state = ?, progress = ?, updated_at_version = ?
        WHERE match_id = ? AND player_key = ? AND token_id = ?
      `).run(chosenMove.toState, chosenMove.toProgress, nextVersion, matchId, activePlayerKey, tokenId);

      if (chosenMove.isCapture && chosenMove.capturedTokenId) {
        this.db.prepare(`
          UPDATE ludo_tokens
          SET state = 'yard', progress = -1, updated_at_version = ?
          WHERE match_id = ? AND player_key = ? AND token_id = ?
        `).run(nextVersion, matchId, opponentKey, chosenMove.capturedTokenId);
      }

      const pTokens = this.db.prepare(`SELECT token_id, state FROM ludo_tokens WHERE match_id = ? AND player_key = ?`).all(matchId, activePlayerKey);
      const isWinner = pTokens.length === 2 && pTokens.every(t => t.state === 'home');

      if (isWinner) {

        this.db.prepare(`
          UPDATE ludo_matches
          SET status = 'finished',
              winner_id = ?,
              turn_phase = 'game_over',
              state_version = ?,
              completed_at = ?,
              updated_at = ?
          WHERE id = ?
        `).run(participantId, nextVersion, now, now, matchId);

        this.db.prepare(`
          INSERT INTO ludo_moves (
            id, match_id, client_command_id, player_id, action_type,
            roll_val, token_id, from_state, from_progress, to_state, to_progress,
            is_capture, captured_player_id, captured_token_id, resulting_version, created_at
          ) VALUES (?, ?, ?, ?, 'WINNING_MOVE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          moveId, matchId, cmdId, participantId,
          match.last_roll, tokenId, chosenMove.fromState, chosenMove.fromProgress,
          chosenMove.toState, chosenMove.toProgress,
          chosenMove.isCapture ? 1 : 0,
          chosenMove.isCapture ? opponentId : null,
          chosenMove.isCapture ? chosenMove.capturedTokenId : null,
          nextVersion, now
        );

        this.db.exec('COMMIT;');
        const snap = this.getLudoSnapshot(matchId, participantId);
        snap.celebration = {
          winnerId: participantId,
          message: 'Both tokens safely home! You won the duel!'
        };
        return snap;
      }

      const extraRollEarned = (match.last_roll === 6 && match.consecutive_sixes < 3) ||
                             chosenMove.isCapture ||
                             chosenMove.toState === 'home';

      if (extraRollEarned) {

        this.db.prepare(`
          UPDATE ludo_matches
          SET turn_phase = 'awaiting_roll',
              state_version = ?,
              updated_at = ?
          WHERE id = ?
        `).run(nextVersion, now, matchId);
      } else {

        this.db.prepare(`
          UPDATE ludo_matches
          SET active_player_id = ?,
              consecutive_sixes = 0,
              turn_phase = 'awaiting_roll',
              turn_number = turn_number + 1,
              state_version = ?,
              updated_at = ?
          WHERE id = ?
        `).run(opponentId, nextVersion, now, matchId);
      }

      this.db.prepare(`
        INSERT INTO ludo_moves (
          id, match_id, client_command_id, player_id, action_type,
          roll_val, token_id, from_state, from_progress, to_state, to_progress,
          is_capture, captured_player_id, captured_token_id, resulting_version, created_at
        ) VALUES (?, ?, ?, ?, 'MOVE_TOKEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        moveId, matchId, cmdId, participantId,
        match.last_roll, tokenId, chosenMove.fromState, chosenMove.fromProgress,
        chosenMove.toState, chosenMove.toProgress,
        chosenMove.isCapture ? 1 : 0,
        chosenMove.isCapture ? opponentId : null,
        chosenMove.isCapture ? chosenMove.capturedTokenId : null,
        nextVersion, now
      );

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getLudoSnapshot(matchId, participantId);
  }

  resignLudoMatch(matchId, participantId, clientCommandId = null, expectedVersion = null) {
    this.assertGameMembership('ludo_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM ludo_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Ludo match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    if (match.status !== 'active') {
      const err = new Error('Match is not active');
      err.statusCode = 400;
      err.code = 'MATCH_NOT_ACTIVE';
      throw err;
    }

    if (match.player1_id !== participantId && match.player2_id !== participantId) {
      const err = new Error('Not a participant in this match');
      err.statusCode = 403;
      err.code = 'NOT_ROOM_MEMBER';
      throw err;
    }

    const opponentId = match.player1_id === participantId ? match.player2_id : match.player1_id;
    const now = Date.now();
    const nextVersion = match.state_version + 1;
    const cmdId = clientCommandId || ('cmd_' + crypto.randomUUID());

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(`
        UPDATE ludo_matches
        SET status = 'finished',
            winner_id = ?,
            turn_phase = 'game_over',
            state_version = ?,
            completed_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(opponentId, nextVersion, now, now, matchId);

      this.db.prepare(`
        INSERT INTO ludo_moves (
          id, match_id, client_command_id, player_id, action_type,
          resulting_version, created_at
        ) VALUES (?, ?, ?, ?, 'RESIGN', ?, ?)
      `).run('mov_' + crypto.randomUUID(), matchId, cmdId, participantId, nextVersion, now);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getLudoSnapshot(matchId, participantId);
  }

  rematchLudoMatch(matchId, participantId, clientCommandId = null) {
    this.assertGameMembership('ludo_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM ludo_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Ludo match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    const firstMove = this.db.prepare(`SELECT player_id FROM ludo_moves WHERE match_id = ? ORDER BY created_at ASC LIMIT 1`).get(matchId);
    const initialStarterId = firstMove ? firstMove.player_id : match.player1_id;
    const nextStarterId = initialStarterId === match.player1_id ? match.player2_id : match.player1_id;

    return this.getOrCreateLudoMatch(match.couple_room_id, participantId, {
      forceNew: true,
      startingPlayerId: nextStarterId,
      theme: match.theme
    });
  }

  sendLudoChat(matchId, participantId, message, clientMessageId = null) {
    this.assertGameMembership('ludo_matches', matchId, participantId);
    message = this.validateGameMessage(message, 200);
    if (clientMessageId !== null) return this.onceGameChat('ludo_matches', matchId, participantId, clientMessageId, message, () => this.sendLudoChat(matchId, participantId, message));
    const match = this.db.prepare(`SELECT * FROM ludo_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Ludo match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }
    this.assertRoomMembership(match.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Partner';

    const now = Date.now();
    const msgId = 'ludomsg_' + crypto.randomUUID();
    const cleanMsg = (message || '').trim().slice(0, 200);

    this.db.prepare(`
      INSERT INTO ludo_messages (id, match_id, sender_id, sender_name, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, matchId, participantId, senderName, cleanMsg, now);

    return {
      id: msgId,
      matchId,
      senderId: participantId,
      senderName,
      message: cleanMsg,
      createdAt: now
    };
  }

  getOrCreatePenaltyMatch(coupleRoomId, participantId, options = {}) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(coupleRoomId);
    if (!room) {
      const err = new Error('Room not found');
      err.statusCode = 404;
      err.code = 'ROOM_NOT_FOUND';
      throw err;
    }

    const participants = this.db.prepare(`SELECT * FROM participants WHERE room_id = ? ORDER BY joined_at ASC, rowid ASC`).all(coupleRoomId);
    const me = participants.find(p => p.id === participantId);
    if (!me) {
      const err = new Error('Participant not in room');
      err.statusCode = 403;
      err.code = 'NOT_ROOM_MEMBER';
      throw err;
    }

    if (!options.forceNew) {
      const existing = this.db.prepare(`
        SELECT id FROM penalty_matches
        WHERE couple_room_id = ? AND status = 'active'
        ORDER BY updated_at DESC LIMIT 1
      `).get(coupleRoomId);

      if (existing) {
        return this.getPenaltySnapshot(existing.id, participantId);
      }
    }

    const p1 = participants[0] || me;
    const p2 = participants[1] || (participants.length > 1 ? participants[1] : null);

    const player1Id = p1.id;
    const player1Name = p1.display_name || 'Player 1';
    const player1Avatar = p1.avatar || null;

    const player2Id = p2 ? p2.id : (me.id === player1Id ? 'bot_partner' : me.id);
    const player2Name = p2 ? (p2.display_name || 'Partner') : (me.id === player1Id ? 'Sweet Honey' : me.display_name);
    const player2Avatar = p2 ? p2.avatar : null;

    const matchId = 'pen_' + crypto.randomUUID();
    const now = Date.now();
    const firstShooterId = options.firstShooterId || player1Id;

    this.db.prepare(`
      INSERT INTO penalty_matches (
        id, couple_room_id, player1_id, player1_name, player1_avatar,
        player2_id, player2_name, player2_avatar, first_shooter_id,
        current_kick_number, regulation_kicks_per_player,
        player1_goals, player2_goals, player1_saves, player2_saves,
        status, is_sudden_death, sudden_death_round, state_version,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        1, 5,
        0, 0, 0, 0,
        'active', 0, 0, 1,
        ?, ?
      )
    `).run(
      matchId, coupleRoomId, player1Id, player1Name, player1Avatar,
      player2Id, player2Name, player2Avatar, firstShooterId,
      now, now
    );

    return this.getPenaltySnapshot(matchId, participantId);
  }

  getPenaltySnapshot(matchId, participantId) {
    const match = this.db.prepare(`SELECT * FROM penalty_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Penalty match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }
    this.assertRoomMembership(match.couple_room_id, participantId);

    const kicks = this.db.prepare(`SELECT * FROM penalty_kicks WHERE match_id = ? ORDER BY kick_number ASC`).all(matchId);
    const currentActions = this.db.prepare(`SELECT * FROM penalty_actions WHERE match_id = ? AND kick_number = ?`).all(matchId, match.current_kick_number);
    const messages = this.db.prepare(`SELECT * FROM penalty_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT 15`).all(matchId);

    const roles = getKickRoles(match.current_kick_number, match.player1_id, match.player2_id, match.first_shooter_id);
    const oppId = (participantId === match.player1_id) ? match.player2_id : match.player1_id;

    const myAction = currentActions.find(a => a.player_id === participantId);
    const oppAction = currentActions.find(a => a.player_id === oppId);

    const myRole = (participantId === roles.shooterId) ? 'shooter' : 'goalkeeper';
    const opponentRole = (oppId === roles.shooterId) ? 'shooter' : 'goalkeeper';

    const myChoiceLocked = Boolean(myAction);
    const opponentChoiceLocked = Boolean(oppAction);
    const mySelectedZone = myAction ? myAction.zone : null;

    let lastResolvedKick = null;
    if (kicks.length > 0) {
      const lastK = kicks[kicks.length - 1];
      lastResolvedKick = {
        kickNumber: lastK.kick_number,
        shooterId: lastK.shooter_id,
        goalkeeperId: lastK.goalkeeper_id,
        shotZone: lastK.shot_zone,
        diveZone: lastK.dive_zone,
        result: lastK.result,
        isGoal: lastK.result === 'GOAL',
        isSave: lastK.result === 'SAVE',
        isSuddenDeath: Boolean(lastK.is_sudden_death),
        suddenDeathRound: lastK.sudden_death_round
      };
    }

    const formattedPlayers = {
      player1: {
        id: match.player1_id,
        name: match.player1_name,
        avatar: match.player1_avatar,
        goals: match.player1_goals,
        saves: match.player1_saves,
        role: match.player1_id === roles.shooterId ? 'shooter' : 'goalkeeper',
        isShooter: match.player1_id === roles.shooterId
      },
      player2: {
        id: match.player2_id,
        name: match.player2_name,
        avatar: match.player2_avatar,
        goals: match.player2_goals,
        saves: match.player2_saves,
        role: match.player2_id === roles.shooterId ? 'shooter' : 'goalkeeper',
        isShooter: match.player2_id === roles.shooterId
      }
    };

    return {
      matchId: match.id,
      roomId: match.couple_room_id,
      status: match.status,
      currentKickNumber: match.current_kick_number,
      kickStartedAt: kicks.at(-1)?.created_at ?? match.created_at,
      serverTime: Date.now(),
      regulationKicksPerPlayer: match.regulation_kicks_per_player,
      isSuddenDeath: Boolean(match.is_sudden_death),
      suddenDeathRound: match.sudden_death_round,
      winnerId: match.winner_id,
      stateVersion: match.state_version,
      firstShooterId: match.first_shooter_id,
      currentShooterId: roles.shooterId,
      currentGoalkeeperId: roles.goalkeeperId,
      players: formattedPlayers,
      myRole,
      opponentRole,
      myChoiceLocked,
      opponentChoiceLocked,
      mySelectedZone,
      opponentSelectedZone: null,
      bothChoicesLocked: myChoiceLocked && opponentChoiceLocked,
      lastResolvedKick,
      completedKicks: kicks.map(k => ({
        kickNumber: k.kick_number,
        shooterId: k.shooter_id,
        goalkeeperId: k.goalkeeper_id,
        shotZone: k.shot_zone,
        diveZone: k.dive_zone,
        result: k.result,
        isGoal: k.result === 'GOAL',
        isSave: k.result === 'SAVE',
        isSuddenDeath: Boolean(k.is_sudden_death)
      })),
      recentMessages: messages.map(msg => ({
        id: msg.id,
        senderId: msg.sender_id,
        senderName: msg.sender_name,
        message: msg.message,
        createdAt: msg.created_at
      })),
      isSoloPractice: match.player2_id === 'bot_partner',
      completedAt: match.completed_at,
      createdAt: match.created_at,
      updatedAt: match.updated_at
    };
  }

  commitPenaltyChoice(matchId, participantId, role, zone, clientCommandId = null, expectedVersion = null) {
    this.assertGameMembership('penalty_matches', matchId, participantId);
    if (clientCommandId) {
      const existing = this.db.prepare(`
        SELECT * FROM penalty_actions
        WHERE match_id = ? AND client_command_id = ?
      `).get(matchId, clientCommandId);
      if (existing) {
        if (existing.player_id !== participantId || existing.zone !== zone || (role && existing.role !== role)) {
          throw Object.assign(new Error('Command ID belongs to a different choice'), { statusCode: 409, code: 'COMMAND_CONFLICT' });
        }
        return this.getPenaltySnapshot(matchId, participantId);
      }
    }

    const match = this.db.prepare(`SELECT * FROM penalty_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Penalty match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    if (match.status !== 'active') {
      const err = new Error('Match is not active');
      err.statusCode = 400;
      err.code = 'MATCH_NOT_ACTIVE';
      throw err;
    }

    if (expectedVersion !== null && expectedVersion !== undefined && expectedVersion !== match.state_version) {
      const err = new Error(`State version mismatch. Expected ${expectedVersion}, got ${match.state_version}`);
      err.statusCode = 409;
      err.code = 'STALE_VERSION';
      throw err;
    }

    if (!isValidZone(zone)) {
      const err = new Error(`Invalid zone: ${zone}`);
      err.statusCode = 400;
      err.code = 'INVALID_ZONE';
      throw err;
    }

    if (match.player1_id !== participantId && match.player2_id !== participantId) {
      const err = new Error('Not a participant in this match');
      err.statusCode = 403;
      err.code = 'NOT_ROOM_MEMBER';
      throw err;
    }

    const currentKickNumber = match.current_kick_number;
    if (this.db.prepare('SELECT 1 FROM penalty_actions WHERE match_id=? AND kick_number=? AND player_id=?').get(matchId, currentKickNumber, participantId)) {
      throw Object.assign(new Error('Your choice is already locked'), { statusCode: 409, code: 'CHOICE_LOCKED' });
    }
    const roles = getKickRoles(currentKickNumber, match.player1_id, match.player2_id, match.first_shooter_id);
    const expectedRole = (participantId === roles.shooterId) ? 'shooter' : 'goalkeeper';

    if (role && role !== expectedRole) {
      const err = new Error(`Role mismatch. You are currently the ${expectedRole}`);
      err.statusCode = 400;
      err.code = 'ROLE_MISMATCH';
      throw err;
    }

    const actualRole = expectedRole;
    const now = Date.now();
    const actionId = 'act_' + crypto.randomUUID();
    const cmdId = clientCommandId || ('cmd_' + crypto.randomUUID());

    this.db.exec('BEGIN IMMEDIATE;');
    try {

      this.db.prepare(`
        INSERT OR REPLACE INTO penalty_actions (
          id, match_id, kick_number, player_id, role, zone, client_command_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(actionId, matchId, currentKickNumber, participantId, actualRole, zone, cmdId, now);

      const isSoloBot = match.player2_id === 'bot_partner';
      if (isSoloBot) {
        const botRole = (actualRole === 'shooter') ? 'goalkeeper' : 'shooter';
        const pastKicks = this.db.prepare(`
          SELECT shot_zone as shotZone, dive_zone as diveZone FROM penalty_kicks
          WHERE match_id = ?
        `).all(matchId);

        const botZone = calculateAiChoice(botRole, pastKicks);
        const botActionId = 'act_bot_' + crypto.randomUUID();
        this.db.prepare(`
          INSERT OR REPLACE INTO penalty_actions (
            id, match_id, kick_number, player_id, role, zone, client_command_id, created_at
          ) VALUES (?, ?, ?, 'bot_partner', ?, ?, ?, ?)
        `).run(botActionId, matchId, currentKickNumber, botRole, botZone, 'cmd_bot_' + currentKickNumber, now);
      }

      const actions = this.db.prepare(`
        SELECT * FROM penalty_actions
        WHERE match_id = ? AND kick_number = ?
      `).all(matchId, currentKickNumber);

      const shooterAction = actions.find(a => a.role === 'shooter');
      const keeperAction = actions.find(a => a.role === 'goalkeeper');

      if (shooterAction && keeperAction) {

        const resolution = resolveKickOutcome(shooterAction.zone, keeperAction.zone);
        const kickId = 'kick_' + crypto.randomUUID();
        const nextVersion = match.state_version + 1;

        this.db.prepare(`
          INSERT INTO penalty_kicks (
            id, match_id, kick_number, shooter_id, goalkeeper_id,
            shot_zone, dive_zone, result, is_sudden_death, sudden_death_round,
            state_version_after, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          kickId, matchId, currentKickNumber,
          roles.shooterId, roles.goalkeeperId,
          shooterAction.zone, keeperAction.zone,
          resolution.result,
          match.is_sudden_death, match.sudden_death_round,
          nextVersion, now
        );

        const allKicks = this.db.prepare(`
          SELECT * FROM penalty_kicks WHERE match_id = ? ORDER BY kick_number ASC
        `).all(matchId);

        const evalResult = evaluateMatchProgress({
          kicks: allKicks.map(k => ({ ...k, shooterId: k.shooter_id, goalkeeperId: k.goalkeeper_id })),
          player1Id: match.player1_id,
          player2Id: match.player2_id,
          firstShooterId: match.first_shooter_id,
          regulationKicksPerPlayer: match.regulation_kicks_per_player
        });

        const completedAt = (evalResult.status === 'finished') ? now : null;

        this.db.prepare(`
          UPDATE penalty_matches
          SET current_kick_number = ?,
              player1_goals = ?,
              player2_goals = ?,
              player1_saves = ?,
              player2_saves = ?,
              status = ?,
              is_sudden_death = ?,
              sudden_death_round = ?,
              winner_id = ?,
              last_resolved_kick_id = ?,
              state_version = ?,
              updated_at = ?,
              completed_at = ?
          WHERE id = ?
        `).run(
          evalResult.nextKickNumber,
          evalResult.player1Goals,
          evalResult.player2Goals,
          evalResult.player1Saves,
          evalResult.player2Saves,
          evalResult.status,
          evalResult.isSuddenDeath ? 1 : 0,
          evalResult.suddenDeathRound,
          evalResult.winnerId,
          kickId,
          nextVersion,
          now,
          completedAt,
          matchId
        );
      } else {

        this.db.prepare(`
          UPDATE penalty_matches
          SET state_version = state_version + 1, updated_at = ?
          WHERE id = ?
        `).run(now, matchId);
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getPenaltySnapshot(matchId, participantId);
  }

  resignPenaltyMatch(matchId, participantId, clientCommandId = null, expectedVersion = null) {
    this.assertGameMembership('penalty_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM penalty_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Penalty match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    if (match.status !== 'active') {
      const err = new Error('Match is not active');
      err.statusCode = 400;
      err.code = 'MATCH_NOT_ACTIVE';
      throw err;
    }

    if (match.player1_id !== participantId && match.player2_id !== participantId) {
      const err = new Error('Not a participant in this match');
      err.statusCode = 403;
      err.code = 'NOT_ROOM_MEMBER';
      throw err;
    }

    const opponentId = match.player1_id === participantId ? match.player2_id : match.player1_id;
    const now = Date.now();
    const nextVersion = match.state_version + 1;

    this.db.prepare(`
      UPDATE penalty_matches
      SET status = 'finished',
          winner_id = ?,
          state_version = ?,
          completed_at = ?,
          updated_at = ?
      WHERE id = ?
    `).run(opponentId, nextVersion, now, now, matchId);

    return this.getPenaltySnapshot(matchId, participantId);
  }

  rematchPenaltyMatch(matchId, participantId, clientCommandId = null) {
    this.assertGameMembership('penalty_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM penalty_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Penalty match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    const nextFirstShooterId = match.first_shooter_id === match.player1_id ? match.player2_id : match.player1_id;

    return this.getOrCreatePenaltyMatch(match.couple_room_id, participantId, {
      forceNew: true,
      firstShooterId: nextFirstShooterId
    });
  }

  sendPenaltyChat(matchId, participantId, message, clientMessageId = null) {
    this.assertGameMembership('penalty_matches', matchId, participantId);
    message = this.validateGameMessage(message, 200);
    if (clientMessageId !== null) return this.onceGameChat('penalty_matches', matchId, participantId, clientMessageId, message, () => this.sendPenaltyChat(matchId, participantId, message));
    const match = this.db.prepare(`SELECT * FROM penalty_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Penalty match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }
    this.assertRoomMembership(match.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Partner';

    const now = Date.now();
    const msgId = 'penmsg_' + crypto.randomUUID();
    const cleanMsg = (message || '').trim().slice(0, 200);

    this.db.prepare(`
      INSERT INTO penalty_messages (id, match_id, sender_id, sender_name, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, matchId, participantId, senderName, cleanMsg, now);

    return {
      id: msgId,
      matchId,
      senderId: participantId,
      senderName,
      message: cleanMsg,
      createdAt: now
    };
  }

  getOrCreateBasketballMatch(coupleRoomId, participantId, options = {}) {
    const room = this.db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(coupleRoomId);
    if (!room) {
      const err = new Error('Room not found');
      err.statusCode = 404;
      err.code = 'ROOM_NOT_FOUND';
      throw err;
    }

    const participants = this.db.prepare(`SELECT * FROM participants WHERE room_id = ? ORDER BY joined_at ASC`).all(coupleRoomId);
    const me = participants.find(p => p.id === participantId);
    if (!me) {
      const err = new Error('Participant not in room');
      err.statusCode = 403;
      err.code = 'NOT_ROOM_MEMBER';
      throw err;
    }

    if (!options.forceNew) {
      const existing = this.db.prepare(`
        SELECT id FROM basketball_matches
        WHERE couple_room_id = ? AND status = 'active'
        ORDER BY updated_at DESC LIMIT 1
      `).get(coupleRoomId);

      if (existing) {

        const currentMatch = this.db.prepare(`SELECT * FROM basketball_matches WHERE id = ?`).get(existing.id);
        if (currentMatch && (!currentMatch.player2_id || currentMatch.player2_id === 'bot_sweet_swish') && participantId !== currentMatch.player1_id) {
          this.db.prepare(`
            UPDATE basketball_matches
            SET player2_id = ?, player2_name = ?, player2_avatar = ?, updated_at = ?
            WHERE id = ?
          `).run(me.id, me.display_name || 'Partner', me.avatar || null, Date.now(), existing.id);
        }
        return this.getBasketballSnapshot(existing.id, participantId);
      }
    }

    const p1 = participants[0] || me;
    const p2 = participants[1] || (participants.length > 1 ? participants[1] : null);

    const player1Id = p1.id;
    const player1Name = p1.display_name || 'Player 1';
    const player1Avatar = p1.avatar || null;

    const isSolo = options.isSolo || (!p2 && me.id === player1Id);
    const player2Id = isSolo ? 'bot_sweet_swish' : (p2 ? p2.id : (me.id === player1Id ? 'bot_sweet_swish' : me.id));
    const player2Name = isSolo ? 'Sweet Swish' : (p2 ? (p2.display_name || 'Partner') : (me.id === player1Id ? 'Sweet Swish' : me.display_name));
    const player2Avatar = p2 ? p2.avatar : null;

    const matchId = 'bball_' + crypto.randomUUID();
    const now = Date.now();
    const firstShooterId = options.firstShooterId || player1Id;
    const turnDeadlineAt = now + (BASKETBALL_RULES.TURN_TIMEOUT_SECONDS * 1000);

    this.db.prepare(`
      INSERT INTO basketball_matches (
        id, couple_room_id, player1_id, player1_name, player1_avatar,
        player2_id, player2_name, player2_avatar, first_shooter_id,
        current_shot_number, shots_per_player,
        player1_score, player2_score, player1_shots, player2_shots,
        status, phase, is_sudden_death, sudden_death_round,
        turn_deadline_at, state_version,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        1, 10,
        0, 0, 0, 0,
        'active', 'AIMING', 0, 0,
        ?, 1,
        ?, ?
      )
    `).run(
      matchId, coupleRoomId, player1Id, player1Name, player1Avatar,
      player2Id, player2Name, player2Avatar, firstShooterId,
      turnDeadlineAt, now, now
    );

    return this.getBasketballSnapshot(matchId, participantId);
  }

  getBasketballSnapshot(matchId, participantId) {
    const match = this.db.prepare(`SELECT * FROM basketball_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Basketball match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }
    this.assertRoomMembership(match.couple_room_id, participantId);

    const shots = this.db.prepare(`SELECT * FROM basketball_shots WHERE match_id = ? ORDER BY shot_number ASC`).all(matchId);
    const messages = this.db.prepare(`SELECT * FROM basketball_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT 15`).all(matchId);

    const activeShooterId = getActiveShooter(match.current_shot_number, match.player1_id, match.player2_id, match.first_shooter_id);
    const isMyTurn = (activeShooterId === participantId) && (match.status === 'active');

    const calcStats = (playerId) => {
      const playerShots = shots.filter(s => s.player_id === playerId);
      let streak = 0;
      let maxStreak = 0;
      let madeCount = 0;
      for (const s of playerShots) {
        if (s.points_awarded > 0) {
          streak++;
          madeCount++;
          if (streak > maxStreak) maxStreak = streak;
        } else {
          streak = 0;
        }
      }
      const accuracy = playerShots.length > 0 ? Math.round((madeCount / playerShots.length) * 100) : 0;
      return { madeCount, accuracy, maxStreak, currentStreak: streak };
    };

    const p1Stats = calcStats(match.player1_id);
    const p2Stats = calcStats(match.player2_id);

    let lastResolvedShot = null;
    if (shots.length > 0) {
      const lastS = shots[shots.length - 1];
      const details = OUTCOME_DETAILS[lastS.outcome] || OUTCOME_DETAILS.MADE;
      lastResolvedShot = {
        shotNumber: lastS.shot_number,
        playerId: lastS.player_id,
        playerShotNumber: lastS.player_shot_number,
        phase: lastS.phase,
        normalizedAim: lastS.normalized_aim,
        normalizedRelease: lastS.normalized_release,
        outcome: lastS.outcome,
        pointsAwarded: lastS.points_awarded,
        details,
        createdAt: lastS.created_at
      };
    }

    const formattedPlayers = {
      player1: {
        id: match.player1_id,
        name: match.player1_name,
        avatar: match.player1_avatar,
        score: match.player1_score,
        shotsTaken: match.player1_shots,
        maxShots: match.shots_per_player,
        accuracy: p1Stats.accuracy,
        bestStreak: p1Stats.maxStreak,
        currentStreak: p1Stats.currentStreak,
        isCurrentShooter: activeShooterId === match.player1_id
      },
      player2: {
        id: match.player2_id,
        name: match.player2_name,
        avatar: match.player2_avatar,
        score: match.player2_score,
        shotsTaken: match.player2_shots,
        maxShots: match.shots_per_player,
        accuracy: p2Stats.accuracy,
        bestStreak: p2Stats.maxStreak,
        currentStreak: p2Stats.currentStreak,
        isCurrentShooter: activeShooterId === match.player2_id
      }
    };

    return {
      matchId: match.id,
      roomId: match.couple_room_id,
      status: match.status,
      phase: match.phase,
      currentShotNumber: match.current_shot_number,
      shotsPerPlayer: match.shots_per_player,
      firstShooterId: match.first_shooter_id,
      activeShooterId,
      isMyTurn,
      players: formattedPlayers,
      isSuddenDeath: Boolean(match.is_sudden_death),
      suddenDeathRound: match.sudden_death_round,
      winnerId: match.winner_id,
      result: match.result,
      turnDeadlineAt: match.turn_deadline_at,
      stateVersion: match.state_version,
      lastResolvedShot,
      completedShots: shots.map(s => ({
        id: s.id,
        shotNumber: s.shot_number,
        playerId: s.player_id,
        playerShotNumber: s.player_shot_number,
        phase: s.phase,
        normalizedAim: s.normalized_aim,
        normalizedRelease: s.normalized_release,
        outcome: s.outcome,
        pointsAwarded: s.points_awarded,
        createdAt: s.created_at
      })),
      recentMessages: messages.map(msg => ({
        id: msg.id,
        senderId: msg.sender_id,
        senderName: msg.sender_name,
        message: msg.message,
        createdAt: msg.created_at
      })),
      isSoloPractice: match.player2_id === 'bot_sweet_swish',
      completedAt: match.completed_at,
      createdAt: match.created_at,
      updatedAt: match.updated_at
    };
  }

  submitBasketballShot(matchId, participantId, normalizedAim, normalizedRelease, idempotencyKey = null, expectedVersion = null) {
    this.assertGameMembership('basketball_matches', matchId, participantId);
    if (idempotencyKey) {
      const existing = this.db.prepare(`
        SELECT * FROM basketball_actions
        WHERE match_id = ? AND client_command_id = ?
      `).get(matchId, idempotencyKey);
      if (existing) {
        return this.getBasketballSnapshot(matchId, participantId);
      }
    }

    const match = this.db.prepare(`SELECT * FROM basketball_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Basketball match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    if (match.status !== 'active') {
      const err = new Error('Match is not active');
      err.statusCode = 400;
      err.code = 'MATCH_NOT_ACTIVE';
      throw err;
    }

    if (expectedVersion !== null && expectedVersion !== undefined && expectedVersion !== match.state_version) {
      const err = new Error(`State version mismatch. Expected ${expectedVersion}, got ${match.state_version}`);
      err.statusCode = 409;
      err.code = 'STALE_VERSION';
      throw err;
    }

    if (match.player1_id !== participantId && match.player2_id !== participantId) {
      const err = new Error('Not a participant in this match');
      err.statusCode = 403;
      err.code = 'NOT_ROOM_MEMBER';
      throw err;
    }

    const currentShotNumber = match.current_shot_number;
    const activeShooterId = getActiveShooter(currentShotNumber, match.player1_id, match.player2_id, match.first_shooter_id);

    if (participantId !== activeShooterId) {
      const err = new Error('Not your turn to shoot');
      err.statusCode = 403;
      err.code = 'NOT_YOUR_TURN';
      throw err;
    }

    const shotOutcome = resolveShotOutcome(normalizedAim, normalizedRelease);
    const now = Date.now();
    const isPlayer1 = participantId === match.player1_id;
    const playerShotNumber = (isPlayer1 ? match.player1_shots : match.player2_shots) + 1;
    const shotId = 'bshot_' + crypto.randomUUID();
    const currentPhase = match.is_sudden_death ? 'SUDDEN_DEATH' : 'REGULATION';

    this.db.prepare(`
      INSERT INTO basketball_shots (
        id, match_id, shot_number, player_id, player_shot_number,
        phase, normalized_aim, normalized_release, outcome,
        points_awarded, idempotency_key, state_version_after, created_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?
      )
    `).run(
      shotId, matchId, currentShotNumber, participantId, playerShotNumber,
      currentPhase, shotOutcome.aim, shotOutcome.release, shotOutcome.outcome,
      shotOutcome.points, idempotencyKey, match.state_version + 1, now
    );

    if (idempotencyKey) {
      const actionId = 'bact_' + crypto.randomUUID();
      this.db.prepare(`
        INSERT INTO basketball_actions (id, match_id, client_command_id, player_id, shot_number, action_type, created_at)
        VALUES (?, ?, ?, ?, ?, 'SUBMIT_SHOT', ?)
      `).run(actionId, matchId, idempotencyKey, participantId, currentShotNumber, now);
    }

    const newP1Score = isPlayer1 ? match.player1_score + shotOutcome.points : match.player1_score;
    const newP2Score = !isPlayer1 ? match.player2_score + shotOutcome.points : match.player2_score;
    const newP1Shots = isPlayer1 ? match.player1_shots + 1 : match.player1_shots;
    const newP2Shots = !isPlayer1 ? match.player2_shots + 1 : match.player2_shots;

    const progress = evaluateBasketballProgress({
      playerAScore: newP1Score,
      playerBScore: newP2Score,
      playerAShots: newP1Shots,
      playerBShots: newP2Shots,
      totalShotsPerPlayer: match.shots_per_player,
      suddenDeathPairsUsed: match.sudden_death_round,
      playerAId: match.player1_id,
      playerBId: match.player2_id
    });

    const newVersion = match.state_version + 1;

    if (progress.isComplete) {
      this.db.prepare(`
        UPDATE basketball_matches
        SET player1_score = ?, player2_score = ?,
            player1_shots = ?, player2_shots = ?,
            status = 'finished', phase = 'COMPLETED',
            winner_id = ?, result = ?,
            last_resolved_shot_id = ?,
            completed_at = ?, updated_at = ?,
            state_version = ?
        WHERE id = ?
      `).run(
        newP1Score, newP2Score,
        newP1Shots, newP2Shots,
        progress.winnerId, progress.result,
        shotId,
        now, now,
        newVersion,
        matchId
      );
    } else {
      const nextDeadline = now + (BASKETBALL_RULES.TURN_TIMEOUT_SECONDS * 1000);
      const nextPhase = progress.isSuddenDeath ? 'SUDDEN_DEATH' : 'AIMING';
      const isSuddenDeathInt = progress.isSuddenDeath ? 1 : 0;
      const sdPair = progress.suddenDeathPair || match.sudden_death_round;

      this.db.prepare(`
        UPDATE basketball_matches
        SET current_shot_number = current_shot_number + 1,
            player1_score = ?, player2_score = ?,
            player1_shots = ?, player2_shots = ?,
            phase = ?, is_sudden_death = ?, sudden_death_round = ?,
            turn_deadline_at = ?,
            last_resolved_shot_id = ?,
            updated_at = ?,
            state_version = ?
        WHERE id = ?
      `).run(
        newP1Score, newP2Score,
        newP1Shots, newP2Shots,
        nextPhase, isSuddenDeathInt, sdPair,
        nextDeadline,
        shotId,
        now,
        newVersion,
        matchId
      );

      if (match.player2_id === 'bot_sweet_swish') {
        const nextShotNum = currentShotNumber + 1;
        const nextShooter = getActiveShooter(nextShotNum, match.player1_id, match.player2_id, match.first_shooter_id);
        if (nextShooter === 'bot_sweet_swish') {
          const botShot = calculateAiShot('normal');
          const botShotId = 'bshot_' + crypto.randomUUID();
          const botP2Shots = newP2Shots + 1;
          const botP2Score = newP2Score + botShot.points;
          const botVersion = newVersion + 1;

          this.db.prepare(`
            INSERT INTO basketball_shots (
              id, match_id, shot_number, player_id, player_shot_number,
              phase, normalized_aim, normalized_release, outcome,
              points_awarded, idempotency_key, state_version_after, created_at
            ) VALUES (
              ?, ?, ?, ?, ?,
              ?, ?, ?, ?,
              ?, ?, ?, ?
            )
          `).run(
            botShotId, matchId, nextShotNum, 'bot_sweet_swish', botP2Shots,
            nextPhase, botShot.aim, botShot.release, botShot.outcome,
            botShot.points, null, botVersion, now + 100
          );

          const botProgress = evaluateBasketballProgress({
            playerAScore: newP1Score,
            playerBScore: botP2Score,
            playerAShots: newP1Shots,
            playerBShots: botP2Shots,
            totalShotsPerPlayer: match.shots_per_player,
            suddenDeathPairsUsed: sdPair,
            playerAId: match.player1_id,
            playerBId: 'bot_sweet_swish'
          });

          if (botProgress.isComplete) {
            this.db.prepare(`
              UPDATE basketball_matches
              SET player2_score = ?, player2_shots = ?,
                  status = 'finished', phase = 'COMPLETED',
                  winner_id = ?, result = ?,
                  last_resolved_shot_id = ?,
                  completed_at = ?, updated_at = ?,
                  state_version = ?
              WHERE id = ?
            `).run(
              botP2Score, botP2Shots,
              botProgress.winnerId, botProgress.result,
              botShotId,
              now + 100, now + 100,
              botVersion,
              matchId
            );
          } else {
            this.db.prepare(`
              UPDATE basketball_matches
              SET current_shot_number = current_shot_number + 1,
                  player2_score = ?, player2_shots = ?,
                  phase = ?, is_sudden_death = ?, sudden_death_round = ?,
                  turn_deadline_at = ?,
                  last_resolved_shot_id = ?,
                  updated_at = ?,
                  state_version = ?
              WHERE id = ?
            `).run(
              botP2Score, botP2Shots,
              botProgress.isSuddenDeath ? 'SUDDEN_DEATH' : 'AIMING',
              botProgress.isSuddenDeath ? 1 : 0,
              botProgress.suddenDeathPair || sdPair,
              now + (BASKETBALL_RULES.TURN_TIMEOUT_SECONDS * 1000),
              botShotId,
              now + 100,
              botVersion,
              matchId
            );
          }
        }
      }
    }

    return this.getBasketballSnapshot(matchId, participantId);
  }

  timeoutBasketballTurn(matchId) {
    const match = this.db.prepare(`SELECT * FROM basketball_matches WHERE id = ?`).get(matchId);
    if (!match || match.status !== 'active') return null;

    const currentShotNumber = match.current_shot_number;
    const activeShooterId = getActiveShooter(currentShotNumber, match.player1_id, match.player2_id, match.first_shooter_id);
    const now = Date.now();
    const isPlayer1 = activeShooterId === match.player1_id;
    const playerShotNumber = (isPlayer1 ? match.player1_shots : match.player2_shots) + 1;
    const shotId = 'bshot_to_' + crypto.randomUUID();
    const currentPhase = match.is_sudden_death ? 'SUDDEN_DEATH' : 'REGULATION';

    this.db.prepare(`
      INSERT INTO basketball_shots (
        id, match_id, shot_number, player_id, player_shot_number,
        phase, normalized_aim, normalized_release, outcome,
        points_awarded, idempotency_key, state_version_after, created_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, 0, 0, 'TIMEOUT_MISS',
        0, null, ?, ?
      )
    `).run(
      shotId, matchId, currentShotNumber, activeShooterId, playerShotNumber,
      currentPhase, match.state_version + 1, now
    );

    const newP1Shots = isPlayer1 ? match.player1_shots + 1 : match.player1_shots;
    const newP2Shots = !isPlayer1 ? match.player2_shots + 1 : match.player2_shots;

    const progress = evaluateBasketballProgress({
      playerAScore: match.player1_score,
      playerBScore: match.player2_score,
      playerAShots: newP1Shots,
      playerBShots: newP2Shots,
      totalShotsPerPlayer: match.shots_per_player,
      suddenDeathPairsUsed: match.sudden_death_round,
      playerAId: match.player1_id,
      playerBId: match.player2_id
    });

    const newVersion = match.state_version + 1;

    if (progress.isComplete) {
      this.db.prepare(`
        UPDATE basketball_matches
        SET player1_shots = ?, player2_shots = ?,
            status = 'finished', phase = 'COMPLETED',
            winner_id = ?, result = ?,
            last_resolved_shot_id = ?,
            completed_at = ?, updated_at = ?,
            state_version = ?
        WHERE id = ?
      `).run(
        newP1Shots, newP2Shots,
        progress.winnerId, progress.result,
        shotId, now, now, newVersion, matchId
      );
    } else {
      this.db.prepare(`
        UPDATE basketball_matches
        SET current_shot_number = current_shot_number + 1,
            player1_shots = ?, player2_shots = ?,
            phase = ?, is_sudden_death = ?, sudden_death_round = ?,
            turn_deadline_at = ?,
            last_resolved_shot_id = ?,
            updated_at = ?,
            state_version = ?
        WHERE id = ?
      `).run(
        newP1Shots, newP2Shots,
        progress.isSuddenDeath ? 'SUDDEN_DEATH' : 'AIMING',
        progress.isSuddenDeath ? 1 : 0,
        progress.suddenDeathPair || match.sudden_death_round,
        now + (BASKETBALL_RULES.TURN_TIMEOUT_SECONDS * 1000),
        shotId, now, newVersion, matchId
      );
    }

    return this.getBasketballSnapshot(matchId, activeShooterId);
  }

  resignBasketballMatch(matchId, participantId) {
    this.assertGameMembership('basketball_matches', matchId, participantId);
    const match = this.db.prepare(`SELECT * FROM basketball_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Basketball match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    if (match.status !== 'active') {
      const err = new Error('Match is not active');
      err.statusCode = 400;
      err.code = 'MATCH_NOT_ACTIVE';
      throw err;
    }

    const winnerId = (participantId === match.player1_id) ? match.player2_id : match.player1_id;
    const result = (winnerId === match.player1_id) ? 'PLAYER_A_WIN' : 'PLAYER_B_WIN';
    const now = Date.now();

    this.db.prepare(`
      UPDATE basketball_matches
      SET status = 'finished', phase = 'COMPLETED',
          winner_id = ?, result = ?,
          completed_at = ?, updated_at = ?,
          state_version = state_version + 1
      WHERE id = ?
    `).run(winnerId, result, now, now, matchId);

    return this.getBasketballSnapshot(matchId, participantId);
  }

  rematchBasketballMatch(matchId, participantId) {
    this.assertGameMembership('basketball_matches', matchId, participantId);
    const prevMatch = this.db.prepare(`SELECT * FROM basketball_matches WHERE id = ?`).get(matchId);
    if (!prevMatch) {
      const err = new Error('Previous match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }

    const nextFirstShooterId = (prevMatch.first_shooter_id === prevMatch.player1_id)
      ? prevMatch.player2_id
      : prevMatch.player1_id;

    return this.getOrCreateBasketballMatch(prevMatch.couple_room_id, participantId, {
      forceNew: true,
      firstShooterId: nextFirstShooterId,
      isSolo: prevMatch.player2_id === 'bot_sweet_swish'
    });
  }

  sendBasketballChat(matchId, participantId, message, clientMessageId = null) {
    this.assertGameMembership('basketball_matches', matchId, participantId);
    message = this.validateGameMessage(message, 200);
    if (clientMessageId !== null) return this.onceGameChat('basketball_matches', matchId, participantId, clientMessageId, message, () => this.sendBasketballChat(matchId, participantId, message));
    const match = this.db.prepare(`SELECT * FROM basketball_matches WHERE id = ?`).get(matchId);
    if (!match) {
      const err = new Error('Basketball match not found');
      err.statusCode = 404;
      err.code = 'MATCH_NOT_FOUND';
      throw err;
    }
    this.assertRoomMembership(match.couple_room_id, participantId);

    const participant = this.db.prepare(`SELECT display_name FROM participants WHERE id = ?`).get(participantId);
    const senderName = participant ? participant.display_name : 'Partner';

    const now = Date.now();
    const msgId = 'bballmsg_' + crypto.randomUUID();
    const cleanMsg = (message || '').trim().slice(0, 200);

    this.db.prepare(`
      INSERT INTO basketball_messages (id, match_id, sender_id, sender_name, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, matchId, participantId, senderName, cleanMsg, now);

    return {
      id: msgId,
      matchId,
      senderId: participantId,
      senderName,
      message: cleanMsg,
      createdAt: now
    };
  }

  close() {
    this.db.close();
  }
}
export const KulfiDatabase = RasmalaiDatabase;
