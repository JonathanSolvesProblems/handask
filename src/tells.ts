// Small wording helpers for the answer side. No browser code here, so the tests can run them.
export interface Told { id: string; unsaid?: string[] }

/** The word as the person wrote it: the search works in lower case, the page should say W-2 and not w-2. */
const asWritten = (word: string, question: string) => question.split(/[\s,.;:!?“”"()]+/).find((w) => w.toLowerCase() === word.toLowerCase()) ?? word;

/** A missing word only helps someone choose when another video on offer does use it. Words that none of them use are said once, above the choice. */
export function tells(results: Told[], question: string): { each: Map<string, string[]>; none: string[] } {
  const none = (results[0]?.unsaid ?? []).filter((w) => results.every((r) => r.unsaid?.includes(w)));
  return { each: new Map(results.map((r) => [r.id, (r.unsaid ?? []).filter((w) => !none.includes(w)).slice(0, 3).map((w) => asWritten(w, question))])), none: none.slice(0, 3).map((w) => asWritten(w, question)) };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 03-Mar-2026 as IRS.gov writes it, March 3, 2026 as people read it. */
export function plainDate(d: string): string {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(d), name = m && MONTHS.find((x) => x.startsWith(m[2]!)); return m && name ? `${name} ${Number(m[1])}, ${m[3]}` : d;
}
export const quoted = (words: string[]) => words.map((w) => `“${w}”`).join(' or ');
