import { NoKeyError, SignSpeakError } from './signspeak.ts';

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

export async function readJson<T>(request: Request, maxBytes = 64_000): Promise<T | null> {
  const text = await request.text().catch(() => '');
  if (!text || text.length > maxBytes) return null;
  try { const v: unknown = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : null; } catch { return null; }
}

/** Every failure leaves with a reason the page can act on. Nothing internal is passed to the browser. */
export function failure(e: unknown): Response {
  if (e instanceof SignSpeakError) {
    console.error('sign-speak', e.status, e.code);
    if (e.status === 402 || e.code === 'quota_exceeded' || e.code === 'insufficient_credits') return json({ error: 'live_closed' }, 503);
    if (e.status === 429) return json({ error: 'busy' }, 503);
    return json({ error: 'sign_speak_unavailable' }, 502);
  }
  if (e instanceof NoKeyError) return json({ error: 'no_key' }, 503);
  console.error(e instanceof Error ? `${e.name}: ${e.message}` : 'unknown error');
  return json({ error: 'server' }, 500);
}
