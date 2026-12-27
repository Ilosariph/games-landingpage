// Tutorial pages: little scripted games on a mini board using the real board CSS.
import { caption, chips, el, keycap, pointer, steps } from './tutorial.js';
import { t } from './i18n.js';

const SVG = {
  x: '<svg viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" d="M24 24L76 76"/><path pathLength="1" d="M76 24L24 76"/></svg>',
  o: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle pathLength="1" cx="50" cy="50" r="27" transform="rotate(-90 50 50)"/></svg>',
};

function miniBoard(stage, size = 225) {
  const board = el('div', 'board', stage);
  board.style.setProperty('--bw', `${size}px`);
  board.style.width = `${size}px`;
  board.style.borderRadius = '10px';
  const strike = el('div', '', board);
  strike.outerHTML = '<svg class="strike" viewBox="0 0 3 3" aria-hidden="true"><line/></svg>';
  const cells = Array.from({ length: 9 }, () => el('div', 'cell', board));
  return {
    board,
    cells,
    // marks: string of 9 chars ('x', 'o', '.'); fresh = index that animates in
    set(marks, { fresh = -1, win = null } = {}) {
      cells.forEach((c, i) => {
        const m = marks[i];
        const was = c.dataset.m || '.';
        if (m !== was) {
          c.innerHTML = m === '.' ? '' : SVG[m];
          c.dataset.m = m;
        }
        c.className = `cell${m === '.' ? '' : ` filled ${m}`}${i === fresh ? ' draw last' : ''}${win?.includes(i) ? ' win' : ''}`;
      });
      board.classList.toggle('over', !!win);
      const svg = board.querySelector('.strike');
      svg.classList.toggle('show', !!win);
      if (win) {
        const pt = i => [(i % 3) + 0.5, Math.floor(i / 3) + 0.5];
        const [x1, y1] = pt(win[0]);
        const [x2, y2] = pt(win[2]);
        const len = Math.hypot(x2 - x1, y2 - y1);
        const ex = ((x2 - x1) / len) * 0.38;
        const ey = ((y2 - y1) / len) * 0.38;
        const line = svg.querySelector('line');
        line.setAttribute('x1', x1 - ex);
        line.setAttribute('y1', y1 - ey);
        line.setAttribute('x2', x2 + ex);
        line.setAttribute('y2', y2 + ey);
        line.setAttribute('pathLength', 1);
        line.setAttribute('class', marks[win[0]]);
      }
    },
  };
}

// Plays a move list on the board: [cell, mark] pairs, then holds the end.
function playMoves(stage, moves, { win = null, end = t('Draw'), pace = 0.9 } = {}) {
  const b = miniBoard(stage);
  const ptr = pointer(stage);
  const cap = caption(stage);
  const durations = [0.8, ...moves.map(() => pace), 2.2];
  return steps(durations, k => {
    const marks = Array(9).fill('.');
    moves.slice(0, k).forEach(([i, m]) => { marks[i] = m; });
    const last = k > 0 && k <= moves.length ? moves[k - 1][0] : -1;
    const done = k === moves.length + 1;
    b.set(marks.join(''), { fresh: last, win: done ? win : null });
    cap.set(done ? end : k < moves.length ? t('{name} to move', { name: moves[k][1].toUpperCase() }) : '');
  }, { ptr, tap: k => (k > 0 && k <= moves.length ? b.cells[moves[k - 1][0]] : null) });
}

export const pages = [
  {
    title: t('Three in a row'),
    text: t('Players take turns putting their mark, <b>X</b> or <b>O</b>, into an empty square. The first to get <b>three in a row</b> – across, down or diagonally – wins.'),
    scene: stage => playMoves(stage, [[4, 'x'], [1, 'o'], [0, 'x'], [8, 'o'], [6, 'x'], [2, 'o'], [3, 'x']], { win: [0, 3, 6], end: t('X wins!') }),
  },
  {
    title: t('Block and fork'),
    text: t('Two in a row with the third square empty? <b>Block it</b> before your opponent fills it. Better still, make a <b>fork</b>: two threats at once can\'t both be blocked.'),
    scene: stage => playMoves(stage, [[0, 'x'], [4, 'o'], [8, 'x'], [2, 'o'], [6, 'x'], [3, 'o'], [7, 'x']], { win: [6, 7, 8], end: t('Fork – X wins!') }),
  },
  {
    title: t('Draws'),
    text: t('If all nine squares fill up with no line, it\'s a <b>draw</b>. Played perfectly every game is a draw – the <b>Hard</b> computer never loses. Who starts alternates each game.'),
    scene: stage => playMoves(stage, [[4, 'x'], [0, 'o'], [2, 'x'], [6, 'o'], [3, 'x'], [5, 'o'], [1, 'x'], [7, 'o'], [8, 'x']], { end: t('Draw'), pace: 0.7 }),
  },
  {
    title: t('Ways to play'),
    text: t('Play the <b>computer</b> on Easy, Normal or Hard, pass one device between <b>two players</b>, or play a friend <b>online</b>: create a room and share its 4-letter code or invite link, or use quick match.'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      const c = chips(stage, [`🖥 ${t('vs Computer')}`, `👥 ${t('Same device')}`, `🌐 ${t('Online · room {code}', { code: 'K7QF' })}`]);
      const lv = chips(stage, [t('Easy'), t('Normal'), t('Hard')]);
      return steps([1.4, 0.7, 0.7, 1.4, 1.8], k => {
        c.set(k < 3 ? 0 : k === 3 ? 1 : 2);
        lv.set(k < 3 ? k : -1);
        lv.el.style.visibility = k < 3 ? '' : 'hidden';
      });
    },
  },
  {
    title: t('Keyboard'),
    text: t('Arrow keys move, <kbd>Enter</kbd> places. Or press <kbd>1</kbd>–<kbd>9</kbd> to place straight into a square, left to right, top to bottom. <kbd>?</kbd> opens this guide.'),
    scene(stage) {
      const b = miniBoard(stage);
      const key = keycap(stage);
      const script = [
        ['→', 1, '.........'], ['↓', 4, '.........'], ['Enter', 4, '....x....'],
        ['', 4, 'o...x....'], ['9', 8, 'o...x...x'], ['', 8, 'o...x...x'],
      ];
      return steps([1, 0.8, 0.8, 1, 1, 1.6], k => {
        const [label, cur, marks] = script[k];
        b.set(marks, { fresh: label === 'Enter' || label === '9' ? cur : marks === 'o...x....' ? 0 : -1 });
        b.cells.forEach((c, i) => { c.style.outline = i === cur && k < 5 ? '3px solid var(--accent)' : ''; c.style.outlineOffset = '-5px'; });
        key.press(label);
      });
    },
  },
];
