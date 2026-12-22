// The four numbers the refusal formula uses, for every labeled question, made by the real server code.
import fs from 'node:fs'; import { features, rank, tidy } from '../lib/match.ts';
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), key = (f) => new Map(J(f).labels.map((k) => [k.id, k])), faq = key('eval/faq_key.json'), ita = key('eval/test_key.json');
const all = [...J('eval/dev_questions.json').map((q) => ['dev', q.question, q.answers]), ...J('eval/faq_questions.json').filter((q) => !faq.get(q.id).disputed).map((q) => ['faq', q.question, faq.get(q.id).answers]), ...J('eval/test_questions.json').filter((q) => !ita.get(q.id).disputed).map((q) => ['ita', q.question, ita.get(q.id).answers])];
const out = []; for (const [set, q, answers] of all) { const text = tidy(q); out.push({ set, question: text, answers, ...features(text, await rank(text)) }); }
fs.writeFileSync('results/features.json', JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{')); console.log(out.length);
