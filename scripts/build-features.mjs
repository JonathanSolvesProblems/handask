// The four numbers the refusal formula uses, for every labeled question, made by the real server code.
import fs from 'node:fs'; import { features, rank, tidy } from '../lib/match.ts';
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), key = (f) => new Map(J(f).labels.map((k) => [k.id, k])), faq = key('eval/faq_key.json'), ita = key('eval/test_key.json');
const all = [...J('eval/dev_questions.json').map((q) => ['dev', q.question, q.answers]), ...J('eval/faq_questions.json').filter((q) => !faq.get(q.id).disputed).map((q) => ['faq', q.question, faq.get(q.id).answers]), ...J('eval/test_questions.json').filter((q) => !ita.get(q.id).disputed).map((q) => ['ita', q.question, ita.get(q.id).answers])];
const gone = new Set(J('data/videos.json').filter((v) => v.expired).map((v) => v.id)); // an expired video is never an answer
const out = []; for (const [set, q, answers] of all) { const text = tidy(q); const r = await rank(text), live = answers.filter((id) => !gone.has(id)); out.push({ set, question: text, answers: live, first: r[0].id, right: live.includes(r[0].id), lead_over_second: r[0].score - r[1].score, unsaid: r[0].unsaid.length, for_interpreters: Boolean(r[0].forInterpreters), ...features(text, r) }); }
fs.writeFileSync('results/features.json', JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{')); console.log(out.length);
