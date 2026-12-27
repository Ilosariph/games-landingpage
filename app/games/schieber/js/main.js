import {
  aiMove, applyMove, LENGTHS, LEVELS, MODES, multiplier, newGame, nextHand, outcome, sortHand, team, trickWinner, turnOf, viewFor,
  weisLabel as weisLabelEn,
} from './schieber.js';
import { backHTML, cardHTML, modeIcon } from './cards.js';
import { CODE_LEN, cleanCode, createOnline } from './online.js';
import { pages as howtoPages } from './howto.js';
import { createTutorial } from './tutorial.js';
import { t } from './i18n.js';

const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
};
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
const LEVEL_NAME = { easy: t('Easy'), normal: t('Normal'), hard: t('Hard') };
const LENGTH_NAME = { short: t('to {n}', { n: 1000 }), classic: t('to {n}', { n: 2500 }) };
const weisLabel = m => (m.kind === 'four' ? weisLabelEn(m) : t('{n} in a row', { n: m.len }));
const BOT_DELAY = 750;
const TRICK_DELAY = 1400;
const AI_NAMES = [t('You'), 'Ruedi', 'Vreni', 'Hans']; // seat 2 is your partner
const POS = ['bottom', 'right', 'top', 'left'];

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
const settings = { level: 'normal', length: 'short', name: '', aiStarter: 0, ...store.get('sch-settings', {}) };
if (!LEVELS.includes(settings.level)) settings.level = 'normal';
if (!LENGTHS[settings.length]) settings.length = 'short';
const saveSettings = () => store.set('sch-settings', settings);

let mode = null; // null = menu, 'ai' | 'online'
let aiGame = store.get('sch-game', null); // { level, length, game }
if (aiGame && !aiGame.game?.hands) aiGame = null;
let aiTimer = null;
const dismissed = { hand: -1, over: false }; // modals closed with "View table"
const weisPick = { key: '', set: new Set() }; // melds ticked for declaring
const order = { key: '', cards: [], custom: false, ...store.get('sch-order', {}) }; // manual hand order
let drag = null;
let suppressClick = 0; // time until which clicks on the hand are swallowed (end of a drag)

// Identifies one hand of one game, so a manual order or Weis choice never leaks into the next.
function handKey(v) {
  const g = v.g;
  if (mode === 'ai') return `ai:${aiGame.id ?? 0}:${g.handNo}`;
  return `${online.s?.code}:${(v.wins?.[0] ?? 0) + (v.wins?.[1] ?? 0)}:${g.handNo}`;
}

function orderedHand(g, key) {
  const sorted = sortHand(g.hand, g.mode);
  if (order.key !== key || !order.custom) return sorted;
  const have = new Set(g.hand);
  const mine = order.cards.filter(c => have.has(c));
  return [...mine, ...sorted.filter(c => !mine.includes(c))];
}

const online = createOnline({
  key: 'sch-online',
  onChange(prev) {
    const s = online.s?.state;
    if (s?.phase === 'over' && prev?.phase !== 'over') {
      dismissed.over = false;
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
    if (!s) return { phase: 'connecting' };
    if (s.phase === 'wait') return { phase: 'lobby', s };
    return {
      phase: s.phase,
      g: s.game,
      me: s.seat,
      names: s.players.map(p => p.name),
      bots: s.players.map(p => p.bot),
      connected: s.players.map(p => p.connected),
      ready: s.players.map(p => p.ready),
      myTurn: s.myTurn,
      wins: s.wins,
      winner: s.winner,
      level: s.level,
    };
  }
  const game = aiGame.game;
  const res = outcome(game);
  return {
    phase: res === null ? 'play' : 'over',
    g: viewFor(game, 0),
    me: 0,
    names: [settings.name || t('You'), ...AI_NAMES.slice(1)],
    bots: [false, true, true, true],
    connected: [true, true, true, true],
    ready: [false, true, true, true],
    myTurn: turnOf(game) === 0,
    wins: null,
    winner: res === null ? null : res === 0 ? 'me' : 'opp',
    level: aiGame.level,
  };
}

// ── Rendering ──

function render() {
  for (const el of document.querySelectorAll('.screen')) el.hidden = true;
  for (const el of document.querySelectorAll('.modal-overlay:not(#sheetModal)')) el.hidden = true;
  if (!mode) return renderMenu();
  const v = vm();
  $('#modeBadge').hidden = false;
  $('#modeBadge').textContent = mode === 'online' ? `online${online.s?.code ? ` · ${online.s.code}` : ''}` : t('{level} bots', { level: LEVEL_NAME[aiGame.level] });
  if (v.phase === 'lobby' || v.phase === 'connecting') return renderLobby(v);
  $('#game').hidden = false;
  document.body.dataset.phase = 'game';
  renderGame(v);
}

function seg(sel, attr, value) {
  document.querySelectorAll(`${sel} button`).forEach(b => {
    const on = b.dataset[attr] === value;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on);
  });
}

function recordText(level) {
  const r = store.get('sch-stats', {})[level];
  return r ? t('Record with {level} bots: {w}W – {l}L', { level: LEVEL_NAME[level], w: r.w, l: r.l }) : t('No games with {level} bots yet.', { level: LEVEL_NAME[level] });
}

function renderMenu() {
  $('#menu').hidden = false;
  $('#modeBadge').hidden = true;
  document.body.dataset.phase = 'menu';
  seg('#levelSeg', 'level', settings.level);
  seg('#lengthSeg', 'length', settings.length);
  if (document.activeElement !== $('#nameInput')) $('#nameInput').value = settings.name;
  $('#record').textContent = recordText(settings.level);
  const resume = [];
  if (aiGame && outcome(aiGame.game) === null) resume.push(`<button class="btn-accent wide" data-resume="ai">${t('Continue vs Computer ({level})', { level: `${LEVEL_NAME[aiGame.level]}, ${LENGTH_NAME[aiGame.length]}` })}</button>`);
  if (online.s) resume.push(`<button class="btn-accent wide" data-resume="online">${t('Back to online table')}${online.s.code ? ` · ${online.s.code}` : ''}</button>`);
  else {
    const saved = online.saved();
    if (saved) resume.push(`<button class="wide" data-resume="rejoin">${t('Rejoin table {code}', { code: esc(saved.code) })}</button>`);
  }
  $('#resume').innerHTML = resume.join('');
}

function renderLobby(v) {
  $('#lobby').hidden = false;
  document.body.dataset.phase = 'lobby';
  const s = v.s;
  const os = online.s;
  $('#lobbyCode').textContent = os?.code ?? '…';
  if (!s) {
    $('#lobbyHint').textContent = os?.retry > 0 ? t('Cannot reach the server. Retrying…') : t('Connecting…');
    $('#seats').innerHTML = '';
    $('#hostPanel').hidden = true;
    $('#lobbyWait').textContent = '';
    return;
  }
  $('#lobbyHint').textContent = os && !os.connected ? t('Connection lost. Reconnecting…') : t('Share the code or link. Partners sit opposite each other – tap a free seat to move.');
  // Seats in table order around a cross: top 2, left 3, right 1, bottom 0 (absolute seats).
  $('#seats').innerHTML = [2, 3, 1, 0].map(i => {
    const p = s.players[i];
    const cls = `lseat l${i} t${team(i)} ${i === s.seat ? 'me' : ''}`;
    const teamName = team(i) === 0 ? t('Team A') : t('Team B');
    if (!p) return `<button class="${cls} empty" data-sit="${i}"><small>${teamName}</small><span>${t('Free seat')}</span><em>${t('bot if empty')}</em></button>`;
    return `<div class="${cls}"><small>${teamName}</small><span>${esc(p.name)}${i === s.seat ? ` ${t('(you)')}` : ''}</span><em>${i === s.host ? t('host') : p.connected ? t('ready') : t('offline')}</em></div>`;
  }).join('');
  const isHost = s.host === s.seat;
  $('#hostPanel').hidden = !isHost;
  seg('#lobbyLength', 'length', s.length);
  seg('#lobbyLevel', 'level', s.level);
  const free = s.players.filter(p => !p).length;
  $('#startBtn').textContent = free ? `${t('Start')} · ${free > 1 ? t('{n} bots', { n: free }) : t('1 bot')}` : t('Start');
  $('#lobbyWait').textContent = isHost ? t('Game {length}. Starts by itself when four players are seated.', { length: LENGTH_NAME[s.length] }) : `${t('Waiting for {name} to start', { name: esc(s.players[s.host]?.name ?? t('the host')) })} · ${LENGTH_NAME[s.length]}, ${t('{level} bots', { level: LEVEL_NAME[s.level] })}`;
}

let lastTrickKey = '';
let lastEventKey = '';

function renderGame(v) {
  const g = v.g;
  const me = v.me;
  const us = team(me);
  const os = online.s;
  const offline = mode === 'online' && os && !os.connected;
  const name = s => (s === me ? t('You') : v.names[s]);

  $('#scoreUs').textContent = g.score[us];
  $('#scoreThem').textContent = g.score[1 - us];
  const wins = v.wins && v.wins[0] + v.wins[1] ? ` · ${t('games')} ${v.wins[0]}–${v.wins[1]}` : '';
  $('#targetLine').innerHTML = `${t('to {n}', { n: g.opts.target })}${g.opts.classic ? ' · ×1 ×2 ×3' : ''} · ${t('hand {n}', { n: g.handNo + 1 })}${wins} <button class="small" id="sheetBtn">Tafel</button>`;

  const tb = $('#trumpBox');
  if (g.mode === null) tb.innerHTML = `<span class="tb-none">${g.pushed ? `${t('pushed')} → ${esc(name((g.chooser + 2) % 4))}` : g.chooser === me ? t('you choose') : t('{name} chooses', { name: esc(name(g.chooser)) })}</span>`;
  else {
    const m = multiplier(g.mode, g.opts.classic);
    tb.innerHTML = `${modeIcon(g.mode, 'si tb-icon')}<span><b>${MODES[g.mode]}</b>${m > 1 ? ` ×${m}` : ''}<small>${g.pushed ? `${esc(name((g.chooser + 2) % 4))} (${t('pushed')})` : esc(name(g.chooser))}</small></span>`;
  }

  // Other seats
  for (let pos = 1; pos < 4; pos++) {
    const s = (me + pos) % 4;
    const el = document.querySelector(`.seat.pos${pos}`);
    const n = g.handSizes[s];
    const fan = Array.from({ length: n }, () => backHTML('mini')).join('');
    const tags = [];
    if (pos === 2) tags.push(`<i class="tag partner">${t('partner')}</i>`);
    if (s === g.chooser) tags.push(`<i class="tag">${t('leads')}</i>`);
    if (!v.connected[s]) tags.push(`<i class="tag off">${t('offline')}</i>`);
    if (g.weisCall[s] && !g.weisShown && g.phase === 'play') tags.push(`<i class="tag weis">Weis ${g.weisCall[s]}</i>`);
    el.innerHTML = `<div class="who"><span class="nm">${v.bots[s] ? '<i class="bot">⚙</i>' : ''}${esc(v.names[s])}</span>${tags.join('')}</div><div class="fan">${fan}</div>`;
    el.classList.toggle('active', v.phase === 'play' && g.turn === s);
  }

  // Trick in the middle; the newest card flies in from its player
  const trick = g.trick;
  const done = trick.length === 4;
  const win = done ? trickWinner(trick, g.mode) : -1;
  const tkey = `${g.handNo}:${g.tricks.length}:${trick.length}`;
  const fresh = tkey !== lastTrickKey;
  $('#trick').innerHTML = trick.map((x, k) => {
    const pos = (x.seat - me + 4) % 4;
    const isNew = fresh && k === trick.length - 1;
    return cardHTML(x.card, { cls: `t-${POS[pos]} ${isNew ? `in-${POS[pos]}` : ''} ${x.seat === win ? 'won' : ''}` });
  }).join('');
  lastTrickKey = tkey;

  // Events (Weis, Stöck, Match) as toasts, once each
  const evKey = `${mode}:${g.handNo}:${g.tricks.length}:${trick.length}`;
  if (evKey !== lastEventKey) {
    if (lastEventKey) for (const e of g.events) announce(e, v);
    lastEventKey = evKey;
  }

  // Trump choice
  const choose = $('#choose');
  const choosing = v.phase === 'play' && g.phase === 'trump' && v.myTurn;
  choose.hidden = !choosing;
  if (choosing) {
    choose.innerHTML = `<div class="choose-title">${g.pushed ? t('Your partner pushed – you choose') : t('Choose trump')}</div>
      <div class="modes">${MODES.map((m, i) => `<button data-trump="${i}">${modeIcon(i)}<span>${m}${g.opts.classic && multiplier(i, true) > 1 ? ` <small>×${multiplier(i, true)}</small>` : ''}</span></button>`).join('')}</div>
      ${g.pushed ? '' : `<button class="push" data-push="1">Schieben <small>${t('let partner choose')}</small></button>`}`;
  }

  // Weisen: pick melds to declare; they go out with your first card
  const key = handKey(v);
  if (weisPick.key !== key) Object.assign(weisPick, { key, set: new Set() });
  const opts = v.phase === 'play' && g.phase === 'play' ? g.weisOptions : [];
  const meld = new Set();
  opts.forEach((m, i) => { if (weisPick.set.has(i)) m.cards.forEach(c => meld.add(c)); });
  $('#weisBar').hidden = !opts.length;
  if (opts.length) {
    $('#weisBar').innerHTML = `<span class="wb-label">${t('Weisen?')}</span>${opts.map((m, i) => `<button class="wb-chip ${weisPick.set.has(i) ? 'on' : ''}" data-weis="${i}" aria-pressed="${weisPick.set.has(i)}">${esc(weisLabel(m))} · ${m.points}</button>`).join('')}<span class="wb-note">${t('declared with your first card')}</span>`;
  }

  // My hand, in your own order (drag to rearrange)
  const legal = new Set(g.legal);
  const myPlay = v.phase === 'play' && g.phase === 'play' && v.myTurn;
  if (!drag?.on) {
    $('#hand').innerHTML = orderedHand(g, key).map(c => {
      const ok = myPlay && legal.has(c);
      const cls = `${myPlay ? (ok ? 'legal' : 'nope') : ''} ${meld.has(c) ? 'meld' : ''}`;
      return cardHTML(c, { tag: 'button', cls, attrs: ok ? '' : 'aria-disabled="true"' });
    }).join('');
  }
  $('#hand').classList.toggle('turn', myPlay);

  const myWeis = g.weis[me];
  const weisNote = g.phase === 'play' && !g.weisShown && myWeis.length ? `Weis: ${myWeis.map(m => `${weisLabel(m)} (${m.points})`).join(', ')}` : '';
  const sortBtn = order.key === key && order.custom ? `<button class="small" id="sortBtn" title="${t('Sort the hand again')}">${t('sort')}</button>` : '';
  $('#meLine').innerHTML = `<span class="nm">${esc(v.names[me])}</span>${me === g.chooser ? `<i class="tag">${t('leads')}</i>` : ''}<span class="weis">${esc(weisNote)}</span>${sortBtn}`;
  $('#meLine').classList.toggle('active', v.phase === 'play' && g.turn === me);

  // Status
  let text = '';
  if (v.phase === 'over') text = v.winner === 'me' ? t('Your team wins!') : t('The other team wins.');
  else if (g.phase === 'scored') text = t('Hand over.');
  else if (g.phase === 'trump') text = v.myTurn ? (g.pushed ? t('Your partner pushed. Pick trump.') : t('Pick trump, or push to your partner.')) : t('{name} is choosing trump…', { name: esc(v.names[g.turn]) });
  else if (v.myTurn) text = done || !trick.length ? t('Your lead') : t('Your turn');
  else if (!v.connected[g.turn]) text = t('{name} is offline – a bot plays soon…', { name: esc(v.names[g.turn]) });
  else text = t('{name} to play…', { name: esc(v.names[g.turn]) });
  if (offline) text = t('Connection lost. Reconnecting…');
  $('#status').textContent = text;

  // Actions
  const acts = [];
  if (offline) acts.push(`<button data-act="reconnect" class="btn-accent">${t('Reconnect')}</button>`);
  if (mode === 'ai' && v.phase === 'over') acts.push('<button data-act="again" class="btn-accent">' + t('New game') + '</button>');
  if (mode === 'online' && v.phase === 'over') {
    const meReady = online.s.state.players[me].rematch;
    acts.push(`<button data-act="rematch" class="btn-accent" ${meReady ? 'disabled' : ''}>${meReady ? t('Waiting for others…') : t('New game')}</button>`);
  }
  if (g.phase === 'scored' && v.phase === 'play' && dismissed.hand === g.handNo) acts.push(`<button data-act="summary" class="btn-accent">${t('Hand summary')}</button>`);
  acts.push(`<button data-act="${mode === 'online' ? 'leave' : 'menu'}">${mode === 'online' ? t('Leave table') : t('Menu')}</button>`);
  $('#actions').innerHTML = acts.join('');

  // Hand summary
  const showHand = v.phase === 'play' && g.phase === 'scored' && dismissed.hand !== g.handNo;
  $('#handModal').hidden = !showHand;
  if (showHand) renderHandSummary(v);

  const showOver = v.phase === 'over' && !dismissed.over;
  $('#overModal').hidden = !showOver;
  if (showOver) {
    $('#overTitle').textContent = v.winner === 'me' ? t('You win!') : t('You lose');
    $('#overTitle').className = `modal-title ${v.winner === 'me' ? 'won' : 'lost'}`;
    $('#overSub').innerHTML = `${g.score[us]} – ${g.score[1 - us]}${v.wins ? `<br>${t('Games')} ${v.wins[0]} – ${v.wins[1]}` : ''}`;
    $('#againBtn').textContent = mode === 'online' ? (online.s.state.players[me].rematch ? t('Waiting…') : t('New game')) : t('Play again');
    $('#againBtn').disabled = mode === 'online' && online.s.state.players[me].rematch;
  }
  if (!$('#sheetModal').hidden) renderSheet(v);
}

function announce(e, v) {
  const g = v.g;
  const us = team(v.me);
  const side = tm => (tm === us ? t('Us') : t('Them'));
  const mult = multiplier(g.mode, g.opts.classic);
  const x = mult > 1 ? ` ×${mult}` : '';
  if (e.kind === 'weis') {
    const melds = [...g.weis[e.team], ...g.weis[e.team + 2]];
    toast(`Weis · ${side(e.team)} +${e.points}${x}: ${melds.map(weisLabel).join(', ')}`);
  } else if (e.kind === 'stoeck') toast(`Stöck! ${e.seat === v.me ? t('You') : v.names[e.seat]} +20${x}`);
  else if (e.kind === 'match') toast(`Match! ${t('{side} took every trick', { side: side(e.team) })}`);
}

function renderHandSummary(v) {
  const g = v.g;
  const us = team(v.me);
  const l = g.log[g.log.length - 1];
  const row = (label, a, b) => `<tr><th>${label}</th><td>${a}</td><td>${b}</td></tr>`;
  const pick = arr => [arr[us], arr[1 - us]];
  const [tu, tt] = pick(l.tricks);
  const [wu, wt] = pick(l.weis);
  const [su, st] = pick(l.stoeck);
  const [au, at] = pick(l.total);
  $('#handTitle').textContent = l.match === us ? 'Match!' : l.match === 1 - us ? t('Matched…') : au > at ? t('Good hand') : au < at ? t('Their hand') : t('Even hand');
  $('#handTitle').className = `modal-title ${au > at ? 'won' : ''}`;
  $('#handSub').innerHTML = `${modeIcon(l.mode, 'si inl')} ${MODES[l.mode]}${l.mult > 1 ? ` ×${l.mult}` : ''} · ${l.chooser === v.me ? (l.pushed ? t('you pushed') : t('you chose')) : t(l.pushed ? '{name} pushed' : '{name} chose', { name: esc(v.names[l.chooser]) })}`;
  $('#handTable').innerHTML = `<tr><th></th><td>${t('Us')}</td><td>${t('Them')}</td></tr>${row(t('Tricks'), tu, tt)}${wu || wt ? row('Weis', wu, wt) : ''}${su || st ? row('Stöck', su, st) : ''}${l.mult > 1 ? row(`× ${l.mult}`, au, at) : ''}<tr class="sum"><th>${t('Total')}</th><td>${g.score[us]}</td><td>${g.score[1 - us]}</td></tr>`;
  const waiting = mode === 'online' ? v.ready.map((r, s) => (!r && !v.bots[s] && v.connected[s] ? s : -1)).filter(s => s >= 0) : [];
  const meReady = mode === 'online' && v.ready[v.me];
  $('#nextBtn').disabled = meReady;
  $('#nextBtn').textContent = meReady ? t('Waiting for {name}…', { name: waiting.map(s => v.names[s]).join(', ') }) : t('Next hand');
}

function renderSheet(v) {
  const g = v.g;
  const us = team(v.me);
  let a = 0, b = 0;
  const rows = g.log.map((l, k) => {
    a += l.total[us];
    b += l.total[1 - us];
    return `<tr><th>${k + 1}</th><td class="m">${modeIcon(l.mode, 'si inl')}${l.mult > 1 ? `×${l.mult}` : ''}</td><td>${l.total[us]}${l.match === us ? ' ★' : ''}</td><td>${l.total[1 - us]}${l.match === 1 - us ? ' ★' : ''}</td><td class="run">${a} : ${b}</td></tr>`;
  });
  $('#sheet').innerHTML = rows.length ? `<table class="tally"><tr><th>#</th><td></td><td>${t('Us')}</td><td>${t('Them')}</td><td class="run">${t('total')}</td></tr>${rows.join('')}</table>` : `<p class="hint center">${t('No hands played yet.')}</p>`;
}

// ── Playing ──

function act(m) {
  const g = vm().g;
  if (m.card !== undefined && g.weisOptions.length) m.weis = [...weisPick.set].filter(i => i < g.weisOptions.length);
  if (mode === 'online') return online.move(m);
  if (!applyMove(aiGame.game, 0, m)) return;
  afterLocalMove();
}

function afterLocalMove() {
  clearTimeout(aiTimer);
  const game = aiGame.game;
  const res = outcome(game);
  if (res !== null) {
    if (!aiGame.counted) {
      aiGame.counted = true;
      dismissed.over = false;
      const stats = store.get('sch-stats', {});
      const r = stats[aiGame.level] ??= { w: 0, l: 0 };
      if (res === 0) { r.w++; confetti(); } else r.l++;
      store.set('sch-stats', stats);
    }
  } else {
    const seat = turnOf(game);
    if (seat > 0 && mode === 'ai') {
      aiTimer = setTimeout(() => {
        const m = aiMove(game, seat, aiGame.level);
        if (m) applyMove(game, seat, m);
        afterLocalMove();
      }, game.trick.length === 4 ? TRICK_DELAY : BOT_DELAY);
    }
  }
  store.set('sch-game', aiGame);
  render();
}

function newAiGame() {
  clearTimeout(aiTimer);
  settings.aiStarter = (settings.aiStarter + 1) % 4; // first chooser rotates between games
  saveSettings();
  aiGame = { id: Date.now(), level: settings.level, length: settings.length, game: newGame(settings.aiStarter, Math.random, LENGTHS[settings.length]) };
  mode = 'ai';
  dismissed.hand = -1;
  dismissed.over = false;
  afterLocalMove();
}

function nextHandNow() {
  if (mode === 'online') return online.move({ next: true });
  if (nextHand(aiGame.game)) afterLocalMove();
}

// ── Menu & actions ──

function showOnlineError(msg) {
  mode = null;
  render();
  $('#onlineErr').textContent = msg;
  $('#onlineErr').hidden = false;
}

function goOnline(fn) {
  clearTimeout(aiTimer);
  $('#onlineErr').hidden = true;
  mode = 'online';
  dismissed.hand = -1;
  dismissed.over = false;
  fn();
}

function toMenu() {
  clearTimeout(aiTimer);
  mode = null;
  render();
}

$('#levelSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-level]');
  if (!b) return;
  settings.level = b.dataset.level;
  saveSettings();
  renderMenu();
});
$('#lengthSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-length]');
  if (!b) return;
  settings.length = b.dataset.length;
  saveSettings();
  renderMenu();
});
$('#lobbyLength').addEventListener('click', e => {
  const b = e.target.closest('button[data-length]');
  if (b) online.config({ length: b.dataset.length });
});
$('#lobbyLevel').addEventListener('click', e => {
  const b = e.target.closest('button[data-level]');
  if (b) online.config({ level: b.dataset.level });
});
$('#seats').addEventListener('click', e => {
  const b = e.target.closest('button[data-sit]');
  if (b) online.sit(Number(b.dataset.sit));
});
$('#startBtn').addEventListener('click', () => online.begin());
$('#lobbyLeave').addEventListener('click', () => { online.leave(); toMenu(); });

$('#nameInput').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 16); saveSettings(); });
$('#aiBtn').addEventListener('click', newAiGame);
$('#createBtn').addEventListener('click', () => goOnline(() => online.create(settings.name, { length: settings.length, level: settings.level })));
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
  if (kind === 'ai') { mode = 'ai'; dismissed.hand = -1; afterLocalMove(); }
  else if (kind === 'online') { mode = 'online'; render(); }
  else if (kind === 'rejoin') {
    const saved = online.saved();
    if (saved) goOnline(() => online.join(saved.code, settings.name, saved));
  }
});

$('#choose').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.push) act({ push: true });
  else if (b.dataset.trump) act({ trump: Number(b.dataset.trump) });
});
$('#hand').addEventListener('click', e => {
  const b = e.target.closest('button.card');
  if (Date.now() < suppressClick) return;
  if (b && b.getAttribute('aria-disabled') !== 'true') act({ card: Number(b.dataset.c) });
});

// Drag a card sideways to move it within the hand; a short tap still plays it.
const handEl = $('#hand');
handEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('button.card');
  if (!b || e.button !== 0) return;
  drag = { b, x0: e.clientX, id: e.pointerId, on: false };
});
handEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0;
  if (!drag.on) {
    if (Math.abs(dx) < 8) return;
    drag.on = true;
    drag.b.setPointerCapture(e.pointerId);
    drag.b.classList.add('dragging');
  }
  drag.b.style.transform = `translate(${dx}px, -16px)`;
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (!d.on) return;
  suppressClick = Date.now() + 250;
  const others = [...handEl.querySelectorAll('button.card')].filter(b => b !== d.b);
  const at = others.filter(b => { const r = b.getBoundingClientRect(); return r.left + r.width / 2 < e.clientX; }).length;
  const cards = others.map(b => Number(b.dataset.c));
  cards.splice(at, 0, Number(d.b.dataset.c));
  Object.assign(order, { key: handKey(vm()), cards, custom: true });
  store.set('sch-order', order);
  render();
}
handEl.addEventListener('pointerup', endDrag);
handEl.addEventListener('pointercancel', endDrag);
$('#weisBar').addEventListener('click', e => {
  const b = e.target.closest('button[data-weis]');
  if (!b) return;
  const i = Number(b.dataset.weis);
  if (weisPick.set.has(i)) weisPick.set.delete(i);
  else weisPick.set.add(i);
  render();
});
$('#meLine').addEventListener('click', e => {
  if (!e.target.closest('#sortBtn')) return;
  order.custom = false;
  store.set('sch-order', order);
  render();
});

$('#actions').addEventListener('click', e => {
  const a = e.target.closest('button[data-act]')?.dataset.act;
  if (a === 'reconnect') online.reconnectNow();
  else if (a === 'again') newAiGame();
  else if (a === 'rematch') online.rematch();
  else if (a === 'summary') { dismissed.hand = -1; render(); }
  else if (a === 'leave') { online.leave(); toMenu(); }
  else if (a === 'menu') toMenu();
});
$('#game').addEventListener('click', e => {
  if (e.target.closest('#sheetBtn')) { $('#sheetModal').hidden = false; renderSheet(vm()); }
});
$('#sheetClose').addEventListener('click', () => { $('#sheetModal').hidden = true; });
$('#sheetModal').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.hidden = true; });
$('#nextBtn').addEventListener('click', nextHandNow);
$('#peekBtn').addEventListener('click', () => { dismissed.hand = vm().g.handNo; render(); });
$('#againBtn').addEventListener('click', () => {
  if (mode === 'ai') return newAiGame();
  online.rematch();
});
$('#viewBtn').addEventListener('click', () => { dismissed.over = true; render(); });
$('#overModal').addEventListener('click', e => { if (e.target === e.currentTarget) { dismissed.over = true; render(); } });
$('#homeBtn').addEventListener('click', toMenu);

$('#copyLink').addEventListener('click', async () => {
  const url = online.inviteUrl();
  try {
    await navigator.clipboard.writeText(url);
    toast(t('Invite link copied'));
  } catch {
    toast(url);
  }
});

// Keys: 1–9 play the n-th card of your hand, Enter/Space confirms the hand summary.
window.addEventListener('keydown', e => {
  if (!mode || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (/^[1-9]$/.test(e.key)) {
    const b = document.querySelectorAll('#hand button.card')[Number(e.key) - 1];
    if (b && !b.disabled) { e.preventDefault(); b.click(); }
  } else if ((e.key === 'Enter' || e.key === ' ') && !$('#handModal').hidden && !$('#nextBtn').disabled && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    nextHandNow();
  }
});

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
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
  const colors = [accent, accent, '#e9b22c', '#3f8a4f', '#c8372d', '#ffffff'];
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

// ── Tutorial ──
const tutorial = createTutorial({ pages: howtoPages, button: $('#helpBtn') });
$('#howtoBtn').addEventListener('click', () => tutorial.open());

// ── Boot: ?room=ABCD joins that table (invite link) ──

const roomParam = online.roomFromUrl();
if (roomParam) goOnline(() => online.join(roomParam, settings.name));
else render();
