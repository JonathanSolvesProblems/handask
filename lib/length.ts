// How long a video file is, read from its frames as well as from what it says about itself. The longest of those counts, because Sign-Speak bills by length and a written duration is easy to fake.
import { at, lastFrame, size } from '../src/webm.ts';

/** Seconds, or null when the file cannot be measured. Such a file is not sent. */
export function videoSeconds(b: Uint8Array): number | null {
  try { const s = at(b, 0, [0x1a, 0x45, 0xdf, 0xa3]) ? webm(b) : mp4(b); return s != null && Number.isFinite(s) && s > 0 ? s : null; } catch { return null; }
}

function webm(b: Uint8Array): number | null {
  const head = size(b, 4); if (!head || head.unknown) return null;
  const seg = 4 + head.width + head.value; if (!at(b, seg, [0x18, 0x53, 0x80, 0x67])) return null;
  const s = size(b, seg + 4); if (!s) return null;
  const from = seg + 4 + s.width; if (!s.unknown && from + s.value < b.length) return null; // something follows the video
  let scale = 1_000_000, said = 0;
  for (let i = from; i < b.length && !at(b, i, [0x1f, 0x43, 0xb6, 0x75]); ) {
    const w = Math.clz32(b[i] ?? 0) - 23, n = size(b, i + w); if (w > 4 || !n || n.unknown) return null;
    const body = i + w + n.width, end = body + n.value;
    if (at(b, i, [0x15, 0x49, 0xa9, 0x66])) for (let k = body; k < end; ) {
      const kw = Math.clz32(b[k] ?? 0) - 23, kn = size(b, k + kw); if (!kn) return null; const v = k + kw + kn.width;
      if (at(b, k, [0x2a, 0xd7, 0xb1])) scale = b.subarray(v, v + kn.value).reduce((a, x) => a * 256 + x, 0);
      if (at(b, k, [0x44, 0x89])) { const d = new DataView(b.buffer, b.byteOffset + v); said = Math.max(said, kn.value === 4 ? d.getFloat32(0) : d.getFloat64(0)); }
      k = v + kn.value;
    }
    i = end;
  }
  const last = lastFrame(b, from); return last == null ? null : (Math.max(last, said) * scale) / 1e9;
}

/** Phones record MP4, often in fragments, where the length is only in the frames. */
function mp4(b: Uint8Array): number | null {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), scales = new Map<number, number>(), usual = new Map<number, number>(), pieces = new Map<number, number>(); let longest = 0, movie = 0, track = 0;
  const long = (o: number) => Number(d.getBigUint64(o));
  const walk = (from: number, to: number): void => {
    let start = 0, each = 0, run = 0; // of one track fragment
    for (let i = from; i + 8 <= to; ) {
      let n = d.getUint32(i), h = 8; const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
      if (n === 1) { n = long(i + 8); h = 16; } else if (n === 0) n = to - i; if (n < h || i + n > to) throw new Error('not whole');
      const o = i + h, v = b[o]!, flags = d.getUint32(o) & 0xffffff;
      if (/^(moov|trak|mdia|minf|stbl|moof|traf|mvex|edts)$/.test(type)) walk(o, i + n);
      else if (type === 'tkhd') track = d.getUint32(o + (v ? 20 : 12));
      else if (type === 'mvhd' || type === 'mdhd') { const scale = d.getUint32(o + (v ? 20 : 12)), len = v ? long(o + 24) : d.getUint32(o + 16); if (!scale) throw new Error('no clock'); if (type === 'mdhd') scales.set(track, scale); else movie = scale; if (len !== 0xffffffff && len !== 0xffffffffffffffff) longest = Math.max(longest, len / scale); }
      else if (type === 'elst') { for (let k = 0, p = o + 8, c = d.getUint32(o + 4), sum = 0; k < c; k++, p += v ? 20 : 12) { sum += v ? long(p) : d.getUint32(p); if (movie) longest = Math.max(longest, sum / movie); } }
      else if (type === 'stts') { let sum = 0; for (let k = 0, c = d.getUint32(o + 4); k < c; k++) sum += d.getUint32(o + 8 + k * 8) * d.getUint32(o + 12 + k * 8); longest = Math.max(longest, sum / (scales.get(track) ?? 1)); }
      else if (type === 'trex') usual.set(d.getUint32(o + 4), d.getUint32(o + 12));
      else if (type === 'tfhd') { track = d.getUint32(o + 4); start = pieces.get(track) ?? 0; run = 0; each = flags & 8 ? d.getUint32(o + 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0)) : usual.get(track) ?? 0; }
      else if (type === 'tfdt') start = v ? long(o + 4) : d.getUint32(o + 4);
      else if (type === 'trun') {
        const c = d.getUint32(o + 4), wide = [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length * 4; let p = o + 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
        if (flags & 0x100) for (let k = 0; k < c; k++, p += wide) run += d.getUint32(p); else run += c * each;
        pieces.set(track, Math.max(pieces.get(track) ?? 0, start + run)); longest = Math.max(longest, (start + run) / (scales.get(track) ?? 1));
      }
      i += n;
    }
  };
  walk(0, b.length); return longest;
}
