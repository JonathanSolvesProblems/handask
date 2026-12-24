// Small wording helpers for the page. No browser code here, so the tests can run them.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 2017-02-14 as February 2017. The day would only be noise. */
export function monthYear(d: string): string { const m = /^(\d{4})-(\d{2})/.exec(d); return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : d; }
/** For the topic filter: W-2, w2 and “can’t” should all be found the way people type them. */
export const loose = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '');
/** A dark room: hardly anything in the picture is bright. The average would not do, because dark skin or dark clothes in a well lit room bring it down too. px: red, green, blue, alpha for each point. */
export const looksDark = (px: ArrayLike<number>): boolean => { const n = px.length / 4; let bright = 0; for (let i = 0; i < px.length; i += 4) if (0.3 * px[i]! + 0.59 * px[i + 1]! + 0.11 * px[i + 2]! > 80) bright++; return n > 0 && bright / n < 0.02; };
