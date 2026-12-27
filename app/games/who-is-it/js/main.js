import { pages as howtoPages } from './howto.js';
import { createTutorial } from './tutorial.js';
import { t } from './i18n.js';
import { aiMove, applyMove, candidates, LEVELS, newGame, outcome, QUESTION, QUESTIONS } from './who-is-it.js';
import { describe, face } from './faces.js';
import { CODE_LEN, cleanCode, createOnline } from './online.js';

const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
};
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
const LEVEL_NAME = { easy: t('Easy'), normal: t('Normal'), hard: t('Hard') };
const AI_DELAY = 1100;
const ME = 0; // vs the computer you are seat 0

// ── Dark mode (defaults to the system setting) ──
const darkToggle = $('#darkToggle');
function applyDark(on) {
  document.documentElement.classList.toggle('dark', on);
  darkToggle.textContent = on ? '☀' : '☾';
}
applyDark(store.get('dark', matchMedia('(prefers-color-scheme: dark)').matches));
darkToggle.addEventListener('click', () => {
  const on = !document.documentElement.classList.contains('dark');
  applyDark(on);
  store.set('dark', on);
});

// ── State ──
const settings = { level: 'normal', name: '', aiStarter: 1, autoFlip: true, ...store.get('wii-settings', {}) };
const saveSettings = () => store.set('wii-settings', settings);

let mode = null; // null = menu, 'ai' | 'online'
let aiGame = store.get('wii-game', null); // { level, game, phase: 'play' | 'over', flips: { index: bool } }
if (!aiGame?.game?.roster?.[0]?.gender) aiGame = null; // missing or from an older trait format
let onlineFlips = { key: '', flips: {} }; // manual flips in an online round (kept in memory only)
let selQ = null; // selected question id
let guessing = false; // next tap on a face is a guess
let pendingGuess = -1;
let overDismissed = false;
let aiTimer = null;

const online = createOnline({
  key: 'wii-online',
  onChange(prev) {
    const s = online.s?.state;
    if (s && s.phase === 'over' && prev?.phase !== 'over') {
      overDismissed = false;
      if (s.winner === 'me') confetti();
    }
    if (!online.s && mode === 'online') mode = null;
    render();
  },
  onError: msg => showOnlineError(t(msg)),
  onToast: msg => toast(t(msg)),
});

// ── View model: the local game or the latest server snapshot, drawn the same way ──

function vm() {
  if (mode === 'online') {
    const s = online.s?.state;
    if (!s) return { phase: 'connecting', myTurn: false, names: ['…', '…'], score: null, game: null };
    return {
      phase: s.phase,
      myTurn: s.myTurn,
      names: [s.me.name, s.opp?.name ?? 'waiting…'],
      score: s.opp ? [s.me.score, s.opp.score] : null,
      winner: s.winner,
      seat: s.seat,
      game: s.game, // viewFor(): roster, secret, oppSecret, history
      oppName: s.opp?.name ?? t('Opponent'),
    };
  }
  const g = aiGame.game;
  const res = outcome(g);
  const over = res !== null;
  return {
    phase: aiGame.phase,
    myTurn: aiGame.phase === 'play' && g.turn === ME,
    names: [settings.name || t('You'), `${t('Computer')} · ${LEVEL_NAME[aiGame.level]}`],
    score: null,
    winner: res === null ? null : res === 'draw' ? 'draw' : res === ME ? 'me' : 'opp',
    seat: ME,
    game: { roster: g.roster, secret: g.secrets[ME], oppSecret: over ? g.secrets[1 - ME] : null, history: g.history },
    oppName: t('The computer'),
  };
}

/** Manual flips for the current round: { index: true (down) | false (up) }. */
function flipsFor(v) {
  if (mode === 'ai') return (aiGame.flips ??= {});
  const key = `${online.s?.code}:${v.game.roster.map(c => c.name).join()}:${v.game.secret}`;
  if (onlineFlips.key !== key) onlineFlips = { key, flips: {} };
  return onlineFlips.flips;
}

// ── Rendering ──

let boardKey = '';

function render() {
  for (const el of document.querySelectorAll('.screen')) el.hidden = true;
  if (!mode) return renderMenu();
  $('#game').hidden = false;
  document.body.dataset.phase = 'game';
  const v = vm();

  $('#modeBadge').hidden = false;
  $('#modeBadge').textContent = mode === 'online' ? 'online' : LEVEL_NAME[aiGame.level];

  const s = online.s;
  $('#roomBar').hidden = mode !== 'online' || !s?.code;
  if (mode === 'online' && s?.code) {
    $('#roomCode').textContent = s.code;
    const opp = s.state?.opp;
    $('#oppStatus').textContent = !opp ? t('waiting for opponent') : opp.left ? t('{name} left', { name: opp.name }) : opp.connected ? t('{name} online', { name: opp.name }) : t('{name} offline', { name: opp.name });
    $('#oppStatus').className = `opp-status ${opp?.connected && !opp.left ? 'on' : ''}`;
  }

  ['#p1', '#p2'].forEach((sel, i) => {
    $(`${sel} .name`).textContent = v.names[i];
    $(`${sel} .score`).textContent = v.score ? v.score[i] : '';
    $(sel).classList.toggle('active', v.phase === 'play' && (i === 0) === v.myTurn);
  });

  let text = '';
  if (v.phase === 'connecting') text = online.s?.retry > 0 ? t('Cannot reach the server. Retrying…') : t('Connecting…');
  else if (v.phase === 'wait') text = t('Share the room code to invite a friend.');
  else if (v.phase === 'play') {
    if (v.myTurn) text = guessing ? t('Tap the face you want to guess.') : t('Your turn: ask a question or guess.');
    else text = mode === 'online' && !s.state.opp?.connected ? t('{name} disconnected. Waiting…', { name: s.state.opp.name }) : mode === 'ai' ? t('The computer is thinking…') : t('{name} is asking…', { name: v.oppName });
  } else text = v.winner === 'me' ? t('You found them. You win!') : v.winner === 'draw' ? t('Draw.') : t('You lose.');
  if (mode === 'online' && s && !s.connected && v.phase !== 'connecting') text = t('Connection lost. Reconnecting…');
  $('#status').textContent = text;

  renderBoard(v);

  const acts = [];
  if (mode === 'online' && s && !s.connected) acts.push('<button data-act="reconnect" class="btn-accent">' + t('Reconnect') + '</button>');
  if (mode === 'ai' && v.phase === 'over') acts.push('<button data-act="again" class="btn-accent">' + t('New game') + '</button>');
  if (mode === 'online' && v.phase === 'over' && !s.state.closed) acts.push(`<button data-act="rematch" class="btn-accent" ${s.state.me.rematch ? 'disabled' : ''}>${s.state.me.rematch ? t('Waiting for rematch…') : t('Rematch')}</button>`);
  acts.push(`<button data-act="${mode === 'online' ? 'leave' : 'menu'}">${mode === 'online' ? (v.phase === 'wait' ? t('Leave room') : t('Leave game')) : t('Menu')}</button>`);
  $('#actions').innerHTML = acts.join('');

  const showOver = v.phase === 'over' && !overDismissed;
  $('#overModal').hidden = !showOver;
  if (showOver) {
    $('#overTitle').textContent = v.winner === 'me' ? t('You win!') : v.winner === 'draw' ? t('Draw') : t('You lose');
    $('#overTitle').className = `modal-title ${v.winner === 'me' ? 'won' : v.winner === 'opp' ? 'lost' : ''}`;
    const last = v.game?.history.at(-1);
    const theirs = v.game?.oppSecret != null && !(last?.seat === v.seat && last.ans) ? t('Their person was {name}.', { name: v.game.roster[v.game.oppSecret].name }) : '';
    const how = lastGuessText(v);
    $('#overSub').textContent = mode === 'online' && s.state.closed ? t('Your opponent left.') : [how, theirs, v.score ? `${v.score[0]} – ${v.score[1]}` : ''].filter(Boolean).join(' ');
    $('#againBtn').textContent = mode === 'online' ? (s.state.closed ? t('Menu') : t('Rematch')) : t('Play again');
  }
}

// ── Board, question picker, log ──

const GROUPS = [...new Set(QUESTIONS.map(q => q.group))];
$('#groups').innerHTML = GROUPS.map(g => `<div class="group"><span class="glabel">${t(g)}</span><div class="chips">${QUESTIONS.filter(q => q.group === g)
  .map(q => `<button type="button" class="chip" data-q="${q.id}">${t(q.short)}</button>`).join('')}</div></div>`).join('');

const who = (v, seat) => (seat === v.seat ? t('You') : mode === 'ai' ? t('Computer') : v.oppName);

function lastGuessText(v) {
  const last = v.game?.history.at(-1);
  if (!last || last.guess === undefined) return '';
  const name = v.game.roster[last.guess].name;
  if (last.seat === v.seat) return last.ans ? t('You guessed {name}.', { name }) : t('You guessed {name}, wrong.', { name });
  return last.ans ? t('{who} guessed {name}.', { who: who(v, last.seat), name }) : t('{who} guessed {name}, wrong.', { who: who(v, last.seat), name });
}

function renderBoard(v) {
  const g = v.game;
  const board = $('#board');
  $('#askPanel').hidden = !g;
  if (!g) { board.innerHTML = ''; boardKey = ''; $('#log').innerHTML = ''; $('.secrets').hidden = true; return; }
  $('.secrets').hidden = false;
  const key = g.roster.map(c => c.name).join() + g.secret;
  if (key !== boardKey) {
    boardKey = key;
    board.innerHTML = g.roster.map((c, i) => `<button type="button" class="card" data-i="${i}" aria-label="${esc(describe(c))}"><span class="face">${face(c)}</span><span class="nm">${esc(c.name)}</span></button>`).join('');
  }

  const playing = v.phase === 'play';
  const mine = new Set(candidates(g.roster, g.history, v.seat));
  const theirs = candidates(g.roster, g.history, 1 - v.seat).length;
  const flips = flipsFor(v);
  board.classList.toggle('guessing', guessing && v.myTurn);
  for (const el of board.children) {
    const i = +el.dataset.i;
    const down = flips[i] ?? (settings.autoFlip && !mine.has(i));
    el.classList.toggle('down', down && g.oppSecret !== i);
    el.classList.toggle('found', g.oppSecret === i);
    el.classList.toggle('me', g.secret === i);
    el.setAttribute('aria-pressed', down);
  }

  // Secrets strip.
  const me = g.roster[g.secret];
  $('#mySecret').innerHTML = `<span class="mini">${face(me)}</span><span><small>Your person</small><b>${esc(me.name)}</b><small>${theirs} left for them</small></span>`;
  const opp = g.oppSecret != null ? g.roster[g.oppSecret] : null;
  $('#oppSecret').innerHTML = `<span class="mini ${opp ? '' : 'unknown'}">${opp ? face(opp) : '?'}</span><span><small>Their person</small><b>${opp ? esc(opp.name) : '???'}</b><small>${mine.size} left for you</small></span>`;

  // Question picker.
  const askedByMe = new Map(g.history.filter(h => h.seat === v.seat && h.q).map(h => [h.q, h.ans]));
  if (selQ && askedByMe.has(selQ)) selQ = null;
  for (const b of $('#groups').querySelectorAll('.chip')) {
    const q = b.dataset.q;
    b.disabled = !v.myTurn || askedByMe.has(q);
    b.classList.toggle('active', q === selQ);
    b.classList.toggle('yes', askedByMe.get(q) === true);
    b.classList.toggle('no', askedByMe.get(q) === false);
  }
  const ask = $('#askBtn');
  ask.disabled = !v.myTurn || !selQ;
  ask.textContent = selQ ? t(QUESTION[selQ].text) : v.myTurn ? t('Pick a question') : t('Wait for your turn');
  const gb = $('#guessBtn');
  gb.disabled = !v.myTurn;
  gb.textContent = guessing ? t('Cancel guess') : t('Guess…');
  gb.classList.toggle('btn-accent', mine.size === 1 && v.myTurn && !guessing);
  $('#askPanel').classList.toggle('off', !playing);
  $('#autoFlip').checked = settings.autoFlip;

  // Log, newest first.
  $('#log').innerHTML = g.history.map(h => {
    const side = h.seat === v.seat ? 'me' : 'opp';
    const what = h.q ? t(QUESTION[h.q].text).slice(0, -1) : t('Is it {name}?', { name: esc(g.roster[h.guess].name) }).slice(0, -1);
    const ans = h.q ? (h.ans ? t('Yes') : t('No')) : h.ans ? t('Right!') : t('Wrong');
    return `<li class="${side}"><b>${esc(who(v, h.seat))}</b> <span>${what}?</span> <i class="${h.ans ? 'yes' : 'no'}">${ans}</i></li>`;
  }).reverse().join('');
}

$('#groups').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (!b || b.disabled) return;
  selQ = selQ === b.dataset.q ? null : b.dataset.q;
  guessing = false;
  render();
});
$('#askBtn').addEventListener('click', () => { if (selQ && vm().myTurn) myMove({ q: selQ }); });
$('#guessBtn').addEventListener('click', () => { guessing = !guessing; selQ = null; render(); });
$('#autoFlip').addEventListener('change', e => { settings.autoFlip = e.target.checked; saveSettings(); render(); });

$('#board').addEventListener('click', e => {
  const el = e.target.closest('.card');
  if (!el) return;
  const v = vm();
  if (!v.game) return;
  const i = +el.dataset.i;
  if (guessing && v.myTurn) {
    pendingGuess = i;
    const c = v.game.roster[i];
    $('#guessFace').innerHTML = face(c);
    $('#guessTitle').textContent = t('Is it {name}?', { name: c.name });
    $('#guessModal').hidden = false;
    $('#guessYes').focus();
    return;
  }
  const flips = flipsFor(v);
  flips[i] = !el.classList.contains('down');
  if (mode === 'ai') store.set('wii-game', aiGame);
  render();
});
function closeGuess() { $('#guessModal').hidden = true; pendingGuess = -1; }
$('#guessNo').addEventListener('click', closeGuess);
$('#guessModal').addEventListener('click', e => { if (e.target === e.currentTarget) closeGuess(); });
$('#guessYes').addEventListener('click', () => {
  const i = pendingGuess;
  closeGuess();
  if (i >= 0 && vm().myTurn) myMove({ guess: i });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('#guessModal').hidden) closeGuess();
    else if (guessing) { guessing = false; render(); }
  }
});

function recordText(level) {
  const r = store.get('wii-stats', {})[level];
  return r ? t('Record vs {level}: {w}W – {l}L', { level: LEVEL_NAME[level], w: r.w, l: r.l }) : t('No games vs {level} yet.', { level: LEVEL_NAME[level] });
}

function renderMenu() {
  $('#menu').hidden = false;
  $('#modeBadge').hidden = true;
  $('#overModal').hidden = true;
  document.body.dataset.phase = 'menu';
  document.querySelectorAll('#levelSeg button').forEach(b => {
    const on = b.dataset.level === settings.level;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on);
  });
  if (document.activeElement !== $('#nameInput')) $('#nameInput').value = settings.name;
  $('#record').textContent = recordText(settings.level);
  const resume = [];
  if (aiGame?.phase === 'play') resume.push(`<button class="btn-accent wide" data-resume="ai">Continue vs Computer (${LEVEL_NAME[aiGame.level]})</button>`);
  if (online.s) resume.push(`<button class="btn-accent wide" data-resume="online">Back to online game${online.s.code ? ` · ${online.s.code}` : ''}</button>`);
  else {
    const saved = online.saved();
    if (saved) resume.push(`<button class="wide" data-resume="rejoin">${t('Rejoin room {code}', { code: esc(saved.code) })}</button>`);
  }
  $('#resume').innerHTML = resume.join('');
}

// ── Playing ──

function myMove(m) {
  selQ = null;
  guessing = false;
  if (mode === 'online') return online.move(m);
  if (!applyMove(aiGame.game, ME, m)) return;
  afterAiGameMove();
}

function afterAiGameMove() {
  const res = outcome(aiGame.game);
  if (res !== null) {
    aiGame.phase = 'over';
    overDismissed = false;
    const stats = store.get('wii-stats', {});
    const r = stats[aiGame.level] ??= { w: 0, l: 0 };
    if (res === ME) { r.w++; confetti(); } else r.l++;
    store.set('wii-stats', stats);
  } else if (aiGame.game.turn !== ME) {
    clearTimeout(aiTimer);
    aiTimer = setTimeout(() => {
      applyMove(aiGame.game, 1 - ME, aiMove(aiGame.game, aiGame.level));
      afterAiGameMove();
    }, AI_DELAY);
  }
  store.set('wii-game', aiGame);
  render();
}

function newAiGame() {
  settings.aiStarter = 1 - settings.aiStarter; // alternate who starts
  saveSettings();
  aiGame = { level: settings.level, game: newGame(settings.aiStarter), phase: 'play', flips: {} };
  selQ = null;
  guessing = false;
  mode = 'ai';
  overDismissed = false;
  afterAiGameMove();
}

// ── Menu & actions ──

function showOnlineError(msg) {
  mode = null;
  render();
  $('#onlineErr').textContent = msg;
  $('#onlineErr').hidden = false;
}

function goOnline(fn) {
  $('#onlineErr').hidden = true;
  mode = 'online';
  overDismissed = false;
  fn();
}

$('#levelSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-level]');
  if (!b || !LEVELS.includes(b.dataset.level)) return;
  settings.level = b.dataset.level;
  saveSettings();
  renderMenu();
});
$('#nameInput').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 16); saveSettings(); });
$('#aiBtn').addEventListener('click', newAiGame);
$('#createBtn').addEventListener('click', () => goOnline(() => online.create(settings.name)));
$('#quickBtn').addEventListener('click', () => goOnline(() => online.quick(settings.name)));
$('#codeInput').addEventListener('input', e => { e.target.value = cleanCode(e.target.value); });
$('#joinForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = cleanCode($('#codeInput').value);
  if (code.length !== CODE_LEN) return showOnlineError(t('Room codes have {n} characters.', { n: CODE_LEN }));
  goOnline(() => online.join(code, settings.name));
});
$('#resume').addEventListener('click', e => {
  const kind = e.target.closest('button[data-resume]')?.dataset.resume;
  if (kind === 'ai') { mode = 'ai'; afterAiGameMove(); }
  else if (kind === 'online') { mode = 'online'; overDismissed = false; render(); }
  else if (kind === 'rejoin') {
    const saved = online.saved();
    if (saved) goOnline(() => online.join(saved.code, settings.name, saved));
  }
});

$('#actions').addEventListener('click', e => {
  const a = e.target.closest('button[data-act]')?.dataset.act;
  if (a === 'reconnect') online.reconnectNow();
  else if (a === 'again') newAiGame();
  else if (a === 'rematch') online.rematch();
  else if (a === 'leave') { online.leave(); mode = null; render(); }
  else if (a === 'menu') { clearTimeout(aiTimer); mode = null; render(); }
});
$('#againBtn').addEventListener('click', () => {
  if (mode === 'ai') return newAiGame();
  if (online.s?.state?.closed) { online.leave(); mode = null; return render(); }
  online.rematch();
});
$('#viewBtn').addEventListener('click', () => { overDismissed = true; render(); });
$('#overModal').addEventListener('click', e => { if (e.target === e.currentTarget) { overDismissed = true; render(); } });
$('#homeBtn').addEventListener('click', () => { clearTimeout(aiTimer); mode = null; render(); });

$('#copyLink').addEventListener('click', async () => {
  const url = online.inviteUrl();
  try {
    await navigator.clipboard.writeText(url);
    toast(t('Invite link copied'));
  } catch {
    toast(url);
  }
});

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

// ── Confetti ──

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  const colors = [accent, accent, '#f5c842', '#6a9e6a', '#5b8fc9', '#ffffff'];
  const parts = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 120,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 13 - 4,
    r: 3 + Math.random() * 4,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (t - start < 3500) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(start);
}

// ── Boot: ?room=ABCD joins that room (invite link) ──

const roomParam = online.roomFromUrl();
if (roomParam) goOnline(() => online.join(roomParam, settings.name));
else render();

// ── How to play ──
const tutorial = createTutorial({ pages: howtoPages, button: $('#helpBtn') });
$('#howtoBtn').addEventListener('click', () => tutorial.open());
