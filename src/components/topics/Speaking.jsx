import TopicPage from './TopicPage'

// The speaking guide (src/lib/topics.js has its address, title and description). Every example here is written for this site.
export const CONTENT = {
  path: '/english-speaking-practice',
  h1: 'English speaking practice: say it out loud, then say it better',
  lead: 'Speaking is the skill most people practise least, because it feels strange without someone to talk to. But you can improve a lot alone, if you speak out loud, record yourself and listen back. This guide shows how to build a clear answer, which pronunciation habits matter most, and how to practise in five minutes a day.',
  short: [
    'Fluency means keeping going, not speaking fast. A steady pace with short pauses sounds better than a rush.',
    'Use a simple answer shape: answer, reason, example.',
    'Record yourself. Hearing your own voice is the quickest way to notice what to fix.',
  ],
  sections: [
    {
      h2: 'What examiners listen for',
      blocks: [
        'Speaking tests mark more than grammar. In the IELTS speaking test, for example, there are four areas: fluency and coherence (do you keep going, and do your ideas follow each other?), vocabulary, grammar, and pronunciation. Other exams use similar ideas.',
        'Notice that "good pronunciation" does not mean a British or American accent. It means a listener can understand you easily. You can keep your own accent and still score well.',
      ],
    },
    {
      h2: 'Build an answer: answer, reason, example',
      blocks: [
        'The most common weakness in short answers is stopping too soon. "Yes." is correct, but it gives the listener nothing to mark. A simple shape fixes this:',
        {
          example: {
            label: 'Question: Do you enjoy cooking?',
            lines: [
              '**Too short:** "Yes, I do."',
              '**Better:** "Yes, I do, **because** it helps me relax after work. **For example,** last Sunday I made a big pot of rice and stew for my family, and it was the best part of my week."',
            ],
          },
        },
        'The words **because** and **for example** do the work. They push you to say more, and they make your ideas easy to follow.',
        'For a longer answer of one to two minutes, use four prompts to keep going: **what** it is, **when or where** it happens, **who** is involved, and **why** it matters to you. If you finish early, add a short example or say how you feel about it now.',
      ],
    },
    {
      h2: 'Keep going: fluency tools',
      blocks: [
        'Everyone gets stuck sometimes. These habits help you keep going when it happens.',
        {
          ul: [
            '**Use natural fillers sparingly.** "Well...", "Let me think..." and "Actually..." are fine in moderation. A long "ummm" is not.',
            '**Say it another way when a word is missing.** If you forget "umbrella", say "the thing you hold over your head when it rains". Explaining around a gap is a real skill and examiners value it.',
            '**Correct yourself lightly.** If you notice a mistake, fix it quickly and keep going. Starting the whole sentence again breaks your flow.',
            '**Do not translate in your head.** Think in short English phrases about things you know.',
          ],
        },
      ],
    },
    {
      h2: 'Pronunciation habits that matter most',
      blocks: [
        'You do not have to fix every sound. These four habits make the biggest difference to how easily people understand you.',
        { h3: '1. Word stress' },
        'Every English word of two or more syllables has one strong syllable. Putting the stress in the wrong place can make a word hard to recognise. A few pairs change their stress with their job:',
        {
          table: {
            caption: 'Stress can change with the job of the word',
            head: ['Word', 'As a noun (stress first)', 'As a verb (stress second)'],
            rows: [
              ['record', 'a REcord of the match', 'to reCORD a song'],
              ['present', 'a PREsent for you', 'to preSENT a report'],
              ['import', 'an IMport from China', 'to imPORT goods'],
            ],
          },
        },
        { h3: '2. Sentence stress and rhythm' },
        'In a sentence, English stresses the important words (nouns, verbs, adjectives) and says the small words quickly. "I WANT to GO to the MARket" has a beat, and the small words in between are short and light. If you stress every word equally, the rhythm sounds unnatural and is harder to follow.',
        { h3: '3. Intonation' },
        'Your voice goes down at the end of a statement ("I live in Abuja.") and often up at the end of a yes or no question ("Do you live in Abuja?"). In a list it rises on each item and falls on the last.',
        { h3: '4. The sounds your language does not have' },
        'Every language group has a few English sounds that cause trouble, such as "th", "v" and "w", or the difference between "ship" and "sheep". Find out which pairs are hard for you by recording yourself on pairs of words, listening back and asking a teacher or a friend. Practise those pairs a little each day.',
      ],
    },
    {
      h2: 'Practise alone: a five-minute routine',
      blocks: [
        'You can do this alone, with a phone to record on. The five steps take about five minutes.',
        {
          ol: [
            '**Choose a question** (one minute). Use a past exam question, or the one you find in the app.',
            '**Plan three key words** (thirty seconds). Not sentences, only words to jog your memory.',
            '**Answer out loud and record it** (one to two minutes).',
            '**Listen back and notice one thing** to improve (one minute). Do not try to fix everything: one thing.',
            '**Answer the same question again,** using that improvement. The second try is where you improve.',
          ],
        },
        'In your daily life, narrate what you are doing in English in your head or aloud ("I am putting the kettle on, then I will..."). It builds the habit of thinking in English at speed.',
      ],
    },
    {
      h2: 'Nerves and the real test',
      blocks: [
        'A little nervousness is normal. These four habits help on the day.',
        {
          ul: [
            '**Slow down.** Nerves make you rush, and rushing makes mistakes. Take a breath before you start.',
            '**Ask for repetition if you did not hear.** In a live conversation it is natural to say, "Sorry, could you repeat that, please?"',
            '**Do not memorise whole answers.** Examiners can usually tell, and memorised answers often do not fit the question that was asked. Memorise useful phrases instead.',
            '**If you make a mistake, move on.** One slip does not decide your score. A calm recovery shows fluency.',
          ],
        },
      ],
    },
    {
      h2: 'Using speech to text',
      blocks: [
        'If your browser can turn your speech into text (Chrome, Edge and Safari can), the text gives you a quick way to check what you said. It is also how the speaking practice on ELLTPulse works: the feedback is based on the words you spoke, not on your sound. That means it can help with grammar, vocabulary and how well you answered the question, but it cannot judge your pronunciation. For pronunciation, use recordings, and a teacher if you can.',
      ],
    },
  ],
  exercise: {
    heading: 'Try it yourself',
    intro: 'Answer all five before you check. Tap "Show the answer" to see the reason.',
    items: [
      { q: 'Which is the best answer to "Do you enjoy reading?"', options: ['Reading is a hobby that many people around the world have.', 'Yes.', 'Yes, I do, because it helps me relax. For example, I read a short story every night before bed.'], answer: 2, why: 'It answers the question, gives a reason and gives an example. The first is too short, and the last does not talk about you.' },
      { q: 'Where is the stress when "present" is a verb, as in "to present a report"?', options: ['the second part: preSENT', 'the first part: PREsent'], answer: 0, why: 'As a verb, the stress is on the second part: preSENT. As a noun ("a present for you") it is on the first part.' },
      { q: 'You forget the word "umbrella" in the middle of an answer. What is the best thing to do?', options: ['Stop and say nothing until you remember it.', 'Say it another way: "the thing you hold over your head when it rains".', 'Switch to your own language.'], answer: 1, why: 'Explaining around a missing word keeps you fluent, and it shows range.' },
      { q: 'You make a small mistake in the middle of a sentence. What is best?', options: ['Correct it quickly if you notice, and keep going.', 'Start the whole answer again.', 'Stop and say sorry.'], answer: 0, why: 'A quick correction is natural. Restarting breaks your flow and uses up your time.' },
      { q: 'Add a reason and an example to this answer: "I like my city."', answer: 'For example: "I like my city because the people are friendly. For example, my neighbours often share food with us at festivals."', why: 'Your own reason and example will differ, and that is fine. The shape is the same: answer, because, for example.' },
    ],
  },
  practise: {
    heading: 'Practise speaking on ELLTPulse',
    intro: 'These are the parts of ELLTPulse that practise what this guide covers:',
    items: [
      '**Speaking practice.** Pick a topic and say your answer out loud. Where your browser can turn speech into text (Chrome, Edge and Safari), your words are written down. In other browsers you can type your answer. Then you get AI feedback on what you said.',
      '**The Duolingo English Test area** has practice for its speaking tasks: reading aloud, speaking about a photo, and speaking after you read or listen.',
      '**Mock tests** include a speaking task, so you can practise answering with a clock running.',
    ],
  },
  related: [
    { to: '/english-listening-practice', text: 'Your ear and your mouth improve together. Listen for stress and rhythm, then copy them.' },
    { to: '/duolingo-english-test-practice', text: 'The speaking questions in the Duolingo English Test, and how to prepare for each.' },
    { to: '/english-vocabulary-practice', text: 'Collocations and paraphrasing help you sound natural and keep going when a word is missing.' },
  ],
}

export default function Speaking(props) {
  return <TopicPage content={CONTENT} {...props} />
}
