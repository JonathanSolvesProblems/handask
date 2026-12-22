// Index of the 174 questions the IRS answers in writing, so a refusal can still point to the official page. Writes data/written.json and data/written.f32
import fs from 'node:fs'; import { embedAll } from './embed-saved.mjs';
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const gone = new Set(J('data/videos.json').filter((v) => v.expired).map((v) => v.id)), key = (f) => new Map(J(f).labels.map((k) => [k.id, k.disputed ? null : k.answers.filter((id) => !gone.has(id))]));
const part = (qs, ks, from) => { const K = key(ks); return J(qs).map((q) => ({ text: q.question, page: q.source, from, videos: K.get(q.id) })); };
const all = [...part('eval/faq_questions.json', 'eval/faq_key.json', 'IRS FAQ'), ...part('eval/test_questions.json', 'eval/test_key.json', 'IRS tax assistant')];
const vecs = await embedAll(all.map((q) => q.text)), out = new Float32Array(all.length * vecs[0].length); vecs.forEach((v, i) => out.set(v, i * v.length));
fs.writeFileSync('data/written.json', JSON.stringify(all, null, 1)); fs.writeFileSync('data/written.f32', Buffer.from(out.buffer)); console.log(all.length, vecs[0].length);
