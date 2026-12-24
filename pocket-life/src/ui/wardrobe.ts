import { BOTTOMS, HAIR, SKIN, TOPS } from '../sim/people';
import type { Look } from '../sim/types';
import { h } from './dom';

const HAIR_NAMES = ['Short', 'Long', 'Quiff', 'Top bun', 'Low bun', 'Curly'];
const dark = (c: string, k = 0.86) => `#${[1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
/** A paper-doll drawing of the person you are making. */
function doll(l: Look): string {
  const w = 21 * l.build, hair = ['M38 36a22 21 0 0 1 44 0c-8-9-30-12-44 0Z', 'M36 70c-4-20-2-55 24-55s28 35 24 55l-9-2V38c-10-7-20-7-30 0v30Z', 'M36 38c-2-10 4-20 12-21l2-6 7 5 8-6 2 6c9 2 17 10 15 22-8-9-32-12-46 0Z', 'M38 36a22 21 0 0 1 44 0c-8-9-30-12-44 0ZM51 13a9 9 0 1 1 18 0Z', 'M38 36a22 21 0 0 1 44 0c-8-9-30-12-44 0ZM78 52a8 8 0 1 0 8-9Z', 'M35 44a12 12 0 0 1 3-20 14 14 0 0 1 20-12 14 14 0 0 1 22 9 12 12 0 0 1 5 23c-6-12-40-14-50 0Z'][l.hairStyle]!;
  return `<svg viewBox="0 0 120 ${Math.round(150 + l.height * 40)}" role="img" aria-label="You">
    <g transform="translate(60 0) scale(1 ${l.height / 1.72}) translate(-60 0)">
    <path d="M${60 - w * 0.75} 128h${w * 1.5}l-2 72h-${w * 0.55}l-${w * 0.17}-52-${w * 0.17} 52h-${w * 0.55}Z" fill="${l.bottom}"/>
    <path d="M${60 - w * 0.8} 197h${w * 0.65}v9h-${w * 0.8}q0-8 ${w * 0.15}-9ZM${60 + w * 0.15} 197h${w * 0.65}q${w * 0.15} 1 ${w * 0.15} 9h-${w * 0.8}Z" fill="${l.shoes}"/>
    <rect x="${60 - w - 9}" y="78" width="13" height="52" rx="6.500" fill="${l.skin}"/><rect x="${60 + w - 4}" y="78" width="13" height="52" rx="6.500" fill="${l.skin}"/>
    <rect x="${60 - w - 10}" y="68" width="16" height="34" rx="7" fill="${dark(l.top)}"/><rect x="${60 + w - 6}" y="68" width="16" height="34" rx="7" fill="${dark(l.top)}"/>
    <rect x="${60 - w}" y="65" width="${2 * w}" height="70" rx="13" fill="${l.top}"/>
    <rect x="53" y="54" width="14" height="16" fill="${dark(l.skin, 0.9)}"/><ellipse cx="60" cy="40" rx="20" ry="22" fill="${l.skin}"/>
    <circle cx="52" cy="42" r="2.400" fill="#2a211d"/><circle cx="68" cy="42" r="2.400" fill="#2a211d"/><path d="M54 51q6 5 12 0" fill="none" stroke="#8d4a42" stroke-width="2" stroke-linecap="round"/>
    <path d="${hair}" fill="${l.hair}"/>${l.hat ? '<path d="M30 28h60q-3-5-12-6-3-14-18-14t-18 14q-9 1-12 6Z" fill="#d8b878"/>' : ''}</g></svg>`;
}
export function wardrobe(start: Look, name: string, label: string, done: (name: string, look: Look) => void): HTMLElement {
  const look = { ...start }, figure = h('div', { class: 'doll' }), draw = () => { figure.innerHTML = doll(look); };
  const input = h('input', { type: 'text', maxlength: 28, value: name, placeholder: 'Your name', 'aria-label': 'Your name', required: true });
  const row = (title: string, key: 'skin' | 'hair' | 'top' | 'bottom', colors: string[]) => {
    const box = h('div', { class: 'swatches', role: 'group', 'aria-label': title });
    colors.forEach((c, i) => box.append(h('button', { type: 'button', style: `--c:${c}`, 'aria-label': `${title} ${i + 1}`, 'aria-pressed': String(look[key] === c), onclick: (e: Event) => { look[key] = c; for (const b of box.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); } })));
    return h('div', { class: 'pick' }, h('span', {}, title), box);
  };
  const range = (title: string, key: 'height' | 'build', min: number, max: number) => { const r = h('input', { type: 'range', min, max, step: 0.01, value: look[key], 'aria-label': title }); r.addEventListener('input', () => { look[key] = Number(r.value); draw(); }); return h('label', { class: 'pick' }, h('span', {}, title), r); };
  const styles = h('div', { class: 'chips' });
  HAIR_NAMES.forEach((n, i) => styles.append(h('button', { type: 'button', 'aria-pressed': String(look.hairStyle === i), onclick: (e: Event) => { look.hairStyle = i; for (const b of styles.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); } }, n)));
  const hat = h('input', { type: 'checkbox', checked: look.hat });
  hat.addEventListener('change', () => { look.hat = hat.checked; draw(); });
  draw();
  return h('form', { class: 'wardrobe', onsubmit: (e: Event) => { e.preventDefault(); done(input.value.trim(), look); } }, figure,
    h('div', { class: 'fields' }, input, row('Skin', 'skin', SKIN), h('div', { class: 'pick' }, h('span', {}, 'Hair'), styles), row('Hair colour', 'hair', HAIR), row('Top', 'top', TOPS), row('Bottoms', 'bottom', BOTTOMS), range('Height', 'height', 1.5, 1.95), range('Build', 'build', 0.84, 1.2), h('label', { class: 'pick tick' }, hat, 'Sun hat')),
    h('button', { class: 'go' }, label));
}
