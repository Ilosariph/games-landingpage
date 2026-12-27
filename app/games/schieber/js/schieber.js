// Pure Schieber logic, imported by the browser and the server (no DOM, no Node APIs).
//
// Cards are integers 0..35: suit = floor(c / 9), rank = c % 9.
//   suits  0 Eicheln · 1 Schellen · 2 Rosen · 3 Schilten
//   ranks  0 6 · 1 7 · 2 8 · 3 9 · 4 Banner(10) · 5 Under · 6 Ober · 7 König · 8 Ass
// Modes (trump): 0..3 = that suit is trump, 4 = Obenabe, 5 = Undenufe.
// Seats 0..3 in play order (counter-clockwise); teams are seats {0,2} and {1,3}.

export const SUITS = ['Eicheln', 'Schellen', 'Rosen', 'Schilten'];
export const SUIT_SHORT = ['E', 'S', 'R', 'Sch'];
export const RANKS = ['6', '7', '8', '9', '10', 'U', 'O', 'K', 'A'];
export const RANK_NAMES = ['6', '7', '8', '9', 'Banner', 'Under', 'Ober', 'König', 'Ass'];
export const MODES = ['Eicheln', 'Schellen', 'Rosen', 'Schilten', 'Obenabe', 'Undenufe'];
export const OBE = 4;
export const UNDE = 5;
export const LEVELS = ['easy', 'normal', 'hard'];
export const LENGTHS = {
  short: { target: 1000, classic: false },
  classic: { target: 2500, classic: true },
};

const U = 5, NELL = 3, O = 6, K = 7;
export const suit = c => Math.floor(c / 9);
export const rank = c => c % 9;
export const team = seat => seat % 2;
export const cardName = c => `${SUITS[suit(c)]} ${RANK_NAMES[rank(c)]}`;

// Trump order: 6 7 8 10 O K A 9 U.
const TRUMP_STR = [0, 1, 2, 7, 3, 8, 4, 5, 6];
const PTS_TRUMP = [0, 0, 0, 14, 10, 20, 3, 4, 11];
const PTS_PLAIN = [0, 0, 0, 0, 10, 2, 3, 4, 11];
const PTS_OBE = [0, 0, 8, 0, 10, 2, 3, 4, 11];
const PTS_UNDE = [11, 0, 8, 0, 10, 2, 3, 4, 0];

export const isTrump = (c, mode) => mode < 4 && suit(c) === mode;

export function points(c, mode) {
  if (mode === OBE) return PTS_OBE[rank(c)];
  if (mode === UNDE) return PTS_UNDE[rank(c)];
  return isTrump(c, mode) ? PTS_TRUMP[rank(c)] : PTS_PLAIN[rank(c)];
}

/** Strength within its own suit (higher wins). Trumps beat everything else separately. */
export function strength(c, mode) {
  if (mode === UNDE) return 8 - rank(c);
  if (isTrump(c, mode)) return TRUMP_STR[rank(c)];
  return rank(c);
}

export function multiplier(mode, classic) {
  if (!classic) return 1;
  if (mode >= 4) return 3;
  return mode === 1 || mode === 3 ? 2 : 1;
}

/** Does card a beat card b (b currently best) in a trick led with leadSuit? */
export function beats(a, b, leadSuit, mode) {
  const ta = isTrump(a, mode), tb = isTrump(b, mode);
  if (ta !== tb) return ta;
  if (ta) return strength(a, mode) > strength(b, mode);
  if (suit(a) !== suit(b)) return false; // b is lead suit or trump; off-suit never wins
  return strength(a, mode) > strength(b, mode);
}

export function trickWinner(cards, mode) {
  const lead = suit(cards[0].card);
  let best = cards[0];
  for (const x of cards.slice(1)) if (beats(x.card, best.card, lead, mode)) best = x;
  return best.seat;
}

/** Legal cards for `hand` given the current (unfinished) trick. */
export function legalFor(hand, trick, mode) {
  if (!trick.length || trick.length === 4) return hand.slice();
  const lead = suit(trick[0].card);
  const follow = hand.filter(c => suit(c) === lead);
  if (mode >= 4) return follow.length ? follow : hand.slice();
  if (lead === mode) {
    // The Puur (trump Under) never has to be played to follow trumps.
    const others = follow.filter(c => rank(c) !== U);
    return others.length ? follow : hand.slice();
  }
  let ok = follow.length ? [...follow, ...hand.filter(c => isTrump(c, mode))] : hand.slice();
  // No undertrumping a trump already in the trick – unless you hold nothing but trumps.
  const trumps = trick.filter(x => isTrump(x.card, mode));
  if (trumps.length && hand.some(c => !isTrump(c, mode))) {
    const top = Math.max(...trumps.map(x => strength(x.card, mode)));
    ok = ok.filter(c => !isTrump(c, mode) || strength(c, mode) > top);
  }
  return ok;
}

// ── Weis (melds) ──

const SEQ_PTS = { 3: 20, 4: 50, 5: 100, 6: 150, 7: 200, 8: 250, 9: 300 };
const FOUR_PTS = { [U]: 200, [NELL]: 150, 8: 100, [K]: 100, [O]: 100, 4: 100 };

/** All melds in a hand: maximal runs of ≥3 in a suit, and four of a kind (10 and up). */
export function findWeis(hand) {
  const melds = [];
  for (let s = 0; s < 4; s++) {
    const has = r => hand.includes(s * 9 + r);
    let r = 0;
    while (r < 9) {
      if (!has(r)) { r++; continue; }
      let e = r;
      while (e + 1 < 9 && has(e + 1)) e++;
      const len = e - r + 1;
      if (len >= 3) melds.push({ kind: 'seq', cards: Array.from({ length: len }, (_, k) => s * 9 + r + k), points: SEQ_PTS[len], len, top: e, low: r, suit: s });
      r = e + 1;
    }
  }
  for (const r of Object.keys(FOUR_PTS).map(Number)) {
    if ([0, 1, 2, 3].every(s => hand.includes(s * 9 + r))) melds.push({ kind: 'four', cards: [r, 9 + r, 18 + r, 27 + r], points: FOUR_PTS[r], len: 4, top: r, low: r, suit: -1 });
  }
  return melds.sort((a, b) => b.points - a.points || b.len - a.len);
}

/** Compare two melds: > 0 when a is better. Ties are broken by play order outside. */
function compareMeld(a, b, mode) {
  if (a.points !== b.points) return a.points - b.points;
  if (a.len !== b.len) return a.len - b.len;
  const ha = mode === UNDE ? 8 - a.low : a.top;
  const hb = mode === UNDE ? 8 - b.low : b.top;
  if (ha !== hb) return ha - hb;
  return (a.suit === mode ? 1 : 0) - (b.suit === mode ? 1 : 0);
}

export const weisLabel = m => (m.kind === 'four' ? `4 × ${RANK_NAMES[m.top]}` : `${m.len} in a row`);

// ── Game ──

function shuffled(rng) {
  const d = Array.from({ length: 36 }, (_, i) => i);
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

/** opts: { target, classic }. `starter` chooses trump in the first hand. */
export function newGame(starter = 0, rng = Math.random, opts = LENGTHS.short) {
  const game = {
    opts: { target: opts.target ?? 1000, classic: !!opts.classic },
    score: [0, 0],
    handNo: -1,
    firstChooser: starter,
    log: [],
    winner: null,
  };
  deal(game, rng);
  return game;
}

function deal(game, rng) {
  const d = shuffled(rng);
  game.handNo++;
  Object.assign(game, {
    hands: [0, 1, 2, 3].map(s => d.slice(s * 9, s * 9 + 9).sort((a, b) => a - b)),
    chooser: (game.firstChooser + game.handNo) % 4,
    pushed: false,
    mode: null,
    phase: 'trump',
    trick: [],
    tricks: [],
    handPts: [0, 0],
    weis: [[], [], [], []], // declared melds
    weisAvail: [[], [], [], []], // melds each hand could declare
    weisCall: [null, null, null, null], // public: best declared points, said with the first card
    weisTeam: -1,
    weisPts: [0, 0],
    weisShown: false,
    stoeck: -1,
    stoeckPts: [0, 0],
    events: [],
  });
  game.turn = game.chooser;
  game.leader = game.chooser;
}

/** Deal the next hand after a finished one. */
export function nextHand(game, rng = Math.random) {
  if (game.phase !== 'scored') return false;
  deal(game, rng);
  return true;
}

export const legalCards = (game, seat) =>
  game.phase === 'play' && game.turn === seat ? legalFor(game.hands[seat], game.trick, game.mode) : [];

function award(game, t, pts) {
  game.score[t] += pts;
}

function checkTarget(game, lastTrickTeam = -1) {
  const [a, b] = game.score;
  const T = game.opts.target;
  if (a < T && b < T) return false;
  game.winner = a >= T && b >= T ? (a !== b ? (a > b ? 0 : 1) : lastTrickTeam) : a >= T ? 0 : 1;
  game.phase = 'over';
  game.turn = -1;
  return true;
}

function closeLog(game, match = -1) {
  const m = multiplier(game.mode, game.opts.classic);
  game.log.push({
    chooser: game.chooser,
    pushed: game.pushed,
    mode: game.mode,
    mult: m,
    tricks: game.handPts.slice(),
    weis: game.weisPts.slice(),
    stoeck: game.stoeckPts.slice(),
    total: [0, 1].map(t => (game.handPts[t] + game.weisPts[t] + game.stoeckPts[t]) * m),
    match,
    done: game.tricks.length === 9,
  });
}

function chooseTrump(game, mode) {
  game.mode = mode;
  game.phase = 'play';
  game.turn = game.chooser;
  game.leader = game.chooser;
  game.weisAvail = game.hands.map(h => findWeis(h));
  if (mode < 4) {
    const holder = game.hands.findIndex(h => h.includes(mode * 9 + K) && h.includes(mode * 9 + O));
    game.stoeck = holder;
  }
}

function scoreWeis(game) {
  game.weisShown = true;
  // Order from the first leader: earlier players win exact ties.
  let best = null;
  for (let k = 0; k < 4; k++) {
    const s = (game.chooser + k) % 4;
    const m = game.weis[s].slice().sort((a, b) => compareMeld(b, a, game.mode))[0];
    if (m && (!best || compareMeld(m, best.m, game.mode) > 0)) best = { s, m };
  }
  if (!best) return false;
  const t = team(best.s);
  game.weisTeam = t;
  const pts = [...game.weis[t], ...game.weis[t + 2]].reduce((n, m) => n + m.points, 0);
  game.weisPts[t] = pts;
  game.events.push({ kind: 'weis', team: t, points: pts });
  award(game, t, pts * multiplier(game.mode, game.opts.classic));
  return checkTarget(game);
}

/** Validates untrusted input fully: phase, seat, turn, type and range. */
export function applyMove(game, seat, move) {
  if (!move || typeof move !== 'object' || game.phase === 'over') return false;
  if (!Number.isInteger(seat) || seat < 0 || seat > 3) return false;

  if (game.phase === 'trump') {
    if (game.turn !== seat) return false;
    if (move.push === true) {
      if (game.pushed) return false;
      game.pushed = true;
      game.turn = (game.chooser + 2) % 4;
      return true;
    }
    if (!Number.isInteger(move.trump) || move.trump < 0 || move.trump > 5) return false;
    chooseTrump(game, move.trump);
    return true;
  }

  if (game.phase !== 'play' || game.turn !== seat) return false;
  const card = move.card;
  if (!Number.isInteger(card) || !legalCards(game, seat).includes(card)) return false;

  // Weisen: declared (optionally) together with your card in the first trick.
  const firstCard = game.tricks.length === 0 && game.trick.length < 4;
  let declared = null;
  if (move.weis !== undefined && firstCard) {
    const avail = game.weisAvail?.[seat] ?? [];
    const w = move.weis;
    if (!Array.isArray(w) || w.length > avail.length || new Set(w).size !== w.length) return false;
    if (!w.every(i => Number.isInteger(i) && i >= 0 && i < avail.length)) return false;
    declared = w.map(i => avail[i]);
  }
  if (declared?.length) {
    game.weis[seat] = declared;
    game.weisCall[seat] = Math.max(...declared.map(m => m.points));
  }

  if (game.trick.length === 4) game.trick = [];
  game.events = [];
  game.hands[seat] = game.hands[seat].filter(c => c !== card);
  game.trick.push({ seat, card });
  const mult = multiplier(game.mode, game.opts.classic);

  // Stöck: trump King + Ober from one hand, scored when the second one is played.
  if (seat === game.stoeck && game.mode < 4 && (card === game.mode * 9 + K || card === game.mode * 9 + O)) {
    const other = card === game.mode * 9 + K ? game.mode * 9 + O : game.mode * 9 + K;
    if (!game.hands[seat].includes(other)) {
      game.stoeckPts[team(seat)] = 20;
      game.events.push({ kind: 'stoeck', seat });
      award(game, team(seat), 20 * mult);
      if (checkTarget(game)) return closeLog(game), true;
    }
  }

  if (game.trick.length < 4) {
    game.turn = (seat + 1) % 4;
    return true;
  }

  const winner = trickWinner(game.trick, game.mode);
  const last = game.tricks.length === 8;
  const pts = game.trick.reduce((n, x) => n + points(x.card, game.mode), 0) + (last ? 5 : 0);
  game.tricks.push({ cards: game.trick.slice(), winner, points: pts });
  game.handPts[team(winner)] += pts;
  game.turn = winner;
  game.leader = winner;
  game.events.push({ kind: 'trick', seat: winner, points: pts });

  if (game.tricks.length === 1 && scoreWeis(game)) return closeLog(game), true;

  if (last) {
    let match = -1;
    for (const t of [0, 1]) if (game.tricks.every(x => team(x.winner) === t)) match = t;
    if (match >= 0) game.handPts[match] += 100;
    for (const t of [0, 1]) award(game, t, game.handPts[t] * mult);
    if (match >= 0) game.events.push({ kind: 'match', team: match });
    closeLog(game, match);
    game.phase = 'scored';
    game.turn = -1;
    checkTarget(game, team(winner));
  }
  return true;
}

/** null while running, else the winning team (0 or 1). */
export const outcome = game => game.winner;

/** Seat to act, or -1 between hands / after the game. */
export const turnOf = game => (game.phase === 'trump' || game.phase === 'play' ? game.turn : -1);

/** What one seat may see: own hand only; others' Weis once shown. */
export function viewFor(game, seat) {
  const firstTurn = game.phase === 'play' && game.tricks.length === 0 && !game.trick.some(x => x.seat === seat);
  const shownWeis = game.weis.map((w, s) => (game.weisShown && team(s) === game.weisTeam) || s === seat ? w : []);
  return {
    seat,
    opts: game.opts,
    score: game.score,
    handNo: game.handNo,
    chooser: game.chooser,
    pushed: game.pushed,
    mode: game.mode,
    phase: game.phase,
    turn: turnOf(game),
    leader: game.leader,
    hand: game.hands[seat].slice(),
    handSizes: game.hands.map(h => h.length),
    trick: game.trick,
    tricks: game.tricks,
    handPts: game.handPts,
    weis: shownWeis,
    weisOptions: firstTurn ? game.weisAvail[seat] : [],
    weisCall: game.weisCall,
    weisTeam: game.weisTeam,
    weisShown: game.weisShown,
    weisPts: game.weisPts,
    stoeckPts: game.stoeckPts,
    events: game.events,
    log: game.log,
    winner: game.winner,
    legal: legalCards(game, seat),
  };
}

// ── Computer player: only looks at viewFor(game, seat) ──

function evalMode(hand, mode) {
  const bySuit = [0, 1, 2, 3].map(s => hand.filter(c => suit(c) === s).map(rank));
  if (mode < 4) {
    const t = bySuit[mode];
    let v = t.length * 9;
    if (t.includes(U)) v += 18;
    if (t.includes(NELL)) v += 12;
    if (t.includes(8)) v += 7;
    if (t.includes(K)) v += 3;
    if (t.includes(O)) v += 2;
    for (let s = 0; s < 4; s++) {
      if (s === mode) continue;
      const r = bySuit[s];
      if (r.includes(8)) v += 10;
      if (r.includes(8) && r.includes(K)) v += 4;
      if (r.includes(8) && r.includes(4)) v += 3;
      if (!r.length && t.length >= 3) v += 4; // void: can trump in
    }
    return v;
  }
  let v = 0;
  for (const r of bySuit) {
    const order = mode === OBE ? [8, 7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    let run = 0;
    while (run < 9 && r.includes(order[run])) run++;
    v += run * 13;
    if (run >= 2) v += (r.length - run) * 4;
    else if (run === 0 && r.length >= 4) v -= 3;
  }
  return v;
}

export function bestMode(hand) {
  let best = 0, bestV = -Infinity;
  for (let m = 0; m < 6; m++) {
    const v = evalMode(hand, m);
    if (v > bestV) { bestV = v; best = m; }
  }
  return { mode: best, value: bestV };
}

const PUSH_BELOW = 58;

function chooseCard(v, level, rng) {
  const { legal, mode, seat } = v;
  if (legal.length === 1 || level === 'easy') return legal[Math.floor(rng() * legal.length)];
  const hard = level === 'hard';
  const trick = v.trick.length === 4 ? [] : v.trick;
  const played = new Set();
  for (const t of v.tricks) for (const x of t.cards) played.add(x.card);
  for (const x of trick) played.add(x.card);
  const mine = new Set(v.hand);
  const unknown = [];
  for (let c = 0; c < 36; c++) if (!played.has(c) && !mine.has(c)) unknown.push(c);

  // Hard: remember who showed out of a suit (and of trumps).
  const voids = [new Set(), new Set(), new Set(), new Set()];
  if (hard) {
    for (const t of [...v.tricks, { cards: trick }]) {
      if (!t.cards.length) continue;
      const lead = suit(t.cards[0].card);
      for (const x of t.cards.slice(1)) {
        // Trumping in is allowed while holding the suit, so only a discard proves a void.
        if (suit(x.card) === lead || (isTrump(x.card, mode) && lead !== mode)) continue;
        voids[x.seat].add(lead); // for trumps: void apart from a held-back Puur
      }
    }
  }

  if (hard) return searchCard(v, unknown, voids, rng);

  const P = c => points(c, mode);
  const T = c => isTrump(c, mode);
  const toPlay = [];
  for (let k = trick.length + 1; k < 4; k++) toPlay.push((seat + k) % 4);
  const oppsLeft = toPlay.filter(s => team(s) !== team(seat));
  const leadSuit = trick.length ? suit(trick[0].card) : -1;

  // Could some unknown card held by an opponent still to play beat `card`?
  const threatened = (card, lead) => {
    if (!oppsLeft.length) return false;
    return unknown.some(u => {
      if (!beats(u, card, lead, mode)) return false;
      if (!hard) return true;
      // Opponents known void in that suit can't hold it.
      return oppsLeft.some(s => !voids[s].has(suit(u)));
    });
  };
  const isTopLeft = c => !unknown.some(u => suit(u) === suit(c) && strength(u, mode) > strength(c, mode));
  const keepValue = c => P(c) + (T(c) ? 12 + strength(c, mode) * 2 : 0) + (isTopLeft(c) && !T(c) ? 9 : 0) + strength(c, mode) * 0.3;
  const dump = cards => {
    // Lowest value; prefer shortening short side suits.
    const len = s => v.hand.filter(c => suit(c) === s).length;
    return cards.slice().sort((a, b) => keepValue(a) - keepValue(b) || len(suit(a)) - len(suit(b)))[0];
  };

  if (!trick.length) {
    const ourTrump = mode < 4 && team(v.chooser) === team(seat);
    const trumps = legal.filter(T);
    const unknownTrumps = unknown.filter(T).length;
    if (mode < 4 && trumps.length && unknownTrumps) {
      const top = trumps.find(c => !unknown.some(u => T(u) && strength(u, mode) > strength(c, mode)));
      if (top !== undefined && (ourTrump || trumps.length >= 3)) return top;
      if (ourTrump && trumps.length >= 3 && hard) return trumps.sort((a, b) => strength(a, mode) - strength(b, mode))[0];
    }
    const winners = legal.filter(c => !T(c) && isTopLeft(c) && !(hard && mode < 4 && unknownTrumps && [1, 2, 3].some(k => team((seat + k) % 4) !== team(seat) && voids[(seat + k) % 4].has(suit(c)) && !voids[(seat + k) % 4].has(mode))));
    if (winners.length) return winners.sort((a, b) => P(b) - P(a))[0];
    const side = legal.filter(c => !T(c));
    return dump(side.length ? side : legal);
  }

  let best = trick[0];
  for (const x of trick.slice(1)) if (beats(x.card, best.card, leadSuit, mode)) best = x;
  const trickPts = trick.reduce((n, x) => n + P(x.card), 0) + (v.tricks.length === 8 ? 5 : 0);
  const partnerWins = team(best.seat) === team(seat);

  if (partnerWins && !threatened(best.card, leadSuit)) {
    // Schmieren: give the partner points, but keep trumps and future winners.
    const give = legal.filter(c => !T(c) && !(isTopLeft(c) && P(c) >= 11 && v.tricks.length < 7));
    if (give.length) return give.sort((a, b) => P(b) - P(a) || strength(a, mode) - strength(b, mode))[0];
    return dump(legal);
  }

  const wins = legal.filter(c => beats(c, best.card, leadSuit, mode));
  if (wins.length) {
    const cost = c => (T(c) ? 20 + strength(c, mode) * 3 + P(c) : strength(c, mode));
    const safe = wins.filter(c => !threatened(c, leadSuit)).sort((a, b) => cost(a) - cost(b));
    if (safe.length) {
      const c = safe[0];
      const big = T(c) && strength(c, mode) >= 7; // Nell or Puur
      if (!(big && trickPts < 10 && v.tricks.length < 8)) return c;
    }
    if (!partnerWins && trickPts >= 10) {
      const trumpWins = wins.filter(T).sort((a, b) => cost(a) - cost(b));
      if (trumpWins.length) return trumpWins[0];
    }
    if (!partnerWins && trick.length === 3) return wins.sort((a, b) => cost(a) - cost(b))[0];
  }
  return dump(legal);
}

// Hard: try each legal card against random deals of the unseen cards (consistent with
// known voids), finish the hand with the normal policy and keep the best average.
const SAMPLES = 24;

function sampleHands(v, unknown, voids, rng) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const pool = unknown.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const hands = [[], [], [], []];
    hands[v.seat] = v.hand.slice();
    const need = v.handSizes.map((n, s) => (s === v.seat ? 0 : n));
    let ok = true;
    // Most constrained cards first: those few seats may hold.
    const seatsFor = c => [0, 1, 2, 3].filter(s => need[s] > 0 && (attempt > 30 || !voids[s].has(suit(c))));
    pool.sort((a, b) => seatsFor(a).length - seatsFor(b).length);
    for (const c of pool) {
      const opts = seatsFor(c);
      if (!opts.length) { ok = false; break; }
      // Weight by remaining room so hands fill evenly.
      let r = rng() * opts.reduce((n, s) => n + need[s], 0);
      let pick = opts[0];
      for (const s of opts) { r -= need[s]; if (r < 0) { pick = s; break; } }
      hands[pick].push(c);
      need[pick]--;
    }
    if (ok) return hands;
  }
  return null;
}

function simulate(v, hands, first, rng) {
  const g = {
    opts: { target: Infinity, classic: false },
    score: [0, 0], handNo: v.handNo, firstChooser: v.chooser, chooser: v.chooser, pushed: v.pushed, log: [], winner: null,
    hands, mode: v.mode, phase: 'play', turn: v.seat, leader: v.leader,
    trick: v.trick.map(x => ({ ...x })), tricks: v.tricks.map(t => ({ ...t, cards: t.cards.slice() })),
    handPts: v.handPts.slice(), weis: [[], [], [], []], weisAvail: [[], [], [], []], weisCall: [null, null, null, null], weisTeam: v.weisTeam, weisPts: [0, 0], weisShown: true,
    stoeck: -1, stoeckPts: [0, 0], events: [],
  };
  if (!applyMove(g, v.seat, { card: first })) return 0;
  while (g.phase === 'play') {
    const s = g.turn;
    applyMove(g, s, { card: chooseCard(viewFor(g, s), 'normal', rng) });
  }
  const me = team(v.seat);
  return g.handPts[me] - g.handPts[1 - me];
}

function searchCard(v, unknown, voids, rng) {
  const totals = new Map(v.legal.map(c => [c, 0]));
  for (let k = 0; k < SAMPLES; k++) {
    const hands = sampleHands(v, unknown, voids, rng);
    if (!hands) break;
    for (const c of v.legal) totals.set(c, totals.get(c) + simulate(v, hands.map(h => h.slice()), c, rng));
  }
  let best = v.legal[0];
  for (const c of v.legal) if (totals.get(c) > totals.get(best)) best = c;
  return best;
}

/** Computer move for `seat`. Uses only that seat's view of the game. */
export function aiMove(game, seat, level = 'normal', rng = Math.random) {
  const v = viewFor(game, seat);
  if (v.phase === 'trump') {
    if (v.turn !== seat) return null;
    const { mode, value } = bestMode(v.hand);
    if (level === 'easy') return !v.pushed && rng() < 0.3 ? { push: true } : { trump: mode };
    if (!v.pushed && value < PUSH_BELOW) return { push: true };
    return { trump: mode };
  }
  if (v.phase !== 'play' || v.turn !== seat || !v.legal.length) return null;
  const move = { card: chooseCard(v, level, rng) };
  // Bots always declare everything they have.
  if (v.weisOptions.length) move.weis = v.weisOptions.map((_, i) => i);
  return move;
}

/** Sort a hand for display: grouped by suit (trumps first), high to low. */
export function sortHand(hand, mode = null) {
  const order = s => (mode !== null && mode < 4 ? (s - mode + 4) % 4 : s);
  return hand.slice().sort((a, b) => order(suit(a)) - order(suit(b)) || (mode === null ? rank(b) - rank(a) : strength(b, mode) - strength(a, mode)));
}

export function hashSeed(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
