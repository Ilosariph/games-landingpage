// SVG portraits drawn from a character's traits (see who-is-it.js). Returns markup strings.
import { t } from './i18n.js';

const HAIR = { black: '#2b2522', brown: '#7a4a2a', blonde: '#e3be5f', red: '#c4532c', grey: '#bdb7ae' };
const SKIN = ['#f4d4b6', '#e2b089', '#b97d55', '#7a5034'];
const SKIN_SHADE = ['#e6bc98', '#cf9870', '#a06844', '#663f27'];
const SHIRT = { red: '#d0583f', blue: '#4a78c4', green: '#5c9c58', yellow: '#e6b93c' };
const HAT = ['#3d4f6b', '#6b3d5c', '#4f6b3d'];
const INK = '#2c2826';

export function face(c) {
  const hair = HAIR[c.hair];
  const skin = SKIN[c.skin];
  const shade = SKIN_SHADE[c.skin];
  const bald = c.length === 'bald';
  const woman = c.gender === 'woman';
  const brow = bald ? INK : hair;
  const whiskers = HAIR[c.whiskers] ?? hair;
  const lips = woman ? '#b04a5a' : INK;
  const p = [];

  // Back hair (long falls behind the shoulders).
  if (c.length === 'long' && !c.curly) p.push(`<path d="M24 50 Q22 20 50 19 Q78 20 76 50 L80 92 Q50 100 20 92 Z" fill="${hair}"/>`);
  if (c.length === 'long' && c.curly) {
    const curls = [[24, 52], [76, 52], [22, 62], [78, 62], [21, 72], [79, 72], [22, 82], [78, 82], [28, 89], [72, 89]];
    p.push(`<g fill="${hair}"><path d="M25 48 Q50 30 75 48 L77 90 Q50 96 23 90 Z"/>${curls.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5"/>`).join('')}</g>`);
  }

  // Shirt, neck, ears, head.
  p.push(`<path d="M8 112 Q10 84 50 82 Q90 84 92 112 Z" fill="${SHIRT[c.shirt]}"/>`);
  p.push(`<path d="M41 72 h18 v12 q-9 6 -18 0 Z" fill="${shade}"/>`);
  p.push(`<circle cx="26" cy="54" r="5" fill="${shade}"/><circle cx="74" cy="54" r="5" fill="${shade}"/>`);
  p.push(`<ellipse cx="50" cy="52" rx="${woman ? 22 : 23.5}" ry="27" fill="${skin}"/>`);
  if (woman) p.push(`<circle cx="36" cy="60" r="4" fill="#e0707a" opacity="0.28"/><circle cx="64" cy="60" r="4" fill="#e0707a" opacity="0.28"/>`);
  if (c.earrings) p.push(`<circle cx="25" cy="62" r="2.6" fill="#e8b830" stroke="#a87e14" stroke-width="0.8"/><circle cx="75" cy="62" r="2.6" fill="#e8b830" stroke="#a87e14" stroke-width="0.8"/>`);

  // Beard sits under the face features.
  if (c.facial === 'beard') p.push(`<path d="M27 52 Q27 82 50 84 Q73 82 73 52 Q71 70 62 71 Q50 64 38 71 Q29 70 27 52 Z" fill="${whiskers}"/>`);

  // Eyes, brows, nose.
  p.push(`<circle cx="41" cy="51" r="2.6" fill="${INK}"/><circle cx="59" cy="51" r="2.6" fill="${INK}"/>`);
  if (woman) p.push(`<path d="M37.6 49.2 L35.4 47.6 M38.6 48 L37.2 46 M62.4 49.2 L64.6 47.6 M61.4 48 L62.8 46" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>`);
  p.push(`<path d="M36 44 Q41 41 46 44 M54 44 Q59 41 64 44" stroke="${brow}" stroke-width="${woman ? 1.6 : 2.6}" fill="none" stroke-linecap="round"/>`);
  p.push(`<path d="M50 54 Q47 61 51 62" stroke="${shade}" stroke-width="2" fill="none" stroke-linecap="round"/>`);
  if (c.glasses) p.push(`<g stroke="${INK}" stroke-width="1.8" fill="rgba(255,255,255,0.18)"><circle cx="41" cy="51" r="6.5"/><circle cx="59" cy="51" r="6.5"/></g><path d="M47.5 51 h5 M34.5 50 L27 48 M65.5 50 L73 48" stroke="${INK}" stroke-width="1.8"/>`);

  // Mouth and moustache.
  const mouthY = c.facial === 'beard' ? 69 : 68;
  p.push(c.smile
    ? `<path d="M42 ${mouthY - 1} Q50 ${mouthY + 6} 58 ${mouthY - 1}" stroke="${lips}" stroke-width="${woman ? 2.4 : 2}" fill="${c.facial === 'beard' ? 'none' : '#fff'}" stroke-linejoin="round"/>`
    : `<path d="M44 ${mouthY + 1} H56" stroke="${lips}" stroke-width="${woman ? 2.6 : 2}" stroke-linecap="round"/>`);
  if (c.facial !== 'none') p.push(`<path d="M40 66 Q45 61 50 64 Q55 61 60 66 Q55 65 50 66.5 Q45 65 40 66 Z" fill="${whiskers}" stroke="${whiskers}" stroke-width="1.5" stroke-linejoin="round"/>`);

  // Front hair.
  if (c.length === 'short' && !c.curly) p.push(`<path d="M26 50 Q24 22 50 22 Q76 22 74 50 Q72 38 64 34 Q50 40 34 34 Q28 38 26 50 Z" fill="${hair}"/>`);
  if (c.length === 'long' && !c.curly) p.push(`<path d="M26 56 Q22 22 50 22 Q78 22 74 56 Q72 36 58 32 Q46 40 32 36 Q28 42 26 56 Z" fill="${hair}"/>`);
  if (c.length !== 'bald' && c.curly) {
    const curls = [[28, 44], [30, 34], [38, 27], [48, 24], [58, 25], [67, 30], [72, 39], [73, 48], [27, 52]];
    p.push(`<g fill="${hair}">${curls.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5"/>`).join('')}</g>`);
  }

  // Hat on top.
  if (c.hat >= 0) p.push(`<path d="M28 36 Q28 12 50 12 Q72 12 72 36 Z" fill="${HAT[c.hat]}"/><rect x="18" y="33" width="64" height="6" rx="3" fill="${HAT[c.hat]}"/><rect x="28" y="29" width="44" height="4" fill="rgba(255,255,255,0.25)"/>`);

  return `<svg viewBox="0 0 100 112" aria-hidden="true">${p.join('')}</svg>`;
}

/** Short description for screen readers (phrases are translation keys, see de.js `dynamic`). */
export function describe(c) {
  const bits = [c.gender, c.length === 'bald' ? 'bald' : `${c.length} ${c.curly ? 'curly' : 'straight'} ${c.hair} hair`];
  if (c.glasses) bits.push('glasses');
  if (c.facial !== 'none') bits.push(`${c.whiskers} ${c.facial}`);
  if (c.hat >= 0) bits.push('hat');
  if (c.earrings) bits.push('earrings');
  if (c.smile) bits.push('smiling');
  bits.push(`${c.shirt} shirt`);
  return `${c.name}: ${bits.map(b => t(b)).join(', ')}`;
}
