// Read the questions people added, then list the ones that are safe to show.
// node --env-file=.env scripts/review-asks.mjs             show what is waiting
// node --env-file=.env scripts/review-asks.mjs ok <n> ...  move those into data/asks.json and delete them from the queue
import fs from 'node:fs'; import { del, get, list } from '@vercel/blob';
const { blobs } = await list({ prefix: 'asks/' }), items = [];
for (const b of blobs) { const r = await get(b.pathname, { access: 'private' }); items.push({ ...JSON.parse(await new Response(r.stream).text()), path: b.pathname }); }
const [cmd, ...n] = process.argv.slice(2);
if (cmd !== 'ok') items.forEach((x, i) => console.log(i, x.day, x.text));
else { const P = 'data/asks.json', all = JSON.parse(fs.readFileSync(P, 'utf8')); for (const i of n.map(Number)) if (items[i]) { all.unshift({ text: items[i].text, day: items[i].day }); await del(items[i].path); } fs.writeFileSync(P, JSON.stringify(all, null, 1)); console.log(all.length, 'on the list. Commit data/asks.json and deploy.'); }
