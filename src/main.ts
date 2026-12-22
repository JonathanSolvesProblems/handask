import '@fontsource/andika/latin-400.css';
import '@fontsource/andika/latin-700.css';
import library from '../data/videos.json';
import samples from '../data/samples.json';
import gap from '../data/gap.json';
import { canRecord, clipTrack, LiveError, readSigning, recordSigning, type LiveCall, type LiveFailure, type Reading, type Segment } from './live.ts';
import { loose, monthYear, quoted, tells } from './tells.ts';

interface Found { id: string; title: string; signer: string | null; seconds: number; start: number | null; page: string; published: string; caution?: string; unsaid?: string[] }
interface Written { text: string; page: string; from: string }
interface Answer { kind: 'found' | 'none'; results: Found[]; written: Written | null }
interface Sample { name: string; label: string; english: string; saved: string; savedOn: string }
interface Asked { text: string; how: 'camera' | 'recording' | 'live clip' | 'saved clip' | 'typed'; savedOn?: string; why?: LiveFailure; confidence?: number | null; segments: Segment[] }
type State = 'idle' | 'connecting' | 'ready' | 'signing' | 'reading' | 'answer';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const room = $('ask'), prompt = $<HTMLVideoElement>('prompt'), self = $<HTMLVideoElement>('self');
const youUnder = $('you-under'), themFrame = $('them-frame'), themUnder = $('them-under'), badge = $('you-badge'), replay = $<HTMLButtonElement>('replay'), say = $('say');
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
const button = (text: string, cls: string, onclick: () => void) => el('button', { type: 'button', class: cls, onclick }, text);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const still = (id: string, n = 'hq2') => `https://i.ytimg.com/vi/${id}/${n}.jpg`;

let run = 0; // every new question gets a number, so a late reply to an old one is ignored
let live: LiveCall | null = null, camera: MediaStream | null = null, stopClip: (() => void) | null = null;

/* ---------- the room ---------- */
function floor(who: 'you' | 'them', state: State) {
  const moved = room.dataset.floor !== who; room.dataset.floor = who; room.dataset.state = state;
  // Turning the lights up is how you get attention in a Deaf home. Here it marks whose turn it is.
  if (moved && who === 'them' && !calm.matches) document.body.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.16)' }, { filter: 'brightness(1)' }], { duration: 650, easing: 'ease-in-out' });
}
function announce(t: string) { say.textContent = t; }
/** One person signs at a time, so the computer signer stops when a video plays. */
function hush() { prompt.pause(); replay.hidden = true; }

function showClip(name: string, label: string, sound = false) {
  void sound; self.hidden = true; prompt.hidden = false; replay.hidden = true; badge.textContent = label;
  prompt.src = `/signs/${name}.mp4`; prompt.currentTime = 0; prompt.onended = () => { replay.hidden = false; };
  if (calm.matches) { replay.textContent = 'Play the signing'; replay.hidden = false; } else { replay.textContent = 'Sign that again'; void prompt.play().catch((e: unknown) => { if ((e as DOMException).name !== 'NotAllowedError') return; replay.textContent = 'Play the signing'; replay.hidden = false; }); } // pausing also rejects play(), and that is not a refusal
}
replay.onclick = () => { replay.hidden = true; prompt.currentTime = 0; void prompt.play(); };

function stopAll() {
  run++; live?.cancel(); live?.result.catch(() => undefined); live = null; stopClip?.(); stopClip = null;
  camera?.getTracks().forEach((t) => t.stop()); camera = null; self.srcObject = null;
}

function idle() {
  stopAll(); floor('you', 'idle'); showClip('hello', 'Computer signer');
  youUnder.replaceChildren(
    el('div', { class: 'row' }, button('Open my camera', 'go', () => openConsent()), button('Type it instead', 'quiet', () => typing())),
  );
  poster(byId.get(FEATURED)!);
}

/* ---------- the answer side ---------- */
const signerLine = (v: Found) => (v.signer ? `${v.signer}, at the IRS` : 'Signed for the IRS');

function poster(v: Found) {
  themFrame.replaceChildren(el('button', { type: 'button', class: 'still', onclick: () => { stopAll(); floor('them', 'answer'); play(v, 0); themUnder.replaceChildren(facts(v, null)); hush(); announce(`${v.title}. Signed video playing.`); land(); }, 'aria-label': `Play ${v.title}` }, el('img', { src: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, alt: '', width: 480, height: 360 }), el('span', { class: 'play', 'aria-hidden': 'true' })));
  themUnder.replaceChildren(el('p', { class: 'title' }, v.title), el('p', { class: 'note' }, `${signerLine(v)}. One of ${videos.length} signed videos in the library.`));
}

function play(v: Found, start: number) {
  const q = new URLSearchParams({ start: String(Math.max(0, Math.floor(start))), autoplay: '1', mute: '1', cc_load_policy: '1', playsinline: '1', rel: '0' });
  themFrame.replaceChildren(el('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?${q}`, title: `${v.title}, IRS video in ASL`, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }));
}

function facts(v: Found, start: number | null, missing: string[] = []): HTMLElement {
  return el('div', { class: 'facts' },
    el('p', { class: 'title', tabindex: '-1' }, v.title),
    el('p', { class: 'note' }, `${signerLine(v)}, ${monthYear(v.published)}. ${start ? `Starts at ${clock(start)} of ${clock(v.seconds)}` : `Starts at the beginning, ${clock(v.seconds)} long`}. `, el('a', { href: v.page, target: '_blank', rel: 'noopener' }, 'Read it on IRS.gov')),
    v.caution ? el('p', { class: 'caution' }, v.caution) : null, lacks(missing),
    start ? button('Play from the beginning', 'quiet', () => { play(v, 0); }) : null);
}

/** Says so when a video never uses a word that mattered in the question, and another one on offer does. */
const lacks = (missing: string[]) => (missing.length ? el('span', { class: 'lacks' }, `Never says ${quoted(missing)}`) : null);
const card = (v: Found, onclick: () => void, missing: string[] = []) => el('li', {}, el('button', { type: 'button', class: 'card', onclick }, el('span', { class: 'thumb' }, el('img', { src: still(v.id), alt: '', loading: 'lazy', width: 480, height: 360 })), el('span', { class: 'name' }, v.title), el('span', { class: 'len' }, clock(v.seconds)), lacks(missing)));
/** Takes the keyboard and the view to the answer, unless the person is typing somewhere else by now. */
function land() {
  if (!(document.activeElement instanceof HTMLInputElement && !room.contains(document.activeElement))) room.querySelector<HTMLElement>('.them [tabindex="-1"]')?.focus({ preventScroll: true });
  const r = themFrame.getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * 0.45) themFrame.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
}
const wrote = (w: Written) => el('a', { class: 'written', href: w.page, target: '_blank', rel: 'noopener' }, el('small', {}, `${w.from}, in writing`), el('span', {}, w.text));

/** Plays the closest video and asks. Reading three English titles to pick one is the work Handask is here to remove. */
function show(a: Answer, asked: Asked, at = 0) {
  const v = a.results[at]; if (a.kind === 'none' || !v) return none(asked, a);
  floor('them', 'answer'); hush(); play(v, v.start ?? 0); announce(`Video ${at + 1} of ${a.results.length}: ${v.title}. Is this it?`);
  const missing = tells(a.results, asked.text), others = a.results.filter((o) => o !== v);
  themUnder.replaceChildren(
    el('div', { class: 'ask-back' }, el('h2', { tabindex: '-1' }, at ? 'What about this one?' : 'Closest video. Is this it?'), el('div', { class: 'row' }, at < a.results.length - 1 ? button('No, next video', 'go', () => show(a, asked, at + 1)) : null, button('None of these', 'quiet', () => none(asked, { ...a, results: [] })))),
    facts(v, v.start, missing.get(v.id)),
    others.length ? el('div', { class: 'others' }, el('h3', {}, 'The other two'), el('ul', { class: 'cards' }, ...others.map((o) => card(o, () => show(a, asked, a.results.indexOf(o)), missing.get(o.id))))) : '',
    a.written ? el('div', { class: 'others' }, el('h3', {}, 'A question like this, answered in English'), wrote(a.written)) : '');
  land();
}

function none(asked: Asked, a: Answer) {
  floor('them', 'answer'); showClip('none', 'Computer signer'); announce('No signed video answers this.');
  const status = el('p', { class: 'note', role: 'status' }), listed = a.written && gap.questions.some((q) => q.text === a.written!.text);
  const add = button('Ask for it in ASL', 'go', () => {
    add.disabled = true;
    void fetch('/api/unanswered', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: asked.text }) })
      .then((r) => { if (!r.ok) throw new Error(); add.remove(); status.textContent = 'Added to the public list below. A person reads each question first.'; })
      .catch(() => { add.disabled = false; status.textContent = 'That did not save. Please try again.'; });
  });
  themFrame.replaceChildren(el('div', { class: 'gap' }, el('h2', { tabindex: '-1' }, 'No signed video answers this'), el('p', { class: 'theirs' }, asked.text),
    a.written ? el('p', {}, 'The IRS answers a question like this in English:') : el('p', {}, 'Handask only plays videos that exist. It does not write an answer of its own.'), a.written ? wrote(a.written) : '',
    listed ? el('p', { class: 'note' }, 'It is on the list below of questions that still need a signed answer.') : add, status));
  themUnder.replaceChildren(a.results.length ? el('div', { class: 'others' }, el('h3', {}, 'The nearest topics'), el('ul', { class: 'cards' }, ...a.results.map((o) => card(o, () => show({ ...a, kind: 'found' }, asked, a.results.indexOf(o)))))) : ''); land();
}

/* ---------- what was understood ---------- */
const WHY: Record<LiveFailure, string> = { busy: 'Both live places were taken just now.', live_closed: 'Live reading has reached its limit for today.', too_many: 'Too many live readings from this network just now.', no_connection: 'The live reading did not open.', nothing_seen: 'The live reading did not come through.', not_read: 'The recording could not be read.' };
/** Right readings came back at 0.8 or more in my runs, and the two that made something up at 0.63 and 0.30. A high number is no proof, so nothing is said then. */
const UNSURE = 0.7;
function understood(asked: Asked) {
  const how = { camera: 'Read live from your camera.', recording: 'Read from your recording.', 'live clip': 'Read live from this clip, just now.', 'saved clip': `${WHY[asked.why ?? 'no_connection']} This is the reading saved on ${asked.savedOn}.`, typed: '' }[asked.how];
  youUnder.replaceChildren(
    el('p', { class: 'heard-h' }, asked.how === 'typed' ? 'You asked' : 'Handask understood'), el('p', { class: 'heard' }, asked.text), how ? el('p', { class: 'note' }, how) : '',
    (asked.confidence ?? 1) < UNSURE ? el('p', { class: 'caution' }, 'Sign-Speak was not sure about this one. Check it, or sign it again.') : '',
    el('div', { class: 'row' }, asked.how === 'camera' || asked.how === 'recording' ? button('Sign it again', 'go', () => void openCamera()) : button('Ask another', 'go', idle), asked.how === 'typed' ? null : button('That is wrong', 'quiet', () => fix(asked))));
}

function fix(asked: Asked) {
  const input = el('textarea', { id: 'fix', rows: 2, maxlength: 300 }); input.value = asked.text;
  const form = el('form', { class: 'fix', onsubmit: (e: Event) => {
    e.preventDefault(); const text = input.value.trim(); if (!text) return;
    const seg = asked.segments[0];
    if (seg && text !== asked.text) void fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ segment_id: seg.id, correction: text }) }).catch(() => undefined);
    void answer({ text, how: 'typed', segments: [] });
  } }, el('label', { for: 'fix' }, 'What did you sign?'), input, asked.segments.length ? el('p', { class: 'note' }, 'Your correction also goes to Sign-Speak, so their reading can improve.') : null, el('div', { class: 'row' }, el('button', { class: 'go' }, 'Ask this'), button('Go back', 'quiet', () => understood(asked))));
  youUnder.replaceChildren(form); input.focus();
}

function typing() {
  const input = el('input', { id: 'typed', type: 'text', maxlength: 300, autocomplete: 'off' });
  youUnder.replaceChildren(el('form', { class: 'fix', onsubmit: (e: Event) => { e.preventDefault(); const t = input.value.trim(); if (t) { stopAll(); void answer({ text: t, how: 'typed', segments: [] }); } } }, el('label', { for: 'typed' }, 'Your question'), input, el('div', { class: 'row' }, el('button', { class: 'go' }, 'Find the video'), button('Go back', 'quiet', idle))));
  input.focus();
}

async function answer(asked: Asked) {
  const me = ++run; room.dataset.state = 'reading'; understood(asked);
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: asked.text }) });
    if (!r.ok) throw new Error(); const a = (await r.json()) as Answer & { text: string }; if (me !== run) return;
    if (a.text !== asked.text) understood({ ...asked, text: a.text });
    show(a, { ...asked, text: a.text });
  } catch { if (me === run) trouble('Handask could not search just now. Your question is still here.', () => void answer(asked)); }
}

function trouble(text: string, retry: () => void) {
  announce(text); room.dataset.state = 'idle';
  youUnder.replaceChildren(el('p', { class: 'heard' }, text), el('div', { class: 'row' }, button('Try again', 'go', retry), button('Type it instead', 'quiet', typing), button('Go back', 'quiet', idle)));
}

/* ---------- signing ---------- */
function signingPanel(status: string, words = '', cancel = Boolean(camera)) {
  youUnder.replaceChildren(el('p', { class: 'heard-h' }, status), el('p', { class: 'heard live' }, words), cancel ? el('div', { class: 'row' }, button('Cancel', 'quiet', idle)) : '');
}
function listen(track: MediaStreamTrack, onReady?: () => void): Promise<Reading> {
  const clip = !camera;
  const me = run; let words = '';
  live = readSigning(track, {
    onReady: () => { if (me !== run) return; floor('you', 'ready'); if (camera) panelCamera('Sign your question', ''); onReady?.(); },
    onWaiting: () => { if (me === run && !clip) signingPanel('Waiting for a free place. Keep your hands down for now'); },
    onSigning: (on) => { if (me !== run) return; room.dataset.state = on ? 'signing' : 'reading'; if (camera) panelCamera(on ? 'Reading your signing' : 'One moment', words); },
    onWords: (t) => { if (me !== run) return; words = t; if (camera) panelCamera('Reading your signing', t); else signingPanel('Reading the signing', t); },
  }, { clip, waitMs: clip ? 6000 : 3000 });
  return live.result;
}
function panelCamera(status: string, words: string) {
  const had = youUnder.querySelector<HTMLElement>('.heard.live');
  if (had && youUnder.querySelector('.stop')) { youUnder.querySelector('.heard-h')!.textContent = status; had.textContent = words; return; }
  youUnder.replaceChildren(el('p', { class: 'heard-h' }, status), el('p', { class: 'heard live' }, words), el('div', { class: 'row' }, button('I am finished', 'go stop', () => live?.done()), button('Cancel', 'quiet', idle)), el('p', { class: 'note' }, 'Or put your hands down and wait. It stops by itself.')); reach();
}
/** On a short screen the button that ends the question must not be below the edge. */
function reach() { youUnder.querySelector('.stop')?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' }); }

/** Nobody is turned away because two others are signing. This takes longer than a live reading, so the page says how long. */
function record(stream: MediaStream, why: LiveFailure): Promise<Reading> {
  const me = run; floor('you', 'ready');
  youUnder.replaceChildren(el('p', { class: 'heard' }, 'Sign your question now'), el('p', { class: 'note' }, `${why === 'busy' ? 'Both live places are taken' : 'The live connection did not open'}, so this is a recording. Press the button when you are done. You have about 25 seconds.`),
    el('div', { class: 'row' }, button('I am finished', 'go stop', () => live?.done()), button('Cancel', 'quiet', idle))); reach(); announce('Recording. Sign your question.');
  live = recordSigning(stream, () => { if (me !== run) return; freeze(); room.dataset.state = 'reading'; signingPanel('Reading your recording. This takes about 15 seconds', '', true); announce('Reading your recording.'); });
  return live.result;
}

const consent = $<HTMLDialogElement>('consent');
let agreed = false;
function openConsent() {
  if (agreed) return void openCamera();
  consent.showModal();
}
$('consent-yes').onclick = () => { agreed = true; consent.close(); void openCamera(); };
$('consent-no').onclick = () => consent.close();

async function openCamera() {
  stopAll(); const me = run; floor('you', 'connecting'); signingPanel('Opening your camera');
  try { camera = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false }); }
  catch { return trouble('Your camera did not open. Allow it in the browser, or play a question below.', () => void openCamera()); }
  if (me !== run) { camera?.getTracks().forEach((t) => t.stop()); return; }
  prompt.pause(); prompt.hidden = true; replay.hidden = true; self.hidden = false; self.srcObject = camera; badge.textContent = 'You'; void self.play();
  signingPanel('Connecting. Wait for the light');
  try {
    let how: Asked['how'] = 'camera';
    const r = await listen(camera.getVideoTracks()[0]!).catch((e: unknown) => {
      if (me !== run || !camera || !canRecord() || !(e instanceof LiveError) || (e.reason !== 'busy' && e.reason !== 'no_connection')) throw e;
      how = 'recording'; return record(camera, e.reason);
    }); if (me !== run) return;
    freeze(); await answer({ text: r.text, how, confidence: r.confidence, segments: r.segments });
  } catch (e) {
    if (me !== run) return; const why = e instanceof LiveError ? e.reason : 'no_connection'; freeze(); self.hidden = true; prompt.hidden = false; badge.textContent = 'Computer signer';
    if (why === 'nothing_seen') { showClip('again', 'Computer signer'); return trouble('Handask did not see any signing. Move back so your hands and face are in the picture.', () => void openCamera()); }
    trouble(why === 'live_closed' ? 'Live reading has reached its limit for today. You can type your question, or play one below.' : why === 'busy' ? 'Two people are signing right now. Please try again in a minute.' : why === 'too_many' ? 'Too many tries from this network. Wait a few minutes, or type your question.' : why === 'not_read' ? 'Your recording could not be read just now. Try again, or type your question.' : 'The live connection did not open. Some networks block it.', () => (why === 'live_closed' ? typing() : void openCamera()));
  }
}
/** The camera goes off as soon as it is not needed. The last picture stays, so the frame does not go black. */
function freeze() {
  if (camera && self.videoWidth) { const c = document.createElement('canvas'); c.width = self.videoWidth; c.height = self.videoHeight; c.getContext('2d')!.drawImage(self, 0, 0); self.poster = c.toDataURL('image/jpeg', 0.8); self.srcObject = null; self.load(); }
  camera?.getTracks().forEach((t) => t.stop()); camera = null;
}

/* ---------- sample questions ---------- */
async function playSample(s: Sample) {
  stopAll(); const me = run; floor('you', 'connecting'); room.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' });
  self.hidden = true; prompt.hidden = false; replay.hidden = true; badge.textContent = 'Computer signer'; prompt.onended = null; prompt.src = `/signs/${s.name}.mp4`; prompt.pause();
  signingPanel('Opening a live reading'); await new Promise<void>((r) => { if (prompt.readyState >= 2) r(); else prompt.onloadeddata = () => r(); }); if (me !== run) return;
  const c = clipTrack(prompt); stopClip = c.stop;
  const roll = () => {
    signingPanel('Reading the signing'); prompt.currentTime = 0;
    // The clips stop with the hands still up, so nothing tells Sign-Speak the question is over. The page does.
    prompt.onended = () => setTimeout(() => { if (me === run) live?.done(); }, 300);
    room.dataset.state = 'signing'; live?.start(); void prompt.play().catch(() => undefined);
  };
  try {
    const r = await listen(c.track, roll); if (me !== run) return; c.stop();
    await answer({ text: r.text, how: 'live clip', confidence: r.confidence, segments: r.segments });
  } catch (e) {
    if (me !== run) return; c.stop(); signingPanel('Playing the question'); prompt.currentTime = 0;
    await prompt.play().then(() => new Promise<void>((r) => { prompt.onended = () => r(); setTimeout(r, 9000); })).catch(() => undefined); if (me !== run) return;
    await answer({ text: s.saved, how: 'saved clip', savedOn: s.savedOn, why: e instanceof LiveError ? e.reason : 'no_connection', segments: [] });
  }
}
$('samples').append(...(samples as Sample[]).map((s) => el('li', {}, el('button', { type: 'button', class: 'try', onclick: () => void playSample(s) }, el('video', { src: `/signs/${s.name}.mp4#t=1.2`, muted: true, playsinline: true, preload: 'metadata', 'aria-hidden': 'true' }), el('span', {}, s.label)))));

/* ---------- library and list ---------- */
const list = $('videos'), filter = $<HTMLInputElement>('filter');
const cards = videos.map((v) => ({ v, li: card(v, () => { stopAll(); floor('them', 'answer'); play(v, 0); themUnder.replaceChildren(facts(v, null)); youUnder.replaceChildren(el('div', { class: 'row' }, button('Ask a question', 'go', idle))); hush(); announce(`${v.title}. Signed video playing.`); land(); }) }));
list.append(...cards.map((c) => c.li));
const noTitle = $('videos-none');
filter.oninput = () => {
  const q = loose(filter.value).split(/\s+/).filter(Boolean); let n = 0; for (const c of cards) { const hit = q.every((w) => loose(c.v.title).includes(w)); c.li.hidden = !hit; if (hit) n++; }
  noTitle.hidden = n > 0; if (!n) noTitle.replaceChildren('No title has that word. ', button(`Ask Handask about “${filter.value.trim()}”`, 'link', () => { const text = filter.value.trim(); stopAll(); void answer({ text, how: 'typed', segments: [] }); }));
};

const src = (i: number, text: string) => el('a', { href: gap.sources[i], target: '_blank', rel: 'noopener' }, text);
$('gap-line').append(`The IRS answers these ${gap.asked} questions in writing, in its `, src(0, 'FAQ'), ' and its ', src(1, 'online tax assistant'), `. A signed video answers ${gap.signed} of them, and ${gap.disputed} are unclear. The other ${gap.questions.length} have no signed video:`);
const asksList = $('asks'), SHOWN = 9;
const askRow = (text: string, from: string, href?: string) => el('li', {}, href ? el('a', { href, target: '_blank', rel: 'noopener' }, text) : el('span', {}, text), el('small', {}, from));
const gapRows = gap.questions.map((q) => askRow(q.text, q.from, q.page));
gapRows.slice(SHOWN).forEach((r) => (r.hidden = true)); asksList.append(...gapRows);
const more = button(`Show all ${gapRows.length}`, 'quiet', () => { gapRows.forEach((r) => (r.hidden = false)); more.remove(); }); asksList.after(more); more.classList.add('more');
void fetch('/api/unanswered').then((r) => r.json() as Promise<{ asks: { text: string; day: string }[] }>).then(({ asks }) => asksList.prepend(...asks.map((a) => askRow(a.text, `Asked here, ${a.day}`)))).catch(() => undefined);

document.querySelector<HTMLAnchorElement>('.mark')!.onclick = (e) => { e.preventDefault(); idle(); scrollTo({ top: 0 }); };
addEventListener('pagehide', stopAll);
idle();
