// Builds what the server searches: data/index.f32 (vectors), data/index.json (what each vector is), data/sentences.* (the lines the page can quote) and data/videos.json (what the page shows).
import fs from 'node:fs'; import { embedAll } from './embed-saved.mjs'; import { startOf } from '../lib/match.ts';
const lib = JSON.parse(fs.readFileSync('data/library.json', 'utf8')), ways = JSON.parse(fs.readFileSync('data/ways_to_ask.json', 'utf8'));
const rows = [...lib.passages.map((p) => ({ v: p.v, k: 'p', t: p.t, x: `${lib.videos[p.v].title}. ${p.text}` })), ...lib.videos.map((v, i) => ({ v: i, k: 'p', t: 0, x: v.title })), ...lib.videos.flatMap((v, i) => ways[v.id].map((x) => ({ v: i, k: 'w', t: null, x })))];
const vecs = await embedAll(rows.map((r) => r.x));
const flat = new Float32Array(vecs.length * vecs[0].length); vecs.forEach((v, i) => flat.set(v, i * v.length));
fs.writeFileSync('data/index.f32', Buffer.from(flat.buffer));
fs.writeFileSync('data/index.json', JSON.stringify({ model: 'Xenova/gte-small q8', dims: vecs[0].length, rows: rows.map((r) => [r.v, r.k, r.t]) }));
// One sentence per row, with its video and the second that video starts at when this part matched. A sentence longer than 240 characters is too much to read under a video.
const split = (t) => t.split(/(?<=[a-zA-Z0-9)][.?!]['"’”]?)(?<!\bU\.S\.)\s+(?=[A-Z“"'‘])/).map((s) => s.trim().replace(/\s+([,.?!])/g, '$1')).filter((s) => s.length > 20 && s.length <= 240 && /[.?!]['"’”]?$/.test(s));
const says = lib.passages.filter((p) => startOf(p.t) != null).flatMap((p) => split(p.text).map((s) => [lib.videos[p.v].id, startOf(p.t), s])), said = await embedAll(says.map((r) => r[2])), sf = new Float32Array(said.length * said[0].length);
said.forEach((v, i) => sf.set(v, i * v.length)); fs.writeFileSync('data/sentences.f32', Buffer.from(sf.buffer)); fs.writeFileSync('data/sentences.json', `[\n${says.map((r) => JSON.stringify(r)).join(',\n')}\n]`);
// Publish dates, cautions and caption notes were added by hand or from YouTube, so they are kept.
const had = new Map(JSON.parse(fs.readFileSync('data/videos.json', 'utf8')).map((v) => [v.id, v]));
fs.writeFileSync('data/videos.json', JSON.stringify(lib.videos.map((v) => ({ ...had.get(v.id), id: v.id, title: v.title, signer: v.signer ?? null, seconds: v.seconds, start: null, page: v.page, reviewed: v.reviewed })), null, 1));
console.log(`${rows.length} vectors for ${lib.videos.length} videos`);
