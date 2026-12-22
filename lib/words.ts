// Which words in a question matter, and which of them a video never uses.
// Matching by meaning puts "student loan interest" close to "mortgage interest". A plain word check catches that.
const COMMON = new Set(`a about after again all also always am an and another any anyone anything are as ask at away back be because been before being both but by came can cannot can't come could did didn't do does doesn't doing don't done down during each either else even ever every few find first for from gave get getting give go going gone got had has have having he hear help her here him his how i i'm i've if im in instead into is isn't it it's its just keep kind know last late later let like long lot made make many may maybe me mean might mine more most much must my myself need never new next no not nothing now of off often ok old on once one only or other our out over own part people person place please possible put question real really receive received right said same say see send sent she should show since so some somebody someone something soon still such sure take tell than thank that that's the their them then there these they thing things think this those though through time to today together told too took try two under until up us use used using very want wanted was wasn't way we week well went were what what's when where which while who whom whose why will with without won't work would wrong year years yes yet you your yours eligible qualify able certain good bad big small little few start stop happen happens`.split(/\s+/));
export const stem = (w: string): string => { let s = w.toLowerCase().replace(/[’']s?$/, ''); if (s.length > 4 && s.endsWith('ies')) s = s.slice(0, -3) + 'y'; else if (s.length > 4 && /(ss|sh|ch|x)es$/.test(s)) s = s.slice(0, -2); else if (s.length > 3 && s.endsWith('s') && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1); if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3); else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2); return s.length > 4 && s.endsWith('e') ? s.slice(0, -1) : s; };
/** Amounts such as $10,000 are left out: they are about the person, not the topic. */
const tokens = (t: string) => t.replace(/’/g, "'").replace(/\$\s?\d[\d,.]*|\b\d{1,3}(?:,\d{3})+\b/g, ' ').match(/[A-Za-z][A-Za-z0-9'-]*|\d{3,}[A-Za-z(]?[A-Za-z)]*/g) ?? [];
export interface Vocabulary { perVideo: Set<string>[]; general: Set<string>; known: Set<string> }
export function vocabulary(texts: string[]): Vocabulary {
  const perVideo = texts.map((t) => new Set(tokens(t).map(stem))), count = new Map<string, number>();
  for (const s of perVideo) for (const w of s) count.set(w, (count.get(w) ?? 0) + 1);
  return { perVideo, known: new Set(count.keys()), general: new Set([...count].filter(([, n]) => n >= texts.length * 0.35).map(([w]) => w)) };
}
/** Words from the question that other videos use and this one never does, as the person put them.
 *  A word no video uses ("my husband's") says little, because people have many everyday words for the same thing. */
export function unsaid(question: string, v: number, voc: Vocabulary): string[] {
  const out = new Map<string, string>();
  for (const w of tokens(question)) { const l = w.toLowerCase(); if (COMMON.has(l) || l.length < 3) continue; const s = stem(w); if (voc.general.has(s) || voc.perVideo[v]!.has(s) || !voc.known.has(s)) continue; out.set(s, l); }
  return [...out.values()];
}

/** How many words that matter in the question this video never uses, whether or not another video does. */
export function missingCount(question: string, v: number, voc: Vocabulary): number {
  const out = new Set<string>();
  for (const w of tokens(question)) { const l = w.toLowerCase(), s = stem(w); if (!COMMON.has(l) && l.length > 2 && !voc.general.has(s) && !voc.perVideo[v]!.has(s)) out.add(s); }
  return out.size;
}
