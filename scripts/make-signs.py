"""Make the page's signed clips with Sign-Speak's avatar, then read each one back with iris.5.glance as a check.
Each clip is slowed to 0.85 of its speed first, because a Deaf tester said the signer goes too fast. The file that ships is the one that is read back.
Usage: python scripts/make-signs.py [name ...]   Writes public/signs/*.mp4 and data/signs.json. Needs ffmpeg.
       python scripts/make-signs.py --read       Reads the clips that are already there again, and changes none of them."""
import base64, hashlib, json, os, subprocess, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
KEY = os.environ.get('SIGNSPEAK_API_KEY') or [l.split('=', 1)[1].strip() for l in open('.env', encoding='utf-8') if l.startswith('SIGNSPEAK_API_KEY=')][0]
B = 'https://api.sign-speak.com/v1'; WALL, SPEED = '#3A5A7E', 0.85
APP, ASKER, ASKER2 = 'v2-subject-1', 'v2-subject-2', 'v2-subject-3'
CLIPS = {
 'consent-a': (APP, 'The camera will record you. A company will keep the video. Do you agree?'),
 'consent-b': (APP, 'If you use the camera, a company keeps your video. Is that okay?'),
 'consent-c': (APP, 'A company will get your video and keep it. Do you want to continue?'),
 'choose': (APP, 'Which video is closer to your question?'),
 'none': (APP, 'I did not find a video in ASL that answers that question.'),
 'again': (APP, 'Sorry, I did not understand. Please sign your question again.'),
 'ask-relay-call': (APP, 'Someone called me through VRS. They said I owe the IRS money. What should I do?'),
 'ask-tax-form': (ASKER, 'My old job never sent me my tax form. What do I do?'),
 'ask-cannot-pay': (ASKER, "I can't pay my taxes all at once. What can I do?"),
 'ask-uber': (ASKER2, 'I drive for Uber on weekends. Do I pay tax on that?'),
 'ask-free-help': (ASKER, 'Can I get free help with my taxes?'),
 'ask-passport': (ASKER2, 'How do I renew my passport?'),
}
def call(m, p, body=None):
    r = urllib.request.Request(B + p, method=m, data=json.dumps(body).encode() if body else None, headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'})
    for k in range(4):
        try:
            with urllib.request.urlopen(r, timeout=30) as x: return json.load(x)
        except urllib.error.HTTPError as e:
            if e.code != 429: raise RuntimeError(f'{p} {e.code} {e.read()[:200]}')
            time.sleep(3 * (k + 1))
    raise RuntimeError('rate limited')
def wait(p, limit=150):
    t = time.time()
    while time.time() - t < limit:
        j = call('GET', p)
        if j['status'] in ('completed', 'failed', 'canceled'): return j
        time.sleep(2)
    return {'status': 'timeout'}
def one(n):
    who, text = CLIPS[n]
    g = wait('/sign/generations/' + call('POST', '/sign/generations', {'model': 'slg.3.md', 'input': {'text': text}, 'avatar': who, 'background': 'solid', 'background_color': WALL})['id'])
    if g['status'] != 'completed': return n, {'error': g['status']}
    urllib.request.urlretrieve(g['output']['url'], f'public/signs/{n}.fast.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'public/signs/{n}.fast.mp4', '-an', '-vf', f'setpts=PTS/{SPEED}', '-r', '40', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'public/signs/{n}.mp4'], check=True)
    if n.startswith('ask-'): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '1.2', '-i', f'public/signs/{n}.mp4', '-frames:v', '1', '-vf', 'crop=ih:ih,scale=400:400', '-c:v', 'libwebp', '-quality', '80', f'public/signs/{n}.webp'], check=True)  # the picture on its button
    os.remove(f'public/signs/{n}.fast.mp4'); return n, {'english': text, 'avatar': who, 'made': time.strftime('%Y-%m-%d'), **read(n)}
def read(n):
    data = open(f'public/signs/{n}.mp4', 'rb').read()
    r = wait('/sign/translations/' + call('POST', '/sign/translations', {'model': 'iris.5.glance', 'input': {'data': base64.b64encode(data).decode(), 'mime_type': 'video/mp4'}})['id'])
    return {'read_back': r.get('text'), 'confidence': r.get('confidence'), 'read_on': time.strftime('%Y-%m-%d'), 'sha256': hashlib.sha256(data).hexdigest()}
if __name__ == '__main__':
    os.makedirs('public/signs', exist_ok=True); P = 'data/signs.json'
    out = json.load(open(P, encoding='utf-8')) if os.path.exists(P) else {}
    if sys.argv[1:] == ['--read']: names, job = sorted(f[:-4] for f in os.listdir('public/signs')), lambda n: (n, {**out[n], **read(n)})
    else: names, job = sys.argv[1:] or list(CLIPS), one
    with ThreadPoolExecutor(6) as ex:
        for n, r in ex.map(job, names): out[n] = r; print(n, '|', r.get('english'), '\n    ->', r.get('read_back') or r.get('error'), r.get('confidence') and round(r['confidence'], 2), flush=True)
    json.dump(out, open(P, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
