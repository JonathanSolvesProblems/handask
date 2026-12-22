import { test } from 'node:test'; import assert from 'node:assert/strict';
process.env.SIGNSPEAK_API_KEY = 'test-key';
const { tidy, decide, PLAY_SCORE, NONE_SCORE } = await import('../lib/match.ts');
const { seal, open } = await import('../lib/ticket.ts');
const { tooMany } = await import('../lib/limits.ts');
const { unsaid, vocabulary } = await import('../lib/words.ts');
const v = (id: string, score: number, unsaid: string[] = []) => ({ id, title: id, signer: null, seconds: 60, page: '', reviewed: '', start: null, score, unsaid });

test('the fingerspelled IRS read as Iris is put right', () => {
  assert.equal(tidy('Iris sent me a letter. What should I do?'), 'The IRS sent me a letter. What should I do?');
  assert.equal(tidy('I owe the Iris money'), 'I owe the IRS money');
  assert.equal(tidy('  Where   is my refund? '), 'Where is my refund?');
});
test('one clear match plays', () => { const a = decide('q', [v('a', 0.93), v('b', 0.9), v('c', 0.8)]); assert.equal(a.kind, 'play'); assert.deepEqual(a.results.map((r) => r.id), ['a', 'b']); });
test('two close matches become a choice, never a guess', () => assert.equal(decide('q', [v('a', 0.93), v('b', 0.929), v('c', 0.8)]).kind, 'choose'));
test('a clear match that never uses a word from the question is offered, not played', () => assert.equal(decide('q', [v('a', 0.95, ['student']), v('b', 0.8), v('c', 0.8)]).kind, 'choose'));
test('unsaid names a word other videos use and this one does not', () => {
  const voc = vocabulary(['mortgage interest on your home loan', 'a student can claim an education credit', 'gambling winnings', 'late refunds']);
  assert.deepEqual(unsaid('Can I deduct student loan interest for my husband?', 0, voc), ['student']);
  assert.deepEqual(unsaid('Are students able to claim it?', 1, voc), []);
});
test('a middling match becomes a choice', () => assert.equal(decide('q', [v('a', (PLAY_SCORE + NONE_SCORE) / 2), v('b', 0.8), v('c', 0.8)]).kind, 'choose'));
test('a weak match is refused', () => { const a = decide('q', [v('a', NONE_SCORE - 0.001), v('b', 0.845), v('c', 0.7)]); assert.equal(a.kind, 'none'); assert.deepEqual(a.results.map((r) => r.id), ['a', 'b']); });
test('a ticket opens once sealed, and not when expired or changed', () => {
  const t = seal('s8k_cs_x'); assert.equal(open(t), 's8k_cs_x'); assert.ok(!t.includes('s8k'));
  assert.equal(open(seal('x', -1)), null); assert.equal(open(t.slice(0, -4) + 'AAAA'), null); assert.equal(open(''), null);
});
test('one address cannot open calls back to back', () => {
  const r = new Request('http://x', { headers: { 'x-real-ip': '1.2.3.4' } }), o = new Request('http://x', { headers: { 'x-real-ip': '5.6.7.8' } });
  assert.deepEqual([1, 2, 3].map(() => tooMany(r, 't', 2, 1000)), [false, false, true]); assert.equal(tooMany(o, 't', 2, 1000), false);
});
