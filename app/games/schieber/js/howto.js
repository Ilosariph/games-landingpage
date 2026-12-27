// Tutorial pages: small looping scenes built from the real card faces (cards.js).
import { cardHTML, modeIcon } from './cards.js';
import { MODES } from './schieber.js';
import { caption, chips, el, pointer, steps } from './tutorial.js';
import { t } from './i18n.js';

const c = (s, r) => s * 9 + r;
const card = (parent, id, cls = '') => {
  const w = el('div', '', parent, cardHTML(id, { cls }));
  return w.firstElementChild;
};

function row(stage, ids, cls = '') {
  const r = el('div', `tut-cards ${cls}`.trim(), stage);
  return { el: r, cards: ids.map(id => card(r, id)) };
}

export const pages = [
  {
    title: t('Two teams of two'),
    text: t('Four players; your <b>partner sits opposite</b>. Everyone gets 9 of the 36 Swiss cards – Eicheln, Schellen, Rosen and Schilten, from 6 up to Ass. Play goes <b>counter-clockwise</b>. Online, empty seats are filled with bots.'),
    scene(stage) {
      stage.classList.add('tut-table');
      const names = [t('You'), t('Right'), t('Partner'), t('Left')];
      const seats = names.map((n, i) => el('div', `tut-seat p${i} ${i % 2 ? 'b' : 'a'}`, stage, n));
      const cap = caption(stage);
      return steps([1.1, 1.1, 1.1, 1.1, 1.4], i => {
        seats.forEach((s, k) => s.classList.toggle('on', i < 4 ? k === i : k % 2 === 0));
        cap.set(i < 4 ? t('{name} plays', { name: names[i] }) : t('You + partner = one team'));
      });
    },
  },
  {
    title: t('Pick trump – or push'),
    text: t('The chooser names trump: one of the four suits, <b>Obenabe</b> (no trump, high cards win) or <b>Undenufe</b> (no trump, low cards win). With a weak hand say <b>Schieben</b> – your partner must choose instead. The chooser always leads the first trick.'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      const ch = chips(stage, [...MODES.map((m, i) => `${modeIcon(i, 'si inl')} ${m}`), 'Schieben']);
      const cap = caption(stage);
      return steps([0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 1.6], i => {
        ch.set(i);
        cap.set(i === 6 ? t('Partner chooses instead') : i >= 4 ? t('no trump') : t('trump suit'));
      });
    },
  },
  {
    title: t('Follow suit'),
    text: t('You must follow the led suit if you can – but you may <b>always trump in</b>. Not allowed: undertrumping a trump already in the trick (unless you hold only trumps). The trump Under, the <b>Puur</b>, never has to be played.'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      const trick = row(stage, [c(0, 8), c(0, 4)], 'tut-trick');
      const hand = row(stage, [c(0, 0), c(2, 1), c(1, 7), c(3, 6)], 'tut-hand');
      const ptr = pointer(stage);
      const cap = caption(stage);
      const legal = [0, 1];
      return steps([1.6, 1.6, 1.8], i => {
        hand.cards.forEach((h, k) => { h.classList.toggle('nope', !legal.includes(k)); h.classList.toggle('lift', i > 0 && k === i - 1); });
        cap.set([t('Eicheln led · Rosen trump'), t('Follow with Eicheln…'), t('…or trump in with Rosen')][i]);
      }, { ptr, tap: i => (i > 0 ? hand.cards[i - 1] : null) });
    },
  },
  {
    title: t('Card order and points'),
    text: t('In trump: <b>Under 20</b>, <b>9 (Nell) 14</b>, Ass 11, König 4, Ober 3, 10 10 – and they rank Under, 9, Ass, König, Ober, 10, 8, 7, 6. Other suits: Ass 11, 10 10, König 4, Ober 3, Under 2. Last trick +5 – that makes <b>157</b> per hand, 257 for taking all nine (Match).'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      const r = row(stage, [c(2, 5), c(2, 3), c(2, 8), c(2, 7), c(2, 6), c(2, 4)], 'tut-row');
      const pts = [20, 14, 11, 4, 3, 10];
      const cap = caption(stage);
      return steps([0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1.4], i => {
        r.cards.forEach((x, k) => x.classList.toggle('lift', k === i));
        cap.set(i < 6 ? `${['Under', 'Nell', 'Ass', 'König', 'Ober', 'Banner'][i]} · ${t('{n} points', { n: pts[i] })}` : t('Rosen trump, strongest first'));
      });
    },
  },
  {
    title: t('Weis and Stöck'),
    text: t('Before your first card, tick the melds you want to declare (<b>Weisen?</b> above your hand); they are shown after the first trick: <b>3 in a row 20</b>, 4 → 50, 5 → 100…, <b>four Unders 200</b>, four 9s 150, four Ass/König/Ober/10 100. Only the team with the best single Weis scores. König + Ober of trump = <b>Stöck</b>, 20.'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      const a = row(stage, [c(1, 1), c(1, 2), c(1, 3), c(1, 4)], 'tut-row');
      const b = row(stage, [c(0, 5), c(1, 5), c(2, 5), c(3, 5)], 'tut-row');
      const cap = caption(stage);
      return steps([1.6, 1.6], i => {
        a.el.style.opacity = i === 0 ? 1 : 0.3;
        b.el.style.opacity = i === 1 ? 1 : 0.3;
        cap.set(i === 0 ? t('4 in a row · 50') : t('four Unders · 200'));
      });
    },
  },
  {
    title: t('Race to the target'),
    text: t('Points add up hand by hand – the first team to reach <b>1000</b> wins. In the <b>2500</b> game Schellen and Schilten count double, Obenabe and Undenufe triple. Tap <b>Tafel</b> during a game for the score sheet. Drag a card sideways to rearrange your hand. Keys: <kbd>1</kbd>–<kbd>9</kbd> play a card, <kbd>?</kbd> opens this help.'),
    scene(stage) {
      stage.style.flexDirection = 'column';
      const ch = chips(stage, ['Eicheln ×1', 'Rosen ×1', 'Schellen ×2', 'Schilten ×2', 'Obenabe ×3', 'Undenufe ×3']);
      const cap = caption(stage);
      return steps([0.9, 0.9, 0.9, 0.9, 0.9, 0.9], i => {
        ch.set(i);
        cap.set(t('2500 game multipliers'));
      });
    },
  },
];
