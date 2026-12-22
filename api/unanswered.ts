// The public list of questions nobody has signed an answer to. A submitted question waits in private storage
// until a person has read it (scripts/review-asks.mjs), because free text can hold a name, a number or abuse.
import fs from 'node:fs'; import path from 'node:path'; import { randomUUID } from 'node:crypto';
import { put } from '@vercel/blob';
import { failure, json, readJson } from '../lib/http.ts';
import { tooMany } from '../lib/limits.ts';
import { hideNumbers } from '../lib/words.ts';

export async function GET(): Promise<Response> {
  try { return json({ open: Boolean(process.env.BLOB_READ_WRITE_TOKEN) || !process.env.VERCEL, asks: JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'asks.json'), 'utf8')) as unknown }, 200, { 'Cache-Control': 'public, max-age=300' }); } catch (e) { return failure(e); }
}
export async function POST(request: Request): Promise<Response> {
  try {
    if (tooMany(request, 'unanswered', 5, 10 * 60_000)) return json({ error: 'busy' }, 429);
    const text = (await readJson<{ text?: unknown }>(request))?.text;
    if (typeof text !== 'string' || text.trim().length < 5 || text.length > 300) return json({ error: 'no_question' }, 400);
    // A Social Security or account number is never stored, even while waiting to be read.
    const clean = hideNumbers(text.trim()), record = JSON.stringify({ text: clean, day: new Date().toISOString().slice(0, 10) });
    if (process.env.BLOB_READ_WRITE_TOKEN) await put(`asks/${randomUUID()}.json`, record, { access: 'private', contentType: 'application/json', addRandomSuffix: false });
    else if (process.env.VERCEL) return json({ error: 'server' }, 503);
    else { fs.mkdirSync('tmp', { recursive: true }); fs.appendFileSync('tmp/asks.jsonl', record + '\n'); }
    return json({ saved: true }, 201);
  } catch (e) { return failure(e); }
}
