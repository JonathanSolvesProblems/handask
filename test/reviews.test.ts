// One test for each thing the last reviews found.
import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import assert from 'node:assert/strict';
import { act, call, delta, final } from './call.ts';
process.env.SIGNSPEAK_API_KEY ??= 'test';
const { match } = await import('../lib/match.ts');
const { codes, hideNumbers, misread, sameCode, seizure, YEAR_LIKE } = await import('../lib/words.ts');
const { videoSeconds } = await import('../lib/length.ts');

test('when the connection drops, the words already read are answered, and the page can say so', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say(delta("I can't pay my taxes all at once.")); c.turn('failed');
  const r = await c.live.result; assert.equal(r.text, "I can't pay my taxes all at once."); assert.equal(r.note, 'dropped'); assert.deepEqual(r.segments, []); c.restore();
});
test('a final sentence survives a dropped connection too', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say(final('Where is my refund?')); c.turn('failed'); const r = await c.live.result; assert.equal(r.text, 'Where is my refund?'); assert.equal(r.note, 'dropped'); c.restore();
});
test('a connection that comes back within five seconds is not a drop, and one that does not is', async (t) => {
  const c = await call(t); let over = ''; void c.live.result.catch((e: { reason: string }) => { over = e.reason; }); c.say({ type: 'session.admitted' });
  c.turn('disconnected'); c.tick(4000); c.turn('connected'); c.tick(4000); await Promise.resolve(); assert.equal(over, ''); c.turn('disconnected'); c.tick(5000); await new Promise((r) => setImmediate(r)); assert.equal(over, 'dropped'); c.restore();
});
test('finishing early waits for the sentence still on screen', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say({ ...delta('I got a letter.'), item_id: 'a' }); c.say(act('idle')); c.say(act('signing')); c.say({ ...delta('It says I owe money.'), item_id: 'b' });
  c.live.done(); c.say({ ...final('I got a letter.'), item_id: 'a' }); c.say({ ...final('It says I owe money.'), item_id: 'b' }); assert.equal((await c.live.result).text, 'I got a letter. It says I owe money.'); c.restore();
});

const id = (...x: number[]) => x, unknown = [0x01, 255, 255, 255, 255, 255, 255, 255];
const webm = (ms: number) => { const scale = [0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40], frame = [0xa3, 0x85, 0x81, 0, 0, 0x80, 0]; return new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, ...unknown, ...id(0x15, 0x49, 0xa9, 0x66), 0x80 | scale.length, ...scale, ...id(0x1f, 0x43, 0xb6, 0x75), ...unknown, 0xe7, 0x84, ...[24, 16, 8, 0].map((n) => (ms >>> n) & 255), ...frame]); };
/** The page's own clip, with its clock slowed down so that the same few bytes last for hours. */
const slowed = () => { const b = new Uint8Array(readFileSync('public/signs/ask-free-help.mp4')), d = new DataView(b.buffer); for (let i = 0; i < b.length - 24; i++) if (String.fromCharCode(...b.subarray(i, i + 4)) === 'mdhd') d.setUint32(i + 4 + 12, 1); return b; };
test('a small file that holds hours of video is refused before it reaches Sign-Speak', async () => {
  assert.equal(videoSeconds(webm(20_000)), 20); assert.equal(videoSeconds(webm(14_000_000)), 14_000); assert.ok(videoSeconds(slowed())! > 1000); assert.equal(videoSeconds(new Uint8Array(readFileSync('public/signs/ask-free-help.mp4')))!.toFixed(1), '3.0'); assert.equal(videoSeconds(new Uint8Array(50)), null);
  const { POST } = await import('../api/recording.ts'), real = globalThis.fetch; let sent = 0; globalThis.fetch = (async () => { sent++; return Response.json({}); }) as typeof fetch;
  try { for (const b of [webm(14_000_000), slowed()]) assert.equal((await POST(new Request('http://x/api/recording', { method: 'POST', body: b as BodyInit }))).status, 413); assert.equal(sent, 0); } finally { globalThis.fetch = real; }
});
test('a copy without a key says so, instead of blaming the recording', async () => {
  const key = process.env.SIGNSPEAK_API_KEY; delete process.env.SIGNSPEAK_API_KEY;
  try { const { POST } = await import('../api/live.ts'), r = await POST(new Request('http://x/api/live', { method: 'POST', body: '{}' })); assert.deepEqual(await r.json(), { error: 'no_key' }); } finally { process.env.SIGNSPEAK_API_KEY = key; }
});

const letters = Object.keys((JSON.parse(readFileSync('data/notices.json', 'utf8')) as { pages: object }).pages);
test('none of the 440 letters and forms, whole or cut short, plays a video about another one', async () => {
  for (const c of [...letters, 'CP20', 'CP200', 'CP32']) { const a = await match(/^\d/.test(c) ? `I got letter ${c}` : `I got a ${c} notice`), other = a.kind === 'found' ? codes(a.results[0]!.title) : []; assert.ok(!other.length || other.some((n) => sameCode(c, n)), `${c} plays ${a.results[0]?.title}`); }
  assert.match((await match('I got letter 2000')).results[0]!.title, /CP2000/); assert.deepEqual(letters.map((c) => c.replace(/^CP/, '')).filter((c) => /^(19|20)\d\d$/.test(c)).sort(), [...YEAR_LIKE].sort());
});
test('losing a house, a paycheck or a bank account to the IRS gets the IRS page, not a scam warning', async () => {
  for (const [q, page] of [['The IRS put a lien on my house', /tax-lien/], ['Can the IRS take my house?', /levy/], ['IRS froze my bank account', /levy/], ['How do I stop IRS from taking my paycheck?', /levy/]] as const) { const a = await match(q); assert.equal(a.kind, 'none', q); assert.match(a.written!.page, page, q); }
  for (const q of ['Someone called and said the IRS will take my house', 'Can the IRS take my refund?', 'Can I take child care out of my paycheck?', 'I took a loan from my bank']) assert.equal(seizure(q), null, q);
});
test('app drivers and delivery workers get the video about that work', async () => { for (const q of ['I drive for DoorDash, how do I pay tax?', 'I deliver food with my car', 'I deliver for Uber Eats', 'I drive for Instacart']) assert.equal((await match(q)).results[0]!.title, 'Your taxes in the sharing economy', q); });
test('fingerspelling that was read wrong before is offered back, and ordinary words are left alone', async () => {
  assert.equal((await match('I never got my two from my old school. What do I do?')).maybe, 'I never got my W-2 from my old school. What do I do?'); assert.equal((await match("I can't pay my TDS all at once. What can I do?")).maybe, "I can't pay my taxes all at once. What can I do?");
  for (const q of ['I have two kids', 'I got my two kids a gift', 'Can I claim my two?', 'Do I need two forms?']) assert.equal(misread(q), null, q);
});
test('numbers that name a person never reach the list, and amounts and years do', () => {
  for (const q of ['My SSN is 1, 2, 3, 4, 5, 6, 7, 8, 9', 'My SSN is 123, 45, 6789', 'My SSN is one two three four five six seven eight nine', 'My IP PIN is 482913', '482913 is my code']) assert.match(hideNumbers(q), /\[number removed\]/, q);
  for (const q of ['I made $25,000 and $1,200,000', 'In 2022, 2023, 2024 I got 1040, 1099', 'I have one or two kids', 'My zip is 90210']) assert.equal(hideNumbers(q), q);
});
test('the closest IRS page is kept for somebody who says none of the videos is it', async () => assert.match((await match("I can't pay my taxes all at once. What can I do?")).after!.page, /irs\.gov/));
test('a video that is about the question starts at the beginning, not at its last tip', async () => {
  const { fromTheTop, quote } = await import('../lib/match.ts');
  const shown = async (q: string) => { const a = await match(q); return quote(q, a.results[0]!); };
  const amend = await shown('I made a mistake on my taxes, how do I fix it?'); assert.equal(amend.title, 'Amending a return'); assert.equal(amend.start, null); assert.equal(amend.says, undefined);
  assert.equal((await shown('Someone called me through VRS. They said I owe the IRS money. What should I do?')).start, null);
  const uber = await shown('I drive for Uber on weekends. Do I pay tax on that?'); assert.equal(uber.start, 63); assert.ok(uber.says);
  const moved = await shown('I am getting a new address, how do I tell the IRS?'); assert.equal(moved.title, 'Getting married?'); assert.equal(moved.start, 153); assert.ok(moved.says); // one plain word shared with a title does not move it
  assert.equal(fromTheTop('Do I pay tax on tips?', { title: 'Taxable and nontaxable income', seconds: 174 }, 86), false);
});
test('asking for an interpreter plays the part that says how to ask for one', async () => {
  const { quote } = await import('../lib/match.ts');
  for (const q of ['Can I bring an interpreter to IRS office?', 'INTERPRETER IRS OFFICE HAVE']) { const a = await match(q); assert.equal(a.results[0]!.title, 'IRS tax help for people with disabilities', q); assert.match(a.written!.page, /contact-your-local-irs-office/); assert.match((await quote(q, a.results[0]!)).says ?? '', /sign language interpreter/, q); }
  assert.equal((await match('Do I have to pay for the interpreter at the IRS?')).results[0]!.title, 'IRS tax help for people with disabilities');
  for (const q of ['I am a freelance interpreter. Do I pay self-employment tax?', 'Do I send a 1099 to my interpreter?', 'My interpreter income was $5000, how do I report it?', 'State tax office interpreter?']) assert.doesNotMatch((await match(q)).written?.page ?? '', /contact-your-local/, q);
  assert.doesNotMatch((await match('Can I deduct interpreter fees?')).written?.page ?? '', /contact-your-local/);
});
test('being deaf does not decide which video plays', async () => {
  const access = /disabilities|relay/i;
  for (const q of ['My interpreter income was $5000, how do I report it?', 'Is there a credit for being deaf?', 'I have an ABLE account. Is it taxable?', 'My videophone is it deductible?', 'I teach ASL on Zoom and make $300 a month. Do I pay taxes?', 'I am deaf and retired. Do I get a bigger standard deduction?']) { const a = await match(q); assert.ok(a.kind === 'none' || !access.test(a.results[0]!.title), q); }
  for (const [q, title] of [['Someone on VRS said he is from the IRS', 'Tax scams via video relay service'], ["I'm deaf. Can I call the IRS through a video interpreter?", 'For deaf users of relay services'], ['Can my wife interpret for me at the IRS?', 'IRS tax help for people with disabilities'], ['DEAF ME IRS CONTACT HOW', 'For deaf users of relay services']] as const) assert.equal((await match(q)).results[0]!.title, title, q);
  for (const q of ['Is there a credit for being deaf?', 'I have an ABLE account. Is it taxable?']) assert.match((await match(q)).written?.page ?? '', /p907/, q);
  for (const q of ['What is your name?', 'Hello', 'Thank you']) assert.equal((await match(q)).kind, 'none', q);
});
test('rules for Deaf-access videos, interpreters and start times hold on ordinary wording', async () => {
  const scam = 'Tax scams via video relay service', help = 'IRS tax help for people with disabilities', first = async (q: string) => { const a = await match(q); return a.kind === 'found' ? a.results[0]!.title : 'none'; };
  for (const q of ['Someone on my videophone asked for my bank account', 'My interpreter says I owe taxes. Is that right?']) assert.equal(await first(q), scam, q);
  for (const q of ['A man on my videophone wants my bank account number', 'IRS man on my videophone wants gift cards']) assert.equal(await first(q), scam, q);
  for (const q of ['Someone called and wants my social security number', 'He told me to buy gift cards for the IRS']) assert.equal(await first(q), 'IRS phone scams', q);
  assert.doesNotMatch(await first('The IRS asked for my bank account for my refund'), /scam/i);
  for (const q of ['The IRS office said no interpreter. What do I do?', 'I got a letter that says I owe. Can I get an interpreter?', 'Is the interpreter paid by the IRS?', 'I need an interpreter to discuss my business taxes', 'I am blind. How do I see my IRS account?']) assert.equal(await first(q), help, q);
  for (const q of ['Do I need to pay taxes on my real estate income if I am deaf?', 'Can the IRS interpreter help with my wages?', 'My interpreter income was $5000, how do I report it?']) assert.ok(![scam, help].includes(await first(q)), q);
  for (const q of ["I'm closing my business, what about taxes?", 'First time filing and I might owe, what then?']) assert.equal((await match(q)).results[0]!.start, null, q);
  assert.equal((await match('I am getting a new address, how do I tell the IRS?')).results[0]!.start, 153);
  for (const q of ['Is my phone tax deductible?', 'Is my home phone deductible?']) assert.doesNotMatch((await match(q)).written?.page ?? '', /p502/, q);
});
test('a caller who promises a refund still brings up the scam warning', async () => {
  const first = async (q: string) => { const a = await match(q); return a.kind === 'found' ? a.results[0]!.title : 'none'; };
  for (const q of ['Someone called and said I have a refund. They want my bank account number.', 'Someone called about refund, asks my bank number', 'The man on video phone wants my bank account for refund', 'I got a call. They said I have a refund. Give my card number.']) assert.match(await first(q), /IRS phone scams|Tax scams via video relay/, q);
  for (const q of ['The IRS asked for my bank account for my refund', 'How do I give my bank account for direct deposit?', 'Can I pay with a credit card?', 'I need a new social security card', 'Do they need my bank account for my refund?']) assert.doesNotMatch(await first(q), /scam/i, q);
});
test('state and local taxes, mistakes, 1099 forms and unfiled years', async () => {
  const { quote } = await import('../lib/match.ts');
  for (const q of ['How do I pay taxes in California?', 'Do I need to pay taxes in Texas state?', 'How do I pay property tax?', 'Sales tax how pay?']) assert.match((await match(q)).written?.page ?? '', /state-government-websites/, q);
  for (const q of ['Can I deduct property tax?', 'Can I deduct sales tax?']) assert.doesNotMatch((await match(q)).written?.page ?? '', /state-government-websites/, q);
  for (const q of ['I made a mistake on my taxes', 'MISTAKE TAX FIX HOW']) assert.equal((await match(q)).results[0]!.title, 'Amending a return', q);
  assert.notEqual((await match('How do I avoid mistakes on my taxes?')).results[0]?.title, 'Amending a return');
  for (const [q, page] of [['I got a 1099-G', 'about-form-1099-g'], ['What do I do with 1099-MISC?', 'about-form-1099-misc'], ['I got a 1099-DIV', 'about-form-1099-div'], ['What is a 1099-K?', 'form-1099-k']] as const) assert.ok((await match(q)).written?.page.endsWith(page), q);
  for (const q of ["I didn't file taxes for 3 years. What happens?", "What happens if I don't file my taxes?"]) { const a = await match(q); if (a.kind === 'found') assert.doesNotMatch((await quote(q, a.results[0]!)).says ?? '', /choose not to file/, q); }
});

test('a refund that has to be found, a missed deadline, and short questions that name one page', async () => {
  for (const q of ['How do I check where my refund is?', 'Where is my refund?', 'refund status']) assert.equal((await match(q)).results[0]?.title, 'Where’s my tax refund?', q);
  assert.equal((await match('What if I miss April 15 deadline?')).results[0]?.title, 'Extension of time to file');
  assert.match((await match('Someone called and said to check my refund. They want my bank account number.')).results[0]!.title, /scam/i);
  assert.match((await match('ITIN renew')).written!.page, /tc857/); assert.match((await match('bitcoin tax')).written!.page, /digital-assets/); assert.match((await match('CP9999')).written!.page, /understanding-your-irs-notice/);
});

test('how long a refund takes, and an employer who keeps the W-2', async () => {
  for (const q of ['How long does a refund take', 'MONEY BACK WHEN', 'When do I get my refund?']) assert.equal((await match(q)).results[0]?.title, 'When will i get my refund?', q);
  assert.equal((await match('How long do I have to claim an old refund?')).results[0]?.title, 'Refund: Claim it or lose it');
  for (const q of ['My employer refuses to give me my W-2', 'My boss never sent my W2']) { const a = await match(q); assert.equal(a.kind, 'found', q); assert.equal(a.results[0]?.title, 'Missing W-2', q); }
});

test('what filing late costs links the penalty, and does not play the video about more time', async () => {
  for (const q of ['What happens if I file late?', 'I filed my taxes late, will I get in trouble?', 'What if I file my taxes late?', 'Is there a fee for filing late?']) { const a = await match(q); assert.equal(a.kind, 'none', q); assert.match(a.written!.page, /irs\.gov\/.*(penalt|tc65)/, q); }
  for (const q of ['Can I get more time to file?', 'How do I file an extension?']) { const a = await match(q); assert.equal(a.kind, 'found', q); assert.match(a.results[0]!.title, /extension/i, q); }
});

test('a fake IRS caller, on a tie, plays the warning about relay calls first', async () => {
  // How Sign-Speak read a Deaf signer's own clip on December 31. Both warnings scored 0.910.
  assert.equal((await match('Someone called me and told me I owe the IRS money. What should I do?')).results[0]!.title, 'Tax scams via video relay service');
  // On a tie too, a question that says it was a phone keeps the warning about phones.
  assert.equal((await match('Someone called my home phone and told me I owe the IRS money')).results[0]!.title, 'IRS phone scams');
  // Not a tie: the one about phones stays first.
  assert.equal((await match("A man called saying I'll be arrested unless I pay today. Real?")).results[0]!.title, 'IRS phone scams');
});
test('"When are my taxes due?" gets the April deadline, and other due dates keep their own answers', async () => {
  const { wantsDueDate } = await import('../lib/match.ts'), usual = await match('What is the deadline to file my taxes?');
  for (const q of ['When are my taxes due?', 'When is my tax return due?', 'TAX DUE WHEN', 'When do I have to file my taxes?', 'What is the due date for my tax return?', 'When is the tax deadline?', 'TAX DEADLINE WHEN', 'What is the last day to file taxes?', 'PAY TAX WHEN', 'When do I pay my taxes?']) { const a = await match(q); assert.equal(a.text, q); assert.equal(a.results[0]!.id, usual.results[0]!.id, q); assert.equal(a.written?.page, usual.written?.page, q); }
  for (const q of ['When are quarterly taxes due?', 'When are estimated taxes due?', 'When is my refund due?', 'When are my state taxes due?', 'What if my taxes are due and I cannot pay?', 'When do I file my taxes if I live abroad?', 'I missed the tax deadline', 'What is the deadline for estimated taxes?', 'When is the state tax deadline?']) assert.equal(wantsDueDate(q), false, q);
});
test('a flood or a house fire gets the IRS page about disaster losses, and being fired from a job does not', async () => {
  const page = 'https://www.irs.gov/taxtopics/tc515';
  for (const q of ['A flood damaged my home. Can I deduct it?', 'My house burned in a house fire. Is that a tax loss?']) assert.equal((await match(q)).written?.page, page, q);
  assert.notEqual((await match('My boss fired me. Do I still pay taxes?')).written?.page, page);
});
