// The ten Facebook posts for the ELLTPulse Page: the words, the picture on each, the link and when to post.
// This file is the only place the words live. `node marketing/social/render.cjs` turns it into the pictures and a readable list.
//
// Rules for anything written here (the same as marketing/video/README.md):
//   - Say only what the site itself says. No scores, "number one", testimonials, student counts or promises about results.
//   - No emojis (the app and its emails keep a plain, professional voice).
//   - Do not mention the Google Play app until it is live. Do not mention exam-book or exam-provider practice sets as a feature.
//   - Every link is an address that opens the site (checked on 25 December 2026).

const SITE = 'https://elltpulse.com'

module.exports = [
  {
    n: 1, day: 1, name: 'Meet ELLTPulse', video: true, link: SITE,
    tags: ['#IELTS', '#LearnEnglish', '#EnglishPractice'],
    caption: `Preparing for IELTS, ELLT or the Duolingo English Test?

ELLTPulse is a free place to practise Listening, Reading, Writing and Speaking. After every answer you see the reason it is right or wrong, and you get AI feedback on your writing and speaking.

It works on your phone and takes a minute to start: elltpulse.com

Independent study tool. Not affiliated with Oxford, Cambridge, IELTS, Duolingo or any exam board.`,
  },
  {
    n: 2, day: 2, name: 'The Daily 5', link: SITE + '/play',
    tags: ['#LearnEnglish', '#EnglishPractice'],
    card: { accent: 'green', kicker: 'The Daily 5', headline: 'Five quick questions. No account needed.', sub: 'Take today\'s Daily 5, then send your score to a friend.' },
    caption: `Five questions. Same for everyone today.

The Daily 5 is a quick English quiz that needs no account. Take it, then send your score to a friend and see who gets 5 out of 5.

Try today's Daily 5: elltpulse.com/play`,
  },
  {
    n: 3, day: 3, name: 'Which skill is hardest?', link: SITE,
    tags: ['#IELTS', '#EnglishLearners'],
    card: { accent: 'purple', kicker: 'Your turn', headline: 'Which part of the exam is hardest for you?', sub: 'Listening, Reading, Writing or Speaking? Tell us in the comments.' },
    caption: `Be honest: which part of the exam is hardest for you?

Listening, Reading, Writing or Speaking? Comment your answer. This week we are sharing one tip for each.

Practise all four, free: elltpulse.com`,
  },
  {
    n: 4, day: 4, name: 'Reading tip', link: SITE + '/english-reading-practice',
    tags: ['#IELTS', '#ReadingTips'],
    card: { accent: 'blue', kicker: 'Reading tip', headline: 'Read the questions before the passage.', sub: 'Then skim for the main idea and scan for the key words.' },
    caption: `Reading tip: read the questions before the passage.

1. Read the questions first, so you know what to look for.
2. Skim the passage for the main idea. Do not read every word yet.
3. Scan for the key words from each question, then read the sentences around them.
4. Check your answer against the text, not against what you remember.

More in our free reading guide: elltpulse.com/english-reading-practice`,
  },
  {
    n: 5, day: 5, name: 'Listening tip', link: SITE + '/english-listening-practice',
    tags: ['#IELTS', '#ListeningTips'],
    card: { accent: 'purple', kicker: 'Listening tip', headline: 'Do the work before you press play.', sub: 'Read the questions, underline the key words, and decide what kind of answer you need.' },
    caption: `Listening tip: do the work before you press play.

1. Read the questions and underline the key words.
2. Decide what kind of answer you need: a name, a number, a place or a reason.
3. While the audio plays, write what you hear. If you miss one, move on. Do not get stuck.

In ELLTPulse you can replay and skip around while you practise, and see why each answer is right.

Listening guide: elltpulse.com/english-listening-practice`,
  },
  {
    n: 6, day: 6, name: 'Writing tip', link: SITE + '/english-writing-practice',
    tags: ['#IELTS', '#WritingTips'],
    card: { accent: 'amber', kicker: 'Writing tip', headline: 'Plan first. Then write.', sub: 'One main point, two reasons, and one example for each.' },
    caption: `Writing tip: plan first, then write.

Spend a few minutes on three things: your main point, two reasons, and one example for each. Then write.

When you finish, check one thing at a time: did I answer the question, is each paragraph clear, and are the spelling and grammar right?

Write your answer in ELLTPulse and get AI feedback on what to fix and how to make it better: elltpulse.com/english-writing-practice`,
  },
  {
    n: 7, day: 7, name: 'Speaking tip', link: SITE + '/english-speaking-practice',
    tags: ['#SpeakingPractice', '#LearnEnglish'],
    card: { accent: 'coral', kicker: 'Speaking tip', headline: 'Practise out loud, even when nobody is listening.', sub: 'Speak for one minute, record yourself, and listen back.' },
    caption: `Speaking tip: practise out loud, even when nobody is listening.

Pick one topic, such as "Describe a place you like". Speak for one minute and record yourself. Listen back: where did you stop, and which word did you repeat? Say it again, better.

In ELLTPulse you say your answer out loud and get feedback on what you said: elltpulse.com/english-speaking-practice`,
  },
  {
    n: 8, day: 8, name: 'Grammar check', link: SITE + '/english-grammar-practice',
    tags: ['#EnglishGrammar', '#LearnEnglish'],
    card: { accent: 'green', kicker: 'Grammar check', headline: 'Which one is correct?', sub: 'A) I need an advice.\nB) I need some advice.\nComment A or B.' },
    caption: `Quick grammar check. Which one is correct?

A) I need an advice.
B) I need some advice.

Comment A or B. We will post the answer in the comments tonight.

More grammar practice: elltpulse.com/english-grammar-practice`,
    firstComment: `Answer: B. "Advice", "information" and "furniture" are uncountable. Say "some advice" or "a piece of advice", never "an advice" or "advices".`,
  },
  {
    n: 9, day: 9, name: 'Vocabulary and reviews', link: SITE + '/english-vocabulary-practice',
    tags: ['#EnglishVocabulary', '#LearnEnglish'],
    card: { accent: 'blue', kicker: 'Vocabulary', headline: 'Learn a word. Then meet it again.', sub: 'A finished lesson comes back for a short review on day 1, day 3 and day 7.' },
    caption: `Learn a word. Then meet it again.

Words you see only once are easy to forget. Seeing them again a little later helps them stay.

That is how reviews work in ELLTPulse: a finished lesson comes back for a short review on day 1, day 3 and day 7.

Vocabulary guide: elltpulse.com/english-vocabulary-practice`,
  },
  {
    n: 10, day: 10, name: 'A daily habit', link: SITE + '/play',
    tags: ['#LearnEnglish', '#StudyHabits'],
    card: { accent: 'green', kicker: 'Daily habit', headline: 'Make English practice a daily habit.', sub: 'Add ELLTPulse to your home screen and level up your buddy.' },
    caption: `Make English practice a daily habit.

1. Put ELLTPulse on your home screen so it opens like an app. Android (Chrome): open the menu, then Install app (or Add to Home screen). iPhone (Safari): tap Share, then Add to Home Screen.
2. Pick a buddy and earn XP as you practise. New looks unlock as you level up.
3. Do the Daily 5 every day: elltpulse.com/play

A few minutes every day is easier to keep up than one long session a week.`,
  },
]
