"""Make the page's signed clips with Sign-Speak's avatar, then read each one back with iris.5.glance as a check.
Each clip is slowed to 0.85 of its speed first, because the signer goes too fast at full speed. The file that ships is the one that is read back.
Usage: python scripts/make-signs.py [name ...]   Writes public/signs/*.mp4 and data/signs.json. Needs ffmpeg.
       python scripts/make-signs.py --page [name ...]   Makes the short ASL versions of the page's own text: one clip per section, joined from short sentences.
       python scripts/make-signs.py --read       Reads the clips that are already there again, and changes none of them."""
import base64, hashlib, json, os, subprocess, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
KEY = os.environ.get('SIGNSPEAK_API_KEY') or [l.split('=', 1)[1].strip() for l in open('.env', encoding='utf-8') if l.startswith('SIGNSPEAK_API_KEY=')][0]
B = 'https://api.sign-speak.com/v1'; WALL, SPEED, REST = '#3A5A7E', 0.85, 0.9
APP, ASKER, ASKER2 = 'v2-subject-1', 'v2-subject-2', 'v2-subject-3'
CLIPS = {
 'consent-a': (APP, 'The camera will record you. A company will keep the video. Do you agree?'),
 'consent-b': (APP, 'If you use the camera, a company keeps your video. Is that okay?'),
 'consent-c': (APP, 'A company will get your video and keep it. Do you want to continue?'),
 'understand': (APP, 'Did I understand your question?'),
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
# The page's own text in ASL. Long sentences came back wrong, and so did "tax" (as "sex") and "18", so these are short and say it another way. The English on the page is the exact text.
PAGE = {
 'how': ['First, open your camera.', 'Then ask your question in ASL.', 'I will show you a video in ASL.', 'Please check if the video is right.'],
 'tries': ["You don't have a camera?", 'Then choose a question from the list below.', "If you watch one, you agree with the company's rules."],
 'library': ['The IRS made all of these videos.', 'Some of the videos are old.'],
 'unsigned': ['Nobody has answered these questions in ASL yet.', 'If your question is not here, you can add it.'],
 'notice': ['The company will read your ASL and keep the video.', 'The company can share your video with other people.', 'The company can use your video to teach their computer.', 'This website does not keep your video.', "Don't sign your Social Security number.", "Don't share your bank account number.", 'Only adults can use the camera.', "If you press yes, you agree with the company's rules.", "If you don't want that, you can type your question."],
 'privacy': ['The company will read your ASL and keep the video.', 'The company can share your video with other people.', 'The company can use your video to teach their computer.', 'You can type your question instead.', 'This website does not keep your video.', 'This website can make mistakes.', 'Please check if the video is right.'],
 'person': ['You can meet with a person at an IRS office.', 'You need to make an appointment.', 'You need to call three weeks before.', 'The IRS will pay for the interpreter.'],
 'match': ['Does this video answer your question?', 'If not, watch the next video.'],
 'letter': ['Which letter did you get?', 'Please type the number that is on your letter.'],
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
def sign(n, who, text):
    g = wait('/sign/generations/' + call('POST', '/sign/generations', {'model': 'slg.3.md', 'input': {'text': text}, 'avatar': who, 'background': 'solid', 'background_color': WALL})['id'])
    if g['status'] != 'completed': raise RuntimeError(f"{n} {g['status']}")
    fast = f'public/signs/{n}.fast.mp4'; urllib.request.urlretrieve(g['output']['url'], fast)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', fast, '-an', '-vf', f'setpts=PTS/{SPEED}', '-r', '40', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'public/signs/{n}.mp4'], check=True); os.remove(fast)
def one(n):
    who, text = CLIPS[n]; sign(n, who, text)
    if n.startswith('ask-'): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '1.2', '-i', f'public/signs/{n}.mp4', '-frames:v', '1', '-vf', 'crop=ih:ih,scale=400:400', '-c:v', 'libwebp', '-quality', '80', f'public/signs/{n}.webp'], check=True)  # the picture on its button
    return n, {'english': text, 'avatar': who, 'made': time.strftime('%Y-%m-%d'), **read(n)}
def seconds(n): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'public/signs/{n}.mp4']))
def page(name):
    """Each sentence is read back on its own, then they are joined with a short rest between them, and the joined file is read back too."""
    n, at, lines = 'page-' + name, 0.0, []
    for i, text in enumerate(PAGE[name]):
        part = f'{n}.{i}'; sign(part, APP, text); lines.append({'at': round(at, 2), 'english': text, 'read_back': read(part)['read_back']}); at += seconds(part) + REST
    parts = [f'public/signs/{n}.{i}.mp4' for i in range(len(lines))]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *sum((['-i', f] for f in parts), []), '-filter_complex', ''.join(f'[{i}:v]tpad=stop_mode=clone:stop_duration={REST},setsar=1[v{i}];' for i in range(len(parts))) + ''.join(f'[v{i}]' for i in range(len(parts))) + f'concat=n={len(parts)}:v=1[v]', '-map', '[v]', '-r', '30', '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'public/signs/{n}.mp4'], check=True)
    for f in parts: os.remove(f)
    return n, {'english': ' '.join(PAGE[name]), 'avatar': APP, 'made': time.strftime('%Y-%m-%d'), 'lines': lines, **read(n)}
def read(n):
    data = open(f'public/signs/{n}.mp4', 'rb').read()
    r = wait('/sign/translations/' + call('POST', '/sign/translations', {'model': 'iris.5.glance', 'input': {'data': base64.b64encode(data).decode(), 'mime_type': 'video/mp4'}})['id'])
    return {'read_back': r.get('text'), 'confidence': r.get('confidence'), 'read_on': time.strftime('%Y-%m-%d'), 'sha256': hashlib.sha256(data).hexdigest()}
if __name__ == '__main__':
    os.makedirs('public/signs', exist_ok=True); P = 'data/signs.json'
    out = json.load(open(P, encoding='utf-8')) if os.path.exists(P) else {}
    if sys.argv[1:] == ['--read']: names, job = sorted(f[:-4] for f in os.listdir('public/signs') if f.endswith('.mp4')), lambda n: (n, {**out[n], **read(n)})
    elif sys.argv[1:2] == ['--page']: names, job = sys.argv[2:] or list(PAGE), page
    else:
        people = json.load(open('data/people.json', encoding='utf-8')); names, job = sys.argv[1:] or [n for n in CLIPS if n not in people], one
        if real := [n for n in names if n in people]: sys.exit(f"{', '.join(real)}: a real person signs this clip. Take the name out of data/people.json first if the computer signer should replace it.")
    with ThreadPoolExecutor(6) as ex:
        for n, r in ex.map(job, names): out[n] = r; print(n, '|', r.get('english'), '\n    ->', r.get('read_back') or r.get('error'), r.get('confidence') and round(r['confidence'], 2), flush=True); [print('      ', x['english'], '->', x['read_back'], flush=True) for x in r.get('lines', [])]
    json.dump(out, open(P, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    json.dump({k[5:]: [{'at': x['at'], 'english': x['english']} for x in v['lines']] for k, v in out.items() if k.startswith('page-')}, open('data/page_asl.json', 'w', encoding='utf-8'), indent=1)  # what the page shows under the signing
