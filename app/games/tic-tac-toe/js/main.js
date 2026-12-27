import { pages as howtoPages } from './howto.js';
import { createTutorial } from './tutorial.js';
import { t } from './i18n.js';
import { aiMove, emptyBoard, isFull, LEVELS, O, play, SIZE, winAt, X } from './tictactoe.js';

const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
};
// Per-tab copy of the online seat, so a second tab opening an invite link joins as the other player.
const tabSeat = {
  get() { try { return JSON.parse(sessionStorage.getItem('ttt-online')); } catch { return null; } },
  set(v) { try { sessionStorage.setItem('ttt-online', JSON.stringify(v)); } catch { /* storage unavailable */ } },
  del() { try { sessionStorage.removeItem('ttt-online'); } catch { /* storage unavailable */ } },
};
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
const LEVEL_NAME = { easy: t('Easy'), normal: t('Normal'), hard: t('Hard') };
const MARK = { [X]: 'x', [O]: 'o' };
const MARK_NAME = { [X]: 'X', [O]: 'O' };
const AI_DELAY = 500;
const ME = X; // vs the computer you are always X
const CELLS = SIZE * SIZE;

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
const settings = { level: 'normal', name: '', aiStarter: O, localStarter: O, localScore: { [X]: 0, [O]: 0 }, ...store.get('ttt-settings', {}) };
const saveSettings = () => store.set('ttt-settings', settings);

let mode = null; // null = menu, 'ai' | 'local' | 'online'
// Offline games (persisted): { level?, board, moves: [{ i, p }], starter, turn, phase: 'play' | 'over', winner, win }
const games = { ai: store.get('ttt-game', null), local: store.get('ttt-local', null) };
let online = null; // { ws, code, token, intent, state, connected, retry, placing, quick }
let cursor = 4; // keyboard cell
let overDismissed = false;
let confirmAct = null; // action waiting for a second click
let aiTimer = null;

// ── Board DOM ──

const boardEl = $('#board');
const SVG = {
  [X]: '<svg viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" d="M24 24L76 76"/><path pathLength="1" d="M76 24L24 76"/></svg>',
  [O]: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle pathLength="1" cx="50" cy="50" r="27" transform="rotate(-90 50 50)"/></svg>',
};
const cells = [];
for (let i = 0; i < CELLS; i++) {
  const c = document.createElement('button');
  c.type = 'button';
  c.className = 'cell';
  c.dataset.i = i;
  c.setAttribute('role', 'gridcell');
  c.tabIndex = i === cursor ? 0 : -1;
  boardEl.append(c);
  cells.push(c);
}
let painted = Array(CELLS).fill(0);

function paintBoard(v) {
  const board = v.board ?? emptyBoard();
  const win = new Set(v.win ?? []);
  board.forEach((p, i) => {
    const cell = cells[i];
    if (p !== painted[i]) {
      cell.innerHTML = p ? SVG[p] : '';
      cell.className = `cell${p ? ` filled ${MARK[p]}` : ''}`;
      // Only a mark that was just placed draws itself in.
      if (p && i === v.last) cell.classList.add('draw');
    }
    cell.classList.toggle('last', i === v.last && !v.win);
    cell.classList.toggle('win', win.has(i));
    const row = Math.floor(i / SIZE) + 1;
    const col = (i % SIZE) + 1;
    cell.setAttribute('aria-label', t('Row {row}, column {col}: {mark}', { row, col, mark: p ? MARK_NAME[p] : t('empty') }));
  });
  painted = board.slice();
  boardEl.classList.toggle('over', v.phase === 'over' && !!v.win);
  boardEl.classList.toggle('can-place', !!v.canPlace);
  boardEl.dataset.turn = MARK[v.turn] ?? '';

  const line = $('#strikeLine');
  $('#strike').classList.toggle('show', !!v.win);
  if (v.win) {
    // Extend the line a little past the centres of the end cells.
    const pt = i => [(i % SIZE) + 0.5, Math.floor(i / SIZE) + 0.5];
    const [x1, y1] = pt(v.win[0]);
    const [x2, y2] = pt(v.win[2]);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ex = ((x2 - x1) / len) * 0.38;
    const ey = ((y2 - y1) / len) * 0.38;
    line.setAttribute('x1', x1 - ex);
    line.setAttribute('y1', y1 - ey);
    line.setAttribute('x2', x2 + ex);
    line.setAttribute('y2', y2 + ey);
    line.setAttribute('pathLength', 1);
    line.setAttribute('class', MARK[board[v.win[0]]]);
  }
}

// ── Shared view model for all modes ──

function vm() {
  if (mode === 'ai' || mode === 'local') {
    const g = games[mode];
    const thinking = mode === 'ai' && g.phase === 'play' && g.turn !== ME;
    let names;
    let score;
    if (mode === 'ai') {
      names = { [X]: t('You'), [O]: `${t('Computer')} · ${LEVEL_NAME[g.level]}` };
      const r = store.get('ttt-stats', {})[g.level] ?? { w: 0, l: 0 };
      score = { [X]: r.w, [O]: r.l };
    } else {
      names = { [X]: t('Player X'), [O]: t('Player O') };
      score = settings.localScore;
    }
    return {
      phase: g.phase,
      board: g.board,
      last: g.moves.at(-1)?.i ?? null,
      win: g.win,
      turn: g.turn,
      canPlace: g.phase === 'play' && !thinking,
      names,
      score,
      moves: g.moves.length,
      winner: g.winner, // mark, 0 = draw
      starter: g.starter,
    };
  }
  const s = online.state;
  if (!s) return { phase: 'connecting', board: null, names: { [X]: '…', [O]: '…' }, score: null };
  const opp = 3 - s.myPiece;
  return {
    phase: s.phase,
    board: s.board,
    last: s.last,
    win: s.win,
    turn: s.phase === 'play' ? (s.myTurn ? s.myPiece : opp) : s.myPiece,
    canPlace: s.myTurn && !online.placing && !s.closed,
    names: { [s.myPiece]: t('{name} (you)', { name: s.me.name }), [opp]: s.opp ? s.opp.name : t('waiting…') },
    score: s.opp ? { [s.myPiece]: s.me.score, [opp]: s.opp.score } : null,
    moves: s.moves,
    winner: s.winner === 'draw' ? 0 : s.winner === 'me' ? s.myPiece : s.winner === 'opp' ? opp : null,
    starter: s.iStarted ? s.myPiece : opp,
  };
}

// ── Rendering ──

function render() {
  $('#menu').hidden = !!mode;
  $('#game').hidden = !mode;
  if (!mode) {
    $('#modeBadge').hidden = true;
    renderMenu();
    return;
  }
  const v = vm();
  document.body.dataset.phase = v.phase;
  $('#modeBadge').hidden = false;
  $('#modeBadge').textContent = mode === 'ai' ? `${t('vs Computer')} · ${LEVEL_NAME[games.ai.level]}` : mode === 'local' ? t('Two players') : t('Online');
  for (const [id, p] of [['#p1', X], ['#p2', O]]) {
    $(id).querySelector('.name').textContent = v.names[p];
    $(id).querySelector('.score').textContent = v.score ? v.score[p] : '';
    $(id).classList.toggle('active', v.phase === 'play' && v.turn === p);
  }
  paintBoard(v);
  renderStatus(v);
  renderRoomBar();
  renderActions(v);
  renderModal(v);
}

function renderStatus(v) {
  let text = '';
  const s = mode === 'online' ? online.state : null;
  const name = p => (mode === 'online' && s && p === s.myPiece ? t('You') : v.names[p]);
  if (v.phase === 'connecting') {
    text = online.intent?.t === 'quick' ? t('Looking for an opponent…') : t('Connecting…');
  } else if (v.phase === 'wait') {
    text = online.quick ? t('Looking for an opponent…') : t('Waiting for your opponent. Send them the invite link.');
  } else if (v.phase === 'over') {
    if (v.winner === 0) text = t('Draw: nobody got three in a row.');
    else if (mode === 'local') text = t('{name} wins!', { name: v.names[v.winner] });
    else if (s?.opp?.left && s.winner === 'me') text = t('{name} left the game. You win!', { name: s.opp.name });
    else if (mode === 'ai' || mode === 'online') {
      const won = mode === 'ai' ? v.winner === ME : s.winner === 'me';
      text = won ? t('You win!') : mode === 'ai' ? t('The computer wins.') : t('{name} wins.', { name: s.opp.name });
    }
  } else if (mode === 'local') {
    text = t('{name} to move.', { name: v.names[v.turn] });
  } else if (mode === 'ai') {
    text = v.turn === ME ? (v.moves ? t('Your move.') : t('You go first.')) : t('The computer is thinking…');
  } else if (!s.opp?.connected) {
    text = t('{name} disconnected. Waiting for them to come back…', { name: s.opp.name });
  } else if (s.myTurn) {
    text = v.moves ? t('Your move.') : t('You go first.');
  } else {
    text = v.moves ? t('{name} is thinking…', { name: name(v.turn) }) : t('{name} goes first.', { name: name(v.turn) });
  }
  if (mode === 'online' && !online.connected && v.phase !== 'connecting') text = t('Connection lost. Reconnecting…');
  if (mode === 'online' && !online.connected && v.phase === 'connecting' && online.retry > 0) text = t('Cannot reach the server. Retrying…');
  $('#status').textContent = text;
  $('#status').classList.toggle('alert', v.phase === 'play' && !!v.canPlace && mode !== 'local');
}

function renderRoomBar() {
  const show = mode === 'online' && !!online.code && !online.quick;
  $('#roomBar').hidden = !show;
  if (!show) return;
  $('#roomCode').textContent = online.code;
  const opp = online.state?.opp;
  $('#oppStatus').textContent = !opp ? t('waiting for opponent') : opp.left ? t('{name} left', { name: opp.name }) : opp.connected ? t('{name} online', { name: opp.name }) : t('{name} offline', { name: opp.name });
  $('#oppStatus').className = `opp-status ${opp?.connected && !opp.left ? 'on' : ''}`;
  $('#copyLink').hidden = !!opp;
}

function canUndo() {
  const g = games[mode];
  if (!g || g.phase !== 'play') return false;
  return mode === 'local' ? g.moves.length > 0 : g.moves.some(m => m.p === ME);
}

function renderActions(v) {
  const btns = [];
  const add = (act, label, accent = false, disabled = false) => {
    const confirming = confirmAct === act;
    btns.push(`<button data-act="${act}" class="${accent || confirming ? 'btn-accent' : ''}"${disabled ? ' disabled' : ''}>${confirming ? t('Sure? Click again') : label}</button>`);
  };
  const s = online?.state;
  if (mode === 'online' && !online.connected && (v.phase !== 'connecting' || online.retry > 0)) add('reconnect', t('Reconnect'), true);
  if (mode === 'ai' || mode === 'local') {
    if (v.phase === 'play') {
      add('undo', t('Undo'), false, !canUndo());
      add('resign', mode === 'ai' ? t('Resign') : t('New game'));
    } else {
      add('again', t('Play again'), true);
      add('menu', t('Menu'));
    }
  } else if (v.phase === 'over') {
    if (!s.closed) add('rematch', s.me.rematch ? t('Rematch requested…') : s.opp?.rematch ? t('Accept rematch') : t('Rematch'), true, s.me.rematch);
    add('menu', t('Menu'));
  } else {
    add('leave', v.phase === 'connecting' ? t('Cancel') : v.phase === 'wait' ? t('Leave room') : t('Leave game'));
  }
  $('#actions').innerHTML = btns.join('');
}

function renderModal(v) {
  const show = v.phase === 'over' && !overDismissed;
  $('#overModal').hidden = !show;
  if (!show) return;
  const s = online?.state;
  let title;
  let cls = 'won';
  if (v.winner === 0) {
    title = t('Draw');
    cls = '';
  } else if (mode === 'local') {
    title = t('{name} wins!', { name: v.names[v.winner] });
  } else {
    const won = mode === 'ai' ? v.winner === ME : s.winner === 'me';
    title = won ? t('You win!') : t('You lose');
    cls = won ? 'won' : 'lost';
  }
  $('#overTitle').textContent = title;
  $('#overTitle').className = `modal-title ${cls}`;
  const lines = [];
  if (mode === 'ai') lines.push(recordText(games.ai.level));
  else if (v.score) lines.push(`${t('Score')} ${esc(v.names[X])} ${v.score[X]} – ${v.score[O]} ${esc(v.names[O])}`);
  if (mode === 'online' && s.opp?.left) lines.push(t('{name} left the game.', { name: esc(s.opp.name) }));
  else if (mode === 'online' && s.opp?.rematch && !s.me.rematch) lines.push(t('{name} wants a rematch.', { name: esc(s.opp.name) }));
  $('#overSub').innerHTML = lines.join('<br>');
  const closed = mode === 'online' && s.closed;
  $('#againBtn').textContent = mode !== 'online' ? t('Play again') : closed ? t('Menu') : s.me.rematch ? t('Waiting…') : t('Rematch');
  $('#againBtn').disabled = mode === 'online' && !closed && s.me.rematch;
}

function recordText(level) {
  const r = store.get('ttt-stats', {})[level];
  if (!r) return t('No games vs {level} yet.', { level: LEVEL_NAME[level] });
  return t('Record vs {level}: {w}W – {l}L – {d}D', { level: LEVEL_NAME[level], w: r.w, l: r.l, d: r.d });
}

function renderMenu() {
  document.body.dataset.phase = 'menu';
  document.querySelectorAll('#levelSeg button').forEach(b => {
    const on = b.dataset.level === settings.level;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on);
  });
  if (document.activeElement !== $('#nameInput')) $('#nameInput').value = settings.name;
  $('#record').textContent = recordText(settings.level);
  const resume = [];
  if (games.ai?.phase === 'play') resume.push(`<button class="btn-accent wide" data-resume="ai">${t('Continue vs Computer ({level})', { level: LEVEL_NAME[games.ai.level] })}</button>`);
  if (games.local?.phase === 'play') resume.push(`<button class="wide" data-resume="local">${t('Continue two-player game')}</button>`);
  if (online) resume.push(`<button class="btn-accent wide" data-resume="online">${t('Back to online game')}${online.code ? ` · ${online.code}` : ''}</button>`);
  else {
    const saved = store.get('ttt-online', null);
    if (saved) resume.push(`<button class="wide" data-resume="rejoin">${t('Rejoin room {code}', { code: esc(saved.code) })}</button>`);
  }
  $('#resume').innerHTML = resume.join('');
}

// ── Placing marks ──

function moveCursor(i) {
  cursor = i;
  cells.forEach((c, k) => { c.tabIndex = k === i ? 0 : -1; });
  cells[i].focus();
}

boardEl.addEventListener('click', e => {
  const c = e.target.closest('.cell');
  if (!c) return;
  const i = Number(c.dataset.i);
  cursor = i;
  cells.forEach((el, k) => { el.tabIndex = k === i ? 0 : -1; });
  place(i);
});
boardEl.addEventListener('keydown', e => {
  const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (!d) return;
  e.preventDefault();
  const r = Math.min(SIZE - 1, Math.max(0, Math.floor(cursor / SIZE) + d[0]));
  const c = Math.min(SIZE - 1, Math.max(0, (cursor % SIZE) + d[1]));
  moveCursor(r * SIZE + c);
});
document.addEventListener('keydown', e => {
  if (!mode || e.target.closest('input') || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = Number(e.key);
  if (Number.isInteger(n) && n >= 1 && n <= CELLS) {
    cursor = n - 1;
    place(cursor);
  }
});

function place(i) {
  if (!mode) return;
  const v = vm();
  if (!v.canPlace || !v.board || v.board[i]) return;
  confirmAct = null;
  if (mode === 'online') {
    online.placing = true;
    send({ t: 'place', i });
    render();
    return;
  }
  move(games[mode], i);
  if (mode === 'ai' && games.ai.phase === 'play') scheduleAi();
  render();
}

/** Play cell i for whoever's turn it is in an offline game. */
function move(g, i) {
  const p = g.turn;
  if (!play(g.board, i, p)) return;
  g.moves.push({ i, p });
  g.win = winAt(g.board, i);
  if (g.win || isFull(g.board)) finish(g, g.win ? p : 0);
  else g.turn = 3 - p;
  saveGame(g);
}

function undo() {
  const g = games[mode];
  if (!canUndo()) return;
  clearTimeout(aiTimer);
  for (;;) {
    const m = g.moves.pop();
    g.board[m.i] = 0;
    g.turn = m.p;
    if (mode === 'local' || m.p === ME) break;
  }
  saveGame(g);
  render();
}

// ── Offline games ──

function saveGame(g) {
  if (g === games.ai) store.set('ttt-game', g);
  else if (g === games.local) store.set('ttt-local', g);
}

function newGame(kind) {
  clearTimeout(aiTimer);
  // Whoever didn't start last time starts now.
  const key = kind === 'ai' ? 'aiStarter' : 'localStarter';
  settings[key] = 3 - settings[key];
  saveSettings();
  const g = { board: emptyBoard(), moves: [], starter: settings[key], turn: settings[key], phase: 'play', winner: null, win: null };
  if (kind === 'ai') g.level = settings.level;
  games[kind] = g;
  painted = Array(CELLS).fill(0);
  cells.forEach(c => { c.innerHTML = ''; c.className = 'cell'; });
  mode = kind;
  overDismissed = false;
  saveGame(g);
  if (kind === 'ai' && g.turn !== ME) scheduleAi();
  render();
}

function resume(kind) {
  mode = kind;
  overDismissed = false;
  if (kind === 'ai' && games.ai.phase === 'play' && games.ai.turn !== ME) scheduleAi();
  render();
}

function scheduleAi() {
  clearTimeout(aiTimer);
  aiTimer = setTimeout(computerMove, AI_DELAY);
}

function computerMove() {
  const g = games.ai;
  if (!g || g.phase !== 'play' || g.turn === ME) return;
  move(g, aiMove(g.board, g.turn, g.level));
  if (mode === 'ai') render();
}

function finish(g, winner) {
  g.phase = 'over';
  g.winner = winner;
  overDismissed = false;
  if (g === games.ai) {
    const stats = store.get('ttt-stats', {});
    const r = stats[g.level] ?? { w: 0, l: 0, d: 0 };
    if (winner === ME) r.w++;
    else if (winner) r.l++;
    else r.d++;
    stats[g.level] = r;
    store.set('ttt-stats', stats);
  } else if (winner) {
    settings.localScore[winner] = (settings.localScore[winner] ?? 0) + 1;
    saveSettings();
  }
  if (winner && (g === games.local || winner === ME)) confetti(winner);
}

// ── Online ──

const wsUrl = () => (['localhost', '127.0.0.1'].includes(location.hostname)
  ? 'wss://tic-tac-toe.siwi.li/ws' // app bundle on localhost (APK): no server here, use the live one
  : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);

function send(msg) {
  if (online?.ws?.readyState === WebSocket.OPEN) online.ws.send(JSON.stringify(msg));
}

function startOnline(intent) {
  if (online) leaveOnline(false);
  online = { ws: null, code: null, token: null, intent, state: null, connected: false, retry: 0, placing: false, quick: intent.t === 'quick' };
  mode = 'online';
  overDismissed = false;
  $('#onlineErr').hidden = true;
  connect();
  render();
}

function connect() {
  if (!online || (online.ws && online.ws.readyState <= WebSocket.OPEN)) return;
  const ws = new WebSocket(wsUrl());
  online.ws = ws;
  ws.onopen = () => {
    online.connected = true;
    online.retry = 0;
    if (online.code && online.token) send({ t: 'join', code: online.code, token: online.token });
    else if (online.intent) send(online.intent);
    render();
  };
  ws.onmessage = e => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    onServer(m);
  };
  ws.onclose = () => {
    if (!online || online.ws !== ws) return;
    online.ws = null;
    online.connected = false;
    online.placing = false;
    online.retryTimer = setTimeout(connect, Math.min(8000, 500 * 2 ** online.retry++));
    if (mode === 'online') render();
  };
}

function reconnectNow() {
  if (!online || online.connected) return;
  clearTimeout(online.retryTimer);
  online.retry = 0;
  const ws = online.ws;
  online.ws = null;
  if (ws) { ws.onclose = null; ws.close(); }
  connect();
}

function onServer(m) {
  if (!online) return;
  if (m.t === 'room') {
    online.code = m.code;
    online.token = m.token;
    online.intent = null;
    store.set('ttt-online', { code: m.code, token: m.token });
    tabSeat.set({ code: m.code, token: m.token });
    history.replaceState(null, '', `?room=${m.code}`);
  } else if (m.t === 'state') {
    const prev = online.state;
    online.state = m;
    online.placing = false;
    if (m.phase === 'over' && prev?.phase !== 'over') {
      overDismissed = false;
      if (m.winner === 'me') confetti(m.myPiece);
    }
    if (m.phase !== prev?.phase) confirmAct = null;
  } else if (m.t === 'error') {
    if (m.gone || m.fatal) {
      const msg = m.msg;
      leaveOnline(!m.fatal);
      showOnlineError(t(msg));
      return;
    }
    toast(t(m.msg));
  }
  if (mode === 'online') render();
}

function leaveOnline(notify = true) {
  if (!online) return;
  if (notify) send({ t: 'leave' });
  const ws = online.ws;
  online = null;
  ws?.close();
  store.del('ttt-online');
  tabSeat.del();
  if (location.search) history.replaceState(null, '', location.pathname);
  if (mode === 'online') mode = null;
}

function showOnlineError(msg) {
  mode = null;
  render();
  $('#onlineErr').textContent = msg;
  $('#onlineErr').hidden = false;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && online && !online.ws) connect();
});

// ── Actions ──

function act(a) {
  const needsConfirm = a === 'resign' || (a === 'leave' && vm().phase === 'play');
  if (needsConfirm && confirmAct !== a && vm().moves > 0) {
    confirmAct = a;
    render();
    return;
  }
  confirmAct = null;
  switch (a) {
    case 'undo': undo(); return;
    case 'reconnect': reconnectNow(); break;
    case 'resign':
      if (mode === 'local') return newGame('local');
      clearTimeout(aiTimer);
      if (games.ai.moves.some(m => m.p === ME)) finish(games.ai, 3 - ME);
      else {
        // Nothing played yet: just drop the game.
        games.ai.phase = 'over';
        mode = null;
      }
      saveGame(games.ai);
      break;
    case 'leave': leaveOnline(); mode = null; break;
    case 'again': newGame(mode); return;
    case 'rematch': send({ t: 'rematch' }); break;
    case 'menu':
      if (mode === 'online' && online?.state?.phase === 'over') leaveOnline();
      mode = null;
      break;
  }
  render();
}

$('#actions').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (b) act(b.dataset.act);
});

document.addEventListener('click', e => {
  if (confirmAct && !e.target.closest('#actions')) {
    confirmAct = null;
    if (mode) renderActions(vm());
  }
}, true);

$('#againBtn').addEventListener('click', () => {
  if (mode !== 'online') return newGame(mode);
  if (online.state.closed) return act('menu');
  act('rematch');
});
$('#viewBtn').addEventListener('click', () => { overDismissed = true; render(); });
$('#overModal').addEventListener('click', e => {
  if (e.target === e.currentTarget) { overDismissed = true; render(); }
});

$('#homeBtn').addEventListener('click', () => {
  clearTimeout(aiTimer);
  confirmAct = null;
  mode = null;
  render();
});

// Menu
$('#levelSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-level]');
  if (!b || !LEVELS.includes(b.dataset.level)) return;
  settings.level = b.dataset.level;
  saveSettings();
  renderMenu();
});
$('#nameInput').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 16); saveSettings(); });
$('#aiBtn').addEventListener('click', () => newGame('ai'));
$('#localBtn').addEventListener('click', () => {
  // A fresh two-player session starts the score from zero.
  settings.localScore = { [X]: 0, [O]: 0 };
  newGame('local');
});
$('#createBtn').addEventListener('click', () => startOnline({ t: 'create', name: settings.name }));
$('#quickBtn').addEventListener('click', () => startOnline({ t: 'quick', name: settings.name }));
$('#codeInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('#joinForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = $('#codeInput').value.trim().toUpperCase();
  if (code.length !== 4) {
    showOnlineError(t('Room codes have 4 characters.'));
    return;
  }
  joinRoom(code);
});
$('#resume').addEventListener('click', e => {
  const b = e.target.closest('button[data-resume]');
  if (!b) return;
  const kind = b.dataset.resume;
  if (kind === 'ai' || kind === 'local') resume(kind);
  else if (kind === 'online') { mode = 'online'; overDismissed = false; render(); }
  else {
    const saved = store.get('ttt-online', null);
    if (saved) joinRoom(saved.code, saved);
  }
});

function joinRoom(code, saved = tabSeat.get()) {
  startOnline({ t: 'join', code, name: settings.name });
  if (saved?.code === code) {
    online.code = saved.code;
    online.token = saved.token;
  }
}

$('#copyLink').addEventListener('click', async () => {
  const url = ['localhost', '127.0.0.1'].includes(location.hostname) ? `https://tic-tac-toe.siwi.li/?room=${online.code}` : `${location.origin}${location.pathname}?room=${online.code}`;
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

function confetti(mark) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const main = css.getPropertyValue(mark === O ? '--o' : '--x').trim();
  const colors = [main, main, css.getPropertyValue('--accent').trim(), '#ffffff'];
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

// ── Boot ──

const params = new URLSearchParams(location.search);
const roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
if (roomParam.length === 4) {
  joinRoom(roomParam);
} else {
  render();
}

// ── How to play ──
const tutorial = createTutorial({ pages: howtoPages, button: $('#helpBtn') });
$('#howtoBtn').addEventListener('click', () => tutorial.open());
