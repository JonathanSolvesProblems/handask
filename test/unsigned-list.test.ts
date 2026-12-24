// Apart from the other tests because it asks 140 questions. Node runs the two files at the same time.
import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import assert from 'node:assert/strict';
import { match } from '../lib/match.ts';
test('no question on the "not signed yet" list plays a video', async () => {
  const list = JSON.parse(readFileSync('data/gap.json', 'utf8')).questions as { text: string }[], shown: string[] = [];
  for (const q of list) if ((await match(q.text)).kind !== 'none') shown.push(q.text);
  assert.deepEqual(shown, []);
});
