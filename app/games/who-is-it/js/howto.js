// Tutorial pages: a short scripted game on a mini board of real portraits (faces.js) and board CSS.
import { face } from './faces.js';
import { hashSeed, makeRoster, mulberry32, QUESTIONS } from './who-is-it.js';
import { caption, chips, el, pointer, steps } from './tutorial.js';
import { t } from './i18n.js';

const N = 12;
let cached = null;
// A fixed little roster, the secret and a question path that narrows it down to one.
function script() {
  if (cached) return cached;
  const roster = makeRoster(mulberry32(hashSeed('tutorial'))).slice(0, N);
  const secret = 7;
  let cands = roster.map((_, i) => i);
  const path = [];
  while (cands.length > 1 && path.length < 5) {
    let best = null;
    for (const q of QUESTIONS) {
      if (path.some(p => p.q === q)) continue;
      const yes = cands.filter(i => q.test(roster[i])).length;
      if (!yes || yes === cands.length) continue;
      const score = Math.abs(cands.length - 2 * yes);
      if (!best || score < best.score) best = { q, score };
    }
    if (!best) break;
    const ans = best.q.test(roster[secret]);
    cands = cands.filter(i => best.q.test(roster[i]) === ans);
    path.push({ q: best.q, ans, left: cands.slice() });
  }
  cached = { roster, secret, path };
  return cached;
}

function miniBoard(stage, roster) {
  const board = el('div', 'board', stage);
  Object.assign(board.style, { width: 'min(390px, 100%)', gridTemplateColumns: 'repeat(6, 1fr)', gap: '4px' });
  const cards = roster.map(c => {
    const b = el('div', 'card', board, `<span class="face">${face(c)}</span><span class="nm">${c.name}</span>`);
    b.querySelector('.nm').style.fontSize = '0.62rem';
    return b;
  });
  return {
    board,
    cards,
    set(up, { found = -1, guessing = false } = {}) {
      cards.forEach((c, i) => {
        c.classList.toggle('down', !up.has(i) && i !== found);
        c.classList.toggle('found', i === found);
      });
      board.classList.toggle('guessing', guessing);
    },
  };
}

function question(stage) {
  const row = el('div', '', stage);
  Object.assign(row.style, { display: 'flex', gap: '0.4rem', alignItems: 'center', minHeight: '1.8rem' });
  const chip = el('span', 'chip active', row);
  chip.style.border = '1.5px solid var(--accent)';
  const ans = el('b', '', row);
  ans.style.fontSize = '0.8rem';
  return {
    set(q, a) {
      row.style.visibility = q ? '' : 'hidden';
      if (!q) return;
      chip.textContent = t(q.text);
      ans.textContent = a == null ? '' : a ? t('Yes') : t('No');
      ans.style.color = a ? 'var(--ok)' : 'var(--bad)';
    },
    chip,
  };
}

export const pages = [
  {
    title: t('Ask yes/no questions'),
    text: t('You both get a secret person from the same board. Take turns asking <b>one yes/no question</b> about the other\'s person – hair, glasses, hat, shirt colour… The game answers truthfully and <b>flips down</b> everyone who no longer fits.'),
    scene(stage) {
      const { roster, path } = script();
      stage.style.flexDirection = 'column';
      stage.style.gap = '0.5rem';
      const q = question(stage);
      const b = miniBoard(stage, roster);
      const ptr = pointer(stage);
      const all = new Set(roster.map((_, i) => i));
      const qs = path.slice(0, -1).length ? path.slice(0, -1) : path;
      const d = [0.8];
      qs.forEach(() => d.push(1.1, 1.4));
      d.push(1.5);
      return steps(d, k => {
        const n = Math.floor((k - 1) / 2); // question index
        const answered = k > 0 && (k - 1) % 2 === 1;
        const upTo = answered ? n + 1 : Math.max(0, n);
        const up = upTo ? new Set(qs[upTo - 1].left) : all;
        b.set(k === d.length - 1 ? new Set(qs.at(-1).left) : up);
        if (k === 0 || k === d.length - 1) { q.set(k ? qs.at(-1).q : null, k ? qs.at(-1).ans : null); return; }
        q.set(qs[n].q, answered ? qs[n].ans : null);
      }, { ptr, tap: k => (k > 0 && k < d.length - 1 && (k - 1) % 2 === 0 ? q.chip : null) });
    },
  },
  {
    title: t('Make your guess'),
    text: t('On your turn you can <b>guess</b> instead: tap “Guess…”, then the face. Right and you <b>win</b> – wrong and you <b>lose</b> on the spot, so be sure. Whoever finds the other\'s person first wins.'),
    scene(stage) {
      const { roster, secret, path } = script();
      stage.style.flexDirection = 'column';
      stage.style.gap = '0.5rem';
      const top = el('div', '', stage);
      Object.assign(top.style, { display: 'flex', gap: '0.4rem', alignItems: 'center', minHeight: '1.8rem' });
      const gb = el('span', 'chip', top, t('Guess…'));
      gb.style.border = '1.5px solid var(--line)';
      const msg = el('b', '', top);
      msg.style.fontSize = '0.8rem';
      const b = miniBoard(stage, roster);
      const ptr = pointer(stage);
      const left = new Set(path.length > 1 ? path.at(-2).left : [secret, (secret + 1) % N]);
      const last = new Set([secret]);
      return steps([1.2, 1, 1, 1.1, 2.2], k => {
        const up = k === 0 ? left : last;
        b.set(up, { guessing: k === 2, found: k >= 4 ? secret : -1 });
        gb.classList.toggle('active', k === 2 || k === 3);
        msg.textContent = k === 0 ? t('{n} left – one more question', { n: left.size }) : k === 1 ? t('Only one left!') : k >= 3 ? t('Is it {name}?', { name: roster[secret].name }) + (k === 4 ? ` ${t('Right – you win!')}` : '') : '';
        msg.style.color = k === 4 ? 'var(--ok)' : '';
      }, { ptr, tap: k => [null, null, gb, b.cards[secret], null][k] });
    },
  },
  {
    title: t('Flip by hand'),
    text: t('Faces flip down automatically after each answer. Prefer to do it yourself? Turn off <b>Flip faces automatically</b> under the questions and <b>tap a face</b> to flip it – tap again to stand it back up.'),
    scene(stage) {
      const { roster } = script();
      const b = miniBoard(stage, roster);
      const ptr = pointer(stage);
      const order = [0, 3, 8, 10, 3];
      return steps([0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1.2], k => {
        const up = new Set(roster.map((_, i) => i));
        order.slice(0, k).forEach(i => (up.has(i) ? up.delete(i) : up.add(i)));
        b.set(up);
      }, { ptr, tap: k => (k > 0 && k <= order.length ? b.cards[order[k - 1]] : null) });
    },
  },
  {
    title: t('Ways to play'),
    text: t('Play the <b>computer</b> on Easy, Normal or Hard, or a friend <b>online</b>: create a room and share its 4-letter code or invite link, or use quick match. Every game deals a fresh board of faces.'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      const c = chips(stage, [`🖥 ${t('vs Computer')}`, `🌐 ${t('Online · room {code}', { code: 'K7QF' })}`]);
      const lv = chips(stage, [t('Easy'), t('Normal'), t('Hard')]);
      return steps([1.4, 0.7, 0.7, 2], k => {
        c.set(k < 3 ? 0 : 1);
        lv.set(k < 3 ? k : -1);
        lv.el.style.visibility = k < 3 ? '' : 'hidden';
      });
    },
  },
];
