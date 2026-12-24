// Read the questions people added, then list the ones that are safe to show.
// node --env-file=.env scripts/review-asks.mjs             show what is waiting, each with its own id
// node --env-file=.env scripts/review-asks.mjs ok <id> ... move those into data/asks.json and delete them from the queue
// node --env-file=.env scripts/review-asks.mjs no <id> ... delete those without showing them
import fs from 'node:fs'; import { del, get, list } from '@vercel/blob';
const [cmd, ...ids] = process.argv.slice(2), { blobs } = await list({ prefix: 'asks/' }), items = [];
for (const b of blobs) { const r = await get(b.pathname, { access: 'private' }); items.push({ ...JSON.parse(await new Response(r.stream).text()), path: b.pathname, id: b.pathname.slice(5, 13) }); }
if (cmd !== 'ok' && cmd !== 'no') { items.forEach((x) => console.log(x.id, x.day, x.text)); process.exit(); }
const P = 'data/asks.json', all = JSON.parse(fs.readFileSync(P, 'utf8'));
for (const id of ids) { // by id, not by place in the list: a question that arrived since cannot take another one's place
  const found = items.filter((x) => x.id === id); if (found.length !== 1) { console.log(id, found.length ? 'fits more than one question, nothing done' : 'is not in the queue'); continue; }
  if (cmd === 'ok') { all.unshift({ text: found[0].text, day: found[0].day }); fs.writeFileSync(P, JSON.stringify(all, null, 1)); }
  await del(found[0].path); console.log(cmd === 'ok' ? 'SHOWN:' : 'deleted:', found[0].text);
}
if (cmd === 'ok') console.log(all.length, 'on the list. Commit data/asks.json and deploy.');
