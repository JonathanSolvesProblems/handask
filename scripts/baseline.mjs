// What ordinary keyword search (BM25, k1 1.2, b 0.75) does with the same questions and the same 71 videos. Writes results/baseline.json.
// IRS.gov's own search is not scored here: its robots.txt asks scripts to stay out of the search pages.
import fs from 'node:fs';
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), lib = load('data/library.json'), videos = lib.videos.map((v, i) => ({ ...v, words: lib.passages.filter((p) => p.v === i).map((p) => p.text).join(' ') }));
const STOP = new Set('a an and are as at be but by can do does for from had has have how i if in is it its me my no not of on or our should so that the their them they this to was we what when where which who why will with would you your'.split(' '));
const terms = (t) => t.toLowerCase().replace(/[’']/g, '').match(/[a-z0-9]+(?:-[a-z0-9]+)*/g)?.filter((w) => !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(?:ing|ed|es|s)$/, '') : w.replace(/s$/, ''))) ?? [];
const index = (textOf) => {
  const docs = videos.map((v) => { const c = new Map(); let n = 0; for (const w of terms(textOf(v))) { c.set(w, (c.get(w) ?? 0) + 1); n++; } return { id: v.id, c, n }; });
  const avg = docs.reduce((a, d) => a + d.n, 0) / docs.length, df = new Map(); for (const d of docs) for (const w of d.c.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  return (q) => docs.map((d) => ({ id: d.id, s: [...new Set(terms(q))].reduce((a, w) => { const f = d.c.get(w); if (!f) return a; const k = df.get(w); return a + Math.log(1 + (docs.length - k + 0.5) / (k + 0.5)) * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.n / avg)); }, 0) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s);
};
const engines = { 'titles only': index((v) => v.title), 'titles and scripts': index((v) => `${v.title} ${v.title} ${v.words}`) };
const signed = new Map(load('eval/test_signed.json').map((s) => [s.id, s.read]));
const sets = { 'faq, typed': [load('eval/faq_questions.json'), load('eval/faq_key.json').labels, (q) => q.question], 'ita, typed': [load('eval/test_questions.json'), load('eval/test_key.json').labels, (q) => q.question], 'ita, signed': [load('eval/test_questions.json'), load('eval/test_key.json').labels, (q) => signed.get(q.id)], 'new, typed': [load('eval/new_questions.json').questions, load('eval/new_questions.json').questions, (q) => q.question] };
const runs = [];
for (const [engine, find] of Object.entries(engines)) for (const [set, [Q, K, textOf]] of Object.entries(sets)) {
  const key = new Map(K.map((k) => [k.id, k])), r = { engine, set, answerable: 0, first: 0, top3: 0, unanswerable: 0, un_returns_something: 0 };
  for (const q of Q) { const k = key.get(q.id); if (k.disputed) continue; const ids = find(textOf(q) ?? '').map((x) => x.id), hit = (n) => ids.slice(0, n).some((i) => k.answers.includes(i)); if (k.answers.length) { r.answerable++; if (hit(1)) r.first++; if (hit(3)) r.top3++; } else { r.unanswerable++; if (ids.length) r.un_returns_something++; } }
  runs.push(r); console.log(JSON.stringify(r));
}
fs.writeFileSync('results/baseline.json', JSON.stringify({ date: new Date().toISOString().slice(0, 10), runs }, null, 1));
