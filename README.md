# Handask

**Ask a tax question in ASL. Get answers in ASL.**

[Try it](https://handask.vercel.app) · [Watch the demo, 3 minutes](https://www.youtube.com/watch?v=m9ol3Wd790Q) · [The 1-minute version](https://www.youtube.com/shorts/Al7N6yVkR6E) · [Read the blog post](https://jonathansolvesproblems.com/blog/handask-ask-irs-tax-question-in-asl-iris-5/)

You sign a tax question to your camera. Sign-Speak IRIS 5 reads it. Handask finds the IRS video that comes closest, already signed in ASL by a real person, skips to the part that matched when it can, and asks: is this it? If not, you press once and the next one plays. When it can tell that no signed video answers the question, it says so and links to the closest IRS page in English, when there is one. It can't always tell, which is why it asks.

Handask never writes an answer of its own. Next to 25 of the videos it shows a short note I wrote on what has changed or what the video leaves out, with a link to the IRS where I found one.

<!-- previews -->
| | |
|---|---|
| <img src="docs/preview/01-ask-and-answer.jpg" alt="Ask a tax question in ASL. Get answers in ASL."><br>Alena, a Deaf ASL tutor, signs a question about a scam call. Handask plays the closest IRS video, signed by Patrick at the IRS. | <img src="docs/preview/02-the-problem.jpg" alt="The answers are signed. Few people find them."><br>The IRS signed these tax videos years ago. Half have 2,355 views or fewer, and to find one you read English titles. |
| <img src="docs/preview/03-you-sign.jpg" alt="You sign. IRIS 5 reads it live."><br>The picture itself says when to sign and when to stop, and the words show up while you sign. | <img src="docs/preview/04-is-this-it.jpg" alt="It plays the closest video, and asks"><br>This one starts at the part that matched. Handask asks if it is the right one. If not, one press plays the next video. |
| <img src="docs/preview/05-no-video.jpg" alt="No signed video? It says so."><br>It never makes up an answer. It links the IRS page and says how to meet a person at the IRS with an ASL interpreter. | <img src="docs/preview/06-alena.jpg" alt="A Deaf ASL tutor signs the sample questions"><br>Alena filmed all six in her own ASL. 18 of 18 presses ended at the right video or refusal, 2 of them on a second reading. |
| <img src="docs/preview/07-what-changed.jpg" alt="Two Deaf people tried it, so I changed this"><br>Two Deaf people tried it on one video call. These are the things they ran into, and what I changed after. | <img src="docs/preview/08-the-test.jpg" alt="The right video comes first more often than with keywords"><br>An AI that had not seen the project wrote the typed questions, and the search was frozen in git before it saw them. |
<!-- /previews -->

In the third and fourth pictures, Alena's clip plays as the webcam, so the page calls her "You".

## Try it in a minute

https://handask.vercel.app, no account needed. You don't need a camera, and you don't need to sign.

1. Under "No camera? Play a question", press the one about the video relay call. Alena, a Deaf ASL tutor, signs it, and Sign-Speak reads it live.
2. The IRS video about relay scams plays. If it isn't the right one, press "No, next video".
3. Press the passport question. The IRS has no video for that, so Handask says so.
4. Press "Open my camera" and sign your own question. The picture tells you when to wait, when to sign and how to stop. If you don't sign, press "Type it instead".

## How to run it

You need Node 22.18 or later and a Sign-Speak API key. Python 3 is only needed for the claims check. If your computer has no `python` command, run `python3 scripts/check_claims.py` instead of `npm run claims`.

```bash
git clone https://github.com/JonathanSolvesProblems/handask
cd handask
npm install
cp .env.example .env          # then put your key in SIGNSPEAK_API_KEY
node scripts/fetch-models.mjs # downloads the search model once, about 34 MB
npm run dev                   # opens http://localhost:5199
```

Without a key, everything except your camera still works: type a question, or press one of the sample questions and it uses a saved reading. The camera button then says that this copy has no key.

```bash
npm test                                     # unit tests
npm run typecheck
npm run claims                               # recomputes the numbers in the results tables, and the ones listed in the script, from the files
node scripts/eval.mjs                        # scores the search again, about 10 seconds
node scripts/baseline.mjs                    # keyword search on the same questions
node scripts/check-live.mjs "<site address>" # 13 checks against a running site, keep the quotes. All 403? Vercel is checking for bots, wait 10 minutes
```

## Why

The IRS lists 75 tax videos in ASL. Two are private now and YouTube does not let two play on other sites, which leaves 71 for Handask. One of them warns about scams that target people who use video relay. To find one, you have to read a long list of English titles or type an English search. For many people whose first language is ASL, that is the hard part.

People have not found them either. Half of the 71 have 2,355 views or fewer, after years online. The most watched, with 19,039, is the one about relay scams.

So the question should be signed too.

## What two Deaf people changed

I am hearing. On December 29 I paid a Deaf ASL tutor for a video call to try Handask with me, and a second Deaf person joined at the end. They signed to their own camera. The tutor's first question came back the way she signed it. "Can I deduct my moving expenses?", which I gave them, took three tries. The second person's question was read as "What is considered tax deductible?", and Handask asked if those were the right words. They signed again instead of answering. The tutor then asked about SSI and tax income, and the IRS video about Social Security played. Two more readings were not tax questions, and one of those played a video about relay. It was one call, so it says what to fix, not how well it works.

| What happened | What I changed |
|---|---|
| The page looked like it was about school, because of the green wall | The wall is blue and smooth, with nothing on it that looks like a board, and the headline says "tax question" |
| After a sample, it took almost a minute to look for the camera button | "Open my camera" is the first thing on the page, and it's there after every answer |
| Signing started before the camera was ready, and it kept listening after the signing was over | The picture itself says "Wait", "Sign now" and "Finished? Hands down" |
| The computer signer got some words wrong and signed too fast. The advice: hire a person | It no longer opens the page, and it signs slower. Then the tutor, Alena, filmed all six sample questions herself, in her own ASL, as paid work. Her clips replaced the computer signer's |
| A sample that was read right still showed a warning | The warning is gone when the words are right |
| The second person suggested another headline | It's the one above |
| Asked if the page's English should be in ASL, the tutor said both should be there | Each part of the page has a short ASL version next to the English, and the notice before the camera signs itself. The computer signer does it for now, one sentence at a time, and Sign-Speak read each sentence back first |
| The refusal for moving expenses had the next steps they needed | Kept |

## What other Deaf people have said

This is what Deaf people have said in public or told researchers, and what I did with it. None of them has seen Handask.

| What they said | What Handask does |
|---|---|
| Joshua Beal, who is deaf and founded the tax firm DeafTax: "Anytime you can communicate in your natural language, it's always a big benefit. Another thing is a lot of clients now have access to information that they didn't know about before." ([LEX 18, 2021](https://www.lex18.com/news/national/unique-deaf-owned-tax-firm-helps-the-hearing-impaired-handle-their-finances)) | You ask in ASL and the answer is in ASL |
| Beal again: "We have many deaf clients who are overwhelmed by 10- to 15-page-long letters from the IRS." He adds that hearing people struggle with financial language too. ([Christian Science Monitor, 2018](https://www.csmonitor.com/World/Progress-Watch/2018/1019/US-businesses-begin-to-increase-services-for-deaf-people)) | Knows 440 IRS letters and forms by number, and asks which one when you do not say |
| In a randomized study of 150 Deaf ASL users about cancer genetics, the 45 with less education learned from captioned ASL video and not from English text. The others learned from both. ([Palmer and others, 2017](https://pubmed.ncbi.nlm.nih.gov/27594054/)) | The answer is a signed video with captions. The English page is a link next to it |
| 60 deaf and hard of hearing signers rated what would help them film themselves for social media. Recording without touching the phone came first, 6.2 out of 7. 65% said finding good light was at least a small problem. ([Mack and others, 2020](https://arxiv.org/abs/2008.05691)) | It starts and stops by itself, and tells you when the picture is too dark |
| They also rated having no time limit 5.7 out of 7. | **Not met.** Live reading stops after 38 seconds, and says so if you were still signing |
| Video misuse worried 68% of the deaf and hard of hearing people asked about giving signing videos to a dataset. ([Bragg and others, 2020](https://danibragg.com/papers/Exploring_Collection_of_Sign_Language_Datasets.pdf)) | It says who gets the video, that they may share it and train on it, and links their terms, before the camera opens. You can also ask without a camera |

## How it works

1. **The browser opens a live call to Sign-Speak** over WebRTC. The video goes straight from your browser to them. The Handask server passes on the connection details, encrypted, and never gives the browser its key. If both live places are taken, or the network blocks live video, the browser records the question instead. The server passes the recording to Sign-Speak and does not keep it. If Sign-Speak cannot read it, Handask sends it again, so nobody has to sign twice because a file failed. If a live call drops after words have come through, Handask answers those words and says what happened.
2. **IRIS 5 reads the signing.** `iris.5.glimpse` shows words while you sign, and `iris.5.glance` writes the final text when you stop. With a camera, sign activity detection notices when you start and stop.
3. **Handask searches 71 videos.** A small language-matching model (gte-small, on the server) compares the question with 687 passages from the IRS's own scripts and with ways people might ask for each video. There is no chatbot and no generated answer.
4. **It plays the closest one, or refuses.** It starts two seconds before the passage that matched, or at the beginning when the whole video is about the question, and quotes the sentence from the IRS script that comes closest to the question. A title doesn't always show why a video was picked: the one called "Getting married?" is also the one that explains how to give the IRS a new address. I tried a rule for "this is surely the answer". Of the 50 questions it was surest about, the first video was wrong for 2. Those were typed, and signed ones are harder. So Handask never claims to be sure. It asks, and the next video is one press away. If a word is misspelled, it offers the other spelling, and still shows the IRS page it found. When it finds no video for a tax question, it also says how to ask a person: an IRS office visit with an ASL interpreter the IRS pays for, and a signed IRS video on calling by relay.
5. **It knows what the IRS only wrote about.** Handask also compares the question with 158 IRS pages: the 120 Tax Topics, and 38 pages I added on common subjects they leave out, such as refunds, the child tax credit, and hearing aids and other costs of a disability. Three videos made for Deaf people (help with a disability, calling by relay, relay scams) are left out when the question is about money, because words like "interpreter" and "videophone" pulled them to the top of questions they don't answer. A fitted rule refuses when a page the closest video is not about comes too close, so "how do I get an ITIN" gets the IRS page on ITINs and not a video about something else. When a video does play, a page is linked next to it only if the question is at least as close to the page as to the video. It knows 440 letters and forms by number too. "I got a CP14 notice" gets the page about CP14, never a video about another letter. "I got a letter" does not say which one, and neither does "I got a letter and it says I owe", so Handask asks for the number on it. Some cases have a rule of their own. A caller who wants your bank number, your card or a gift card always brings up a scam warning. Asking for an interpreter at the IRS plays the part that says how to request one, and links the page for local offices. "I got an email that my refund is ready" plays the scam warning, not a video about refunds, because the IRS does not start with an email or a text. State taxes get the IRS list of state tax offices. A lien, or the IRS taking a house, a paycheck or a bank account, gets the IRS page about that, because the closest videos are about scams and paying.
6. **It knows 174 questions the IRS answers in writing.** When yours is close to one of them, you also get the link to that IRS page, unless one of the 158 pages is closer. If that question has no signed answer and the closest video never uses a word that matters in yours, Handask refuses. So "student loan interest" does not play the video about mortgage interest.
7. **It tells you how old a video is.** One video from 2021 is about payments that have ended, so it is never offered as an answer. 25 others carry a note about what has changed or who the video is for, with a link to what the IRS says now where I found one.
8. **One set of captions.** Many of the older videos have captions in the picture, and YouTube puts its own on top of them. Handask turns the second set off.
9. **It checks the words before it says no.** A misread question finds nothing either. So when signed words lead nowhere, Handask first asks "Is this what you signed?" and offers to read it again. It says that no video exists only after a yes.
10. **You can correct it.** "That is wrong" lets you fix the reading. When you signed one sentence, the correction also goes to Sign-Speak as feedback.

## What each part of the Sign-Speak API does here

| Part | Use |
|---|---|
| Realtime sign recognition (`iris.5.glance`, `iris.5.glimpse`) | Reads the signed question |
| Sign activity detection | Knows when the person starts and stops signing, so there is no button to hold |
| Sign generation (avatars) | Signs a short version of the page's own text, the camera notice included. It never signs an answer. It also signed the 56 test questions, and the sample questions until Alena filmed them |
| Sign translation (upload) | Reads a recorded question, or a sample question, when no live place is free, usually in about half a minute. Also read back every avatar clip before it was used. Clips whose meaning came back wrong were dropped or made again |
| Feedback | Sends a person's correction for a misread sentence |
| Usage | Counts how much of my daily limit is used, from Sign-Speak's own meter |

## Results

**The unseen test.** An AI that had read nothing in this project wrote 150 everyday questions. The search was finished by then, and I froze it in git (tag `eval-freeze-3`) before running any of them. They were typed, not signed, so this tests the search and not the reading. Two more AI agents read the 70 scripts and marked which videos answer each one, without seeing any results. 68 have a signed answer, 77 have none, and the two disagreed on 5, which are left out.

| Claim | Value |
|---|---|
| New questions with a signed answer, right video first | 58 of 68 |
| Keyword search on the same questions, right video first | 39 of 68 |
| New questions with a signed answer that Handask refuses by mistake | 5 of 68 |
| New questions with no signed answer that Handask refuses | 50 of 77 |
| Keyword search returns a video for those | 76 of 77 |
| Written IRS pages it linked that both agents call right | 32 of 48 |

Signed questions are harder. The only set I have both ways is 56 questions from the IRS's online tax assistant, signed by the computer signer and read by IRIS 5. 16 have a signed answer: 13 right first when typed, 10 when signed. 39 have none: it refused 34 when typed and 29 when signed. The labelers disagreed on the last one.

That run is kept in `results/new_questions_frozen.json`. It showed me which common pages were missing, so I added more. Handask now refuses 57 of the 77 and gets 60 of the 68 right, but those questions are no longer unseen.

**The earlier tests.** These 174 questions are the ones the IRS publishes in its FAQ and its online tax assistant. Another 120 practice questions, 50 of them with no signed answer, were written by AI from the scripts, and 20 of those 50 are not about tax at all. They were used to build the search and are reported apart. Two labelers, who were AI agents and not people, marked which signed video answers each IRS question, without seeing any results. The full list of sources is in [devpost/sources.md](devpost/sources.md).

| Claim | Value |
|---|---|
| IRS written questions checked | 174 |
| Of those, answered by a signed video | 30 |
| Of the 174, in the FAQ | 118 |
| Right video first on the FAQ questions that have one | 14 of 14 |
| Keyword search, right video first on the same questions | 10 of 14 |
| Keyword search, right video in the first three on the same questions | 14 of 14 |
| Signed questions, right video first | 10 of 16 |
| Signed questions, right video in the first three | 11 of 16 |
| Signed questions wrongly refused | 5 of 16 |
| Keyword search, right video first on the signed questions | 8 of 16 |
| Same questions typed, right video first | 13 of 16 |
| Keyword search, right video first on those typed questions | 13 of 16 |
| Keyword search, right video in the first three on those typed questions | 16 of 16 |
| IRS questions with no signed answer that Handask refuses | 98 of 140 |
| Practice questions with no signed answer that Handask refuses | 43 of 50 |
| Questions with a signed answer that it refuses by mistake | 2 of 100 |
| Keyword search returns a video when none answers | 101 of 101 |
| Questions about a written IRS topic that get the right page | 97 of 120 |
| The same questions, sent to another page | 8 of 120 |

Keyword search ties with Handask on those 16 typed questions, and has more of them in the first three. It never refuses, and it falls behind on the 68 unseen ones, 39 to 58. A question that gets refused counts as a miss, even when the right video was found. The ranking was first frozen before the FAQ questions were scored (tag `eval-freeze-2`), and it got 14 of 14. The search changed after that, so today's 14 of 14 only shows that nothing broke. The largest change: an AI that saw only the scripts, and none of these questions, wrote 12 more everyday ways to ask for each video. I also removed website menu text from three scripts, added one video I had missed, added a few phrasings of my own, and ranked the two training videos for interpreters lower. The refusal rule was fitted later too, with these questions included, so its numbers come from cross-validation, where each question is judged by a rule that never saw it. The signed and typed scores use the final rule. Its stricter line costs one signed question its right video and stops many wrong ones.

The scores in this second table leave out the list of 174 IRS questions that the site also uses, because those are the test questions. The unseen test above ran the site as a visitor gets it, list included. Without the list it is still 58 of 68, and 47 of 77.

## Limits

- **Two Deaf people have tried it, in one call.** The signed scores in the tables above use Sign-Speak's computer signer, not a person. Real signing can be harder to read.
- **It can misread signs and still be confident.** By my count, at least 8 of the 56 test questions signed by the computer signer came back with a different meaning at 0.99 confidence or more. That is why it always shows what it understood.
- **The page's own ASL is a short version by a computer signer.** Sign-Speak read every sentence back before it went in, and I reworded the ones that came back wrong. One line of the privacy clip is still read wrong on its own and right in the whole clip, so I kept it. "Taxes" once came back as "sex", so no page text uses that sign. Read as one long video, the camera notice lost one sentence, the one that says pressing Yes means you agree. The English says that first. But it is their software checking their software, and no Deaf person has checked these clips yet. The English is the exact text.
- **Live reading slips more than I would like.** With a sample clip playing as the webcam, 28 of 36 live readings led to the right video or the right refusal. That was on December 23 and 24, with the earlier clips. Of the 8 misses, 7 were on the missing W-2 and the "I can't pay" questions, which I repeated the most. The fingerspelled "W-2" came back as "two", so that sample now asks about a "tax form" instead. Your own W-2 can still be misread. On December 29 I ran its six last clips the same way on the public page. All 6 live readings led to the right place. One call did not open the first time, so the page now tries a second one before it falls back to a recording. Those were all the computer signer. Pressing "Sign again" or fixing the words is the way out.
- **The sample buttons get a second chance that you don't.** The page knows what each sample asks. When the live reading leads somewhere else, it says so and Sign-Speak reads the clip again from its file. On December 31, with Alena's clips, I pressed the six samples three times each on the public page. 18 of 18 ended at the right video or refusal, 2 of them after the clip was read again. Both were the "I can't pay" question. A second IRS video answers that one too, and the page now counts it as right.
- **It refuses too little.** For 42 of 140 IRS questions with no signed answer, the fitted rule still plays the closest video and asks if that is it. A second rule refuses when a page no video covers is much closer than the best video. I chose it on the same questions, where it stops 4 more wrong videos, so the table leaves it out.
- **The videos are old.** 25 of the 71 were published in 2018 or earlier, and the newest is from June 2023. Tax law changed in 2025. Each video shows its date and says that rules may have changed.
- **13 videos start at the beginning,** because they have no captions to take times from.
- **Some strict browsers may only get the first minute of a video from YouTube.** I saw it in automated browsers, not in a normal Edge window. If a video has not started after 7 seconds, Handask says so and links to the same moment on YouTube.
- **Two people can sign live at once.** That is Sign-Speak's default limit for one account. A third person gets the recorded way, which usually takes about half a minute.
- **Tax only, for now.** The method works for any agency with signed videos and scripts, but only the IRS library is loaded.
- **Not part of the IRS, and not tax advice.** Each video shows when it was published.

## Your video

Sign-Speak keeps the video it reads. Its [terms](https://www.sign-speak.com/legal/commercial) let it share the video and use it to train its software. Handask says this before the camera opens, links Sign-Speak's user agreement and privacy policy, and is for people 18 and older. Handask itself keeps no video. If you would rather not, type your question.

## Where things are

| Path | What |
|---|---|
| `src/` | The page. `live.ts` is the live call, `main.ts` the screens |
| `api/` | Five small server functions: live, recording, ask, unanswered, feedback |
| `lib/` | `match.ts` finds the closest videos or refuses. `signspeak.ts` is the only file that talks to Sign-Speak |
| `data/` | The video library, the search index, and the questions with no signed answer |
| `eval/`, `results/` | The test questions, the answer keys, and every score |
| `public/` | Alena's six sample questions, and the computer signer's clips of the page's text |

## License

The code is under the [MIT license](LICENSE). The IRS videos and pages are the IRS's own work and play from its YouTube channel. In `public/signs/`, the six `ask-` clips are Alena's. She filmed them for Handask, and the license does not cover them, so please don't reuse them. The other clips there come from Sign-Speak, so its terms apply to them.
