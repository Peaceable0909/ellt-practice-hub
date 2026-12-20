import TopicPage from './TopicPage'

// The grammar guide (src/lib/topics.js has its address, title and description). Every example here is written for this site.
export const CONTENT = {
  path: '/english-grammar-practice',
  h1: 'English grammar practice: the rules that cost marks',
  lead: 'You do not need every grammar rule to do well in an English exam. You need the few that decide whether a sentence is clear and correct, and a habit of checking for them. This guide covers the ones that cost the most marks, with examples to copy and a short exercise at the end.',
  short: [
    'A small set of repeated mistakes costs more marks than one difficult rule you never learned.',
    'Learn each rule next to its typical mistake. Seeing the wrong sentence beside the right one is what makes it stick.',
    'Keep an error log. Ten minutes a week on your own mistakes beats an hour of random exercises.',
  ],
  sections: [
    {
      h2: 'Why a few rules matter most',
      blocks: [
        'Exam markers and exam software look at two things in your English: how accurate it is, and how much range it shows. Mistakes that repeat are noticed first. A missing -s on a verb in every other sentence, or a missing article in every paragraph, tells the reader that the rule is not yet automatic.',
        'The good news is that repeated mistakes are patterns, and patterns can be fixed. Many languages have no articles, or use tenses differently, so the mistakes you make are often the same ones that other speakers of your language make. Once you know your own pattern, you can fix it with a few minutes of focused practice.',
      ],
    },
    {
      h2: 'Build the sentence: subject, verb, the rest',
      blocks: [
        'A normal English sentence needs a subject and a verb, in that order, and then the rest: **She works in a bank.** Questions and negatives need a helping verb (do, does, did, or another auxiliary) that carries the tense, and the main verb stays in its basic form.',
        {
          fix: [
            { wrong: 'Where you live?', right: 'Where **do** you live?', why: 'In a question the helping verb comes before the subject.' },
            { wrong: 'She no like coffee.', right: 'She **does not** like coffee.', why: 'Negatives use do, does or did plus not. After "does" the main verb has no -s: like, not likes.' },
            { wrong: 'Is raining.', right: '**It** is raining.', why: 'English sentences need a subject, even when it means nothing. "It" is the subject for weather and time.' },
          ],
        },
      ],
    },
    {
      h2: 'Verbs and tenses: match the time',
      blocks: [
        'Most tense mistakes come from choosing the wrong tense for the time word. Look for the clue in the sentence (every day, now, yesterday, since, tomorrow) and let it choose the tense.',
        {
          table: {
            caption: 'The tenses that decide most sentences',
            head: ['Tense', 'Use it for', 'Example'],
            rows: [
              ['Present simple', 'habits and facts', 'He **works** in a bank. Water **boils** at 100 degrees.'],
              ['Present continuous', 'now, or a plan already arranged', 'I **am studying** now. We **are meeting** on Friday.'],
              ['Past simple', 'a finished time in the past', 'I **went** to Lagos in 2019.'],
              ['Present perfect', 'experience, or something that started in the past and continues', 'I **have lived** here for five years.'],
              ['Will / going to', 'decisions and predictions / plans', 'I **will** help you. We **are going to** move in June.'],
            ],
          },
        },
        {
          fix: [
            { wrong: 'I am living here since 2019.', right: 'I **have lived** here since 2019.', why: '"Since" and "for" connect the past to now, which is the job of the present perfect.' },
            { wrong: 'Yesterday I have gone to the market.', right: 'Yesterday I **went** to the market.', why: 'A finished time word such as yesterday, last week or in 2019 needs the past simple.' },
            { wrong: 'He go to school every day.', right: 'He **goes** to school every day.', why: 'With he, she or it, the present simple verb takes -s or -es.' },
          ],
        },
      ],
    },
    {
      h2: 'Articles: a, an, the, or nothing',
      blocks: [
        'Articles are small, so they are easy to forget and hard to learn by rule alone. These three questions solve most cases.',
        {
          ol: [
            '**Is it singular and countable?** Then it needs a, an or the: "She is **an** engineer." Never "She is engineer."',
            '**Does the reader know which one?** If yes (you mentioned it already, or only one exists), use **the**: "**The** sun is bright." If you are mentioning it for the first time, use **a** or **an**: "I saw **a** film last night. **The** film was long."',
            '**Is it plural or uncountable, and you mean it in general?** Then use nothing: "**Water** is important. **Students** need sleep."',
          ],
        },
        {
          tip: 'A or an depends on the sound, not the spelling. Say "**an** hour" (the h is silent) and "**a** university" (it starts with the sound "you").',
        },
      ],
    },
    {
      h2: 'Small words: prepositions',
      blocks: [
        'Prepositions follow patterns more than rules. Learn the time and place patterns once, then learn the fixed phrases one at a time, as chunks.',
        {
          table: {
            caption: 'Time and place',
            head: ['Word', 'Time', 'Place'],
            rows: [
              ['at', 'a point: **at** 6 pm, **at** night', 'a point: **at** the station, **at** the door'],
              ['on', 'a day or date: **on** Monday, **on** 3 May', 'a surface: **on** the table, **on** the wall'],
              ['in', 'a longer period: **in** July, **in** 2026', 'inside: **in** the room, **in** Kenya'],
            ],
          },
        },
        {
          fix: [
            { wrong: 'I am agree with you.', right: 'I **agree** with you.', why: '"Agree" is already a verb, so it does not need "am".' },
            { wrong: 'It depends of the weather.', right: 'It depends **on** the weather.', why: 'Some words always take the same preposition: depend on, interested in, good at, different from.' },
          ],
        },
      ],
    },
    {
      h2: 'Can, must, should and might',
      blocks: [
        'These modal verbs share two rules. They never take -s, and the verb after them has no "to".',
        {
          ul: [
            '**Can** for ability and permission: "She **can** swim." (Not "she cans swim" and not "she can to swim".)',
            '**Must** for strong rules and duties: "You **must** wear a seat belt." The negative, **mustn\'t**, means "it is not allowed".',
            '**Should** for advice: "You **should** sleep more."',
            '**Might** or **may** for something possible: "It **might** rain later."',
          ],
        },
      ],
    },
    {
      h2: 'Join your ideas',
      blocks: [
        'Short sentences are correct but plain. Joining ideas correctly shows range, and it is where many mistakes happen. Keep one clause connector per joint: "**Although** it was cold, we went out" or "It was cold, **but** we went out", never both words together.',
        {
          fix: [
            { wrong: 'Although it was cold, but we went out.', right: '**Although** it was cold, we went out.', why: 'Although and but do the same job, so use only one of them.' },
            { wrong: 'The man which lives next door is a doctor.', right: 'The man **who** lives next door is a doctor.', why: 'Use who for people, which for things, and that for either.' },
          ],
        },
      ],
    },
    {
      h2: 'A weekly routine for grammar',
      blocks: [
        'You learn the most from your own mistakes. This routine turns them into a short list you can study, in four steps.',
        {
          ol: [
            '**Collect.** When you write or speak, or when a teacher or a tool corrects you, copy the wrong sentence and the corrected one into a notebook or a note on your phone.',
            '**Name the rule.** Next to each pair, write the rule in your own words, in one line.',
            '**Review.** Once a week, cover the corrected sentences and fix the wrong ones from memory.',
            '**Spot the pattern.** After a month, count. Two or three mistakes will make up most of your list. Those are your targets for the next month.',
          ],
        },
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'Answer all six before you check. Tap "Show the answer" to see the reason.',
    items: [
      { q: 'She ___ to work by bus every day.', options: ['go', 'goes', 'going'], answer: 1, why: 'The subject is "she", and the sentence is about a habit, so the present simple needs -es: goes.' },
      { q: 'I ___ here since 2019.', options: ['live', 'am living', 'have lived'], answer: 2, why: '"Since 2019" connects the past to now, so the present perfect is right: have lived.' },
      { q: 'Lagos is ___ biggest city in Nigeria.', options: ['a', 'an', 'the'], answer: 2, why: 'Only one city can be the biggest, so the reader knows which one. Superlatives (biggest, best, most useful) take "the".' },
      { q: 'He is interested ___ science.', options: ['on', 'in', 'at'], answer: 1, why: 'The fixed phrase is "interested in".' },
      { q: 'You ___ wear a seat belt. It is the law.', options: ['should', 'must', 'might'], answer: 1, why: 'A law is a strong rule, so use must. Should would only be advice.' },
      { q: 'Fix this sentence: "Yesterday I have gone to the market."', answer: 'Yesterday I went to the market.', why: 'Yesterday is a finished time, so the past simple is needed.' },
    ],
  },
  practise: {
    heading: 'Practise grammar on ELLTPulse',
    intro: 'These are the parts of ELLTPulse that practise what this guide covers:',
    items: [
      '**The Learn path** teaches grammar in short lessons. Units 1 to 4 and unit 6 cover building sentences, present, past and future, nouns and articles, small words such as prepositions, and can, must and should. Each lesson gives you one rule, then questions with a reason after every answer, and the ones you miss come back. Unit 7 is a checkpoint that mixes all of these ideas.',
      '**Weak-spot practice.** When one idea keeps going wrong, the Learn page offers a short practice on just that idea.',
      '**The Daily 5** has two grammar questions in its five: one on grammar and one where you fix a sentence. It takes about two minutes and needs no account.',
      '**Writing feedback.** Write an answer in Practice and the AI feedback tells you what to fix and how, including grammar.',
    ],
  },
  related: [
    { to: '/english-vocabulary-practice', text: 'Grammar says how words fit together. Vocabulary gives you the words to fit.' },
    { to: '/english-writing-practice', text: 'Put these rules to work in a real answer, with a plan and a check at the end.' },
    { to: '/english-learning', text: 'A weekly study plan that includes grammar, reading, listening, writing and speaking.' },
  ],
}

export default function Grammar(props) {
  return <TopicPage content={CONTENT} {...props} />
}
