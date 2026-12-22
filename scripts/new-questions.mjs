// 150 new questions, as a visitor gets them. The first run, on the search frozen as eval-freeze-3, is kept in results/new_questions_frozen.json and is the only unseen one.
// Later runs write results/new_questions.json and only show that nothing broke. Usage: node scripts/new-questions.mjs [output file]
import fs from 'node:fs'; import { match } from '../lib/match.ts';
const { questions } = JSON.parse(fs.readFileSync('eval/new_questions.json', 'utf8')), out = process.argv[2] ?? 'results/new_questions.json', rows = [];
const n = { questions: questions.length, disputed: 0, has_answer: 0, first: 0, top3: 0, refused_wrongly: 0, no_answer: 0, refused: 0 };
for (const q of questions) {
  const a = await match(q.question), plays = a.kind === 'found', ids = a.results.map((r) => r.id); rows.push({ id: q.id, plays, videos: ids, page: a.written?.page ?? null });
  if (q.disputed) { n.disputed++; continue; }
  if (!q.answers.length) { n.no_answer++; if (!plays) n.refused++; continue; }
  n.has_answer++; if (!plays) n.refused_wrongly++; else { if (q.answers.includes(ids[0])) n.first++; if (ids.some((i) => q.answers.includes(i))) n.top3++; }
}
fs.writeFileSync(out, `{"score":${JSON.stringify(n)},\n"rows":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`); console.log(n);
