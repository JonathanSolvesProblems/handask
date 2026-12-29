"""Fails when the words and the data disagree.

1. Every number in devpost/sources.md and in the README results tables is recomputed from the committed files, and so are the README sentences listed below.
2. README.md, index.html and devpost/*.md may not contain a retired or untrue claim.
Run: python scripts/check_claims.py
"""
import glob, hashlib, json, re, sys

J = lambda p: json.load(open(p, encoding='utf-8'))
T = lambda p: open(p, encoding='utf-8').read()
bad = []

videos = J('data/videos.json'); runs = {r['name']: r for r in J('results/search_eval.json')['runs']}
faq, ita = J('eval/faq_key.json')['labels'], J('eval/test_key.json')['labels']
cv, gap = J('results/refusal_cv.json'), J('data/gap.json'); sure = next(r for r in J('results/sure_rule.json')['by_how_sure'] if r['most_sure'] == 50)
un, si, ty = runs['faq, typed, unseen'], runs['ita, signed, no hint'], runs['ita, typed, seen']
base = {(r['engine'], r['set']): r for r in J('results/baseline.json')['runs']}; kw, kws, kwt = base['titles and scripts', 'faq, typed'], base['titles and scripts', 'ita, signed'], base['titles and scripts', 'ita, typed']
topics = J('data/topics.json')['topics']; tax = [t for t in topics if '/taxtopics/' in t['page']]; links = J('results/topic_links.json')
new, now, pages, kwn = J('results/new_questions_frozen.json')['score'], J('results/new_questions.json')['score'], J('results/new_questions_pages.json')['pages'], base['titles and scripts', 'new, typed']
has = lambda ks: sum(bool(k['answers']) and not k['disputed'] for k in ks)
lib = J('data/library.json'); no_times = {p['v'] for p in lib['passages']} - {p['v'] for p in lib['passages'] if p['t'] is not None}; f = cv['formula_cross_validated']

live = J('results/live_camera.json'); seen = J('results/views.json')['videos']
nolist, presses = J('results/new_questions_no_list.json'), J('results/sample_presses.json')
live_misses = lambda clips: sum(not r['right'] for r in live['readings'] if r['clip'] in clips)
facts = {
    'Signed IRS videos in the library': f"{len(videos)}",
    'Videos published in 2018 or earlier': f"{sum(v['published'] < '2019' for v in videos)}",
    'Videos that can start at the matching moment': f"{len(videos) - len(no_times)}",
    'IRS written questions checked': f"{len(faq) + len(ita)}",
    'Of those, answered by a signed video': f"{has(faq) + has(ita)}",
    'New questions with a signed answer, right video first': f"{new['first']} of {new['has_answer']}",
    'New questions with a signed answer that Handask refuses by mistake': f"{new['refused_wrongly']} of {new['has_answer']}",
    'New questions with no signed answer that Handask refuses': f"{new['refused']} of {new['no_answer']}",
    'Keyword search on the same questions, right video first': f"{kwn['first']} of {kwn['answerable']}",
    'Keyword search returns a video for those': f"{kwn['un_returns_something']} of {kwn['unanswerable']}",
    'Written IRS pages it linked that both agents call right': f"{sum(p['labels'] == ['yes', 'yes'] for p in pages)} of {len(pages)}",
    'The same 77 questions today': f"{now['refused']} of {now['no_answer']}",
    'Of the 174, in the FAQ': f"{len(faq)}",
    'Right video first on the FAQ questions that have one': f"{un['first']} of {un['answerable']}",
    'Keyword search, right video first on the same questions': f"{kw['first']} of {kw['answerable']}",
    'Keyword search, right video in the first three on the same questions': f"{kw['top3']} of {kw['answerable']}",
    'Signed questions, right video first': f"{si['first']} of {si['answerable']}",
    'Signed questions, right video in the first three': f"{si['top3']} of {si['answerable']}",
    'Signed questions wrongly refused': f"{si['refused_wrongly']} of {si['answerable']}",
    'Keyword search, right video first on the signed questions': f"{kws['first']} of {kws['answerable']}",
    'Keyword search, right video first on those typed questions': f"{kwt['first']} of {kwt['answerable']}",
    'Keyword search, right video in the first three on those typed questions': f"{kwt['top3']} of {kwt['answerable']}",
    'Same questions typed, right video first': f"{ty['first']} of {ty['answerable']}",
    'IRS questions with no signed answer that Handask refuses': f"{f['by_set']['faq'][0] + f['by_set']['ita'][0]} of {f['by_set']['faq'][1] + f['by_set']['ita'][1]}",
    'Practice questions with no signed answer that Handask refuses': f"{f['by_set']['dev'][0]} of {f['by_set']['dev'][1]}",
    'Questions with a signed answer that it refuses by mistake': f"{f['refused_with_answer']} of {f['has_answer']}",
    'Wrong first videos among the 50 questions a "surely the answer" rule was surest about': f"{sure['wrong']} of {sure['most_sure']}",
    'IRS pages compared with each question': f"{len(topics)}",
    'Of the 120 Tax Topics, with no signed video': f"{sum(t['videos'] == [] for t in tax)}",
    'Questions with no signed answer that the second refusal rule adds': f"{cv['and_the_only_written_rule']['refused_with_no_answer'] - f['refused_with_no_answer']} of {f['no_answer']}",
    'IRS letters and forms known by number': f"{len(J('data/notices.json')['pages'])}",
    'Questions about a written IRS topic that get the right page': f"{links['right_page']} of {links['questions']}",
    'The same questions, sent to another page': f"{links['wrong_page']} of {links['questions']}",
    'Off-topic questions that get a page they should not': f"{links['linked_for_nothing']} of {links['off_topic']}",
    'Keyword search returns a video when none answers': f"{kw['un_returns_something']} of {kw['unanswerable']}",
    'Times the middle one of the 71 videos was watched': f"{seen[len(seen) // 2]['views']:,}",
    'Times the most watched one, about scams on video relay, was watched': f"{seen[0]['views']:,}",
    'Live readings that led to the right video or refusal': f"{sum(r['right'] for r in live['readings'])} of {len(live['readings'])}",
}
rows = {m[1].strip(): m[2].strip() for m in re.finditer(r'^\| ([^|]+) \| ([^|]+) \|', T('devpost/sources.md'), re.M)}
for name, value in facts.items():
    if rows.get(name) != value: bad.append(f'sources.md says "{rows.get(name)}" for "{name}", the files say "{value}"')
for name, value in re.findall(r'^\| ([^|]+) \| ([^|]+) \|', T('README.md').split('## Results')[1].split('## Limits')[0], re.M):
    if name.strip() not in {'Claim', '---'} and facts.get(name.strip()) != value.strip(): bad.append(f'README.md says "{value}" for "{name}", the files say "{facts.get(name.strip())}"')
for text in (f"{sum(r['right'] for r in live['readings'])} of {len(live['readings'])} live readings led to the right video or the right refusal", f"compares the question with {len(lib['passages'])} passages", f"which leaves {len(videos)} for Handask", f"compares the question with {len(topics)} IRS pages: the {len(tax)} Tax Topics, and {len(topics) - len(tax)} pages I added", f"Handask now refuses {now['refused']} of the {now['no_answer']} and gets {now['first']} of the {now['has_answer']} right", f"it stops {cv['and_the_only_written_rule']['refused_with_no_answer'] - f['refused_with_no_answer']} more wrong videos", f"It knows {len(J('data/notices.json')['pages'])} letters and forms by number", f"were written by AI from the scripts, and {sum(q['group'] in ('out-gov', 'out-other') for q in J('eval/dev_questions.json'))} of those {f['by_set']['dev'][1]} are not about tax", f"Of the 50 questions it was surest about, the first video was wrong for {sure['wrong']}.", f"For {sum(f['by_set'][k][1] - f['by_set'][k][0] for k in ('faq', 'ita'))} of {sum(f['by_set'][k][1] for k in ('faq', 'ita'))} IRS questions with no signed answer", f"{sum(bool(v.get('caution')) and not v.get('expired') for v in videos)} others carry a note", f"The IRS lists {len(videos) + 4} tax videos in ASL", f"Half of the {len(videos)} have {facts['Times the middle one of the 71 videos was watched']} views or fewer", f"The most watched, with {facts['Times the most watched one, about scams on video relay, was watched']}, is the one about relay scams", f"{facts['Videos published in 2018 or earlier']} of the {len(videos)} were published in 2018 or earlier", f"**{len(no_times)} videos start at the beginning,**", f"**It knows {len(faq) + len(ita)} questions the IRS answers in writing.**", f"stops after {int(re.search(r'READ_MS = ([0-9_]+)', T('src/live.ts'))[1]) // 1000} seconds", f"{len(ita)} questions from the IRS's online tax assistant, signed by the computer signer and read by IRIS 5. {si['answerable']} have a signed answer: {ty['first']} right first when typed, {si['first']} when signed. {si['unanswerable']} have none: it refused {ty['refused']} when typed and {si['refused']} when signed", f"Without the list it is still {nolist['first']} of {nolist['has_answer']}, and {nolist['refused']} of {nolist['no_answer']}", f"{live_misses(('ask-w2', 'ask-cannot-pay'))} were on the missing W-2", f"{presses['right']} of {presses['runs']} ended", f"{presses['read_again']} of them after the clip was read again"):
    if text not in T('README.md'): bad.append(f'README.md should say "{text}"')
for name in rows.keys() - facts.keys() - {'Claim', '---'}: bad.append(f'sources.md has a row nothing checks: "{name}"')

# The page builds its own counts from the same files, so only the raw figures are compared here.
if gap['asked'] != len(faq) + len(ita): bad.append(f"data/gap.json counts {gap['asked']} questions, the keys hold {len(faq) + len(ita)}")
if gap['signed'] != has(faq) + has(ita): bad.append(f"data/gap.json says {gap['signed']} are signed, the keys say {has(faq) + has(ita)}")

# The rule the server uses must be the one that was measured.
if J('data/rules.json')['refuse'] != cv['formula']: bad.append('data/rules.json is not the formula in results/refusal_cv.json')
if any(v.get('expired') for v in videos if v['id'] in {i for q in J('data/written.json') for i in (q['videos'] or [])}): bad.append('an expired video is listed as an answer')

# Every clip on the page must have been read back, and none that was read wrongly may be shipped.
signs = J('data/signs.json')
for p in glob.glob('public/signs/*.mp4'):
    if re.search(rb'com\.apple|\xa9xyz|location|\+\d\d\.\d{3,}', open(p, 'rb').read()): bad.append(f'{p} holds the place it was filmed')
for p in glob.glob('public/signs/*.mp4'):
    n = re.split(r'[\\/]', p)[-1][:-4]
    if not signs.get(n, {}).get('read_back') or signs[n].get('used') is False: bad.append(f'{n}.mp4 is shipped without a good read-back')
    elif signs[n].get('sha256') != hashlib.sha256(open(p, 'rb').read()).hexdigest(): bad.append(f'{n}.mp4 changed after it was read back, run python scripts/make-signs.py --read')

# The page shows the English of each sentence while it is signed, so both files must hold the same sentences, and each one must have been read back.
page_asl = J('data/page_asl.json')
for name, lines in page_asl.items():
    made = signs.get('page-' + name, {}).get('lines', [])
    if [(x['at'], x['english']) for x in made] != [(x['at'], x['english']) for x in lines] or not all(x.get('read_back') for x in made): bad.append(f'the page text "{name}" is not the one that was signed and read back')
if any(re.search(r'\btax', x['english'], re.I) for lines in page_asl.values() for x in lines): bad.append('the page text uses the sign for tax, which came back wrong')

BANNED = {
    r'\bAI agent\b|\bagentic\b|\bour agent\b': 'nothing here is an agent',
    r'\bthe first (?!three|two)[^.|]{0,40}\b(sign|ASL|Deaf)': 'being first cannot be shown',
    r'hearing[- ]impaired': 'use Deaf or hard of hearing',
    r'break(s|ing)? (down )?barriers': 'a phrase many Deaf readers object to',
    r'replac\w+ (an |the )?interpreter': 'Handask does not replace an interpreter',
    r'tested (by|with) Deaf|Deaf testers\b': 'say how many people tried it, and how often',
    r'no Deaf person has (tried|tested)': 'out of date',
    r'wrote no test questions': 'AI wrote the practice questions',
    r'about 15 seconds': 'reading an upload takes about half a minute',
    r'\d+% accura': 'accuracy is reported as counts, with the set named',
    r'[\u2014\u2013]': 'no long dashes',
}
for p in ['README.md', 'index.html', 'src/main.ts', *glob.glob('devpost/*.md')]:
    try: text = re.sub(r'https?://[^\s)"\']+', '', T(p)) # the wording rules are for my words, not for other people's web addresses
    except FileNotFoundError: continue
    for pat, why in BANNED.items():
        for m in re.finditer(pat, text, re.I): bad.append(f'{p}: "{text[max(0, m.start() - 20):m.end() + 20]!r}" ({why})')

for b in bad: print('FAIL', b)
print(f'{len(facts)} facts recomputed, {len(bad)} problems'); sys.exit(1 if bad else 0)
