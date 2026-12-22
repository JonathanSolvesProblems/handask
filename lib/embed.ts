// Turns text into a vector with a small open model that runs on our own server. No outside AI service sees the question.
import fs from 'node:fs'; import path from 'node:path';
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
env.allowRemoteModels = false; env.localModelPath = path.join(process.cwd(), 'models') + path.sep;
let ready: Promise<FeatureExtractionPipeline> | null = null;
const model = () => (ready ??= (pipeline('feature-extraction', 'Xenova/gte-small', { dtype: 'q8' }) as Promise<FeatureExtractionPipeline>).catch((e: unknown) => { ready = null; throw e; }));
export async function embed(texts: string[]): Promise<Float32Array[]> {
  const out = await (await model())(texts, { pooling: 'mean', normalize: true }), d = out.dims[1]!, data = out.data as Float32Array;
  return texts.map((_, i) => data.slice(i * d, (i + 1) * d));
}
/** One question is compared with the videos, the written topics and the written questions, so its vector is made once. Only the last one is held, until the next question. */
let last: { text: string; vector: Promise<Float32Array> } | null = null;
export function embedQuestion(text: string): Promise<Float32Array> {
  if (last?.text !== text) { const vector = embed([text]).then((v) => v[0]!); last = { text, vector }; vector.catch(() => { last = null; }); }
  return last!.vector;
}
/** The model's own dictionary, about 30,000 entries, holds common English words whole. A mistyped word is not in it. */
let dictionary: Record<string, number> | null = null;
export function isWord(word: string): boolean {
  dictionary ??= (JSON.parse(fs.readFileSync(path.join(process.cwd(), 'models/Xenova/gte-small/tokenizer.json'), 'utf8')) as { model: { vocab: Record<string, number> } }).model.vocab;
  return Object.hasOwn(dictionary, word);
}
