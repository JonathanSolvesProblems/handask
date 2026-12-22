"""List the questions the IRS answers in writing and in no signed video, from the two-labeler keys. Writes data/gap.json."""
import json
J = lambda p: json.load(open(p, encoding='utf-8'))
SETS = [('eval/faq_questions.json', 'eval/faq_key.json', 'IRS FAQ'), ('eval/test_questions.json', 'eval/test_key.json', 'IRS tax assistant')]
asked = signed = disputed = 0; none = []
for qs, ks, name in SETS:
    Q = {q['id']: q for q in J(qs)}
    for k in J(ks)['labels']:
        asked += 1; disputed += k['disputed']; signed += bool(k['answers']) and not k['disputed']
        if not k['answers'] and not k['disputed']: none.append({'text': Q[k['id']]['question'], 'page': Q[k['id']]['source'], 'from': name})
# Short questions first: they are the ones people ask in one breath, and the easiest to read.
none.sort(key=lambda q: len(q['text']))
out = {'sources': ['https://www.irs.gov/faqs', 'https://www.irs.gov/help/ita'], 'read': '2026-12-22', 'asked': asked, 'signed': signed, 'disputed': disputed, 'questions': none}
json.dump(out, open('data/gap.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(asked, 'asked,', signed, 'signed,', disputed, 'disputed,', len(none), 'not signed')
