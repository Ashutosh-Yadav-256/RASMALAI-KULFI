export const MIN_NUMBER = 1;
export const MAX_NUMBER = 100;
export const WARM_THRESHOLD = 5;

export const CLUES = {
  HIGHER: 'HIGHER',
  LOWER: 'LOWER',
  CORRECT: 'CORRECT'
};

export const UI_COPY = {
  GAME_TITLE: "Guess My Number",
  DESCRIPTION: "A little guessing game for you and your favorite person.",
  INVITE: "Send your person an invite",
  SECRET_SELECTION: "Pick a number only you know...",
  LOCK_SECRET: "Keep it secret",
  WAITING_SECRET: "Your sweetheart is choosing a number...",
  START: "Ready, lovebug? Let's play",
  START_ALT: "Okay, lovebirds... let the guessing begin!",
  YOUR_TURN: "Your turn, cutie",
  OPPONENT_TURN: "Let them take a guess...",
  HIGHER: "A little higher, love",
  LOWER: "Oops, a little lower",
  CORRECT: "YOU GOT IT!",
  WARMER: "Ooh, you're getting warmer...",
  WIN: "You know your person pretty well!",
  LOSE: "They figured it out first! Give them a tiny victory kiss",
  REMATCH: "One more round?",
  RECONNECTING: "Finding our way back to the game...",
  PARTNER_LEFT: "Looks like your person got disconnected. Your game is safe."
};

export function validateNumberInput(value) {
  const num = typeof value === 'number' ? value : parseInt(value, 10);
  if (isNaN(num) || !Number.isInteger(num)) {
    return { valid: false, error: 'INVALID_NUMBER', message: 'Please enter a valid whole number!' };
  }
  if (num < MIN_NUMBER || num > MAX_NUMBER) {
    return { valid: false, error: 'NUMBER_OUT_OF_RANGE', message: `Number must be between ${MIN_NUMBER} and ${MAX_NUMBER}, cutie!` };
  }
  return { valid: true, number: num };
}

export function evaluateGuess(guess, targetNumber) {
  if (guess === targetNumber) {
    return {
      clue: CLUES.CORRECT,
      isClose: false,
      isCorrect: true,
      message: UI_COPY.CORRECT
    };
  }

  const isClose = Math.abs(guess - targetNumber) <= WARM_THRESHOLD;

  if (guess < targetNumber) {
    return {
      clue: CLUES.HIGHER,
      isClose,
      isCorrect: false,
      message: isClose ? `${UI_COPY.HIGHER} (${UI_COPY.WARMER})` : UI_COPY.HIGHER
    };
  } else {
    return {
      clue: CLUES.LOWER,
      isClose,
      isCorrect: false,
      message: isClose ? `${UI_COPY.LOWER} (${UI_COPY.WARMER})` : UI_COPY.LOWER
    };
  }
}

export function calculateRemainingRange(playerGuesses = []) {
  let min = MIN_NUMBER;
  let max = MAX_NUMBER;

  for (const g of playerGuesses) {
    if (g.clue === CLUES.HIGHER) {
      if (g.guess + 1 > min) {
        min = Math.min(MAX_NUMBER, g.guess + 1);
      }
    } else if (g.clue === CLUES.LOWER) {
      if (g.guess - 1 < max) {
        max = Math.max(MIN_NUMBER, g.guess - 1);
      }
    } else if (g.clue === CLUES.CORRECT) {
      min = g.guess;
      max = g.guess;
      break;
    }
  }

  if (min > max) {
    min = Math.min(min, max);
  }

  return {
    min,
    max,
    count: Math.max(1, max - min + 1)
  };
}
