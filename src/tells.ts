// Small wording helpers for the answer side. No browser code here, so the tests can run them.
export interface Told { id: string; unsaid?: string[] }

/** The word as the person wrote it: the search works in lower case, the page should say W-2 and not w-2. */
const asWritten = (word: string, question: string) => question.split(/[\s,.;:!?“”"()]+/).find((w) => w.toLowerCase() === word.toLowerCase()) ?? word;

/** A missing word only helps someone choose when another video on offer does use it, so words that none of them use are left out. */
export function tells(results: Told[], question: string): Map<string, string[]> {
  return new Map(results.map((r) => [r.id, (r.unsaid ?? []).filter((w) => results.some((o) => !o.unsaid?.includes(w))).slice(0, 3).map((w) => asWritten(w, question))]));
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 2017-02-14 as February 2017. The day would only be noise. */
export function monthYear(d: string): string { const m = /^(\d{4})-(\d{2})/.exec(d); return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : d; }
/** For the topic filter: W-2, w2 and “can’t” should all be found the way people type them. */
export const loose = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '');
export const quoted = (words: string[]) => words.map((w) => `“${w}”`).join(' or ');
