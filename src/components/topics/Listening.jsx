import TopicPage from './TopicPage'

// The listening guide (src/lib/topics.js has its address, title and description). The transcript in the exercise was written for this site.
export const CONTENT = {
  path: '/english-listening-practice',
  h1: 'English listening practice: catch the answer, not every word',
  lead: 'In most listening tests you hear each recording once, and the speakers do not stop for you. You will miss words. The skill is knowing what to listen for, so that one missed word does not cost you the answer. This guide gives you a routine for the test and a routine for everyday practice.',
  short: [
    'Use the time before each recording to read the questions and guess what kind of answer is needed: a number, a name, a place.',
    'Speakers often change their mind. The first thing you hear is not always the answer.',
    'Train your ear every day with short recordings and dictation, not only with full tests.',
  ],
  sections: [
    {
      h2: 'Before the recording starts',
      blocks: [
        'The gap before a recording is the most valuable time you have. Use all of it.',
        {
          ol: [
            '**Read the questions** and underline the key words. They tell you what the speakers will talk about.',
            '**Predict the answer type.** A gap after "costs" needs a number. A gap after "the" needs a noun. A gap after "very" needs an adjective. Knowing this keeps your ears ready for the right kind of word.',
            '**Check the word limit,** for example "no more than two words".',
            '**Look at the layout.** In most tasks the answers come in the same order as the questions, so the form or table shows you where you are.',
          ],
        },
      ],
    },
    {
      h2: 'While you listen',
      blocks: [
        'In some exams you hear each recording only once, so use that time well.',
        {
          ul: [
            '**Follow the questions, not every word.** You only need to understand the parts that contain answers.',
            '**Write as you hear,** in short form. You can correct the spelling in the time you are given at the end.',
            '**If you miss one, let it go.** Thinking about the last question is the usual reason people miss the next two.',
            '**Keep your place.** Underline or tick each question as it passes, so that you always know which one is next.',
          ],
        },
        'Spelling matters. A correct word with a wrong spelling usually earns no mark, so check names, places and long words when you transfer your answers.',
      ],
    },
    {
      h2: 'When the answer changes',
      blocks: [
        'Test writers like to make you choose between two answers in the same recording. The speaker says one thing, then corrects it. Only the last version is right.',
        {
          example: {
            label: 'What you hear',
            lines: [
              '"The meeting is on Tuesday at ten. Sorry, I mean **Thursday**. The big room is free then."',
              'Question: When is the meeting? The answer is **Thursday**.',
            ],
          },
        },
        'Listen for the words that signal a change: **sorry, I mean, actually, in fact, on second thoughts, no, wait, rather, instead**, and "not this, but that". When you hear one of them, expect the answer to come right after it.',
      ],
    },
    {
      h2: 'Numbers, letters and spelling',
      blocks: [
        'Names, phone numbers, prices and dates are the most common gap answers, and some of them sound very much alike.',
        {
          table: {
            caption: 'Sounds that are easy to mix up',
            head: ['You may hear', 'How to tell the difference'],
            rows: [
              ['13 or 30', 'In thirTEEN the stress is on the end (teen). In THIRty the stress is on the start.'],
              ['15 or 50', 'The same: fifTEEN against FIFty.'],
              ['A, E and I', 'A sounds like "ay", E like "ee", I like "eye".'],
              ['G or J', 'G sounds like "jee", J like "jay".'],
              ['double letters', '"Double L" means two Ls together, so "Mitchell" can be spelled M-I-T-C-H-E-double L.'],
              ['prices', '"Four fifty" usually means 4.50, and "four fifteen" means 4.15.'],
            ],
          },
        },
        {
          tip: 'Practise writing numbers and spelling names that someone reads out. Ask a friend to read a list of names, dates and prices, or record yourself reading one and listen again a day later.',
        },
      ],
    },
    {
      h2: 'Accents and speed',
      blocks: [
        'Many exams, including IELTS, use speakers with different accents, so train your ear on more than one. Listen to a mix of British, American and other English if you can. At first, familiar accents feel easier. That is normal, and it passes with exposure.',
        'Real speech is also faster and less clear than a classroom recording. Speakers join words together ("what do you" becomes "whaddya"), drop small words, and stress only the important ones. Practising with real recordings is the only cure.',
      ],
    },
    {
      h2: 'Daily practice that builds your ear',
      blocks: [
        'Full tests show where you are. Short daily practice is what moves you forward. Mix these four:',
        {
          ul: [
            '**Easy listening for pleasure:** a podcast, a news summary or a series at your level, for 15 to 20 minutes. Aim to follow the main ideas, not every word.',
            '**Careful listening:** pick a one-minute clip. Listen once for the gist, a second time for the details, and a third time with the transcript, to find what you missed and why.',
            '**Dictation:** play one short sentence at a time and write exactly what you hear. Compare it with the transcript. This trains spelling, grammar and listening together, and one question type in the Duolingo English Test works this way.',
            '**Shadowing:** repeat after the speaker, matching the rhythm and stress. It trains your ear and your mouth at once.',
          ],
        },
        'Many free news sites for English learners publish short recordings with a transcript, read slowly and clearly. Search for "news for English learners" to find some.',
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'Here is a transcript, as if you were hearing it once. Read it once, quickly, as you would listen, then answer. Tap "Show the answer" to check.',
    text: {
      label: 'Transcript',
      title: 'A phone call to a restaurant',
      paragraphs: [
        '"Hello, I would like to book a table for Friday evening at seven. Sorry, make that seven thirty, because my brother\'s train arrives late. There will be five of us. The name is Mensah, that is M-E-N-S-A-H. And could we sit outside, if the weather is nice?"',
      ],
    },
    items: [
      { q: 'What time is the booking?', answer: '7.30 pm (seven thirty).', why: 'The caller says seven, then corrects it with "Sorry, make that seven thirty". The last version is the answer.' },
      { q: 'How many people will come?', answer: 'Five.', why: '"There will be five of us."' },
      { q: 'How do you write the surname?', answer: 'Mensah, spelled M-E-N-S-A-H.', why: 'The speaker spells it out. Write each letter as you hear it, then check you have all six.' },
      { q: 'Which words in the transcript tell you the answer is about to change?', options: ['"Hello, I would like to"', '"Sorry, make that"', '"If the weather is nice"'], answer: 1, why: '"Sorry, make that" is a correction signal. The new information follows it.' },
      { q: 'Which number is stressed on the last part: thirteen or thirty?', options: ['thirteen (13)', 'thirty (30)'], answer: 0, why: 'In thirTEEN the stress is on the end. In THIRty it is on the first part. Listening for the stress is how you tell them apart.' },
    ],
  },
  practise: {
    heading: 'Practise listening on ELLTPulse',
    intro: 'These are the parts of ELLTPulse that practise what this guide covers:',
    items: [
      '**Listening tests with audio** in Practice, in the ELLT and IELTS style, with an explanation after every answer. Use headphones.',
      '**The Duolingo English Test area** has Listen and Type, which is a dictation task, and Interactive Listening, plus tasks where you listen and then speak.',
      '**Mock tests** include a listening section, so you can practise sitting through one with a clock running.',
    ],
  },
  related: [
    { to: '/english-speaking-practice', text: 'Clear pronunciation and a good ear improve together. Learn the sounds and rhythms of English.' },
    { to: '/duolingo-english-test-practice', text: 'Listen and Type and the other Duolingo English Test question types, explained.' },
    { to: '/english-vocabulary-practice', text: 'You can only hear words that you know. Learn them so they stay.' },
  ],
}

export default function Listening(props) {
  return <TopicPage content={CONTENT} {...props} />
}
