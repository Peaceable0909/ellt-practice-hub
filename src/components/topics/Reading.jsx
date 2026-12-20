import TopicPage from './TopicPage'

// The reading guide (src/lib/topics.js has its address, title and description). The passage in the exercise was written for this site.
export const CONTENT = {
  path: '/english-reading-practice',
  h1: 'English reading practice: read less, answer more',
  lead: 'In most English exams you cannot read every word and still finish on time. The skill is to find the part of the text that holds each answer. This guide explains how to skim and scan, how the common question types work, and which traps lose marks. It ends with a short passage to try.',
  short: [
    'Read the questions first, then the text. You are hunting for answers, not reading for pleasure.',
    'Skim to see the shape of the text. Scan to find a name, a number or a key word.',
    'In True, False, Not Given, "Not Given" means the text does not say. Never use what you already know.',
  ],
  sections: [
    {
      h2: 'Read with a purpose',
      blocks: [
        'Reading for an exam is different from reading for pleasure. You have a fixed time and a list of questions, so the questions tell you what matters in the text. A steady order works for most tests:',
        {
          ol: [
            '**Spend one minute on the questions.** Read them all. Underline the key words in each: names, numbers, places and unusual words.',
            '**Skim the text** (see below) to understand what it is about and how it is organised.',
            '**Answer in order,** scanning for each key word. In many tests the answers appear in the same order as the questions.',
            '**Check the limit** on each answer: one word, up to three words, or a number.',
          ],
        },
        'Watch the clock. In a one-hour test with three passages, such as the IELTS Academic reading test, you have about 20 minutes for each passage. If a question is taking more than a minute or two, mark it and move on. A later question may help you find the answer.',
      ],
    },
    {
      h2: 'Skimming and scanning are two different skills',
      blocks: [
        'You use both in an exam, but at different moments. The table shows when each one helps.',
        {
          table: {
            caption: 'Skimming and scanning',
            head: ['', 'Skimming', 'Scanning'],
            rows: [
              ['Purpose', 'get the main idea and the structure', 'find one specific piece of information'],
              ['What you read', 'the title, the first and last sentence of each paragraph', 'only the area around your key word'],
              ['Speed', 'fast, moving down the page', 'very fast, eyes moving until the word appears'],
              ['Use it', 'before you start the questions', 'for every question that asks for a detail'],
            ],
          },
        },
        'To scan well, decide what the answer will look like before you look: a capital letter for a name, digits for a date or number, a noun for a gap. Your eyes will stop at the right shape.',
        {
          tip: 'The text rarely uses the same words as the question. If the question says "increased", the text may say "rose" or "went up". Look for the idea, not only the word.',
        },
      ],
    },
    {
      h2: 'The common question types',
      blocks: [
        'Exams ask the same few kinds of question again and again. Learn what each one is really asking.',
        {
          h3: 'Multiple choice',
        },
        'Read the question, find the part of the text, then compare each option with it. Wrong options are often partly true, but they say too much, say too little, or answer a different question. Cross out the ones you can prove wrong.',
        { h3: 'True, False, Not Given' },
        {
          ul: [
            '**True:** the text says the same thing, in different words.',
            '**False:** the text says the opposite.',
            '**Not Given:** the text does not say. It may be true in real life, but that does not matter.',
          ],
        },
        'Many students choose False when the answer is Not Given. Ask yourself: "Can I point to a sentence that says the opposite?" If you cannot, the answer is Not Given.',
        { h3: 'Matching headings' },
        'Read the first and last sentence of the paragraph and decide its main idea in a few words. Then look for the heading with the same idea. A heading that matches only one detail in the paragraph is usually a trap.',
        { h3: 'Sentence and summary completion' },
        'Find the sentence in the text, then copy the exact word or words that fit the gap. Check the grammar: if the gap needs a noun, a verb will not fit. Check the word limit as well.',
        'The Duolingo English Test also has short reading tasks, such as choosing the real English words in a list or completing the missing letters of words in a paragraph. These test vocabulary and spelling as much as reading. See the [Duolingo English Test guide](/duolingo-english-test-practice).',
      ],
    },
    {
      h2: 'Traps that lose marks',
      blocks: [
        'Questions often hide a few traps. Here are the common ones, and a better way to handle each.',
        {
          labels: ['The trap:', 'Instead:'],
          fix: [
            { wrong: 'Choosing "False" because you think the statement is wrong in real life.', right: 'Choose **only from the text**. If the text does not mention it, the answer is Not Given.', why: 'The test asks what the text says, not what is true in the world.' },
            { wrong: 'Choosing the option that uses the same words as the text.', right: 'Choose the option with the same **meaning** as the part of the text.', why: 'Exam writers often copy words into the wrong options on purpose.' },
            { wrong: 'Ignoring small words such as "all", "never", "usually" or "some".', right: 'Treat them as the **key** of the sentence.', why: '"Some people agree" and "all people agree" are different statements.' },
          ],
        },
      ],
    },
    {
      h2: 'Daily reading practice that builds speed',
      blocks: [
        'Speed comes from reading a lot at the right level, and not from reading fast. A simple daily routine takes about 20 minutes:',
        {
          ol: [
            '**Pick a short article at your level.** You should know about nine words out of ten. If you know fewer, it is too hard to learn from. If you know almost all of them, it is too easy.',
            '**Read it once for the main idea,** without stopping for words you do not know.',
            '**Read it again and underline up to five new words.** Guess each one from the sentence, then check.',
            '**Write a one-sentence summary** in your own words.',
          ],
        },
        'Free news sites written for English learners are a good place to find articles at different levels. Search for "news for English learners" to find some. Once a week, take one passage and answer questions on it against the clock.',
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'Read the passage once, quickly, then answer the questions. Give yourself about three minutes, and tap "Show the answer" only when you have decided.',
    text: {
      label: 'Passage',
      title: 'A quiet change on Mill Street',
      paragraphs: [
        'Last spring, the council closed Mill Street to cars on Saturdays. The shop owners were worried at first. They expected fewer customers, and they wrote a letter asking the council to think again. Instead, the street filled with people on foot. Cafes put tables outside, a market stall sold fruit, and children played in the road.',
        'After six months, the council counted the visitors. There were about a third more people than on a normal Saturday, and most shops said they had sold the same or more than before. The council now plans to close two more streets in the autumn, although some drivers say they have nowhere to park.',
      ],
    },
    items: [
      { q: 'What is the main idea of the passage?', options: ['Shop owners asked the council to close Mill Street.', 'Closing a street to cars on Saturdays brought more people and did not hurt most shops.', 'Drivers have nowhere to park in the town.'], answer: 1, why: 'This is the only option that covers the whole passage. The letter and the parking problem are details, and the first option is the opposite of what happened.' },
      { q: 'True, False or Not Given: Before the change, the shop owners were worried about losing customers.', options: ['True', 'False', 'Not Given'], answer: 0, why: 'The text says they "expected fewer customers", so they were worried. True.' },
      { q: 'True, False or Not Given: The council closed Mill Street to cars every day of the week.', options: ['True', 'False', 'Not Given'], answer: 1, why: 'The text says "on Saturdays". The statement says every day, so it is False.' },
      { q: 'True, False or Not Given: More than fifty shop owners signed the letter to the council.', options: ['True', 'False', 'Not Given'], answer: 2, why: 'The text mentions the letter but never says how many people signed it. It is Not Given.' },
      { q: 'In the passage, "think again" is closest in meaning to:', options: ['change its decision', 'remember something', 'ask a lawyer'], answer: 0, why: 'The owners wanted the council to reconsider, which means to change its decision.' },
    ],
  },
  practise: {
    heading: 'Practise reading on ELLTPulse',
    intro: 'These are the parts of ELLTPulse that practise what this guide covers:',
    items: [
      '**Reading tests** in Practice give you passages with questions and an explanation after every answer. You can show all tests, or only the ELLT style or only the IELTS Academic style.',
      '**The Learn path, unit 5,** is called Reading for meaning. It practises finding the main idea, finding a detail, reading between the lines, and working out a word you do not know.',
      '**The Duolingo English Test area** has practice for its reading question types.',
      '**The Daily 5** has one short reading question among its five.',
    ],
  },
  related: [
    { to: '/english-vocabulary-practice', text: 'The more words you know, the less you have to guess. Learn them so they stay.' },
    { to: '/english-listening-practice', text: 'The same habit of looking for the answer, but with your ears.' },
    { to: '/oxford-ellt-practice', text: 'How the Oxford ELLT reading part is built, and how to prepare for it.' },
  ],
}

export default function Reading(props) {
  return <TopicPage content={CONTENT} {...props} />
}
