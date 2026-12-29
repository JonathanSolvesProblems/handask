// Which words in a question matter, and which of them a video never uses.
// Matching by meaning puts "student loan interest" close to "mortgage interest". A plain word check catches that.
const COMMON = new Set(`a about after again all also always am an and another any anyone anything are as ask at away back be because been before being both but by came can cannot can't come could did didn't do does doesn't doing don't done down during each either else even ever every few find first for from gave get getting give go going gone got had has have having he hear help her here him his how i i'm i've if im in instead into is isn't it it's its just keep kind know last late later let like long lot made make many may maybe me mean might mine more most much must my myself need never new next no not nothing now of off often ok old on once one only or other our out over own part people person place please possible put question real really receive received right said same say see send sent she should show since so some somebody someone something soon still such sure take tell than thank that that's the their them then there these they thing things think this those though through time to today together told too took try two under until up us use used using very want wanted was wasn't way we week well went were what what's when where which while who whom whose why will with without won't work would wrong year years yes yet you your yours eligible qualify able certain good bad big small little few start stop happen happens haven't hasn't hadn't aren't weren't couldn't wouldn't shouldn't they're we're you're he's she's i'd we've they've`.split(/\s+/));
/** Many people type "dont" and "wheres". They matter as little as "don't" and "where". */
const PLAIN = new Set([...COMMON].map((w) => w.replace("'", '')));
const common = (l: string): boolean => COMMON.has(l) || PLAIN.has(l) || COMMON.has(l.replace(/'?s$/, '')) || (/^[a-z]+(-[a-z]+)+$/.test(l) && l.split('-').every(common)); // "give-me", as signs are often written down
export const stem = (w: string): string => { let s = w.toLowerCase().replace(/[’']s?$/, ''); if (s.length > 4 && s.endsWith('ies')) s = s.slice(0, -3) + 'y'; else if (s.length > 4 && /(ss|sh|ch|x)es$/.test(s)) s = s.slice(0, -2); else if (s.length > 3 && s.endsWith('s') && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1); if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3); else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2); return s.length > 4 && s.endsWith('e') ? s.slice(0, -1) : s; };
/** Amounts such as $10,000 are left out: they are about the person, not the topic. */
const tokens = (t: string) => t.replace(/’/g, "'").replace(/\$\s?\d[\d,.]*|\b\d{1,3}(?:,\d{3})+\b/g, ' ').match(/[A-Za-z][A-Za-z0-9'-]*|\d{3,}[A-Za-z(]?[A-Za-z)]*/g) ?? [];
export interface Vocabulary { perVideo: Set<string>[]; general: Set<string>; known: Set<string>; spelled: Map<string, number> }
export function vocabulary(texts: string[]): Vocabulary {
  const perVideo = texts.map((t) => new Set(tokens(t).map(stem))), count = new Map<string, number>();
  for (const s of perVideo) for (const w of s) count.set(w, (count.get(w) ?? 0) + 1);
  const spelled = new Map<string, number>(); for (const t of texts) for (const w of tokens(t)) if (/^[A-Za-z]{4,}$/.test(w)) spelled.set(w.toLowerCase(), (spelled.get(w.toLowerCase()) ?? 0) + 1);
  return { perVideo, spelled, known: new Set(count.keys()), general: new Set([...count].filter(([, n]) => n >= texts.length * 0.35).map(([w]) => w)) };
}
/** Words from the question that other videos use and this one never does, as the person put them.
 *  A word no video uses ("my husband's") says little, because people have many everyday words for the same thing. */
export function unsaid(question: string, v: number, voc: Vocabulary): string[] {
  const out = new Map<string, string>();
  for (const w of tokens(question)) { const l = w.toLowerCase(); if (common(l) || l.length < 3) continue; const s = stem(w); if (voc.general.has(s) || voc.perVideo[v]!.has(s) || !voc.known.has(s)) continue; out.set(s, l); }
  return [...out.values()];
}

/** How many words that matter in the question this video never uses, whether or not another video does. */
export function missingCount(question: string, v: number, voc: Vocabulary): number {
  const out = new Set<string>();
  for (const w of tokens(question)) { const l = w.toLowerCase(), s = stem(w); if (!common(l) && l.length > 2 && !voc.general.has(s) && !voc.perVideo[v]!.has(s)) out.add(s); }
  return out.size;
}

/** Letters whose number looks like a year. "I got letter 2000" is a letter, and "my 2023 letter" or "letter 2023" is not. A test compares this with data/notices.json. */
export const YEAR_LIKE = new Set(['2000', '2005', '2006', '2030', '2057']);
/** Whether a number in the question means this letter or form. "CP3219" is CP3219A with the last letter left off, and "CP32" is another letter. */
export const sameCode = (asked: string, code: string): boolean => code === asked || code === `CP${asked}` || (code.startsWith(asked) && /^[A-Z]{1,2}$/.test(code.slice(asked.length)));

/** Letters, notices and forms by number: "CP 14", "W2", "1099-K", "401(k)", "letter 5071C". Written one way, so they can be compared. */
export function codes(text: string): string[] {
  const t = text.replace(/\$\s?\d[\d,.]*\s?[kKmM]?\b/g, ' '), out = new Set<string>();
  const add = (s: string) => { const c = s.replace(/[^A-Za-z0-9]/g, '').toUpperCase(); if (!/^\d+(ST|ND|RD|TH|AM|PM|S)$/.test(c) && (!/^\d+K$/.test(c) || /^(401|1099)K$/.test(c))) out.add(c); }; // "100th" and "50k" are not forms
  for (const m of t.matchAll(/\b(?:CP|LT|LP|SS|W)[- ]?\d{1,5}(?:-?[A-Z]{1,2})?\b/gi)) add(m[0]);
  for (const m of t.matchAll(/\b1099[- ]?(?:MISC|NEC|INT|DIV)\b/gi)) add(m[0]);
  for (const m of t.matchAll(/(?<![\w-])\d{3,4}(?:-?[A-Z]{1,2}\b|\([a-z]\))/gi)) add(m[0]);
  for (const m of t.matchAll(/\b(?:letter|notice)\s+(?:number |no\.? ?)?((?:19|20)\d\d)\b/gi)) if (YEAR_LIKE.has(m[1]!)) add(m[1]!);
  for (const m of t.matchAll(/\b(?:form|letter|notice|publication|pub\.?)\s+(?!(?:19|20)\d\d\b)(\d{2,5}(?:-?[A-Z]{1,2})?)\b/gi)) add(m[1]!);
  return [...out];
}

/** "I got a letter from the IRS, what do I do?" says nothing about which letter. Every video about letters is about as close, and playing one about an audit would be a guess that scares people. "It says I owe" does not tell either: many letters say that. */
const LETTER_TALK = new Set('letter notice irs tax understand mean explain scared scary afraid worried nervous confused come keep send arrive read reply answer respond help owe owing owed money bill balance due debt'.split(' ').map(stem));
export const vagueLetter = (text: string): boolean => /\b(letter|notice)s?\b/i.test(text) && !codes(text).length && !/\b(real|fake|scam|true|legit)\b/i.test(text) && tokens(text).every((w) => common(w.toLowerCase()) || LETTER_TALK.has(stem(w)));

/** Someone wrote to the person, by email, text or online message, about tax or a refund. The IRS does not start that way, so this is about a scam even when the words are about the refund.
 *  The question has to say that something came in. "I sell things on Facebook" and "Can Deaf people text the IRS?" do not.
 *  Left out: asking to email or text somebody oneself, messages from a program or an employer, and error messages. */
const CAME_IN = /\b(says?|said|saying|told|tells?|claim(s|ed|ing)|sent|sends?|sending|click(ed|ing)?|links?|real|fake|scam(s|mers?)?|legit|offer(s|ed|ing)?)\b/i, GOT = /\b(got|get|gets|getting|receiv\w+|from|came|coming|contact(s|ed)?)\b|\b(e-?mail|text|message)(s|ed|d)?( to)? me\b/i;
export const fakeMessage = (text: string): boolean => (/\b(e-?mail(s|ed|ing)?|text(s|ed|ing)?|text messages?|messages?|messaged|sms)\b/i.test(text) ? CAME_IN.test(text) || GOT.test(text) || (tokens(text).length <= 4 && !/\b(what|how|where|can|do|does|is)\b/i.test(text)) : /\b(whatsapp|facebook|instagram|telegram)\b/i.test(text) && CAME_IN.test(text))
  && /\b(irs|refunds?|tax(es)?|treasury|stimulus|government)\b/i.test(text)
  && !/\b(can|may|could|do|should|how|where|want to|need to) (i|to|do i|can i|we) (e-?mail|text|message|send|contact|get|sign|file|write)\b|\bby (e-?mail|text)\b|\b(e-?mail|text) (address|number|alerts?|size)\b|\bwhat(['’]?s| is)? (the |an )?(irs )?(e-?mail|text)\b|\b(error|reject\w*|software|turbotax|app|accountant|preparer|boss|job|employer|work|company|school|voice ?mail)\b/i.test(text);

const STATES = 'alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming';
/** "Where is my state refund?" and "California state taxes" are not for the IRS. Deducting state tax on a federal return is, and so are a state refund as income and one the IRS takes for a debt. */
export const stateTax = (text: string): boolean => (new RegExp(`\\b(state|${STATES})('s)?( state)?( income)? (tax(es)?|refund|return)\\b|\\btax(es)?( (in|to|for))( the)?( state( of)?)? (${STATES})\\b|\\b(property|sales|local|city|county) tax(es)?\\b(?! (offices?|help))`, 'i').test(text)) && !/\b(deduct\w*|salt|itemi[sz]\w*|federal|write off|claim|taxable|taxed|as income|includ\w*|report\w*|1099\S*|take|takes|took|taken|keep|kept|offset|seiz\w*)\b|\brefund\b.*\bincome\b/i.test(text);

/** A state refund does matter to the IRS in two cases: as income on the federal return, and when it goes to a debt. No signed video covers either. */
export const stateRefund = (text: string): 'income' | 'taken' | null => (!new RegExp(`\\b(state|${STATES})\\b[^.?!]*\\brefund\\b`, 'i').test(text) ? null : /\b(taxable|taxed|income|includ\w*|report\w*|1099\S*)\b/i.test(text) ? 'income' : /\b(take|takes|took|taken|keep|kept|offset|seiz\w*)\b/i.test(text) ? 'taken' : null);

/** The IRS taking, freezing or claiming what somebody owns. No signed video covers it, and the closest one says to beware of scams, which could make a person ignore a real lien. A caller who threatens it is a scam question and stays one. */
export const seizure = (text: string): 'levy' | 'lien' | null => (/\b(scam\w*|fake|real|legit|call(s|ed|er|ing)?|phone|relay|gift ?cards?|threat\w*|arrest\w*|police|refunds?)\b/i.test(text) ? null
  : /\bliens?\b/i.test(text) ? 'lien'
  : /\b(lev(y|ies|ied)|garnish\w*)\b/i.test(text) || (/\b(tak(e|es|ing|en)|took|seiz\w*|freez\w*|froze|frozen)\b[^.?!]*\b(house|home|car|property|pay ?checks?|wages?|salary|bank|account|social security|ssi|ssdi)\b/i.test(text) && /\b(irs|government)\b/i.test(text) && !/\b(out|loan|class|course|deduct\w*|credit|business)\b/i.test(text)) ? 'levy' : null);

/** Fingerspelling that Sign-Speak has read wrong more than once: "my two" for "my W-2" and "TDS" for "taxes". The page offers the other words and never swaps them by itself. */
export function misread(text: string): string | null {
  const out = text.replace(/\b(got|get|getting|received?|sent me|lost|missing|need) (my|a|the|any)?( ?)two(?=\s+(from|for|yet|form|in the mail)\b|\s*[.?!,]|$)/gi, (_, verb: string, my: string | undefined) => `${verb} ${my ?? 'a'} W-2`).replace(/\bmy TDS\b/gi, 'my taxes');
  return out === text ? null : out;
}

/** One letter added, dropped, changed or swapped. */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
/** "refnd" as "refund": the question with unknown words swapped for the library word one letter away, or null when there is nothing to offer. */
export function respell(question: string, voc: Vocabulary, isWord: (w: string) => boolean = () => false): string | null {
  let changed = false;
  const out = question.replace(/[A-Za-z]{4,}/g, (w) => {
    const l = w.toLowerCase(); if (common(l) || voc.spelled.has(l) || voc.known.has(stem(l)) || isWord(l)) return w; // "dental" is a word, not a mistyped "rental"
    const [best] = [...voc.spelled].filter(([k, n]) => n >= 3 && k.length > 4 && !COMMON.has(k) && oneOff(l, k)).sort((a, b) => b[1] - a[1]); if (!best) return w;
    changed = true; return w[0] === w[0]!.toUpperCase() ? best[0][0]!.toUpperCase() + best[0].slice(1) : best[0];
  });
  return changed ? out : null;
}

/** Seven digits or more, however they are spaced or spelled out: a Social Security, phone or account number. A six-digit IRS PIN or code goes too. Amounts and lists of years or forms stay. */
const DIGIT = '(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)', GAP = '[\\s,.\\-\\u2013_/()]*', REMOVED = '[number removed]';
const PLAIN_LIST = /^(?:(?:19|20)\d\d|10[49]\d)(?:[\s,/\-\u2013]+(?:(?:19|20)\d\d|10[49]\d))+$/, AMOUNT = /^\d{1,3}(?:,\d{3})+(?:\.\d\d)?$/;
export const hideNumbers = (t: string) => t
  .replace(new RegExp(`\\d(?:${GAP}\\d){6,}`, 'g'), (m, at: number) => (PLAIN_LIST.test(m) || (AMOUNT.test(m) && (/\$\s?$/.test(t.slice(0, at)) || m.replace(/\D/g, '').length < 9)) ? m : REMOVED))
  .replace(new RegExp(`\\b${DIGIT}(?:[\\s,.\\-]+(?:and )?${DIGIT}){5,}\\b`, 'gi'), REMOVED)
  .replace(/\b(pin|code|password)\b([^.?!\d]{0,30})\b\d{5,6}\b/gi, `$1$2${REMOVED}`).replace(/\b\d{5,6}\b(?=[^.?!\d]{0,20}\b(pin|code|password)\b)/gi, REMOVED);
