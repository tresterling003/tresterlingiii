import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './display.css';
import { IS_CONFIGURED } from '../shared/env';
import { DisplayApp } from './app';
import { h } from './dom';

const STAGE_W = 1920;
const STAGE_H = 1080;

function screenCode(): string | null {
  const fromPath = /\/tv\/([0-9]{6})\/?$/.exec(window.location.pathname);
  if (fromPath) return fromPath[1];
  const params = new URLSearchParams(window.location.search);
  const fromQuery = (params.get('code') || params.get('screen') || '').trim();
  return /^[0-9]{6}$/.test(fromQuery) ? fromQuery : null;
}

/** Scale the fixed 1920x1080 stage to fit any screen, centered. */
function fitStage(stage: HTMLElement): void {
  const fit = () => {
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    const scale = Math.min(w / STAGE_W, hgt / STAGE_H);
    const x = (w - STAGE_W * scale) / 2;
    const y = (hgt - STAGE_H * scale) / 2;
    stage.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  };
  fit();
  window.addEventListener('resize', fit);
}

/** In a normal browser, F or a double-click toggles full screen. */
function fullscreenShortcuts(): void {
  const toggle = () => {
    const doc = document as Document & { webkitFullscreenElement?: Element };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) void document.exitFullscreen?.();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  window.addEventListener('dblclick', toggle);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'f' || event.key === 'F') toggle();
  });
}

function showCodeEntry(): void {
  const input = h('input', { inputmode: 'numeric', maxlength: '6', autocomplete: 'off', placeholder: '000000', 'aria-label': 'Screen code' });
  const form = h(
    'form',
    null,
    h('h1', { text: 'Lobby TV' }),
    h('p', { text: 'Type the 6-digit screen code shown in Lobby TV → TVs.' }),
    input,
    h('button', { type: 'submit', text: 'Start this screen' }),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = input.value.replace(/\D/g, '');
    if (code.length === 6) window.location.href = `/tv/${code}`;
    else input.focus();
  });
  document.body.appendChild(h('div', { class: 'code-entry' }, form));
  input.focus();
}

function showNotConfigured(stage: HTMLElement): void {
  stage.appendChild(
    h(
      'div',
      { class: 'notice' },
      h('h1', { class: 'condensed', text: 'Lobby TV is almost set up' }),
      h('p', { text: 'This website is not connected to its Supabase database yet. Add the two Supabase settings in Vercel and redeploy (SETUP.md, step 4).' }),
    ),
  );
}

const stage = document.getElementById('stage') as HTMLElement;
fitStage(stage);
const params = new URLSearchParams(window.location.search);
const preview = params.has('preview');
if (!preview) fullscreenShortcuts();

if (!IS_CONFIGURED) {
  showNotConfigured(stage);
} else {
  const code = screenCode();
  if (!code) showCodeEntry();
  else void new DisplayApp(code, preview, stage).start();
}
