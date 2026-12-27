// Build the offline app bundle: sync the game submodules into app/games/ and
// (re)generate app/sw.js with a precache list covering every file under app/.
//
//   node tools/sync-games.mjs
//
// 1. games/<slug>/public/*  →  app/games/<slug>/   (copy)
// 2. In each copied index.html, the Google-Fonts <link>s are rewritten to the
//    self-hosted app/fonts/fonts.css (see fetch-fonts.mjs), so games work offline.
// 3. Online-mode patches for the games with WebSocket multiplayer
//    (see ONLINE_GAMES) — bundle copies only, the
//    submodule sources stay untouched:
//    a. the "vs Player / online" panel gets a data-online-panel marker plus a
//       tiny script that hides it while navigator.onLine is false (online play
//       needs a game server; offline it would dead-end on "Cannot reach the
//       server"). It reappears automatically when the network returns.
//    b. when the bundle runs from localhost (the Capacitor APK serves assets
//       from https://localhost, where no game server exists), the WebSocket URL
//       and the invite-link origin are pointed at the live siwi.li game server,
//       so online play works from the APK too. Any other origin keeps the
//       original same-origin behaviour.
//    Every patch asserts its pattern matches exactly once — if a game update
//    changes the markup, sync fails loudly instead of silently skipping.
// 4. app/sw.js is regenerated with a content-hash cache name and the full
//    precache list (sw.js itself is excluded — the browser manages it).
import { cp, rm, mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gamesDir = path.join(repo, 'games');
const appDir = path.join(repo, 'app');
const bundleGames = path.join(appDir, 'games');

// slug → live game server (used when the bundle runs from localhost, i.e. in the APK),
// the heading that starts the online panel, the file holding the WebSocket code
// and the invite-link expression to rewrite.
const INVITE_MAIN = {
  find: 'const url = `${location.origin}${location.pathname}?room=${online.code}`;',
  repl: (host) => 'const url = ' + IS_LOCALHOST + ' ? `https://' + host + '/?room=${online.code}` : `${location.origin}${location.pathname}?room=${online.code}`;',
};
const INVITE_API = {
  find: "inviteUrl: () => `${location.origin}${location.pathname}?room=${api.s?.code ?? ''}`,",
  repl: (host) => 'inviteUrl: () => (' + IS_LOCALHOST + ' ? `https://' + host + "/` : `${location.origin}${location.pathname}`) + `?room=${api.s?.code ?? ''}`,",
};
const ONLINE_GAMES = {
  battleships: { host: 'battleships.siwi.li', panel: 'vs Player', js: 'main.js', invite: INVITE_MAIN },
  'connect-four': { host: 'connect-four.siwi.li', panel: 'vs Player', js: 'main.js', invite: INVITE_MAIN },
  'tic-tac-toe': { host: 'tic-tac-toe.siwi.li', panel: 'vs Player', js: 'main.js', invite: INVITE_MAIN },
  'who-is-it': { host: 'who-is-it.siwi.li', panel: 'vs Player', js: 'online.js', invite: INVITE_API },
  schieber: { host: 'schieber.siwi.li', panel: 'Online table', js: 'online.js', invite: INVITE_API },
};

// Patch helper: `find` must occur exactly once in `text`.
function patchOnce(text, find, repl, what) {
  const i = text.indexOf(find);
  if (i === -1) throw new Error(`${what}: pattern not found`);
  if (text.indexOf(find, i + find.length) !== -1) throw new Error(`${what}: pattern not unique`);
  return text.slice(0, i) + repl + text.slice(i + find.length);
}

const IS_LOCALHOST = "['localhost', '127.0.0.1'].includes(location.hostname)";

const OFFLINE_SCRIPT = `<script>
/* Added by tools/sync-games.mjs — online play needs the game servers.
   Hide the online panel while offline so it can't dead-end on
   "Cannot reach the server"; it reappears when the network returns. */
(function () {
  var panel = document.querySelector('[data-online-panel]');
  if (!panel) return;
  function sync() { panel.style.display = navigator.onLine ? '' : 'none'; }
  addEventListener('online', sync);
  addEventListener('offline', sync);
  sync();
})();
</script>`;

// ── 1. copy games ────────────────────────────────────────────────────────────
const slugs = (await readdir(gamesDir, { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();
if (slugs.length === 0) throw new Error('no games found under games/ (run: git submodule update --init)');

await rm(bundleGames, { recursive: true, force: true });
await mkdir(bundleGames, { recursive: true });

for (const slug of slugs) {
  const dst = path.join(bundleGames, slug);
  await cp(path.join(gamesDir, slug, 'public'), dst, { recursive: true });
  const online = ONLINE_GAMES[slug];
  const canonical = online?.host;

  // ── 2. rewrite font links → self-hosted ────────────────────────────────────
  const idx = path.join(dst, 'index.html');
  let html = await readFile(idx, 'utf8');
  html = html
    .replace(/<link[^>]+href="https:\/\/fonts\.(?:googleapis|gstatic)\.com"[^>]*>\s*/g, '')
    .replace(
      /<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2[^"]*"[^>]*>/,
      '<link rel="stylesheet" href="../fonts/fonts.css">',
    );

  // ── 3a. mark + hide-when-offline the online panel ──────────────────────────
  if (canonical) {
    html = patchOnce(
      html,
      `<div class="panel">\n      <h2>${online.panel}`,
      `<div class="panel" data-online-panel>\n      <h2>${online.panel}`,
      `${slug}/index.html online panel`,
    );
    html = patchOnce(html, '</body>', OFFLINE_SCRIPT + '\n</body>', `${slug}/index.html </body>`);
  }
  await writeFile(idx, html);

  // ── 3b. point online mode at the live server when running from localhost ──
  if (canonical) {
    const mainJs = path.join(dst, 'js', online.js);
    let js = await readFile(mainJs, 'utf8');
    js = patchOnce(
      js,
      "const wsUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;",
      'const wsUrl = () => (' + IS_LOCALHOST + "\n"
        + `  ? 'wss://${canonical}/ws' // app bundle on localhost (APK): no server here, use the live one\n`
        + '  : `${location.protocol === \'https:\' ? \'wss\' : \'ws\'}://${location.host}/ws`);',
      `${slug}/js/${online.js} wsUrl`,
    );
    js = patchOnce(js, online.invite.find, online.invite.repl(canonical), `${slug}/js/${online.js} invite link`);
    await writeFile(mainJs, js);
  }
  console.log('synced', slug, canonical ? '(online mode → ' + canonical + ')' : '');
}

// ── 4. precache list + sw.js ─────────────────────────────────────────────────
async function walk(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, base)));
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

const files = (await walk(appDir))
  .filter((f) => f !== 'sw.js') // the browser manages sw.js separately
  .sort();

const hash = createHash('sha256');
for (const f of files) {
  hash.update(f);
  hash.update(await readFile(path.join(appDir, f)));
}
const version = hash.digest('hex').slice(0, 10);

const sw = `/* Generated by tools/sync-games.mjs — do not edit by hand. */
const CACHE = 'siwi-games-${version}';
const PRECACHE = ${JSON.stringify(files, null, 1)};

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch cross-origin requests
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => {
            if (req.mode === 'navigate') return caches.match('index.html');
            return new Response('Offline', { status: 504, statusText: 'Offline' });
          }),
    ),
  );
});
`;

await writeFile(path.join(appDir, 'sw.js'), sw);
const bytes = (await Promise.all(files.map((f) => readFile(path.join(appDir, f))))).reduce((a, b) => a + b.length, 0);
console.log(`sw.js written: ${files.length} files precached, ${(bytes / 1024 / 1024).toFixed(2)} MB, cache siwi-games-${version}`);