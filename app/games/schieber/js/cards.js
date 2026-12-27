// Swiss-German card faces as inline SVG/HTML. Own drawings of the four suit symbols
// (Eicheln, Schellen, Rosen, Schilten); no images, scales with the --cw card width.
import { RANKS, rank, suit, SUITS } from './schieber.js';

const INK = '#2c2826';
const YEL = '#f2d33c';
const ICONS = [
  // Eicheln: yellow acorn in a dark green cup
  `<path d="M12 21v2.2" stroke="#1f5a32" stroke-width="1.4" stroke-linecap="round"/>
   <path d="M12 1.6c3.7 0 5.7 4.1 5.7 8.6 0 1.2-.2 2.2-.4 3H6.7c-.2-.8-.4-1.8-.4-3 0-4.5 2-8.6 5.7-8.6z" fill="${YEL}" stroke="${INK}" stroke-width=".8"/>
   <path d="M9.3 4.8c-.8 1.4-1.1 3.1-1.1 4.9" stroke="#fff6c4" stroke-width="1.2" fill="none" stroke-linecap="round"/>
   <path d="M5.4 12.4h13.2c0 4.8-2.9 8.8-6.6 8.8s-6.6-4-6.6-8.8z" fill="#1f5a32" stroke="${INK}" stroke-width=".8"/>
   <path d="M6.6 14.6h10.8M7.4 16.8h9.2M8.8 19h6.4" stroke="#4e9a5e" stroke-width=".8"/>`,
  // Schellen: yellow bell with a red band, knob and slot
  `<circle cx="12" cy="3" r="1.7" fill="#c8372d" stroke="${INK}" stroke-width=".7"/>
   <circle cx="12" cy="13.4" r="8.6" fill="${YEL}" stroke="${INK}" stroke-width=".8"/>
   <path d="M3.7 11.1c5.4 2.3 11.2 2.3 16.6 0 .3 1 .3 2.3.2 3.4-5.6 2.4-11.4 2.4-17 0-.1-1.1-.1-2.4.2-3.4z" fill="#c8372d" stroke="${INK}" stroke-width=".6"/>
   <path d="M9.6 18.6c1.6.8 3.2.8 4.8 0" stroke="${INK}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
   <path d="M6.8 8.6a6.4 6.4 0 0 1 3.6-3" stroke="#fff6c4" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
  // Rosen: five yellow petals, red heart, green sepals
  `<g fill="#2f7a3f"><path d="M12 .8l1.7 3.6h-3.4z"/><path d="M23 8.6l-3.2 2.3-1-3.2z"/><path d="M19 21.6l-2.9-2.6 3-1.7z"/><path d="M5 21.6l.1-4.3 3 1.7z"/><path d="M1 8.6l4.2-.9-1 3.2z"/></g>
   <g fill="${YEL}" stroke="#b5302a" stroke-width=".7"><circle cx="12" cy="6.4" r="4.1"/><circle cx="17.6" cy="10.5" r="4.1"/><circle cx="15.5" cy="17.1" r="4.1"/><circle cx="8.5" cy="17.1" r="4.1"/><circle cx="6.4" cy="10.5" r="4.1"/></g>
   <circle cx="12" cy="12.4" r="4.2" fill="#c8372d" stroke="#8a2019" stroke-width=".6"/>
   <circle cx="12" cy="12.4" r="1.8" fill="${YEL}"/>`,
  // Schilten: grey heraldic shield, checked chief and a dark chevron
  `<defs><clipPath id="schClip"><path d="M3.4 3.2h17.2v7.4c0 5.6-3.8 9.4-8.6 11.2-4.8-1.8-8.6-5.6-8.6-11.2z"/></clipPath></defs>
   <path d="M3.4 3.2h17.2v7.4c0 5.6-3.8 9.4-8.6 11.2-4.8-1.8-8.6-5.6-8.6-11.2z" fill="#ecebe8"/>
   <g clip-path="url(#schClip)" fill="#6b6762">
     <path d="M3.4 3.2h4.3v3h-4.3zM12 3.2h4.3v3H12zM7.7 6.2H12v3H7.7zM16.3 6.2h4.3v3h-4.3z"/>
     <path d="M2 12.2l10 5.6 10-5.6v3l-10 5.6-10-5.6z"/>
   </g>
   <path d="M3.4 9.2h17.2" stroke="${INK}" stroke-width=".7"/>
   <path d="M3.4 3.2h17.2v7.4c0 5.6-3.8 9.4-8.6 11.2-4.8-1.8-8.6-5.6-8.6-11.2z" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`,
];

export const suitIcon = (s, cls = 'si') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[s]}</svg>`;

/** Mode icon: suit symbol, or arrows for Obenabe / Undenufe. */
export function modeIcon(mode, cls = 'si') {
  if (mode < 4) return suitIcon(mode, cls);
  const up = mode === 4;
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${up ? 'M12 3l7 8h-4.5v10h-5V11H5z' : 'M12 21l7-8h-4.5V3h-5v10H5z'}" fill="currentColor"/></svg>`;
}

// Pip layouts for 6–9 as [col 0..2, row 0..4] on a 3×5 grid.
const PIPS = {
  0: [[0, 0], [2, 0], [0, 2], [2, 2], [0, 4], [2, 4]],
  1: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [0, 4], [2, 4]],
  2: [[0, 0], [2, 0], [0, 1.33], [2, 1.33], [0, 2.67], [2, 2.67], [0, 4], [2, 4]],
  3: [[0, 0], [2, 0], [0, 1.33], [2, 1.33], [1, 2], [0, 2.67], [2, 2.67], [0, 4], [2, 4]],
};

// Banner (the 10): red and blue flag on a diagonal staff, the suit in the middle.
const BANNER = s => `<svg class="banner" viewBox="0 0 40 56" aria-hidden="true">
  <path d="M15.2 16C10 18.2 6 16.4 2.6 12.4l4.2 12.4-4.2 12.4c5.6-3.4 12.4-4 19.8-3.2z" fill="#c8372d" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/>
  <path d="M15.2 16c7-1.8 15 1 22 6l-4 8.4 4 9.8c-6.6-3.2-11-5.6-14.8-6.2z" fill="#3a6fb5" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/>
  <path d="M10 3l20.6 51" stroke="#a8740f" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="10" cy="3" r="1.9" fill="#c8372d" stroke="${INK}" stroke-width=".6"/>
  <g transform="translate(23 1.5) scale(.6)">${ICONS[s]}</g></svg>`;

// Court figures (own simple drawings): two-tone costume per suit, hat by rank,
// the suit symbol held low (Under), raised (Ober) or at the chest (König).
const COSTUME = [['#c8372d', '#3a6fb5'], ['#3a6fb5', '#e9b22c'], ['#e9b22c', '#c8372d'], ['#3a6fb5', '#c8372d']];
const LABEL = { 5: 'UNDER', 6: 'OBER', 7: 'KÖNIG' };

function figure(s, r) {
  const [a, b] = COSTUME[s];
  const icon = (x, y, k = 0.5) => `<g transform="translate(${x} ${y}) scale(${k})">${ICONS[s]}</g>`;
  const hat = {
    5: `<path d="M14.6 14.4c0-4.4 2.6-6.8 5.4-6.8s5.4 2.4 5.4 6.8z" fill="${a}" stroke="${INK}" stroke-width=".6"/>
        <path d="M24 9.6c2.6-3.6 6-4.2 8.6-3-3.2.4-5.6 2.4-7.6 4.6z" fill="#2f7a3f" stroke="${INK}" stroke-width=".5"/>`,
    6: `<path d="M16 13.6h8l-1.2-8.4h-5.6z" fill="${b}" stroke="${INK}" stroke-width=".6"/>
        <path d="M13.6 12.8h12.8v2H13.6z" fill="${INK}"/>`,
    7: `<path d="M15 14l-.8-7 3 3.2 2.8-4.8 2.8 4.8 3-3.2-.8 7z" fill="#e9b22c" stroke="${INK}" stroke-width=".6" stroke-linejoin="round"/>
        <circle cx="20" cy="9.6" r=".9" fill="#c8372d"/>`,
  }[r];
  const beard = r === 7 ? `<path d="M15.8 18.6c.6 5 7.8 5 8.4 0-1.4 1.6-7 1.6-8.4 0z" fill="#8a5a2b"/>` : '';
  const arms = {
    5: `<path d="M14.2 25L9.4 36.6" stroke="${b}" stroke-width="3.4" stroke-linecap="round"/><path d="M25.8 25l3 8.4-3.4 2.4" stroke="${a}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>${icon(2.4, 34.6)}`,
    6: `<path d="M25.8 25l4.6-11.4" stroke="${a}" stroke-width="3.4" stroke-linecap="round"/><path d="M14.2 25l-2.6 9" stroke="${b}" stroke-width="3.4" stroke-linecap="round"/>${icon(25.2, 0.6)}`,
    7: `<path d="M10.6 17.6l4.4 26" stroke="#a8740f" stroke-width="1.6" stroke-linecap="round"/><circle cx="10.6" cy="17" r="1.6" fill="#e9b22c" stroke="${INK}" stroke-width=".5"/><path d="M14.2 25l-1.4 7" stroke="${b}" stroke-width="3.4" stroke-linecap="round"/><path d="M25.8 25l1.6 5.6-2.6 1.4" stroke="${a}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>${icon(23.4, 24.6)}`,
  }[r];
  return `<svg class="figure" viewBox="0 0 40 62" aria-hidden="true">
    <text x="20" y="61" text-anchor="middle" font-size="4.4" font-family="Georgia,serif" font-weight="700" fill="${INK}" letter-spacing=".3">${LABEL[r]}</text>
    <path d="M15.2 43h4.6v11.6h-4.6z" fill="${a}" stroke="${INK}" stroke-width=".5"/>
    <path d="M20.2 43h4.6v11.6h-4.6z" fill="${b}" stroke="${INK}" stroke-width=".5"/>
    <path d="M13.4 54.4h6.4v2.2h-7.2zM20.2 54.4h6.4l.8 2.2h-7.2z" fill="${INK}"/>
    <path d="M13.4 23.4h13.2l3.2 21.2H10.2z" fill="${b}" stroke="${INK}" stroke-width=".6" stroke-linejoin="round"/>
    <path d="M20 23.4h6.6l3.2 21.2H20z" fill="${a}"/>
    <path d="M13.4 23.4h13.2l3.2 21.2H10.2z" fill="none" stroke="${INK}" stroke-width=".6" stroke-linejoin="round"/>
    <path d="M11.8 34.4h16.4v2.2H11.8z" fill="#a8740f" stroke="${INK}" stroke-width=".4"/>
    ${arms}
    <path d="M17.6 21.4h4.8v2.6h-4.8z" fill="#f1c9a5"/>
    <path d="M15.4 23.2c1.8 2.2 7.4 2.2 9.2 0" stroke="#fffdf8" stroke-width="1.2" fill="none"/>
    <circle cx="20" cy="17.6" r="4.8" fill="#f1c9a5" stroke="${INK}" stroke-width=".6"/>
    <circle cx="18.3" cy="17" r=".55" fill="${INK}"/><circle cx="21.7" cy="17" r=".55" fill="${INK}"/>
    <path d="M18.6 19.6c.9.6 1.9.6 2.8 0" stroke="#a3524a" stroke-width=".6" fill="none" stroke-linecap="round"/>
    ${beard}${hat}
  </svg>`;
}

// Ass: two symbols joined by a red/blue ribbon (Schellen, Schilten) or a green vine.
function ace(s) {
  const icon = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${ICONS[s]}</g>`;
  const vine = s === 0 || s === 2;
  const band = vine
    ? `<path d="M20 15c-6 6 6 10 0 16s6 10 0 16" stroke="#2f7a3f" stroke-width="1.6" fill="none" stroke-linecap="round"/>
       <path d="M17.6 21.4c-3.4-.6-5-2.6-5-4.6 2.4 0 4.4 1.8 5 4.6zM22.4 27c3.4-.6 5-2.6 5-4.6-2.4 0-4.4 1.8-5 4.6zM17.6 37.4c-3.4-.6-5-2.6-5-4.6 2.4 0 4.4 1.8 5 4.6zM22.4 43c3.4-.6 5-2.6 5-4.6-2.4 0-4.4 1.8-5 4.6z" fill="#3f8a4f"/>`
    : `<path d="M8 24c8-4 16 4 24 0v8c-8 4-16-4-24 0z" fill="#3a6fb5" stroke="${INK}" stroke-width=".6"/>
       <path d="M8 24c8-4 16 4 24 0v3.4c-8 4-16-4-24 0z" fill="#c8372d"/>
       <path d="M8 24c8-4 16 4 24 0v8c-8 4-16-4-24 0z" fill="none" stroke="${INK}" stroke-width=".6"/>`;
  return `<svg class="acefig" viewBox="0 0 40 62" aria-hidden="true">${band}${icon(9, 0, 0.92)}${icon(9, 40, 0.92)}</svg>`;
}

function face(c) {
  const s = suit(c);
  const r = rank(c);
  if (r <= 3) {
    return `<span class="pips">${PIPS[r].map(([x, y]) => `<i style="left:${x * 50}%;top:${y * 25}%">${suitIcon(s)}</i>`).join('')}</span>`;
  }
  if (r === 4) return `<span class="art">${BANNER(s)}</span>`;
  if (r === 8) return `<span class="art ace">${ace(s)}</span>`;
  return `<span class="art court">${figure(s, r)}</span>`;
}

export const cardLabel = c => `${SUITS[suit(c)]} ${['6', '7', '8', '9', 'Banner', 'Under', 'Ober', 'König', 'Ass'][rank(c)]}`;

/** Card face. tag: 'button' for the playable hand, 'div' elsewhere. */
export function cardHTML(c, { tag = 'div', cls = '', attrs = '' } = {}) {
  const ix = `<span class="ix"><b>${RANKS[rank(c)]}</b>${suitIcon(suit(c))}</span>`;
  return `<${tag} class="card s${suit(c)} ${cls}" data-c="${c}" aria-label="${cardLabel(c)}" ${attrs}>${ix}${face(c)}<span class="ix flip">${`<b>${RANKS[rank(c)]}</b>`}${suitIcon(suit(c))}</span></${tag}>`;
}

export const backHTML = (cls = '') => `<div class="card back ${cls}" aria-hidden="true"></div>`;
