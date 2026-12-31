import '@fontsource/andika/latin-400.css';
import '@fontsource/andika/latin-700.css';
import library from '../data/videos.json';
import samples from '../data/samples.json';
import gap from '../data/gap.json';
import pageAsl from '../data/page_asl.json';
import people from '../data/people.json';
import { canRecord, clipTrack, LiveError, readFile, READ_MS, readSigning, RECORD_MS, recordSigning, UNSURE, warm, type LiveCall, type LiveFailure, type Reading, type Segment } from './live.ts';
import { looksDark, loose, monthYear } from './wording.ts';

interface Found { says?: string; id: string; title: string; signer: string | null; seconds: number; start: number | null; page: string; published: string; caution?: string; now?: string; openCaptions?: boolean }
interface Written { text: string; page: string; from: string; how: 'same' | 'named' | 'nearest' }
interface Answer { kind: 'found' | 'none'; results: Found[]; written: Written | null; maybe?: string; which?: 'letter'; after?: Written }
/** video: the one that answers this sample, or null when none does. */
interface Sample { name: string; label: string; english: string; saved: string; savedOn: string; video: string | null; also?: string[] }
interface Asked { text: string; how: 'camera' | 'recording' | 'live clip' | 'sent clip' | 'saved clip' | 'typed'; savedOn?: string; why?: LiveFailure | 'misread'; misread?: string; confidence?: number | null; note?: Reading['note']; left?: string; segments: Segment[]; sample?: Sample; right?: boolean; checked?: boolean }
type State = 'idle' | 'connecting' | 'ready' | 'signing' | 'reading' | 'answer';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const room = $('ask'), prompt = $<HTMLVideoElement>('prompt'), self = $<HTMLVideoElement>('self');
const youUnder = $('you-under'), themFrame = $('them-frame'), themUnder = $('them-under'), badge = $('you-badge'), replay = $<HTMLButtonElement>('replay'), say = $('say');
const place = $('place'), shot = $<HTMLImageElement>('shot');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const videos = library as Found[], byId = new Map(videos.map((v) => [v.id, v]));
const FEATURED = 'LHYB-g-pTTc';

type Child = Node | string | null | false | undefined;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Record<string, unknown>> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v as EventListener); else if (k === 'class') n.className = String(v); else n.setAttribute(k, v === true ? '' : String(v)); }
  n.append(...kids.filter((k): k is Node | string => Boolean(k)));
  return n;
}
const button = (text: string, cls: string, onclick: (e?: Event) => void) => el('button', { type: 'button', class: cls, onclick }, text);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const still = (id: string, n = 'hq2') => `https://i.ytimg.com/vi/${id}/${n}.jpg`;

let picture = ''; // the visitor while signing, kept in this browser only
let run = 0; // every new question gets a number, so a late reply to an old one is ignored
let live: LiveCall | null = null, camera: MediaStream | null = null, stopClip: (() => void) | null = null, ticking: ReturnType<typeof setInterval> | undefined;

/* ---------- the room ---------- */
function floor(who: 'you' | 'them', state: State) {
  const moved = room.dataset.floor !== who; delete room.dataset.says; room.dataset.floor = who; room.dataset.state = state;
  // Turning the lights up is how you get attention in a Deaf home. Here it marks whose turn it is.
  if (moved && who === 'them' && !calm.matches) document.body.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.16)' }, { filter: 'brightness(1)' }], { duration: 650, easing: 'ease-in-out' });
}
function announce(t: string) { say.textContent = t; }
/** The IRS video stops when the page signs something. */
function pauseAnswer() { themFrame.querySelector('iframe')?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), YT); }
/** One person signs at a time, so the computer signer stops when a video plays. */
function hush() { prompt.pause(); replay.hidden = true; }

/** Who signs a clip, when it is a real person. Those are listed in data/people.json, and every other clip is the computer signer. */
const person = (clip: string) => (people as Record<string, string>)[clip.split('/').pop()!.replace('.mp4', '')];
/** Who stands on the left: nobody yet (your own place, with the button that opens the camera), the computer signer, you on camera, or the last picture of you. */
function left(who: 'place' | 'signer' | 'camera' | 'picture') {
  if (who !== 'signer') prompt.pause(); prompt.hidden = who !== 'signer'; prompt.classList.toggle('real', Boolean(person(prompt.src))); self.hidden = who !== 'camera'; shot.hidden = who !== 'picture'; place.hidden = who !== 'place'; place.classList.remove('spare'); $('open').hidden = false; place.querySelector('p')!.textContent = 'Sign your question here';
  replay.hidden = true; badge.textContent = who === 'signer' ? (person(prompt.src) ?? 'Computer signer') : who === 'place' ? '' : 'You'; if (who !== 'camera') cue('');
}
// These clips stop in the middle of a sign, and a sign held still beside the answer can be misread. So a moment later they rest on a calmer picture, given here in seconds.
const REST: Record<string, number> = { 'ask-uber': 0, 'ask-cannot-pay': 0, 'ask-relay-call': 3.07 }, restOf = (clip: string) => REST[clip.split('/').pop()!.replace('.mp4', '')];
prompt.addEventListener('ended', () => { const clip = prompt.src, at = restOf(clip); if (at !== undefined) setTimeout(() => { if (prompt.ended && prompt.src === clip) prompt.currentTime = at; }, 1700); });
/** People watch their own hands while they sign, not the text below. So the picture itself says when to wait, when to sign and how to stop. */
function cue(text: string) { $('cue').textContent = text; }

function showClip(name: string) {
  quietAsl(); prompt.src = `/signs/${name}.mp4`; left('signer'); prompt.currentTime = 0; prompt.onended = () => { replay.hidden = false; };
  if (calm.matches) { replay.textContent = 'Play the signing'; replay.hidden = false; } else { replay.textContent = 'Sign that again'; void prompt.play().catch((e: unknown) => { if ((e as DOMException).name !== 'NotAllowedError') return; replay.textContent = 'Play the signing'; replay.hidden = false; }); } // pausing also rejects play(), and that is not a refusal
}
/** The page's own text in ASL: a short version, with the English of each sentence under it while it is signed. Only one of these plays at a time, and none while an answer does. */
type Section = keyof typeof pageAsl;
const signing = new Set<HTMLVideoElement>();
function quietAsl() { signing.forEach((v) => v.pause()); }
function aslPanel(name: Section, auto = true) {
  const lines = pageAsl[name], all = name !== 'notice', rows = lines.map((l) => el('li', {}, l.english)), line = all ? el('ol', { class: 'lines' }, ...rows) : el('p', { class: 'line' }, lines[0]!.english), v = el('video', { src: `/signs/page-${name}.mp4`, playsinline: true, muted: true, preload: 'auto', 'aria-label': 'This text in ASL, by a computer signer' });
  v.muted = true; signing.add(v); // the attribute alone does not mute a video made by a script, and then it may not start
  const alone = () => { const was = !prompt.hidden; quietAsl(); pauseAnswer(); hush(); replay.hidden = !was; }; // a clip that was cut off keeps its button to sign it again
  const go = button('Play', 'quiet', () => { if (!v.paused) return v.pause(); alone(); if (v.ended) v.currentTime = 0; void v.play().catch(() => undefined); });
  const label = () => { if (!v.error) go.textContent = v.ended ? 'Play again' : v.paused ? 'Play' : 'Pause'; }; v.onplay = v.onpause = v.onended = label;
  v.ontimeupdate = () => { const at = lines.findLastIndex((l) => v.currentTime >= l.at - 0.05); if (all) rows.forEach((r, i) => r.classList.toggle('now', i === at)); else line.textContent = lines[at]!.english; };
  v.onerror = () => { v.hidden = true; go.textContent = 'The signing did not load'; go.onclick = null; if (!all) line.textContent = 'The English is below.'; };
  if (auto && !calm.matches) { alone(); void v.play().catch(() => undefined); }
  return el('div', { class: 'asl' }, v, el('div', {}, line, el('div', { class: 'row' }, go)));
}
const aslButton = (name: Section) => { const box = el('div', { class: 'asl-box' }, button('See this in ASL', 'quiet', () => { if (['connecting', 'ready', 'signing', 'reading'].includes(room.dataset.state!)) idle(); /* a question on its way is stopped cleanly, not left hanging */ const p = aslPanel(name); box.replaceChildren(p); p.querySelector('button')!.focus({ preventScroll: true }); requestAnimationFrame(() => p.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' })); })); return box; };
/** How it works, signed large in the place where the visitor will stand. The camera button moves under it. */
function howItWorks() {
  stopAll(); showClip('page-how'); const rows = pageAsl.how.map((l) => el('li', {}, l.english));
  prompt.ontimeupdate = () => { if (!prompt.src.includes('page-how')) return; const at = pageAsl.how.findLastIndex((l) => prompt.currentTime >= l.at - 0.05); rows.forEach((r, i) => r.classList.toggle('now', i === at)); };
  youUnder.replaceChildren(el('ol', { class: 'lines' }, ...rows), el('div', { class: 'row' }, button('Open my camera', 'go', openConsent), button('Type it instead', 'quiet', () => typing()))); keep(); $('you-frame').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' });
}
for (const box of document.querySelectorAll<HTMLElement>('[data-asl]')) box.replaceWith(aslButton(box.dataset.asl as Section));
replay.onclick = () => { quietAsl(); pauseAnswer(); replay.hidden = true; prompt.currentTime = 0; void prompt.play(); };

function stopAll() {
  run++; clearInterval(ticking); live?.cancel(); live?.result.catch(() => undefined); live = null; stopClip?.(); stopClip = null;
  camera?.getTracks().forEach((t) => t.stop()); camera = null; self.srcObject = null; picture = ''; $('dark').hidden = true;
}
const WAIT = 'The answer will play here.';
/** What the empty answer side says while something is being worked on. The dots move while the room is reading or searching. */
function waiting(text: string) { const p = themFrame.querySelector('.wait p'); if (p) p.textContent = text; }
/** A new question: the old answer stops, so two people never sign at once, and the person asking is in view. */
function fresh() {
  stopAll(); quietAsl(); floor('you', 'connecting'); if (!prompt.hidden) left('place'); themFrame.replaceChildren(el('div', { class: 'gap wait' }, el('p', {}, WAIT), el('span', { class: 'dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')))); themUnder.replaceChildren();
  requestAnimationFrame(() => $('you-frame').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' })); // on a phone the two sides swap places first
}

/** When the button that had the keyboard is gone, the keyboard goes to the next one, not back to the top of the page. */
function keep(sel = 'button') { if (document.activeElement === document.body || !document.activeElement?.isConnected) youUnder.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true }); } // scrolling to the button would push the signer's head off a laptop screen

function idle(pressed?: Event) {
  stopAll(); floor('you', 'idle'); announce(''); left('place');
  youUnder.replaceChildren(el('div', { class: 'row' }, button('Type it instead', 'quiet', () => typing()), button('How it works, in ASL', 'quiet', howItWorks)));
  poster(byId.get(FEATURED)!); if (pressed) $('open').focus({ preventScroll: true });
}

/* ---------- the answer side ---------- */
const signerLine = (v: Found) => (v.signer ? `${v.signer}, at the IRS` : 'Signed for the IRS');

function poster(v: Found) {
  themFrame.replaceChildren(el('button', { type: 'button', class: 'still', onclick: () => { stopAll(); floor('them', 'answer'); play(v, 0); themUnder.replaceChildren(facts(v, null)); hush(); announce(`${v.title}. Signed video playing.`); land(); }, 'aria-label': `Play ${v.title}` }, el('img', { src: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, alt: '', width: 480, height: 360 }), el('span', { class: 'play', 'aria-hidden': 'true' })));
  themUnder.replaceChildren(el('p', { class: 'title' }, v.title), el('p', { class: 'note' }, `${signerLine(v)}. One of ${videos.length} signed videos in the library.`));
}

/** Older IRS videos have captions in the picture. YouTube turns its own on for muted videos, right on top of them, and only the player can take them off again. */
const YT = 'https://www.youtube-nocookie.com';
addEventListener('message', (e) => {
  const f = themFrame.querySelector('iframe'); if (!f || e.origin !== YT || e.source !== f.contentWindow) return;
  let m: { event?: string; info?: { playerState?: number } | null }; try { m = JSON.parse(String(e.data)); } catch { return; }
  const state = m.info?.playerState; if (state !== undefined) { f.dataset.heard = '1'; watch(state === 3 || state === -1); }
  if (!f.hasAttribute('data-open-captions') || (m.event !== 'onReady' && state !== 1)) return;
  for (const name of ['captions', 'cc']) f.contentWindow!.postMessage(JSON.stringify({ event: 'command', func: 'unloadModule', args: [name] }), YT);
  if (state === 1) setTimeout(() => f.removeAttribute('data-open-captions'), 1500); // after that, the viewer's own caption button is left alone
});

/** YouTube gives some strict browsers only the first minute of a video, and the rest stays black. When the picture has not moved for 7 seconds, say so, offer to load it again, and link to the same moment on YouTube. */
let stuck = 0, elsewhere = '', again = () => {};
function watch(waiting: boolean) {
  if (!waiting) { clearTimeout(stuck); stuck = 0; document.getElementById('stuck')?.remove(); return; }
  stuck ||= window.setTimeout(() => {
    if (!themFrame.querySelector('iframe') || document.getElementById('stuck')) return;
    themUnder.prepend(el('p', { class: 'caution', id: 'stuck', role: 'status' }, 'The video is not playing here. ', el('a', { href: elsewhere, target: '_blank', rel: 'noopener' }, 'Watch it on YouTube'), ' ', button('Try again', 'quiet', () => { again(); land(); })));
  }, 7000);
}

function play(v: Found, start: number) {
  quietAsl();
  const from = Math.max(0, Math.floor(start)), q = new URLSearchParams({ start: String(from), autoplay: calm.matches ? '0' : '1', mute: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin: location.origin, ...(v.openCaptions ? {} : { cc_load_policy: '1' }) });
  const f = el('iframe', { 'data-open-captions': Boolean(v.openCaptions), src: `${YT}/embed/${v.id}?${q}`, title: `${v.title}, IRS video in ASL`, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' });
  watch(false); again = () => play(v, start); elsewhere = `https://www.youtube.com/watch?v=${v.id}${from ? `&t=${from}s` : ''}`; themFrame.replaceChildren(f); watch(true);
  f.onload = () => { const hello = () => { if (f.isConnected && (f.hasAttribute('data-open-captions') || !f.dataset.heard)) { f.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), YT); setTimeout(hello, 400); } }; hello(); };
}

const cautionOf = (v: Found) => (v.caution ? el('p', { class: 'caution' }, v.caution, v.now ? ' ' : null, v.now ? el('a', { href: v.now, target: '_blank', rel: 'noopener' }, 'What the IRS says now') : null) : null);
function facts(v: Found, start: number | null, caution = cautionOf(v)): HTMLElement {
  return el('div', { class: 'facts' },
    el('p', { class: 'title', tabindex: '-1' }, v.title),
    v.says ? el('p', { class: 'says' }, `This part says: “${v.says}”`) : null, // why this video, when its title does not say
    el('p', { class: 'note' }, `${signerLine(v)}, ${monthYear(v.published)}. Rules may have changed since. ${start ? `Starts at ${clock(start)} of ${clock(v.seconds)}` : `Starts at the beginning, ${clock(v.seconds)} long`}. `, el('a', { href: v.page, target: '_blank', rel: 'noopener' }, 'Read it on IRS.gov')),
    caution,
    start ? button('Play from the beginning', 'quiet', () => { play(v, 0); }) : null);
}

const card = (v: Found, onclick: () => void) => el('li', {}, el('button', { type: 'button', class: 'card', onclick }, el('span', { class: 'thumb' }, el('img', { src: still(v.id), alt: '', loading: 'lazy', width: 480, height: 360 })), el('span', { class: 'name' }, v.title), el('span', { class: 'len' }, clock(v.seconds))));
/** Takes the keyboard and the view to the answer, unless the person is typing somewhere else by now. */
function land() {
  if (!(document.activeElement instanceof HTMLInputElement && !room.contains(document.activeElement))) room.querySelector<HTMLElement>('.them [tabindex="-1"]')?.focus({ preventScroll: true });
  // On a phone, what Handask understood stands above the video, so a misread question is seen before the wrong video is watched.
  const above = youUnder.getBoundingClientRect().top < themFrame.getBoundingClientRect().top, to = above ? room : themFrame, r = to.getBoundingClientRect();
  if (r.top < 0 || r.top > innerHeight * (above ? 0.1 : 0.45)) to.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
}
const wrote = (w: Written) => el('a', { class: 'written', href: w.page, target: '_blank', rel: 'noopener' }, el('small', {}, `${w.from}, in writing`), el('span', {}, w.text));

/** Plays the closest video and asks. Reading three English titles to pick one is the work Handask is here to remove. */
function show(a: Answer, asked: Asked, at = 0) {
  const v = a.results[at]; if (a.kind === 'none' || !v) return none(asked, a);
  floor('them', 'answer'); hush(); play(v, v.start ?? 0); announce(`Video ${at + 1} of ${a.results.length}: ${v.title.replace(/[.?!]$/, '')}. Is this it?`);
  const others = a.results.filter((o) => o !== v), written = a.written ? el('div', { class: 'others' }, el('h3', {}, { same: 'A question like this, answered in English', named: 'The IRS page about it, in English', nearest: 'The closest IRS page, in English' }[a.written.how]), wrote(a.written)) : '';
  themUnder.replaceChildren(
    a.maybe ? el('p', { class: 'meant' }, 'Did you mean ', button(a.maybe, 'link', () => { const text = a.maybe!; fresh(); void answer({ text, how: 'typed', segments: [] }); }), '?') : '',
    cautionOf(v) ?? '', // what changed since the video comes before the question, where it is seen
    el('div', { class: 'ask-back' }, el('h2', { tabindex: '-1' }, at ? 'What about this one?' : 'Closest video. Is this it?'), el('div', { class: 'row' }, button('Yes', 'go', () => { themUnder.replaceChildren(facts(v, v.start), written); themUnder.querySelector<HTMLElement>('.title')?.focus({ preventScroll: true }); }), at < a.results.length - 1 ? button('No, next video', 'quiet', () => show(a, asked, at + 1)) : null, button('None of these', 'quiet', () => none(asked, { ...a, written: a.written ?? a.after ?? null, maybe: undefined, results: [] }, true))), aslButton('match')),
    facts(v, v.start, null),
    a.written && a.written.how !== 'same' ? written : '', // a page about this very thing comes before two more guesses
    others.length ? el('div', { class: 'others' }, el('h3', {}, 'The other two'), el('ul', { class: 'cards' }, ...others.map((o) => card(o, () => show(a, asked, a.results.indexOf(o)))))) : '',
    a.written?.how === 'same' ? written : '');
  land();
}

/** An English page is the wall this person came here to get past. The IRS also has people: its offices bring an ASL interpreter, and one of its videos signs how to call by relay. Facts from the IRS manual 21.3.4.2.3.5.4 and irs.gov, in devpost/sources.md. */
function inPerson() {
  const how = byId.get('CFoRU7NH-o0')!;
  return el('div', { class: 'others person' }, el('h3', {}, 'Ask a person at the IRS, with an ASL interpreter'),
    el('p', {}, 'You can meet at an IRS office with an ASL interpreter. The IRS pays. To book, call ', el('b', {}, '844-545-5640'), ' by relay and ask for one, at least three weeks ahead. Ask if they can help with your question. For tax questions by phone, call ', el('b', {}, '800-829-1040'), '.'),
    el('div', { class: 'row' }, button('How to call by relay, in ASL', 'go', () => { hush(); const at = 27; play(how, at); themUnder.replaceChildren(facts(how, at), inPerson()); announce(`${how.title}. Signed video playing.`); land(); }),
      el('a', { class: 'link', href: 'https://www.irs.gov/help/contact-your-local-irs-office', target: '_blank', rel: 'noopener' }, 'Find an IRS office')), aslButton('person'));
}
/** Questions can only be added where there is storage for them. */
let listOpen = false;
function none(asked: Asked, a: Answer, tried = false) { // tried: videos were offered, and the person said none of them was it
  if (a.which === 'letter') return whichLetter(asked, a);
  if (!tried && !a.maybe && !asked.checked && asked.how !== 'typed' && asked.how !== 'saved clip' && !asRead(asked) && asked.sample?.video !== null) return rightWords(asked, a);
  const says = tried ? 'None of these videos answered you' : 'No signed video answers this'; floor('them', 'answer');
  const status = el('p', { class: 'note', role: 'status', tabindex: '-1' }), listed = a.written && gap.questions.some((q) => q.text === a.written!.text);
  const add = button('Add my question', 'go', () => {
    add.disabled = true;
    void fetch('/api/unanswered', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: asked.text }) })
      .then((r) => { if (!r.ok) throw new Error(); offer.replaceChildren(status); status.textContent = 'Thank you. It will be in the list below after a person has read it.'; status.focus(); })
      .catch(() => { add.disabled = false; status.textContent = 'That did not save. Please try again.'; });
  });
  const offer = el('div', { class: 'offer' }, el('p', {}, `${a.written || tried ? 'Want this one signed? Add your question' : 'Is this about US federal taxes? Then you can add it'} to a public list of questions that still need a signed answer. Only these English words are saved, and a person reads them first. Leave out names and numbers.`), add, status);
  if (a.maybe) { // "No video answers this" would be untrue for a misspelled word
    const other = a.maybe; themUnder.replaceChildren(); hush(); announce(`Did you mean: ${other}?`); // the signer says "I did not find a video", which is not known yet
    themFrame.replaceChildren(el('div', { class: 'gap' }, el('h2', { tabindex: '-1' }, 'Did you mean this?'), button(other, 'go', () => { fresh(); void answer({ text: other, how: 'typed', segments: [] }); }), el('p', { class: 'note' }, `Handask found no signed video for “${asked.text}”.`), a.written ? el('p', {}, 'If you did mean that, this is the closest page the IRS has, in English:') : '', a.written ? wrote(a.written) : ''));
    return land();
  }
  showClip('none'); room.dataset.says = 'none'; announce(`${says}.`);
  themFrame.replaceChildren(el('div', { class: 'gap' }, el('h2', { tabindex: '-1' }, says), el('p', { class: 'theirs' }, asked.text),
    a.written ? el('p', {}, { same: 'The IRS answers a question like this in English:', named: 'The IRS explains it in English:', nearest: 'This is the closest page the IRS has, in English:' }[a.written.how]) : el('p', {}, 'Handask only plays IRS videos about US federal taxes. It does not write an answer of its own.'), a.written ? wrote(a.written) : '',
    listed ? el('p', { class: 'note' }, 'It is on the list below of questions that still need a signed answer.') : listOpen && !asked.how.endsWith('clip') ? offer : '')); // a sample is nobody's own question
  themUnder.replaceChildren((a.written || tried) && !a.written?.page.includes('state-government') ? inPerson() : '', a.results.length ? el('div', { class: 'others' }, el('h3', {}, 'The nearest topics'), el('ul', { class: 'cards' }, ...a.results.map((o) => card(o, () => show({ ...a, kind: 'found' }, asked, a.results.indexOf(o)))))) : ''); land();
}

/** What a sample asks is known, so words that came back right need no check. A real person signs it a little differently from its English, so words that lead to its video count as right too. */
const asRead = ({ sample: s, text, right }: Asked) => right || Boolean(s && [s.english, s.saved].some((t) => loose(t) === loose(text)));
/** A misread question also finds nothing. Saying that no video exists would then be wrong, so the words are checked first. */
function rightWords(asked: Asked, a: Answer) {
  const mine = asked.how === 'camera' || asked.how === 'recording', title = mine ? 'Is this what you signed?' : 'Is this what the clip asks?', sample = asked.sample;
  floor('them', 'answer'); if (mine) showClip('understand'); else hush(); announce(`${title} ${asked.text}`);
  themFrame.replaceChildren(el('div', { class: 'gap' }, el('h2', { tabindex: '-1' }, title), el('p', { class: 'theirs' }, asked.text),
    el('div', { class: 'row' }, button('Yes', 'go', () => none({ ...asked, checked: true }, a)), button(mine ? 'No, sign it again' : 'No, read it again', 'quiet', () => { if (mine || !sample) void openCamera(); else void playSample(sample); })),
    el('p', { class: 'note' }, 'Handask found no signed video for these words. If they are wrong, there may still be one.')));
  themUnder.replaceChildren(); land();
}

/** "I got a letter" does not say which one. The number on it does, and Handask knows 440 letters and forms by number. */
function whichLetter(asked: Asked, a: Answer) {
  floor('them', 'answer'); hush(); announce('Which letter did you get? Type the number printed in its right corner.');
  const number = el('input', { id: 'letter', type: 'text', maxlength: 20, autocomplete: 'off', required: true, placeholder: 'CP2000' });
  themFrame.replaceChildren(el('div', { class: 'gap' }, el('h2', { tabindex: '-1' }, 'Which letter did you get?'),
    el('form', { class: 'fix', onsubmit: (e: Event) => { e.preventDefault(); const n = number.value.trim(); if (!n) { number.value = ''; number.reportValidity(); return; } fresh(); void answer({ text: `I got letter ${n}`, how: 'typed', segments: [] }); } },
      el('label', { for: 'letter' }, 'Its number, from the right corner of the letter'), number, el('div', { class: 'row' }, el('button', { class: 'go' }, 'Find this letter'))), aslButton('letter')));
  themUnder.replaceChildren(a.written ? el('div', { class: 'others' }, el('h3', {}, 'No number on it? The IRS explains, in English'), wrote(a.written)) : '',
    a.results.length ? el('div', { class: 'others' }, el('h3', {}, 'Signed videos about letters'), el('ul', { class: 'cards' }, ...a.results.map((o) => card(o, () => show({ ...a, which: undefined, kind: 'found' }, asked, a.results.indexOf(o)))))) : ''); land();
}

/* ---------- what was understood ---------- */
/** The daily limit starts again at midnight UTC, shown on the visitor's own clock. */
const BACK = `It opens again at ${new Date(Math.ceil(Date.now() / 864e5) * 864e5).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`;
const WHY: Record<LiveFailure | 'misread', string> = { misread: 'The live reading did not lead to the answer for this clip.', busy: 'Both live places were taken just now.', live_closed: `Live reading has reached its limit for today. ${BACK}`, too_many: 'Too many live readings from this network just now.', too_many_today: 'This network has used its live readings for today.', no_connection: 'The live reading did not open.', dropped: 'The live connection dropped.', no_key: 'This copy of Handask has no Sign-Speak key.', nothing_seen: 'The live reading did not come through.', not_read: 'The recording could not be read.' };
function understood(asked: Asked) {
  const how = { camera: 'Read live from your camera.', recording: 'Read from your recording.', 'live clip': 'Read live from this clip, just now.', 'sent clip': asked.misread ? `Read by Sign-Speak from the file, just now. The live reading before it did not lead to the answer: “${asked.misread}”` : 'Read by Sign-Speak from this clip, just now.', 'saved clip': `${WHY[asked.why ?? 'no_connection']} This is the reading saved on ${asked.savedOn}.`, typed: '' }[asked.how];
  youUnder.replaceChildren(
    el('p', { class: 'heard-h' }, asked.how === 'typed' ? 'You asked' : 'Handask understood'), el('p', { class: 'heard' }, asked.text), how ? el('p', { class: 'note' }, how) : '',
    asked.left ? el('p', { class: 'caution' }, `Left out, because Sign-Speak was not sure of it: “${asked.left}”`) : '',
    !asRead(asked) && (asked.note || (asked.confidence ?? 1) < UNSURE) ? el('p', { class: 'caution' }, asked.note === 'dropped' ? 'The live connection dropped. These are the words that came through before that. Check them, or sign it again.' : asked.note === 'unfinished' ? 'The final reading did not come, so these are the words from while you signed. Check them, or sign it again.' : asked.note === 'cut' ? `Live reading stops after ${READ_MS / 1000} seconds, so the end may be missing. Check it, or sign it again.` : 'Is this what you signed? If not, sign it again.') : '',
    el('div', { class: 'row' }, button(asked.how === 'camera' || asked.how === 'recording' ? 'Sign again' : 'Open my camera', asked.how === 'typed' ? 'go twin' : 'go', openConsent), asked.how === 'typed' ? button('Type another', 'quiet', () => typing()) : button('That is wrong', 'quiet', () => fix(asked))));
}

function fix(asked: Asked) {
  // Sign-Speak takes a correction for one sentence at a time. With more than one, there is no telling which part of the new text belongs to which.
  const one = asked.segments.length === 1 ? asked.segments[0] : undefined, input = el('textarea', { id: 'fix', rows: 2, maxlength: 300, required: true }); input.value = asked.text;
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  const form = el('form', { class: 'fix', onsubmit: (e: Event) => {
    e.preventDefault(); const text = input.value.trim(); if (!text) { input.value = ''; input.reportValidity(); return; }
    if (one && text !== asked.text) void fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ segment_id: one.id, correction: text }) }).catch(() => undefined);
    fresh(); void answer({ text, how: 'typed', segments: [] });
  } }, el('label', { for: 'fix' }, 'What did you sign?'), input, one ? el('p', { class: 'note' }, 'Your correction also goes to Sign-Speak, so their reading can improve.') : null, el('div', { class: 'row' }, el('button', { class: 'go' }, 'Ask this'), button('Go back', 'quiet', () => { understood(asked); keep(); })));
  youUnder.replaceChildren(form); input.focus();
}

function typing(had = '') {
  const input = el('input', { id: 'typed', type: 'text', maxlength: 300, autocomplete: 'off', required: true }); input.value = had;
  youUnder.replaceChildren(el('form', { class: 'fix', onsubmit: (e: Event) => { e.preventDefault(); const t = input.value.trim(); if (!t) { input.value = ''; input.reportValidity(); return; } fresh(); void answer({ text: t, how: 'typed', segments: [] }); } }, el('label', { for: 'typed' }, 'Your question'), input, el('div', { class: 'row' }, el('button', { class: 'go' }, 'Find the video'), button('Go back', 'quiet', idle))));
  input.focus(); youUnder.querySelector('.go')?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' });
}

/** A sample is searched twice with the same words, once to check the reading and once to answer, so the last search is kept. A failed one is not. */
let last: { text: string; found: Promise<Answer & { text: string }> } | null = null;
function search(text: string): Promise<Answer & { text: string }> {
  if (last?.text === text) return last.found;
  const found = fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => { if (!r.ok) throw new Error(); return r.json() as Promise<Answer & { text: string }>; });
  last = { text, found }; found.catch(() => { if (last?.found === found) last = null; }); return found;
}
async function answer(asked: Asked) {
  place.classList.add('spare'); const me = ++run; clearInterval(ticking); room.dataset.state = 'reading'; understood(asked); waiting('Finding the closest IRS video');
  try {
    const a = await search(asked.text); if (me !== run) return;
    if (a.text !== asked.text) understood({ ...asked, text: a.text });
    show(a, { ...asked, text: a.text });
  } catch { if (me === run) trouble('Handask could not search just now. Your question is still here.', () => void answer(asked), asked.text); }
}

function trouble(text: string, retry: (() => void) | null, had = '', label = 'Try again', other: Node | null = null) {
  announce(text); room.dataset.state = 'idle'; waiting(WAIT);
  youUnder.replaceChildren(el('p', { class: 'heard' }, text), el('div', { class: 'row' }, retry ? button(label, 'go', retry) : '', ...(other ? [other] : []), button(retry ? 'Type it instead' : 'Type your question', retry ? 'quiet' : 'go', () => typing(had)), button('Go back', 'quiet', idle)));
}

/* ---------- signing ---------- */
function signingPanel(status: string, words = '', cancel = Boolean(camera)) {
  youUnder.replaceChildren(el('p', { class: 'heard-h' }, status), el('p', { class: 'heard live' }, words), cancel ? el('div', { class: 'row' }, button('Cancel', 'quiet', idle)) : '');
}
/** Both live places were taken a moment ago, so the next question does not queue for them again. */
let takenUntil = 0;
function listen(track: MediaStreamTrack, onReady?: () => void): Promise<Reading> {
  const clip = !camera, me = run; let words = '', status = 'Reading your signing', told = false, soon: ReturnType<typeof setTimeout> | undefined;
  /** How to stop, but only after 3 seconds of signing, and again after a pause, so nobody is cut off between two sentences. */
  const hint = () => { soon ??= setTimeout(() => { if (me === run && room.dataset.state === 'signing') cue('Finished? Hands down'); }, 3000); };
  if (Date.now() < takenUntil) return Promise.reject(new LiveError('busy'));
  let ready = false;
  const open = () => (live = readSigning(track, {
    onReady: () => { ready = true; if (me !== run) return; floor('you', 'ready'); if (camera) { panelCamera('Sign your question', ''); cue('Sign now'); } onReady?.(); },
    onWaiting: () => { if (me === run && !clip) signingPanel('Waiting for a free place. Keep your hands down for now'); },
    onSigning: (on) => { if (me !== run) return; room.dataset.state = on ? 'signing' : 'reading'; status = on ? 'Reading your signing' : 'One moment'; if (camera) { panelCamera(status, words); if (on && $('cue').textContent === 'Sign now') cue('I see you signing'); if (!on) { clearTimeout(soon); soon = undefined; cue(''); } else if (told) hint(); } },
    onWords: (t) => { if (me !== run) return; words = t; if (camera) { panelCamera(status, t); picture = snapshot() || picture; if (t) told = true; if (told && room.dataset.state === 'signing') hint(); } else signingPanel('Reading the signing', t); },
  }, { clip, waitMs: clip ? 1500 : 3000 })).result;
  // Now and then a call never opens and the next one does, so there is one more try before a recording.
  return warm().then(() => { if (me !== run) throw new LiveError('nothing_seen'); return open(); }).catch((e: unknown) => { if (me === run && !ready && e instanceof LiveError && e.reason === 'no_connection') { if (!clip) signingPanel('Still getting ready. Do not sign yet'); return open(); } throw e; }).catch((e: unknown) => { if (e instanceof LiveError && e.reason === 'busy') takenUntil = Date.now() + 60_000; throw e; });
}
function panelCamera(status: string, words: string) {
  const had = youUnder.querySelector<HTMLElement>('.heard.live');
  if (had && youUnder.querySelector('.stop')) { youUnder.querySelector('.heard-h')!.textContent = status; had.textContent = words; return; }
  youUnder.replaceChildren(el('p', { class: 'heard-h' }, status), el('p', { class: 'heard live' }, words), el('div', { class: 'row' }, button('I am finished', 'go stop', () => live?.done()), button('Cancel', 'quiet', idle)), el('p', { class: 'note' }, 'Or put your hands down and wait. It stops by itself.')); reach(); keep('.stop');
}
/** On a short screen the button that ends the question must not be below the edge. */
function reach() { youUnder.querySelector('.stop')?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' }); }

/** Nobody is turned away because two others are signing. This takes longer than a live reading, so the page says how long. */
function record(stream: MediaStream, why: LiveFailure): Promise<Reading> {
  const me = run, left = el('b', {}); floor('you', 'ready'); cue('Sign now');
  const until = Date.now() + RECORD_MS, tick = () => { const s = Math.max(0, Math.ceil((until - Date.now()) / 1000)); left.textContent = `${s} second${s === 1 ? '' : 's'} left`; if (me === run && room.dataset.state === 'ready' && until - Date.now() < RECORD_MS - 5000) cue('Finished? Press the button'); }; tick(); clearInterval(ticking); ticking = setInterval(tick, 250);
  youUnder.replaceChildren(el('p', { class: 'heard' }, 'Sign your question now'), el('p', { class: 'note' }, `${why === 'busy' ? 'Both live places are taken' : why === 'dropped' ? 'The live connection dropped' : 'The live connection did not open'}, so this is a recording. Press the button when you are done.`), el('p', { class: 'note' }, left),
    el('div', { class: 'row' }, button('I am finished', 'go stop', () => live?.done()), button('Cancel', 'quiet', idle))); reach(); keep('.stop'); announce('Recording. Sign your question.');
  live = recordSigning(stream, () => { if (me !== run) return; freeze(); room.dataset.state = 'reading'; reading(); });
  return live.result.finally(() => { if (me === run) clearInterval(ticking); });
}
/** An upload has no words to show while it is read, so the page counts instead of standing still. */
function reading(title = 'Reading your recording', about = 'This usually takes about half a minute.', skip: Node = button('Cancel', 'quiet', idle)) {
  const began = Date.now(), so = el('p', { class: 'note' }), tick = () => { const s = Math.floor((Date.now() - began) / 1000); so.textContent = `${about}${s > 1 ? ` ${s} seconds so far.` : ''}`; };
  youUnder.replaceChildren(el('p', { class: 'heard' }, title), so, el('div', { class: 'row' }, skip));
  tick(); clearInterval(ticking); ticking = setInterval(tick, 1000); keep(); announce(`${title}. ${about}`);
}
/** The same recording once more. Nobody should have to sign a question twice because a file was not read. */
async function resend(file: Blob) {
  const me = ++run; floor('you', 'reading'); reading(); const call = (live = readFile(file));
  try { const r = await call.result; if (me === run) await answer({ text: r.text, how: 'recording', confidence: r.confidence, segments: r.segments }); }
  catch (e) { if (me === run) notRead(e); }
}
function notRead(e: unknown) {
  clearInterval(ticking); const why = e instanceof LiveError ? e.reason : 'no_connection', file = e instanceof LiveError ? e.file : undefined, again = () => void openCamera();
  const wasDark = !$('dark').hidden; freeze(); left('place');
  if (why === 'too_many_today' || why === 'live_closed' || why === 'no_key') { place.querySelector('p')!.textContent = why === 'no_key' ? 'No camera on this copy' : 'No more live readings today'; $('open').hidden = true; } // pressing it again would only fail again
  if (why === 'nothing_seen') { showClip('again'); return trouble(wasDark ? 'Handask did not see any signing, and the picture was dark. Turn on a light in front of you, then try again.' : 'Handask did not see any signing. Move back so your hands and face are in the picture.', again); }
  if (file) return trouble('Sign-Speak could not read your recording, and Handask sent it twice. You do not have to sign it again.', () => void resend(file), '', 'Send it again', button('Sign it again', 'quiet', again));
  if (why === 'too_many_today') return trouble('This network has used its live readings for today. You can type your question, or play one below.', null);
  if (why === 'live_closed' || why === 'no_key') return trouble(why === 'no_key' ? 'This copy of Handask has no Sign-Speak key, so it cannot read signing. You can type your question, or play one below.' : `Live reading has reached its limit for today. ${BACK} You can type your question, or play one below.`, null);
  trouble(why === 'busy' ? 'Two people are signing right now. Please try again in a minute.' : why === 'too_many' ? 'Too many tries from this network. Wait a few minutes, or type your question.' : why === 'not_read' ? 'Your recording could not be read just now. Try again, or type your question.' : why === 'dropped' ? 'The live connection dropped. Please try again.' : 'The live connection did not open. Some networks block it.', again);
}

const consent = $<HTMLDialogElement>('consent');
let agreed = false;
function openConsent() {
  if (agreed) return void openCamera();
  quietAsl(); $('notice').replaceChildren(aslPanel('notice')); consent.showModal(); $('consent-h').focus(); // otherwise the first link has the keyboard, and Enter would leave the page
}
$('open').onclick = openConsent;
// It only takes you there. The agreement stands above the clips, so nothing is sent before it could be read.
$('peek').onclick = (e) => { e.preventDefault(); $('tries-h').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); $('samples').querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); };
$('consent-yes').onclick = () => { agreed = true; consent.close(); void openCamera(); };
$('consent-no').onclick = () => consent.close();
consent.onclose = quietAsl;

async function openCamera() {
  fresh(); const me = run; signingPanel('Opening your camera');
  try { camera = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false }); }
  catch (e) { // a video relay app or Zoom can hold the camera, and then allowing it in the browser changes nothing
    const why = (e as DOMException).name; return trouble(why === 'NotReadableError' || why === 'AbortError' ? 'Your camera did not open. Another app may be using it, like Zoom or a video relay app. Turn the camera off there, then try again.' : why === 'NotFoundError' ? 'No camera was found on this device. You can type your question, or play one below.' : 'Your camera did not open. Allow it in the browser, or play a question below.', () => void openCamera());
  }
  if (me !== run) { camera?.getTracks().forEach((t) => t.stop()); return; }
  left('camera'); cue('Wait'); self.srcObject = camera; void self.play(); watchLight(me);
  signingPanel('Getting ready. Do not sign yet');
  try {
    let how: Asked['how'] = 'camera';
    const r = await listen(camera.getVideoTracks()[0]!).catch((e: unknown) => {
      if (me !== run || !camera || !canRecord() || !(e instanceof LiveError) || (e.reason !== 'busy' && e.reason !== 'no_connection' && e.reason !== 'dropped')) throw e;
      how = 'recording'; return record(camera, e.reason);
    }); if (me !== run) return;
    freeze(); await answer({ text: r.text, how, confidence: r.confidence, note: r.note, left: r.left, segments: r.segments });
  } catch (e) { if (me === run) notRead(e); }
}
/** Two dark looks in a row, so a camera that is still adjusting does not set it off. */
function watchLight(me: number) {
  const c = document.createElement('canvas'), dark = $('dark'); c.width = 32; c.height = 24; const g = c.getContext('2d', { willReadFrequently: true })!; let row = 0;
  const iv = setInterval(() => {
    if (me !== run || !camera) { clearInterval(iv); dark.hidden = true; return; } if (!self.videoWidth) return;
    g.drawImage(self, 0, 0, 32, 24); row = looksDark(g.getImageData(0, 0, 32, 24).data) ? row + 1 : 0; dark.hidden = row < 2;
  }, 800);
}
function snapshot() { if (!camera || !self.videoWidth) return ''; const c = document.createElement('canvas'); c.width = self.videoWidth; c.height = self.videoHeight; c.getContext('2d')!.drawImage(self, 0, 0); return c.toDataURL('image/jpeg', 0.8); }
/** The camera goes off as soon as it is not needed. A picture from while the person signed stays, so the frame does not go black. It is an image, because Safari does not show a poster on a video that had a camera. */
function freeze() {
  const p = picture || snapshot(); if (p) { shot.src = p; left('picture'); } self.srcObject = null;
  camera?.getTracks().forEach((t) => t.stop()); camera = null; $('dark').hidden = true;
}

/* ---------- sample questions ---------- */
/** True when these words lead to the video for this sample, or to another one that answers it too. For the one no video answers, any wrong reading leads nowhere too, so there its longest word has to be in it. When the search cannot say, it returns nothing: the reading is kept, but not called right. */
async function leadsTo(text: string, { video, also = [], english }: Sample): Promise<boolean | undefined> {
  if (video === null) return loose(text).includes(loose(english).split(' ').sort((a, b) => b.length - a.length)[0]!);
  const a = await search(text).catch(() => null);
  return a ? a.kind === 'found' && [video, ...also].includes(a.results[0]!.id) : undefined;
}
/** Clips are fetched before the press, so the person is there at once. */
const fetched = new Set<string>();
async function ahead(name: string) { if (fetched.has(name)) return; fetched.add(name); await fetch(`/signs/${name}.mp4`).then((r) => r.blob()).catch(() => fetched.delete(name)); }
async function playSample(s: Sample) {
  fresh(); const me = run;
  // The person on screen signs at once. The live reading takes a few seconds to open, so it gets its own copy of the clip, which starts when Sign-Speak is ready.
  prompt.onended = null; prompt.src = `/signs/${s.name}.mp4`; left('signer'); void prompt.play().catch(() => undefined);
  signingPanel('Opening a live reading');
  const copy = document.createElement('video'); copy.muted = true; copy.playsInline = true; copy.src = prompt.src;
  // An iPhone may load a clip only once it plays, so it plays during the press and stops on its first picture. A clip that does not load is read from the file.
  const loaded = await new Promise<boolean>((r) => { copy.onloadeddata = () => r(true); copy.onerror = () => r(false); setTimeout(() => r(copy.readyState >= 2), 6000); void copy.play().catch(() => undefined); });
  copy.onloadeddata = copy.onerror = null; copy.pause(); if (me !== run) return;
  if (!loaded) return void sendClip(s, 'no_connection');
  let c: ReturnType<typeof clipTrack>;
  try { c = clipTrack(copy); } catch { return void sendClip(s, 'no_connection'); } // a browser that cannot turn a clip into a live picture
  stopClip = () => { c.stop(); copy.pause(); };
  const roll = () => {
    signingPanel('Reading the signing'); copy.currentTime = 0;
    // The clips stop with the hands still up, so nothing tells Sign-Speak the question is over. The page does, a moment later, because the reading runs behind the picture.
    copy.onended = () => setTimeout(() => { if (me === run) live?.done(); }, 1500);
    room.dataset.state = 'signing'; live?.start(); void copy.play().catch(() => undefined);
  };
  try {
    const r = await listen(c.track, roll); if (me !== run) return; c.stop();
    // What this clip asks is known. When the live reading leads somewhere else, the page says so and reads the clip again from the file, which goes wrong less often.
    const right = asRead({ text: r.text, sample: s } as Asked) || (await leadsTo(r.text, s)); if (me !== run) return; if (right === false) return void sendClip(s, 'misread', r.text);
    await answer({ text: r.text, how: 'live clip', sample: s, right, confidence: r.confidence, note: r.note, left: r.left, segments: r.segments });
  } catch (e) {
    if (me === run) { c.stop(); await sendClip(s, e instanceof LiveError ? e.reason : 'no_connection'); }
  }
}
/** No live place is free, so Sign-Speak reads the clip the way it reads a visitor's recording. An earlier reading of the same clip is one press away, and is used if this one fails. */
async function sendClip(s: Sample, why: LiveFailure | 'misread', misread?: string) {
  quietAsl(); const me = run, saved = () => { live?.cancel(); live?.result.catch(() => undefined); return answer({ text: s.saved, how: 'saved clip', savedOn: s.savedOn, why, misread, segments: [] }); };
  replay.textContent = 'Sign that again'; prompt.onended = () => { replay.hidden = false; }; prompt.currentTime = 0; void prompt.play().catch(() => undefined);
  const signed = Promise.race([new Promise((r) => prompt.addEventListener('ended', r, { once: true })), new Promise((r) => setTimeout(r, 9000))]); // no answer before the question is over
  if (why === 'live_closed' || why === 'too_many' || why === 'too_many_today' || why === 'no_key') { signingPanel('Playing the question'); await signed; if (me === run) await saved(); return; }
  room.dataset.state = 'reading'; reading('Sign-Speak is reading this clip', `${misread ? `The live reading did not lead to the answer for this clip: “${misread}” So Sign-Speak reads the file too.` : WHY[why]} This way usually takes about 20 seconds.`, button('Use an earlier reading', 'quiet', () => void saved()));
  try {
    const file = await (await fetch(`/signs/${s.name}.mp4`)).blob(); if (me !== run) return;
    live = readFile(file); const r = await live.result, right = await leadsTo(r.text, s); if (me !== run) return;
    await answer({ text: r.text, how: 'sent clip', sample: s, right, misread, confidence: r.confidence, segments: r.segments });
  } catch { await signed; if (me === run) await saved(); }
}
const real = [...new Set((samples as Sample[]).map((s) => (people as Record<string, string>)[s.name]))]; if (real.length > 1) $('tries-who').textContent = `${real.map((r) => r ?? 'a computer signer').join(' and ').replace(/^a/, 'A')} ${real.length > 1 ? 'sign' : 'signs'} these`;
$('samples').append(...(samples as Sample[]).map((s) => el('li', {}, el('button', { type: 'button', class: 'try', onclick: () => void playSample(s), onpointerenter: () => void ahead(s.name), onfocus: () => void ahead(s.name) }, el('img', { src: `/signs/${s.name}.webp`, alt: '', width: 400, height: 400 }), el('span', {}, s.label)))));
// Once the samples are in view, all their clips are fetched, one after the other. Not on a slow or metered line, where a clip waits for a press.
const line = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
if (!line?.saveData && (line?.effectiveType ?? '4g') === '4g') new IntersectionObserver((seen, eye) => { if (!seen.some((e) => e.isIntersecting)) return; eye.disconnect(); void (async () => { for (const s of samples as Sample[]) await ahead(s.name); })(); }).observe($('samples'));

/* ---------- library and list ---------- */
const list = $('videos'), filter = $<HTMLInputElement>('filter');
const cards = [...videos].sort((a, b) => a.title.localeCompare(b.title, 'en')).map((v) => ({ v, li: card(v, () => { stopAll(); floor('them', 'answer'); play(v, 0); themUnder.replaceChildren(facts(v, null)); left('place'); youUnder.replaceChildren(el('div', { class: 'row' }, button('Type it instead', 'quiet', () => typing()))); hush(); announce(`${v.title}. Signed video playing.`); land(); }) }));
list.append(...cards.map((c) => c.li));
const noTitle = $('videos-none');
filter.oninput = () => {
  const q = loose(filter.value).split(/\s+/).filter(Boolean); let n = 0; for (const c of cards) { const hit = q.every((w) => loose(c.v.title).includes(w)); c.li.hidden = !hit; if (hit) n++; }
  noTitle.hidden = n > 0; if (!n) noTitle.replaceChildren('No title has that word. ', button(`Ask Handask about “${filter.value.trim()}”`, 'link', () => { const text = filter.value.trim(); fresh(); void answer({ text, how: 'typed', segments: [] }); }));
};

const src = (i: number, text: string) => el('a', { href: gap.sources[i], target: '_blank', rel: 'noopener' }, text);
$('gap-line').append(`The IRS answers these ${gap.asked} questions in writing, in its `, src(0, 'FAQ'), ' and its ', src(1, 'online tax assistant'), `. A signed video answers ${gap.signed} of them, and ${gap.disputed} are unclear. The other ${gap.questions.length} have no signed video. Two AI agents checked this, not people:`);
const asksList = $('asks'), SHOWN = 9;
const askRow = (text: string, from: string, href?: string) => el('li', {}, href ? el('a', { href, target: '_blank', rel: 'noopener' }, text) : el('span', {}, text), el('small', {}, from));
const gapRows = gap.questions.map((q) => askRow(q.text, q.from, q.page));
gapRows.slice(SHOWN).forEach((r) => (r.hidden = true)); asksList.append(...gapRows);
const more = button(`Show all ${gapRows.length}`, 'quiet', () => { gapRows.forEach((r) => (r.hidden = false)); more.remove(); gapRows[SHOWN]?.querySelector('a')?.focus(); }); asksList.after(more); more.classList.add('more');
void fetch('/api/unanswered').then((r) => r.json() as Promise<{ open?: boolean; asks: { text: string; day: string }[] }>).then(({ open, asks }) => { listOpen = Boolean(open); asksList.prepend(...asks.map((a) => askRow(a.text, `Asked here, ${a.day}`))); }).catch(() => undefined);

document.querySelector<HTMLAnchorElement>('.mark')!.onclick = (e) => { e.preventDefault(); idle(); scrollTo({ top: 0 }); };
addEventListener('pagehide', stopAll);
idle();
void warm();
