/*
 * GET /api/power?code=123456 -> { found, on, reason, until_ms, server_ms }
 * The Fire TV app asks this every few minutes while the stick sleeps for the night, so
 * "Turn all TVs on now" on the website wakes it (and the TV) without anyone going to it.
 */
import { json, rpc, serverEnv } from './_lib/server.js';

interface PowerAnswer {
  found: boolean;
  on?: boolean;
  reason?: string;
  until?: string | null;
  server_time?: string;
}

export function readPower(answer: PowerAnswer): Record<string, unknown> {
  if (!answer || !answer.found) return { found: false };
  const until = answer.until ? Date.parse(answer.until) : NaN;
  const server = answer.server_time ? Date.parse(answer.server_time) : Date.now();
  return {
    found: true,
    on: answer.on !== false,
    reason: answer.reason || 'always',
    until_ms: Number.isFinite(until) ? until : 0,
    server_ms: Number.isFinite(server) ? server : Date.now(),
  };
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405, { Allow: 'GET' });
    const code = new URL(request.url).searchParams.get('code') || '';
    if (!/^[1-9][0-9]{5}$/.test(code)) return json({ error: 'Add ?code= with the TV’s 6-digit code.' }, 400);
    const env = serverEnv();
    if (!env) return json({ error: 'This website’s Supabase server settings are missing.' }, 503);
    try {
      return json(readPower(await rpc<PowerAnswer>(env, 'display_power', { p_code: code })));
    } catch (error) {
      console.error('[lobby-tv power] failed', error);
      return json({ error: 'Could not check right now.' }, 502);
    }
  },
};
