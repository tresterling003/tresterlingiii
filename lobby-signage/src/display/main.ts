import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../shared/fonts.css';
import './display.css';
import { IS_CONFIGURED } from '../shared/env';
import { DisplayApp } from './app';
import { h } from './dom';
import { setUpFullscreen } from './fullscreen';
import { startSlidePreview } from './slide-preview';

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

/** This screen's code, remembered so /tv/ (and the installed app) opens it again. */
const LAST_CODE_KEY = 'lobbytv.code';

function savedCode(): string | null {
  try {
    const code = localStorage.getItem(LAST_CODE_KEY);
    return code && /^[0-9]{6}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

function rememberCode(code: string): void {
  try {
    localStorage.setItem(LAST_CODE_KEY, code);
  } catch {
    // private browsing: nothing to remember
  }
}

function showCodeEntry(): void {
  const input = h('input', { inputmode: 'numeric', maxlength: '6', autocomplete: 'off', placeholder: '000000', 'aria-label': 'Screen code' });
  input.value = savedCode() || '';
  const form = h(
    'form',
    null,
    h('h1', { text: 'Lobby TV' }),
    h('p', { text: 'Type the 6-digit screen code shown in Lobby TV → TVs.' }),
    input,
    h('button', { type: 'submit', text: 'Start this screen' }),
    h('p', { class: 'code-entry-tip', text: 'Tip: this screen remembers its code, so next time just open this address.' }),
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

if (params.has('slide')) {
  startSlidePreview(stage);
} else if (!IS_CONFIGURED) {
  showNotConfigured(stage);
} else {
  const code = screenCode();
  const lastCode = savedCode();
  if (code) {
    if (!preview) {
      rememberCode(code);
      setUpFullscreen(stage);
    }
    void new DisplayApp(code, preview, stage).start();
  } else if (lastCode && !params.has('change')) {
    // /tv/ on a screen that has been set up before (or the installed app): straight to its slides.
    window.location.replace(`/tv/${lastCode}`);
  } else {
    showCodeEntry();
  }
}
