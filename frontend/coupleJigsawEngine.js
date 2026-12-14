import { JIGSAW_CATALOG, JIGSAW_PACKS, getJigsawPuzzleById, getJigsawPuzzlesByPack } from './jigsawCatalog.js';

export { JIGSAW_CATALOG, JIGSAW_PACKS, getJigsawPuzzleById, getJigsawPuzzlesByPack };

export function getGridDimensions(pieceCount) {
  switch (pieceCount) {
    case 12:
      return { cols: 4, rows: 3 };
    case 24:
      return { cols: 6, rows: 4 };
    case 48:
      return { cols: 8, rows: 6 };
    case 96:
      return { cols: 12, rows: 8 };
    default: {
      const cols = Math.max(2, Math.round(Math.sqrt(pieceCount * 1.6)));
      const rows = Math.max(2, Math.ceil(pieceCount / cols));
      return { cols, rows };
    }
  }
}

export function createPrng(seedStr = 'rasmalai-couple-jigsaw') {
  let h = 0x811c9dc5;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let s = h >>> 0;
  return function nextFloat() {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSeededLayout(pieceCount, seed = 'default-seed') {
  const { cols, rows } = getGridDimensions(pieceCount);
  const prng = createPrng(`${seed}_layout_${pieceCount}`);

  const hEdges = [];
  for (let r = 0; r < rows - 1; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      row.push(prng() > 0.5 ? 1 : -1);
    }
    hEdges.push(row);
  }

  const vEdges = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols - 1; c++) {
      row.push(prng() > 0.5 ? 1 : -1);
    }
    vEdges.push(row);
  }

  const pieces = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const pieceId = r * cols + c;
      const top = (r === 0) ? 0 : -hEdges[r - 1][c];
      const right = (c === cols - 1) ? 0 : vEdges[r][c];
      const bottom = (r === rows - 1) ? 0 : hEdges[r][c];
      const left = (c === 0) ? 0 : -vEdges[r][c - 1];

      const isEdge = (top === 0 || right === 0 || bottom === 0 || left === 0);

      pieces.push({
        pieceId,
        row: r,
        col: c,
        targetIndex: pieceId,
        edges: { top, right, bottom, left },
        isEdge
      });
    }
  }

  return {
    cols,
    rows,
    pieceCount: cols * rows,
    pieces
  };
}

export function calculateBoardGeometry(pieceCount, boardWidth = 800, boardHeight = 500) {
  const { cols, rows } = getGridDimensions(pieceCount);
  const cellWidth = boardWidth / cols;
  const cellHeight = boardHeight / rows;

  return {
    boardWidth,
    boardHeight,
    cols,
    rows,
    cellWidth,
    cellHeight,
    tabSizeX: cellWidth * 0.22,
    tabSizeY: cellHeight * 0.22
  };
}

export function isWithinSnapTolerance(x, y, targetX, targetY, tolerance = 42) {
  const dist = Math.hypot(x - targetX, y - targetY);
  return dist <= tolerance;
}

export function evaluatePiecePlacement({
  pieceId,
  x,
  y,
  targetX,
  targetY,
  snapTolerance = 42,
  allowBoardPlacement = true
}) {
  if (isWithinSnapTolerance(x, y, targetX, targetY, snapTolerance)) {
    return {
      locked: true,
      placement: 'locked',
      x: targetX,
      y: targetY
    };
  }

  return {
    locked: false,
    placement: allowBoardPlacement ? 'board' : 'tray',
    x,
    y
  };
}

export function isPuzzleCompleted(pieces) {
  if (!pieces || pieces.length === 0) return false;
  return pieces.every(p => p.placement === 'locked');
}

export function computePuzzleStats(pieces) {
  const total = pieces.length;
  const lockedCount = pieces.filter(p => p.placement === 'locked').length;
  const progressPercent = total > 0 ? Math.round((lockedCount / total) * 100) : 0;
  return {
    total,
    lockedCount,
    remainingCount: total - lockedCount,
    progressPercent,
    isCompleted: lockedCount === total
  };
}

export function generatePieceSvgPath(w, h, edges, tabRatio = 0.22) {
  const tabX = w * tabRatio;
  const tabY = h * tabRatio;

  let d = 'M 0 0';

  if (edges.top === 0) {
    d += ` L ${w} 0`;
  } else {
    const s = edges.top;
    const midX = w / 2;
    const neck = tabX * 0.6;
    const head = tabY * 1.1 * s;
    d += ` L ${midX - neck} 0`;
    d += ` C ${midX - neck} ${-head * 0.5}, ${midX - tabX} ${-head}, ${midX} ${-head}`;
    d += ` C ${midX + tabX} ${-head}, ${midX + neck} ${-head * 0.5}, ${midX + neck} 0`;
    d += ` L ${w} 0`;
  }

  if (edges.right === 0) {
    d += ` L ${w} ${h}`;
  } else {
    const s = edges.right;
    const midY = h / 2;
    const neck = tabY * 0.6;
    const head = tabX * 1.1 * s;
    d += ` L ${w} ${midY - neck}`;
    d += ` C ${w + head * 0.5} ${midY - neck}, ${w + head} ${midY - tabY}, ${w + head} ${midY}`;
    d += ` C ${w + head} ${midY + tabY}, ${w + head * 0.5} ${midY + neck}, ${w} ${midY + neck}`;
    d += ` L ${w} ${h}`;
  }

  if (edges.bottom === 0) {
    d += ` L 0 ${h}`;
  } else {
    const s = edges.bottom;
    const midX = w / 2;
    const neck = tabX * 0.6;
    const head = tabY * 1.1 * s;
    d += ` L ${midX + neck} ${h}`;
    d += ` C ${midX + neck} ${h + head * 0.5}, ${midX + tabX} ${h + head}, ${midX} ${h + head}`;
    d += ` C ${midX - tabX} ${h + head}, ${midX - neck} ${h + head * 0.5}, ${midX - neck} ${h}`;
    d += ` L 0 ${h}`;
  }

  if (edges.left === 0) {
    d += ` L 0 0`;
  } else {
    const s = edges.left;
    const midY = h / 2;
    const neck = tabY * 0.6;
    const head = tabX * 1.1 * s;
    d += ` L 0 ${midY + neck}`;
    d += ` C ${-head * 0.5} ${midY + neck}, ${-head} ${midY + tabY}, ${-head} ${midY}`;
    d += ` C ${-head} ${midY - tabY}, ${-head * 0.5} ${midY - neck}, 0 ${midY - neck}`;
    d += ` L 0 0`;
  }

  d += ' Z';
  return d;
}

export function filterEdgePieces(pieces) {
  return pieces.filter(p => p.isEdge);
}

export function findNextHintPiece(pieces) {

  const unplacedEdges = pieces.filter(p => p.placement !== 'locked' && p.isEdge);
  if (unplacedEdges.length > 0) return unplacedEdges[0];
  const unplacedAny = pieces.filter(p => p.placement !== 'locked');
  return unplacedAny.length > 0 ? unplacedAny[0] : null;
}
