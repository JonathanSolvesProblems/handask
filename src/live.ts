import { withDuration } from './webm.ts';

// One live reading session. Video goes from this browser straight to Sign-Speak over WebRTC.
// The Handask server only passes the connection details. It sees video only in readFile(), the way in when no live call opens.
export interface Segment { id: string; text: string }
/** note: 'unfinished' when the final sentence never came and these are the words from while the person signed, 'cut' when the time ran out before they stopped, 'dropped' when the connection broke and these are the words that had come through. left: words that were left out because Sign-Speak was not sure of them. The page says so. */
export interface Reading { text: string; confidence: number | null; segments: Segment[]; ms: number; note?: 'unfinished' | 'cut' | 'dropped'; left?: string }
export interface LiveEvents { onReady?: () => void; onWaiting?: () => void; onSigning?: (on: boolean) => void; onWords?: (text: string) => void }
export type LiveFailure = 'live_closed' | 'busy' | 'too_many' | 'too_many_today' | 'no_connection' | 'dropped' | 'no_key' | 'nothing_seen' | 'not_read';
/** file: the recording that could not be read, so it can be sent again. It stays in the browser. */
export class LiveError extends Error { reason: LiveFailure; file?: Blob; constructor(reason: LiveFailure) { super(reason); this.reason = reason; } }

const post = async (body: object): Promise<Record<string, unknown>> => {
  const r = await fetch('/api/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new LiveError('no_connection');
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new LiveError(j.error === 'live_closed' || j.error === 'too_many' || j.error === 'too_many_today' || j.error === 'busy' || j.error === 'no_key' ? j.error : 'no_connection');
  return j;
};

/** When there is little to read, IRIS 5 can add a caption credit it learned from its training videos ("Captioned by aslcaptions.com"). Nobody signed that, so it goes and the rest stays. */
export const signed = (text = ''): string => text.replace(/(\bcaption(s|ed|ing)?\s+by\s+)?\S*aslcaptions\S*/gi, '').split(/(?<=[.?!])\s+/).filter((s) => !/^\W*(closed )?caption(s|ed|ing)?\s+by\b/i.test(s)).join(' ').trim();

/** Right readings came back at 0.8 or more in my runs, and the four that made something up at 0.63 or less. A high number is no proof, so nothing is said then. */
export const UNSURE = 0.7;
/** Hands going down after a question can come back as a sentence of its own ("Pair Remote", 0.43). Next to a sentence Sign-Speak is sure of, one it is not sure of is left out. On its own it stays, with a warning. */
const doubtful = (p: Reading) => p.confidence != null && p.confidence < UNSURE;
const keep = (parts: Reading[]) => (parts.some((p) => p.confidence != null && !doubtful(p)) ? parts.filter((p) => !doubtful(p)) : parts);

export interface LiveCall { result: Promise<Reading>; start(): void; done(): void; cancel(): void }

/** The first live call makes the browser look up which video encoders it has. On Windows that froze the whole page for 1 to 4.6 seconds in my tests, right after the press. Asked this way, the browser does it in the background, and the call then opens in a few milliseconds. */
let warming: Promise<unknown> | undefined;
export function warm(): Promise<unknown> {
  const look = async () => navigator.mediaCapabilities.encodingInfo({ type: 'webrtc', video: { contentType: 'video/VP8', width: 640, height: 522, bitrate: 1_000_000, framerate: 30 } });
  return (warming ??= Promise.race([look().catch(() => undefined), new Promise((r) => setTimeout(r, 6000))]));
}

/** Browsers open a call at about 250 kbps and creep up, which blurs the first seconds of fingerspelling. This asks for a sharp picture from the start. The browser still backs off on a slow line. */
export function sharpFromTheStart(sdp: string): string {
  const at = sdp.indexOf('m=video'); if (at < 0) return sdp;
  const head = sdp.slice(0, at), lines = sdp.slice(at).split('\r\n'), extra = 'x-google-start-bitrate=2000';
  const codecs = lines.filter((l) => /^a=rtpmap:\d+ (VP8|VP9|H264|AV1)\//i.test(l)).map((l) => l.slice(9).split(' ')[0]!);
  for (const pt of codecs) {
    const f = lines.findIndex((l) => l.startsWith(`a=fmtp:${pt} `));
    if (f >= 0) lines[f] += `;${extra}`; else lines.splice(lines.findIndex((l) => l.startsWith(`a=rtpmap:${pt} `)) + 1, 0, `a=fmtp:${pt} ${extra}`);
  }
  return head + lines.join('\r\n');
}

/** Two sentences can arrive as two readings. After one lands, wait this long for more signing before answering. */
const SETTLE_MS = 1100;
/** Someone still signing after this long is asked for no more: the final sentence is requested. It leaves time to arrive before the server hangs up at 60 seconds. */
export const READ_MS = 38_000;
/** Calls opened in 3.6 seconds or less in 10 of 10 tries, counting everything before it. One that has not opened this long after the answer is given up, and the page tries a new one. */
const OPEN_MS = 6000;
/** A call can lose its connection for a moment and get it back. After this long it counts as dropped. */
const DROP_MS = 5000;
/** The final sentence usually lands a bit over a second after the signing stops. Past this, go on with what there is. */
const FINAL_MS = 8000;

/** clip: the page says when the signing starts and stops. Otherwise Sign-Speak watches for it. waitMs: how long to stand in Sign-Speak's waiting room, which holds everyone after the first two callers. */
export function readSigning(track: MediaStreamTrack, ev: LiveEvents = {}, { clip = false, waitMs = 20_000 } = {}): LiveCall {
  const pc = new RTCPeerConnection(), dc = pc.createDataChannel('sign-speak-events');
  let end: string | null = null, closed = false, n = 0, shown = '', settle: ReturnType<typeof setTimeout> | undefined, asked = 0, signing = false, stopping = false, cut = false, dropped = false;
  let seen = false, opened = false, shownId: string | undefined, lost: ReturnType<typeof setTimeout> | undefined; const finished = new Set<string>(); // seen: Sign-Speak noticed signing at least once. shownId: which sentence the words on screen belong to. finished: sentences that already have their final text
  const parts: Reading[] = [];
  const timers: ReturnType<typeof setTimeout>[] = []; let waiting: ReturnType<typeof setTimeout> | undefined;
  let resolve!: (r: Reading) => void, reject!: (e: unknown) => void;
  const result = new Promise<Reading>((a, b) => { resolve = a; reject = b; });
  const close = () => {
    if (closed) return; closed = true; clearTimeout(settle); clearTimeout(waiting); clearTimeout(lost); timers.forEach(clearTimeout); pc.close();
    if (end) void fetch('/api/live', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ end }) }).catch(() => undefined);
  };
  const fail = (e: unknown): void => { if (!closed && (shown || parts.length)) { dropped = true; return finish(); } if (!closed) { close(); reject(e instanceof LiveError ? e : new LiveError('no_connection')); } };
  const finish = (): void => {
    if (closed) return;
    const unfinished = Boolean(shown); if (shown) parts.push({ text: shown, confidence: null, segments: [], ms: 0 }); // no final sentence came: keep the words the person already saw
    if (!parts.length) return fail(new LiveError('nothing_seen'));
    const kept = keep(parts), left = parts.filter((p) => !kept.includes(p)).map((p) => p.text).join(' '), c = kept.map((p) => p.confidence).filter((x): x is number => x != null);
    const r = { text: kept.map((p) => p.text).join(' '), confidence: c.length ? Math.min(...c) : null, segments: unfinished ? [] : kept.flatMap((p) => p.segments), ms: asked ? Math.round(performance.now() - asked) : 0, ...(dropped ? { note: 'dropped' as const } : unfinished ? { note: 'unfinished' as const } : cut ? { note: 'cut' as const } : {}), ...(left ? { left } : {}) }; // without segments, a correction is not sent for the wrong sentence
    close(); resolve(r);
  };
  const done = () => { if (stopping || closed) return; stopping = true; asked = performance.now(); signing = false; ev.onSigning?.(false); send('slr.stop'); timers.push(setTimeout(finish, FINAL_MS)); };
  const send = (type: string) => { if (dc.readyState === 'open') dc.send(JSON.stringify({ type, event_id: `h${++n}` })); };

  dc.onmessage = (e: MessageEvent<string>) => {
    const m = JSON.parse(e.data) as { type: string; state?: string; text?: string; confidence?: number | null; segments?: Segment[]; fatal?: boolean; item_id?: string; error?: { code?: string }; session?: { status: string } };
    if (m.type.startsWith('slr.transcript')) m.text = signed(m.text);
    if (m.type === 'session.waiting') { ev.onWaiting?.(); waiting ??= setTimeout(() => fail(new LiveError('busy')), waitMs); }
    else if (m.type === 'session.admitted' || (m.type === 'session.created' && m.session?.status === 'active')) { clearTimeout(waiting); opened = true; ev.onReady?.(); timers.push(setTimeout(() => { if (!shown && !signing) return finish(); cut = signing; done(); }, READ_MS)); }
    else if (m.type === 'sign_activity_detection.activity') {
      const on = m.state === 'signing'; if (on === signing || stopping) return; // "idle" can arrive before anyone has signed
      signing = on; if (on) seen = true; ev.onSigning?.(on); clearTimeout(settle); if (!on) { asked = performance.now(); settle = setTimeout(finish, FINAL_MS); }
    }
    else if (m.type === 'slr.transcript.delta' && m.text) {
      if (m.item_id && finished.has(m.item_id)) return; // a late preview of a sentence that already has its final text
      clearTimeout(settle); if (!clip && !signing && !stopping) settle = setTimeout(finish, FINAL_MS); shown = m.text; shownId = m.item_id; ev.onWords?.([...keep(parts).map((p) => p.text), m.text].join(' '));
    }
    else if (m.type === 'slr.transcript.done') {
      if (m.item_id) finished.add(m.item_id);
      const other = Boolean(shown && shownId && m.item_id && shownId !== m.item_id); // the words on screen are already the next sentence, and its final text is still to come
      if (m.text) { if (!other) shown = ''; parts.push({ text: m.text, confidence: m.confidence ?? null, segments: m.segments ?? [], ms: 0 }); ev.onWords?.([...keep(parts).map((p) => p.text), shown].join(' ').trim()); }
      else if (!other && (parts.length || !seen)) shown = ''; // an empty final after a real one, or before anyone has signed, takes those words back
      clearTimeout(settle); if (stopping) { if (!other) finish(); } else if (!signing && (parts.length || seen)) settle = setTimeout(finish, other ? FINAL_MS : SETTLE_MS); // before anyone has signed, keep waiting
    } else if (m.type === 'error' && m.fatal) fail(new LiveError(/quota|credits|suspended/.test(m.error?.code ?? '') ? 'live_closed' : /waiting/.test(m.error?.code ?? '') ? 'busy' : 'no_connection'));
  };
  const gone = () => fail(new LiveError(opened ? 'dropped' : 'no_connection'));
  pc.onconnectionstatechange = () => { clearTimeout(lost); if (pc.connectionState === 'failed') gone(); else if (pc.connectionState === 'disconnected') lost = setTimeout(gone, DROP_MS); };

  void (async () => {
    const s = await post({ clip }); if (closed) return;
    pc.setConfiguration({ iceServers: s.ice as RTCIceServer[] });
    pc.addTransceiver('audio', { direction: 'recvonly' }); // Sign-Speak reads audio from the first media section and video from the second
    pc.addTransceiver(track, { direction: 'sendonly' });
    await pc.setLocalDescription(await pc.createOffer());
    // A relay address works on every network that lets a call through at all, so there is no need to wait for the rest once one is there.
    await new Promise<void>((r) => { if (pc.iceGatheringState === 'complete') return r(); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') r(); }; pc.onicecandidate = (e) => { if (e.candidate?.type === 'relay') r(); }; timers.push(setTimeout(r, 1200)); });
    if (closed) return;
    const a = await post({ ticket: s.ticket, sdp: pc.localDescription!.sdp }); end = a.end as string;
    if (closed) { void post({ end }).catch(() => undefined); return; }
    await pc.setRemoteDescription({ type: 'answer', sdp: sharpFromTheStart(a.sdp as string) });
    timers.push(setTimeout(() => { if (dc.readyState !== 'open') fail(new LiveError('no_connection')); }, OPEN_MS));
  })().catch(fail);

  return { result, start: () => send('slr.start'), done, cancel: () => { if (!closed) { close(); reject(new LiveError('nothing_seen')); } } };
}

const KINDS = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
const recordKind = () => (typeof MediaRecorder === 'undefined' ? undefined : KINDS.find((k) => MediaRecorder.isTypeSupported(k)));
export const canRecord = () => recordKind() !== undefined;
/** 28 seconds at 1 Mbps stays under what the server accepts. */
export const RECORD_MS = 28_000;

/** Sends a finished video file and waits for the reading. A failed one is sent once more by itself. If that fails too, the error carries the file, so nobody has to sign again. The file goes through the Handask server, which passes it on and does not keep it. */
export function readFile(file: Blob): LiveCall {
  let over = false, resolve!: (r: Reading) => void, reject!: (e: unknown) => void;
  const result = new Promise<Reading>((a, b) => { resolve = a; reject = b; }), began = performance.now();
  const ask = async (path: string, init?: RequestInit) => {
    const r = await fetch('/api/recording' + path, init).catch(() => null), j = (await r?.json().catch(() => null)) as { job?: string; status?: string; text?: string; confidence?: number | null; segments?: Segment[]; error?: string } | null;
    if (!r?.ok || !j) throw new LiveError(j?.error === 'live_closed' || j?.error === 'too_many' || j?.error === 'no_key' ? j.error : 'not_read');
    return j;
  };
  const read = async (): Promise<Reading> => {
    const { job } = await ask('', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    for (let i = 0, lost = 0; i < 4 && !over; i++) { // the server waits up to 20 seconds each time
      const j = await ask(`?job=${encodeURIComponent(job!)}`).catch(async (e: unknown) => { if (lost++) throw e; await new Promise((r) => setTimeout(r, 1000)); return null; }); // one dropped request is not a failed reading
      if (j?.status === 'done') { const text = signed(j.text); if (!text) throw new LiveError('nothing_seen'); return { text, confidence: j.confidence ?? null, segments: j.segments ?? [], ms: Math.round(performance.now() - began) }; }
      if (j?.status === 'failed') break;
    }
    throw new LiveError('not_read');
  };
  const failed = (e: unknown) => e instanceof LiveError && e.reason === 'not_read' && !over;
  read().catch((e: unknown) => { if (failed(e)) return read(); throw e; }).then(resolve, (e: unknown) => { if (failed(e)) (e as LiveError).file = file; reject(e); });
  return { result, start: () => undefined, done: () => undefined, cancel: () => { if (over) return; over = true; reject(new LiveError('nothing_seen')); } };
}

/** The way in when both live places are taken, or when a network blocks live video. */
export function recordSigning(stream: MediaStream, onSent?: () => void): LiveCall {
  const rec = new MediaRecorder(stream, { mimeType: recordKind(), videoBitsPerSecond: 1_000_000 }), chunks: Blob[] = [], began = performance.now();
  let over = false, sent: LiveCall | null = null, resolve!: (r: Reading) => void, reject!: (e: unknown) => void;
  const result = new Promise<Reading>((a, b) => { resolve = a; reject = b; });
  const stop = () => { if (rec.state !== 'inactive') rec.stop(); }, limit = setTimeout(stop, RECORD_MS);
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = async () => {
    clearTimeout(limit); const ran = performance.now() - began; if (over) return; onSent?.();
    const type = rec.mimeType.split(';')[0]!, file = withDuration(new Uint8Array(await new Blob(chunks).arrayBuffer()), ran); if (over) return;
    sent = readFile(new Blob([file as BlobPart], { type })); sent.result.then(resolve, reject);
  };
  rec.start(1000);
  return { result, start: () => undefined, done: stop, cancel: () => { if (over) return; over = true; stop(); sent?.cancel(); reject(new LiveError('nothing_seen')); } };
}

/** Feed a recorded clip through the same live path a camera uses. */
export function clipTrack(video: HTMLVideoElement): { track: MediaStreamTrack; stop(): void } {
  const c = document.createElement('canvas'); c.width = 640; c.height = 522;
  // The live reading lost the second half of a question when an upright phone picture was sent as it is. So it is sent standing in a wide one, the shape of a webcam.
  const w = Math.min(640, Math.round((522 * video.videoWidth) / video.videoHeight) || 640), g = c.getContext('2d')!; g.fillStyle = '#3a5a7e'; g.fillRect(0, 0, 640, 522);
  const draw = () => g.drawImage(video, (640 - w) / 2, 0, w, 522); draw();
  const iv = setInterval(draw, 33), track = c.captureStream(30).getVideoTracks()[0]!;
  return { track, stop: () => { clearInterval(iv); track.stop(); } };
}
