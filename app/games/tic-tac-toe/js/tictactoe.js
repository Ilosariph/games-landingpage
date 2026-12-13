// Pure Tic-Tac-Toe logic, shared by the browser and the server.
// The board is a flat array of 9 cells in reading order: 0 empty, 1 X, 2 O.

export const SIZE = 3;
export const EMPTY = 0;
export const X = 1;
export const O = 2;
export const LEVELS = ['easy', 'normal', 'hard'];

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export const emptyBoard = () => Array(SIZE * SIZE).fill(EMPTY);
export const other = p => 3 - p;
export const isFull = b => b.every(Boolean);
export const freeCells = b => b.flatMap((v, i) => (v ? [] : [i]));

/** Put p's mark on cell i; returns true if the cell was free and valid. */
export function play(b, i, p) {
  if (!Number.isInteger(i) || i < 0 || i >= b.length || b[i]) return false;
  b[i] = p;
  return true;
}

/** The completed line through cell i, as three cell indices, or null. */
export function winAt(b, i) {
  const p = b[i];
  if (!p) return null;
  return LINES.find(l => l.includes(i) && l.every(k => b[k] === p)) ?? null;
}

/** Winner of the position (X, O) or 0 if nobody has three in a row. */
export function winner(b) {
  for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  return 0;
}

// ── Computer opponent ──

/** Cells where p would complete a line right now. */
export function winningCells(b, p) {
  return freeCells(b).filter(i => LINES.some(l => l.includes(i) && l.every(k => k === i || b[k] === p)));
}

// There are under 6000 reachable positions, so every value is cached for good.
const memo = new Map();

/** Exact game value for the player to move: >0 win, 0 draw, <0 loss. Faster wins score higher. */
function negamax(b, p) {
  const key = b.join('') + p;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const free = freeCells(b);
  let best = -Infinity;
  for (const i of free) {
    b[i] = p;
    const v = winAt(b, i) ? 10 + free.length : free.length === 1 ? 0 : -negamax(b, other(p));
    b[i] = EMPTY;
    if (v > best) best = v;
  }
  memo.set(key, best);
  return best;
}

/** Perfect-play score of every free cell for p. */
export function scoreMoves(board, p) {
  const b = board.slice();
  return freeCells(b).map(i => {
    b[i] = p;
    const free = freeCells(b).length;
    const v = winAt(b, i) ? 10 + free + 1 : free === 0 ? 0 : -negamax(b, other(p));
    b[i] = EMPTY;
    return { i, v };
  });
}

/** Cell the computer plays for p at the given level. */
export function aiMove(board, p, level = 'normal', rng = Math.random) {
  const free = freeCells(board);
  if (!free.length || winner(board)) return -1;
  const pick = list => list[Math.floor(rng() * list.length)];

  if (level === 'easy') {
    const win = winningCells(board, p);
    if (win.length && rng() < 0.8) return pick(win);
    const block = winningCells(board, other(p));
    if (block.length && rng() < 0.5) return pick(block);
    return pick(free);
  }

  const scored = scoreMoves(board, p);
  const best = Math.max(...scored.map(m => m.v));
  // Normal sometimes settles for a move that doesn't lose on the spot instead of the best one.
  if (level === 'normal' && rng() < 0.3) {
    const win = winningCells(board, p);
    if (win.length) return pick(win);
    const block = winningCells(board, other(p));
    if (block.length) return pick(block);
    return pick(free);
  }
  return pick(scored.filter(m => m.v === best).map(m => m.i));
}

/** Seeded PRNG for reproducible tests. */
export function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
