// Tutorial pages: the rules on little rows, then a real 6×6 puzzle solved step by step with the
// game's own deduction engine (nextDeduction), all drawn with the real board CSS.
import { generate, nextDeduction, O, X } from './binoxxo.js';
import { caption, el, keycap, pointer, steps } from './tutorial.js';
import { t } from './i18n.js';

const SYM = { [X]: 'X', [O]: 'O' };
const CH = { X, O, '.': 0 };

function miniBoard(stage, cols, rows, size = 24) {
  const board = el('div', 'board', stage);
  board.style.setProperty('--cols', cols);
  board.style.setProperty('--cell-size', `${size}px`);
  const cells = Array.from({ length: cols * rows }, () => el('div', 'cell', board));
  return {
    board,
    cells,
    // values: array of 0/X/O; opts: given Set, bad Set, pop index, hint index
    set(values, { given = new Set(), bad = new Set(), pop = -1, hint = -1, fresh = new Set() } = {}) {
      cells.forEach((c, i) => {
        const v = values[i];
        if (c.textContent !== (SYM[v] || '')) c.textContent = SYM[v] || '';
        c.classList.toggle('x', v === X);
        c.classList.toggle('o', v === O);
        c.classList.toggle('given', given.has(i));
        c.classList.toggle('bad', bad.has(i));
        c.classList.toggle('hinted', i === hint || fresh.has(i));
        if (i === pop) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
      });
    },
  };
}
const parse = s => [...s].map(ch => CH[ch]);
const allIdx = n => new Set([...Array(n).keys()]);

// A rule page: rows of 6 shown as "before", then the forced cells appear.
function ruleScene(stage, rows, label) {
  const lines = rows.map(([before]) => before);
  const b = miniBoard(stage, 6, rows.length, 36);
  const cap = caption(stage);
  const given = new Set();
  lines.forEach((s, r) => [...s].forEach((ch, c) => { if (ch !== '.') given.add(r * 6 + c); }));
  return steps([1.3, 2.2], k => {
    const now = rows.map(([before, after]) => (k ? after : before)).join('');
    const fresh = new Set();
    if (k) [...now].forEach((ch, i) => { if (!given.has(i) && ch !== '.') fresh.add(i); });
    b.set(parse(now), { given, fresh });
    cap.set(k ? label : '');
  });
}

export const pages = [
  {
    title: t('Never three in a row'),
    text: t('Fill every cell with <b>X</b> or <b>O</b>. Never more than <b>two equal symbols</b> next to each other – in a row or a column. So a pair gets the other symbol on both ends, and so does a gap between two equal ones.'),
    scene: stage => ruleScene(stage, [
      ['.XX...', 'OXXO..'],
      ['O.O...', 'OXO...'],
      ['...OO.', '..XOOX'],
    ], t('Pairs and gaps force the other symbol')),
  },
  {
    title: t('Half and half'),
    text: t('Every row and every column holds <b>as many X as O</b> – three of each on a 6×6 grid. Once a line has all its X, the rest are O.'),
    scene: stage => ruleScene(stage, [
      ['X.XO.X', 'XOXOOX'],
      ['O.O..O', 'OXOXXO'],
    ], t('3 X and 3 O per line')),
  },
  {
    title: t('No twins'),
    text: t('No two rows are identical, and no two columns are. If a line could only be finished like another one, it must go the other way.'),
    scene: stage => ruleScene(stage, [
      ['XOXOXO', 'XOXOXO'],
      ['XOXO..', 'XOXOOX'],
    ], t('Can\'t copy the row above')),
  },
  {
    title: t('Solve it'),
    text: t('<b>Click</b> a cell to cycle X → O → empty, <b>right-click</b> to go backwards. Grey cells are given. Every puzzle has exactly <b>one solution</b> and can be solved <b>without guessing</b>.'),
    scene(stage) {
      const p = generate('tutorial', 6, 'easy');
      const given = new Set([...p.givens.keys()].filter(i => p.givens[i]));
      const order = [];
      const cells = Uint8Array.from(p.givens);
      for (let n = 0; n < 36; n++) {
        const i = nextDeduction(cells, 6);
        if (i < 0) break;
        cells[i] = p.solution[i];
        order.push(i);
      }
      const b = miniBoard(stage, 6, 6, 34);
      const ptr = pointer(stage);
      return steps([0.8, ...order.map(() => 0.55), 2.2], k => {
        const v = Uint8Array.from(p.givens);
        order.slice(0, k).forEach(i => { v[i] = p.solution[i]; });
        const last = order[k - 1] ?? -1;
        b.set(v, { given, pop: last });
        if (b.board.classList.contains('done') !== (k > order.length)) b.board.classList.toggle('done', k > order.length);
      }, { ptr, tap: k => (k >= 1 && k <= order.length ? [b.cells[order[k - 1]], { right: p.solution[order[k - 1]] === O }] : null) });
    },
  },
  {
    title: t('Keys & help'),
    text: t('<kbd>←↑→↓</kbd> move, <kbd>X</kbd> <kbd>O</kbd> place, <kbd>⌫</kbd> clears, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo, <kbd>H</kbd> hint. In the ⚙ menu, <b>Highlight rule breaks</b> marks mistakes red. Pick 6×6, 8×8 or 10×10 and Easy to Hard; the <b>seed</b> replays a puzzle.'),
    scene(stage) {
      const b = miniBoard(stage, 6, 2, 36);
      const key = keycap(stage);
      const base = 'XO.XO.' + 'OX.OX.';
      const given = new Set([0, 1, 3, 4, 6, 7, 9, 10]);
      return steps([1, 1, 1.4, 1, 1.4], k => {
        let s = base;
        if (k >= 1) s = s.slice(0, 2) + 'O' + s.slice(3);
        if (k >= 2) s = s.slice(0, 5) + 'O' + s.slice(6);
        if (k >= 3) s = s.slice(0, 5) + '.' + s.slice(6);
        const bad = k === 2 ? new Set([5]) : new Set();
        b.set(parse(s), { given, bad, pop: [-1, 2, 5, 5, -1][k] });
        key.press(['', 'O', 'O', 'Ctrl+Z', ''][k]);
      });
    },
  },
];
