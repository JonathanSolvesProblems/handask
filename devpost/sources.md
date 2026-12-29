# Where every number comes from

Checked by `python scripts/check_claims.py`, which fails when a number here or in the README stops matching its file.

| Claim | Value | Source |
|---|---|---|
| Signed IRS videos in the library | 71 | `data/videos.json`, from the IRS list of ASL videos at irs.gov, read December 22, 2026. Four more are on the list: two are private (4bQuygyHrXM, mIDxyMHfWtk), and YouTube does not let two play on other sites (PNEp-vwPW8I, AdL4JYc8laU) |
| Videos published in 2018 or earlier | 25 | same file, publish dates from YouTube |
| Videos that can start at the matching moment | 58 | `data/library.json`. The other 13 have no captions to take times from |
| IRS written questions checked | 174 | 118 FAQ questions and 56 Interactive Tax Assistant questions |
| Of those, answered by a signed video | 30 | both answer keys, two labelers. 4 more are disputed between them |
| New questions with a signed answer, right video first | 58 of 68 | `results/new_questions_frozen.json`, the first run on 150 typed questions. The search was frozen in git (tag eval-freeze-3) after they were written and before any was run. Questions and key: `eval/new_questions.json`. Written and labeled by AI agents that saw no results |
| New questions with a signed answer that Handask refuses by mistake | 5 of 68 | same run. For one of them it asks which letter it was |
| New questions with no signed answer that Handask refuses | 50 of 77 | same run |
| Keyword search on the same questions, right video first | 39 of 68 | `results/baseline.json`, run "new, typed" |
| Keyword search returns a video for those | 76 of 77 | same run |
| Written IRS pages it linked that both agents call right | 32 of 48 | `results/new_questions_pages.json`. Of the other 16, both call 13 the right subject but not quite the question, and at least one agent calls 3 wrong |
| The same 77 questions today | 57 of 77 | `results/new_questions.json`, after I added pages because of that run and of a review. No longer unseen |
| Of the 174, in the FAQ | 118 | `eval/faq_questions.json`, from irs.gov/faqs |
| Right video first on the FAQ questions that have one | 14 of 14 | `results/search_eval.json`, run "faq, typed, unseen". Ranking was frozen before this set was scored (tag eval-freeze-2). The search changed later and still gets 14 |
| Keyword search, right video first on the same questions | 10 of 14 | `results/baseline.json`, BM25 over titles and scripts of the same videos |
| Keyword search, right video in the first three on the same questions | 14 of 14 | same run |
| Signed questions, right video first | 10 of 16 | `results/search_eval.json`, run "ita, signed, no hint". Signed by Sign-Speak's computer signer, not a person. A refused question counts as a miss. The ranking alone has 12 |
| Signed questions, right video in the first three | 11 of 16 | same run |
| Signed questions wrongly refused | 5 of 16 | same run |
| Keyword search, right video first on the signed questions | 8 of 16 | `results/baseline.json`, run "ita, signed" |
| Same questions typed, right video first | 13 of 16 | `results/search_eval.json`, run "ita, typed, seen" |
| Keyword search, right video first on those typed questions | 13 of 16 | `results/baseline.json`, run "ita, typed" |
| Keyword search, right video in the first three on those typed questions | 16 of 16 | same run |
| IRS questions with no signed answer that Handask refuses | 98 of 140 | `results/refusal_cv.json`, sets "faq" and "ita", 5-fold cross-validation, so each question is judged by a rule that never saw it |
| Practice questions with no signed answer that Handask refuses | 43 of 50 | same file, set "dev". AI wrote these from the scripts. 20 of the 50 are not about tax |
| Questions with a signed answer that it refuses by mistake | 2 of 100 | same file |
| Wrong first videos among the 50 questions a "surely the answer" rule was surest about | 2 of 50 | `results/sure_rule.json`, 5-fold cross-validation over 290 typed questions. This is why Handask asks instead of deciding |
| Keyword search returns a video when none answers | 101 of 101 | `results/baseline.json`, run "faq, typed" |
| Times the middle one of the 71 videos was watched | 2,355 | `results/views.json`, YouTube's own counts, read December 24, 2026 by `scripts/views.py`. Half of the videos have this many views or fewer. A count does not say who watched, or why |
| Times the most watched one, about scams on video relay, was watched | 19,039 | same file |
| Live readings that led to the right video or refusal | 28 of 36 | `results/live_camera.json`, sample clips playing as the webcam |
| IRS pages compared with each question | 158 | `data/topics.json`, 120 from irs.gov/taxtopics and 38 others I chose, all read December 22, 2026 |
| Of the 120 Tax Topics, with no signed video | 95 | same file, two labelers. 2 more are disputed between them. I labeled the other 38 pages myself |
| Questions with no signed answer that the second refusal rule adds | 4 of 190 | `results/refusal_cv.json`. The rule was chosen on these questions, so this is not a test |
| IRS letters and forms known by number | 440 | `data/notices.json`, from the IRS sitemap, and 8 "About Form 1099" pages added by hand. 5071C and CP5071F were added by hand, because the page for CP5071 covers them |
| Questions about a written IRS topic that get the right page | 97 of 120 | `results/topic_links.json`. One question per topic, written by an AI that saw only the titles and first lines (`eval/topic_questions.json`). The line for showing a link was chosen on these questions |
| The same questions, sent to another page | 8 of 120 | same file. The other 15 get no link |
| Off-topic questions that get a page they should not | 2 of 40 | same file |

The FAQ, assistant and practice scores leave out the list of written IRS questions that the site also uses, because those are the test questions. The 150 new questions were run with the list, as a visitor gets the site. Without it the same frozen search scores 58 of 68 and 47 of 77 (`results/new_questions_no_list.json`).

The quotes and studies in the README section "What other Deaf people have said" were opened at their links on December 24, 2026. For Palmer and others I read the abstract, not the full paper.

Notes on videos about what has changed link to the IRS page they come from (`now` in `data/videos.json`, all read December 22, 2026). Three facts in them have other sources: the Federal Relay Service [ended on February 13, 2022](https://www.section508.gov/tools/glossary/), AIM [closed on December 15, 2017](https://en.wikipedia.org/wiki/AIM_(software)), and I looked for email reminders on the [IRS tax calendar page](https://www.irs.gov/taxcalendar) and found none.

The offer to meet an ASL interpreter at an IRS office comes from the IRS's own manual, [section 21.3.4.2.3.5.4](https://www.irs.gov/irm/part21/irm_21-003-004r): the IRS pays, and it takes at least three weeks. The same manual and the [local office page](https://www.irs.gov/help/contact-your-local-irs-office) give the booking number, 844-545-5640. The number for tax questions, 800-829-1040, is in the IRS relay video. All read December 28, 2026. I have not booked one, so I can't say how it goes in practice.

A recording is refused when its written length runs 0.9 seconds or more past its last frame, and read at 0.7 or less: `results/recording_length.json`, 14 files.

Two more notes come from the IRS: a deduction for some tips from 2025 through 2028, and a limit on gambling losses for tax years after 2025 ([IRS video script](https://www.irs.gov/newsroom/understanding-the-working-families-tax-cuts-individual-tax-provisions-youtube-video-text-script), read December 22, 2026).

IRS.gov's own search is not compared: its robots.txt asks scripts to stay out of the search pages.
