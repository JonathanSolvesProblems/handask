// Scores the frozen matcher on the IRS's own questions. Input text is what the matcher would really receive.
// Usage: node scripts/eval.mjs            typed questions, then the signed readings if eval/test_signed.json exists
import fs from 'node:fs'; import { decide, nearestTopics, rank, tidy } from '../lib/match.ts';
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), key = (f) => new Map(load(f).labels.map((k) => [k.id, k]));
// Ranking was frozen (tag eval-freeze-2) before the 118 faq questions were scored. The 56 ita questions were scored earlier, with the first version, so they are a seen set.
// The refusal formula was fitted later on both sets, so quote refusals only from results/refusal_cv.json, where they are cross-validated.
const SETS = { faq: [load('eval/faq_questions.json'), key('eval/faq_key.json')], ita: [load('eval/test_questions.json'), key('eval/test_key.json')] };
const signed = fs.existsSync('eval/test_signed.json') ? new Map(load('eval/test_signed.json').map((s) => [s.id, s])) : null;
// match() runs with known: false, so the server's list of these same questions plays no part in the score.
const score = async (name, [Q, K], textOf) => {
  const rows = [], n = { answerable: 0, ranked_first: 0, first: 0, top3: 0, refused_wrongly: 0, unanswerable: 0, refused: 0, not_read: 0 };
  for (const q of Q) {
    const k = K.get(q.id); if (k.disputed) continue; const text = textOf(q), has = k.answers.length > 0; n[has ? 'answerable' : 'unanswerable']++;
    if (!text) { n.not_read++; rows.push({ id: q.id, text: null, outcome: 'not read' }); continue; }
    const ranked = await rank(tidy(text)), a = decide(tidy(text), ranked, await nearestTopics(tidy(text))), ids = (a.kind === 'none' ? ranked : a.results).slice(0, 3).map((r) => r.id), hit = (m) => ids.slice(0, m).some((i) => k.answers.includes(i));
    // A video the page refuses to play helps nobody, so first and top3 only count what a person would see. ranked_first ignores refusals.
    if (has) { const seen = a.kind !== 'none'; if (hit(1)) n.ranked_first++; if (seen && hit(1)) n.first++; if (seen && hit(3)) n.top3++; if (!seen) n.refused_wrongly++; } else if (a.kind === 'none') n.refused++;
    rows.push({ id: q.id, text: a.text, outcome: `${has ? (hit(1) ? 'right first' : hit(3) ? 'right in three' : 'right missing') : 'no video answers it'}, ${a.kind === 'none' ? 'refused' : 'shown'}`, results: ranked.slice(0, 3).map((r) => [r.id, Math.round(r.score * 1000) / 1000]) });
  }
  return { name, ...n, rows };
};
const out = { date: new Date().toISOString().slice(0, 10), sources: ['https://www.irs.gov/faqs', 'https://www.irs.gov/help/ita'], runs: [await score('faq, typed, unseen', SETS.faq, (q) => q.question), await score('ita, typed, seen', SETS.ita, (q) => q.question)] };
if (signed) for (const [name, f] of [['ita, signed, no hint', 'read'], ['ita, signed, with hint', 'read_with_hint']]) out.runs.push(await score(name, SETS.ita, (q) => signed.get(q.id)?.[f]));
fs.writeFileSync('results/search_eval.json', JSON.stringify(out, null, 1));
for (const r of out.runs) console.log(JSON.stringify({ ...r, rows: undefined }));
