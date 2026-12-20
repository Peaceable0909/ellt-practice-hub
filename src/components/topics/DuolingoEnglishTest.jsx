import TopicPage from './TopicPage'

// The Duolingo English Test guide (src/lib/topics.js has its address, title and description).
// Question types and the rules come from the DET area of the app, which follows Duolingo's own published booklet. Every example here is written for this site.
export const CONTENT = {
  path: '/duolingo-english-test-practice',
  h1: 'Duolingo English Test practice: what to expect and how to prepare',
  lead: 'The Duolingo English Test (DET) is an English test you take on your own computer at home. It has many short question types instead of a few long sections, so the best preparation is to know each type and practise it. This guide explains how the test is built, what each question type asks you to do, and a four-week plan.',
  short: [
    'The DET is taken online at home. It is adaptive, so the questions change as you answer.',
    'It takes about an hour and gives a score from 10 to 160.',
    'There are many short question types. Learn each one, so that nothing surprises you on the day.',
    'ELLTPulse is independent. It is not part of Duolingo, and its scores are practice estimates.',
  ],
  sections: [
    {
      h2: 'How the test is built',
      blocks: [
        'The DET is an online test that you take on a computer with a camera and a microphone, in a quiet room, with nobody else there. The questions are adaptive. That means the test chooses what comes next from your earlier answers, so two people do not see the same questions.',
        'It takes about one hour. Your overall score is from 10 to 160. You also get four smaller scores, and each one combines two skills: literacy (reading and writing), comprehension (reading and listening), conversation (listening and speaking) and production (writing and speaking). Two of your answers, a short writing sample and a short speaking sample, can be seen by the schools you send your results to.',
        'Duolingo updates the test from time to time. Before you book, read the current details on [Duolingo\'s own site](https://englishtest.duolingo.com), including the price, the ID it accepts and which schools accept the test.',
      ],
    },
    {
      h2: 'The question types',
      blocks: [
        'These are the names Duolingo uses for its question types. In the real test they come in a different order, and the exact mix changes from test to test.',
        { h3: 'Reading' },
        {
          ul: [
            '**Read and Complete.** A passage has words that are unfinished, because the second half of each word is missing. Type the missing letters. Use the topic and the grammar of the sentence to work out each word.',
            '**Read and Select.** You see single words and decide whether each one is a real English word. Choose "real" only for words you know. Words that look real but are not are the trap.',
            '**Fill in the Blanks.** A sentence has one unfinished word. Check which kind of word fits (noun, verb or adjective), then use the letters you can see.',
            '**Interactive Reading.** One passage, then several tasks about it: completing sentences, completing the passage, highlighting the answer to a question, picking the main idea and choosing a title. Read the whole passage before you answer.',
          ],
        },
        { h3: 'Listening' },
        {
          ul: [
            '**Listen and Type.** You hear a sentence and type exactly what you hear. You can listen more than once. On the first listen, follow the meaning. Use the replays to check spelling and small words such as "a" and "the".',
            '**Interactive Listening.** You follow a conversation and choose the best reply when it is your turn. Then you write a short summary. Think about who is talking and what the other person just said.',
          ],
        },
        { h3: 'Writing' },
        {
          ul: [
            '**Write About the Photo.** You describe a photo in writing in a short time. Name the main things you can see, and say where they are and what is happening.',
            '**Interactive Writing.** You answer a question, then a follow-up question. Answer every part of each one, and keep your tone formal.',
            '**Writing Sample.** You write about a question for a few minutes. This answer can be read by the schools you send your score to, so plan first and leave a minute to check.',
          ],
        },
        { h3: 'Speaking' },
        {
          ul: [
            '**Read Aloud.** You see a sentence and say it. Read it silently first, then speak clearly at a natural pace.',
            '**Speak About the Photo.** You look at a photo and speak about it. Go beyond naming objects: say where they are and what might be happening.',
            '**Read Then Speak.** You read a question, prepare for a few seconds and speak about it. Keep the question in sight so that you answer every part.',
            '**Listen Then Speak.** You hear a question and speak about it. You cannot hear it again once you start, so keep the key words in mind.',
            '**Speaking Sample.** You speak for up to three minutes about a question. This answer can also be heard by the schools you send your score to.',
          ],
        },
      ],
    },
    {
      h2: 'How the scoring works, in plain words',
      blocks: [
        'The test does not mark you one section at a time. It uses your answers across all the question types to estimate your level, then reports one overall score and the four smaller scores. Because the test adapts, you cannot work out your score while you take it, so do not try. Answer each question as well as you can and move on.',
        'The practice scores on ELLTPulse are estimates. They show whether you are improving, but they are not the same as an official result. For an official practice test, use the free one on the official site.',
      ],
    },
    {
      h2: 'A four-week plan',
      blocks: [
        'If your test is four weeks away, you can follow this plan. If you have less time, keep the order and shorten each stage.',
        {
          table: {
            caption: 'Four weeks to get ready',
            head: ['Week', 'Focus', 'What to do'],
            rows: [
              ['1', 'Learn the types', 'Try every question type once, slowly. Note which ones feel hardest.'],
              ['2', 'Reading and listening', 'Practise the short reading and listening types every day, with the timer on. Keep a list of the spelling mistakes you make in Listen and Type.'],
              ['3', 'Writing and speaking', 'Each day, do one photo task and one longer speaking or writing answer. Read the feedback and fix your three most common mistakes.'],
              ['4', 'Test conditions', 'Do a full practice run at the same time of day as your test, in a quiet room, with the rules below. Rest the day before.'],
            ],
          },
        },
      ],
    },
    {
      h2: 'The rules and test day',
      blocks: [
        'The test is strict because it is taken at home. Practise in the same conditions, so that the rules feel normal on the day. Duolingo publishes the full rules on its website. These are among the ones people break most often:',
        {
          ul: [
            'Keep your eyes on the screen. Do not look away to read notes or another device.',
            'Do not speak during questions that are not speaking questions.',
            'Do not take notes or use any written prompts.',
            'Do not memorise whole answers. Duolingo\'s rules warn that answers too similar to those of earlier test takers can be disqualified.',
            'Use a quiet room with nobody else in it, no headphones, no phone in reach and no other programs open.',
          ],
        },
        {
          tip: 'Check your computer, camera, microphone and internet connection a day before. A problem you find the night before is easy to fix. One you find ten minutes before the test is stressful.',
        },
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'These are in the style of two question types: choosing the right spelling (as in Listen and Type) and finishing a word (as in Read and Complete). Answer before you open the answer.',
    items: [
      { q: 'In Listen and Type you hear a sentence with the word "accommodate". Which spelling is correct?', options: ['acommodate', 'accommodate', 'accomodate'], answer: 1, why: 'The word has a double c and a double m: accommodate.' },
      { q: 'Choose the correct spelling.', options: ['definately', 'definitly', 'definitely'], answer: 2, why: 'The word is "definitely". It contains the word "finite", which can help you remember it.' },
      { q: 'Choose the correct spelling.', options: ['receive', 'recieve', 'receeve'], answer: 0, why: '"I before e, except after c": after c it is "ei", so "receive".' },
      { q: 'Choose the correct spelling.', options: ['seperate', 'separate', 'separete'], answer: 1, why: 'There is "a rat" in "separate". The word is separate.' },
      { q: 'Finish the word: "I was too tir__ to walk any further."', answer: 'ed (tired)', why: 'The sentence needs an adjective that means "very sleepy or weary", so "tired".' },
      { q: 'Finish the word: "Everyone came exc___ Tom, who was ill."', answer: 'ept (except)', why: 'The missing word means "but not", so "except". Do not confuse it with "accept".' },
    ],
  },
  practise: {
    heading: 'Practise the Duolingo English Test on ELLTPulse',
    intro: 'The DET area of ELLTPulse has practice for each of the question types above:',
    items: [
      '**Every question type, one at a time,** with a short explanation of how it works and a tip.',
      '**A Quick Check of about twelve minutes,** a mix of reading and listening questions that are marked straight away. It is a good place to start.',
      '**AI feedback on writing and speaking.** For speaking, your browser turns your voice into text and the AI reads the text.',
      '**Sample questions, audio and photos** come from the sample questions booklet that Duolingo published (March 2025). The booklet belongs to Duolingo, Inc., and the app credits it. For a free practice test from Duolingo itself, see [its website](https://englishtest.duolingo.com).',
    ],
  },
  related: [
    { to: '/english-speaking-practice', text: 'Build an answer in the shape the speaking tasks need, and practise alone.' },
    { to: '/english-writing-practice', text: 'Plan and write clear paragraphs, quickly.' },
    { to: '/english-listening-practice', text: 'Train your ear for Listen and Type and Interactive Listening.' },
  ],
}

export default function DuolingoEnglishTest(props) {
  return <TopicPage content={CONTENT} {...props} />
}
