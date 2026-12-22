# Where every number comes from

Checked by `python scripts/check_claims.py`, which fails when a number here or in the README stops matching its file.

| Claim | Value | Source |
|---|---|---|
| Signed IRS videos Handask can answer with | 70 | `data/videos.json`, from the IRS list of ASL videos at irs.gov, read December 22, 2026 |
| Questions in the unseen test | 118 | `eval/faq_questions.json`, from irs.gov/faqs |
| Of those, questions a signed video answers | 14 | `eval/faq_key.json`, two labelers |
| Right video ranked first on those | 14 of 14 | `results/search_eval.json`, run "faq, typed, unseen". Ranking and the play rule were frozen before this set was scored (tag eval-freeze-2). The refusal formula came later and changes neither |
| Wrong video played on those | 0 | same run |
| Questions with no signed answer where one was played anyway | 3 of 101 | same run |
| Refusals with the formula, cross-validated | 112 of 190 | `results/refusal_cv.json` |
| Refusals with the score alone | 87 of 190 | `results/refusal_cv.json` |
| IRS written questions checked | 174 | 118 FAQ questions and 56 Interactive Tax Assistant questions |
| Of those, answered by a signed video | 30 | both answer keys; 4 more are disputed between the labelers |
| Signed test questions that reach the right video | 13 of 16 | `results/search_eval.json`, run "ita, signed, no hint". Signed by Sign-Speak's computer signer, not a person. The refusal formula was fitted on typed versions of the same questions, among others; with the score alone it was 12 of 16 |
| Same questions typed | 16 of 16 | same file, run "ita, typed, seen" |
| Keyword search, right video first on the same unseen questions | 10 of 14 | `results/baseline.json`, BM25 over titles and scripts of the same 70 videos. All 14 are in its first three |
| Keyword search returns a video when none answers | 101 of 101 | same run |
| Keyword search, right video first on the signed questions | 8 of 16 | same file, run "ita, signed" |
| Handask, right video first on the signed questions | 12 of 16 | `results/search_eval.json`, run "ita, signed, no hint" |

IRS.gov's own search is not compared: its robots.txt asks scripts to stay out of the search pages.
