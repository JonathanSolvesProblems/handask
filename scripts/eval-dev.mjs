// The practice set, scored with the real server code. The ranking was chosen on these questions.
import fs from 'node:fs'; import { decide, rank, tidy } from '../lib/match.ts';
const gone = new Set(JSON.parse(fs.readFileSync('data/videos.json', 'utf8')).filter((v) => v.expired).map((v) => v.id)), D = JSON.parse(fs.readFileSync('eval/dev_questions.json', 'utf8')), n = { answerable: 0, first: 0, top3: 0, refused_wrongly: 0, unanswerable: 0, refused: 0 };
for (const q of D) { const r = await rank(tidy(q.question)), none = decide(tidy(q.question), r).kind === 'none', live = q.answers.filter((i) => !gone.has(i)), hit = (m) => r.slice(0, m).some((v) => live.includes(v.id)); if (live.length) { n.answerable++; n.first += hit(1); n.top3 += hit(3); n.refused_wrongly += none; } else { n.unanswerable++; n.refused += none; } }
fs.writeFileSync('results/practice_eval.json', JSON.stringify({ questions: D.length, ...n }, null, 1)); console.log(n);
