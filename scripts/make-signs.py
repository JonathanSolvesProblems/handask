"""Make the page's signed clips with Sign-Speak's avatar, then read each one back with iris.5.glance as a check.
Usage: python scripts/make-signs.py [name ...]   Writes public/signs/*.mp4 and data/signs.json"""
import json, os, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
KEY = os.environ.get('SIGNSPEAK_API_KEY') or [l.split('=', 1)[1].strip() for l in open('.env', encoding='utf-8') if l.startswith('SIGNSPEAK_API_KEY=')][0]
B = 'https://api.sign-speak.com/v1'; WALL = '#3E6A5C'
APP, ASKER, ASKER2 = 'v2-subject-1', 'v2-subject-2', 'v2-subject-3'
CLIPS = {
 'hello': (APP, 'Hello. Sign your question. I will find a video that answers it.'),
 'consent-a': (APP, 'The camera will record you. A company will keep the video. Do you agree?'),
 'consent-b': (APP, 'If you use the camera, a company keeps your video. Is that okay?'),
 'consent-c': (APP, 'A company will get your video and keep it. Do you want to continue?'),
 'choose': (APP, 'Which video is closer to your question?'),
 'none': (APP, 'I did not find a video in ASL that answers that question.'),
 'again': (APP, 'Sorry, I did not understand. Please sign your question again.'),
 'ask-relay-call': (ASKER, 'Someone called me on video relay and said I owe the IRS money. What should I do?'),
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
    url = g['output']['url']; urllib.request.urlretrieve(url, f'public/signs/{n}.mp4')
    r = wait('/sign/translations/' + call('POST', '/sign/translations', {'model': 'iris.5.glance', 'input': {'url': url}})['id'])
    return n, {'english': text, 'avatar': who, 'read_back': r.get('text'), 'confidence': r.get('confidence'), 'made': time.strftime('%Y-%m-%d')}
if __name__ == '__main__':
    os.makedirs('public/signs', exist_ok=True); P = 'data/signs.json'
    out = json.load(open(P, encoding='utf-8')) if os.path.exists(P) else {}
    with ThreadPoolExecutor(6) as ex:
        for n, r in ex.map(one, sys.argv[1:] or list(CLIPS)): out[n] = r; print(n, '|', r.get('english'), '\n    ->', r.get('read_back') or r.get('error'), r.get('confidence') and round(r['confidence'], 2), flush=True)
    json.dump(out, open(P, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
