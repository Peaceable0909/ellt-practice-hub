import TopicPage from './TopicPage'

// The "learn English on your own" guide (src/lib/topics.js has its address, title and description). Every example here is written for this site.
export const CONTENT = {
  path: '/english-learning',
  h1: 'How to learn English on your own, step by step',
  lead: 'You do not need a classroom to improve your English, but you do need a plan. This guide shows how to pick a goal, how much to study, what to do each day of the week, and how to see that you are getting better. It works whether you are preparing for an exam or simply want to use English with more confidence.',
  short: [
    'Choose one goal and one date. "Better English" is too vague to plan for.',
    'Thirty minutes on five days beats three hours once a week.',
    'Practise all four skills: reading, listening, writing and speaking.',
    'Review your mistakes. Most progress comes from fixing the same errors for good.',
  ],
  sections: [
    {
      h2: 'Start with a goal and a date',
      blocks: [
        'A good goal says what you want to do, and by when. Compare "I want better English" with "I want to read a university article without a dictionary by September". The second one tells you what to practise.',
        'Be careful with the time. Moving up a level takes months, not weeks, and it is different for every person. Be wary of any course that promises a new level in thirty days. A goal you can really reach keeps you going. One you cannot reach makes you give up.',
        'If you are preparing for an exam, write down the exam, the date, the score you need and the parts you find hardest. Then plan backwards from the date.',
      ],
    },
    {
      h2: 'Know your level',
      blocks: [
        'Many courses and tests describe English ability with six levels, from A1 to C2. This scale is called the CEFR (the Common European Framework of Reference for Languages), and it comes from the Council of Europe. Exams such as IELTS and the Oxford ELLT say how their scores compare with it, although each test is different. Here is what the levels mean in plain words.',
        {
          table: {
            caption: 'The six CEFR levels in plain words',
            head: ['Level', 'Name', 'What you can usually do'],
            rows: [
              ['A1', 'Beginner', 'Use simple everyday phrases and introduce yourself.'],
              ['A2', 'Elementary', 'Talk about familiar things, such as family, shopping and work, in simple sentences.'],
              ['B1', 'Intermediate', 'Cope with most situations when you travel, describe experiences and give reasons for your plans.'],
              ['B2', 'Upper intermediate', 'Talk with fluent speakers without strain, write clear detailed text and explain a point of view.'],
              ['C1', 'Advanced', 'Use English flexibly for study and work, and understand long, demanding texts.'],
              ['C2', 'Proficiency', 'Understand almost everything and express yourself precisely, even in complex situations.'],
            ],
          },
        },
        'Use these as a rough guide only. A website cannot certify your level, and ELLTPulse does not. Only an exam taken in the proper conditions can do that. For now, you only need to know roughly where you start, so that you practise at the right difficulty.',
      ],
    },
    {
      h2: 'A weekly plan you can keep',
      blocks: [
        'The best plan is one you can do on a bad day. Aim for thirty to forty-five minutes, five or six days a week, with a different focus each day. Practising each skill once a week stops you from leaving your weakest skill until last.',
        {
          table: {
            caption: 'A sample week',
            head: ['Day', 'Focus', 'What to do'],
            rows: [
              ['Monday', 'Grammar and words', 'Learn one grammar point, then five new words, each in a sentence of your own.'],
              ['Tuesday', 'Reading', 'Read one short text, answer the questions, and note three new words.'],
              ['Wednesday', 'Listening', 'Listen to one recording twice, then check it against the transcript.'],
              ['Thursday', 'Writing', 'Write one short paragraph, check it, then rewrite your weakest sentence.'],
              ['Friday', 'Speaking', 'Answer two questions out loud and record one of them.'],
              ['Saturday', 'Mixed', 'Review your mistakes from the week and do a short mixed quiz.'],
              ['Sunday', 'Rest', 'Rest, or review for ten minutes.'],
            ],
          },
        },
        'If you only have twenty minutes, do the focus for the day and skip the rest. A short session you finish is better than a long one you skip.',
      ],
    },
    {
      h2: 'Habits that make learning stick',
      blocks: [
        'Four small habits do most of the work, and none of them takes long.',
        { h3: 'Review on a schedule' },
        'You forget most of what you learn within a few days unless you see it again. Review new material after one day, after three days and after about a week. Each review is quick, and each one makes the memory last longer.',
        { h3: 'Use new language straight away' },
        'Say or write a new word or phrase in a sentence about your own life within a day of learning it. "I will meet my cousin on Friday" is easier to remember than a list of words with their meanings.',
        { h3: 'Keep an error log' },
        'When you make a mistake in a lesson, a test or your own writing, write down the wrong sentence and the correct one. Read your log once a week. You will soon see which mistakes keep coming back, and those are the ones to work on.',
        { h3: 'Choose the right difficulty' },
        'Read and listen to material you can mostly understand. If there is more than about one unknown word in every ten, the text is too hard to learn from, so find an easier one. If you know every word, it is too easy, so find a harder one. Learning happens in between.',
      ],
    },
    {
      h2: 'See your progress',
      blocks: [
        'Progress in a language is slow, and it is easy to feel that you are not improving. Keep a simple record. Write the date, what you did and how you felt about it. Once a month, repeat the same short test, and compare your scores. A rising line on a chart is more encouraging than a feeling.',
        {
          ul: [
            '**Track what you can do, not just scores.** "Today I understood a news clip without subtitles" is progress.',
            '**Look at your mistakes as well as your marks.** A mistake you no longer make is a real gain.',
            '**Ask for feedback.** A teacher, a friend who speaks good English or an AI tool can show you errors you cannot see yourself. Check important corrections with a teacher.',
          ],
        },
      ],
    },
    {
      h2: 'Mistakes that slow people down',
      blocks: [
        'These six mistakes slow many learners down. See whether you make any of them.',
        {
          ul: [
            '**Only studying rules.** Knowing the rule is not enough. You also need to use it, in your own sentences.',
            '**Learning long word lists with no sentences.** Words learned alone are quickly lost.',
            '**Only listening and reading.** These are important, but they do not train your mouth or your pen.',
            '**Never reviewing mistakes.** Without review, you repeat the same error for years.',
            '**Changing method every week.** A good plan done for three months beats a perfect plan done for three days.',
            '**Waiting to feel ready to speak.** Speak early, even badly. Nobody feels ready.',
          ],
        },
      ],
    },
  ],
  exercise: {
    heading: 'Find your starting point',
    intro: 'These four questions get harder as you go. They cannot give you a real level, but they show where to start. Answer each one before you open the answer.',
    items: [
      { q: 'My brothers ___ at school now.', options: ['is', 'are', 'be'], answer: 1, why: '"Brothers" is plural, so we use "are".' },
      { q: 'Yesterday I ___ to the market and bought some rice.', options: ['go', 'goes', 'went'], answer: 2, why: '"Yesterday" shows the past, and the past of "go" is "went".' },
      { q: 'If I ___ more time, I would learn another language.', options: ['have', 'had', 'will have'], answer: 1, why: 'For an unreal or unlikely situation, we use the past form after "if" ("If I had...") and "would" in the other half.' },
      { q: 'Hardly ___ the meeting started when the power went off.', options: ['had', 'did', 'has'], answer: 0, why: '"Hardly" at the start of a sentence is followed by "had" and the past participle: "Hardly had the meeting started..."' },
    ],
  },
  practise: {
    heading: 'Learn and practise on ELLTPulse',
    intro: 'ELLTPulse is a free place to follow a plan like this one:',
    items: [
      '**The Learn path** has 27 short lessons in 7 units, from building a sentence to words that go together, reading for meaning, and "can", "must" and "should". Each lesson shows a rule, then asks 8 or 9 questions, with a reason after every answer. Questions you miss come back later, and lessons return for review after 1, 3 and 7 days. Units 1 to 6 each end with a 10-question challenge, and you can try the challenge first if you think you already know the unit. Unit 7 is a checkpoint: three lessons that mix what you learned in units 1 to 6, then a 20-question test of the whole section.',
      '**The Daily 5** is five questions a day, one each from vocabulary, word choice, grammar, fixing a sentence and reading. It takes a few minutes, so it is easy to keep a streak.',
      '**The Today page** shows your next lesson, your Daily 5, your day streak and your study plan.',
      '**Practice areas** for reading, listening, writing and speaking, and full mock tests when you are ready.',
      '**The Progress page** shows estimates of your band scores. They are not official, but they show how you are moving.',
    ],
  },
  related: [
    { to: '/english-grammar-practice', text: 'The rules that cost marks, with short examples and an exercise.' },
    { to: '/english-vocabulary-practice', text: 'Learn words with their partners and review them on a schedule.' },
    { to: '/english-speaking-practice', text: 'Practise speaking alone with a simple answer shape and a five-minute routine.' },
  ],
}

export default function EnglishLearning(props) {
  return <TopicPage content={CONTENT} {...props} />
}
