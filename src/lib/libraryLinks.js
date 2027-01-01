// Where the rest of the site points into the Learning Library (docs/LIBRARY.md): the articles the home page recommends and the
// ones each study guide sends people on to. It is written by hand, with each article's title, so that no page has to load the
// articles themselves: their text stays on the server (tests/library-builtin.test.mjs keeps the client from importing it).
//
// The same test checks this list against the real articles: every address and title must belong to a built-in article, every
// built-in article must be listed here, and every one must be reachable from the home page or a guide, so a renamed article
// cannot leave a stale title behind and a new one cannot be left without a link. Articles a mentor writes in the database are
// found through the library's own pages (its index, the related articles below each article and the sitemap).

/** Every article that comes with the site: its address, its category (src/lib/libraryCore.js) and its title, exactly as the article says. */
export const LIBRARY_ARTICLES = [
  { slug: 'a-an-the-or-no-article', category: 'grammar', title: 'A, an, the or nothing: how to choose the right article' },
  { slug: 'ielts-writing-task-2-essay-structure', category: 'writing', title: 'IELTS Writing Task 2: a clear essay structure, step by step' },
  { slug: 'present-perfect-or-past-simple', category: 'grammar', title: 'Present perfect or past simple: how to choose the right tense' },
  { slug: 'true-false-not-given-explained', category: 'reading', title: 'True, False, Not Given: how to tell the three answers apart' },
  { slug: 'ielts-speaking-part-2-cue-card-method', category: 'speaking', title: 'IELTS Speaking Part 2: a simple method for the cue card talk' },
  { slug: 'linking-words-and-cohesion', category: 'writing', title: 'Linking words: connect your ideas without sounding robotic' },
  { slug: 'common-grammar-mistakes-that-cost-marks', category: 'grammar', title: 'Ten grammar mistakes that cost marks, and how to fix each one' },
  { slug: 'ielts-writing-task-1-describing-graphs', category: 'writing', title: 'IELTS Academic Writing Task 1: how to describe a graph or table' },
  { slug: 'collocations-that-make-english-sound-natural', category: 'vocabulary', title: 'Collocations: the word partners that make English sound natural' },
  { slug: 'paraphrasing-five-techniques', category: 'vocabulary', title: 'Paraphrasing: five techniques for saying it in different words' },
  { slug: 'listening-mistakes-distractors-and-spelling', category: 'listening', title: 'Why you lose marks in listening: distractors, numbers, spelling' },
  { slug: 'the-four-conditionals-with-examples', category: 'grammar', title: 'The four conditionals: zero, first, second and third, with examples' },
  { slug: 'uncountable-nouns-advice-information-furniture', category: 'grammar', title: 'Uncountable nouns: why "advices" and "informations" are wrong' },
  { slug: 'word-families-and-word-formation', category: 'vocabulary', title: 'Word families: learn one word and get four more' },
  { slug: 'ielts-toefl-pte-or-duolingo-which-test', category: 'exam-tips', title: 'IELTS, TOEFL, PTE or Duolingo: how to choose the right English test' },
  { slug: 'english-study-plan-for-30-days', category: 'study-habits', title: 'A 30-day English study plan that works for any test' },
  { slug: 'error-log-learn-from-your-mistakes', category: 'study-habits', title: 'The error log: a simple way to stop making the same mistakes' },
  { slug: 'english-test-day-checklist', category: 'exam-tips', title: 'English test day checklist: before, during and after the exam' },
]

const BY_SLUG = new Map(LIBRARY_ARTICLES.map(a => [a.slug, a]))

/** The articles the home page shows, with one line each on why to read it (up to 120 characters). */
export const HOME_ARTICLES = [
  { slug: 'ielts-writing-task-2-essay-structure', line: 'Plan in five minutes, write four clear paragraphs and avoid the mistakes that lose marks. Includes a full example.' },
  { slug: 'true-false-not-given-explained', line: 'What each answer means, a four-step method and the traps, with practice statements and answers.' },
  { slug: 'a-an-the-or-no-article', line: 'Three questions settle most choices. Then check yourself with twelve sentences and answers.' },
  { slug: 'english-study-plan-for-30-days', line: 'A 45-minute daily routine and a weekly rhythm for any test, and what to change if you have less time.' },
]

/** The articles each study guide sends people on to, by the guide's address (src/lib/topics.js): two to four each. */
const FOR_GUIDE = {
  '/english-learning': ['english-study-plan-for-30-days', 'error-log-learn-from-your-mistakes', 'english-test-day-checklist'],
  '/english-grammar-practice': ['a-an-the-or-no-article', 'present-perfect-or-past-simple', 'the-four-conditionals-with-examples', 'common-grammar-mistakes-that-cost-marks'],
  '/english-vocabulary-practice': ['collocations-that-make-english-sound-natural', 'word-families-and-word-formation', 'paraphrasing-five-techniques', 'uncountable-nouns-advice-information-furniture'],
  '/english-reading-practice': ['true-false-not-given-explained', 'paraphrasing-five-techniques'],
  '/english-listening-practice': ['listening-mistakes-distractors-and-spelling', 'error-log-learn-from-your-mistakes'],
  '/english-writing-practice': ['ielts-writing-task-2-essay-structure', 'ielts-writing-task-1-describing-graphs', 'linking-words-and-cohesion'],
  '/english-speaking-practice': ['ielts-speaking-part-2-cue-card-method', 'collocations-that-make-english-sound-natural'],
  '/duolingo-english-test-practice': ['ielts-toefl-pte-or-duolingo-which-test', 'english-test-day-checklist', 'english-study-plan-for-30-days'],
  '/oxford-ellt-practice': ['ielts-toefl-pte-or-duolingo-which-test', 'english-test-day-checklist', 'english-study-plan-for-30-days'],
}

export const GUIDE_LIBRARY = FOR_GUIDE

const entry = slug => BY_SLUG.get(slug)

/** The home page's articles, each with its title, category and one line. */
export const homeArticles = () => HOME_ARTICLES.map(h => ({ ...entry(h.slug), line: h.line }))

/** The articles a guide sends people on to (an empty list for a page that has none). */
export const guideArticles = path => (FOR_GUIDE[path] || []).map(entry)
