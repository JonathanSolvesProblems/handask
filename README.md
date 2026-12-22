# Handask

**Ask in ASL. A real person signs the answer.**

You sign a tax question to your camera. Sign-Speak IRIS 5 reads it. Handask finds the IRS video that comes closest, already signed in ASL by a real person, plays it from the moment that matters, and asks: is this it? If not, you press once and the next one plays. If no signed video answers the question, it says so and links to the IRS page that answers it in English, when there is one.

Handask never writes an answer of its own.

## How to run it

You need Node 22 or later and a Sign-Speak API key. Python 3 is only needed for the claims check.

```bash
git clone <this repository>
cd handask
npm install
cp .env.example .env          # then put your key in SIGNSPEAK_API_KEY
node scripts/fetch-models.mjs # downloads the search model once, about 34 MB
npm run dev                   # opens http://localhost:5199
```

Without a key, everything except live signing still works: type a question, or press one of the sample questions and it uses a saved reading.

```bash
npm test                                     # unit tests
npm run typecheck
npm run claims                               # recomputes every number on this page from the files
node scripts/eval.mjs                        # scores the search again, about 10 seconds
node scripts/baseline.mjs                    # keyword search on the same questions
node scripts/check-live.mjs <site address>   # 13 checks against a running site
```

## Why

The IRS has 70 tax videos in ASL, and some of them warn about scams that target people who use video relay. To find one, you have to read a long list of English titles or type an English search. For many people whose first language is ASL, that is the hard part.

So the question should be signed too.

## How it works

1. **The browser opens a live call to Sign-Speak** over WebRTC. The video goes straight from your browser to them. The Handask server passes on the connection details, encrypted, and never gives the browser its key. If both live places are taken, or the network blocks live video, the browser records the question instead. The server passes the recording to Sign-Speak and does not keep it.
2. **IRIS 5 reads the signing.** `iris.5.glimpse` shows words while you sign, and `iris.5.glance` writes the final text when you stop. With a camera, sign activity detection notices when you start and stop.
3. **Handask searches 70 videos.** A small language-matching model (gte-small, on the server) compares the question with 665 passages from the IRS's own scripts and with ways people might ask for each video. There is no chatbot and no generated answer.
4. **It plays the closest one, or refuses.** It starts two seconds before the passage that matched. I tried a rule for "this is surely the answer". Of the 50 questions it was surest about, the first video was wrong for 7. So Handask never claims to be sure. It asks, and the next video is one press away. A fitted rule refuses questions that no video answers. If a word is misspelled, it offers the other spelling.
5. **It knows 174 questions the IRS answers in writing.** When yours is close to one of them, you also get the link to that IRS page. If that question has no signed answer and the closest video never uses a word that matters in yours, Handask refuses. So "student loan interest" does not play the video about mortgage interest.
6. **It tells you how old a video is.** One video from 2021 is about payments that have ended, so it is never offered as an answer. Six others carry a note about what has changed.
7. **One set of captions.** Many of the older videos have captions in the picture, and YouTube puts its own on top of them. Handask turns the second set off.
8. **You can correct it.** "That is wrong" lets you fix the reading, and the correction goes to Sign-Speak as feedback.

## What each part of the Sign-Speak API does here

| Part | Use |
|---|---|
| Realtime sign recognition (`iris.5.glance`, `iris.5.glimpse`) | Reads the signed question |
| Sign activity detection | Knows when the person starts and stops signing, so there is no button to hold |
| Sign generation (avatars) | Signs the prompts, and asks the sample questions. It never signs an answer |
| Sign translation (upload) | Reads a recorded question when no live place is free, in about 15 seconds. Also read back every avatar clip before it was used, and the clips that came back wrong were dropped |
| Feedback | Sends a person's correction for a misread segment |
| Usage | Sets the daily limit from Sign-Speak's own meter |

## Results

I wrote no test questions myself. They are the questions the IRS publishes in its FAQ and its online tax assistant. Two labelers, who were AI agents and not people, marked which signed video answers each one, without seeing any results. The full list of sources is in [devpost/sources.md](devpost/sources.md).

| Claim | Value |
|---|---|
| IRS written questions checked | 174 |
| Of those, answered by a signed video | 30 |
| Questions in the unseen test | 118 |
| Right video first on the unseen questions that have one | 14 of 14 |
| Keyword search, right video first on the same questions | 10 of 14 |
| Signed questions, right video first | 11 of 16 |
| Signed questions, right video in the first three | 13 of 16 |
| Signed questions wrongly refused | 3 of 16 |
| Same questions typed, right video first | 14 of 16 |
| Questions with no signed answer that Handask refuses | 113 of 190 |
| Keyword search returns a video when none answers | 101 of 101 |

A question that gets refused counts as a miss, even when the right video was found. The ranking was frozen in git before the unseen questions were scored (tag `eval-freeze-2`). Two things came later: I removed website menu text that had slipped into three scripts and added one phrasing, and the unseen score stayed the same. The refusal rule was fitted later too, with these questions included, so its numbers come from cross-validation.

## Limits

- **No Deaf person has tried it yet.** The signed tests and the sample questions use Sign-Speak's computer signer, not a person. Real signing will be harder to read.
- **It can misread signs and still be confident.** One clear test question came back with a different meaning at 0.99 confidence. That is why it always shows what it understood.
- **It refuses too little.** For 77 of 190 questions with no signed answer, the fitted rule still plays the closest video and asks if that is it.
- **The videos are old.** 24 of the 70 were published in 2018 or earlier, and the newest is from June 2023. Tax law changed in 2025. Each video shows its date and says that rules may have changed.
- **13 videos start at the beginning,** because they have no captions to take times from.
- **Two people can sign live at once.** That is Sign-Speak's default limit for one account. A third person gets the recorded way, which takes about 15 seconds longer.
- **Tax only, for now.** The method works for any agency with signed videos and scripts, but only the IRS library is loaded.
- **Not part of the IRS, and not tax advice.** Each video shows when it was published.

## Your video

Sign-Speak keeps the video it reads and may use it to train its software. Handask says this before the camera opens. Handask itself keeps no video. If you would rather not, play a sample question or type one.

## Where things are

| Path | What |
|---|---|
| `src/` | The page. `live.ts` is the live call, `main.ts` the screens |
| `api/` | Five small server functions: live, recording, ask, unanswered, feedback |
| `lib/` | `match.ts` finds the closest videos or refuses. `signspeak.ts` is the only file that talks to Sign-Speak |
| `data/` | The video library, the search index, and the questions with no signed answer |
| `eval/`, `results/` | The test questions, the answer keys, and every score |
