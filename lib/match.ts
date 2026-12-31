// Finds the signed video that answers a question, or says that none does. It never writes an answer.
import fs from 'node:fs'; import path from 'node:path';
import { embedQuestion, isWord } from './embed.ts';
import { codes, fakeMessage, hideNumbers, misread, missingCount, respell, sameCode, seizure, stateRefund, stateTax, unsaid, vagueLetter, vocabulary, type Vocabulary } from './words.ts';

export interface Video { id: string; title: string; signer: string | null; seconds: number; page: string; reviewed: string; published: string; caution?: string; now?: string; expired?: boolean; forInterpreters?: boolean; openCaptions?: boolean }
/** unnamed: the question names a letter or form by number, and this video never mentions it. says: the sentence of the IRS script, at the moment where the video starts, that is closest to the question. */
export interface Found extends Video { says?: string; start: number | null; score: number; unsaid: string[]; missing: number; unnamed: boolean }
/** same: the IRS answers this question. named: the page about the letter or form in the question. nearest: only the closest page. */
export interface Written { text: string; page: string; from: string; how: 'same' | 'named' | 'nearest' }
/** which: the question is about a letter and does not say which one, so the page asks for its number. after: the closest IRS page, for when the person says none of the videos is it. */
export interface Answer { text: string; kind: 'found' | 'none'; results: Found[]; written: Written | null; maybe?: string; which?: 'letter'; after?: Written }

/** Fitted by scripts/fit-refusal.py, which writes data/rules.json and reports the formula by cross-validation in results/refusal_cv.json. Below 0 means no video answers the question. */
interface Rules { refuse: { start: number; score: number; other_topic: number; missing_words: number } }
/** other: how close the question comes to a written Tax Topic that this video is not about. page: the closest topic, when it is close enough to link. beside: the same page, when the question is at least as close to it as to this video and the video is not already about it. signed: the videos both labelers found to be about that topic. unsigned: no video is about that topic, and the question is much closer to it than to the best video. top: how close that topic is. */
export interface Near { other(video: string): number; page: Written | null; beside(video: string, score: number): Written | null; signed: string[]; unsigned(score: number): boolean; top: number }
/** A video further away than this is not played or offered. No question that has a signed answer, typed or read well, came in below it. */
export const NEAR_SCORE = 0.84;
/** Two questions this close are about the same thing. Checked by eye on the practice questions: every pair above it was on topic. */
export const SAME_QUESTION = 0.9;
/** What the IRS's written questions tell about the videos only counts when the written question is closer than the closest video by this much. "I never got my W-2" is near "my W-2 is incorrect", but the video about a missing W-2 is nearer. */
export const CLEARLY_CLOSER = 0.05;
/** Below this, no written topic is linked. The line was chosen on 160 questions written for this, where it links the right page for 97 of 120, another one for 8, and one for 2 of the 40 that no page answers (results/topic_links.json). */
export const LINK_TOPIC = 0.87;
/** When the closest page is about something no video covers, and it is closer than the best video by this much, the video would be wrong. "How much is the child tax credit?" then links the page instead of playing the one about day camp. On the 290 labeled questions this stops 4 more wrong videos and no right one. */
export const ONLY_WRITTEN = 0.025;
export const features = (r: Found[], near: Near) => ({ score: r[0]!.score, other_topic: near.other(r[0]!.id), missing_words: Math.min(r[0]!.missing, 5) });
export function answerable(r: Found[], near: Near): boolean { const f = features(r, near), k = load().rules.refuse; return f.score >= NEAR_SCORE && k.start + k.score * f.score + k.other_topic * f.other_topic + k.missing_words * f.missing_words >= 0; }
/** Two videos teach interpreters how to sign tax words. They only come up for somebody who interprets, not for somebody who asks about a dependent or an interpreter's fee. */
const FOR_INTERPRETERS = 0.08, interprets = (text: string) => /\bi(['’]m| am)? (an )?(asl )?interpret|\bas an? (asl )?interpreter\b|\b(explain|say|sign)\b.* in (sign|asl)\b/i.test(text) || (/\bhow (do|should|can|would) (i|you|we) sign\b(?! (up|in|into|on|off|out|for|as|my|our|the|a|an|this|that|it)\b)/i.test(text) && !/\b(returns?|forms?|checks?|documents?|papers?|electronic\w*|digital\w*|online)\b/i.test(text));
const CLOSE_CALL = 0.025;
/** The two videos that say the IRS does not start with a text, an email or a social media message. */
const FAKE_MESSAGES = ['YUgzqbRqbwA', 'abj5oDhyRUU'];
const STATE_TAX: Written = { text: 'State government websites', page: 'https://www.irs.gov/businesses/small-businesses-self-employed/state-government-websites', from: 'IRS', how: 'named' };
const STATE_REFUND: Record<'income' | 'taken', Written> = {
  income: { text: 'I received a Form 1099-G reporting the state tax refund I received during the year. Do I have to include this as income on my federal tax return?', page: 'https://www.irs.gov/faqs/interest-dividends-other-types-of-income', from: 'IRS FAQ', how: 'named' },
  taken: { text: 'Reduced refund', page: 'https://www.irs.gov/refunds/reduced-refund', from: 'IRS', how: 'named' } };
const SEIZURE: Record<'levy' | 'lien', Written> = {
  levy: { text: 'What is a levy?', page: 'https://www.irs.gov/businesses/small-businesses-self-employed/what-is-a-levy', from: 'IRS', how: 'named' },
  lien: { text: 'Understanding a federal tax lien', page: 'https://www.irs.gov/businesses/small-businesses-self-employed/understanding-a-federal-tax-lien', from: 'IRS', how: 'named' } };
/** Signers often start a sentence a moment before its caption, so playback begins a little early. A passage in the first seconds plays from the beginning. */
export const startOf = (t: number | null | undefined) => (t != null && t - 2 >= 8 ? Math.floor(t - 2) : null);

/** Words that say nothing about what a video is for, and words that only do together with another one. "I am getting a new address" is not about "Getting married?", but "first time filing" is about "First time filing a tax return?". */
const COMMON = new Set('tax taxes irs owe pay paying payment income federal return returns your with what when here want need have about does this that from they how the for and can you did why who are not small use using'.split(' '));
const stem = (w: string) => w.replace(/(ings?|ed|es|e|s)$/, ''), WEAK = new Set('get getting got business letter number help file filed time first thing right claim service video change'.split(' ').map(stem));
const stems = (t: string) => new Set(t.toLowerCase().replace(/\bvrs\b/g, 'relay').split(/[^a-z]+/).filter((w) => w.length > 2 && !COMMON.has(w)).map(stem));
/** When the title already names what the person asked about, the whole video is the answer, so it does not start past a third of the way. */
export function fromTheTop(text: string, v: { title: string; seconds: number }, start: number | null): boolean {
  if (start === null) return false;
  const title = stems(v.title); return start > v.seconds / 3 && [...stems(text)].reduce((n, w) => n + (title.has(w) ? (WEAK.has(w) ? 1 : 2) : 0), 0) >= 2;
}
/** The videos do not say whether the IRS brings an interpreter to an office, but one says how to ask for one. The IRS page about its offices has the number to book. */
const HELP_VIDEO = 'RYQmG46ZBtM', HELP_START = 142, OFFICE: Written = { text: 'Contact your local IRS office', page: 'https://www.irs.gov/help/contact-your-local-irs-office', from: 'IRS', how: 'named' };
export const wantsInterpreter = (text: string) => /\binterpreters?\b|\binterpret for (me|us)\b/i.test(text) && !interprets(text) && !/\b(deduct\w*|write off|costs?|fees?|expenses?|scams?|vrs|relay|call(s|ed|ing)?|wages|hire[ds]?|income|earn\w*|1099\w*|w-?2|self-?employ\w*|freelance\w*|contractors?|become|arrest\w*)\b|\binterpreters? (who |that )?(says?|said|told|asks?|asked|wants?)\b|\b(paid|pay|paying) (my|an|for an) interpreter|\bstate (tax\w*|income|returns?|refund)\b/i.test(text);

/** Three videos are for Deaf people: help with a disability, calling by relay, and scams by relay. Words like "deaf", "interpreter" and "videophone" bring them close to any question, even "my interpreter income was $5000". So a question about money leaves them out, unless it is also about reaching the IRS, getting help, or a caller who may be a fake. */
const FOR_ACCESS = [HELP_VIDEO, 'CFoRU7NH-o0', 'LHYB-g-pTTc'];
const MONEY = /\b(deduct\w*|credits?(?! cards?)|taxable|taxed|pay (any |more |the )?tax(es)?|incomes?|1099\w*|earn\w*|wages|salary|become|dependents?|write off|able accounts?)\b/i;
const REACH = /\b(call(s|ed|er|ing)?|contact\w*|reach|talk(ing)? to|speak\w* (to|with)|chat|meet\w*|visit\w*|offices?|appointments?|accommodat\w*|accessib\w*|braille|large print|screen reader|vrs|relay|tty|in (asl|sign( language)?)|sign (with|to|for) me|(get|free|tax|any|need|irs) help|help (for|in|me|us)|scam\w*|fake\w*|trick\w*|fraud\w*|(is|are) (it|this|that|he|she|they) real|for real|legit|threat\w*|arrest\w*|pretend\w*|gift cards?|credit cards?|bank account|(says?|said|claims?|claimed) (he|she|they|to be)|(wants?|asked|asks) (me|for|my)|told me)\b/i;
export const aboutAccess = (text: string) => !MONEY.test(text) || wantsInterpreter(text) || REACH.test(text);
const PHONE_SCAM = 'v2DyeW1-5Dg', RELAY_SCAM = 'LHYB-g-pTTc';
/** Somebody who wants a bank number, a card or a gift card may be a scammer, so a warning always plays: the one about relay calls when the question says so, the one about phone calls otherwise. A refund is what such a caller often promises, so the word only turns the warning off when nobody got in touch. */
const CONTACT = /\b(someone|somebody|man|woman|guy|lady|person|callers?|call(s|ed|ing)?|(video ?)?phones?d?|vp|vrs|relay|interpreter|agent)\b/i;
const wantsYourMoney = (text: string) => /\b(wants?|needs?|asked|asks|asking|demands?|(told me|said|says) to (send|give|buy|pay)|give (my|them|him|her|me)|verify)\b.*\b(bank|cards?|social security number|ssn|passwords?)\b/i.test(text) && (/\b(prepare[rd]?|accountant|cpa|(can|do|should|how) i (call|phone))\b/i.test(text) ? false : CONTACT.test(text) || (/\b(he|she|they)\b/i.test(text) && !/\b(refund|direct deposit)\b/i.test(text)));
/** "I made a mistake on my taxes" is about a return that was already sent, so the video about amending one goes before the one with tips to avoid mistakes. */
const AMENDING = '7nQNjO3NSXg', madeMistake = (text: string) => /\b(made|did|found|have|fix\w*|correct\w*|my)\b.*\b(mistakes?|errors?)\b|\b(mistakes?|errors?)\b.*\b(fix\w*|correct\w*|already|filed|sent)\b/i.test(text) && !/\b(avoid\w*|prevent\w*|irs (made|mistake|error)|letter|notice|cp ?\d+)\b/i.test(text);
/** An employer who does not hand over the W-2, in any wording. The IRS video is about exactly that. */
const NO_W2 = /^(?=.*\bw-? ?2s?\b)(?!.*\b(correct\w*|wrong|incorrect)\b).*\b(refus\w*|won['’]?t|will not|never|did(n['’]?t| not)|has(n['’]?t| not)|does(n['’]?t| not))\b.*\b(give|gave|given|send|sent|hand|mail)\b/i;
/** "How do I check where my refund is?" asks for one video by name, whatever else is close. The same for a deadline that has passed, where the closest video would otherwise be about not being able to pay. */
const ASKED_BY_NAME: [string, RegExp][] = [['LstwbSg2eaY', /^(?!.*\b(claim\w*|old|years?|late|amend\w*)\b).*(\b(how long|how soon|when|how many (days|weeks))\b.*\b(refund|money back)\b|\b(refund|money back)\b.*\b(how long|when)\b)/i], ['p2bQ1zNGo0A', NO_W2], ['tMZ5T5ILq1o', /\b(where|check\w*|track\w*|status|find|look up)\b.*\brefunds?\b|\brefunds?\b.*\b(where|status|track\w*)\b/i], ['ndhqb8KbY3k', /\bmiss(ed|ing)?\b.*\b(deadline|due date|april 1\d)\b/i]];
/** Words that name one IRS page, for when a short question is not close enough to any page as a whole: "bitcoin tax", "ITIN renew", "a flood damaged my home". */
const BY_WORD: [RegExp, Written][] = [
  [/\bitins?\b/i, { text: 'Individual taxpayer identification number (ITIN)', page: 'https://www.irs.gov/taxtopics/tc857', from: 'IRS Tax Topic', how: 'nearest' }],
  [/\b(bitcoins?|crypto\w*|ethereum|nfts?|stablecoins?|digital assets?)\b/i, { text: 'Digital assets', page: 'https://www.irs.gov/filing/digital-assets', from: 'IRS', how: 'nearest' }],
  [/\b(floods?|flooded|flooding|house fire|wildfires?|tornado(e?s)?|hurricanes?|earthquakes?)\b/i, { text: 'Casualty, disaster, and theft losses', page: 'https://www.irs.gov/taxtopics/tc515', from: 'IRS Tax Topic', how: 'nearest' }]];
/** What filing late costs. The closest video says that getting more time is easy, which is the wrong thing to hear after the deadline. */
const filedLate = (text: string) => /\b(filed?|filing)\b.*\blate\b|\blate\b.*\b(filed?|filing)\b/i.test(text) && /\b(what happens|what if|penalt\w*|fees?|fined?|fines|charged?|trouble|filed)\b/i.test(text) && !/\b(refund\w*|extension|more time)\b/i.test(text);
const LATE_PENALTY: Written = { text: 'Failure to file penalty', page: 'https://www.irs.gov/payments/failure-to-file-penalty', from: 'IRS', how: 'nearest' };
/** "When are my taxes due?" is close to a 2016 video about business deposit dates that never says April. Asked as the deadline to file, the same question finds the video and the page that do. Quarterly payments, businesses and state taxes have other dates. */
const THE_DEADLINE = 'What is the deadline to file my taxes?', DUE = /\b(when|what (day|date))\b.*\b(tax(es)?|returns?)\b.*\bdue\b|\b(tax(es)?|returns?)\b.*\bdue\b.*\bwhen\b|\bdue date\b.*\b(tax(es)?|returns?)\b|\b(tax(es)?|returns?)\b.*\bdue date\b|\bwhen (do|should|must) (i|we) (have to |need to )?(file|do|pay) (my |our )?(federal |income )*(tax(es)?|(tax )?returns?)( by)?\W*$|\b(deadline|last day)\b.*\btax(es)?\b|\btax(es)?\b.*\b(deadline|last day)\b|^\W*(pay|file) tax(es)? when\W*$/i;
export const wantsDueDate = (text: string) => DUE.test(text) && text.split(/\s+/).length <= 10 && !/\b(quarter\w*|estimated|extension\w*|extend\w*|late|miss\w*|past|refunds?|amend\w*|business\w*|self|corporat\w*|partnerships?|payroll|payments?|state|property|sales|1099\w*|died|dead)\b/i.test(text);
/** Greetings are not tax questions, and "What is your name?" is close to the video about changing yours. */
const smallTalk = (text: string) => /^\W*(hi|hello|hey|what( is|['’]s) your name|who are you|how are you|nice to meet you|thank(s| you)|good (morning|afternoon|evening))\b[^a-z]*$/i.test(text);

interface Index { sentences: [string, number, string][]; sentenceVecs: Float32Array; rows: [number, 'p' | 'w', number | null][]; dims: number; vecs: Float32Array; videos: Video[]; words: Vocabulary; rules: Rules; written: (Omit<Written, 'how'> & { videos: string[] | null })[]; writtenVecs: Float32Array; named: Set<string>[]; notices: Record<string, string>; topics: { title: string; page: string; videos: string[] | null; passages: string[]; ways: string[] }[]; topicVecs: Float32Array }
let index: Index | null = null;
function load(): Index {
  if (index) return index;
  const at = (f: string) => path.join(process.cwd(), 'data', f), { rows, dims } = JSON.parse(fs.readFileSync(at('index.json'), 'utf8')) as Pick<Index, 'rows' | 'dims'>;
  const floats = (f: string) => { const b = fs.readFileSync(at(f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const vecs = floats('index.f32'), writtenVecs = floats('written.f32'), written = JSON.parse(fs.readFileSync(at('written.json'), 'utf8')) as Index['written'], rules = JSON.parse(fs.readFileSync(at('rules.json'), 'utf8')) as Rules;
  if (vecs.length !== rows.length * dims || writtenVecs.length !== written.length * dims) throw new Error('index files do not match');
  const videos = JSON.parse(fs.readFileSync(at('videos.json'), 'utf8')) as Video[], ways = JSON.parse(fs.readFileSync(at('ways_to_ask.json'), 'utf8')) as Record<string, string[]>;
  const { passages } = JSON.parse(fs.readFileSync(at('library.json'), 'utf8')) as { passages: { v: number; text: string }[] };
  const texts = videos.map((v, i) => [v.title, ...passages.filter((p) => p.v === i).map((p) => p.text), ...(ways[v.id] ?? [])].join(' ')), { topics } = JSON.parse(fs.readFileSync(at('topics.json'), 'utf8')) as Pick<Index, 'topics'>, topicVecs = floats('topics.f32');
  if (topicVecs.length !== topics.reduce((n, t) => n + 1 + t.passages.length + t.ways.length, 0) * dims) throw new Error('topic files do not match');
  const { pages: notices } = JSON.parse(fs.readFileSync(at('notices.json'), 'utf8')) as { pages: Record<string, string> };
  return (index = { rows, dims, vecs, videos, words: vocabulary(texts), rules, written, writtenVecs, named: texts.map((t) => new Set(codes(t))), notices, topics, topicVecs, sentences: JSON.parse(fs.readFileSync(at('sentences.json'), 'utf8')) as Index['sentences'], sentenceVecs: floats('sentences.f32') });
}

/** IRIS 5 sometimes reads the fingerspelled "IRS" as the name "Iris". In this library it is never a person. */
export const tidy = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/\b(?:The |the )?Iris\b(?:['’]s)?/g, (m) => (m.toLowerCase().startsWith('the ') ? m.slice(0, 4) : 'the ') + 'IRS').replace(/^the IRS/, 'The IRS');

export async function rank(text: string): Promise<Found[]> {
  const { rows, dims, vecs, videos, words, named } = load(), q = await embedQuestion(text), asked = codes(text), training = interprets(text) ? 0 : FOR_INTERPRETERS, access = aboutAccess(text);
  const p = new Float32Array(videos.length).fill(-1), w = new Float32Array(videos.length).fill(-1), start: (number | null)[] = videos.map(() => null);
  rows.forEach(([v, kind, t], i) => {
    const s = dot(q, vecs, i, dims);
    if (kind === 'w') { if (s > w[v]!) w[v] = s; } else if (s > p[v]!) { p[v] = s; start[v] = t; }
  });
  return videos.map((v, i) => { const t = start[i], from = startOf(t); return { ...v, score: (p[i]! + w[i]!) / 2 - (v.forInterpreters ? training : 0), start: fromTheTop(text, v, from) ? null : from, unsaid: unsaid(text, i, words), missing: missingCount(text, i, words), unnamed: asked.length > 0 && !asked.some((c) => [...named[i]!].some((n) => sameCode(c, n))) }; }).filter((v) => !v.expired && (access || !FOR_ACCESS.includes(v.id))).sort((a, b) => b.score - a.score);
}

const dot = (a: ArrayLike<number>, b: Float32Array, row: number, dims: number) => { let s = 0; for (let d = 0, o = row * dims; d < dims; d++) s += a[d]! * b[o + d]!; return s; };

/** The same question among the ones the IRS answers in writing, if it is there. `videos` holds the signed videos known to answer it: none, some, or null when the labelers disagreed. */
type Same = Index['written'][number] & { score: number };
export async function nearestTopics(text: string): Promise<Near> {
  const { topics, topicVecs, dims } = load(), q = await embedQuestion(text), own: number[] = [], close: number[] = []; let row = 0;
  for (const t of topics) {
    let s = -1; for (let n = 0; n <= t.passages.length; n++) s = Math.max(s, dot(q, topicVecs, row++, dims)); own.push(s);
    let w = -1; for (let n = 0; n < t.ways.length; n++) w = Math.max(w, dot(q, topicVecs, row++, dims)); close.push((s + w) / 2); // the same average that ranks the videos
  }
  const top = Math.max(...close), at = close.indexOf(top), topic = topics[at]!, page: Written | null = top >= LINK_TOPIC ? { text: topic.title, page: topic.page, from: topic.page.includes('/taxtopics/') ? 'IRS Tax Topic' : 'IRS', how: 'nearest' } : null;
  // Two uses. To refuse, only the IRS's own words count, because everyday phrases brought every topic closer. To pick the page to link, the phrases help.
  // A topic the labelers disagreed on counts neither for nor against a video.
  return { other: (video) => Math.max(...topics.map((t, i) => (t.videos && !t.videos.includes(video) ? own[i]! : -1))), page, beside: (video, score) => (topic.videos?.includes(video) || top < score ? null : page), signed: (page && topic.videos) || [], unsigned: (score) => Boolean(page) && topic.videos?.length === 0 && top - score >= ONLY_WRITTEN, top };
}
/** Where the IRS explains any letter, looked up by its number. */
const ANY_LETTER: Written = { text: 'Understanding your IRS notice or letter', page: 'https://www.irs.gov/individuals/understanding-your-irs-notice-or-letter', from: 'IRS', how: 'named' };
/** The IRS's own page about a letter or form the question names by number. */
function noticePage(text: string): Written | null {
  const c = codes(text).flatMap((x) => [x, `CP${x}`]).find((x) => load().notices[x]); if (!c) return /\b(letter|notice)s?\b|\b(cp|lt|ltr|lp) ?\d{2,4}\w?\b/i.test(text) ? ANY_LETTER : null;
  const page = load().notices[c]!; if (page.includes('/about-form-')) return { text: `About Form 1099-${c.slice(4)}`, page, from: 'IRS', how: 'named' }; return { text: `Understanding your ${/^1099/.test(c) ? `Form 1099-${c.slice(4)}` : /^(CP|LT|LP)/.test(c) ? `${c} notice` : `letter ${c}`}`, page, from: 'IRS', how: 'named' };
}
async function sameQuestion(text: string): Promise<Same | null> {
  const { written, writtenVecs, dims } = load(), q = await embedQuestion(text); let best = SAME_QUESTION, at = -1;
  for (let i = 0; i < written.length; i++) { const s = dot(q, writtenVecs, i, dims); if (s >= best) { best = s; at = i; } }
  const w = written[at]; return w ? { ...w, score: best } : null;
}

/** The closest videos, best first, or none. It never claims to be sure: the page asks "Is this it?" and offers the next one. */
export function decide(text: string, found: Found[], near: Near, same: Same | null = null): Answer {
  if (smallTalk(text)) return { text, kind: 'none', results: [], written: null };
  // "I got a CP14 notice" is close to every video about letters. A video that names another letter frightens, so one that names this letter goes first, or none plays.
  const inTitle = (r: Found) => codes(r.title).some((n) => codes(text).some((c) => sameCode(c, n))), about = found.slice(0, 3).filter((r) => !r.unnamed).sort((a, b) => Number(inTitle(b)) - Number(inTitle(a))), ranked = about.length ? [...about, ...found.filter((r) => !about.includes(r))] : [...found];
  if (madeMistake(text) && ranked.slice(0, 3).some((r) => r.id === AMENDING)) ranked.sort((x, y) => Number(y.id === AMENDING) - Number(x.id === AMENDING));

  for (const [id, asks] of ASKED_BY_NAME) if (asks.test(text) && ranked.slice(0, 3).some((r) => r.id === id)) ranked.sort((x, y) => Number(y.id === id) - Number(x.id === id));

  // Two videos warn about fake IRS callers: one about phones, one about relay. The people who sign here take their calls through relay, so on a tie that one goes first.
  if (ranked[0]!.id === PHONE_SCAM && /\bcall(s|ed|er|ing)?\b/i.test(text) && !/\b((tele|cell|smart|home )?phones?|cell|landline|voice ?mails?)\b/i.test(text.replace(/video ?phones?/gi, ''))) { const relay = ranked.slice(0, 3).find((r) => r.id === RELAY_SCAM); if (relay && ranked[0]!.score - relay.score < 0.005) ranked.splice(0, ranked.length, relay, ...ranked.filter((r) => r !== relay)); }

  const known = same && same.score - ranked[0]!.score >= CLEARLY_CLOSER ? same.videos : null, unsigned = same?.videos?.length === 0 && same.score >= ranked[0]!.score && ranked[0]!.missing > 0, written: Written | null = same && same.score >= near.top ? { text: same.text, page: same.page, from: same.from, how: 'same' } : noticePage(text); // when a whole page is closer than the one written question, the page is linked instead
  if (known?.length) { const yes = ranked.filter((r) => known.includes(r.id)); return { text, kind: 'found', results: [...yes, ...ranked.filter((r) => !yes.includes(r))].slice(0, 3), written }; }
  // A letter that did not say its number, from somebody who cannot pay: the videos about one numbered letter go last.
  if (/\b(letter|notice)s?\b/i.test(text) && /\b(can['’]?t|cannot|unable to|not able to) (afford|pay)\b/i.test(text) && !codes(text).length) ranked.sort((x, y) => Number(codes(x.title).length > 0) - Number(codes(y.title).length > 0));
  // "I got an email that my refund is ready" is near every video about refunds, and playing one would back up the scammer.
  if (fakeMessage(text)) { const warn = ranked.filter((r) => FAKE_MESSAGES.includes(r.id)); if (warn.length) return { text, kind: 'found', results: [...warn, ...ranked.filter((r) => !warn.includes(r))].slice(0, 3), written: written?.how === 'same' ? null : written }; }
  if (wantsYourMoney(text)) { const id = /\b(video ?phones?|vp|vrs|relay|interpreter)\b/i.test(text) ? RELAY_SCAM : PHONE_SCAM, warn = ranked.filter((r) => r.id === id); if (warn.length) return { text, kind: 'found', results: [...warn, ...ranked.filter((r) => r.id !== id)].slice(0, 3), written: null }; }
  if (wantsInterpreter(text)) { const help = ranked.filter((r) => r.id === HELP_VIDEO); if (help.length) return { text, kind: 'found', results: [{ ...help[0]!, start: HELP_START }, ...ranked.filter((r) => r.id !== HELP_VIDEO)].slice(0, 3), written: OFFICE }; }
  if (ranked[0]!.id === 'p2bQ1zNGo0A' && NO_W2.test(text)) return { text, kind: 'found', results: ranked.slice(0, 3), written };
  const refund = stateRefund(text); if (refund) return { text, kind: 'none', results: [], written: STATE_REFUND[refund] };
  if (filedLate(text)) return { text, kind: 'none', results: ranked.slice(0, 3).filter((r) => r.score >= NEAR_SCORE && !r.unnamed), written: written?.how === 'same' ? written : LATE_PENALTY };
  const taken = seizure(text); if (taken) return { text, kind: 'none', results: [], written: SEIZURE[taken] };
  if (stateTax(text)) return { text, kind: 'none', results: [], written: written?.how === 'same' && /\bstate\b/i.test(written.text) ? written : STATE_TAX };
  if (vagueLetter(text)) return { text, kind: 'none', results: ranked.filter((r) => (/\b(ow(e|ed|ing)|bill|balance|debt)\b/i.test(text) ? /letter|owe/i : /letter|audit/i).test(r.title)).slice(0, 3), written, which: 'letter' };
  // The nearest written question has no signed answer, and the closest video never uses a word that matters here. "Student loan interest" is not "mortgage interest".
  if (!known && !unsigned && !near.unsigned(ranked[0]!.score) && about.length && answerable(ranked, near)) {
    // Close call: the written topic nearest to the question has a signed video too, and that video uses more of the person's words. "I made a mistake on my taxes" then plays the one about amended returns, not tips to avoid errors.
    const three = ranked.slice(0, 3), first = three[0]!, better = three.find((r) => near.signed.includes(r.id) && first.score - r.score <= CLOSE_CALL && r.missing < first.missing), results = better ? [better, ...three.filter((r) => r !== better)] : three;
    return { text, kind: 'found', results, written: written ?? near.beside(results[0]!.id, results[0]!.score) };
  } // when a written page is close too, it is shown next to the video
  return { text, kind: 'none', results: ranked.slice(0, 3).filter((r) => r.score >= NEAR_SCORE && !r.unnamed), written: written ?? near.page ?? BY_WORD.find(([w]) => w.test(text))?.[1] ?? null };
}

/** A title does not always say why a video was picked: the one called "Getting married?" explains how to give the IRS a new address. So the page quotes the sentence that matched. It is copied from the script the IRS published, never written here. */
export async function quote(text: string, r: Found): Promise<Found> {
  const { sentences, sentenceVecs, dims } = load(), q = await embedQuestion(text); let best = -1, says: string | undefined;
  sentences.forEach(([id, start, s], i) => { if (id !== r.id || start !== r.start || /may choose not to file/i.test(s) /* on its own it reads like permission */ || (id === HELP_VIDEO && start === HELP_START && wantsInterpreter(text) && !/interpreter/.test(s))) return; const near = dot(q, sentenceVecs, i, dims); if (near > best) { best = near; says = s; } });
  if (says && /^(and )?(finally|lastly),? (please )?(don['’]t|do not|never)\b/i.test(says)) return { ...r, start: null }; // a last warning, not the answer: "Finally, don't amend your return just because of math errors"
  return says ? { ...r, says } : r;
}

/** known: false leaves out the IRS's written questions. The scores in results/ are made that way, because those are the test questions. */
export async function match(raw: string, { known = true } = {}): Promise<Answer> { 
  const text = tidy(raw), bare = hideNumbers(text).replaceAll('[number removed]', ' '), look = async (asked: string): Promise<Answer> => { const t = wantsDueDate(asked) ? THE_DEADLINE : asked, near = await nearestTopics(t), d = decide(t, await rank(t), near, known ? await sameQuestion(t) : null); return d.kind === 'found' && !d.written && near.page ? { ...d, after: near.page } : d; }, a = { ...(await look(bare.trim() ? bare : text)), text }; // a Social Security number says nothing about the question
  // A word may be misspelled. The page offers the other spelling and never swaps it by itself. When a video plays anyway, the offer only comes if the other spelling fits a video better.
  const heard = misread(bare), other = respell(heard ?? bare, load().words, isWord) ?? heard; if (!other) return a;
  const b = await look(other); const helps = heard ? b.kind === 'found' && b.results[0]!.id !== (a.kind === 'found' ? a.results[0]!.id : '') : fakeMessage(other) && !fakeMessage(bare) ? true : b.kind === 'found' ? a.kind === 'none' || (b.results[0]!.id !== a.results[0]!.id && b.results[0]!.score > a.results[0]!.score) : Boolean(b.written) && (a.kind === 'found' || b.written!.page !== a.written?.page); // "studnet loan intrest" found nothing, and spelled right it has its own page
  return helps ? { ...a, maybe: other } : a;
}
