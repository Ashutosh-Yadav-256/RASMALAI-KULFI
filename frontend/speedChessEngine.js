import { Chess } from './speedChessRules.js';

export const CHESS_PRESETS = {
  cozy_blitz: {
    id: 'cozy_blitz',
    name: 'Cozy Blitz',
    timeMs: 3 * 60 * 1000,
    incMs: 2000,
    desc: '3 min + 2s increment (Recommended)'
  },
  rapid_date: {
    id: 'rapid_date',
    name: 'Rapid Date',
    timeMs: 5 * 60 * 1000,
    incMs: 0,
    desc: '5 min relaxed date'
  },
  heartbeat_blitz: {
    id: 'heartbeat_blitz',
    name: 'Heartbeat Blitz',
    timeMs: 3 * 60 * 1000,
    incMs: 0,
    desc: '3 min fast duel'
  },
  quick_duel: {
    id: 'quick_duel',
    name: 'Quick Duel',
    timeMs: 1 * 60 * 1000,
    incMs: 0,
    desc: '1 min intense showdown'
  }
};

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function isValidSquare(sq) {
  return typeof sq === 'string' && /^[a-h][1-8]$/.test(sq);
}

export function isValidPromotion(promo) {
  return promo === null || promo === undefined || ['q', 'r', 'b', 'n'].includes(promo.toLowerCase());
}

export function createChessInstance(fen = STARTING_FEN) {
  return new Chess(fen);
}

export function applyChessMove(fen, from, to, promotion = null) {
  if (!isValidSquare(from) || !isValidSquare(to)) {
    return { ok: false, error: 'INVALID_SQUARES', message: 'Move coordinates must be valid board squares (e.g. e2, e4).' };
  }
  if (!isValidPromotion(promotion)) {
    return { ok: false, error: 'INVALID_PROMOTION', message: 'Promotion must be one of q, r, b, n.' };
  }

  let chess;
  try {
    chess = new Chess(fen);
  } catch (err) {
    return { ok: false, error: 'INVALID_FEN', message: 'Invalid board position.' };
  }

  const piece = chess.get(from);
  if (!piece) {
    return { ok: false, error: 'NO_PIECE', message: `No piece on square ${from}.` };
  }

  let promo = promotion ? promotion.toLowerCase() : undefined;
  if (piece.type === 'p') {
    const targetRank = to[1];
    if ((piece.color === 'w' && targetRank === '8') || (piece.color === 'b' && targetRank === '1')) {
      if (!promo) promo = 'q';
    }
  }

  let moveResult = null;
  try {
    moveResult = chess.move({
      from,
      to,
      promotion: promo
    });
  } catch (err) {
    return { ok: false, error: 'ILLEGAL_MOVE', message: err.message || 'Illegal chess move.' };
  }

  if (!moveResult) {
    return { ok: false, error: 'ILLEGAL_MOVE', message: 'Move is illegal for current board position.' };
  }

  const inCheck = chess.inCheck();
  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isThreefold = chess.isThreefoldRepetition();
  const isInsufficient = chess.isInsufficientMaterial();
  const isDraw = chess.isDraw();

  let drawReason = null;
  if (isStalemate) drawReason = 'stalemate';
  else if (isThreefold) drawReason = 'threefold_repetition';
  else if (isInsufficient) drawReason = 'insufficient_material';
  else if (isDraw) drawReason = 'fifty_move_rule';

  const isGameOver = isCheckmate || isDraw;

  return {
    ok: true,
    move: moveResult,
    san: moveResult.san,
    fenAfter: chess.fen(),
    inCheck,
    isCheckmate,
    isStalemate,
    isThreefold,
    isInsufficient,
    isDraw,
    drawReason,
    isGameOver
  };
}

export function calculateClocks(match, nowMs = Date.now()) {
  let white = match.white_remaining_ms;
  let black = match.black_remaining_ms;
  let isTimedOut = false;
  let timedOutColor = null;

  if (match.status === 'active' && match.turn_started_at) {
    const elapsed = Math.max(0, nowMs - match.turn_started_at);
    if (match.active_color === 'w') {
      white = Math.max(0, white - elapsed);
      if (white <= 0) {
        isTimedOut = true;
        timedOutColor = 'w';
      }
    } else {
      black = Math.max(0, black - elapsed);
      if (black <= 0) {
        isTimedOut = true;
        timedOutColor = 'b';
      }
    }
  }

  return {
    whiteRemainingMs: white,
    blackRemainingMs: black,
    isTimedOut,
    timedOutColor
  };
}

export function getCapturedPieces(fen) {
  const START_PIECES = {
    w: { p: 8, n: 2, b: 2, r: 2, q: 1 },
    b: { p: 8, n: 2, b: 2, r: 2, q: 1 }
  };

  const currentPieces = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 }
  };

  const boardPart = fen.split(' ')[0];
  for (const char of boardPart) {
    if (['p', 'n', 'b', 'r', 'q'].includes(char.toLowerCase())) {
      const color = char === char.toUpperCase() ? 'w' : 'b';
      const type = char.toLowerCase();
      currentPieces[color][type] = (currentPieces[color][type] || 0) + 1;
    }
  }

  const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let whitePoints = 0;
  let blackPoints = 0;

  const capturedByWhite = [];
  for (const [type, count] of Object.entries(START_PIECES.b)) {
    const missing = Math.max(0, count - (currentPieces.b[type] || 0));
    for (let i = 0; i < missing; i++) {
      capturedByWhite.push(type);
      whitePoints += VALUES[type];
    }
  }

  const capturedByBlack = [];
  for (const [type, count] of Object.entries(START_PIECES.w)) {
    const missing = Math.max(0, count - (currentPieces.w[type] || 0));
    for (let i = 0; i < missing; i++) {
      capturedByBlack.push(type);
      blackPoints += VALUES[type];
    }
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whitePoints - blackPoints,
    blackAdvantage: blackPoints - whitePoints
  };
}
