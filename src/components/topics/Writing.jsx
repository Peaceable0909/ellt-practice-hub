import TopicPage from './TopicPage'

// The writing guide (src/lib/topics.js has its address, title and description). Every example here is written for this site.
export const CONTENT = {
  path: '/english-writing-practice',
  h1: 'English writing practice: a method you can repeat',
  lead: 'A good writing answer is rarely a lucky one. It comes from a method: understand the task, plan, write in clear paragraphs, link your ideas, then check. This guide shows each step, with a weak paragraph and a stronger one so you can see exactly what changes.',
  short: [
    'Spend the first five minutes planning. A short plan stops you running out of ideas halfway.',
    'Answer the question that was asked. A fluent essay on the wrong topic loses marks.',
    'Write one idea in each paragraph: a main sentence, a reason, and an example.',
  ],
  sections: [
    {
      h2: 'Understand the task',
      blocks: [
        'Before you write a word, find the topic and the instruction. The instruction is often a short phrase such as "discuss both views", "to what extent do you agree", "describe", "compare" or "give reasons". It tells you what shape the answer should have.',
        'Count the parts of the question. If it asks two things (for example, "why is this happening and what can be done?"), your answer needs a part for each. Missing one part is one of the most common reasons for a low score.',
        'In the IELTS Academic writing test, Task 1 asks you to describe a chart, graph, table, process or map in at least 150 words, and Task 2 is an essay of at least 250 words. You have 60 minutes in total, and Task 2 counts for more than Task 1, so most people give it about 40 minutes. Other tests differ. Check the instructions for your own exam.',
      ],
    },
    {
      h2: 'Plan for five minutes',
      blocks: [
        'A plan does not have to be long. It has to tell you what to say before you start, so that you can spend your time on how to say it.',
        {
          example: {
            label: 'Question: Some people think children should start school later than seven. Do you agree?',
            lines: [
              '**My view:** I partly agree. Children should start learning early, but through play and not formal lessons.',
              '**Paragraph 1:** Young children learn best by playing. Example: a five-year-old learns numbers by counting stones.',
              '**Paragraph 2:** Starting formal school early helps some children, especially those whose homes have few books. Example: a nursery that teaches reading sounds.',
              '**Conclusion:** A mix works best: play-based learning early, formal lessons later.',
            ],
          },
        },
      ],
    },
    {
      h2: 'Build clear paragraphs',
      blocks: [
        'A paragraph should do one job. A simple shape is **point, reason, example**: say your point, explain why, then give a specific example. Compare these two paragraphs on the same topic.',
        {
          example: {
            label: 'Weak paragraph',
            lines: ['Technology is good. It helps people. People use phones. It is very useful for studying and many other things.'],
          },
        },
        {
          example: {
            label: 'Stronger paragraph',
            lines: ['Technology helps students learn at their own pace. For example, a student who finds fractions difficult can watch a short video three times, while a classmate moves on to the next topic. This kind of choice is hard to offer in a crowded classroom.'],
          },
        },
        'What changed? The strong paragraph has one main idea in its first sentence, a reason that explains it, and a specific example. Its sentences also belong together, because each one picks up the idea of the one before it.',
      ],
    },
    {
      h2: 'Link your ideas',
      blocks: [
        'Linking words show how one idea relates to another. Use them where the relationship is real, and not in every sentence.',
        {
          table: {
            caption: 'Linking words',
            head: ['To show', 'Use', 'Example'],
            rows: [
              ['adding', 'also, in addition', 'The course is cheap. **In addition**, it is online.'],
              ['contrast', 'however, although, but', '**Although** it is cheap, it is demanding.'],
              ['reason', 'because, since', 'I chose it **because** it is flexible.'],
              ['result', 'so, as a result', 'It is flexible. **As a result**, I can work and study.'],
              ['example', 'for example, for instance', 'Many courses are online. **For instance**, mine is.'],
            ],
          },
        },
        {
          tip: '"However" begins a new sentence and is followed by a comma. "Although" joins two parts of one sentence. Do not use both for the same idea: "Although it is cheap, however it is hard" is wrong.',
        },
      ],
    },
    {
      h2: 'Be accurate first, then add range',
      blocks: [
        'Markers look at accuracy and at range. If your basic sentences contain many errors, adding difficult structures usually lowers your score. Make sure subject-verb agreement, tenses and articles are correct, then add variety: a few longer sentences with although, because or which, and some precise vocabulary.',
        'Learned phrases are fine. Whole memorised paragraphs usually do not fit the question, and a reader can tell, which can cost marks. Learn flexible phrases, such as "One advantage of this is...", and fill them with ideas that answer the question you were asked.',
      ],
    },
    {
      h2: 'Check your work in the last five minutes',
      blocks: [
        'Keep the last five minutes for checking, even if you feel you have not finished. A quick check finds more marks than one more sentence.',
        {
          ul: [
            'Did I answer every part of the question?',
            'Does each paragraph have one clear idea?',
            'Verbs: is the tense right, and does the verb agree with its subject (he works, they work)?',
            'Articles and plurals: a, an, the, and -s on plural nouns.',
            'Spelling of easy words, and a full stop at the end of every sentence.',
            'Is my word count above the minimum?',
          ],
        },
        'Read the answer as if someone else wrote it. You will see mistakes that you could not see while writing.',
      ],
    },
    {
      h2: 'Use feedback well',
      blocks: [
        'Feedback only helps if you change something because of it. After a correction from a teacher, a friend or a tool such as AI feedback:',
        {
          ol: [
            'Pick **two or three** points to work on, not twenty.',
            '**Rewrite the same answer** using the corrections. Writing it a second time is where the learning happens.',
            'Add each repeated mistake to your error log, with the rule in your own words.',
          ],
        },
        'Treat AI feedback as a second opinion. It is useful for finding patterns, but it can be wrong, and it is not an examiner.',
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'Answer all six before you check. Tap "Show the answer" to see the reason.',
    items: [
      { q: 'Which is the strongest first sentence for a paragraph?', options: ['Cities are big.', 'I think cities are good and bad.', 'Living in a city gives people more job choices than living in a village.'], answer: 2, why: 'It states one clear point that the paragraph can support with a reason and an example. The others are too vague.' },
      { q: 'Choose the best linking word. "The course is expensive. ___, it helped me get a better job."', options: ['Because', 'However', 'For example'], answer: 1, why: 'The second sentence is a surprise after the first, so it needs a word of contrast: however.' },
      { q: 'You have 40 minutes for an essay. Which plan is best?', options: ['Plan for 5 minutes, write for 30, check for 5.', 'Start writing at once and write for 40 minutes.', 'Write for 25 minutes and leave early.'], answer: 0, why: 'A short plan and a short check improve most answers more than extra writing time does.' },
      { q: 'Join the two sentences with "because": "I like walking. It is good for my health."', answer: 'I like walking because it is good for my health.', why: '"Because" joins the reason to the main idea. Note that it comes in the middle, without a full stop before it.' },
      { q: 'Fix the mistakes: "Some peoples thinks that school is not necessary."', answer: 'Some people think that school is not necessary.', why: '"People" is already plural, so there is no -s. The subject is plural, so the verb is think, not thinks.' },
      { q: 'The question asks "Why is this happening, and what can be done?" Your essay explains the causes in detail but says nothing about solutions. What is the main problem?', options: ['The essay is too long', 'Too many linking words', 'Part of the question has not been answered'], answer: 2, why: 'The question has two parts and the essay answers only one. Missing a part is one of the most common reasons for a low score.' },
    ],
  },
  practise: {
    heading: 'Practise writing on ELLTPulse',
    intro: 'These are the parts of ELLTPulse that practise what this guide covers:',
    items: [
      '**Writing practice.** Pick a prompt in Practice, write your answer, and get AI feedback on what to fix and how. You can type it, or take a photo of handwriting (up to 3 pages).',
      '**Mock tests** include a writing task, so you can practise planning and checking against the clock.',
      '**The Duolingo English Test area** has practice for its writing tasks, including describing a photo, interactive writing and the writing sample.',
      '**Every Learn lesson** ends with a question where you build a sentence or type a word yourself, so you practise producing English, not only choosing it.',
    ],
  },
  related: [
    { to: '/english-grammar-practice', text: 'The rules that cost the most marks in writing, with the mistakes beside them.' },
    { to: '/english-vocabulary-practice', text: 'Word families, collocations and paraphrasing, so you stop repeating the same words.' },
    { to: '/oxford-ellt-practice', text: 'How the Oxford ELLT writing part is built, and how to prepare for it.' },
  ],
}

export default function Writing(props) {
  return <TopicPage content={CONTENT} {...props} />
}
