// Scores the frozen matcher on the IRS's own questions. Input text is what the matcher would really receive.
// Usage: node scripts/eval.mjs            typed questions, then the signed readings if eval/test_signed.json exists
import fs from 'node:fs'; import { match } from '../lib/match.ts';
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), key = (f) => new Map(load(f).labels.map((k) => [k.id, k]));
// ita: 56 questions, scored once with the first version (tag eval-freeze). What it got wrong led to the own-words rule, so for the current version it is a seen set.
// faq: 118 questions, never scored before the current version was frozen (tag eval-freeze-2). This is the number to quote.
const SETS = { faq: [load('eval/faq_questions.json'), key('eval/faq_key.json')], ita: [load('eval/test_questions.json'), key('eval/test_key.json')] };
const signed = fs.existsSync('eval/test_signed.json') ? new Map(load('eval/test_signed.json').map((s) => [s.id, s])) : null;
const score = async (name, [Q, K], textOf) => {
  const rows = [], n = { answerable: 0, played_right: 0, played_wrong: 0, choice_with_answer: 0, choice_without_answer: 0, told_none: 0, first: 0, top3: 0, unanswerable: 0, un_played: 0, un_choice: 0, un_told_none: 0, not_read: 0 };
  for (const q of Q) {
    const k = K.get(q.id); if (k.disputed) continue; const text = textOf(q); const has = k.answers.length > 0; n[has ? 'answerable' : 'unanswerable']++;
    if (!text) { n.not_read++; rows.push({ id: q.id, text: null, outcome: 'not read' }); continue; }
    const a = await match(text), ids = a.results.map((r) => r.id), hit = (m) => ids.slice(0, m).some((i) => k.answers.includes(i)); let outcome;
    if (has) { if (hit(1)) n.first++; if (hit(3)) n.top3++; outcome = a.kind === 'play' ? (hit(1) ? 'played_right' : 'played_wrong') : a.kind === 'choose' ? (hit(3) ? 'choice_with_answer' : 'choice_without_answer') : 'told_none'; }
    else outcome = a.kind === 'play' ? 'un_played' : a.kind === 'choose' ? 'un_choice' : 'un_told_none';
    n[outcome]++; rows.push({ id: q.id, text: a.text, kind: a.kind, outcome, results: a.results.map((r) => [r.id, Math.round(r.score * 1000) / 1000]) });
  }
  return { name, ...n, rows };
};
const out = { date: new Date().toISOString().slice(0, 10), sources: ['https://www.irs.gov/faqs', 'https://www.irs.gov/help/ita'], runs: [await score('faq, typed, unseen', SETS.faq, (q) => q.question), await score('ita, typed, seen', SETS.ita, (q) => q.question)] };
if (signed) for (const [name, f] of [['ita, signed, no hint', 'read'], ['ita, signed, with hint', 'read_with_hint']]) out.runs.push(await score(name, SETS.ita, (q) => signed.get(q.id)?.[f]));
fs.writeFileSync('results/search_eval.json', JSON.stringify(out, null, 1));
for (const r of out.runs) console.log(JSON.stringify({ ...r, rows: undefined }));
