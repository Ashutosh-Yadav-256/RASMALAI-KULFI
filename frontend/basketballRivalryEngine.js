export const BASKETBALL_RULES = {
  TOTAL_SHOTS_PER_PLAYER: 10,
  TOTAL_REGULATION_SHOTS: 20,
  POINTS_PER_BASKET: 2,
  POINTS_PER_MISS: 0,
  TURN_TIMEOUT_SECONDS: 20,
  RECONNECT_GRACE_SECONDS: 45,
  MAX_SUDDEN_DEATH_PAIRS: 5
};

export const SHOT_OUTCOMES = {
  SWISH: 'SWISH',
  MADE: 'MADE',
  RIM_OUT: 'RIM_OUT',
  SHORT: 'SHORT',
  LONG: 'LONG',
  OFF_TARGET: 'OFF_TARGET',
  TIMEOUT_MISS: 'TIMEOUT_MISS'
};

export const OUTCOME_DETAILS = {
  SWISH: {
    id: 'SWISH',
    label: 'Nothing But Net!',
    badge: 'SWISH!',
    points: 2,
    scored: true,
    trajectoryClass: 'br-traj-swish',
    netAnimClass: 'br-net-swish',
    message: 'Clean swish! Nothing but net!'
  },
  MADE: {
    id: 'MADE',
    label: 'Clean Bucket!',
    badge: 'BUCKET!',
    points: 2,
    scored: true,
    trajectoryClass: 'br-traj-made',
    netAnimClass: 'br-net-rattle',
    message: 'Soft touch off the rim and drops through!'
  },
  RIM_OUT: {
    id: 'RIM_OUT',
    label: 'In and Out!',
    badge: 'RIM OUT',
    points: 0,
    scored: false,
    trajectoryClass: 'br-traj-rimout',
    netAnimClass: 'br-net-miss',
    message: 'In and out! Heartbreaking rattle off the iron.'
  },
  SHORT: {
    id: 'SHORT',
    label: 'Short!',
    badge: 'SHORT',
    points: 0,
    scored: false,
    trajectoryClass: 'br-traj-short',
    netAnimClass: 'br-net-miss',
    message: 'Fell short on distance! Front rim bounce.'
  },
  LONG: {
    id: 'LONG',
    label: 'Off the Glass!',
    badge: 'LONG',
    points: 0,
    scored: false,
    trajectoryClass: 'br-traj-long',
    netAnimClass: 'br-net-miss',
    message: 'Too much power! Clattered off the backboard.'
  },
  OFF_TARGET: {
    id: 'OFF_TARGET',
    label: 'Off Target!',
    badge: 'WIDE',
    points: 0,
    scored: false,
    trajectoryClass: 'br-traj-wide',
    netAnimClass: 'br-net-miss',
    message: 'Slipped wide of the rim!'
  },
  TIMEOUT_MISS: {
    id: 'TIMEOUT_MISS',
    label: 'Shot Clock Expired',
    badge: 'TIME OUT',
    points: 0,
    scored: false,
    trajectoryClass: 'br-traj-timeout',
    netAnimClass: 'br-net-miss',
    message: 'Shot clock ran out! Turnover count as miss.'
  }
};

export function validateAndNormalizeInput(aim, release) {
  if (typeof aim !== 'number' || isNaN(aim)) {
    throw new Error(`Invalid normalizedAim: must be a number, received ${aim}`);
  }
  if (typeof release !== 'number' || isNaN(release)) {
    throw new Error(`Invalid normalizedRelease: must be a number, received ${release}`);
  }

  const clampedAim = Math.max(-1.0, Math.min(1.0, aim));
  const clampedRelease = Math.max(0.0, Math.min(1.0, release));

  return {
    aim: parseFloat(clampedAim.toFixed(4)),
    release: parseFloat(clampedRelease.toFixed(4))
  };
}

export function resolveShotOutcome(normalizedAim, normalizedRelease) {
  const { aim, release } = validateAndNormalizeInput(normalizedAim, normalizedRelease);
  const absAim = Math.abs(aim);

  if (absAim <= 0.15 && release >= 0.45 && release <= 0.55) {
    return {
      outcome: SHOT_OUTCOMES.SWISH,
      points: BASKETBALL_RULES.POINTS_PER_BASKET,
      scored: true,
      details: OUTCOME_DETAILS.SWISH,
      aim,
      release
    };
  }

  if (absAim <= 0.35 && release >= 0.38 && release <= 0.62) {
    return {
      outcome: SHOT_OUTCOMES.MADE,
      points: BASKETBALL_RULES.POINTS_PER_BASKET,
      scored: true,
      details: OUTCOME_DETAILS.MADE,
      aim,
      release
    };
  }

  const isCloseAim = absAim <= 0.45 && release >= 0.35 && release <= 0.65;
  const isCloseRelease = absAim <= 0.32 && ((release >= 0.34 && release < 0.38) || (release > 0.62 && release <= 0.68));

  if (isCloseAim || isCloseRelease) {
    return {
      outcome: SHOT_OUTCOMES.RIM_OUT,
      points: BASKETBALL_RULES.POINTS_PER_MISS,
      scored: false,
      details: OUTCOME_DETAILS.RIM_OUT,
      aim,
      release
    };
  }

  if (release < 0.35) {
    return {
      outcome: SHOT_OUTCOMES.SHORT,
      points: BASKETBALL_RULES.POINTS_PER_MISS,
      scored: false,
      details: OUTCOME_DETAILS.SHORT,
      aim,
      release
    };
  }

  if (release > 0.65) {
    return {
      outcome: SHOT_OUTCOMES.LONG,
      points: BASKETBALL_RULES.POINTS_PER_MISS,
      scored: false,
      details: OUTCOME_DETAILS.LONG,
      aim,
      release
    };
  }

  return {
    outcome: SHOT_OUTCOMES.OFF_TARGET,
    points: BASKETBALL_RULES.POINTS_PER_MISS,
    scored: false,
    details: OUTCOME_DETAILS.OFF_TARGET,
    aim,
    release
  };
}

export function getActiveShooter(shotNumber, playerAId, playerBId, firstShooterId) {
  const secondShooterId = firstShooterId === playerAId ? playerBId : playerAId;
  const isFirstShooterTurn = shotNumber % 2 === 1;
  return isFirstShooterTurn ? firstShooterId : secondShooterId;
}

export function evaluateMatchProgress({
  playerAScore,
  playerBScore,
  playerAShots,
  playerBShots,
  totalShotsPerPlayer = BASKETBALL_RULES.TOTAL_SHOTS_PER_PLAYER,
  suddenDeathPairsUsed = 0,
  playerAId,
  playerBId
}) {
  const isRegulation = playerAShots < totalShotsPerPlayer || playerBShots < totalShotsPerPlayer;

  if (isRegulation) {
    return {
      isComplete: false,
      isSuddenDeath: false,
      status: 'ACTIVE',
      phase: 'AIMING',
      winnerId: null,
      result: null,
      message: 'Regulation play in progress.'
    };
  }

  const regulationTied = playerAScore === playerBScore;

  if (!regulationTied) {
    const winnerId = playerAScore > playerBScore ? playerAId : playerBId;
    const result = playerAScore > playerBScore ? 'PLAYER_A_WIN' : 'PLAYER_B_WIN';
    return {
      isComplete: true,
      isSuddenDeath: false,
      status: 'COMPLETED',
      phase: 'COMPLETED',
      winnerId,
      result,
      message: `Match finished! ${winnerId === playerAId ? 'Player A' : 'Player B'} wins regulation!`
    };
  }

  const bothShotInPair = playerAShots === playerBShots;

  if (!bothShotInPair) {

    return {
      isComplete: false,
      isSuddenDeath: true,
      suddenDeathPair: suddenDeathPairsUsed + 1,
      status: 'ACTIVE',
      phase: 'SUDDEN_DEATH',
      winnerId: null,
      result: null,
      message: `Sudden Death Pair #${suddenDeathPairsUsed + 1}: Waiting for equal shot.`
    };
  }

  const pairScoreTied = playerAScore === playerBScore;

  if (!pairScoreTied) {
    const winnerId = playerAScore > playerBScore ? playerAId : playerBId;
    const result = playerAScore > playerBScore ? 'PLAYER_A_WIN' : 'PLAYER_B_WIN';
    return {
      isComplete: true,
      isSuddenDeath: true,
      suddenDeathPair: suddenDeathPairsUsed,
      status: 'COMPLETED',
      phase: 'COMPLETED',
      winnerId,
      result,
      message: `Sudden Death decided in round ${suddenDeathPairsUsed}! ${winnerId === playerAId ? 'Player A' : 'Player B'} takes the crown!`
    };
  }

  if (suddenDeathPairsUsed >= BASKETBALL_RULES.MAX_SUDDEN_DEATH_PAIRS) {
    return {
      isComplete: true,
      isSuddenDeath: true,
      suddenDeathPair: suddenDeathPairsUsed,
      status: 'COMPLETED',
      phase: 'COMPLETED',
      winnerId: null,
      result: 'DRAW',
      message: 'Epic rivalry! 5 sudden-death rounds ended in a legendary draw!'
    };
  }

  return {
    isComplete: false,
    isSuddenDeath: true,
    suddenDeathPair: suddenDeathPairsUsed + 1,
    status: 'ACTIVE',
    phase: 'SUDDEN_DEATH',
    winnerId: null,
    result: null,
    message: `Sudden death pair ${suddenDeathPairsUsed} ended in a tie. Advancing to round ${suddenDeathPairsUsed + 1}!`
  };
}

export function calculateAiShot(difficulty = 'normal') {

  let aimSpread = 0.25;
  let releaseSpread = 0.15;

  if (difficulty === 'easy') {
    aimSpread = 0.40;
    releaseSpread = 0.22;
  } else if (difficulty === 'hard') {
    aimSpread = 0.15;
    releaseSpread = 0.08;
  }

  const randNorm = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;

  const rawAim = randNorm() * aimSpread;
  const rawRelease = 0.50 + randNorm() * releaseSpread;

  const { aim, release } = validateAndNormalizeInput(rawAim, rawRelease);
  const outcomeResult = resolveShotOutcome(aim, release);

  return {
    aim,
    release,
    ...outcomeResult
  };
}
