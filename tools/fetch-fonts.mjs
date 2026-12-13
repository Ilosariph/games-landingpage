// One-shot tool: download the Google Fonts the games use and self-host them under
// app/fonts/, so the offline app bundle needs no network. The output (fonts.css +
// files/) is committed — re-run only when the games change their font setup:
//   node app/fetch-fonts.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(here, '..', 'app');
const fontsDir = path.join(appDir, 'fonts');
const filesDir = path.join(fontsDir, 'files');

// Same URL every game loads from <link href="..."> in its index.html.
const CSS_URL =
  'https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Fraunces:opsz,wght@9..144,400;9..144,700&display=swap';
// A modern Chrome UA makes Google serve woff2 subsets instead of legacy formats.
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

await mkdir(filesDir, { recursive: true });

const cssRes = await fetch(CSS_URL, { headers: { 'User-Agent': UA } });
if (!cssRes.ok) throw new Error(`fonts css: HTTP ${cssRes.status}`);
let css = await cssRes.text();

const urlRe = /url\((['"]?)(https:\/\/fonts\.gstatic\.com\/[^)'"]+?\.woff2)\1\)/g;
const urls = [...new Set([...css.matchAll(urlRe)].map((m) => m[2]))];
if (urls.length === 0) throw new Error('no woff2 urls found in fonts css');

let total = 0;
for (const u of urls) {
  const name = path.basename(new URL(u).pathname);
  const res = await fetch(u, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`font ${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(path.join(filesDir, name), buf);
  css = css.split(u).join(`files/${name}`);
  total += buf.length;
  console.log('font', name, `${(buf.length / 1024).toFixed(1)} kB`);
}

await writeFile(path.join(fontsDir, 'fonts.css'), css);
console.log(`done: ${urls.length} files, ${(total / 1024).toFixed(1)} kB → app/fonts/`);