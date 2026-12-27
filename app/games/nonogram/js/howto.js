// Tutorial pages: a 5×5 heart solved step by step on a mini puzzle table using the real CSS.
import { getGroups } from './nonogram.js';
import { caption, el, keycap, pointer, steps } from './tutorial.js';
import { t } from './i18n.js';

const SOL = ['.#.#.', '#####', '#####', '.###.', '..#..'].map(r => [...r].map(ch => (ch === '#' ? 1 : 0)));
const N = 5;
const col = (g, c) => g.map(row => row[c]);
const ROW_CLUES = SOL.map(getGroups);
const COL_CLUES = SOL[0].map((_, c) => getGroups(col(SOL, c)));
const FILL = 1;
const MARK = 2;

// Solving order: whole rows first, then the columns, then crosses for the empties.
const cells = (pairs, v) => pairs.map(([r, c]) => [r, c, v]);
const SOLVE = [
  ...cells([[1, 0], [1, 1], [1, 2], [1, 3], [1, 4]], FILL),
  ...cells([[2, 0], [2, 1], [2, 2], [2, 3], [2, 4]], FILL),
  ...cells([[0, 1], [3, 1]], FILL),
  ...cells([[0, 3], [3, 3]], FILL),
  ...cells([[3, 2], [4, 2]], FILL),
  ...cells([[0, 0], [0, 2], [0, 4], [3, 0], [3, 4], [4, 0], [4, 1], [4, 3], [4, 4]], MARK),
];

function miniPuzzle(stage, size = 38) {
  const wrap = el('div', '', stage);
  wrap.style.setProperty('--cell-size', `${size}px`);
  const maxCol = Math.max(...COL_CLUES.map(c => c.length));
  let html = '<table class="puzzle-table">';
  for (let ci = 0; ci < maxCol; ci++) {
    html += '<tr><td style="border:none"></td>';
    for (let c = 0; c < N; c++) {
      const idx = ci - (maxCol - COL_CLUES[c].length);
      html += `<td class="col-clue-cell"><div class="col-clue-inner"><span class="clue-num" data-c="${c}">${idx >= 0 ? COL_CLUES[c][idx] : ''}</span></div></td>`;
    }
    html += '</tr>';
  }
  for (let r = 0; r < N; r++) {
    html += `<tr><td class="row-clue-cell"><div class="row-clue-inner">${ROW_CLUES[r].map(v => `<span class="clue-num" data-r="${r}">${v}</span>`).join('')}</div></td>`;
    for (let c = 0; c < N; c++) {
      let cls = 'cell';
      if (c === 0) cls += ' thick-left';
      if (r === 0) cls += ' thick-top';
      if (c === N - 1) cls += ' thick-right';
      if (r === N - 1) cls += ' thick-bottom';
      html += `<td class="${cls}"></td>`;
    }
    html += '</tr>';
  }
  wrap.innerHTML = `${html}</table>`;
  const tds = [...wrap.querySelectorAll('td.cell')];
  const at = (r, c) => tds[r * N + c];
  return {
    at,
    // grid of 0/1/2; errors: Set of "r,c"; hi: highlighted row/col clue
    set(grid, { errors = new Set(), hi = null } = {}) {
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const td = at(r, c);
          td.classList.toggle('filled', grid[r][c] === FILL);
          td.classList.toggle('marked', grid[r][c] === MARK);
          td.classList.toggle('cell-error', errors.has(`${r},${c}`));
        }
      }
      const filled = grid.map(row => row.map(v => (v === FILL ? 1 : 0)));
      wrap.querySelectorAll('.clue-num').forEach(s => {
        const r = s.dataset.r;
        const c = s.dataset.c;
        const line = r != null ? filled[r] : col(filled, +c);
        const want = r != null ? ROW_CLUES[r] : COL_CLUES[c];
        s.classList.toggle('done', getGroups(line).join() === want.join());
        const on = hi && ((hi.r != null && hi.r === +r) || (hi.c != null && hi.c === +c));
        s.style.color = on ? 'var(--accent)' : '';
      });
    },
  };
}
// Dragging: the finger follows cell to cell, quicker and evenly.
const drag = ptr => { ptr.el.style.transition = 'left 0.22s linear, top 0.22s linear'; };
const empty = () => Array.from({ length: N }, () => Array(N).fill(0));
function gridAfter(moves) {
  const g = empty();
  for (const [r, c, v] of moves) g[r][c] = v;
  return g;
}

export const pages = [
  {
    title: t('Read the clues'),
    text: t('Fill squares to reveal a hidden picture. The numbers next to each row and above each column give the <b>runs of filled squares</b> in that line, in order, with at least one empty square between them. A clue turns grey once its line matches.'),
    scene(stage) {
      const p = miniPuzzle(stage);
      const ptr = pointer(stage);
      const cap = caption(stage);
      const row1 = SOLVE.slice(0, 5);
      drag(ptr);
      return steps([1.4, 0.3, 0.3, 0.3, 0.3, 0.3, 2.2], k => {
        const moves = k === 0 ? [] : row1.slice(0, k);
        p.set(gridAfter(moves), { hi: { r: 1 } });
        cap.set(k === 0 ? t('“5” in a row of 5: fill them all') : k === 6 ? t('Row done – its clue greys out') : '');
      }, { ptr, lead: 0.25, tap: k => (k > 0 && k < 6 ? [p.at(1, k - 1), { press: k === 1 }] : null) });
    },
  },
  {
    title: t('Solve by logic'),
    text: t('<b>Tap</b> a square to fill it, or <b>drag</b> across a row or column to fill several at once. Combine row and column clues to work out every square – no guessing needed.'),
    scene(stage) {
      const p = miniPuzzle(stage);
      const ptr = pointer(stage);
      const cap = caption(stage);
      const fills = SOLVE.filter(m => m[2] === FILL);
      drag(ptr);
      const starts = new Set([0, 5, 10, 12, 14]); // first cell of each drag
      return steps([0.6, ...fills.map(() => 0.3), 2.4], k => {
        const moves = fills.slice(0, k);
        p.set(gridAfter(moves));
        cap.set(k > fills.length ? t('Solved!') : '');
      }, { ptr, lead: 0.25, tap: k => (fills[k - 1] ? [p.at(fills[k - 1][0], fills[k - 1][1]), { press: starts.has(k - 1) }] : null) });
    },
  },
  {
    title: t('Cross out empties'),
    text: t('Mark squares you know are empty with an <b>×</b>: switch the slider under the puzzle to × (or press <kbd>X</kbd>, back to filling with <kbd>F</kbd>). In Lives mode finished lines get their crosses automatically; otherwise the ⚙ menu does it.'),
    scene(stage) {
      const p = miniPuzzle(stage);
      const ptr = pointer(stage);
      const key = keycap(stage);
      const fills = SOLVE.filter(m => m[2] === FILL);
      const marks = SOLVE.filter(m => m[2] === MARK);
      return steps([1, ...marks.map(() => 0.55), 2], k => {
        p.set(gridAfter([...fills, ...marks.slice(0, k)]));
        key.press(k === 0 ? 'X' : '');
      }, { ptr, tap: k => (marks[k - 1] ? [p.at(marks[k - 1][0], marks[k - 1][1]), { right: true }] : null) });
    },
  },
  {
    title: t('Lives mode'),
    text: t('In <b>Lives mode</b> (default) every move is checked: a wrong square flashes red and costs one of your <b>three hearts</b>. <b>Standard mode</b> (⚙ menu) checks nothing – any picture that fits all clues wins.'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      stage.style.gap = '0.3rem';
      const hearts = el('div', '', stage);
      Object.assign(hearts.style, { color: 'var(--accent)', letterSpacing: '0.2em', fontSize: '1rem' });
      const p = miniPuzzle(stage, 30);
      const ptr = pointer(stage);
      const base = SOLVE.slice(0, 10);
      return steps([1, 1.8, 1.4], k => {
        hearts.innerHTML = [0, 1, 2].map(i => `<span style="opacity:${k >= 1 && i === 2 ? 0.2 : 1}">♥</span>`).join('');
        const wrong = k === 1;
        p.set(gridAfter(base), { errors: wrong ? new Set(['0,0']) : new Set() });
      }, { ptr, tap: k => (k === 1 ? p.at(0, 0) : null) });
    },
  },
  {
    title: t('Sizes & seeds'),
    text: t('Pick 5×5, 10×10, 15×15 or a custom size up to 50×50. Every puzzle has a <b>seed</b> – type one in to share or replay it; <b>Retry</b> restarts the same puzzle, <b>New</b> deals another. <kbd>?</kbd> opens this guide.'),
    scene(stage) {
      const p = miniPuzzle(stage, 32);
      const cap = caption(stage);
      return steps([0.8, 2.4], k => {
        p.set(k ? SOL.map(row => row.map(v => (v ? FILL : 0))) : empty());
        cap.set(k ? `${t('seed')}: ${t('heart')} · 5×5` : '');
      });
    },
  },
];
