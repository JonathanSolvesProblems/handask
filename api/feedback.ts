import { failure, json, readJson } from '../lib/http.ts';
import { tooMany } from '../lib/limits.ts';
import { sendFeedback } from '../lib/signspeak.ts';
export async function POST(request: Request): Promise<Response> {
  try {
    if (tooMany(request, 'feedback', 20, 10 * 60_000)) return json({ error: 'busy' }, 429);
    const b = await readJson<{ segment_id?: unknown; correction?: unknown }>(request);
    if (typeof b?.segment_id !== 'string' || !/^[\w-]{4,80}$/.test(b.segment_id) || typeof b.correction !== 'string' || !b.correction.trim() || b.correction.length > 300) return json({ error: 'bad_request' }, 400);
    await sendFeedback(b.segment_id, 'bad', b.correction.trim()); return json({ sent: true }, 201);
  } catch (e) { return failure(e); }
}
