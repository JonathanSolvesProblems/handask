"""Have Sign-Speak's avatar sign the 56 IRS test questions, and read each with iris.5.glance twice: without and with a topic hint.
An avatar stands in for a person here, so this measures the chain, and says nothing about how well a human signer is read."""
import importlib.util, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
s = importlib.util.spec_from_file_location('m', 'scripts/make-signs.py'); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
HINT = 'A question to the IRS about US taxes: IRS, W-2, W-4, 1040, refund, tax return, deduction, credit, IRA, 401(k), EIN, ITIN.'
Q = json.load(open('eval/test_questions.json', encoding='utf-8')); P = 'eval/test_signed.json'
done = {r['id']: r for r in json.load(open(P, encoding='utf-8'))} if os.path.exists(P) else {}
def read(url, hint=None):
    r = m.wait('/sign/translations/' + m.call('POST', '/sign/translations', {'model': 'iris.5.glance', 'input': {'url': url}, **({'hint': hint} if hint else {})})['id'])
    return r.get('text'), r.get('confidence')
def one(q):
    try:
        g = m.wait('/sign/generations/' + m.call('POST', '/sign/generations', {'model': 'slg.3.md', 'input': {'text': q['question']}, 'avatar': ['v2-subject-1', 'v2-subject-2', 'v2-subject-3'][int(q['id'][3:]) % 3]})['id'])
        if g['status'] != 'completed': return {'id': q['id'], 'error': 'generation ' + g['status']}
        a, ca = read(g['output']['url']); b, cb = read(g['output']['url'], HINT)
        return {'id': q['id'], 'asked': q['question'], 'read': a, 'confidence': ca, 'read_with_hint': b, 'confidence_with_hint': cb}
    except Exception as e: return {'id': q['id'], 'error': str(e)[:200]}
todo = [q for q in Q if q['id'] not in done or done[q['id']].get('error')]
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(one, todo): done[r['id']] = r; json.dump([done[q['id']] for q in Q if q['id'] in done], open(P, 'w', encoding='utf-8'), indent=1, ensure_ascii=False); print(r['id'], r.get('read') or r.get('error'), flush=True)
