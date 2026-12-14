export const PENALTY_ZONES = [
  'UPPER_LEFT',
  'UPPER_RIGHT',
  'CENTER',
  'LOWER_LEFT',
  'LOWER_RIGHT'
];

export const ZONE_DETAILS = {
  UPPER_LEFT: {
    id: 'UPPER_LEFT',
    label: 'Top Left',
    shortLabel: 'TL',
    icon: 'TL',
    xPercent: 22,
    yPercent: 25,
    keeperDive: 'dive-top-left',
    ballFlight: 'flight-top-left'
  },
  UPPER_RIGHT: {
    id: 'UPPER_RIGHT',
    label: 'Top Right',
    shortLabel: 'TR',
    icon: 'TR',
    xPercent: 78,
    yPercent: 25,
    keeperDive: 'dive-top-right',
    ballFlight: 'flight-top-right'
  },
  CENTER: {
    id: 'CENTER',
    label: 'Center',
    shortLabel: 'MID',
    icon: 'MID',
    xPercent: 50,
    yPercent: 48,
    keeperDive: 'dive-center',
    ballFlight: 'flight-center'
  },
  LOWER_LEFT: {
    id: 'LOWER_LEFT',
    label: 'Bottom Left',
    shortLabel: 'BL',
    icon: 'BL',
    xPercent: 22,
    yPercent: 75,
    keeperDive: 'dive-bottom-left',
    ballFlight: 'flight-bottom-left'
  },
  LOWER_RIGHT: {
    id: 'LOWER_RIGHT',
    label: 'Bottom Right',
    shortLabel: 'BR',
    icon: 'BR',
    xPercent: 78,
    yPercent: 75,
    keeperDive: 'dive-bottom-right',
    ballFlight: 'flight-bottom-right'
  }
};

export const RULES = {
  REGULATION_KICKS_PER_PLAYER: 5,
  TOTAL_REGULATION_KICKS: 10,
  CHOICE_TIMEOUT_SECONDS: 20,
  RECONNECT_GRACE_SECONDS: 45
};

export function isValidZone(zone) {
  return PENALTY_ZONES.includes(zone);
}

export function resolveKickOutcome(shotZone, diveZone) {
  if (!isValidZone(shotZone) || !isValidZone(diveZone)) {
    throw new Error(`Invalid zone provided: shot=${shotZone}, dive=${diveZone}`);
  }

  const isSave = shotZone === diveZone;
  return {
    shotZone,
    diveZone,
    result: isSave ? 'SAVE' : 'GOAL',
    isGoal: !isSave,
    isSave
  };
}

export function getKickRoles(kickNumber, player1Id, player2Id, firstShooterId = null) {
  const pA = firstShooterId ? (firstShooterId === player1Id ? player1Id : player2Id) : player1Id;
  const pB = pA === player1Id ? player2Id : player1Id;

  const isShooterA = (kickNumber % 2) === 1;
  const currentShooterId = isShooterA ? pA : pB;
  const currentGoalkeeperId = isShooterA ? pB : pA;

  return {
    shooterId: currentShooterId,
    goalkeeperId: currentGoalkeeperId,
    shooterPlayerKey: currentShooterId === player1Id ? 'player1' : 'player2',
    goalkeeperPlayerKey: currentGoalkeeperId === player1Id ? 'player1' : 'player2'
  };
}

export function evaluateMatchProgress({
  kicks = [],
  player1Id,
  player2Id,
  firstShooterId = null,
  regulationKicksPerPlayer = RULES.REGULATION_KICKS_PER_PLAYER
}) {
  const totalRegKicks = regulationKicksPerPlayer * 2;
  const completedKicks = kicks.length;

  let player1Goals = 0;
  let player2Goals = 0;
  let player1Saves = 0;
  let player2Saves = 0;

  for (const kick of kicks) {
    if (kick.result === 'GOAL') {
      if (kick.shooterId === player1Id) player1Goals++;
      else if (kick.shooterId === player2Id) player2Goals++;
    } else if (kick.result === 'SAVE') {
      if (kick.goalkeeperId === player1Id) player1Saves++;
      else if (kick.goalkeeperId === player2Id) player2Saves++;
    }
  }

  if (completedKicks < totalRegKicks) {
    return {
      status: 'active',
      isSuddenDeath: false,
      suddenDeathRound: 0,
      nextKickNumber: completedKicks + 1,
      player1Goals,
      player2Goals,
      player1Saves,
      player2Saves,
      winnerId: null
    };
  }

  if (completedKicks === totalRegKicks) {
    if (player1Goals !== player2Goals) {
      return {
        status: 'finished',
        isSuddenDeath: false,
        suddenDeathRound: 0,
        nextKickNumber: completedKicks,
        player1Goals,
        player2Goals,
        player1Saves,
        player2Saves,
        winnerId: player1Goals > player2Goals ? player1Id : player2Id
      };
    }

    return {
      status: 'active',
      isSuddenDeath: true,
      suddenDeathRound: 1,
      nextKickNumber: completedKicks + 1,
      player1Goals,
      player2Goals,
      player1Saves,
      player2Saves,
      winnerId: null
    };
  }

  const extraKicks = completedKicks - totalRegKicks;
  const currentPairComplete = (extraKicks % 2) === 0;
  const currentSuddenDeathRound = Math.floor((extraKicks - 1) / 2) + 1;

  if (currentPairComplete) {

    if (player1Goals !== player2Goals) {
      return {
        status: 'finished',
        isSuddenDeath: true,
        suddenDeathRound: extraKicks / 2,
        nextKickNumber: completedKicks,
        player1Goals,
        player2Goals,
        player1Saves,
        player2Saves,
        winnerId: player1Goals > player2Goals ? player1Id : player2Id
      };
    }

    return {
      status: 'active',
      isSuddenDeath: true,
      suddenDeathRound: (extraKicks / 2) + 1,
      nextKickNumber: completedKicks + 1,
      player1Goals,
      player2Goals,
      player1Saves,
      player2Saves,
      winnerId: null
    };
  }

  return {
    status: 'active',
    isSuddenDeath: true,
    suddenDeathRound: currentSuddenDeathRound,
    nextKickNumber: completedKicks + 1,
    player1Goals,
    player2Goals,
    player1Saves,
    player2Saves,
    winnerId: null
  };
}

export function calculateAiChoice(role, previousKicks = []) {
  if (previousKicks.length === 0) {
    return PENALTY_ZONES[Math.floor(Math.random() * PENALTY_ZONES.length)];
  }

  const zoneCounts = {};
  for (const z of PENALTY_ZONES) zoneCounts[z] = 0;

  for (const k of previousKicks) {
    const oppZone = role === 'goalkeeper' ? k.shotZone : k.diveZone;
    if (oppZone && zoneCounts[oppZone] !== undefined) {
      zoneCounts[oppZone]++;
    }
  }

  const rand = Math.random();
  if (rand < 0.4) {
    if (role === 'goalkeeper') {

      const sorted = Object.entries(zoneCounts).sort((a, b) => b[1] - a[1]);
      if (sorted[0] && sorted[0][1] > 0) return sorted[0][0];
    } else {

      const sorted = Object.entries(zoneCounts).sort((a, b) => a[1] - b[1]);
      return sorted[0][0];
    }
  }

  return PENALTY_ZONES[Math.floor(Math.random() * PENALTY_ZONES.length)];
}
