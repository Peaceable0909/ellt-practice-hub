// Section 1, unit 1: Build a sentence. Original lessons written for this app.
// Rules for writing them are at the top of src/lib/learn/build.js and are checked by tests/learn-content.test.mjs.

import { lesson, c, w, a } from '../../lib/learn/build.js'

export default {
  id: 'f1',
  lessons: [
    // ── 1.1 ──────────────────────────────────────────────────────────────────
    lesson('f1-l1', 'word-order', {
      intro: 'English sentences follow a fixed order. First **who or what** (the subject), then **what happens** (the verb), then the rest.',
      rules: [
        { head: 'Subject + verb + the rest', eg: ['**She** **plays** tennis on Sundays.', '**We** **study** English every evening.'] },
        { head: 'Time words usually go at the end, or at the very start', eg: ['I met my teacher **yesterday**.', '**Yesterday** I met my teacher.'] },
        { head: 'An adjective comes before the noun it describes', eg: ['She has a **small** car.', 'They live in a **big** house.'] },
      ],
      tip: 'Keep the verb next to its subject, and the object right after the verb. Say "I like music", never "I music like".',
    }, [
      c('Which sentence has the words in the correct order?', ['She plays tennis.', 'Plays she tennis.', 'She tennis plays.'], 'The order is subject (She), verb (plays), object (tennis).'),
      c('In this sentence, which word is the verb? "My sister drinks tea every morning."', ['drinks', 'sister', 'tea', 'morning'], 'The verb is the action word. It says what the subject does: drinks.'),
      c('Choose the correct sentence.', ['We study English every day.', 'We every day study English.', 'Study we English every day.'], 'The verb comes straight after the subject (We study). A time phrase like "every day" goes at the end.'),
      c('Choose the correct sentence.', ['She has a red bicycle.', 'She has a bicycle red.', 'She red has a bicycle.'], 'An adjective (red) comes before the noun it describes (bicycle).'),
      c('Choose the correct sentence.', ['I met my friend yesterday.', 'I met yesterday my friend.', 'Yesterday met I my friend.'], 'Do not put a time word between a verb and its object. Put it at the end, or at the start: "Yesterday I met my friend."'),
      c('Choose the correct sentence.', ['He always arrives early.', 'He arrives always early.', 'Always arrives he early.'], 'Words like always, usually and often normally go before the main verb: "He always arrives".'),
      c('In this sentence, what is the subject? "The students read a long story."', ['The students', 'read', 'a long story', 'long'], 'The subject is who does the action: The students.'),
      a('Put the words in order to make a sentence.', ['The children play football after school.', 'After school the children play football.'], 'Subject (The children), verb (play), object (football), then the time (after school). The time can also come first.'),
      a('Put the words in order to describe a morning habit.', ['I drink coffee every morning.', 'Every morning I drink coffee.'], 'Subject (I), verb (drink), object (coffee), then the time. "Every morning" can also start the sentence.'),
    ], [
      c('Choose the correct sentence.', ['My parents live in a small town.', 'My parents in a small town live.', 'Live my parents in a small town.'], 'Subject (My parents), then the verb (live), then the place.'),
      c('Choose the correct sentence.', ['He reads a book every night.', 'He reads every night a book.', 'Every night reads he a book.'], 'Keep the verb and its object together (reads a book). Then add the time.'),
      c('In this sentence, what is the object? "Tom opens the window."', ['the window', 'Tom', 'opens', 'Tom opens'], 'The object is the thing the action is done to: the window.'),
      c('Choose the correct sentence.', ['They have a new teacher.', 'They have a teacher new.', 'They a new teacher have.'], 'The adjective (new) goes before the noun (teacher).'),
      a('Put the words in order.', ['Maria sends a message every morning.', 'Every morning Maria sends a message.'], 'Subject (Maria), verb (sends), object (a message), then when it happens.'),
      w('In the sentence "We eat lunch at noon", the verb is ______.', ['eat'], 'The verb is the action word: eat.'),
    ]),

    // ── 1.2 ──────────────────────────────────────────────────────────────────
    lesson('f1-l2', 'be-forms', {
      intro: 'The verb **to be** changes with the subject. Using the wrong form is one of the most common mistakes in exams.',
      rules: [
        { head: 'Match the form to the subject', eg: ['**I am** a student.', '**She is** a doctor.', '**They are** at home.'] },
        { head: 'Short forms are written with an apostrophe', eg: ["**I'm** tired.", "**She's** at work.", "**They're** my friends."] },
        { head: 'Say your age with be, not have', eg: ['I **am** twenty years old.', 'She **is** twenty-five.'] },
      ],
      tip: 'Use am only with I. Never say "I is", "he are" or "they is".',
    }, [
      c('My brother ______ a nurse.', ['is', 'am', 'are'], 'My brother is one person (he), so use is.'),
      c('We ______ very happy today.', ['are', 'is', 'am'], 'With we, use are: we are.'),
      c('I ______ from a small village.', ['am', 'is', 'are'], 'With I, always use am.'),
      c('Choose the correct sentence.', ['She is twenty years old.', 'She has twenty years old.', 'She has twenty years.'], 'In English we say age with be (is), not have.'),
      c('The books ______ on the table.', ['are', 'is', 'am'], '"The books" is plural (the same as "they"), so use are.'),
      c("Choose the correct short form of 'we are': ______ ready for the test.", ["We're", 'Were', "We'are"], "The apostrophe replaces the missing letter: we are becomes we're. 'Were' is a different word."),
      c('Tom and Ana ______ in the same class.', ['are', 'is', 'am'], '"Tom and Ana" is two people (the same as "they"), so use are.'),
      w('My parents ______ at home now. (be)', ['are'], '"My parents" is the same as "they", so the form is are.'),
      a('Build a sentence with the right form of be.', ['She is a student and he is a teacher.', 'He is a teacher and she is a student.'], 'Each part has a subject, then is, then the rest: "She is a student" and "he is a teacher".'),
    ], [
      c('The weather ______ cold today.', ['is', 'are', 'am'], 'The weather is one thing (it), so use is.'),
      c('Choose the correct sentence.', ['I am hungry.', 'I are hungry.', 'I is hungry.'], 'With I, always use am.'),
      c('How old are you? Choose the correct answer.', ['I am twenty-two.', 'I have twenty-two.', 'I has twenty-two.'], 'Age uses be: I am twenty-two.'),
      c('My sister and I ______ in the same team.', ['are', 'is', 'am'], '"My sister and I" is the same as "we", so use are.'),
      w('It ______ a beautiful day. (be)', ['is'], 'With it, use is.'),
      a('Put the words in order.', 'The children are in the garden.', '"The children" is the same as "they", so the verb is are.', ['is']),
    ]),

    // ── 1.3 ──────────────────────────────────────────────────────────────────
    lesson('f1-l3', 'question-order', {
      intro: 'To ask a question, change the order of the words. The helper verb comes **before** the subject.',
      rules: [
        { head: 'With **be**: put am, is or are first', eg: ['You are ready. → **Are** you ready?', 'She is a teacher. → **Is** she a teacher?'] },
        { head: 'With other verbs: do or does, then the subject, then the base verb', eg: ['**Do** you like tea?', '**Does** she work here?', 'Where **do** they live?'] },
        { head: 'After does, the verb has no -s', eg: ['She works here. → Does she **work** here?'] },
      ],
      tip: 'A question word (where, what, when, why, how) goes first: "Where do you study?"',
    }, [
      c('Which question is correct?', ['Do you like coffee?', 'Like you coffee?', 'Do like you coffee?'], 'Start with do, then the subject (you), then the base verb (like).'),
      c('______ she a doctor?', ['Is', 'Does', 'Do'], 'With the verb be, put is at the start: Is she a doctor?'),
      c('______ he work in a bank?', ['Does', 'Do', 'Is'], 'With he, use does. The main verb (work) has no -s.'),
      c('Where ______ you live?', ['do', 'does', 'are'], 'With you, use do. The main verb is live.'),
      c('Choose the correct question.', ['Does she speak French?', 'Does she speaks French?', 'Do she speak French?'], 'After does, use the base verb: speak, not speaks. The -s is already in does.'),
      c('Choose the correct question.', ['What time does the class start?', 'What time the class starts?', 'What time does the class starts?'], 'Question word, then does, then the subject, then the base verb (start).'),
      c('Which question is correct?', ['Are your parents at home?', 'Is your parents at home?', 'Do your parents at home?'], '"Your parents" is the same as "they", so use are, and put it first.'),
      w('______ is your birthday? In May.', ['when'], 'The answer is a time (in May), so the question word is when.'),
      a('Put the words in order to make a question.', 'Where do you study English?', 'Question word (Where), helper (do), subject (you), then the base verb (study).', ['does']),
    ], [
      c('______ they live near here?', ['Do', 'Does', 'Are'], 'With they, use do. The main verb is live.'),
      c('Choose the correct question.', ['Is the library open today?', 'Do the library open today?', 'Are the library open today?'], 'Open is an adjective here, so the question uses be. "The library" is one thing (it), so use is.'),
      c('Choose the correct question.', ['How do you spell your name?', 'How you spell your name?', 'How do you spells your name?'], 'Question word, do, subject, then the base verb (spell).'),
      c('Which question is correct?', ['Does your sister have a car?', 'Do your sister have a car?', 'Is your sister have a car?'], '"Your sister" is the same as "she", so use does. The main verb stays have.'),
      w('What ______ you usually eat for breakfast?', ['do'], 'After a question word, a present question with you needs do.'),
      a('Put the words in order.', 'Does your brother play the guitar?', 'Does, then the subject (your brother), then the base verb (play).', ['plays']),
    ]),

    // ── 1.4 ──────────────────────────────────────────────────────────────────
    lesson('f1-l4', 'negatives', {
      intro: 'To say no, add **not** to the helper verb. Most present-tense verbs need **do not** or **does not**.',
      rules: [
        { head: 'With **be**: add not', eg: ['I am **not** ready.', 'She **isn\'t** here.', 'They **aren\'t** late.'] },
        { head: 'With other verbs: don\'t or doesn\'t, then the base verb', eg: ['I **don\'t** like coffee.', 'He **doesn\'t** work here.'] },
        { head: 'After doesn\'t, the verb has no -s', eg: ['She doesn\'t **like** fish.'] },
      ],
      tip: 'Never put no before a verb. Say "I don\'t know", not "I no know".',
    }, [
      c('Choose the correct sentence.', ["I don't like tea.", 'I no like tea.', 'I not like tea.'], "Use don't before the base verb. 'No' and 'not' alone do not work before a verb."),
      c('He ______ work on Sundays.', ["doesn't", "don't", "isn't"], "With he, use doesn't, followed by the base verb (work)."),
      c('They ______ at home today.', ["aren't", "don't", "doesn't"], "There is no other verb, so it is the verb be: are not, short form aren't."),
      c('Choose the correct sentence.', ["She doesn't like fish.", "She doesn't likes fish.", "She don't like fish."], "After doesn't, use the base verb. The -s is already in doesn't."),
      c('My phone ______ work.', ["doesn't", "isn't", "aren't"], "Work is a verb here, so use doesn't. 'My phone' is the same as 'it'."),
      c('Choose the correct sentence.', ["I'm not ready.", "I isn't ready.", "I aren't ready."], "With I, use am: I am not, or the short form I'm not."),
      c('We ______ understand the question.', ["don't", "doesn't", "aren't"], "With we, use don't, followed by the base verb (understand)."),
      w('The shops ______ (be, negative) open on Sundays.', ["aren't", 'are not'], "'The shops' is the same as 'they', and the verb is be: are not, or aren't."),
      a('Put the words in order to say no.', ["She doesn't drink coffee in the evening.", "In the evening she doesn't drink coffee."], "Subject (She), doesn't, then the base verb (drink). The time can also come first.", ["don't"]),
    ], [
      c('Choose the correct sentence.', ["We don't have a car.", "We doesn't have a car.", 'We not have a car.'], "With we, use don't."),
      c('Her brother ______ a doctor.', ["isn't", "doesn't", "don't"], 'There is no other verb, so it is be: is not, isn\'t.'),
      c('Choose the correct sentence.', ["He doesn't know the answer.", "He doesn't knows the answer.", 'He no knows the answer.'], "After doesn't, use the base verb: know."),
      c('It ______ rain much in this city.', ["doesn't", "isn't", "don't"], "Rain is a verb, and with it we use doesn't."),
      w('I ______ (do, negative) understand this word.', ["don't", 'do not'], "With I, use do not, or the short form don't."),
      a('Put the words in order.', "They aren't ready for the test.", "They are not: aren't. There is no other verb, so no do.", ["don't"]),
    ]),
  ],
}
