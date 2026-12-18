// Section 1, unit 2: Present, past and future. Original lessons written for this app.
// Rules for writing them are at the top of src/lib/learn/build.js and are checked by tests/learn-content.test.mjs.

import { lesson, c, w, a } from '../../lib/learn/build.js'

export default {
  id: 'f2',
  lessons: [
    // ── 2.1 ──────────────────────────────────────────────────────────────────
    lesson('f2-l1', 'sv-agreement', {
      intro: 'In the present simple, the verb changes only for **he, she and it**. Add **-s** (or **-es**). Every other subject uses the base verb.',
      rules: [
        { head: 'he / she / it + the verb with -s', eg: ['She **works** in a bank.', 'The bus **leaves** at eight.'] },
        { head: 'I / you / we / they + the base verb', eg: ['They **work** on Mondays.', 'I **live** near the school.'] },
        { head: 'Spelling: -es after s, sh, ch, x and o. Consonant + y becomes -ies. Have becomes has.', eg: ['He watch**es** TV. She stud**ies** at night.', 'My father **has** a new job.'] },
      ],
      tip: 'Find the real subject. In "The list of names **is** long", the subject is list, not names.',
    }, [
      c('My sister ______ English at university.', ['studies', 'study', 'studys'], '"My sister" is the same as "she", so the verb needs -s. Study ends in consonant + y, so it becomes studies.'),
      c('They ______ to school by bus.', ['go', 'goes', 'going'], 'With they, use the base verb: go.'),
      c('He ______ TV every evening.', ['watches', 'watchs', 'watch'], 'With he, add -s. After ch, add -es: watches.'),
      c('Choose the correct sentence.', ['She has two brothers.', 'She have two brothers.', 'She haves two brothers.'], 'Have is irregular. With he, she and it we say has.'),
      c("The shop ______ at nine o'clock.", ['opens', 'open', 'opening'], '"The shop" is the same as "it", so the verb needs -s: opens.'),
      c('Choose the correct sentence.', ['The teachers explain the rules.', 'The teachers explains the rules.', 'The teacher explain the rules.'], '"The teachers" is plural (they), so the verb has no -s: explain. A single teacher needs explains.'),
      c('Tom and Ben ______ football every Friday.', ['play', 'plays', 'playing'], '"Tom and Ben" is two people (they), so use the base verb: play.'),
      w('My brother ______ (fix) bikes at the weekend.', ['fixes'], 'With he, add -s. After x, add -es: fixes.'),
      a('Build the sentence. Choose the right verb form.', ['My cousin teaches maths at a language school.', 'At a language school my cousin teaches maths.'], '"My cousin" is one person, so the verb needs -es: teaches.', ['teach']),
    ], [
      c('The list of names ______ very long.', ['is', 'are', 'be'], 'The real subject is "list" (one thing), not "names". One thing takes is.'),
      c('Everyone in the class ______ the answer.', ['knows', 'know', 'knowing'], '"Everyone" counts as one person, like "he", so the verb needs -s.'),
      c('She always ______ her homework before dinner.', ['does', 'do', 'doing'], 'With she, do becomes does.'),
      c('Choose the correct sentence.', ['It rains a lot in spring.', 'It rain a lot in spring.', 'It raines a lot in spring.'], 'With it, add -s: rains. Rain does not end in s, sh, ch, x or o, so there is no -es.'),
      w('My mother ______ (carry) the shopping home.', ['carries'], 'With she, add -s. Carry ends in consonant + y, so y becomes ies: carries.'),
      a('Put the words in order.', 'My friends live near the station.', '"My friends" is plural (they), so the verb has no -s: live.', ['lives']),
    ]),

    // ── 2.2 ──────────────────────────────────────────────────────────────────
    lesson('f2-l2', 'tense-present', {
      intro: 'Use the **present simple** for habits and facts. Use the **present continuous** (am, is or are + **-ing**) for things happening **now**.',
      rules: [
        { head: 'Present simple: habits, routines and facts', eg: ['I **walk** to school every day.', 'Water **boils** at 100 degrees.'] },
        { head: 'Present continuous: happening now', eg: ['Please be quiet. I **am studying**.', 'Look! It **is raining**.'] },
        { head: 'Some verbs are not normally used with -ing: know, like, want, need, understand, love, hate', eg: ['I **know** the answer. (not: I am knowing)', 'She **wants** a new phone.'] },
      ],
      tip: 'Clue words. Every day, usually and often point to the present simple. Now, at the moment and "Look!" point to the present continuous.',
    }, [
      c('I ______ to school by bus every day.', ['go', 'am going', 'goes'], '"Every day" shows a habit, so use the present simple. With I, use the base verb: go.'),
      c('Be quiet! The baby ______.', ['is sleeping', 'sleeps', 'sleep'], 'It is happening now, so use is + -ing.'),
      c('She ______ coffee every morning.', ['drinks', 'is drinking', 'drink'], '"Every morning" shows a habit, so use the present simple. With she, add -s: drinks.'),
      c('Right now, we ______ about verbs.', ['are learning', 'learn', 'learns'], '"Right now" means this moment, so use are + -ing.'),
      c('Choose the correct sentence.', ['I know the answer.', 'I am knowing the answer.', 'I knowing the answer.'], 'Know is not used with -ing. Say "I know".'),
      c('Water ______ at 100 degrees Celsius.', ['boils', 'is boiling', 'boil'], 'This is a fact, so use the present simple. Water is like "it", so add -s: boils.'),
      c('Look! Those children ______ in the river.', ['are swimming', 'swim', 'swims'], '"Look!" tells you it is happening now, so use are + -ing.'),
      w('He usually ______ (read) a book before bed.', ['reads'], '"Usually" shows a habit, so use the present simple. With he, add -s: reads.'),
      a('Build a sentence about what is happening now.', ['My brother is playing football in the garden now.', 'Now my brother is playing football in the garden.'], 'It is happening now: is + -ing (is playing).', ['plays']),
    ], [
      c('I cannot talk now. I ______ dinner.', ['am cooking', 'cook', 'cooks'], '"Now" means this moment, so use am + -ing.'),
      c('Maria ______ three languages.', ['speaks', 'is speaking', 'speak'], 'This is a fact about her, so use the present simple. With she, add -s.'),
      c('They ______ at the moment.', ['are working', 'work', 'works'], '"At the moment" means now, so use are + -ing.'),
      c('I ______ you. Can you say that again?', ["don't understand", 'am not understanding', 'not understand'], "Understand is not normally used with -ing. Use the present simple: I don't understand."),
      w('Listen! Someone ______ (knock) on the door.', ['is knocking'], '"Listen!" tells you it is happening now, so use is + -ing.'),
      a('Put the words in order.', 'Our teacher is writing on the board.', 'It is happening now: is + -ing (is writing).', ['writes']),
    ]),

    // ── 2.3 ──────────────────────────────────────────────────────────────────
    lesson('f2-l3', 'past-simple', {
      intro: 'Use the **past simple** for finished actions at a known time in the past: yesterday, last week, in 2019.',
      rules: [
        { head: 'Regular verbs: add -ed (study becomes studied, stop becomes stopped)', eg: ['I **walked** to work.', 'She **studied** all night.', 'We **stopped** at the shop.'] },
        { head: 'Common irregular verbs change completely', eg: ['go → **went**, have → **had**, see → **saw**', 'buy → **bought**, take → **took**, make → **made**'] },
        { head: 'Questions and negatives use **did** + the base verb', eg: ['**Did** you **go** to school?', "I **didn't see** him."] },
      ],
      tip: 'After did or didn\'t, the verb goes back to the base form: "Did she come?", never "Did she came?".',
    }, [
      c('Yesterday I ______ to the market.', ['went', 'go', 'goed'], 'Go is irregular. The past is went.'),
      c('She ______ a new phone last week.', ['bought', 'buyed', 'buy'], 'Buy is irregular. The past is bought.'),
      c('We ______ football after school yesterday.', ['played', 'play', 'plaied'], 'Play is regular. After a vowel + y, just add -ed: played.'),
      c('______ you see the match last night?', ['Did', 'Do', 'Were'], 'A question about the past uses did.', 'question-order'),
      c('Choose the correct sentence.', ["He didn't go to work.", "He didn't went to work.", 'He not went to work.'], "After didn't, use the base verb: go.", 'negatives'),
      c('Choose the correct question.', ['Did she come to the party?', 'Did she came to the party?', 'Does she came to the party?'], 'After did, use the base verb: come. Did already shows the past.', 'question-order'),
      c('They ______ the exam last Friday.', ['took', 'taked', 'take'], 'Take is irregular. The past is took.'),
      w('I ______ (see) my friend at the station yesterday.', ['saw'], 'See is irregular. The past is saw.'),
      a('Put the words in order to ask about last night.', 'Did you finish your homework last night?', 'Did, then the subject (you), then the base verb (finish).', ['finished']),
    ], [
      c('She ______ her keys and could not open the door.', ['lost', 'losed', 'loosed'], 'Lose is irregular. The past is lost.'),
      c('I ______ the film last night.', ["didn't enjoy", "didn't enjoyed", 'not enjoyed'], "After didn't, use the base verb: enjoy.", 'negatives'),
      c('When ______ they arrive?', ['did', 'do', 'were'], 'A question about the past uses did + the base verb.', 'question-order'),
      c('Choose the correct sentence.', ['We made a cake yesterday.', 'We maked a cake yesterday.', 'We make a cake yesterday.'], 'Make is irregular. The past is made, and "yesterday" needs the past.'),
      w('He ______ (study) hard last year, so he passed.', ['studied'], 'Study ends in consonant + y, so y becomes ied: studied.'),
      a('Put the words in order.', "We didn't have time to eat.", "Didn't already shows the past, so the verb stays have.", ['had']),
    ]),

    // ── 2.4 ──────────────────────────────────────────────────────────────────
    lesson('f2-l4', 'future-forms', {
      intro: 'English has two common ways to talk about the future: **be going to** and **will**.',
      rules: [
        { head: '**be going to**: plans you have already made, or something you can see is about to happen', eg: ['I **am going to** study medicine.', 'Look at those clouds. It **is going to** rain.'] },
        { head: '**will**: decisions made now, promises, offers and predictions', eg: ['The phone is ringing. I **will** answer it.', 'I think she **will** pass the exam.'] },
        { head: 'After will, use the base verb: no -s and no to', eg: ['She **will call** you. (not: will calls, will to call)', "We **won't** be late. (won't = will not)"] },
      ],
      tip: 'Do not use will straight after if. Say "If it rains, we will stay at home", not "If it will rain".',
    }, [
      c('I have already bought the tickets. We ______ visit my uncle next month.', ['are going to', 'will to', 'going to'], 'It is a plan we already made, so use be going to. Be is part of it: are going to.'),
      c('Look at the sky! It ______ rain.', ['is going to', 'is going', 'going to'], 'You can see the clouds now, so use be going to: is going to.'),
      c("A: I don't have a pen. B: Wait, I ______ lend you mine.", ['will', 'am going', 'going'], 'B decides at this moment to offer a pen. Use will, followed by the base verb.'),
      c('She ______ call you tomorrow.', ['will', 'wills', 'will to'], 'Will never changes, and the base verb follows it: She will call.'),
      c('Choose the correct sentence.', ['I think it will be a good film.', 'I think it will to be a good film.', 'I think it wills be a good film.'], 'After will, use the base verb, with no to and no -s.'),
      c('Choose the correct sentence.', ['If it rains, we will stay at home.', 'If it will rain, we will stay at home.', 'If it rain, we will stay at home.'], 'After if, use the present (rains), not will. Use will in the other part.'),
      c('We ______ be late. I promise.', ["won't", "don't", "willn't"], "Won't means will not. It is the negative of will."),
      w('It is very cold. I think it ______ snow tonight.', ['will'], 'This is a prediction, an opinion about the future. Use will.'),
      a('Build a sentence about a plan.', ['We are going to visit my grandmother on Sunday.', 'On Sunday we are going to visit my grandmother.'], 'A plan: are going to + the base verb (visit). The time can also come first.', ['will']),
    ], [
      c('Choose the correct sentence.', ['He will help you.', 'He will helps you.', 'He will to help you.'], 'After will, use the base verb: help.'),
      c('I have decided. I ______ become a pilot.', ['am going to', 'will to', 'going'], 'A decision already made is a plan, so use be going to: am going to.'),
      c("Don't worry. I ______ tell anyone.", ["won't", "don't", 'not will'], "Won't means will not. It is the negative of will."),
      c("I'm sure she ______ the exam.", ['will pass', 'will passes', 'is pass'], 'After will, use the base verb: pass.'),
      w('She is going to ______ (be) a doctor.', ['be'], 'After going to, use the base verb: be.'),
      a('Put the words in order.', 'I will not forget your birthday.', 'Will, then not, then the base verb (forget).', ['forgets']),
    ]),
  ],
}
