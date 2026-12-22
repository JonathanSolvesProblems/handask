# Where every number comes from

Checked by `python scripts/check_claims.py`, which fails when a number here or in the README stops matching its file.

| Claim | Value | Source |
|---|---|---|
| Signed IRS videos in the library | 70 | `data/videos.json`, from the IRS list of ASL videos at irs.gov, read December 22, 2026 |
| Videos published in 2018 or earlier | 24 | same file, publish dates from YouTube |
| Videos that can start at the matching moment | 57 | `data/library.json`. The other 13 have no captions to take times from |
| IRS written questions checked | 174 | 118 FAQ questions and 56 Interactive Tax Assistant questions |
| Of those, answered by a signed video | 30 | both answer keys, two labelers. 4 more are disputed between them |
| Questions in the unseen test | 118 | `eval/faq_questions.json`, from irs.gov/faqs |
| Right video first on the unseen questions that have one | 14 of 14 | `results/search_eval.json`, run "faq, typed, unseen". Ranking was frozen before this set was scored (tag eval-freeze-2) |
| Keyword search, right video first on the same questions | 10 of 14 | `results/baseline.json`, BM25 over titles and scripts of the same videos. All 14 are in its first three |
| Signed questions, right video first | 11 of 16 | `results/search_eval.json`, run "ita, signed, no hint". Signed by Sign-Speak's computer signer, not a person. A refused question counts as a miss. The ranking alone has 12 |
| Signed questions, right video in the first three | 13 of 16 | same run |
| Signed questions wrongly refused | 3 of 16 | same run |
| Keyword search, right video first on the signed questions | 8 of 16 | `results/baseline.json`, run "ita, signed" |
| Same questions typed, right video first | 14 of 16 | `results/search_eval.json`, run "ita, typed, seen" |
| Questions with no signed answer that Handask refuses | 113 of 190 | `results/refusal_cv.json`, 5-fold cross-validation, so each question is judged by a rule that never saw it |
| Questions with a signed answer that it refuses by mistake | 2 of 100 | same file |
| Wrong first videos among the 50 questions a "surely the answer" rule was surest about | 7 of 50 | `results/sure_rule.json`, 5-fold cross-validation over 290 questions. This is why Handask asks instead of deciding |
| Keyword search returns a video when none answers | 101 of 101 | `results/baseline.json`, run "faq, typed" |

All scores leave out the list of written IRS questions that the site also uses, because those are the test questions.

Two notes on videos come from the IRS: a deduction for some tips from 2025 through 2028, and a limit on gambling losses for tax years after 2025 ([IRS video script](https://www.irs.gov/newsroom/understanding-the-working-families-tax-cuts-individual-tax-provisions-youtube-video-text-script), read December 22, 2026).

IRS.gov's own search is not compared: its robots.txt asks scripts to stay out of the search pages.
