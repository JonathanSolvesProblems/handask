// Finds the signed video that answers a question, or says that none does. It never writes an answer.
import fs from 'node:fs'; import path from 'node:path';
import { embed } from './embed.ts';
import { unsaid, vocabulary, type Vocabulary } from './words.ts';

export interface Video { id: string; title: string; signer: string | null; seconds: number; page: string; reviewed: string }
export interface Found extends Video { start: number | null; score: number; unsaid: string[] }
export interface Answer { text: string; kind: 'play' | 'choose' | 'none'; results: Found[] }

// Chosen on eval/dev_questions.json only, and frozen (git tag eval-freeze-2) before the IRS FAQ questions were scored.
export const PLAY_SCORE = 0.884, PLAY_GAP = 0.004, NONE_SCORE = 0.862, NEAR_SCORE = 0.84;
/** Signers often start a sentence a moment before its caption, so playback begins a little early. */
const LEAD_SECONDS = 2;

interface Index { rows: [number, 'p' | 'w', number | null][]; dims: number; vecs: Float32Array; videos: Video[]; words: Vocabulary }
let index: Index | null = null;
function load(): Index {
  if (index) return index;
  const at = (f: string) => path.join(process.cwd(), 'data', f), { rows, dims } = JSON.parse(fs.readFileSync(at('index.json'), 'utf8')) as Pick<Index, 'rows' | 'dims'>;
  const b = fs.readFileSync(at('index.f32')), vecs = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  if (vecs.length !== rows.length * dims) throw new Error('index files do not match');
  const videos = JSON.parse(fs.readFileSync(at('videos.json'), 'utf8')) as Video[], ways = JSON.parse(fs.readFileSync(at('ways_to_ask.json'), 'utf8')) as Record<string, string[]>;
  const { passages } = JSON.parse(fs.readFileSync(at('library.json'), 'utf8')) as { passages: { v: number; text: string }[] };
  const words = vocabulary(videos.map((v, i) => [v.title, ...passages.filter((p) => p.v === i).map((p) => p.text), ...(ways[v.id] ?? [])].join(' ')));
  return (index = { rows, dims, vecs, videos, words });
}

/** IRIS 5 sometimes reads the fingerspelled "IRS" as the name "Iris". In this library it is never a person. */
export const tidy = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/\b(?:The |the )?Iris\b(?:['’]s)?/g, (m) => (m.toLowerCase().startsWith('the ') ? m.slice(0, 4) : 'the ') + 'IRS').replace(/^the IRS/, 'The IRS');

export async function rank(text: string): Promise<Found[]> {
  const { rows, dims, vecs, videos, words } = load(), [q] = await embed([text]);
  const p = new Float32Array(videos.length).fill(-1), w = new Float32Array(videos.length).fill(-1), start: (number | null)[] = videos.map(() => null);
  rows.forEach(([v, kind, t], i) => {
    let s = 0; for (let d = 0, o = i * dims; d < dims; d++) s += q![d]! * vecs[o + d]!;
    if (kind === 'w') { if (s > w[v]!) w[v] = s; } else if (s > p[v]!) { p[v] = s; start[v] = t; }
  });
  return videos.map((v, i) => { const t = start[i]; return { ...v, score: (p[i]! + w[i]!) / 2, start: t != null && t - LEAD_SECONDS >= 8 ? Math.floor(t - LEAD_SECONDS) : null, unsaid: unsaid(text, i, words) }; }).sort((a, b) => b.score - a.score);
}

/** Plays on its own only when the match is clear and the video uses the question's own words. Otherwise the person picks. */
export function decide(text: string, ranked: Found[]): Answer {
  const [a, b, c] = ranked as [Found, Found, Found];
  if (a.score >= PLAY_SCORE && a.score - b.score >= PLAY_GAP && !a.unsaid.length) return { text, kind: 'play', results: [a, b, c].filter((r) => r === a || r.score >= NONE_SCORE) };
  if (a.score >= NONE_SCORE) return { text, kind: 'choose', results: [a, b, c] };
  return { text, kind: 'none', results: [a, b, c].filter((r) => r.score >= NEAR_SCORE) };
}

export async function match(raw: string): Promise<Answer> { const text = tidy(raw); return decide(text, await rank(text)); }
