export const BOARD_CONSTANTS = {
  TOTAL_TRACK_TILES: 52,
  HOME_STRETCH_LENGTH: 5,
  HOME_STEP: 56,
  SAFE_TILES: [0, 8, 13, 21, 26, 34, 39, 47],
  PLAYER_OFFSETS: {
    player1: 0,
    player2: 26
  }
};

export const TRACK_COORDINATES = [

  { gx: 1, gy: 6 },
  { gx: 2, gy: 6 },
  { gx: 3, gy: 6 },
  { gx: 4, gy: 6 },
  { gx: 5, gy: 6 },

  { gx: 6, gy: 5 },
  { gx: 6, gy: 4 },
  { gx: 6, gy: 3 },
  { gx: 6, gy: 2 },
  { gx: 6, gy: 1 },
  { gx: 6, gy: 0 },

  { gx: 7, gy: 0 },

  { gx: 8, gy: 0 },
  { gx: 8, gy: 1 },
  { gx: 8, gy: 2 },
  { gx: 8, gy: 3 },
  { gx: 8, gy: 4 },
  { gx: 8, gy: 5 },

  { gx: 9, gy: 6 },
  { gx: 10, gy: 6 },
  { gx: 11, gy: 6 },
  { gx: 12, gy: 6 },
  { gx: 13, gy: 6 },
  { gx: 14, gy: 6 },

  { gx: 14, gy: 7 },

  { gx: 14, gy: 8 },
  { gx: 13, gy: 8 },
  { gx: 12, gy: 8 },
  { gx: 11, gy: 8 },
  { gx: 10, gy: 8 },
  { gx: 9, gy: 8 },

  { gx: 8, gy: 9 },
  { gx: 8, gy: 10 },
  { gx: 8, gy: 11 },
  { gx: 8, gy: 12 },
  { gx: 8, gy: 13 },
  { gx: 8, gy: 14 },

  { gx: 7, gy: 14 },

  { gx: 6, gy: 14 },
  { gx: 6, gy: 13 },
  { gx: 6, gy: 12 },
  { gx: 6, gy: 11 },
  { gx: 6, gy: 10 },
  { gx: 6, gy: 9 },

  { gx: 5, gy: 8 },
  { gx: 4, gy: 8 },
  { gx: 3, gy: 8 },
  { gx: 2, gy: 8 },
  { gx: 1, gy: 8 },
  { gx: 0, gy: 8 },

  { gx: 0, gy: 7 },
  { gx: 0, gy: 6 }
];

export const HOME_STRETCH_COORDINATES = {
  player1: [
    { gx: 1, gy: 7 },
    { gx: 2, gy: 7 },
    { gx: 3, gy: 7 },
    { gx: 4, gy: 7 },
    { gx: 5, gy: 7 },
    { gx: 6.5, gy: 7 }
  ],
  player2: [
    { gx: 13, gy: 7 },
    { gx: 12, gy: 7 },
    { gx: 11, gy: 7 },
    { gx: 10, gy: 7 },
    { gx: 9, gy: 7 },
    { gx: 7.5, gy: 7 }
  ]
};

export const YARD_COORDINATES = {
  player1: {
    T1: { gx: 2, gy: 2 },
    T2: { gx: 3.5, gy: 3.5 }
  },
  player2: {
    T1: { gx: 12, gy: 12 },
    T2: { gx: 10.5, gy: 10.5 }
  }
};

export function getTokenCoordinates(playerKey, tokenState, progress, tokenId = 'T1') {
  if (tokenState === 'yard') {
    return YARD_COORDINATES[playerKey]?.[tokenId] || { gx: 2, gy: 2 };
  }
  if (tokenState === 'track') {
    const offset = BOARD_CONSTANTS.PLAYER_OFFSETS[playerKey] || 0;
    const globalTile = (offset + progress) % BOARD_CONSTANTS.TOTAL_TRACK_TILES;
    return TRACK_COORDINATES[globalTile] || { gx: 7, gy: 7 };
  }
  if (tokenState === 'home_stretch') {
    const idx = Math.min(Math.max(progress - 1, 0), 4);
    return HOME_STRETCH_COORDINATES[playerKey]?.[idx] || { gx: 7, gy: 7 };
  }
  if (tokenState === 'home') {
    return HOME_STRETCH_COORDINATES[playerKey]?.[5] || { gx: 7, gy: 7 };
  }
  return { gx: 7, gy: 7 };
}

export function getGlobalTrackTile(playerKey, progress) {
  const offset = BOARD_CONSTANTS.PLAYER_OFFSETS[playerKey] || 0;
  return (offset + progress) % BOARD_CONSTANTS.TOTAL_TRACK_TILES;
}

export function isSafeTile(tileIndex) {
  return BOARD_CONSTANTS.SAFE_TILES.includes(tileIndex);
}

export function getLegalMoves(matchState, playerKey, rollVal) {
  if (!matchState || !playerKey || rollVal < 1 || rollVal > 6) {
    return [];
  }

  const player = matchState.players[playerKey];
  const opponentKey = playerKey === 'player1' ? 'player2' : 'player1';
  const opponent = matchState.players[opponentKey];
  if (!player || !player.tokens) return [];

  const legalMoves = [];

  for (const tokenId of ['T1', 'T2']) {
    const token = player.tokens[tokenId];
    if (!token) continue;

    if (token.state === 'yard') {
      if (rollVal === 6) {

        const targetGlobalTile = getGlobalTrackTile(playerKey, 0);
        let isCapture = false;
        let capturedTokenId = null;

        if (!isSafeTile(targetGlobalTile) && opponent && opponent.tokens) {
          for (const oppTokenId of ['T1', 'T2']) {
            const oppToken = opponent.tokens[oppTokenId];
            if (oppToken.state === 'track') {
              const oppTile = getGlobalTrackTile(opponentKey, oppToken.progress);
              if (oppTile === targetGlobalTile) {
                isCapture = true;
                capturedTokenId = oppTokenId;
              }
            }
          }
        }

        legalMoves.push({
          tokenId,
          fromState: 'yard',
          fromProgress: -1,
          toState: 'track',
          toProgress: 0,
          targetGlobalTile,
          isCapture,
          capturedPlayerKey: isCapture ? opponentKey : null,
          capturedTokenId
        });
      }
      continue;
    }

    if (token.state === 'track') {
      const newProgress = token.progress + rollVal;

      if (newProgress <= 50) {

        const targetGlobalTile = getGlobalTrackTile(playerKey, newProgress);
        let isCapture = false;
        let capturedTokenId = null;

        if (!isSafeTile(targetGlobalTile) && opponent && opponent.tokens) {
          for (const oppTokenId of ['T1', 'T2']) {
            const oppToken = opponent.tokens[oppTokenId];
            if (oppToken.state === 'track') {
              const oppTile = getGlobalTrackTile(opponentKey, oppToken.progress);
              if (oppTile === targetGlobalTile) {
                isCapture = true;
                capturedTokenId = oppTokenId;
              }
            }
          }
        }

        legalMoves.push({
          tokenId,
          fromState: 'track',
          fromProgress: token.progress,
          toState: 'track',
          toProgress: newProgress,
          targetGlobalTile,
          isCapture,
          capturedPlayerKey: isCapture ? opponentKey : null,
          capturedTokenId
        });
      } else if (newProgress > 50 && newProgress <= 55) {

        const homeStep = newProgress - 50;
        legalMoves.push({
          tokenId,
          fromState: 'track',
          fromProgress: token.progress,
          toState: 'home_stretch',
          toProgress: homeStep,
          isCapture: false
        });
      } else if (newProgress === 56) {

        legalMoves.push({
          tokenId,
          fromState: 'track',
          fromProgress: token.progress,
          toState: 'home',
          toProgress: 6,
          isCapture: false
        });
      }

      continue;
    }

    if (token.state === 'home_stretch') {
      const newStep = token.progress + rollVal;

      if (newStep < 6) {
        legalMoves.push({
          tokenId,
          fromState: 'home_stretch',
          fromProgress: token.progress,
          toState: 'home_stretch',
          toProgress: newStep,
          isCapture: false
        });
      } else if (newStep === 6) {

        legalMoves.push({
          tokenId,
          fromState: 'home_stretch',
          fromProgress: token.progress,
          toState: 'home',
          toProgress: 6,
          isCapture: false
        });
      }

      continue;
    }

  }

  return legalMoves;
}

export function checkWinner(players) {
  for (const playerKey of ['player1', 'player2']) {
    const player = players[playerKey];
    if (!player || !player.tokens) continue;
    if (player.tokens.T1?.state === 'home' && player.tokens.T2?.state === 'home') {
      return playerKey;
    }
  }
  return null;
}

export function calculateAiMove(matchState, playerKey, legalMoves) {
  if (!legalMoves || legalMoves.length === 0) return null;
  if (legalMoves.length === 1) return legalMoves[0];

  let bestMove = legalMoves[0];
  let bestScore = -Infinity;

  for (const move of legalMoves) {
    let score = 0;

    if (move.toState === 'home') {
      score += 1000;
    }

    if (move.isCapture) {
      score += 500;
    }

    if (move.fromState === 'yard' && move.toState === 'track') {
      score += 300;
    }

    if (move.toState === 'home_stretch') {
      score += 200 + move.toProgress * 10;
    }

    if (move.toState === 'track' && isSafeTile(move.targetGlobalTile)) {
      score += 150;
    }

    if (move.toState === 'track') {
      score += move.toProgress * 2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return bestMove;
}

export function rollDice(randomFn = Math.random) {
  return Math.floor(randomFn() * 6) + 1;
}
