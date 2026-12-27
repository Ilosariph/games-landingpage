// Landing page language: translates the page (i18n.js) and, once the visitor
// picked a language with the toggle, passes it on to the game links (?lang=),
// since each game lives on its own subdomain with its own localStorage.
import { lang } from './i18n.js';

let chosen = null;
try { chosen = localStorage.getItem('lang'); } catch { /* storage blocked */ }
if (chosen) {
  for (const a of document.querySelectorAll('a[href*=".siwi.li"]')) {
    const url = new URL(a.href);
    url.searchParams.set('lang', lang);
    a.href = url;
  }
}
