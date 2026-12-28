import { withDuration } from '../src/webm.ts';
import { looksDark, loose, monthYear } from '../src/wording.ts';
import { READ_MS, sharpFromTheStart, signed } from '../src/live.ts';
import { act, call, delta, final } from './call.ts';
import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import assert from 'node:assert/strict';
process.env.SIGNSPEAK_API_KEY = 'test-key';
const { tidy, decide, match } = await import('../lib/match.ts');
const { seal, open } = await import('../lib/ticket.ts');
const { dailySeconds, tooMany } = await import('../lib/limits.ts');
const { codes, fakeMessage, hideNumbers, respell, stateTax, unsaid, vocabulary } = await import('../lib/words.ts');
const v = (id: string, score: number, unsaid: string[] = []) => ({ id, title: id, signer: null, seconds: 60, page: '', reviewed: '', published: '', start: null, score, unsaid, missing: unsaid.length, unnamed: false });
const near = { other: () => 0.8, page: null, beside: () => null, signed: [], unsigned: () => false, top: 0 };

test('the fingerspelled IRS read as Iris is put right', () => {
  assert.equal(tidy('Iris sent me a letter. What should I do?'), 'The IRS sent me a letter. What should I do?');
  assert.equal(tidy('I owe the Iris money'), 'I owe the IRS money');
  assert.equal(tidy('  Where   is my refund? '), 'Where is my refund?');
});
test('a clear match is found, with the next two behind it', () => { const a = decide('q', [v('a', 0.93), v('b', 0.9), v('c', 0.8)], near); assert.equal(a.kind, 'found'); assert.deepEqual(a.results.map((r) => r.id), ['a', 'b', 'c']); });
const same = (videos: string[] | null, score = 1) => ({ score, text: 'Can I deduct my moving expenses?', page: 'https://www.irs.gov/x', from: 'IRS tax assistant', how: 'same' as const, videos });
test('a question the IRS answers only in writing is refused, however close a video looks, and keeps the link', () => { const a = decide('q', [v('a', 0.95), v('b', 0.9), v('c', 0.8)], near, same([])); assert.equal(a.kind, 'none'); assert.equal(a.written?.page, 'https://www.irs.gov/x'); });
test('a video known to answer the question comes first', () => assert.deepEqual(decide('q', [v('a', 0.8), v('b', 0.79), v('c', 0.78), v('d', 0.7)], near, same(['d'])).results.map((r) => r.id), ['d', 'a', 'b']));
test('unsaid names a word other videos use and this one does not', () => {
  const voc = vocabulary(['mortgage interest on your home loan', 'a student can claim an education credit', 'gambling winnings', 'late refunds']);
  assert.deepEqual(unsaid('Can I deduct student loan interest for my husband?', 0, voc), ['student']);
  assert.deepEqual(unsaid('Are students able to claim it?', 1, voc), []);
});
test('a written question that is only nearby does not overrule a good video, but stays as a link', () => { const a = decide('q', [v('a', 0.93), v('b', 0.9), v('c', 0.8)], near, same([], 0.918)); assert.equal(a.kind, 'found'); assert.ok(a.written); });
test('when the labelers disagreed, the search decides', () => assert.equal(decide('q', [v('a', 0.93), v('b', 0.9), v('c', 0.8)], near, same(null)).kind, 'found'));
test('a weak match for a real question is refused, and the nearest topics are kept', () => {
  const weak = (id: string, score: number) => ({ ...v(id, score), missing: 2 });
  const a = decide('How do I get a new passport before my trip in June', [weak('a', 0.846), weak('b', 0.843), weak('c', 0.836)], { ...near, other: () => 0.85 });
  assert.equal(a.kind, 'none'); assert.deepEqual(a.results.map((r) => r.id), ['a', 'b']);
});
test('a ticket opens once sealed, and not when expired or changed', () => {
  const t = seal('s8k_cs_x'); assert.equal(open(t), 's8k_cs_x'); assert.ok(!t.includes('s8k'));
  assert.equal(open(seal('x', -1)), null); assert.equal(open(t.slice(0, -4) + 'AAAA'), null); assert.equal(open(''), null);
});
test('one address cannot open calls back to back', () => {
  const r = new Request('http://x', { headers: { 'x-real-ip': '1.2.3.4' } }), o = new Request('http://x', { headers: { 'x-real-ip': '5.6.7.8' } });
  assert.deepEqual([1, 2, 3].map(() => tooMany(r, 't', 2, 1000)), [false, false, true]); assert.equal(tooMany(o, 't', 2, 1000), false);
});

test('a nearby written question with no signed answer wins when the video never uses a word that matters', () => {
  const top = { ...v('a', 0.9), missing: 1 }, rest = [v('b', 0.85), v('c', 0.8)];
  assert.equal(decide('q', [top, ...rest], near, same([], 0.91)).kind, 'none'); assert.equal(decide('q', [v('a', 0.9), ...rest], near, same([], 0.91)).kind, 'found'); assert.equal(decide('q', [top, ...rest], near, same([], 0.89)).kind, 'found');
});
test('student loan interest is not mortgage interest', async () => { const a = await match('student loan interest deduction'); assert.equal(a.kind, 'none'); assert.match(a.written?.text ?? '', /student loan/i); });
test('a misspelled word is offered back, never swapped by itself', async () => {
  const a = await match('refnd'); assert.equal(a.kind, 'none'); assert.equal(a.text, 'refnd'); assert.equal(a.maybe, 'refund');
  const voc = vocabulary(['an audit letter', 'an audit by mail', 'the audit']); assert.equal(respell('audt lettr', voc), 'audit lettr'); assert.equal(respell('Where is the pizza', voc), null);
});
test('long numbers never reach the public list', () => { for (const n of ['123456789', '123-45-6789', '123.45.6789', '123 45 6789', '(555) 123-4567']) assert.ok(!/\d/.test(hideNumbers(`My number is ${n}`)), n); assert.equal(hideNumbers('I owe $25,000 for 2024 on Form 1040'), 'I owe $25,000 for 2024 on Form 1040'); });
test('an amount is about the person, not the topic', () => assert.deepEqual(unsaid('My grandma gave me $10,000', 0, vocabulary(['gift tax', 'a fee of 10,000 or 000'])), []));
test('an expired video is never an answer', async () => { const { rank } = await import('../lib/match.ts'); assert.ok(!(await rank('Do I qualify for the child tax credit?')).some((r) => r.id === 'gbd0gNTpExk')); });
test('the topic filter finds W-2 as w2', () => assert.ok(loose('Missing W-2').includes(loose('w2'))));
test('publish dates read as people write them', () => { assert.equal(monthYear('2017-02-14'), 'February 2017'); assert.equal(monthYear('unknown'), 'unknown'); });
test('a call asks for a sharp picture on every video codec and leaves the audio alone', () => {
  const out = sharpFromTheStart(['m=audio 9 X 111', 'a=rtpmap:111 opus/48000/2', 'm=video 9 X 96 102', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=rtpmap:102 H264/90000', 'a=fmtp:102 packetization-mode=1', ''].join('\r\n'));
  assert.match(out, /a=fmtp:96 x-google-start-bitrate=2000/); assert.match(out, /a=fmtp:102 packetization-mode=1;x-google-start-bitrate=2000/); assert.doesNotMatch(out, /fmtp:(97|111)/);
});
test('a browser recording gets its length, and other files are left alone', () => {
  const head = [0x1a, 0x45, 0xdf, 0xa3, 0x82, 1, 2], seg = [0x18, 0x53, 0x80, 0x67, 0x01, 255, 255, 255, 255, 255, 255, 255];
  const info = [0x15, 0x49, 0xa9, 0x66, 0x87, 0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40], rest = [0x16, 0x54, 0xae, 0x6b, 0x81, 9];
  const file = new Uint8Array([...head, ...seg, ...info, ...rest]), out = withDuration(file, 4500);
  const d = out.findIndex((x, i) => x === 0x44 && out[i + 1] === 0x89);
  assert.equal(new DataView(out.buffer).getFloat64(d + 3), 4500); assert.equal(out[30], 18); assert.deepEqual([...out.slice(-6)], rest); // 7 bytes of Info became 18
  assert.equal(withDuration(out, 9000), out); const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70]); assert.equal(withDuration(mp4, 1), mp4);
});
test('a recording is checked before it goes to Sign-Speak, and the job id stays sealed', async () => {
  const { GET, POST } = await import('../api/recording.ts'), real = globalThis.fetch, sent: string[] = [];
  globalThis.fetch = (async (u: string) => { sent.push(u); return Response.json(u.includes('/usage') ? { data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 0 } } } : u.endsWith('/translations') ? { id: 'slrtx_1' } : { status: 'completed', text: ' Where is my refund? ', confidence: 0.9, segments: [{ id: 'seg_1', text: 'x', start: 0 }] }); }) as typeof fetch;
  const post = (body: Uint8Array) => POST(new Request('http://x/api/recording', { method: 'POST', body: body as BodyInit }));
  try {
    assert.equal((await post(new Uint8Array([1, 2, 3, 4]))).status, 415); assert.equal((await post(new Uint8Array(4_000_001))).status, 413); assert.equal(sent.length, 0);
    assert.equal((await post(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0]))).status, 415); assert.equal(sent.length, 0); // a file that cannot be measured is not sent
    const r = await post(new Uint8Array(readFileSync('public/signs/ask-free-help.mp4'))), { job } = (await r.json()) as { job: string }; assert.equal(r.status, 202); assert.ok(!job.includes('slrtx'));
    assert.deepEqual(await (await GET(new Request(`http://x/api/recording?job=${job}`))).json(), { status: 'done', text: 'Where is my refund?', confidence: 0.9, segments: [{ id: 'seg_1', text: 'x' }] });
    assert.equal((await GET(new Request('http://x/api/recording?job=slrtx_1'))).status, 400);
  } finally { globalThis.fetch = real; }
});

test('a blank daily limit means the default, not zero', () => assert.deepEqual([undefined, '', ' ', 'abc', '-5', '0', '600'].map(dailySeconds), [2400, 2400, 2400, 2400, 2400, 0, 600]));
test('letters and forms are read by number, amounts and dates are not', () => {
  const same: [string, string[]][] = [['I got a CP 14 notice', ['CP14']], ['my W2 is wrong', ['W2']], ['a W-2 and a 1099-K', ['W2', '1099K']], ['money in my 401(k)', ['401K']], ['letter 5071C came', ['5071C']], ['Do I need Form 8962?', ['8962']], ['I made $50,000 in 2024', []], ['the 100th day, 50k, 1200 dollars', []], ['notice 2024 came at 1130pm', []]];
  for (const [q, want] of same) assert.deepEqual(codes(q), want, q);
});
test('a letter no video names gets its own IRS page, never a video about another letter', async () => {
  for (const [q, page] of [['I got a CP14 notice', 'cp14-notice'], ['I got a CP05 letter', 'cp05-notice'], ['What is a 1099-K?', 'form-1099-k'], ['I got letter 5071C', 'cp5071']] as const) { const a = await match(q); assert.equal(a.kind, 'none', q); assert.ok((a.written?.page ?? '').includes(page), q); }
  assert.match((await match('I got a CP2000 letter')).results[0]!.title, /CP2000/);
});
test('a question about something the IRS only wrote about gets that page, even when a video plays', async () => {
  for (const [q, page] of [['I sold my house, do I pay tax?', 'tc701'], ['how do i get an itin', 'tc857'], ['HOUSE SELL TAX HOW MUCH', 'tc701']] as const) assert.ok((await match(q)).written?.page.includes(page), q);
  assert.equal((await match('how do I deduct my hearing aids')).kind, 'none');
});
test('questions that have nothing to do with tax are refused', async () => { for (const q of ['How do I renew my passport?', 'How do I register to vote?', 'Someone hacked my Facebook', 'What is the best pizza place near me?']) assert.equal((await match(q)).kind, 'none', q); });
test('a recording says it is as long as its last frame, however long the recorder ran', () => {
  const id = (...x: number[]) => x, unknown = [0x01, 255, 255, 255, 255, 255, 255, 255], frame = (at: number) => [...id(0xa3), 0x85, 0x81, at >> 8, at & 255, 0x80, 0x00];
  const scale = [...id(0x2a, 0xd7, 0xb1), 0x83, 0x0f, 0x42, 0x40], info = [...id(0x15, 0x49, 0xa9, 0x66), 0x80 | scale.length, ...scale];
  const cluster = (at: number, ...frames: number[]) => [...id(0x1f, 0x43, 0xb6, 0x75), ...unknown, ...id(0xe7), 0x82, at >> 8, at & 255, ...frames.flatMap(frame)];
  const file = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, ...unknown, ...info, ...cluster(0, 0, 500, 990), ...cluster(1000, 0, 700)]);
  const out = withDuration(file, 9_999), d = out.findIndex((x, i) => x === 0x44 && out[i + 1] === 0x89);
  assert.equal(new DataView(out.buffer).getFloat64(d + 3), 1733); // 1000 + 700, and one frame
});
test('a letter with no number gets the question which letter, never a guess', async () => {
  for (const q of ['I got a letter from the IRS. What do I do?', 'LETTER IRS SEND ME WHY', 'Iris letter came', 'I got a letter that says I owe money', 'I got a letter from the IRS that I owe taxes. What do I do?', 'LETTER FROM IRS SAY OWE MONEY']) { const a = await match(q); assert.equal(a.which, 'letter', q); assert.equal(a.kind, 'none', q); assert.ok(a.results.length && a.written, q); }
  for (const q of ['I got a CP2000 letter', 'I got a letter that I owe and I cannot pay', 'I got a letter from the IRS. Is it real?']) assert.equal((await match(q)).which, undefined, q);
});
test('fixing a return that was sent plays the video about that, not tips to avoid errors', async () => { for (const q of ['I made a mistake on my taxes. How do I fix it?', 'WRONG TAX FIX HOW', 'How do I change my tax return after I sent it?']) assert.equal((await match(q)).results[0]!.title, 'Amending a return', q); });
test('asking for an interpreter does not play training for interpreters', async () => assert.equal((await match('Can the IRS give me an ASL interpreter?')).results[0]!.title, 'IRS tax help for people with disabilities'));
test('an ordinary word is not offered as a misspelling, and a long number does not hide the question', async () => { assert.equal((await match('Do I pay tax on money my mother gave me?')).maybe, undefined); const a = await match('My SSN is 123-45-6789 where is my refund'); assert.equal(a.kind, 'found'); assert.match(a.results[0]!.title, /refund/i); });
test('the video on calling the IRS by relay, offered when no video answers, is in the library and says the number is still right', () => { const v = (JSON.parse(readFileSync('data/videos.json', 'utf8')) as { id: string; seconds: number; caution?: string }[]).find((x) => x.id === 'CFoRU7NH-o0'); assert.ok(v && v.seconds > 27); assert.match(v.caution ?? '', /both phone numbers are still right/); });
test('a note about what changed always says where the IRS says so', () => { for (const x of JSON.parse(readFileSync('data/videos.json', 'utf8')) as { title: string; caution?: string; now?: string }[]) if (x.now) { assert.ok(x.caution, x.title); assert.match(x.now, /^https:\/\/www\.irs\.gov\//, x.title); } });
test('the IRS page next to a video is about the question, not only the closest one on a list', async () => {
  for (const q of ['where my refund', 'REFUND WHERE', 'I cant pay the IRS all at once', 'Someone stole my social security number']) { const a = await match(q); assert.equal(a.kind, 'found', q); assert.equal(a.written, null, `${q}: ${a.written?.text}`); }
  assert.match((await match('My tax preparer stole my refund')).written?.page ?? '', /preparer-misconduct/);
});
test('when only a written page is about the question, that page is linked and no video plays', async () => {
  for (const [q, page] of [['How much is the child tax credit?', /child-tax-credit/], ['How do I report cryptocurrency?', /digital-assets/], ['No tax on overtime', /working-families/]] as const) { const a = await match(q); assert.equal(a.kind, 'none', q); assert.match(a.written?.page ?? '', page); }
  const top = v('a', 0.9); assert.equal(decide('q', [top, v('b', 0.85), v('c', 0.8)], { ...near, unsigned: () => true }).kind, 'none');
});
test('a missing apostrophe changes nothing', async () => { for (const q of ['i dont get my w2 form', 'i dont have w2 form']) { const a = await match(q); assert.equal(a.kind, 'found', q); assert.equal(a.results[0]!.title, 'Missing W-2'); } });
test('a message from a stranger about a refund plays the scam warning, not a video about refunds', async () => {
  for (const q of ['I got a text message saying I have a refund waiting', 'I got an email that my refund is ready', 'IRS email me refund', 'EMAIL IRS REFUND CLICK?']) { const a = await match(q); assert.equal(a.kind, 'found', q); assert.ok(['YUgzqbRqbwA', 'abj5oDhyRUU'].includes(a.results[0]!.id), `${q}: ${a.results[0]!.title}`); }
  for (const q of ['How do I get my refund status by email?', 'Can I email my tax return to the IRS?', 'My tax software shows an error message', 'I got a letter from the IRS about my refund']) assert.equal(fakeMessage(q), false, q);
});
test('state taxes are not for the IRS, but deducting them is', async () => {
  const a = await match('How do I pay California state taxes?'); assert.equal(a.kind, 'none'); assert.match(a.written?.page ?? '', /state-government-websites/);
  for (const q of ['Can I deduct state income tax?', 'I live in Texas. Where is my tax refund?', 'I moved to a different state. How do I file?']) assert.equal(stateTax(q), false, q);
});
test('a correctly spelled word is never offered as another word', async () => { for (const q of ['Can I deduct my dental bills?', 'I have credit card debt that was forgiven. Is it taxed?', 'Can I deduct my truck?', 'I got fired. Do I still owe taxes?']) { const a = await match(q); assert.equal(a.maybe, undefined, `${q}: ${a.maybe}`); } });
test('hearing aids, interpreters and SSI get the IRS page about them', async () => {
  assert.match((await match('Are hearing aids tax deductible?')).written?.page ?? '', /p502/); assert.match((await match('Is my SSI taxable?')).written?.page ?? '', /p907/);
  const a = await match('Can I deduct an interpreter I paid for?'); assert.ok(a.kind === 'none' || !a.results[0]!.forInterpreters); assert.equal((await match('I interpret for deaf clients. How should I sign dependent?')).results[0]!.forInterpreters, true);
});
test('a letter question written down sign by sign still asks which letter', async () => assert.equal((await match('LETTER IRS GIVE-ME, MEAN WHAT?')).which, 'letter'));
test('a mistyped question that plays a video is still offered the right spelling when that leads to an IRS page', async () => assert.equal((await match('can I deduct my studnet loan intrest')).maybe, 'can I deduct my student loan interest'));


test('someone still signing when the time is up is asked for the final sentence, not told nothing was seen', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say(delta('Where is my')); c.tick(READ_MS); assert.deepEqual(c.sent, ['slr.stop']);
  c.say(final('Where is my refund?')); assert.equal((await c.live.result).text, 'Where is my refund?'); c.restore();
});
test('words already on screen are kept when no final sentence comes', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say(final('I moved.')); c.say(delta('Where do I file?')); c.say(act('idle')); c.tick(8000);
  const r = await c.live.result; assert.equal(r.text, 'I moved. Where do I file?'); c.restore();
});
test('a stop report before any signing changes nothing, and nothing seen is still said plainly', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('idle')); assert.deepEqual(c.seen, []); c.say(act('signing')); c.say(act('idle')); assert.deepEqual(c.seen, [true, false]);
  c.say(final('')); c.tick(1100); await assert.rejects(c.live.result, { reason: 'nothing_seen' }); c.restore();
});
test('a caption credit the reader makes up is never shown as something the person signed', () => {
  assert.equal(signed('Captioned by aslcaptions.com'), ''); assert.equal(signed(' Can I get captions for my IRS call? '), 'Can I get captions for my IRS call?'); assert.equal(signed(undefined), '');
});

test('a caption credit goes and the question next to it stays', () => {
  assert.equal(signed('Can I get free help with my taxes? Captioned by aslcaptions.com'), 'Can I get free help with my taxes?'); assert.equal(signed('Can I get free help Captioned by aslcaptions.com'), 'Can I get free help'); assert.equal(signed('Are IRS videos captioned by a person?'), 'Are IRS videos captioned by a person?');
});
test('a made-up line before anyone has signed does not end the session', async (t) => {
  const c = await call(t); let over = false; void c.live.result.then(() => { over = true; }, () => { over = true; });
  c.say({ type: 'session.admitted' }); c.say(delta("I'm a Vice President.")); c.say(final('Captioned by aslcaptions.com')); c.tick(9000); await Promise.resolve(); await Promise.resolve(); assert.equal(over, false);
  c.say(act('signing')); c.say(act('idle')); c.say(final('Where is my refund?')); c.tick(1100); const r = await c.live.result; assert.equal(r.text, 'Where is my refund?'); assert.equal(r.note, undefined); c.restore();
});
test('words without a final sentence say so, and never carry a sentence id for a correction', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say({ ...final('I moved.'), segments: [{ id: 's1', text: 'I moved.' }] }); c.say(delta('Where do I file?')); c.say(act('idle')); c.tick(8000);
  const r = await c.live.result; assert.equal(r.note, 'unfinished'); assert.deepEqual(r.segments, []); c.restore();
});
test('a late preview of a finished sentence is not added again and does not delay the answer', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say(act('idle')); c.say({ ...final('Can I get free help?'), item_id: 'i1' }); c.say({ ...delta('Can I get free help?'), item_id: 'i1' }); c.tick(1100);
  const r = await c.live.result; assert.equal(r.text, 'Can I get free help?'); assert.equal(r.note, undefined); c.restore();
});
test('when the time is up the page stops saying it is reading, and the answer says the end may be missing', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say(delta('Where is my')); c.tick(READ_MS); assert.deepEqual(c.seen, [true, false]); c.say(final('Where is my refund?')); assert.equal((await c.live.result).note, 'cut'); c.restore();
});
test('selling online, or writing to the IRS, is not a message from a stranger', () => {
  for (const q of ['I sell things on Facebook. Do I pay taxes?', 'Can Deaf people text the IRS?', 'What is the IRS email?', 'I sell on Instagram and got a 1099-K, how do I pay tax?', 'How do I text the IRS?']) assert.equal(fakeMessage(q), false, q);
  for (const q of ['Message on Facebook says IRS owes me money', 'someone texted me about my taxes', 'IRS TEXT REFUND', 'Will the IRS email me?', 'What is this text from the IRS?']) assert.equal(fakeMessage(q), true, q);
});
test('a misspelled "email" in a scam message is offered back, even when a refund video fits better', async () => { for (const [q, fixed] of [['I got an emial that my refund is ready', /email/], ['got a mesage that my refund is ready', /message/]] as const) assert.match((await match(q)).maybe ?? '', fixed, q); });
test('a state refund that counts as income, or that the IRS takes, gets the IRS page about that', async () => {
  for (const [q, page] of [['Is my state tax refund taxable?', /irs\.gov\/faqs/], ['I got a 1099-G for my state tax refund. Do I include it as income?', /irs\.gov\/faqs/], ['Can the IRS take my state refund?', /reduced-refund/], ['Where is my state refund?', /state-government/]] as const) { const a = await match(q); assert.equal(a.kind, 'none', q); assert.match(a.written?.page ?? '', page, q); }
  assert.equal(stateTax('Are state taxes itemized?'), false);
});
test('signing a tax return is not a question about interpreting', async () => { for (const q of ['How do I sign my tax return?', 'How do I sign up for a payment plan?', 'How do I sign a joint return?']) assert.ok(!(await match(q)).results.some((r) => r.forInterpreters), q); assert.ok((await match('How do you sign dependent in ASL?')).results[0]!.forInterpreters); });
test('a sentence Sign-Speak is not sure of is left out next to a sure one, and the page can say so', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say({ ...final('I never got my W-2. What do I do?'), segments: [{ id: 's1', text: '' }] }); c.say({ ...final('Pair Remote'), confidence: 0.43, segments: [{ id: 's2', text: '' }] }); c.say(act('idle')); c.say(final('')); c.tick(1100);
  const r = await c.live.result; assert.equal(r.text, 'I never got my W-2. What do I do?'); assert.equal(r.left, 'Pair Remote'); assert.equal(r.confidence, 0.9); assert.deepEqual(r.segments.map((s) => s.id), ['s1']); c.restore();
});
test('a single doubtful sentence stays, for the person to check', async (t) => {
  const c = await call(t); c.say({ type: 'session.admitted' }); c.say(act('signing')); c.say(act('idle')); c.say({ ...final('Pair Remote'), confidence: 0.43 }); c.tick(1100); const r = await c.live.result; assert.equal(r.text, 'Pair Remote'); assert.equal(r.left, undefined); c.restore();
});
test('a dark room is told apart from dark clothes in a lit one', () => {
  const frame = (dim: number, bright: number, share: number) => Array.from({ length: 768 }, (_, i) => { const x = i < 768 * share ? bright : dim; return [x, x, x, 255]; }).flat();
  assert.equal(looksDark(frame(22, 60, 0.3)), true); assert.equal(looksDark(frame(25, 130, 0.06)), false); assert.equal(looksDark(frame(180, 220, 0.2)), false); assert.equal(looksDark([]), false);
});
test('everyday ways to ask about paying in parts lead to the payment plan video', async () => {
  for (const q of ['How do I pay my taxes in installments?', 'Can I break up what I owe into smaller payments?', 'TAX OWE, PAY PIECE PIECE CAN?']) assert.equal((await match(q)).results[0]?.id, 'AI-8QWh5WfM', q);
  assert.equal((await match("I can't pay my taxes all at once. What can I do?")).results[0]?.id, 'f1Uh4vgHTno');
});
test('crypto has no signed video, so the IRS page about digital assets comes up', async () => { const a = await match('CRYPTO MONEY, IRS TELL MUST?'); assert.equal(a.kind, 'none'); assert.match(a.written!.page, /digital-asset/); });
test('a misspelled subject that the IRS only wrote about still gets the other spelling offered', async () => { for (const [typed, meant] of [['studnet loan intrest', 'student loan interest'], ['chld tax credt', 'child tax credit']]) assert.equal((await match(typed!)).maybe, meant); });
test('a question about a new address still plays the video about it', async () => assert.equal((await match('How do I notify the IRS my address has changed?', { known: false })).results[0]?.id, 'wOwlx__5HsM'));
test('the page quotes the IRS script word for word, at the moment where the video starts', async () => {
  const { quote } = await import('../lib/match.ts'), script = JSON.parse(readFileSync('data/library.json', 'utf8')) as { passages: { text: string }[] }, plain = (s: string) => s.replace(/\s+/g, '').toLowerCase(), all = plain(script.passages.map((p) => p.text).join(' '));
  const a = await match('I moved, how do I change my address?'), r = await quote(a.text, a.results[0]!); assert.match(r.says!, /if you move|change of address form/); assert.ok(r.start);
  for (const [, , s] of JSON.parse(readFileSync('data/sentences.json', 'utf8')) as [string, number, string][]) assert.ok(all.includes(plain(s)), s);
  assert.equal((await quote(a.text, { ...r, start: null, says: undefined })).says, undefined);
});
