// POST a short recording: hand it to Sign-Speak and give back a sealed job.  GET ?job=: wait for the reading.
// Used when both live places are taken or the network blocks live video. The recording passes through memory here and is never stored.
import { recordingReading, sendRecording } from '../lib/signspeak.ts';
import { liveAllowance, tooMany } from '../lib/limits.ts';
import { failure, json } from '../lib/http.ts';
import { open, seal } from '../lib/ticket.ts';
import { videoSeconds } from '../lib/length.ts';

export const config = { maxDuration: 40 };
const MAX_BYTES = 4_000_000; // the page records at most 28 seconds at 1 Mbps, and Vercel takes 4.5 MB
/** A small file can hold hours of video, and Sign-Speak bills by its length. The page stops at 28 seconds. */
const MAX_SECONDS = 35;
const kind = (b: Uint8Array) => (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? 'video/webm' : String.fromCharCode(...b.subarray(4, 8)) === 'ftyp' ? 'video/mp4' : null);

export async function POST(request: Request): Promise<Response> {
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return json({ error: 'too_long' }, 413);
    if (tooMany(request, 'recording', 10, 10 * 60_000)) return json({ error: 'too_many' }, 429);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > MAX_BYTES) return json({ error: 'too_long' }, 413);
    const mime = kind(bytes); if (!mime) return json({ error: 'not_a_video' }, 415);
    const long = videoSeconds(bytes); if (long == null) return json({ error: 'not_a_video' }, 415); if (long > MAX_SECONDS) return json({ error: 'too_long' }, 413);
    if (!(await liveAllowance()).open) return json({ error: 'live_closed' }, 503);
    return json({ job: seal(await sendRecording(bytes, mime), 5 * 60_000) }, 202);
  } catch (e) { return failure(e); }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const id = open(new URL(request.url).searchParams.get('job') ?? ''); if (!id) return json({ error: 'job_expired' }, 400);
    const until = Date.now() + 20_000; let r = await recordingReading(id);
    while (r.status === 'reading' && Date.now() < until) { await new Promise((w) => setTimeout(w, 700)); r = await recordingReading(id); }
    return json(r);
  } catch (e) { return failure(e); }
}
