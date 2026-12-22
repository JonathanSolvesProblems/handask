// Turns each published IRS script into short passages, each with the second it starts at in the video.
// Input: tmp/feas/aligned.json (script text plus the caption-track time of every word that could be matched).
import fs from 'node:fs';
const src = JSON.parse(fs.readFileSync(process.argv[2] ?? 'tmp/feas/aligned.json', 'utf8'));
const MAX = 62, videos = [], passages = [];
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const secs = (t) => t.split(':').reduce((a, x) => a * 60 + Number(x), 0);
for (const r of src) {
  const title = r.title.split(' (ASL)')[0].trim();
  const v = videos.push({ id: r.yt, title, seconds: secs(r.len), page: r.script, reviewed: r.reviewed }) - 1;
  // On two IRS pages the text begins with the site's own menu. The script starts after its last item.
  const menu = r.clean.indexOf('Posters to share\n'), from = menu < 0 ? 0 : menu + 17, sentences = [];
  for (const m of r.clean.matchAll(/[^\n]+/g)) for (const s of m[0].matchAll(/.+?(?:[.?!]["”’)]?(?=\s|$)|$)/g)) {
    const text = s[0].trim(); if (text && m.index + s.index >= from) sentences.push({ text, at: m.index + s.index + (s[0].length - s[0].trimStart().length) });
  }
  // The first line is always "Hi, I'm NAME, and I work for the IRS." It names the signer and answers nothing.
  const intro = sentences[0]?.text.match(/^(?:Hi|Hello)[,!.]? (?:I['’]m|my name is) ([A-Z][a-z]+)/);
  if (intro) { videos[v].signer = intro[1]; sentences.shift(); }
  const timeOf = (at) => { if (!r.times) return null; let k = r.pos.findIndex((p) => p >= at); for (let n = 0; k >= 0 && k < r.times.length && n < 12; k++, n++) if (r.times[k] != null) return r.times[k]; return null; };
  let i = 0, last = 0;
  while (i < sentences.length) {
    let j = i, n = 0; while (j < sentences.length && (n === 0 || n + words(sentences[j].text) <= MAX)) n += words(sentences[j++].text);
    const t = timeOf(sentences[i].at); last = t ?? last;
    if (n >= 6) passages.push({ v, t: t == null ? null : Math.round(t * 10) / 10, text: sentences.slice(i, j).map((s) => s.text).join(' ') });
    if (j >= sentences.length) break; i = Math.max(i + 1, i + Math.floor((j - i) / 2));
  }
}
fs.writeFileSync('data/library.json', JSON.stringify({ source: 'https://www.irs.gov/newsroom', videos, passages }, null, 1));
const untimed = passages.filter((p) => p.t == null).length;
console.log(`${videos.length} videos, ${passages.length} passages, ${untimed} without a time, ${videos.filter((v) => !v.signer).length} without a signer name`);
