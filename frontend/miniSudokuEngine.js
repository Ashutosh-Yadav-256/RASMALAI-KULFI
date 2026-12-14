export const BOARD_SIZE = 4;
export const TOTAL_CELLS = 16;
export const VALID_DIGITS = [1, 2, 3, 4];

export const DIFFICULTIES = {
  EASY: 'easy',
  MEDIUM: 'medium',
  TRICKY: 'tricky'
};

export const MODES = {
  SOLVE_TOGETHER: 'solve_together',
  TAKE_TURNS: 'take_turns'
};

export const UI_COPY = {
  GAME_TITLE: 'Mini Sudoku',
  TAGLINE: 'Solve a little puzzle together',
  START_COOP: "Let's solve this together, love",
  START_TURNS: "Taking turns — one thoughtful move at a time",
  YOUR_TURN: 'Your turn, cutie',
  PARTNER_TURN: "Partner's turn to place a number...",
  GIVEN_LOCKED: "Starting clues can't be changed, sweetie!",
  INVALID_VALUE: 'Mini Sudoku only uses cozy numbers 1, 2, 3, and 4!',
  CONFLICT_ROW: 'That number already appears in this row, cutie.',
  CONFLICT_COL: 'Oops, that number is already in this column, love.',
  CONFLICT_BOX: 'That number already smiles from this 2×2 box, sweetheart.',
  CELL_CLEARED: 'Number erased — clean slate!',
  HINT_NUDGE_PREFIX: 'Gentle nudge: ',
  HINT_REVEAL_PREFIX: 'Sweet reveal: ',
  SOLVED_TITLE: 'Puzzle Completed Together!',
  SOLVED_SUBTITLE: 'You two make the sweetest problem-solving team.',
  CONFIRM_RESET: 'Restart this puzzle together?',
  CONFIRM_NEW: 'Pick a new puzzle together?'
};

export function toIndex(row, col) {
  return row * BOARD_SIZE + col;
}

export function toCoords(index) {
  const row = Math.floor(index / BOARD_SIZE);
  const col = index % BOARD_SIZE;
  const boxRow = Math.floor(row / 2);
  const boxCol = Math.floor(col / 2);
  const box = boxRow * 2 + boxCol;
  return { row, col, box };
}

export function getRowIndices(row) {
  const indices = [];
  for (let c = 0; c < BOARD_SIZE; c++) {
    indices.push(toIndex(row, c));
  }
  return indices;
}

export function getColIndices(col) {
  const indices = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    indices.push(toIndex(r, col));
  }
  return indices;
}

export function getBoxIndices(box) {
  const indices = [];
  const startRow = Math.floor(box / 2) * 2;
  const startCol = (box % 2) * 2;
  for (let r = startRow; r < startRow + 2; r++) {
    for (let c = startCol; c < startCol + 2; c++) {
      indices.push(toIndex(r, c));
    }
  }
  return indices;
}

export function getPeerIndices(index) {
  const { row, col, box } = toCoords(index);
  const peers = new Set();
  getRowIndices(row).forEach(i => peers.add(i));
  getColIndices(col).forEach(i => peers.add(i));
  getBoxIndices(box).forEach(i => peers.add(i));
  peers.delete(index);
  return Array.from(peers);
}

export function validateCellInput(index, value, givens = []) {
  if (typeof index !== 'number' || index < 0 || index >= TOTAL_CELLS || !Number.isInteger(index)) {
    return { valid: false, error: 'INVALID_CELL_INDEX', message: 'Cell index is out of bounds.' };
  }

  if (value !== null && (!Number.isInteger(value) || value < 1 || value > 4)) {
    return { valid: false, error: 'INVALID_VALUE', message: UI_COPY.INVALID_VALUE };
  }

  if (givens && givens[index] !== null && givens[index] !== undefined) {
    return { valid: false, error: 'CELL_IS_GIVEN', message: UI_COPY.GIVEN_LOCKED };
  }

  return { valid: true };
}

export function getCellConflicts(board, index, value) {
  if (value === null || value === undefined) {
    return { hasConflict: false, conflictType: null, conflictingIndices: [], message: null };
  }

  const { row, col, box } = toCoords(index);
  const conflicting = new Set();
  let conflictType = null;
  let message = null;

  for (const i of getRowIndices(row)) {
    if (i !== index && board[i] === value) {
      conflicting.add(i);
      if (!conflictType) {
        conflictType = 'row';
        message = UI_COPY.CONFLICT_ROW;
      }
    }
  }

  for (const i of getColIndices(col)) {
    if (i !== index && board[i] === value) {
      conflicting.add(i);
      if (!conflictType) {
        conflictType = 'col';
        message = UI_COPY.CONFLICT_COL;
      }
    }
  }

  for (const i of getBoxIndices(box)) {
    if (i !== index && board[i] === value) {
      conflicting.add(i);
      if (!conflictType) {
        conflictType = 'box';
        message = UI_COPY.CONFLICT_BOX;
      }
    }
  }

  return {
    hasConflict: conflicting.size > 0,
    conflictType,
    conflictingIndices: Array.from(conflicting),
    message
  };
}

export function calculateCandidates(board, index, givens = []) {
  if (board[index] !== null && board[index] !== undefined) {
    return [];
  }
  const peers = getPeerIndices(index);
  const used = new Set();
  for (const peerIdx of peers) {
    const val = board[peerIdx];
    if (val !== null && val !== undefined) {
      used.add(val);
    }
  }

  return VALID_DIGITS.filter(d => !used.has(d));
}

export function isBoardComplete(board, solution = null) {

  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (board[i] === null || board[i] === undefined) {
      return false;
    }
  }

  if (solution && solution.length === TOTAL_CELLS) {
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (board[i] !== solution[i]) return false;
    }
    return true;
  }

  for (let i = 0; i < TOTAL_CELLS; i++) {
    const conflicts = getCellConflicts(board, i, board[i]);
    if (conflicts.hasConflict) return false;
  }

  return true;
}

export function countSolutions4x4(board, maxCount = 2) {
  const current = [...board];
  const solutions = [];

  function backtrack(idx) {
    if (idx === TOTAL_CELLS) {
      solutions.push([...current]);
      return;
    }

    if (current[idx] !== null && current[idx] !== undefined) {
      backtrack(idx + 1);
      return;
    }

    const { row, col, box } = toCoords(idx);
    for (const val of VALID_DIGITS) {

      let conflict = false;
      for (let i = 0; i < TOTAL_CELLS; i++) {
        if (current[i] === val) {
          const c = toCoords(i);
          if (c.row === row || c.col === col || c.box === box) {
            conflict = true;
            break;
          }
        }
      }

      if (!conflict) {
        current[idx] = val;
        backtrack(idx + 1);
        current[idx] = null;
        if (solutions.length >= maxCount) return;
      }
    }
  }

  backtrack(0);
  return solutions;
}

export function solveSudoku4x4(board) {
  const sols = countSolutions4x4(board, 1);
  return sols.length > 0 ? sols[0] : null;
}

export function generateHint(board, givens, solution) {

  const emptyAnalysis = [];
  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (board[i] === null) {
      const candidates = calculateCandidates(board, i, givens);
      const targetVal = solution[i];
      emptyAnalysis.push({
        index: i,
        coords: toCoords(i),
        candidates,
        targetVal
      });
    }
  }

  if (emptyAnalysis.length === 0) {
    return { available: false, message: 'All cells are filled, sweetheart!' };
  }

  const single = emptyAnalysis.find(e => e.candidates.length === 1);
  if (single) {
    const rowNum = single.coords.row + 1;
    const colNum = single.coords.col + 1;
    const boxNum = single.coords.box + 1;
    return {
      available: true,
      cellIndex: single.index,
      targetValue: single.targetVal,
      nudge: `${UI_COPY.HINT_NUDGE_PREFIX}Row ${rowNum}, Column ${colNum} has only one number that fits without conflict!`,
      reveal: `${UI_COPY.HINT_REVEAL_PREFIX}Place a ${single.targetVal} in Row ${rowNum}, Column ${colNum}`
    };
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    const rowIdxs = getRowIndices(r);
    const blanks = rowIdxs.filter(i => board[i] === null);
    if (blanks.length === 1) {
      const idx = blanks[0];
      return {
        available: true,
        cellIndex: idx,
        targetValue: solution[idx],
        nudge: `${UI_COPY.HINT_NUDGE_PREFIX}Row ${r + 1} has just one missing number to complete it!`,
        reveal: `${UI_COPY.HINT_REVEAL_PREFIX}Row ${r + 1} is missing a ${solution[idx]}!`
      };
    }
  }

  for (let c = 0; c < BOARD_SIZE; c++) {
    const colIdxs = getColIndices(c);
    const blanks = colIdxs.filter(i => board[i] === null);
    if (blanks.length === 1) {
      const idx = blanks[0];
      return {
        available: true,
        cellIndex: idx,
        targetValue: solution[idx],
        nudge: `${UI_COPY.HINT_NUDGE_PREFIX}Column ${c + 1} is almost full — only one empty square remains!`,
        reveal: `${UI_COPY.HINT_REVEAL_PREFIX}Column ${c + 1} needs a ${solution[idx]}!`
      };
    }
  }

  emptyAnalysis.sort((a, b) => a.candidates.length - b.candidates.length);
  const best = emptyAnalysis[0];
  const rowNum = best.coords.row + 1;
  const colNum = best.coords.col + 1;

  return {
    available: true,
    cellIndex: best.index,
    targetValue: best.targetVal,
    nudge: `${UI_COPY.HINT_NUDGE_PREFIX}Check Row ${rowNum}, Column ${colNum} — only ${best.candidates.join(' or ')} can go here.`,
    reveal: `${UI_COPY.HINT_REVEAL_PREFIX}Row ${rowNum}, Column ${colNum} is ${best.targetVal}.`
  };
}

const SOL_A = [
  1, 2, 3, 4,
  3, 4, 1, 2,
  2, 1, 4, 3,
  4, 3, 2, 1
];

const SOL_B = [
  2, 4, 1, 3,
  1, 3, 4, 2,
  4, 2, 3, 1,
  3, 1, 2, 4
];

const SOL_C = [
  4, 1, 2, 3,
  2, 3, 4, 1,
  1, 4, 3, 2,
  3, 2, 1, 4
];

export const PUZZLE_CATALOG = [
  {
    puzzleId: 'warm_up_01',
    title: 'Morning Chai Warm-up',
    version: 1,
    size: 4,
    difficulty: DIFFICULTIES.EASY,
    clueCount: 10,
    theme: 'Warm-up',
    description: 'Few blanks and obvious placements. Perfect for a cozy start!',
    solution: [...SOL_A],
    givens: [
      1, null, 3, 4,
      3, 4, null, 2,
      null, 1, 4, null,
      4, null, null, 1
    ]
  },
  {
    puzzleId: 'warm_up_02',
    title: 'Sweet Honeycomb',
    version: 1,
    size: 4,
    difficulty: DIFFICULTIES.EASY,
    clueCount: 10,
    theme: 'Warm-up',
    description: 'Gentle symmetrical placements across all four 2×2 boxes.',
    solution: [...SOL_B],
    givens: [
      2, null, 1, null,
      null, 3, 4, 2,
      4, 2, null, 1,
      null, 1, 2, null
    ]
  },
  {
    puzzleId: 'together_01',
    title: 'Two Hearts, One Mind',
    version: 1,
    size: 4,
    difficulty: DIFFICULTIES.MEDIUM,
    clueCount: 8,
    theme: 'Co-op Date',
    description: 'Balanced blanks that invite both partners to discuss moves.',
    solution: [...SOL_A],
    givens: [
      1, null, 3, null,
      null, 4, null, 2,
      2, null, 4, null,
      null, 3, null, 1
    ]
  },
  {
    puzzleId: 'switch_it_up_01',
    title: 'Sunset Harmony',
    version: 1,
    size: 4,
    difficulty: DIFFICULTIES.MEDIUM,
    clueCount: 7,
    theme: 'Co-op Date',
    description: 'Clues distributed across all rows and columns with playful rhythm.',
    solution: [...SOL_C],
    givens: [
      null, 1, 2, null,
      2, null, null, 1,
      null, 4, null, null,
      3, null, 1, null
    ]
  },
  {
    puzzleId: 'little_tricky_01',
    title: 'Midnight Whispers',
    version: 1,
    size: 4,
    difficulty: DIFFICULTIES.TRICKY,
    clueCount: 6,
    theme: 'Playful Challenge',
    description: 'Fewer clues, requiring partners to cross-reference rows and boxes.',
    solution: [...SOL_B],
    givens: [
      null, null, 1, null,
      1, null, null, 2,
      null, 2, null, null,
      null, null, 2, 4
    ]
  },
  {
    puzzleId: 'date_night_01',
    title: 'Starry Sky Spark',
    version: 1,
    size: 4,
    difficulty: DIFFICULTIES.TRICKY,
    clueCount: 5,
    theme: 'Playful Challenge',
    description: 'Cozy minimalism with a satisfying deduction trail.',
    solution: [...SOL_C],
    givens: [
      null, 1, null, null,
      null, null, 4, null,
      1, null, null, 2,
      null, 2, null, null
    ]
  }
];

export function getPuzzleById(puzzleId) {
  return PUZZLE_CATALOG.find(p => p.puzzleId === puzzleId) || PUZZLE_CATALOG[0];
}

export function getRandomPuzzleByDifficulty(difficulty = DIFFICULTIES.EASY) {
  const filtered = PUZZLE_CATALOG.filter(p => p.difficulty === difficulty);
  if (filtered.length === 0) return PUZZLE_CATALOG[0];
  const idx = Math.floor(Math.random() * filtered.length);
  return filtered[idx];
}

export function validatePuzzleCatalog() {
  const results = [];
  for (const p of PUZZLE_CATALOG) {

    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (p.givens[i] !== null && p.givens[i] !== p.solution[i]) {
        throw new Error(`Puzzle ${p.puzzleId} given at index ${i} doesn't match canonical solution!`);
      }
    }

    const solutions = countSolutions4x4(p.givens, 2);
    if (solutions.length !== 1) {
      throw new Error(`Puzzle ${p.puzzleId} does NOT have a unique solution! Found ${solutions.length}.`);
    }

    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (solutions[0][i] !== p.solution[i]) {
        throw new Error(`Puzzle ${p.puzzleId} solved differently from canonical solution at index ${i}!`);
      }
    }

    results.push({ puzzleId: p.puzzleId, valid: true });
  }
  return results;
}
