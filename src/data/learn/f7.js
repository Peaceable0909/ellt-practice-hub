// Section 1, unit 7: the Checkpoint. Original lessons written for this app.
// Rules for writing them are at the top of src/lib/learn/build.js and are checked by tests/learn-content.test.mjs.
//
// This unit is different from the six before it. Its three lessons are mixed practice: each one revisits the ideas of two earlier
// units (1 and 2, 3 and 4, 5 and 6), so every question is tagged with the idea it really tests (not with the lesson it sits in).
// That is what lets the Checkpoint show a student which earlier lesson to go back to, and lets the weak-spot practice use these
// questions too. The unit's challenge is the Checkpoint test: twenty reserve questions drawn from every lesson of the section.
//
// The same rules as everywhere apply, and they matter more in a mixed review, where a student cannot lean on "this lesson is about X":
//  - every question has ONE defensible answer in standard British English, so the wrong options are wrong forms, not other good ones;
//  - a typed answer lists its choices in the stem, and a built sentence never has a spare tile that makes another correct sentence;
//  - nothing here teaches a new rule. If a question needs a rule, that rule is in the unit it is tagged with.

import { lesson, c, w, a, p } from '../../lib/learn/build.js'

/** A typed answer about a passage (the screen shows `ex.passage` above a typed question too). */
const wp = (passage, q, answers, why, concept) => ({ ...w(q, answers, why, concept), passage })

export default {
  id: 'f7',
  lessons: [
    // ── 7.1 · units 1 and 2: sentences, questions, saying no, and verbs through time ──────────────────────────────────
    lesson('f7-l1', 'word-order', {
      intro: 'A mixed review of units 1 and 2. A question can be about any idea from them, so first decide what the sentence needs: a form of be, a helper verb, or the right tense.',
      rules: [
        { head: 'A statement goes subject, verb, rest. A question puts the helper first', eg: ['She **plays** tennis. **Does** she play tennis?', 'We **do not** like noise. **Do** you like noise?'] },
        { head: 'The verb agrees with its subject: he works, they work, I am, she is, we are', eg: ['My brother **works** here. My parents **work** there.', 'I **am** ready. She **is** ready. They **are** ready.'] },
        { head: 'Choose the verb form by the time: every day, now, yesterday or later', eg: ['Every day I **walk**. Right now I **am walking**.', 'Yesterday I **walked**. Tomorrow I **am going to walk**.'] },
      ],
      tip: 'Before you choose, ask two questions: who is the subject, and when does it happen? That settles most verb questions.',
    }, [
      c('Choose the sentence with the correct word order.', ['My uncle repairs cars in the city.', 'My uncle cars repairs in the city.', 'Repairs my uncle cars in the city.'],
        'Put the subject first, then the verb, then the object: my uncle repairs cars.', 'word-order'),
      c('Where ______ your parents from?', ['are', 'is', 'am'],
        'Parents is plural, so the question uses are: Where are your parents from?', 'be-forms'),
      c('Choose the correct question.', ['What time does the market open?', 'What time the market opens?', 'What time does the market opens?'],
        'After a question word, the helper does comes before the subject, and the main verb stays plain: does the market open.', 'question-order'),
      c('My little brother ______ eat fish. He says it smells bad.', ["doesn't", "don't", "isn't"],
        "With he, she and it, make the present simple negative with doesn't and the plain verb: doesn't eat.", 'negatives'),
      c('The students in my class ______ hard before every exam.', ['study', 'studies', 'is studying'],
        'Students is plural, so the present simple verb has no -s: study.', 'sv-agreement'),
      c('Please be quiet. Our baby ______ now.', ['is sleeping', 'sleeps', 'sleep'],
        'Now means it is happening at this moment, so use the present continuous: is sleeping.', 'tense-present'),
      c('We ______ a very good film at the cinema last night.', ['watched', 'watch', 'watches', 'watching'],
        'Last night is finished time in the past, so use the past simple: watched.', 'past-simple'),
      w('We are ______ to visit my uncle on Sunday. (going / will)', ['going'],
        'The plan pattern is be + going to + verb, so after are we need going: we are going to visit. Will has no be and no to.', 'future-forms'),
      a('Put the words in order. Ask a question about last night.', ['Did you watch the match last night?'],
        'Start a question about the past with did, then the subject, then the plain verb: did you watch.', ['watched', 'do'], 'question-order'),
    ], [
      c('Choose the sentence with the correct word order.', ['Our teacher gives us homework every day.', 'Our teacher homework gives us every day.', 'Gives our teacher us homework every day.'],
        'Subject first, then the verb, then the rest: our teacher gives us homework. The time comes at the end.', 'word-order'),
      c('Ngozi ______ a nurse, and her brothers are teachers.', ['is', 'are', 'am'],
        'Ngozi is one person, so use is. The brothers are plural, so that part uses are.', 'be-forms'),
      c('Choose the correct question.', ['Where did you buy that bag?', 'Where you bought that bag?', 'Where did you bought that bag?'],
        'Use the helper did, then the subject, then the plain verb: Where did you buy that bag?', 'question-order'),
      w("I ______ have any brothers or sisters. (don't / doesn't)", ["don't", 'do not'],
        "With I, make the present simple negative with don't (or do not) and the plain verb: I don't have.", 'negatives'),
      c('Every morning my father ______ the shop at six.', ['opens', 'open', 'opening'],
        'My father is one person (he), so the present simple verb takes -s: opens.', 'sv-agreement'),
      w('Look! It ______ right now, so take an umbrella. (rains / is raining)', ['is raining'],
        'Right now means it is happening at this moment, so use is + -ing: is raining.', 'tense-present'),
      c('Last week Tunde ______ his old phone and bought a new one.', ['sold', 'sells', 'selled', 'sell'],
        'Last week is finished time in the past. Sell is irregular, and its past simple is sold.', 'past-simple'),
      a('Put the words in order. Say what you plan to do.', ['I am going to call my uncle tonight.', 'Tonight I am going to call my uncle.'],
        'A plan: am going to + the plain verb (call). The time can also come first.', ['calls', 'are'], 'future-forms'),
    ]),

    // ── 7.2 · units 3 and 4: nouns, articles, quantities and small words ──────────────────────────────────────────────
    lesson('f7-l2', 'plurals', {
      intro: 'A mixed review of units 3 and 4. Look at the noun first (one or many, countable or not), then at the small word that comes before it or after it.',
      rules: [
        { head: 'Nouns: add -s or -es, use a or an for one, and use much for things you cannot count', eg: ['two **boxes**, two **children**; **a** book, **an** egg', 'How **much** water? How **many** bottles? The dog wags **its** tail.'] },
        { head: 'Time and place: at a point, on a day or a surface, in a month, a year or a space', eg: ['**at** six, **on** Monday, **in** May', 'The keys are **in** the bag, and the clock is **on** the wall.'] },
        { head: 'Some verbs have a small word that belongs to them, and movement words show a direction', eg: ['I **listen to** music and **wait for** my friend.', 'We **walked past** the bank and **got on** the bus.'] },
      ],
      tip: 'Learn small words together with the word they belong to: "at six", "on Monday", "listen to". The pair is what you remember.',
    }, [
      c('Choose the correct sentence.', ['Two women and three children were waiting.', 'Two womans and three childs were waiting.', 'Two women and three childrens were waiting.'],
        'The plural of woman is women, and the plural of child is children. Both are irregular.', 'plurals'),
      c('Ngozi bought a dress and a bag. ______ dress was blue.', ['The', 'A', 'An'],
        'The dress was already mentioned, so we use the. An is only for a vowel sound.', 'articles'),
      c('How ______ money do you have in your pocket?', ['much', 'many', 'a few'],
        'Money is uncountable, so we ask how much. Many goes with countable nouns such as coins.', 'countable-uncountable'),
      c('Ada and Uche are cooking ______ dinner now.', ['their', 'there', "they're"],
        "Their shows that the dinner belongs to Ada and Uche. There is a place, and they're means they are.", 'possessives'),
      c('My cousin is coming ______ Saturday morning.', ['on', 'at', 'in'],
        'Use on with days, and with parts of a named day: on Saturday morning.', 'prep-time'),
      c('The picture is ______ the wall above the sofa.', ['on', 'in', 'at'],
        'We say on the wall for something that hangs or is fixed on a surface.', 'prep-place'),
      c('She took a book ______ the shelf and began to read.', ['from', 'to', 'at'],
        'We take something from the place it was in. From shows where the book came from.', 'prep-movement'),
      w('Please listen ______ the teacher. (to / at / for)', ['to'],
        'We say listen to someone or something.', 'verb-prep'),
      a('Put the words in order. Choose the right small word.', ['My grandmother lives in a small village.'],
        'We say in a village, in a town or in a city. Small is a describing word, so it goes between a and village.', ['on', 'an'], 'prep-place'),
    ], [
      c('Choose the correct sentence.', ['The two babies are sleeping.', 'The two babys are sleeping.', 'The two babyes are sleeping.'],
        'Baby ends in a consonant and y, so the y changes to ies: babies.', 'plurals'),
      c('Chinedu wants to become ______ engineer.', ['an', 'a', 'the'],
        'Engineer starts with a vowel sound, so use an. We are not talking about one engineer we already know, so not the.', 'articles'),
      c('Please give me some ______ about the train times.', ['information', 'informations', 'an information'],
        'Information is uncountable: it has no -s and no a or an.', 'countable-uncountable'),
      w("The bird is cleaning ______ feathers. (its / it's)", ['its'],
        "The feathers belong to the bird, so use its. It's always means it is.", 'possessives'),
      c('My birthday is ______ October.', ['in', 'on', 'at'],
        'Use in with months: in October.', 'prep-time'),
      c('My umbrella is ______ the table, next to the lamp.', ['on', 'in', 'at'],
        'We say on the table for something that sits on a surface.', 'prep-place'),
      w('We walked ______ the river and then crossed the bridge. (along / at / of)', ['along'],
        'Along means going next to something long, such as a river or a road.', 'prep-movement'),
      a('Put the words in order. Choose the right small word.', ['The price depends on the size.', 'The size depends on the price.'],
        'We say depend on something. Both nouns can come first, and both sentences are correct.', ['of', 'to'], 'verb-prep'),
    ]),

    // ── 7.3 · units 5 and 6: reading for meaning, and can, must, should and might ─────────────────────────────────────
    lesson('f7-l3', 'main-idea', {
      intro: 'A mixed review of units 5 and 6. With a text, read all of it first and find the words that prove your answer. With a modal verb, ask what the sentence means: able, necessary, advice or possible.',
      rules: [
        { head: 'Reading: the main idea fits every sentence, a detail is stated, an inference is hinted', eg: ['"A busy market" fits a text about stalls, music and crowds.', 'Wet shoes and an umbrella by the door hint that it rained.'] },
        { head: 'A word you do not know: the sentence around it tells you what it means', eg: ['"The path was **narrow**, so we walked one behind the other." Narrow means not wide.'] },
        { head: "Modals: can is able, must is necessary, mustn't is forbidden, should is advice, might is possible", eg: ["You **mustn't** run here. You **should** walk.", "It **might** rain, so I **can't** promise a picnic."] },
      ],
      tip: 'When two answers look possible, go back to the text or the sentence and find the words that prove one of them.',
    }, [
      p('Every Friday, the women in our street cook together. They bring rice, beans and fish to one house, and the children play outside. By evening, everyone has eaten, and the street is full of laughter.',
        'What is the best title for this text?', ['A shared meal on our street', 'How to cook rice', 'Children play football', 'A hard day at work'],
        'The text is about neighbours who cook and eat together. Cooking rice is only one detail, and football and work are never mentioned.', 'main-idea'),
      p('Ada starts work at eight, but she leaves home at six because the road is busy. She takes a bus to the market and then walks for ten minutes to her shop.',
        'What does Ada do after the bus?', ['She walks for ten minutes', 'She waits for a taxi', 'She opens her shop at six', 'She buys fruit at the market'],
        'The text says she takes a bus to the market and then walks for ten minutes. The other things are not in the text.', 'detail'),
      p('Uche came into the room with wet shoes and a wet coat. He shook his umbrella and left it by the door.',
        'What can we guess from the text?', ['It was raining outside.', 'Uche was late for school.', 'Uche lost his umbrella.', 'It was a hot, sunny day.'],
        'Wet shoes, a wet coat and a shaken umbrella all point to rain. Nothing in the text says Uche was late or lost his umbrella.', 'inference'),
      p('The path through the forest was very narrow, so we had to walk one behind the other.',
        'What does "narrow" mean here?', ['not wide', 'very long', 'very dark', 'steep'],
        'We had to walk one behind the other, so the path was not wide. The words after it give the meaning.', 'vocab-context'),
      c('When I was five, I ______ swim, but now I swim every day.', ["couldn't", "can't", "don't can"],
        "When I was five is the past, so use couldn't, the negative of could. Don't can is never used.", 'modal-can'),
      c('You ______ park here. It is a hospital entrance and cars are not allowed.', ["mustn't", "don't have to", 'have to'],
        "Cars are not allowed, so parking is forbidden. Use mustn't.", 'modal-must'),
      c('Ngozi has a test tomorrow. I think she ______ go to bed early tonight.', ['should', 'shoulds', 'should to'],
        'I think shows that this is advice, so use should. The verb after should stays plain: should go.', 'modal-should'),
      w('The sky is grey, so it ______ rain later. We are not sure. (might / will)', ['might', 'may'],
        'We are not sure, so use might (or may) for something possible but not certain.', 'modal-might'),
      a('Put the words in order. Make a polite request.', ['Could you open the window, please?', 'Could you please open the window?', 'Please could you open the window?'],
        'Start a polite request with could, then you and the plain verb: could you open.', ['to', 'opens'], 'modal-can'),
    ], [
      p('Our school has a new library. It has more than two thousand books, quiet places to read and computers for homework. Students can borrow up to three books at a time.',
        'Which sentence gives the main idea of the text?', ['The school has a new library for students.', 'Students can borrow three books.', 'There are computers for homework.', 'The library has very high shelves.'],
        'The whole text describes the new library and what is in it. Borrowing and computers are details, and the shelves are never mentioned.', 'main-idea'),
      wp('The library opens at nine and closes at five on weekdays. On Saturdays it closes at one. It is closed on Sundays.',
        'Use one word from the text: On Sundays the library is ______.', ['closed'],
        'The last sentence of the text says that it is closed on Sundays.', 'detail'),
      p('Tunde looked at his watch again and again. The bus was late, and the exam started in ten minutes. He began to walk faster along the road.',
        'How does Tunde probably feel?', ['Worried', 'Bored', 'Sleepy', 'Proud'],
        'He keeps looking at his watch and walks faster because the exam starts soon. These clues show he is worried.', 'inference'),
      p('It was a very humid day. The air felt wet and heavy, and our clothes stuck to our skin.',
        'What does "humid" mean here?', ['with a lot of water in the air', 'very cold', 'bright and sunny', 'quiet and calm'],
        'The next sentence explains it: the air felt wet and heavy. Humid describes air that is full of water.', 'vocab-context'),
      c('Choose the correct question.', ['Can I borrow your pen, please?', 'Do I can borrow your pen, please?', 'Can I to borrow your pen, please?'],
        'Put can first to ask, then I and the plain verb. We do not use do with can, and we do not use to after it.', 'modal-can'),
      w("At my school we ______ wear a uniform. It is a rule. (must / mustn't)", ['must', 'have to'],
        'A rule is something necessary, so use must (or have to). Mustn\'t would mean it is forbidden.', 'modal-must'),
      c('My friend has a headache. I told her she ______ take a rest.', ['should', 'shoulds', 'should to'],
        'I told her is advice, so use should. The verb after should stays plain: should take.', 'modal-should'),
      a('Put the words in order. Say that something is possible.', ['We might see Ada at the party.', 'At the party we might see Ada.'],
        'Use might for something possible but not certain: we might see Ada.', ['to', 'sees'], 'modal-might'),
    ]),
  ],
}
