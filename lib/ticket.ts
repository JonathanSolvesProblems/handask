// The Sign-Speak client secret opens one live call. It is sealed before it goes to the browser and opened here again,
// so the call is always placed by this server, which then knows the call id and can hang up on time.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
const k = () => createHash('sha256').update('handask-ticket:' + (process.env.SIGNSPEAK_API_KEY ?? '')).digest();

export function seal(secret: string, ttlMs = 55_000): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k(), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ s: secret, x: Date.now() + ttlMs }), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function open(ticket: string): string | null {
  try {
    const b = Buffer.from(ticket, 'base64url'), d = createDecipheriv('aes-256-gcm', k(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const { s, x } = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')) as { s: string; x: number };
    return Date.now() < x ? s : null;
  } catch { return null; }
}
