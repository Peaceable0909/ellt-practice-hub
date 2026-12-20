import TopicPage from './TopicPage'

// The Oxford ELLT guide (src/lib/topics.js has its address, title and description).
// The facts about the test come from the test provider's own pages, read on 19 December 2026, and the guide says so. Do not add a price, and do not state
// anything about the test that those pages do not say. Every example here is written for this site.
export const CONTENT = {
  path: '/oxford-ellt-practice',
  h1: 'Oxford ELLT practice: the four parts and how to prepare',
  lead: 'The Oxford ELLT is an English test with four parts: reading, writing, listening and speaking. This guide explains what each part asks, how the results work, and how to prepare with a four-week plan. It also lists what to check before you book, because the details can change.',
  short: [
    'The Oxford ELLT (Oxford English Language Level Test) is created and run by OI Digital Institute.',
    'It has four parts: reading, writing, listening and speaking. Each part counts equally.',
    'Speaking is a live conversation with an examiner.',
    'Read the provider\'s current details before you book. ELLTPulse is independent and is not connected to the test provider.',
  ],
  sections: [
    {
      h2: 'What the Oxford ELLT is',
      blocks: [
        'The Oxford ELLT, short for Oxford English Language Level Test, is an English language test created and run by OI Digital Institute (Oxford International). It tests the four skills in one sitting: reading, writing, listening and speaking.',
        'According to the provider, the test comes in two forms. The Digital version is taken fully online, with identity checks and supervision during the test. The Global version is taken in person at an approved test centre and takes around three hours.',
        'The details in this guide come from the provider\'s own pages, which we read on 19 December 2026. Tests change, so treat them as a guide, and check the [provider\'s own page](https://oidigitalinstitute.com/oxford-language-level-test-oxford-ellt/) before you book.',
      ],
    },
    {
      h2: 'The four parts',
      blocks: [
        'The table shows how the provider describes each part. Use it to plan your practice.',
        {
          table: {
            caption: 'The four parts, as described by the provider (read on 19 December 2026)',
            head: ['Part', 'Time', 'Questions', 'What to know'],
            rows: [
              ['Reading', '40 minutes', '30 questions', 'Three texts.'],
              ['Writing', '50 minutes', '2 questions', 'Two writing tasks, with word counts from 80 to 250 words.'],
              ['Listening', '25 minutes', '32 questions', 'Three audio tracks.'],
              ['Speaking', '25 minutes', '4 sections', 'A live conversation with an examiner.'],
            ],
          },
        },
        'The times are the provider\'s. Use them to plan your practice: for example, 40 minutes for 30 reading questions is about 80 seconds for each question, and that includes the time you spend reading the texts.',
      ],
    },
    {
      h2: 'How the results work',
      blocks: [
        'The provider says each part is marked on a 12-point scale, and that the scale is matched to IELTS bands and to CEFR levels. The overall result is the average of the four parts, and each part has equal weight. A weak part therefore lowers your overall result, even when the others are strong.',
        'The provider also says results come within 48 hours, and that the certificate shows the IELTS equivalent but is not an IELTS certificate. If you need a test result for a school, an employer or a visa, ask them first whether they accept the Oxford ELLT. Do not assume that they do.',
      ],
    },
    {
      h2: 'How to prepare, part by part',
      blocks: [
        'Each part rewards a slightly different kind of practice.',
        { h3: 'Reading' },
        'Skim each text first for the topic and the shape of the argument. Then read the questions and look for the answers, instead of reading every word. If a question takes more than about a minute and a half, mark it, move on and come back. Our [reading guide](/english-reading-practice) shows the steps in detail.',
        { h3: 'Writing' },
        'You have two tasks in 50 minutes, so decide your time before you start. For example, about 15 minutes for a shorter task, 30 for a longer one and 5 to check. Plan briefly, answer every part of the task, and write in a formal style. Short sentences you can control are better than long ones that go wrong. See the [writing guide](/english-writing-practice) for a plan you can repeat.',
        { h3: 'Listening' },
        'Read the questions before each track plays, and decide what kind of answer you need: a number, a name, a place or a reason. Answers usually come in the same order as the questions. Write quickly and check your spelling at the end. Our [listening guide](/english-listening-practice) has a routine for this.',
        { h3: 'Speaking' },
        'The speaking part is live, so you can ask for help the way you would in a normal conversation. If you did not hear or understand a question, say, "Sorry, could you repeat that, please?" Answer in three steps: your answer, a reason and an example. Practise by recording yourself, as the [speaking guide](/english-speaking-practice) suggests.',
      ],
    },
    {
      h2: 'A four-week plan',
      blocks: [
        'With four weeks to go, this plan gives each skill its turn. With less time, keep the order and spend less time on each stage.',
        {
          table: {
            caption: 'Four weeks to get ready',
            head: ['Week', 'Focus', 'What to do'],
            rows: [
              ['1', 'Know the test', 'Read the provider\'s page and try its free sample tests untimed. Write down which part feels hardest.'],
              ['2', 'Reading and listening', 'Practise one reading text and one listening track a day. Check each wrong answer and write down why it was wrong.'],
              ['3', 'Writing and speaking', 'Write two tasks in the time limit, and record yourself answering four speaking questions. Get feedback and fix your three most common mistakes.'],
              ['4', 'Full practice', 'Do a full mock with all four parts in one sitting. Then work on your weakest part, and rest the day before the test.'],
            ],
          },
        },
      ],
    },
    {
      h2: 'Before you book',
      blocks: [
        'These checks take a few minutes and can save you trouble later.',
        {
          ul: [
            '**Check the current format.** Look at the provider\'s page for the times, the number of questions and the results time.',
            '**Check who accepts it.** Ask your school, employer or visa office whether they accept the Oxford ELLT, and which score they need.',
            '**Check the technology and ID rules** for the Digital version, and test your equipment a day before.',
            '**Read the provider\'s terms** for the price, cancellation and retakes. We do not list prices here, because they change.',
          ],
        },
        'The provider offers [free sample tests](https://oxfordellt.com/sample-tests/). They are the best way to see what the real questions look like.',
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'Four questions on planning and strategy. Answer before you open the answer.',
    items: [
      { q: 'The reading part has 30 questions in 40 minutes. About how long is that for each question, including the time for reading the texts?', options: ['40 seconds', '80 seconds', '120 seconds'], answer: 1, why: '40 minutes is 2,400 seconds. Divided by 30 questions, that is 80 seconds each.' },
      { q: 'You have 50 minutes for two writing tasks. What is the best plan?', options: ['Write the first task as fast as you can and see how much time is left.', 'Spend all the time on the longer task.', 'Decide a time for each task before you start, and keep a few minutes to check.'], answer: 2, why: 'A plan stops one task from using the time of the other, and a final check catches small mistakes.' },
      { q: 'In the speaking part you did not hear the examiner\'s question clearly. What should you do?', options: ['Say, "Sorry, could you repeat that, please?"', 'Stay silent until the examiner moves on.', 'Guess and answer a different question.'], answer: 0, why: 'The speaking part is a live conversation, and asking politely for a repeat is natural. Answering the wrong question loses marks.' },
      { q: 'Which sentence is best for a formal writing task?', options: ['I\'m writing \'cause I wanna ask about the course.', 'I am writing to ask about the course.', 'Hey, I wanna ask you about the course.'], answer: 1, why: 'It is complete, polite and formal. The others use informal spoken forms ("cause", "wanna") that do not belong in a formal task.' },
    ],
  },
  practise: {
    heading: 'Practise for the Oxford ELLT on ELLTPulse',
    intro: 'ELLTPulse is an independent practice site. Here is what it offers for each part:',
    items: [
      '**Reading and listening practice** with questions that are marked straight away, and a reason for each answer.',
      '**Writing practice with AI feedback.** You can type your answer, or take a photo of your handwriting.',
      '**Speaking practice with AI feedback.** Your browser turns your voice into text, and the AI reads what you said.',
      '**A full mock test** that puts all four sections back to back, so that you can practise your timing.',
      '**Band estimates on the Progress page.** They are practice estimates and are not the same as an official result.',
    ],
  },
  related: [
    { to: '/english-reading-practice', text: 'Skim, scan and answer, with a practice passage.' },
    { to: '/english-writing-practice', text: 'A method for planning and writing clear answers in the time you have.' },
    { to: '/english-speaking-practice', text: 'Practise speaking alone, record yourself and stay calm.' },
  ],
}

export default function OxfordEllt(props) {
  return <TopicPage content={CONTENT} {...props} />
}
