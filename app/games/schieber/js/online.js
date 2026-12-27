// Online play over /ws: connect, reconnect with backoff, keep the seat token so a
// reload or dropped connection rejoins the same seat. The server is authoritative;
// this module only forwards intents/moves and hands every snapshot to the UI.
//
//   const online = createOnline({ key: 'sch-online', onChange, onError, onToast });
//   online.create(name, { length, level }) / online.quick(name) / online.join(code, name)
//   online.move(m) / online.rematch() / online.leave()
//   online.begin() (host: start, bots fill empty seats) / online.config({ length, level }) / online.sit(seat)
//   online.s → { code, token, state, connected, retry } or null when not online

export const CODE_LEN = 4;

export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);

const wsUrl = () => (['localhost', '127.0.0.1'].includes(location.hostname)
  ? 'wss://schieber.siwi.li/ws' // app bundle on localhost (APK): no server here, use the live one
  : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);

export function createOnline({ key, onChange, onError, onToast }) {
  // localStorage: offer "Rejoin room" in the menu after closing the tab.
  const saved = {
    get() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } },
    del() { try { localStorage.removeItem(key); } catch { /* storage unavailable */ } },
  };
  // sessionStorage: per-tab seat, so a second tab opening an invite link joins as another player.
  const tabSeat = {
    get() { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } },
    set(v) { try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } },
    del() { try { sessionStorage.removeItem(key); } catch { /* storage unavailable */ } },
  };

  const api = { s: null, saved: () => saved.get() };

  function send(msg) {
    if (api.s?.ws?.readyState === WebSocket.OPEN) api.s.ws.send(JSON.stringify(msg));
  }

  function start(intent, seat = null) {
    if (api.s) leave(false);
    api.s = { ws: null, code: seat?.code ?? null, token: seat?.token ?? null, intent, state: null, connected: false, retry: 0, retryTimer: null };
    connect();
    onChange();
  }

  function connect() {
    const s = api.s;
    if (!s || (s.ws && s.ws.readyState <= WebSocket.OPEN)) return;
    const ws = new WebSocket(wsUrl());
    s.ws = ws;
    ws.onopen = () => {
      s.connected = true;
      s.retry = 0;
      if (s.code && s.token) send({ t: 'join', code: s.code, token: s.token });
      else if (s.intent) send(s.intent);
      onChange();
    };
    ws.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      onServer(m);
    };
    ws.onclose = () => {
      if (api.s !== s || s.ws !== ws) return;
      s.ws = null;
      s.connected = false;
      s.retryTimer = setTimeout(connect, Math.min(8000, 500 * 2 ** s.retry++));
      onChange();
    };
  }

  function onServer(m) {
    const s = api.s;
    if (!s) return;
    if (m.t === 'room') {
      s.code = m.code;
      s.token = m.token;
      s.intent = null;
      saved.set({ code: m.code, token: m.token });
      tabSeat.set({ code: m.code, token: m.token });
      history.replaceState(null, '', `?room=${m.code}`);
    } else if (m.t === 'state') {
      const prev = s.state;
      s.state = m;
      onChange(prev);
      return;
    } else if (m.t === 'error') {
      if (m.gone || m.fatal) {
        leave(!m.fatal);
        onError(m.msg);
        return;
      }
      onToast(m.msg);
    }
    onChange();
  }

  function leave(notify = true) {
    const s = api.s;
    if (!s) return;
    if (notify) send({ t: 'leave' });
    clearTimeout(s.retryTimer);
    api.s = null;
    s.ws?.close();
    saved.del();
    tabSeat.del();
    if (location.search) history.replaceState(null, '', location.pathname);
    onChange();
  }

  function reconnectNow() {
    const s = api.s;
    if (!s || s.connected) return;
    clearTimeout(s.retryTimer);
    s.retry = 0;
    const ws = s.ws;
    s.ws = null;
    if (ws) { ws.onclose = null; ws.close(); }
    connect();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && api.s && !api.s.ws) connect();
  });

  Object.assign(api, {
    create: (name, opts = {}) => start({ t: 'create', name, ...opts }),
    quick: name => start({ t: 'quick', name }),
    // Reuses this tab's (or the explicitly saved) token for the same room, else takes a free seat.
    join: (code, name, seat = tabSeat.get()) => start({ t: 'join', code, name }, seat?.code === code ? seat : null),
    move: m => send({ t: 'move', m }),
    rematch: () => send({ t: 'rematch' }),
    begin: () => send({ t: 'start' }),
    config: opts => send({ t: 'config', ...opts }),
    sit: to => send({ t: 'seat', to }),
    leave,
    reconnectNow,
    inviteUrl: () => (['localhost', '127.0.0.1'].includes(location.hostname) ? `https://schieber.siwi.li/` : `${location.origin}${location.pathname}`) + `?room=${api.s?.code ?? ''}`,
    // ?room=ABCD on load → join that room (call once at boot).
    roomFromUrl: () => {
      const code = cleanCode(new URLSearchParams(location.search).get('room'));
      return code.length === CODE_LEN ? code : null;
    },
  });
  return api;
}
