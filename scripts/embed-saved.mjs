// The same vectors as lib/embed.ts, kept between builds, so changing one phrase does not mean computing thousands again. Safe to delete.
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { embed } from '../lib/embed.ts';
const DIR = 'node_modules/.cache/handask', FILE = `${DIR}/vectors.json`;
const saved = (() => { try { return new Map(Object.entries(JSON.parse(fs.readFileSync(FILE, 'utf8')))); } catch { return new Map(); } })();
const key = (t) => createHash('sha1').update('gte-small q8 ' + t).digest('base64').slice(0, 16);
export async function embedAll(texts) {
  // One text at a time: in a group, short texts are padded to the longest one, which changes the last digits.
  const todo = [...new Set(texts)].filter((t) => !saved.has(key(t)));
  for (const t of todo) saved.set(key(t), Buffer.from((await embed([t]))[0].buffer).toString('base64'));
  if (todo.length) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(saved))); }
  return texts.map((t) => { const b = Buffer.from(saved.get(key(t)), 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); });
}
