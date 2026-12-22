"""List the IRS's own questions that no signed video answers, from the two-labeler key. Writes data/gap.json."""
import json
Q = {q['id']: q for q in json.load(open('eval/test_questions.json', encoding='utf-8'))}
K = json.load(open('eval/test_key.json', encoding='utf-8'))['labels']
none = [k['id'] for k in K if not k['answers'] and not k['disputed']]
out = {'source': 'https://www.irs.gov/help/ita', 'read': '2026-12-22', 'asked': len(K), 'signed': sum(bool(k['answers']) for k in K), 'disputed': sum(k['disputed'] for k in K),
       'questions': [{'text': Q[i]['question'], 'page': Q[i]['source']} for i in none]}
json.dump(out, open('data/gap.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False); print(out['asked'], out['signed'], out['disputed'], len(none))
