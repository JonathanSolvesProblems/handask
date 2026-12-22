// Turns text into a vector with a small open model that runs on our own server. No outside AI service sees the question.
import path from 'node:path';
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
env.allowRemoteModels = false; env.localModelPath = path.join(process.cwd(), 'models') + path.sep;
let ready: Promise<FeatureExtractionPipeline> | null = null;
const model = () => (ready ??= (pipeline('feature-extraction', 'Xenova/gte-small', { dtype: 'q8' }) as Promise<FeatureExtractionPipeline>).catch((e: unknown) => { ready = null; throw e; }));
export async function embed(texts: string[]): Promise<Float32Array[]> {
  const out = await (await model())(texts, { pooling: 'mean', normalize: true }), d = out.dims[1]!, data = out.data as Float32Array;
  return texts.map((_, i) => data.slice(i * d, (i + 1) * d));
}
