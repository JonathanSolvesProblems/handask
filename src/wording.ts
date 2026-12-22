// Small wording helpers for the page. No browser code here, so the tests can run them.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 2017-02-14 as February 2017. The day would only be noise. */
export function monthYear(d: string): string { const m = /^(\d{4})-(\d{2})/.exec(d); return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : d; }
/** For the topic filter: W-2, w2 and “can’t” should all be found the way people type them. */
export const loose = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '');
