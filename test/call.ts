import { readSigning } from '../src/live.ts';
/** readSigning() with a stand-in for the browser's call, so the events and the clock are ours. */
export async function call(t: { mock: { timers: { enable(o: object): void; tick(ms: number): void } } }) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent: string[] = [], dc = { readyState: 'open', send: (s: string) => sent.push((JSON.parse(s) as { type: string }).type), onmessage: (_: { data: string }) => {} };
  const fake = { createDataChannel: () => dc, close() {}, setConfiguration() {}, addTransceiver() {}, createOffer: async () => ({}), setLocalDescription: async () => {}, setRemoteDescription: async () => {}, iceGatheringState: 'complete', localDescription: { sdp: '' }, connectionState: 'connected', onconnectionstatechange: () => {} };
  const g = globalThis as unknown as Record<string, unknown>, before = [g.RTCPeerConnection, g.fetch];
  g.RTCPeerConnection = function () { return fake; }; g.fetch = async () => ({ ok: true, json: async () => ({ ice: [], ticket: 't', sdp: '', end: 'e' }) });
  const seen: boolean[] = [], live = readSigning({} as MediaStreamTrack, { onSigning: (on) => seen.push(on) });
  live.result.catch(() => undefined);
  const turn = (state: string) => { fake.connectionState = state; fake.onconnectionstatechange(); };
  return { live, sent, seen, turn, say: (m: object) => dc.onmessage({ data: JSON.stringify(m) }), tick: (ms: number) => t.mock.timers.tick(ms), restore: () => { [g.RTCPeerConnection, g.fetch] = before; } };
}
export const act = (state: string) => ({ type: 'sign_activity_detection.activity', state }), delta = (text: string) => ({ type: 'slr.transcript.delta', text }), final = (text: string) => ({ type: 'slr.transcript.done', text, confidence: 0.9, segments: [] });
