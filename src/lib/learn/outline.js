// The shape of the Learn path: sections, units, lessons and the ideas ("concepts") they teach.
//
// This file is small on purpose. It ships with the main app so the path and the Today card can draw themselves at once.
// The lesson text and exercises live in src/data/learn/ and are fetched only when a lesson is opened.
// Levels (A2, B1 ...) are indicative, a working guess about difficulty and not a certified CEFR placement.

/** Every idea a lesson can teach. `lesson` is the lesson that teaches it (shown as "go back to the rule"). */
export const CONCEPTS = Object.freeze({
  'word-order':            { label: 'Word order',                       lesson: 'f1-l1' },
  'be-forms':              { label: 'Am, is and are',                   lesson: 'f1-l2' },
  'question-order':        { label: 'Asking questions',                 lesson: 'f1-l3' },
  'negatives':             { label: 'Saying no',                        lesson: 'f1-l4' },
  'sv-agreement':          { label: 'Subject-verb agreement',           lesson: 'f2-l1' },
  'tense-present':         { label: 'Present simple or continuous',     lesson: 'f2-l2' },
  'past-simple':           { label: 'The past simple',                  lesson: 'f2-l3' },
  'future-forms':          { label: 'Will and going to',                lesson: 'f2-l4' },
  'plurals':               { label: 'Plural nouns',                     lesson: 'f3-l1' },
  'articles':              { label: 'A, an and the',                    lesson: 'f3-l2' },
  'countable-uncountable': { label: 'Countable and uncountable nouns',  lesson: 'f3-l3' },
  'possessives':           { label: 'My, its, their and friends',       lesson: 'f3-l4' },
  'prep-time':             { label: 'At, on and in for time',           lesson: 'f4-l1' },
  'prep-place':            { label: 'At, in and on for place',          lesson: 'f4-l2' },
  'prep-movement':         { label: 'Prepositions of movement',         lesson: 'f4-l3' },
  'verb-prep':             { label: 'Words that take a preposition',    lesson: 'f4-l4' },
  'main-idea':             { label: 'The main idea of a text',          lesson: 'f5-l1' },
  'detail':                { label: 'Finding the detail',               lesson: 'f5-l2' },
  'inference':             { label: 'Reading between the lines',        lesson: 'f5-l3' },
  'vocab-context':         { label: 'Word meaning from context',        lesson: 'f5-l4' },
})

const challenge = id => ({ id, minutes: 5 })

export const SECTIONS = Object.freeze([
  {
    id: 's1', title: 'Foundations', level: 'A2 to B1',
    blurb: 'The building blocks of correct English, aimed at the mistakes exam candidates still make.',
    units: [
      {
        id: 'f1', title: 'Build a sentence', blurb: 'Word order, am, is and are, questions and saying no.',
        lessons: [
          { id: 'f1-l1', title: 'Subject, verb, rest', minutes: 5, concept: 'word-order' },
          { id: 'f1-l2', title: 'Am, is, are',         minutes: 5, concept: 'be-forms' },
          { id: 'f1-l3', title: 'Asking questions',    minutes: 6, concept: 'question-order' },
          { id: 'f1-l4', title: 'Saying no',           minutes: 5, concept: 'negatives' },
        ],
        challenge: challenge('f1-c'),
      },
      {
        id: 'f2', title: 'Present, past and future', blurb: 'Choose the right verb form for now, yesterday and later.',
        lessons: [
          { id: 'f2-l1', title: 'He works, they work',     minutes: 6, concept: 'sv-agreement' },
          { id: 'f2-l2', title: 'Every day or right now?', minutes: 6, concept: 'tense-present' },
          { id: 'f2-l3', title: 'Yesterday',               minutes: 6, concept: 'past-simple' },
          { id: 'f2-l4', title: 'Plans and predictions',   minutes: 6, concept: 'future-forms' },
        ],
        challenge: challenge('f2-c'),
      },
      {
        id: 'f3', title: 'Nouns, articles and quantities', blurb: 'One or many, a or the, much or many, my or its.',
        lessons: [
          { id: 'f3-l1', title: 'One or many?',      minutes: 5, concept: 'plurals' },
          { id: 'f3-l2', title: 'A, an or the?',     minutes: 6, concept: 'articles' },
          { id: 'f3-l3', title: 'Countable or not?', minutes: 6, concept: 'countable-uncountable' },
          { id: 'f3-l4', title: 'Whose is it?',      minutes: 5, concept: 'possessives' },
        ],
        challenge: challenge('f3-c'),
      },
      {
        id: 'f4', title: 'Small words that matter', blurb: 'Prepositions of time, place and movement, and the verbs that go with them.',
        lessons: [
          { id: 'f4-l1', title: 'When does it happen?',   minutes: 6, concept: 'prep-time' },
          { id: 'f4-l2', title: 'Where is it?',           minutes: 6, concept: 'prep-place' },
          { id: 'f4-l3', title: 'Which way?',             minutes: 6, concept: 'prep-movement' },
          { id: 'f4-l4', title: 'Words that go together', minutes: 6, concept: 'verb-prep' },
        ],
        challenge: challenge('f4-c'),
      },
      {
        id: 'f5', title: 'Reading for meaning', blurb: 'Find the main idea, pick out details and work out what the writer means.',
        lessons: [
          { id: 'f5-l1', title: 'What is it about?',      minutes: 7, concept: 'main-idea' },
          { id: 'f5-l2', title: 'Find the detail',        minutes: 7, concept: 'detail' },
          { id: 'f5-l3', title: 'Read between the lines', minutes: 7, concept: 'inference' },
          { id: 'f5-l4', title: 'A word you do not know', minutes: 6, concept: 'vocab-context' },
        ],
        challenge: challenge('f5-c'),
      },
      { id: 'f6', title: 'Checkpoint',              blurb: 'A longer mixed test of the whole section.', soon: true },
    ],
  },
  { id: 's2', title: 'Confident English', level: 'B1',          blurb: 'Opinions, experiences, plans and linking your ideas.', soon: true, units: [] },
  { id: 's3', title: 'Academic English',  level: 'B2',          blurb: 'Formal writing, building an argument and summarising.', soon: true, units: [] },
  { id: 's4', title: 'Advanced English',  level: 'C1 and above', blurb: 'Precision, nuance and exam-level tasks.', soon: true, units: [] },
])
