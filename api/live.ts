// GET: is live signing open today?  POST {clip?}: prepare a call.  POST {ticket, sdp}: place it.  POST {end}: hang up.
import { waitUntil } from '@vercel/functions';
import { endLiveCall, mintLiveSecret, openLiveCall } from '../lib/signspeak.ts';
import { liveAllowance, MAX_CALL_SECONDS, tooMany } from '../lib/limits.ts';
import { failure, json, readJson } from '../lib/http.ts';
import { open, seal } from '../lib/ticket.ts';

export const config = { maxDuration: 90 };
/** A whole office can share one address, so these are far more than one person needs. The signing time everybody shares has its own daily limit in lib/limits.ts. */
const CALLS_PER_TEN_MINUTES = 40, CALLS_PER_DAY = 200;

export async function GET(): Promise<Response> {
  try { return json({ ...(await liveAllowance()), maxCallSeconds: MAX_CALL_SECONDS }); } catch (e) { return failure(e); }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await readJson<{ ticket?: unknown; sdp?: unknown; end?: unknown; clip?: unknown }>(request)) ?? {};
    if (typeof body.end === 'string') { const id = open(body.end); if (id) await endLiveCall(id); return json({ ended: Boolean(id) }); }
    if (typeof body.ticket === 'string' && typeof body.sdp === 'string') {
      const secret = open(body.ticket);
      if (!secret) return json({ error: 'ticket_expired' }, 400);
      const { answer, callId } = await openLiveCall(secret, body.sdp);
      // The server hangs up even if the page never does.
      waitUntil(new Promise<void>((r) => setTimeout(r, MAX_CALL_SECONDS * 1000)).then(() => endLiveCall(callId)).catch(() => undefined));
      return json({ sdp: answer, end: seal(callId, 10 * 60_000) });
    }
    if (tooMany(request, 'live', CALLS_PER_TEN_MINUTES, 10 * 60_000)) return json({ error: 'too_many' }, 429);
    if (tooMany(request, 'live-day', CALLS_PER_DAY, 86_400_000)) return json({ error: 'too_many_today' }, 429); // waiting a few minutes does not help here, so the page must not say that
    if (!(await liveAllowance()).open) return json({ error: 'live_closed' }, 503);
    const s = await mintLiveSecret(body.clip !== true);
    return json({ ticket: seal(s.client_secret.value), ice: s.ice_servers, maxCallSeconds: MAX_CALL_SECONDS });
  } catch (e) { return failure(e); }
}
