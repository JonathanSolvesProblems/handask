// Checks anyone can run against the live site: node scripts/check-live.mjs "https://<address>"
// A private link works too, with everything after its question mark. The link sets a cookie, and the checks send that cookie back.
import fs from 'node:fs';
// A private preview sits behind a login. VERCEL_BYPASS holds the pass that lets this script in.
const link = new URL(process.argv[2] ?? 'http://localhost:5199'), base = link.origin, pass = process.env.VERCEL_BYPASS, real = globalThis.fetch, out = []; let bad = 0;
const cookie = link.search ? (await real(link, { redirect: 'manual' })).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') : '';
const extra = { ...(pass && { 'x-vercel-protection-bypass': pass }), ...(cookie && { cookie }) };
if (pass || cookie) globalThis.fetch = (u, o = {}) => real(u, new URL(u).origin === base ? { ...o, headers: { ...o.headers, ...extra } } : o);
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const check = async (name, f) => { const t = Date.now(); let ok = false, note = ''; try { const r = await f(); ok = r === true || r?.ok === true; note = r?.note ?? ''; } catch (e) { note = String(e.message ?? e); } if (!ok) bad++; out.push({ name, ok, note, ms: Date.now() - t }); console.log(ok ? 'ok  ' : 'FAIL', name, note, `${Date.now() - t} ms`); };
const ask = async (text) => { const r = await post('/api/ask', { text }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
await check('the page opens', async () => { const r = await fetch(base); return r.ok && (await r.text()).includes('Handask'); });
await check('a relay scam question brings up the relay scam video', async () => { const a = await ask('Someone called me on video relay and said I owe the IRS money.'); return { ok: a.kind !== 'none' && a.results.some((r) => r.id === 'LHYB-g-pTTc'), note: `${a.kind}: ${a.results[0]?.title}` }; });
await check('a missing W-2 question brings up the W-2 video', async () => { const a = await ask('I never got my W-2 from my old job. What do I do?'); return { ok: a.results[0]?.id === 'p2bQ1zNGo0A', note: a.kind }; });
await check('a question the IRS answers only in English is refused, with the IRS link', async () => { const a = await ask('Can I deduct my moving expenses?'); return { ok: a.kind === 'none' && /^https:\/\/www\.irs\.gov\//.test(a.written?.page ?? ''), note: a.written?.page }; });
await check('the expired 2021 video is never an answer', async () => { const a = await ask('Do I qualify for the child tax credit?'); return { ok: a.results.every((r) => r.id !== 'gbd0gNTpExk'), note: a.kind }; });
await check('a passport question is refused', async () => { const a = await ask('How do I renew my passport?'); return { ok: a.kind === 'none', note: a.kind }; });
await check('pizza is refused', async () => { const a = await ask('What is the best pizza place near me?'); return { ok: a.kind === 'none', note: a.kind }; });
await check('every video it offers is a real, playable YouTube video', async () => { const a = await ask('Where is my refund?'); const r = await Promise.all(a.results.map((v) => fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${v.id}`))); const j = await Promise.all(r.map((x) => x.json())); return { ok: j.every((x) => /irs/i.test(x.author_name)), note: j.map((x) => x.author_name).join(', ') }; });
await check('an empty question is turned away', async () => (await post('/api/ask', { text: ' ' })).status === 400);
await check('a made-up ticket cannot open a call', async () => (await post('/api/live', { ticket: 'AAAA', sdp: 'v=0' })).status === 400);
await check('the page never contains the secret key', async () => { const h = await (await fetch(base)).text(); const js = [...h.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|ts))"/g)].map((m) => m[1]); const all = h + (await Promise.all(js.map(async (u) => (await fetch(base + u)).text()))).join(''); return !/s8k_(?!cs_)|SIGNSPEAK_API_KEY/.test(all); });
await check('a recorded question is read by IRIS 5', async () => { const clip = await (await fetch(base + '/signs/ask-tax-form.mp4')).arrayBuffer(); const s = await fetch(base + '/api/recording', { method: 'POST', headers: { 'Content-Type': 'video/mp4' }, body: clip }), { job, error } = await s.json(); if (!job) throw new Error(error); let r = { status: 'reading' }; for (let i = 0; i < 3 && r.status === 'reading'; i++) r = await (await fetch(`${base}/api/recording?job=${job}`)).json(); return { ok: /tax form/i.test(r.text ?? ''), note: r.text }; });
await check('live reading says whether it is open', async () => { const r = await (await fetch(base + '/api/live')).json(); return { ok: typeof r.open === 'boolean', note: `open ${r.open}, ${r.secondsLeftToday} s left today` }; });
fs.writeFileSync('results/live_check.json', JSON.stringify({ base, date: new Date().toISOString(), passed: out.length - bad, of: out.length, checks: out }, null, 1));
console.log(`${out.length - bad} of ${out.length} passed`); process.exit(bad ? 1 : 0);
