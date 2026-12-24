// Browsers record WebM without saying how long it is, and Sign-Speak refuses a file whose length it cannot measure.
// This writes the length into the file's Info block. Anything it does not recognise is returned unchanged.
// The length has to come from the last frame, not from a clock. On a busy computer the recorder starts late, and Sign-Speak
// refused every file that said it was 0.9 seconds or more longer than its last frame (results/recording_length.json).
export const size = (b: Uint8Array, at: number) => { // EBML numbers say their own width in the leading zeros of the first byte
  const first = b[at] ?? 0, width = Math.clz32(first) - 23; if (width > 8) return null;
  let value = first & (0xff >> width); let unknown = value === 0xff >> width;
  for (let i = 1; i < width; i++) { const x = b[at + i] ?? 0; value = value * 256 + x; if (x !== 0xff) unknown = false; }
  return { width, value, unknown };
};
export const at = (b: Uint8Array, i: number, id: number[]) => id.every((x, k) => b[i + k] === x);

/** When the last frame is shown, in the file's own time units, or null when the file cannot be followed to its end. */
export function lastFrame(b: Uint8Array, from: number): number | null {
  let cluster = 0, last: number | null = null;
  for (let i = from; i < b.length; ) {
    const w = Math.clz32(b[i] ?? 0) - 23, n = size(b, i + w); if (w > 4 || !n) return null;
    const body = i + w + n.width, group = at(b, i, [0x1f, 0x43, 0xb6, 0x75]) || at(b, i, [0xa0]); // a cluster of frames, or one frame with extras
    if (n.unknown && !group) return null;
    if (at(b, i, [0xe7])) cluster = b.subarray(body, body + n.value).reduce((a, x) => a * 256 + x, 0);
    if (at(b, i, [0xa3]) || at(b, i, [0xa1])) { const t = size(b, body); if (!t) return null; last = Math.max(last ?? 0, cluster + new DataView(b.buffer, b.byteOffset + body + t.width).getInt16(0)); }
    if (at(b, i, [0x9b]) && last != null) last += b.subarray(body, body + n.value).reduce((a, x) => a * 256 + x, 0); // how long the frame before it stays
    i = group ? body : body + n.value;
  }
  return last;
}
const ONE_FRAME = 33;

/** clock: how long the recorder ran, in milliseconds. Only used when the frames cannot be read. */
export function withDuration(b: Uint8Array, clock: number): Uint8Array {
  if (!at(b, 0, [0x1a, 0x45, 0xdf, 0xa3])) return b;
  const head = size(b, 4); if (!head) return b;
  const seg = 4 + head.width + head.value; if (!at(b, seg, [0x18, 0x53, 0x80, 0x67])) return b;
  const s = size(b, seg + 4); if (!s?.unknown) return b; // a finished file already has its length
  for (let i = seg + 4 + s.width; i < Math.min(b.length, 4096); ) {
    const w = Math.clz32(b[i] ?? 0) - 23, n = size(b, i + w); if (w > 4 || !n || n.unknown) return b;
    const body = i + w + n.width, end = body + n.value;
    if (at(b, i, [0x15, 0x49, 0xa9, 0x66])) {
      let scale = 1_000_000;
      for (let k = body; k < end; ) {
        const kw = Math.clz32(b[k] ?? 0) - 23, kn = size(b, k + kw); if (!kn) return b;
        const v = k + kw + kn.width;
        if (at(b, k, [0x44, 0x89])) return b;
        if (at(b, k, [0x2a, 0xd7, 0xb1])) scale = b.subarray(v, v + kn.value).reduce((a, x) => a * 256 + x, 0);
        k = v + kn.value;
      }
      const duration = new Uint8Array(11); duration.set([0x44, 0x89, 0x88]); new DataView(duration.buffer).setFloat64(3, (() => { const f = lastFrame(b, end); return f == null ? (clock * 1_000_000) / scale : f + (ONE_FRAME * 1_000_000) / scale; })());
      const info = new Uint8Array(12); info.set([0x15, 0x49, 0xa9, 0x66, 0x01]); new DataView(info.buffer).setUint32(8, n.value + duration.length);
      const out = new Uint8Array(b.length + 12 - (body - i) + duration.length); let o = 0;
      for (const part of [b.subarray(0, i), info, b.subarray(body, end), duration, b.subarray(end)]) { out.set(part, o); o += part.length; }
      return out;
    }
    i = end;
  }
  return b;
}
