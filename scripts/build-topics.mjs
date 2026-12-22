// Index of the 158 IRS pages (120 Tax Topics and 38 more), so a question can be nearer to something the IRS only wrote about than to any signed video. Reads data/topics.json, writes data/topics.f32
import fs from 'node:fs'; import { embedAll } from './embed-saved.mjs';
const { topics } = JSON.parse(fs.readFileSync('data/topics.json', 'utf8')), texts = topics.flatMap((t) => [t.title, ...t.passages.map((p) => `${t.title}. ${p}`), ...t.ways]);
const vecs = await embedAll(texts);
const out = new Float32Array(vecs.length * vecs[0].length); vecs.forEach((v, i) => out.set(v, i * v.length)); fs.writeFileSync('data/topics.f32', Buffer.from(out.buffer)); console.log(topics.length, 'topics,', vecs.length, 'vectors');
