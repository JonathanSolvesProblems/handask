"""Where to refuse. Fits a three-number formula on all labeled questions, and reports it by 5-fold cross-validation (10 repeats),
so every question is judged by a formula that never saw it. Input: results/features.json. Output: results/refusal_cv.json and data/rules.json"""
import json, numpy as np
D = json.load(open('results/features.json', encoding='utf-8')); y = np.array([bool(d['answers']) for d in D]); src = np.array([d['set'] for d in D])
N = ['score', 'other_topic', 'missing_words']; X = np.array([[d[n] for n in N] for d in D], float)
def fit(X, y, l2=1.0):
    mu, sd = X.mean(0), X.std(0); A = np.c_[np.ones(len(X)), (X - mu) / sd]; w = np.zeros(A.shape[1])
    for _ in range(60):
        p = 1 / (1 + np.exp(-A @ w)); w -= np.linalg.solve((A.T * (p * (1 - p))) @ A + l2 * np.eye(len(w)), A.T @ (p - y) + l2 * np.r_[0, w[1:]])
    b = w[1:] / sd; return w[0] - b @ mu, b
rng = np.random.RandomState(7); P = np.zeros(len(y))
for _ in range(10):
    f = rng.permutation(len(y)) % 5
    for k in range(5): a, b = fit(X[f != k], y[f != k].astype(float)); P[f == k] += (a + X[f == k] @ b) / 10
KEEP = 0.98  # 0.95 refused more questions without an answer, but wrongly refused 5 of the 16 signed ones that have one, against 3
page = np.array([bool(d['only_written']) for d in D])  # the closest page is about something no video covers, see ONLY_WRITTEN in lib/match.ts
def report(s, extra=False):
    t = np.quantile(s[y], 1 - KEEP); r = (s < t) | (page & extra)
    return {'refused_with_no_answer': int((r & ~y).sum()), 'no_answer': int((~y).sum()), 'refused_with_answer': int((r & y).sum()), 'has_answer': int(y.sum()), 'by_set': {k: [int((r & ~y & (src == k)).sum()), int((~y & (src == k)).sum())] for k in ('dev', 'faq', 'ita')}}
a, b = fit(X, y.astype(float)); full = a + X @ b; line = float(np.quantile(full[y], 1 - KEEP))
out = {'keep_answerable': KEEP, 'score_alone': report(X[:, 0]), 'formula_cross_validated': report(P), 'and_the_only_written_rule': report(P, True), 'formula': {'start': round(float(a - line), 3), **{n: round(float(v), 4) for n, v in zip(N, b)}}, 'rule': 'refuse when the formula is below 0'}
json.dump(out, open('results/refusal_cv.json', 'w'), indent=1); json.dump({'made_by': 'scripts/fit-refusal.py', 'refuse': out['formula']}, open('data/rules.json', 'w'), indent=1); print(json.dumps(out, indent=1))
