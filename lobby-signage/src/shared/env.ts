declare const __APP_VERSION__: string;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

// VITE_* is set by hand (SETUP.md). NEXT_PUBLIC_SUPABASE_* is added automatically when Supabase
// is connected through the Vercel Marketplace. Both are public values, safe in the browser.
const env = import.meta.env;

export const SUPABASE_URL: string = String(env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

export const SUPABASE_KEY: string = String(
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '',
).trim();

export const IS_CONFIGURED = /^https?:\/\//.test(SUPABASE_URL) && SUPABASE_KEY.length > 20;

export const MEDIA_BUCKET = 'media';

/** Largest file Supabase's free plan accepts in one upload. */
export const MAX_UPLOAD_BYTES = 50_000_000;

export function publicFileUrl(path: string): string {
  const safe = path.split('/').map(encodeURIComponent).join('/');
  return `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${safe}`;
}

/** The address a TV opens, e.g. https://lobby.example.com/tv/482915 */
export function displayUrl(code: string, origin: string = window.location.origin): string {
  return `${origin}/tv/${code}`;
}
