// Pure game logic, imported by both the browser and the server (no DOM, no Node APIs).
// Each game deals a fresh roster of 24 generated characters. Both players get a secret
// character from it and take turns asking yes/no questions about the other's secret; the
// answer is computed from the character's traits, so nobody can answer wrongly. A correct
// guess wins, a wrong guess loses.

export const LEVELS = ['easy', 'normal', 'hard'];
export const ROSTER_SIZE = 24;
export const MAX_TURNS = 100; // safety net against endless games → draw

export const GENDERS = ['woman', 'man'];
export const HAIR = ['black', 'brown', 'blonde', 'red', 'grey'];
export const LENGTHS = ['bald', 'short', 'long'];
export const FACIAL = ['none', 'moustache', 'beard'];
export const SHIRTS = ['red', 'blue', 'green', 'yellow'];
export const SKINS = 4; // cosmetic only, never asked about
export const HATS = 3; // hat colours, cosmetic

export const NAMES = {
  woman: [
    'Ada', 'Alma', 'Cleo', 'Dora', 'Edda', 'Eva', 'Fleur', 'Greta', 'Hanna', 'Ines', 'Juna', 'Kira', 'Lina',
    'Lotte', 'Mara', 'Mia', 'Nora', 'Olga', 'Pia', 'Rosa', 'Sina', 'Tess', 'Uma', 'Vera', 'Yara', 'Zoe',
  ],
  man: [
    'Basil', 'Bram', 'Dario', 'Emil', 'Finn', 'Gus', 'Hugo', 'Ivo', 'Jan', 'Jonas', 'Kurt', 'Leon', 'Lio',
    'Max', 'Milo', 'Nils', 'Otto', 'Pim', 'Remo', 'Sami', 'Theo', 'Tom', 'Ugo', 'Vito', 'Wim', 'Zeno',
  ],
};
// Questions, grouped for the picker. `short` is the chip label, `text` the full question.
const cap = s => s[0].toUpperCase() + s.slice(1);
export const QUESTIONS = [
  { id: 'woman', group: 'Person', short: 'Woman', text: 'Is your person a woman?', test: c => c.gender === 'woman' },
  { id: 'man', group: 'Person', short: 'Man', text: 'Is your person a man?', test: c => c.gender === 'man' },
  ...HAIR.map(h => ({ id: `hair:${h}`, group: 'Hair colour', short: cap(h), text: `Does your person have ${h} hair?`, test: c => c.length !== 'bald' && c.hair === h })),
  { id: 'bald', group: 'Hair style', short: 'Bald', text: 'Is your person bald?', test: c => c.length === 'bald' },
  { id: 'short', group: 'Hair style', short: 'Short', text: 'Does your person have short hair?', test: c => c.length === 'short' },
  { id: 'long', group: 'Hair style', short: 'Long', text: 'Does your person have long hair?', test: c => c.length === 'long' },
  { id: 'straight', group: 'Hair style', short: 'Straight', text: 'Does your person have straight hair?', test: c => c.length !== 'bald' && !c.curly },
  { id: 'curly', group: 'Hair style', short: 'Curly', text: 'Does your person have curly hair?', test: c => c.length !== 'bald' && c.curly },
  { id: 'beard', group: 'Facial hair', short: 'Beard', text: 'Does your person have a beard?', test: c => c.facial === 'beard' },
  { id: 'moustache', group: 'Facial hair', short: 'Moustache', text: 'Does your person have a moustache only?', test: c => c.facial === 'moustache' },
  ...HAIR.map(h => ({ id: `facial:${h}`, group: 'Beard colour', short: cap(h), text: `Does your person have a ${h} beard or moustache?`, test: c => c.facial !== 'none' && c.whiskers === h })),
  { id: 'glasses', group: 'Face', short: 'Glasses', text: 'Does your person wear glasses?', test: c => c.glasses },
  { id: 'smile', group: 'Face', short: 'Smiling', text: 'Is your person smiling?', test: c => c.smile },
  { id: 'hat', group: 'Extras', short: 'Hat', text: 'Does your person wear a hat?', test: c => c.hat >= 0 },
  { id: 'earrings', group: 'Extras', short: 'Earrings', text: 'Does your person wear earrings?', test: c => c.earrings },
  ...SHIRTS.map(s => ({ id: `shirt:${s}`, group: 'Shirt', short: cap(s), text: `Does your person wear a ${s} shirt?`, test: c => c.shirt === s })),
];
export const QUESTION = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));

// ── Seeded randomness (used for daily/test determinism; the server passes Math.random) ──

export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
function weighted(pairs, rng) {
  let r = rng() * pairs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of pairs) if ((r -= w) < 0) return v;
  return pairs[pairs.length - 1][0];
}
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function randomCharacter(rng) {
  const gender = pick(GENDERS, rng);
  const man = gender === 'man';
  const length = man ? weighted([['bald', 2], ['short', 5], ['long', 1.6]], rng) : weighted([['short', 2.5], ['long', 5]], rng);
  const hair = pick(HAIR, rng);
  const facial = man ? weighted([['none', 2.5], ['moustache', 2], ['beard', 3]], rng) : 'none';
  return {
    gender,
    hair,
    length,
    curly: length !== 'bald' && rng() < 0.35,
    hat: length !== 'bald' && rng() < 0.22 ? Math.floor(rng() * HATS) : -1,
    glasses: rng() < 0.3,
    facial,
    // Facial hair usually matches the hair; bald men get any colour.
    whiskers: facial === 'none' ? null : length !== 'bald' && rng() < 0.6 ? hair : pick(HAIR, rng),
    earrings: rng() < (man ? 0.15 : 0.45),
    smile: rng() < 0.5,
    shirt: pick(SHIRTS, rng),
    skin: Math.floor(rng() * SKINS),
  };
}

const traitKey = c => QUESTIONS.map(q => (q.test(c) ? 1 : 0)).join('');

/** 24 characters that every question set can tell apart, with no question nearly useless. */
export function makeRoster(rng) {
  for (;;) {
    const keys = new Set();
    const roster = [];
    while (roster.length < ROSTER_SIZE) {
      const c = randomCharacter(rng);
      const k = traitKey(c);
      if (keys.has(k)) continue;
      keys.add(k);
      roster.push(c);
    }
    const balanced = QUESTIONS.every(q => {
      const yes = roster.filter(q.test).length;
      return yes >= 2 && yes <= ROSTER_SIZE - 2;
    });
    if (!balanced) continue;
    const pools = { woman: shuffle(NAMES.woman.slice(), rng), man: shuffle(NAMES.man.slice(), rng) };
    return roster.map(c => ({ ...c, name: pools[c.gender].pop() })).sort((a, b) => a.name.localeCompare(b.name));
  }
}

// ── Game contract used by server/rooms.js and main.js ──

export function newGame(starter = 0, rng = Math.random) {
  const roster = makeRoster(rng);
  const a = Math.floor(rng() * ROSTER_SIZE);
  let b = Math.floor(rng() * (ROSTER_SIZE - 1));
  if (b >= a) b++;
  return { roster, secrets: [a, b], turn: starter, history: [], winner: null };
}

/**
 * Move (untrusted JSON): `{ q: questionId }` asks about the opponent's secret,
 * `{ guess: index }` names it. Returns true if legal and applied.
 */
export function applyMove(game, seat, move) {
  if (game.winner !== null || game.turn !== seat || !move || typeof move !== 'object') return false;
  const target = game.roster[game.secrets[1 - seat]];
  if (typeof move.q === 'string' && Object.hasOwn(QUESTION, move.q)) {
    game.history.push({ seat, q: move.q, ans: QUESTION[move.q].test(target) });
  } else if (Number.isInteger(move.guess) && move.guess >= 0 && move.guess < game.roster.length) {
    const ans = move.guess === game.secrets[1 - seat];
    game.history.push({ seat, guess: move.guess, ans });
    game.winner = ans ? seat : 1 - seat;
    return true;
  } else return false;
  if (game.history.length >= MAX_TURNS) game.winner = 'draw';
  else game.turn = 1 - seat;
  return true;
}

/** null while running, the winning seat, or 'draw'. */
export const outcome = game => game.winner;

export const turnOf = game => (game.winner === null ? game.turn : -1);

/**
 * Indices of the roster that still fit everything `seat` has learned about the
 * opponent's secret. Public information: questions and answers are seen by both.
 */
export function candidates(roster, history, seat) {
  const asked = history.filter(h => h.seat === seat);
  return roster
    .map((c, i) => i)
    .filter(i => asked.every(h => (h.q ? QUESTION[h.q].test(roster[i]) === h.ans : h.ans || h.guess !== i)));
}

/** What one seat may see: the opponent's secret only once the game is over. */
export function viewFor(game, seat) {
  const over = game.winner !== null;
  return {
    roster: game.roster,
    secret: game.secrets[seat],
    oppSecret: over ? game.secrets[1 - seat] : null,
    history: game.history,
    turn: game.turn,
    myTurn: !over && game.turn === seat,
  };
}

/** How many candidates answer yes to a question. */
const yesCount = (roster, cands, q) => cands.filter(i => QUESTION[q].test(roster[i])).length;

/** Questions that would actually split the remaining candidates. */
export function usefulQuestions(roster, cands) {
  return QUESTIONS.filter(q => {
    const y = yesCount(roster, cands, q.id);
    return y > 0 && y < cands.length;
  }).map(q => q.id);
}

/**
 * Computer move for the seat on turn, using only public information.
 * easy: random useful question, guesses early; normal: often the best split;
 * hard: always the most even split, gambles only when the opponent is about to win.
 */
export function aiMove(game, level, rng = Math.random) {
  const seat = game.turn;
  const mine = candidates(game.roster, game.history, seat);
  const theirs = candidates(game.roster, game.history, 1 - seat).length;
  if (mine.length === 1) return { guess: mine[0] };
  const opponentWinsNext = theirs === 1;
  if (opponentWinsNext && level !== 'easy') return { guess: pick(mine, rng) };
  if (level === 'easy' && mine.length <= 3 && rng() < 0.5) return { guess: pick(mine, rng) };
  const useful = usefulQuestions(game.roster, mine);
  if (!useful.length) return { guess: pick(mine, rng) }; // can't happen: rosters are distinguishable
  if (level === 'easy' || (level === 'normal' && rng() < 0.35)) return { q: pick(useful, rng) };
  const score = q => Math.abs(2 * yesCount(game.roster, mine, q) - mine.length);
  const best = Math.min(...useful.map(score));
  return { q: pick(useful.filter(q => score(q) === best), rng) };
}
