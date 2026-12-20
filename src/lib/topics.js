// The study guides: one public page for each skill, and one for each exam the site helps with (see docs/SEO.md).
// Pure code, so the page registry (src/lib/seo.js), the footer, the Worker and the tests all read the same list.
//
// Only the names and the search-result text live here, because the app has to know them. The guides themselves are in
// src/components/topics/ and load only when someone opens one.
//
// Addresses are descriptive (what a person would search for) and never start with a word the signed-in app uses
// (/learn, /practice, /det ...): a test checks it, because those addresses answer with the app, not with a page.

/**
 * `file` is the guide's component in src/components/topics/ (the build finds the guide's scripts and styles through it).
 * `label` is the name in the breadcrumb and the footer. `title` is the browser tab and the search result (up to 60
 * characters). `description` is the snippet (80 to 160). `headline` is the page's own heading, which the structured data
 * repeats, and a test checks that the guide shows exactly this heading. Write them for people, make each one different,
 * and never promise a score or a connection to an exam board.
 */
export const TOPIC_PAGES = [
  {
    path: '/english-learning', file: 'EnglishLearning', label: 'Learn English', group: 'skills',
    title: 'Learn English online: a simple study plan | ELLTPulse',
    description: 'A step-by-step plan for learning English on your own: what to practise each week, how long to study, and how to see that you are improving.',
    headline: 'How to learn English on your own, step by step',
  },
  {
    path: '/english-grammar-practice', file: 'Grammar', label: 'Grammar practice', group: 'skills',
    title: 'English grammar practice: rules and exercises | ELLTPulse',
    description: 'The grammar mistakes that cost marks in English exams, with clear rules, examples and a short exercise: tenses, articles, prepositions and word order.',
    headline: 'English grammar practice: the rules that cost marks',
  },
  {
    path: '/english-vocabulary-practice', file: 'Vocabulary', label: 'Vocabulary practice', group: 'skills',
    title: 'English vocabulary: learn words that stick | ELLTPulse',
    description: 'How to learn English words so you remember them and can use them: word families, collocations, spaced review, and an exercise on easily confused words.',
    headline: 'English vocabulary practice: learn words you can really use',
  },
  {
    path: '/english-reading-practice', file: 'Reading', label: 'Reading practice', group: 'skills',
    title: 'English reading practice: skim, scan, answer | ELLTPulse',
    description: 'How to read faster and answer more questions right in English exams: skimming, scanning, True, False and Not Given, and time. Includes a practice passage.',
    headline: 'English reading practice: read less, answer more',
  },
  {
    path: '/english-listening-practice', file: 'Listening', label: 'Listening practice', group: 'skills',
    title: 'English listening practice: tips and exercises | ELLTPulse',
    description: 'Get more from every recording: predict, take short notes, catch answers that change, and train your ear with dictation. Practical steps and an exercise.',
    headline: 'English listening practice: catch the answer, not every word',
  },
  {
    path: '/english-writing-practice', file: 'Writing', label: 'Writing practice', group: 'skills',
    title: 'English writing practice: plan, write, improve | ELLTPulse',
    description: 'A clear method for exam writing: plan for five minutes, build paragraphs, link your ideas and check your work. With a before-and-after example and an exercise.',
    headline: 'English writing practice: a method you can repeat',
  },
  {
    path: '/english-speaking-practice', file: 'Speaking', label: 'Speaking practice', group: 'skills',
    title: 'English speaking practice: speak clearly, alone | ELLTPulse',
    description: 'Practise speaking English with no one to talk to: build an answer, fix the pronunciation habits that matter, record yourself and stay calm. With an exercise.',
    headline: 'English speaking practice: say it out loud, then say it better',
  },
  {
    path: '/duolingo-english-test-practice', file: 'DuolingoEnglishTest', label: 'Duolingo English Test', group: 'exams',
    title: 'Duolingo English Test practice guide | ELLTPulse',
    description: 'What the Duolingo English Test asks you to do, how each question type works and how to prepare. Practise every type for free. Independent, not affiliated.',
    headline: 'Duolingo English Test practice: what to expect and how to prepare',
  },
  {
    path: '/oxford-ellt-practice', file: 'OxfordEllt', label: 'Oxford ELLT', group: 'exams',
    title: 'Oxford ELLT practice: format and how to prepare | ELLTPulse',
    description: 'What the Oxford ELLT tests, how its four parts work and how to prepare, with practice tests and a full mock on ELLTPulse. Independent, not affiliated.',
    headline: 'Oxford ELLT practice: the four parts and how to prepare',
  },
]

export const TOPIC_PATHS = TOPIC_PAGES.map(p => p.path)

/**
 * The day the guides went live. The structured data says so, and so does each guide's "Last updated" line until a guide
 * is changed later: then give that guide its own `modified: 'YYYY-MM-DD'` in the list above (the sitemap's lastmod follows it).
 */
export const TOPICS_PUBLISHED = '2026-12-20'
