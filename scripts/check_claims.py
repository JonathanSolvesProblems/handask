"""Fails when the words and the data disagree.

1. Every number in devpost/sources.md is recomputed from the committed files.
2. README.md, index.html and devpost/*.md may not contain a retired or untrue claim.
Run: python scripts/check_claims.py
"""
import glob, json, re, sys

J = lambda p: json.load(open(p, encoding='utf-8'))
T = lambda p: open(p, encoding='utf-8').read()
bad = []

videos = J('data/videos.json'); runs = {r['name']: r for r in J('results/search_eval.json')['runs']}
faq, ita = J('eval/faq_key.json')['labels'], J('eval/test_key.json')['labels']
cv, gap = J('results/refusal_cv.json'), J('data/gap.json')
un, si, ty = runs['faq, typed, unseen'], runs['ita, signed, no hint'], runs['ita, typed, seen']
base = {(r['engine'], r['set']): r for r in J('results/baseline.json')['runs']}; kw, kws = base['titles and scripts', 'faq, typed'], base['titles and scripts', 'ita, signed']
has = lambda ks: sum(bool(k['answers']) and not k['disputed'] for k in ks)
reach = lambda r: r['played_right'] + r['choice_with_answer']

facts = {
    'Signed IRS videos Handask can answer with': f"{len(videos)}",
    'Questions in the unseen test': f"{len(faq)}",
    'Of those, questions a signed video answers': f"{has(faq)}",
    'Right video ranked first on those': f"{un['first']} of {un['answerable']}",
    'Wrong video played on those': f"{un['played_wrong']}",
    'Questions with no signed answer where one was played anyway': f"{un['un_played']} of {un['unanswerable']}",
    'Refusals with the formula, cross-validated': f"{cv['formula_cross_validated']['refused_with_no_answer']} of {cv['formula_cross_validated']['no_answer']}",
    'Refusals with the score alone': f"{cv['score_alone']['refused_with_no_answer']} of {cv['score_alone']['no_answer']}",
    'IRS written questions checked': f"{len(faq) + len(ita)}",
    'Of those, answered by a signed video': f"{has(faq) + has(ita)}",
    'Signed test questions that reach the right video': f"{reach(si)} of {si['answerable']}",
    'Keyword search, right video first on the same unseen questions': f"{kw['first']} of {kw['answerable']}",
    'Keyword search returns a video when none answers': f"{kw['un_returns_something']} of {kw['unanswerable']}",
    'Keyword search, right video first on the signed questions': f"{kws['first']} of {kws['answerable']}",
    'Handask, right video first on the signed questions': f"{si['first']} of {si['answerable']}",
    'Same questions typed': f"{reach(ty)} of {ty['answerable']}",
}
rows = {m[1].strip(): m[2].strip() for m in re.finditer(r'^\| ([^|]+) \| ([^|]+) \|', T('devpost/sources.md'), re.M)}
for name, value in facts.items():
    if rows.get(name) != value: bad.append(f'sources.md says "{rows.get(name)}" for "{name}", the files say "{value}"')
for name, value in re.findall(r'^\| ([^|]+) \| ([^|]+) \|', T('README.md').split('## Results')[1].split('## Limits')[0], re.M):
    if name.strip() not in {'Claim', '---'} and facts.get(name.strip()) != value.strip(): bad.append(f'README.md says "{value}" for "{name}", the files say "{facts.get(name.strip())}"')
lib = J('data/library.json')
for text in (f"compares the question with {len(lib['passages'])} passages", f"has {len(videos)} videos in ASL"):
    if text not in T('README.md'): bad.append(f'README.md should say "{text}"')
for name in rows.keys() - facts.keys() - {'Claim', '---'}: bad.append(f'sources.md has a row nothing checks: "{name}"')

# The page builds its own counts from the same files, so only the raw figures are compared here.
if gap['asked'] != len(faq) + len(ita): bad.append(f"data/gap.json counts {gap['asked']} questions, the keys hold {len(faq) + len(ita)}")
if gap['signed'] != has(faq) + has(ita): bad.append(f"data/gap.json says {gap['signed']} are signed, the keys say {has(faq) + has(ita)}")

# The refusal formula in the server must be the one that was measured.
src = T('lib/match.ts'); f = cv['formula']
live = [float(x) for x in re.search(r'REFUSE = \{ start: ([-\d.]+), score: ([-\d.]+), lead: ([-\d.]+), missing: ([-\d.]+), words: ([-\d.]+)', src).groups()]
if live != [f['start'], f['score'], f['lead_over_third'], f['missing_words'], f['question_words']]: bad.append('the refusal numbers in lib/match.ts are not the ones in results/refusal_cv.json')

# Every clip on the page must have been read back, and none that was read wrongly may be shipped.
signs = J('data/signs.json')
for p in glob.glob('public/signs/*.mp4'):
    n = re.split(r'[\\/]', p)[-1][:-4]
    if not signs.get(n, {}).get('read_back') or signs[n].get('used') is False: bad.append(f'{n}.mp4 is shipped without a good read-back')

BANNED = {
    r'\bAI agent\b|\bagentic\b|\bour agent\b': 'nothing here is an agent',
    r'\bthe first\b[^.]{0,40}\b(sign|ASL|Deaf)': 'being first cannot be shown',
    r'hearing[- ]impaired': 'use Deaf or hard of hearing',
    r'break(s|ing)? (down )?barriers': 'a phrase many Deaf readers object to',
    r'replac\w+ (an |the )?interpreter': 'Handask does not replace an interpreter',
    r'tested (by|with) (a )?Deaf': 'no Deaf person has tested it yet',
    r'\d+% accura': 'accuracy is reported as counts, with the set named',
    r'[\u2014\u2013]': 'no long dashes',
}
for p in ['README.md', 'index.html', 'src/main.ts', *glob.glob('devpost/*.md')]:
    try: text = T(p)
    except FileNotFoundError: continue
    for pat, why in BANNED.items():
        for m in re.finditer(pat, text, re.I): bad.append(f'{p}: "{text[max(0, m.start() - 20):m.end() + 20]!r}" ({why})')

for b in bad: print('FAIL', b)
print(f'{len(facts)} facts recomputed, {len(bad)} problems'); sys.exit(1 if bad else 0)
