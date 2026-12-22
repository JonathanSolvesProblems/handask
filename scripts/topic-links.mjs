// Does a question get the right IRS Tax Topic page? 120 questions, one per topic, and 40 that no topic answers, all written by an AI that saw only the titles and first lines. Writes results/topic_links.json
import fs from 'node:fs'; import { nearestTopics, tidy } from '../lib/match.ts';
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), { topics } = J('data/topics.json'), Q = J('eval/topic_questions.json'), n = { questions: 0, right_page: 0, wrong_page: 0, no_link: 0, off_topic: 0, linked_for_nothing: 0 };
for (const { n: i, q } of Q.topics) { const { page } = await nearestTopics(tidy(q)); n.questions++; if (!page) n.no_link++; else if (page.page === topics[i].page) n.right_page++; else n.wrong_page++; }
for (const q of Q.nothing) { n.off_topic++; if ((await nearestTopics(tidy(q))).page) n.linked_for_nothing++; }
fs.writeFileSync('results/topic_links.json', JSON.stringify(n, null, 1)); console.log(n);
