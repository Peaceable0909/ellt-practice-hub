import TopicPage from './TopicPage'

// The vocabulary guide (src/lib/topics.js has its address, title and description). Every example here is written for this site.
export const CONTENT = {
  path: '/english-vocabulary-practice',
  h1: 'English vocabulary practice: learn words you can really use',
  lead: 'Knowing a word means more than recognising it. You can say it, spell it, put it in a sentence, and use it with the right partner words. This guide shows how to learn words so that they are still there when you need them in an exam, and ends with a short exercise on words that are easy to confuse.',
  short: [
    'Learn words in small groups and in sentences, not in long lists with translations.',
    'Learn the partner words too: you make a decision, you do not do one. Natural phrases are what readers and examiners notice.',
    'Review on a schedule: after a day, three days and a week. Meeting a word again just before you forget it is what builds memory.',
  ],
  sections: [
    {
      h2: 'What it means to know a word',
      blocks: [
        'When you meet a new word, there is more to learn than its meaning. A word you can only recognise helps you read. A word you can use helps you write and speak, and that needs five more things.',
        {
          example: {
            label: 'Everything about one word: decision',
            lines: [
              '**Meaning:** a choice you make after thinking.',
              '**Spelling and sound:** d-e-c-i-s-i-o-n, stress on the second part: de-CI-sion.',
              '**Grammar:** a noun, and you can count them: one decision, two decisions.',
              '**Partners:** make a decision (not "do"), a difficult decision, a final decision.',
              '**Style:** neutral, so it fits an essay and a conversation.',
            ],
          },
        },
      ],
    },
    {
      h2: 'Which words to learn first',
      blocks: [
        'A few thousand common words make up most of the English you read and hear. If you are still building your base, start with the common words and with the words from your own reading and listening. Free word lists made by researchers, such as the New General Service List, are a good place to check what is most useful.',
        'If you are preparing for an academic exam, add two more groups. The first is academic words that appear across subjects, such as analyse, estimate, factor, significant and require. The second is topic words for the subjects exams like to ask about: education, health, work, the environment, technology and travel. You do not need all of them. Ten good words on each topic will already make your writing and speaking sound more precise.',
      ],
    },
    {
      h2: 'Word families: one root, four jobs',
      blocks: [
        'Exams often ask for the right form of a word, in a gap or in your own sentence. When you learn a word, learn the family at the same time.',
        {
          table: {
            caption: 'Word families',
            head: ['Verb', 'Noun', 'Adjective', 'Adverb'],
            rows: [
              ['decide', 'decision', 'decisive', 'decisively'],
              ['succeed', 'success', 'successful', 'successfully'],
              ['create', 'creation', 'creative', 'creatively'],
              ['differ', 'difference', 'different', 'differently'],
            ],
          },
        },
        'The ending often tells you the job: -tion and -ment usually make nouns, -ful and -ive usually make adjectives, and -ly usually makes an adverb. Prefixes change the meaning: un-, dis- and in- often mean "not", as in unlikely, disagree and incorrect.',
        {
          fix: [
            { wrong: 'She made a quick decide.', right: 'She made a quick **decision**.', why: 'After "a quick" you need a noun. Decide is the verb.' },
            { wrong: 'He spoke very confident.', right: 'He spoke very **confidently**.', why: 'An adverb (ending in -ly) describes how he spoke.' },
          ],
        },
      ],
    },
    {
      h2: 'Collocations: the words that go together',
      blocks: [
        'Collocations are pairs and groups of words that English speakers use together. They cannot always be guessed, so they must be learned as small chunks. Using them correctly is one of the fastest ways to sound natural.',
        {
          fix: [
            { wrong: 'do a mistake', right: '**make** a mistake', why: 'We make mistakes, decisions, plans and progress.' },
            { wrong: 'make homework', right: '**do** homework', why: 'We do homework, exercise, research and the dishes.' },
            { wrong: 'strong rain', right: '**heavy** rain', why: 'Rain is heavy, while tea is strong. The pair is fixed.' },
            { wrong: 'say a lie', right: '**tell** a lie', why: 'We tell lies, stories, jokes and the truth.' },
          ],
        },
        {
          tip: 'Write new words with a partner, never alone. Do not write only "decision". Write "make a decision". When you review, the partner comes back with the word.',
        },
      ],
    },
    {
      h2: 'Say it another way: paraphrasing',
      blocks: [
        'Exams love paraphrase. In a reading test, the question rewords the sentence in the text. In writing and speaking, repeating the same word again and again looks like a small vocabulary. Practise saying the same idea with different words.',
        {
          table: {
            caption: 'Words with a similar meaning',
            head: ['Instead of', 'You can use', 'Careful'],
            rows: [
              ['increase', 'rise, grow, go up', '"Rise" has no object: prices rise. You raise prices.'],
              ['important', 'significant, essential, vital', '"Vital" and "essential" are stronger.'],
              ['problem', 'issue, difficulty, challenge', '"Challenge" sounds positive, "problem" does not.'],
              ['show', 'demonstrate, reveal, suggest', '"Suggest" is weaker. It is a hint, not proof.'],
            ],
          },
        },
        'Words with a similar meaning are almost never identical. Before you use a new synonym, check one example sentence in a dictionary to see which partners it takes.',
      ],
    },
    {
      h2: 'A simple method that works',
      blocks: [
        'Five steps, done in this order, turn a new word into one you can use.',
        {
          ol: [
            '**Choose 5 to 8 words a day** from what you read or hear, not from a random list. Words you met in a real text are easier to remember.',
            '**Write one sentence of your own** for each word, about your life. A sentence about you is easier to remember than a dictionary example.',
            '**Say the sentence out loud.** Your mouth and ears remember too.',
            '**Review on a schedule:** the next day, three days later and a week later. Look at the meaning and try to bring back the word, not the other way round. Trying to remember is what makes memory stronger.',
            '**Retire a word only after you have used it** in your own writing or speaking at least twice.',
          ],
        },
      ],
    },
    {
      h2: 'Words that are easy to confuse',
      blocks: [
        'Some pairs look or sound alike, and exams like them. Learn each pair with a short phrase of your own.',
        {
          table: {
            caption: 'Easily confused pairs',
            head: ['Pair', 'The difference', 'Example'],
            rows: [
              ['affect / effect', 'affect is usually the verb, effect is the noun', 'Stress can **affect** sleep. Stress has an **effect** on sleep.'],
              ['advice / advise', 'advice is the noun, advise is the verb', 'She gave me good **advice**. She **advised** me to wait.'],
              ['borrow / lend', 'you borrow from someone, they lend to you', 'May I **borrow** your pen? Could you **lend** me your pen?'],
              ['lose / loose', 'lose means not win or not keep, loose means not tight', 'Do not **lose** the key. This shirt is **loose**.'],
              ['then / than', 'then is about time, than compares', 'First eat, **then** study. She is taller **than** me.'],
            ],
          },
        },
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'Answer all six before you check. Tap "Show the answer" to see the reason.',
    items: [
      { q: 'The new law will ___ many families.', options: ['affect', 'effect'], answer: 0, why: 'You need a verb here ("will ___ families"). The everyday verb is affect. Effect is the noun, as in "an effect on families".' },
      { q: 'Could you ___ me your dictionary until tomorrow?', options: ['borrow', 'lend'], answer: 1, why: 'The other person gives it to you for a while, so they lend it. You would borrow it from them.' },
      { q: 'I need some ___ about which course to choose.', options: ['advice', 'advise'], answer: 0, why: '"Some ___" needs a noun, and advice is the noun. Advise is the verb.' },
      { q: 'Which phrase is natural English?', options: ['do a mistake', 'make a mistake', 'take a mistake'], answer: 1, why: 'The partner of "mistake" is make: make a mistake.' },
      { q: 'Which word means about the same as "rise" in "Prices rise every year"?', options: ['increase', 'reduce', 'remain'], answer: 0, why: 'Rise and increase both mean "go up". Reduce means the opposite and remain means "stay the same".' },
      { q: 'Write the correct form of the word in brackets: "She made an important ___ (decide) about her future."', answer: 'decision', why: 'After "an important" you need a noun, and the noun from decide is decision.' },
    ],
  },
  practise: {
    heading: 'Practise vocabulary on ELLTPulse',
    intro: 'These are the parts of ELLTPulse that practise what this guide covers:',
    items: [
      '**The Daily 5** has two vocabulary questions in its five: one called Vocabulary and one called Word choice. It takes about two minutes and needs no account.',
      '**The Learn path** teaches words that go together in unit 4 ("Words that go together", verbs with their prepositions) and working out an unknown word from the sentence around it in unit 5.',
      '**Reading and listening tests** explain every answer. When a test shows you a word you did not know, add it to your notebook with its partner words.',
    ],
  },
  related: [
    { to: '/english-reading-practice', text: 'Reading is the best source of new words, and this guide shows how to read faster.' },
    { to: '/english-grammar-practice', text: 'The rules that decide how the words you learn fit into a sentence.' },
    { to: '/english-writing-practice', text: 'Use your new words in a real answer, then check them.' },
  ],
}

export default function Vocabulary(props) {
  return <TopicPage content={CONTENT} {...props} />
}
