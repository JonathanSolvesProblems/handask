// Finds the signed video that answers a question, or says that none does. It never writes an answer.
import fs from 'node:fs'; import path from 'node:path';
import { embed } from './embed.ts';
import { missingCount, respell, unsaid, vocabulary, type Vocabulary } from './words.ts';

export interface Video { id: string; title: string; signer: string | null; seconds: number; page: string; reviewed: string; published: string; caution?: string; expired?: boolean; forInterpreters?: boolean; openCaptions?: boolean }
export interface Found extends Video { start: number | null; score: number; unsaid: string[]; missing: number }
export interface Written { text: string; page: string; from: string }
export interface Answer { text: string; kind: 'found' | 'none'; results: Found[]; written: Written | null; maybe?: string }

/** Fitted by scripts/fit-refusal.py, which writes data/rules.json and reports the formula by cross-validation in results/refusal_cv.json. Below 0 means no video answers the question. */
interface Rules { refuse: { start: number; score: number; lead_over_third: number; missing_words: number; question_words: number } }
export const NEAR_SCORE = 0.84;
/** Two questions this close are about the same thing. Checked by eye on the practice questions: every pair above it was on topic. */
export const SAME_QUESTION = 0.9;
/** What the IRS's written questions tell about the videos only counts when the written question is closer than the closest video by this much. "I never got my W-2" is near "my W-2 is incorrect", but the video about a missing W-2 is nearer. */
export const CLEARLY_CLOSER = 0.05;
export const features = (text: string, r: Found[]) => ({ score: r[0]!.score, lead_over_third: r[0]!.score - r[2]!.score, missing_words: Math.min(r[0]!.missing, 5), question_words: Math.min(text.split(/\s+/).length, 30) });
export function answerable(text: string, r: Found[]): boolean { const f = features(text, r), k = load().rules.refuse; return k.start + k.score * f.score + k.lead_over_third * f.lead_over_third + k.missing_words * f.missing_words + k.question_words * f.question_words >= 0; }
/** Signers often start a sentence a moment before its caption, so playback begins a little early. */
const LEAD_SECONDS = 2;

interface Index { rows: [number, 'p' | 'w', number | null][]; dims: number; vecs: Float32Array; videos: Video[]; words: Vocabulary; rules: Rules; written: (Written & { videos: string[] | null })[]; writtenVecs: Float32Array }
let index: Index | null = null;
function load(): Index {
  if (index) return index;
  const at = (f: string) => path.join(process.cwd(), 'data', f), { rows, dims } = JSON.parse(fs.readFileSync(at('index.json'), 'utf8')) as Pick<Index, 'rows' | 'dims'>;
  const floats = (f: string) => { const b = fs.readFileSync(at(f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const vecs = floats('index.f32'), writtenVecs = floats('written.f32'), written = JSON.parse(fs.readFileSync(at('written.json'), 'utf8')) as Index['written'], rules = JSON.parse(fs.readFileSync(at('rules.json'), 'utf8')) as Rules;
  if (vecs.length !== rows.length * dims || writtenVecs.length !== written.length * dims) throw new Error('index files do not match');
  const videos = JSON.parse(fs.readFileSync(at('videos.json'), 'utf8')) as Video[], ways = JSON.parse(fs.readFileSync(at('ways_to_ask.json'), 'utf8')) as Record<string, string[]>;
  const { passages } = JSON.parse(fs.readFileSync(at('library.json'), 'utf8')) as { passages: { v: number; text: string }[] };
  const words = vocabulary(videos.map((v, i) => [v.title, ...passages.filter((p) => p.v === i).map((p) => p.text), ...(ways[v.id] ?? [])].join(' ')));
  return (index = { rows, dims, vecs, videos, words, rules, written, writtenVecs });
}

/** IRIS 5 sometimes reads the fingerspelled "IRS" as the name "Iris". In this library it is never a person. */
export const tidy = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/\b(?:The |the )?Iris\b(?:['’]s)?/g, (m) => (m.toLowerCase().startsWith('the ') ? m.slice(0, 4) : 'the ') + 'IRS').replace(/^the IRS/, 'The IRS');

export async function rank(text: string): Promise<Found[]> {
  const { rows, dims, vecs, videos, words } = load(), [q] = await embed([text]);
  const p = new Float32Array(videos.length).fill(-1), w = new Float32Array(videos.length).fill(-1), start: (number | null)[] = videos.map(() => null);
  rows.forEach(([v, kind, t], i) => {
    const s = dot(q!, vecs, i, dims);
    if (kind === 'w') { if (s > w[v]!) w[v] = s; } else if (s > p[v]!) { p[v] = s; start[v] = t; }
  });
  return videos.map((v, i) => { const t = start[i]; return { ...v, score: (p[i]! + w[i]!) / 2, start: t != null && t - LEAD_SECONDS >= 8 ? Math.floor(t - LEAD_SECONDS) : null, unsaid: unsaid(text, i, words), missing: missingCount(text, i, words) }; }).filter((v) => !v.expired).sort((a, b) => b.score - a.score);
}

const dot = (a: ArrayLike<number>, b: Float32Array, row: number, dims: number) => { let s = 0; for (let d = 0, o = row * dims; d < dims; d++) s += a[d]! * b[o + d]!; return s; };

/** The same question among the ones the IRS answers in writing, if it is there. `videos` holds the signed videos known to answer it: none, some, or null when the labelers disagreed. */
type Same = Index['written'][number] & { score: number };
async function sameQuestion(text: string): Promise<Same | null> {
  const { written, writtenVecs, dims } = load(), [q] = await embed([text]); let best = SAME_QUESTION, at = -1;
  for (let i = 0; i < written.length; i++) { const s = dot(q!, writtenVecs, i, dims); if (s >= best) { best = s; at = i; } }
  const w = written[at]; return w ? { ...w, score: best } : null;
}

/** The closest videos, best first, or none. It never claims to be sure: the page asks "Is this it?" and offers the next one. */
export function decide(text: string, ranked: Found[], same: Same | null = null): Answer {
  const known = same && same.score - ranked[0]!.score >= CLEARLY_CLOSER ? same.videos : null, unsigned = same?.videos?.length === 0 && same.score >= ranked[0]!.score && ranked[0]!.missing > 0, written = same && { text: same.text, page: same.page, from: same.from };
  if (known?.length) { const yes = ranked.filter((r) => known.includes(r.id)); return { text, kind: 'found', results: [...yes, ...ranked.filter((r) => !yes.includes(r))].slice(0, 3), written }; }
  // The nearest written question has no signed answer, and the closest video never uses a word that matters here. "Student loan interest" is not "mortgage interest".
  if (!known && !unsigned && answerable(text, ranked)) return { text, kind: 'found', results: ranked.slice(0, 3), written };
  return { text, kind: 'none', results: ranked.slice(0, 3).filter((r) => r.score >= NEAR_SCORE), written };
}

/** known: false leaves out the IRS's written questions. The scores in results/ are made that way, because those are the test questions. */
export async function match(raw: string, { known = true } = {}): Promise<Answer> { 
  const text = tidy(raw), look = async (t: string) => decide(t, await rank(t), known ? await sameQuestion(t) : null), a = await look(text); if (a.kind === 'found') return a;
  // Nothing fits, but a word may be misspelled. The page offers the other spelling and never swaps it by itself.
  const other = respell(text, load().words); return other && (await look(other)).kind === 'found' ? { ...a, maybe: other } : a;
}
