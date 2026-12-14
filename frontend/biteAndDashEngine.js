export const RPS_CHOICES = {
  ROCK: 'rock',
  PAPER: 'paper',
  SCISSORS: 'scissors'
};

export const RPS_ICONS = {
  rock: 'rock',
  paper: 'paper',
  scissors: 'scissors'
};

export const LOSER_ACTIONS = {
  WALL_TOUCH: 'wall-touch',
  DANCE: 'dance',
  SILLY_POSE: 'silly-pose',
  POINTS_ONLY: 'points-only'
};

export const LOSER_ACTION_LABELS = {
  'wall-touch': 'Wall Touch Sprint',
  'dance': '5-Second Victory Dance',
  'silly-pose': 'Dramatic Freeze Pose',
  'points-only': 'Points Only (Comfy Mode)'
};

export const COPY_BANK = {
  START: "One tiny snack. One dramatic rivalry.",
  WINNER: "Bite secured. Your cuteness remains undefeated.",
  WINNER_BITE: "Bite secured. Your cuteness remains undefeated.",
  LOSER: "The wall misses you. Go say hi and come back!",
  LOSER_WALL: "The wall misses you. Go say hi and come back!",
  LOSER_DASH: "The wall misses you. Go say hi and come back!",
  LOSER_DANCE: "Shake it off! 5 seconds of dramatic dancing!",
  LOSER_POSE: "Strike a ridiculous pose and hold it!",
  TIE: "Same brain cell. Run it back!",
  RETURNING: "Back from your heroic expedition?",
  CLOSE_MATCH: "Ooooh, this is getting suspiciously competitive",
  WIN: "Champion of snacks and stolen bites",
  MATCH_WIN: "Champion of snacks and stolen bites",
  LOSS: "A very respectable performance in snack-related athletics.",
  MATCH_LOSS: "A very respectable performance in snack-related athletics.",
  SKIP_ACTION: "No sprint today—choose a comfy alternative.",
  REMATCH: "Again? You two are trouble."
};

export function getRpsWinner(p1Choice, p2Choice) {
  if (!p1Choice || !p2Choice) return null;
  if (p1Choice === p2Choice) return null;

  const p1Wins =
    (p1Choice === RPS_CHOICES.ROCK && p2Choice === RPS_CHOICES.SCISSORS) ||
    (p1Choice === RPS_CHOICES.SCISSORS && p2Choice === RPS_CHOICES.PAPER) ||
    (p1Choice === RPS_CHOICES.PAPER && p2Choice === RPS_CHOICES.ROCK);

  return p1Wins ? 0 : 1;
}

export function getTargetWins(bestOf) {
  const n = parseInt(bestOf, 10) || 5;
  return Math.floor(n / 2) + 1;
}

export function checkMatchWinner(scores, targetWinsOrBestOf, isBestOf = false) {
  const threshold = isBestOf ? getTargetWins(targetWinsOrBestOf) : targetWinsOrBestOf;
  if (scores[0] >= threshold && scores[0] > scores[1]) return 0;
  if (scores[1] >= threshold && scores[1] > scores[0]) return 1;
  return null;
}
