import { failure, json, readJson } from '../lib/http.ts';
import { tooMany } from '../lib/limits.ts';
import { match } from '../lib/match.ts';
export const config = { maxDuration: 30 };
export async function POST(request: Request): Promise<Response> {
  try {
    if (tooMany(request, 'ask', 60, 60_000)) return json({ error: 'busy' }, 429);
    const text = (await readJson<{ text?: unknown }>(request))?.text;
    if (typeof text !== 'string' || !text.trim() || text.length > 600) return json({ error: 'no_question' }, 400);
    const a = await match(text); return json({ ...a, results: a.results.map((r) => ({ ...r, score: Math.round(r.score * 1000) / 1000 })) });
  } catch (e) { return failure(e); }
}
