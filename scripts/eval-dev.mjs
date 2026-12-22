// The practice set, scored with the real server code. The cutoffs in lib/match.ts were chosen on these questions.
import fs from 'node:fs'; import { match } from '../lib/match.ts';
const n = {}, D = JSON.parse(fs.readFileSync('eval/dev_questions.json', 'utf8')); let first = 0, top3 = 0;
for (const q of D) { const a = await match(q.question), ids = a.results.map((r) => r.id), g = q.group === 'in' ? 'in' : 'out', hit = (m) => ids.slice(0, m).some((i) => q.answers.includes(i)); if (g === 'in') { first += hit(1); top3 += hit(3); }
  const k = `${g} ${a.kind}${g === 'in' && a.kind !== 'none' ? (hit(a.kind === 'play' ? 1 : 3) ? ' right' : ' wrong') : ''}`; n[k] = (n[k] ?? 0) + 1; }
fs.writeFileSync('results/practice_eval.json', JSON.stringify({ questions: D.length, first, top3, outcomes: n }, null, 1)); console.log(first, top3, n);
