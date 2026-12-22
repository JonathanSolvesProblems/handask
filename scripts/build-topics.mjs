// Index of the 120 IRS Tax Topics, so a question can be nearer to something the IRS only wrote about than to any signed video. Reads data/topics.json, writes data/topics.f32
import fs from 'node:fs'; import { embed } from '../lib/embed.ts';
const { topics } = JSON.parse(fs.readFileSync('data/topics.json', 'utf8')), texts = topics.flatMap((t) => [t.title, ...t.passages.map((p) => `${t.title}. ${p}`)]);
const vecs = []; for (let i = 0; i < texts.length; i += 16) vecs.push(...(await embed(texts.slice(i, i + 16))));
const out = new Float32Array(vecs.length * vecs[0].length); vecs.forEach((v, i) => out.set(v, i * v.length)); fs.writeFileSync('data/topics.f32', Buffer.from(out.buffer)); console.log(topics.length, 'topics,', vecs.length, 'vectors');
