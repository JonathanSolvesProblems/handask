// The only file that talks to Sign-Speak. The secret key stays on the server.
const BASE = 'https://api.sign-speak.com/v1';
const key = () => { const k = process.env.SIGNSPEAK_API_KEY; if (!k) throw new NoKeyError(); return k; };
/** A copy of this site without a Sign-Speak key. The page says so instead of blaming the camera or the recording. */
export class NoKeyError extends Error { constructor() { super('SIGNSPEAK_API_KEY is not set'); } }

export class SignSpeakError extends Error {
  status: number; code: string;
  constructor(status: number, code: string) { super(`Sign-Speak answered ${status} (${code})`); this.status = status; this.code = code; }
}

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
  const res = await fetch(BASE + path, {
    method, signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${key()}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) { const j = (await res.json().catch(() => null)) as { error?: { code?: string } } | null; throw new SignSpeakError(res.status, j?.error?.code ?? 'unknown'); }
  return res;
}

export interface LiveSecret { client_secret: { value: string; expires_at: number }; ice_servers: RTCIceServer[] }

/** One live reading session: iris.5.glance for the final text, iris.5.glimpse for the words shown while signing. With a camera, Sign-Speak also watches for the signing to start and stop. */
export async function mintLiveSecret(watch = true): Promise<LiveSecret> {
  const session = {
    modalities: ['slr'],
    slr: { model: 'iris.5.glance', interim: { model: 'iris.5.glimpse', rate_hz: 3 }, ...(watch ? { sign_activity_detection: { enabled: true, autotrigger: true } } : {}) },
  };
  return (await call('POST', '/realtime/client_secrets', { expires_after_seconds: 60, session }, watch ? { 'Sign-Speak-Beta': 'sign-activity-detection' } : {})).json() as Promise<LiveSecret>;
}

export async function openLiveCall(secret: string, offer: string): Promise<{ answer: string; callId: string }> {
  const res = await fetch(BASE + '/realtime/calls', { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/sdp' }, body: offer });
  if (!res.ok) { const j = (await res.json().catch(() => null)) as { error?: { code?: string } } | null; throw new SignSpeakError(res.status, j?.error?.code ?? 'unknown'); }
  const callId = (res.headers.get('Location') ?? '').split('/').pop() ?? '';
  return { answer: await res.text(), callId };
}

export async function endLiveCall(callId: string): Promise<void> {
  if (!/^[\w-]+$/.test(callId)) return;
  const hangUp = () => call('DELETE', `/realtime/calls/${callId}`).catch((e: unknown) => { if (!(e instanceof SignSpeakError && e.status === 404)) throw e; });
  await hangUp().catch(async () => { await new Promise((r) => setTimeout(r, 2000)); await hangUp(); }); // a call that is not hung up keeps costing, so one failure is tried again
}

/** A recorded question, for when both live places are taken. Sign-Speak reads it as a background job, usually in about half a minute. */
export async function sendRecording(bytes: Uint8Array, mime_type: string): Promise<string> {
  return ((await (await call('POST', '/sign/translations', { model: 'iris.5.glance', input: { data: Buffer.from(bytes).toString('base64'), mime_type } })).json()) as { id: string }).id;
}
export interface RecordingReading { status: 'reading' | 'done' | 'failed'; text: string; confidence: number | null; segments: { id: string; text: string }[] }
export async function recordingReading(id: string): Promise<RecordingReading> {
  const j = (await (await call('GET', `/sign/translations/${encodeURIComponent(id)}`)).json()) as { status: string; text?: string | null; confidence?: number | null; segments?: { id: string; text: string }[] | null; error?: { code?: string; message?: string } | null };
  if (j.error) console.error('sign-speak could not read a recording:', j.error.code, j.error.message); // about the file, never about what was signed
  return { status: j.status === 'completed' ? 'done' : j.status === 'queued' || j.status === 'in_progress' ? 'reading' : 'failed', text: j.text?.trim() ?? '', confidence: j.confidence ?? null, segments: (j.segments ?? []).map(({ id, text }) => ({ id, text })) };
}

/** Seconds of signing billed since midnight UTC, and in the last 30 days, read from Sign-Speak's own meter. watched: how long calls with a camera were connected today, which is billed apart from the signing. */
export async function usage(): Promise<{ today: number; watched: number; month: number; monthLimit: number }> {
  const midnight = Math.floor(Date.now() / 86_400_000) * 86_400;
  const j = (await (await call('GET', `/usage?start_time=${midnight}`)).json()) as { data: { line: string | null; input_seconds: number }[]; quota: { input_seconds: { limit_seconds: number; used_seconds: number } } };
  const sum = (line: string | null) => j.data.filter((d) => d.line === line).reduce((a, d) => a + d.input_seconds, 0);
  return { today: sum(null), watched: sum('sign_activity_detection'), month: j.quota.input_seconds.used_seconds, monthLimit: j.quota.input_seconds.limit_seconds };
}

export async function sendFeedback(segment_id: string, rating: 'good' | 'bad', correction?: string): Promise<void> {
  await call('POST', '/feedback', { segment_id, rating, ...(correction ? { correction } : {}) });
}
