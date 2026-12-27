// Tutorial pages: little scripted table scenes with the real card markup + CSS (cards glide via
// the same transform transition as in the game).
import { isRed, RANKS, rankOf, SUITS, suitOf } from './solitaire.js';
import { caption, el, keycap, pointer, steps } from './tutorial.js';
import { t } from './i18n.js';

const SP = 0, HE = 1, DI = 2, CL = 3;
const C = (rank, suit) => suit * 13 + rank - 1;
const CW = 52;
const CH = 73;
const GAP = 11;

function cardEl(board, id) {
  const e = el('div', `card${isRed(id) ? ' red' : ''}`, board);
  const rank = RANKS[rankOf(id) - 1];
  const suit = SUITS[suitOf(id)];
  const center = rankOf(id) > 10 ? `<span class="pip court">${rank}<i>${suit}</i></span>` : `<span class="pip">${suit}</span>`;
  e.innerHTML = `<div class="face"><span class="corner">${rank}<i>${suit}</i></span>${center}<span class="corner br">${rank}<i>${suit}</i></span></div><div class="back"></div>`;
  return e;
}

// layout: { pileName: { c, row, label? } }; set(state) where state = { pileName: { cards: [ids], down: n } }
function miniTable(stage, layout, cols) {
  const board = el('div', 'board', stage);
  board.style.setProperty('--cw', `${CW}px`);
  board.style.setProperty('--ch', `${CH}px`);
  board.style.width = `${cols * (CW + GAP) - GAP}px`;
  const top = Object.values(layout).some(p => !p.row) ? CH + GAP * 2 : 0;
  board.style.height = `${top + CH + CH * 0.27 * 3}px`;
  const slotXY = p => [p.c * (CW + GAP), p.row ? top : 0];
  for (const p of Object.values(layout)) {
    const s = el('div', `slot${p.stock ? ' stock' : ''}`, board, p.label ?? '');
    const [x, y] = slotXY(p);
    s.style.transform = `translate(${x}px, ${y}px)`;
  }
  const cards = new Map();
  return {
    card: id => cards.get(id),
    slot: name => board.children[Object.keys(layout).indexOf(name)],
    set(state) {
      const seen = new Set();
      for (const [name, { cards: ids, down = 0, fan = true }] of Object.entries(state)) {
        const p = layout[name];
        const [x, y0] = slotXY(p);
        let y = y0;
        ids.forEach((id, i) => {
          let e = cards.get(id);
          if (!e) { e = cardEl(board, id); cards.set(id, e); }
          seen.add(id);
          e.classList.toggle('up', i >= down);
          e.style.transform = `translate(${x}px, ${y}px)`;
          e.style.zIndex = (p.row ? 100 : 10) + i;
          if (p.row && fan) y += i < down ? CH * 0.12 : CH * 0.27;
        });
      }
      for (const [id, e] of cards) e.hidden = !seen.has(id);
    },
  };
}

export const pages = [
  {
    title: t('Build down'),
    text: t('Move face-up cards onto the seven columns in <b>descending order</b> with <b>alternating colours</b> – a red 7 on a black 8. You can move a whole run at once; the card underneath turns face up.'),
    scene(stage) {
      const tb = miniTable(stage, { a: { c: 0, row: 1 }, b: { c: 1, row: 1 }, d: { c: 2, row: 1 }, e: { c: 3, row: 1 } }, 4);
      const ptr = pointer(stage);
      const cap = caption(stage);
      const s8 = C(8, SP), h7 = C(7, HE), c6 = C(6, CL), d4 = C(4, DI), x = C(12, DI), y = C(2, CL);
      return steps([1, 1.2, 1.2, 1.8], k => {
        const st = {
          a: { cards: [x, s8], down: 1 },
          b: { cards: [y, h7], down: 1 },
          d: { cards: [c6] },
          e: { cards: [d4] },
        };
        if (k >= 1) { st.a.cards.push(h7); st.b = { cards: [y], down: k >= 1 ? 0 : 1 }; }
        if (k >= 2) { st.a.cards.push(c6); st.d.cards = []; }
        tb.set(st);
        cap.set([t('Tap a card: it jumps to the best spot'), t('Red 7 on black 8'), t('Black 6 on red 7'), t('Drag works too')][k]);
      }, { ptr, tap: k => [null, tb.card(h7), tb.card(c6), null][k] });
    },
  },
  {
    title: t('Foundations'),
    text: t('The four piles top right collect each suit <b>from Ace up to King</b>. Get all 52 cards there to win. Aces and twos are best moved up straight away.'),
    scene(stage) {
      const layout = { f0: { c: 2, row: 0, label: 'A' }, f1: { c: 3, row: 0, label: 'A' }, a: { c: 0, row: 1 }, b: { c: 1, row: 1 }, d: { c: 2, row: 1 }, e: { c: 3, row: 1 } };
      const tb = miniTable(stage, layout, 4);
      const ptr = pointer(stage);
      const aH = C(1, HE), h2 = C(2, HE), h3 = C(3, HE), aS = C(1, SP), k9 = C(9, CL), q = C(5, DI);
      const script = [aH, h2, aS, h3];
      return steps([0.9, 0.9, 0.9, 0.9, 1.8], k => {
        const done = script.slice(0, k);
        const on = id => !done.includes(id);
        tb.set({
          f0: { cards: [aH, h2, h3].filter(id => done.includes(id)) },
          f1: { cards: [aS].filter(id => done.includes(id)) },
          a: { cards: [k9, aH].filter(on) },
          b: { cards: [q, h2].filter(on) },
          d: { cards: [aS].filter(on) },
          e: { cards: [h3].filter(on) },
        });
      }, { ptr, tap: k => (k >= 1 && k <= script.length ? tb.card(script[k - 1]) : null) });
    },
  },
  {
    title: t('Stock & waste'),
    text: t('Stuck? <b>Tap the stock</b> (top left) to turn cards onto the waste pile – one at a time, or three with <b>Draw 3</b>. The top waste card can be played. An empty stock turns the waste back over (↻), as often as you like.'),
    scene(stage) {
      const tb = miniTable(stage, { s: { c: 0, row: 0, stock: true }, w: { c: 1, row: 0 }, a: { c: 3, row: 1 } }, 4);
      const ptr = pointer(stage);
      const stock = [C(4, CL), C(9, HE), C(11, SP)];
      const s10 = C(10, SP);
      return steps([0.9, 0.9, 0.9, 1.6], k => {
        const turned = stock.slice(stock.length - Math.min(k, 2));
        const left = stock.slice(0, stock.length - Math.min(k, 2));
        const waste = turned.slice().reverse();
        const st = { s: { cards: left, down: left.length, fan: false }, w: { cards: waste }, a: { cards: [s10] } };
        if (k === 3) { st.w.cards = waste.filter(id => id !== C(9, HE)); st.a.cards = [s10, C(9, HE)]; }
        tb.set(st);
      }, { ptr, tap: k => [null, tb.slot('s'), tb.slot('s'), tb.card(C(9, HE))][k] });
    },
  },
  {
    title: t('Empty columns'),
    text: t('Only a <b>King</b> (or a run starting with one) may fill an empty column. Free up columns to untangle long face-down stacks.'),
    scene(stage) {
      const tb = miniTable(stage, { a: { c: 0, row: 1, label: 'K' }, b: { c: 1, row: 1 }, d: { c: 2, row: 1 } }, 3);
      const ptr = pointer(stage);
      const kH = C(13, HE), qS = C(12, SP), x = C(3, DI), y = C(6, SP);
      return steps([1.1, 1.2, 1.8], k => {
        const st = { a: { cards: [] }, b: { cards: [x, y, kH, qS], down: 2 }, d: { cards: [] } };
        if (k >= 1) { st.a.cards = [kH, qS]; st.b = { cards: [x, y], down: k >= 1 ? 1 : 2 }; }
        tb.set(st);
      }, { ptr, tap: k => (k === 1 ? tb.card(kH) : null) });
    },
  },
  {
    title: t('Help & seeds'),
    text: t('<kbd>Z</kbd> undo (unlimited), <kbd>H</kbd> hint, <kbd>D</kbd> draw. Once every card is face up the game plays itself out. Each deal has a <b>seed</b>: <b>Retry</b> replays it, <b>New</b> deals another, or type a seed to share it.'),
    scene(stage) {
      const tb = miniTable(stage, { s: { c: 0, row: 0, stock: true }, w: { c: 1, row: 0 }, a: { c: 2, row: 1 }, b: { c: 3, row: 1 } }, 4);
      const key = keycap(stage);
      const h8 = C(8, HE), s9 = C(9, SP), st = [C(2, DI), C(5, CL)];
      return steps([1, 1, 1, 1, 1.2], k => {
        const drawn = k >= 1 && k !== 2;
        tb.set({
          s: { cards: drawn ? st.slice(0, 1) : st, down: drawn ? 1 : 2, fan: false },
          w: { cards: drawn ? [st[1]] : [] },
          a: { cards: [s9] },
          b: { cards: [h8] },
        });
        const c = tb.card(h8);
        c.classList.toggle('hint', k === 3);
        key.press(['', 'D', 'Z', 'H', ''][k]);
      });
    },
  },
];
