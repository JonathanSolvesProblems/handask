"""Can the page tell when the first video is surely the answer? Fits a rule for it, judges every question with a rule that never saw it
(5-fold cross-validation, 10 repeats), then counts how often the questions it is most sure about are wrong.
Input: results/features.json. Output: results/sure_rule.json"""
import json, numpy as np
D = json.load(open('results/features.json', encoding='utf-8')); y = np.array([bool(d['right']) for d in D])
N = ['score', 'lead_over_second', 'lead_over_third', 'missing_words', 'question_words', 'unsaid', 'for_interpreters', 'other_topic']; X = np.array([[d[n] for n in N] for d in D], float)
def fit(X, y, l2=1.0):
    mu, sd = X.mean(0), X.std(0); A = np.c_[np.ones(len(X)), (X - mu) / sd]; w = np.zeros(A.shape[1])
    for _ in range(60):
        p = 1 / (1 + np.exp(-A @ w)); w -= np.linalg.solve((A.T * (p * (1 - p))) @ A + l2 * np.eye(len(w)), A.T @ (p - y) + l2 * np.r_[0, w[1:]])
    b = w[1:] / sd; return w[0] - b @ mu, b
rng = np.random.RandomState(7); P = np.zeros(len(y))
for _ in range(10):
    f = rng.permutation(len(y)) % 5
    for k in range(5): a, b = fit(X[f != k], y[f != k].astype(float)); P[f == k] += (a + X[f == k] @ b) / 10
o = np.argsort(-P); rows = [{'most_sure': n, 'wrong': int((~y[o[:n]]).sum())} for n in (15, 20, 25, 30, 40, 50, 60, 80, 100)]
out = {'questions': len(y), 'first_video_right': int(y.sum()), 'by_how_sure': rows}
json.dump(out, open('results/sure_rule.json', 'w'), indent=1); print(json.dumps(out))
