// The articles that come with the site. Each file in this folder is one article: `meta` (its address, title, summary, topic, the days it
// was published and last changed, and its length in words) and `body` (the text, in the library's plain markdown: docs/LIBRARY.md).
//
// They are always there, with or without a database: src/lib/libraryCatalog.js shows them next to whatever the mentors publish, and an
// article a mentor publishes at the same address replaces the built-in one. To add one, make a file like the others, add it here,
// and run `node --test tests/library-builtin.test.mjs`: the test says what is wrong, including the right `words` number.
//
// Only the Worker and the API read the text (through src/lib/libraryBuiltin.js). The app that visitors download never imports this folder.

import * as aAnTheOrNoArticle from './a-an-the-or-no-article.js'
import * as ieltsWritingTask2EssayStructure from './ielts-writing-task-2-essay-structure.js'
import * as presentPerfectOrPastSimple from './present-perfect-or-past-simple.js'
import * as trueFalseNotGivenExplained from './true-false-not-given-explained.js'
import * as ieltsSpeakingPart2CueCardMethod from './ielts-speaking-part-2-cue-card-method.js'
import * as linkingWordsAndCohesion from './linking-words-and-cohesion.js'
import * as commonGrammarMistakesThatCostMarks from './common-grammar-mistakes-that-cost-marks.js'
import * as ieltsWritingTask1DescribingGraphs from './ielts-writing-task-1-describing-graphs.js'
import * as collocationsThatMakeEnglishSoundNatural from './collocations-that-make-english-sound-natural.js'
import * as paraphrasingFiveTechniques from './paraphrasing-five-techniques.js'
import * as listeningMistakesDistractorsAndSpelling from './listening-mistakes-distractors-and-spelling.js'
import * as theFourConditionalsWithExamples from './the-four-conditionals-with-examples.js'
import * as uncountableNounsAdviceInformationFurniture from './uncountable-nouns-advice-information-furniture.js'
import * as wordFamiliesAndWordFormation from './word-families-and-word-formation.js'
import * as ieltsToeflPteOrDuolingoWhichTest from './ielts-toefl-pte-or-duolingo-which-test.js'
import * as englishStudyPlanFor30Days from './english-study-plan-for-30-days.js'
import * as errorLogLearnFromYourMistakes from './error-log-learn-from-your-mistakes.js'
import * as englishTestDayChecklist from './english-test-day-checklist.js'

/** Every built-in article. When two were published on the same day, they are listed in this order. */
export const BUILT_IN = [
  aAnTheOrNoArticle,
  ieltsWritingTask2EssayStructure,
  presentPerfectOrPastSimple,
  trueFalseNotGivenExplained,
  ieltsSpeakingPart2CueCardMethod,
  linkingWordsAndCohesion,
  commonGrammarMistakesThatCostMarks,
  ieltsWritingTask1DescribingGraphs,
  collocationsThatMakeEnglishSoundNatural,
  paraphrasingFiveTechniques,
  listeningMistakesDistractorsAndSpelling,
  theFourConditionalsWithExamples,
  uncountableNounsAdviceInformationFurniture,
  wordFamiliesAndWordFormation,
  ieltsToeflPteOrDuolingoWhichTest,
  englishStudyPlanFor30Days,
  errorLogLearnFromYourMistakes,
  englishTestDayChecklist,
]
