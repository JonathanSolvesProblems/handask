// Builds what the server searches: data/index.f32 (vectors), data/index.json (what each vector is) and data/videos.json (what the page shows).
import fs from 'node:fs'; import { embed } from '../lib/embed.ts';
const lib = JSON.parse(fs.readFileSync('data/library.json', 'utf8')), ways = JSON.parse(fs.readFileSync('data/ways_to_ask.json', 'utf8'));
const rows = [...lib.passages.map((p) => ({ v: p.v, k: 'p', t: p.t, x: `${lib.videos[p.v].title}. ${p.text}` })), ...lib.videos.map((v, i) => ({ v: i, k: 'p', t: 0, x: v.title })), ...lib.videos.flatMap((v, i) => ways[v.id].map((x) => ({ v: i, k: 'w', t: null, x })))];
const vecs = []; for (let i = 0; i < rows.length; i += 16) vecs.push(...(await embed(rows.slice(i, i + 16).map((r) => r.x))));
const flat = new Float32Array(vecs.length * vecs[0].length); vecs.forEach((v, i) => flat.set(v, i * v.length));
fs.writeFileSync('data/index.f32', Buffer.from(flat.buffer));
fs.writeFileSync('data/index.json', JSON.stringify({ model: 'Xenova/gte-small q8', dims: vecs[0].length, rows: rows.map((r) => [r.v, r.k, r.t]) }));
// Publish dates, cautions and caption notes were added by hand or from YouTube, so they are kept.
const had = new Map(JSON.parse(fs.readFileSync('data/videos.json', 'utf8')).map((v) => [v.id, v]));
fs.writeFileSync('data/videos.json', JSON.stringify(lib.videos.map((v) => ({ ...had.get(v.id), id: v.id, title: v.title, signer: v.signer ?? null, seconds: v.seconds, start: null, page: v.page, reviewed: v.reviewed })), null, 1));
console.log(`${rows.length} vectors for ${lib.videos.length} videos`);
