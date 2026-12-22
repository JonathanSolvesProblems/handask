// Sign-Speak allows 10 hours of signing per 30 days on this account, shared by every visitor.
// The counter is Sign-Speak's own usage meter, so there is no second count here that could drift from it.
import { usage } from './signspeak.ts';

export const LIVE_SECONDS_PER_DAY = Number(process.env.LIVE_SECONDS_PER_DAY ?? 2400);
/** Counted from the moment a call is placed, so it covers the wait for a free slot (20 s) and the signing (38 s). */
export const MAX_CALL_SECONDS = 60;

let cached: { at: number; value: Awaited<ReturnType<typeof usage>> } | null = null;

export async function liveAllowance(): Promise<{ open: boolean; secondsLeftToday: number }> {
  if (!cached || Date.now() - cached.at > 15_000) cached = { at: Date.now(), value: await usage() };
  const { today, month, monthLimit } = cached.value;
  const left = Math.max(0, Math.min(LIVE_SECONDS_PER_DAY - today, monthLimit - month));
  return { open: left >= MAX_CALL_SECONDS, secondsLeftToday: Math.floor(left) };
}

// Second line of defence, per server instance: a single address cannot open calls back to back.
const seen = new Map<string, number[]>();
export function tooMany(request: Request, bucket: string, max: number, windowMs: number): boolean {
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const k = `${bucket}:${ip}`, now = Date.now(), hits = (seen.get(k) ?? []).filter((t) => now - t < windowMs);
  const full = hits.length >= max; if (!full) hits.push(now); seen.set(k, hits); // a refused try does not count, so waiting always helps
  if (seen.size > 5000) for (const [key, v] of seen) if (now - (v.at(-1) ?? 0) > windowMs) seen.delete(key);
  return full;
}
