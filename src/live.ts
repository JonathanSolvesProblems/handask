// One live reading session. Video goes from this browser straight to Sign-Speak over WebRTC.
// The Handask server only passes the connection details, so it never receives the video.
export interface Segment { id: string; text: string }
export interface Reading { text: string; confidence: number | null; segments: Segment[]; ms: number }
export interface LiveEvents { onReady?: () => void; onWaiting?: () => void; onSigning?: (on: boolean) => void; onWords?: (text: string) => void }
export type LiveFailure = 'live_closed' | 'busy' | 'too_many' | 'no_connection' | 'nothing_seen';
export class LiveError extends Error { reason: LiveFailure; constructor(reason: LiveFailure) { super(reason); this.reason = reason; } }

const post = async (body: object): Promise<Record<string, unknown>> => {
  const r = await fetch('/api/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new LiveError('no_connection');
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new LiveError(j.error === 'live_closed' || j.error === 'too_many' ? j.error : 'no_connection');
  return j;
};

export interface LiveCall { result: Promise<Reading>; start(): void; done(): void; cancel(): void }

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

/** clip: the page says when the signing starts and stops. Otherwise Sign-Speak watches for it. waitMs: how long to stand in Sign-Speak's waiting room, which holds everyone after the first two callers. */
export function readSigning(track: MediaStreamTrack, ev: LiveEvents = {}, { clip = false, waitMs = 20_000 } = {}): LiveCall {
  const pc = new RTCPeerConnection(), dc = pc.createDataChannel('sign-speak-events');
  let end: string | null = null, closed = false, n = 0, settle: ReturnType<typeof setTimeout> | undefined, asked = 0, signing = false, stopping = false;
  const parts: Reading[] = [];
  const timers: ReturnType<typeof setTimeout>[] = []; let waiting: ReturnType<typeof setTimeout> | undefined;
  let resolve!: (r: Reading) => void, reject!: (e: unknown) => void;
  const result = new Promise<Reading>((a, b) => { resolve = a; reject = b; });
  const close = () => {
    if (closed) return; closed = true; clearTimeout(settle); clearTimeout(waiting); timers.forEach(clearTimeout); pc.close();
    if (end) void fetch('/api/live', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ end }) }).catch(() => undefined);
  };
  const fail = (e: unknown) => { if (!closed) { close(); reject(e instanceof LiveError ? e : new LiveError('no_connection')); } };
  const finish = () => {
    if (closed) return;
    if (!parts.length) return fail(new LiveError('nothing_seen'));
    const c = parts.map((p) => p.confidence).filter((x): x is number => x != null);
    const r = { text: parts.map((p) => p.text).join(' '), confidence: c.length ? Math.min(...c) : null, segments: parts.flatMap((p) => p.segments), ms: asked ? Math.round(performance.now() - asked) : 0 };
    close(); resolve(r);
  };
  const send = (type: string) => { if (dc.readyState === 'open') dc.send(JSON.stringify({ type, event_id: `h${++n}` })); };

  dc.onmessage = (e: MessageEvent<string>) => {
    const m = JSON.parse(e.data) as { type: string; state?: string; text?: string; confidence?: number | null; segments?: Segment[]; fatal?: boolean; error?: { code?: string }; session?: { status: string } };
    if (m.type === 'session.waiting') { ev.onWaiting?.(); waiting ??= setTimeout(() => fail(new LiveError('busy')), waitMs); }
    else if (m.type === 'session.admitted' || (m.type === 'session.created' && m.session?.status === 'active')) { clearTimeout(waiting); ev.onReady?.(); timers.push(setTimeout(() => (parts.length ? finish() : fail(new LiveError('nothing_seen'))), 38_000)); }
    else if (m.type === 'sign_activity_detection.activity') { signing = m.state === 'signing'; ev.onSigning?.(signing); if (signing) clearTimeout(settle); else asked = performance.now(); }
    else if (m.type === 'slr.transcript.delta' && m.text) { clearTimeout(settle); ev.onWords?.([...parts.map((p) => p.text), m.text].join(' ')); }
    else if (m.type === 'slr.transcript.done') {
      if (m.text?.trim()) { parts.push({ text: m.text.trim(), confidence: m.confidence ?? null, segments: m.segments ?? [], ms: 0 }); ev.onWords?.(parts.map((p) => p.text).join(' ')); }
      clearTimeout(settle); if (stopping) finish(); else if (!signing) settle = setTimeout(finish, SETTLE_MS);
    } else if (m.type === 'error' && m.fatal) fail(new LiveError(/quota|credits|suspended/.test(m.error?.code ?? '') ? 'live_closed' : /waiting/.test(m.error?.code ?? '') ? 'busy' : 'no_connection'));
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') fail(new LiveError('no_connection')); };

  void (async () => {
    const s = await post({ clip }); if (closed) return;
    pc.setConfiguration({ iceServers: s.ice as RTCIceServer[] });
    pc.addTransceiver('audio', { direction: 'recvonly' }); // Sign-Speak reads audio from the first media section and video from the second
    pc.addTransceiver(track, { direction: 'sendonly' });
    await pc.setLocalDescription(await pc.createOffer());
    await new Promise<void>((r) => { if (pc.iceGatheringState === 'complete') return r(); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') r(); }; timers.push(setTimeout(r, 1200)); });
    if (closed) return;
    const a = await post({ ticket: s.ticket, sdp: pc.localDescription!.sdp }); end = a.end as string;
    if (closed) { void post({ end }).catch(() => undefined); return; }
    await pc.setRemoteDescription({ type: 'answer', sdp: sharpFromTheStart(a.sdp as string) });
    timers.push(setTimeout(() => { if (dc.readyState !== 'open') fail(new LiveError('no_connection')); }, 12_000));
  })().catch(fail);

  return { result, start: () => send('slr.start'), done: () => { if (stopping) return; stopping = true; asked = performance.now(); signing = false; send('slr.stop'); timers.push(setTimeout(finish, 8000)); }, cancel: () => { if (!closed) { close(); reject(new LiveError('nothing_seen')); } } };
}

/** Feed a recorded clip through the same live path a camera uses. */
export function clipTrack(video: HTMLVideoElement): { track: MediaStreamTrack; stop(): void } {
  const c = document.createElement('canvas'); c.width = 640; c.height = Math.round((640 * video.videoHeight) / video.videoWidth) || 455;
  const g = c.getContext('2d')!; const draw = () => g.drawImage(video, 0, 0, c.width, c.height); draw();
  const iv = setInterval(draw, 33), track = c.captureStream(30).getVideoTracks()[0]!;
  return { track, stop: () => { clearInterval(iv); track.stop(); } };
}
