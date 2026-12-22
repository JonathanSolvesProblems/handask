import { loose, monthYear, tells } from '../src/tells.ts';
import { sharpFromTheStart } from '../src/live.ts';
import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import assert from 'node:assert/strict';
process.env.SIGNSPEAK_API_KEY = 'test-key';
const { tidy, decide } = await import('../lib/match.ts');
const { seal, open } = await import('../lib/ticket.ts');
const { tooMany } = await import('../lib/limits.ts');
const { unsaid, vocabulary } = await import('../lib/words.ts');
const v = (id: string, score: number, unsaid: string[] = []) => ({ id, title: id, signer: null, seconds: 60, page: '', reviewed: '', published: '', start: null, score, unsaid, missing: unsaid.length });

test('the fingerspelled IRS read as Iris is put right', () => {
  assert.equal(tidy('Iris sent me a letter. What should I do?'), 'The IRS sent me a letter. What should I do?');
  assert.equal(tidy('I owe the Iris money'), 'I owe the IRS money');
  assert.equal(tidy('  Where   is my refund? '), 'Where is my refund?');
});
test('a clear match is found, with the next two behind it', () => { const a = decide('q', [v('a', 0.93), v('b', 0.9), v('c', 0.8)]); assert.equal(a.kind, 'found'); assert.deepEqual(a.results.map((r) => r.id), ['a', 'b', 'c']); });
const same = (videos: string[] | null, score = 1) => ({ score, text: 'Can I deduct my moving expenses?', page: 'https://www.irs.gov/x', from: 'IRS tax assistant', videos });
test('a question the IRS answers only in writing is refused, however close a video looks, and keeps the link', () => { const a = decide('q', [v('a', 0.95), v('b', 0.9), v('c', 0.8)], same([])); assert.equal(a.kind, 'none'); assert.equal(a.written?.page, 'https://www.irs.gov/x'); });
test('a video known to answer the question comes first', () => assert.deepEqual(decide('q', [v('a', 0.8), v('b', 0.79), v('c', 0.78), v('d', 0.7)], same(['d'])).results.map((r) => r.id), ['d', 'a', 'b']));
test('unsaid names a word other videos use and this one does not', () => {
  const voc = vocabulary(['mortgage interest on your home loan', 'a student can claim an education credit', 'gambling winnings', 'late refunds']);
  assert.deepEqual(unsaid('Can I deduct student loan interest for my husband?', 0, voc), ['student']);
  assert.deepEqual(unsaid('Are students able to claim it?', 1, voc), []);
});
test('a written question that is only nearby does not overrule a good video, but stays as a link', () => { const a = decide('q', [v('a', 0.93), v('b', 0.9), v('c', 0.8)], same([], 0.918)); assert.equal(a.kind, 'found'); assert.ok(a.written); });
test('when the labelers disagreed, the search decides', () => assert.equal(decide('q', [v('a', 0.93), v('b', 0.9), v('c', 0.8)], same(null)).kind, 'found'));
test('a weak match for a real question is refused, and the nearest topics are kept', () => {
  const weak = (id: string, score: number) => ({ ...v(id, score), missing: 2 });
  const a = decide('How do I get a new passport before my trip in June', [weak('a', 0.846), weak('b', 0.843), weak('c', 0.836)]);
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

test('a missing word is shown on a video only when another one uses it, spelled as the person wrote it', () => {
  const t = tells([{ id: 'a', unsaid: ['job'] }, { id: 'b', unsaid: ['w-2', 'job'] }], 'I never got my W-2 from my old job.');
  assert.deepEqual(t.get('a'), []); assert.deepEqual(t.get('b'), ['W-2']);
});
test('an amount is about the person, not the topic', () => assert.deepEqual(unsaid('My grandma gave me $10,000', 0, vocabulary(['gift tax', 'a fee of 10,000 or 000'])), []));
test('an expired video is never an answer', async () => { const { rank } = await import('../lib/match.ts'); assert.ok(!(await rank('Do I qualify for the child tax credit?')).some((r) => r.id === 'gbd0gNTpExk')); });
test('the topic filter finds W-2 as w2', () => assert.ok(loose('Missing W-2').includes(loose('w2'))));
test('publish dates read as people write them', () => { assert.equal(monthYear('2017-02-14'), 'February 2017'); assert.equal(monthYear('unknown'), 'unknown'); });
test('a call asks for a sharp picture on every video codec and leaves the audio alone', () => {
  const out = sharpFromTheStart(['m=audio 9 X 111', 'a=rtpmap:111 opus/48000/2', 'm=video 9 X 96 102', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=rtpmap:102 H264/90000', 'a=fmtp:102 packetization-mode=1', ''].join('\r\n'));
  assert.match(out, /a=fmtp:96 x-google-start-bitrate=2000/); assert.match(out, /a=fmtp:102 packetization-mode=1;x-google-start-bitrate=2000/); assert.doesNotMatch(out, /fmtp:(97|111)/);
});
test('no question on the "not signed yet" list plays a video', async () => {
  const { match } = await import('../lib/match.ts'), list = JSON.parse(readFileSync('data/gap.json', 'utf8')).questions as { text: string }[], shown: string[] = [];
  for (const q of list) if ((await match(q.text)).kind !== 'none') shown.push(q.text);
  assert.deepEqual(shown, []);
});
