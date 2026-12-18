// Section 1, unit 6: Can, must and should. Original lessons written for this app.
// Rules for writing them are at the top of src/lib/learn/build.js and are checked by tests/learn-content.test.mjs.
//
// Modal verbs are where "two answers sound fine" is most likely (must / have to, can / could, may / might), so every question is
// built to have one answer: the options offer only one real modal for the meaning, the other options are wrong forms (cans, must to,
// don't can), and a typed answer lists its choices. For a built sentence, a spare tile must never make another correct sentence.

import { lesson, c, w, a } from '../../lib/learn/build.js'

export default {
  id: 'f6',
  lessons: [
    // ── 6.1 ──────────────────────────────────────────────────────────────────
    lesson('f6-l1', 'modal-can', {
      intro: 'We use **can** for what someone is able to do now, and **could** for what they were able to do in the past. The verb after them stays plain.',
      rules: [
        { head: "can and can't: what you are able to do now", eg: ["She **can** swim. I **can't** drive.", 'He **can** speak French and Yoruba.'] },
        { head: "could and couldn't: what you were able to do in the past", eg: ['When I was six, I **could** read.', "We **couldn't** find the key yesterday."] },
        { head: 'After can or could the verb stays plain, and in a question can or could comes first', eg: ['She **can swim**, not "She can swims" or "She can to swim".', '**Can** you help me? **Could** I sit here, please?'] },
      ],
      tip: 'To ask politely, use could. "Could I borrow your pen?" sounds softer than "Can I borrow your pen?"',
    }, [
      c('My brother is only five, but he ______ read very well.', ['can', 'cans', 'can to', 'is can'], 'Use can for what someone is able to do now. The verb after can stays plain: can read.'),
      c('When I was a child, I ______ climb any tree.', ['could', 'can', 'cans', 'am can'], 'When I was a child is the past, so use could for what I was able to do.'),
      c('I am sorry, I ______ come to your party. I have to work.', ["can't", "don't can", 'not can'], "Make can negative with can't. We never use do or don't with can."),
      c('Choose the correct sentence.', ['He can play the guitar.', 'He can plays the guitar.', 'He can to play the guitar.'], 'After can, the verb stays plain: no -s and no to.'),
      c('Choose the correct question.', ['Can you help me with this exercise?', 'Do you can help me with this exercise?', 'Can you to help me with this exercise?'], 'Put can first to make a question, then use the plain verb. We do not use do with can.'),
      c('______ I sit here, please?', ['Could', 'Am', 'Is'], 'Use could at the start of a polite request. It is followed by I and the plain verb: Could I sit here, please?'),
      c('Yesterday I looked everywhere, but I ______ find my phone.', ["couldn't", "can't", "don't can"], "Yesterday is the past, so use couldn't, the negative of could."),
      w("My sister ______ swim, so she is on the school team. (can / can't)", ['can'], 'She is on the swimming team, so she is able to swim. Use can.'),
      a('Put the words in order. Make a polite request.', ['Could you help me with this exercise?', 'With this exercise could you help me?'], 'Start a polite request with could, then you and the plain verb: could you help.', ['to', 'helps']),
    ], [
      c('She is a very good cook. She ______ make delicious rice and stew.', ['can', 'cans', 'can to'], 'Use can for what someone is able to do now. The verb after can stays plain: can make.'),
      c('When we were young, we ______ run very fast.', ['could', 'can', 'cans'], 'When we were young is the past, so use could for what we were able to do.'),
      c('Choose the correct sentence.', ["I can't find my keys.", "I don't can find my keys.", "I can't to find my keys."], "Make can negative with can't, and keep the verb plain: can't find."),
      c('Choose the correct question.', ['Could I use your phone, please?', 'Do I could use your phone, please?', 'Could I to use your phone, please?'], 'Put could first, then I and the plain verb. We do not use do with could, and we do not use to after it.'),
      w('When I was ten, I ______ ride a bicycle. (can / could)', ['could'], 'When I was ten is the past, so use could for what I was able to do.'),
      a('Put the words in order.', ['She can speak three languages.'], 'Use can for what she is able to do now, with the plain verb: can speak.', ['to', 'speaking']),
    ]),

    // ── 6.2 ──────────────────────────────────────────────────────────────────
    lesson('f6-l2', 'modal-must', {
      intro: "We use **must** and **have to** for things that are necessary. **Mustn't** and **don't have to** sound alike, but they mean very different things.",
      rules: [
        { head: 'must and have to: something you need to do', eg: ['You **must** wear a seatbelt. It is the law.', 'She **has to** get up at six on school days.'] },
        { head: "mustn't: it is forbidden, so do not do it", eg: ["You **mustn't** use your phone in the exam.", "Children **mustn't** play on the road."] },
        { head: "don't have to: it is not necessary, but you may if you want", eg: ["You **don't have to** pay. It is free.", "He **doesn't have to** wear a uniform on Fridays."] },
      ],
      tip: `"You mustn't go" means do not go. "You don't have to go" means going is your choice. After must the verb stays plain, with no to.`,
    }, [
      c('You ______ wear a seatbelt in a car. It is the law.', ['must', 'musts', 'must to', 'are must'], 'Use must for a rule or a law. Must has no -s and is not followed by to.'),
      c("Tunde ______ get up at five o'clock every day. His bus leaves at six.", ['has to', 'have to', 'must to', 'haves to'], 'With he, she and it, use has to: Tunde has to get up.'),
      c('You ______ touch that wire. It is dangerous.', ["mustn't", "don't have to", "doesn't have to"], "Mustn't means it is forbidden. Touching a dangerous wire is something you must not do."),
      c('You ______ pay to enter the museum. It is free.', ["don't have to", "mustn't", 'must'], "Don't have to means it is not necessary. The museum is free, so you do not need to pay."),
      c('Choose the correct sentence.', ["She doesn't have to wear a uniform on Fridays.", "She don't have to wear a uniform on Fridays.", "She doesn't has to wear a uniform on Fridays."], "With she, use doesn't have to. The doesn't carries the -s, so have stays plain."),
      c('Choose the correct question.', ['Do you have to work on Saturdays?', 'Do you must work on Saturdays?', 'Are you have to work on Saturdays?'], 'Make a have to question with do: Do you have to work? We do not use do with must.'),
      c('In the library, you ______ talk loudly. Other people are reading.', ["mustn't", "don't have to", 'have to', 'must'], "Other people are reading, so talking loudly is not allowed. Use mustn't."),
      w("Entry is free, so you ______ buy a ticket. (mustn't / don't have to)", ["don't have to"], "Free entry means a ticket is not necessary, so use don't have to."),
      a('Put the words in order. Say that something is forbidden.', ["You mustn't use your phone in the exam.", "In the exam you mustn't use your phone."], "Use mustn't for something that is forbidden: you mustn't use.", ['to', 'uses']),
    ], [
      c('Ada ______ do her homework before she watches television. Her mother says so.', ['has to', 'have to', 'must to'], 'With she, use has to: Ada has to do her homework.'),
      c('You ______ drive through a red light. It is dangerous and against the law.', ["mustn't", "don't have to", 'have to'], "Driving through a red light is forbidden, so use mustn't."),
      c('Tomorrow is a holiday, so we ______ go to school.', ["don't have to", "mustn't", 'must'], "A holiday means school is not necessary, so use don't have to. Mustn't would mean going is forbidden."),
      c('Choose the correct sentence.', ['I have to finish this report today.', 'I must to finish this report today.', 'I has to finish this report today.'], 'With I, use have to. Must is never followed by to, and has to is only for he, she and it.'),
      w("You ______ run in the corridor. It is not allowed. (must / mustn't)", ["mustn't"], "Not allowed means forbidden, so use mustn't."),
      a('Put the words in order.', ['She has to get up at six.', 'At six she has to get up.'], 'With she, use has to: she has to get up.', ['have']),
    ]),

    // ── 6.3 ──────────────────────────────────────────────────────────────────
    lesson('f6-l3', 'modal-should', {
      intro: 'Use **should** to give advice or to say what is a good idea. It is softer than **must**. The verb after should stays plain.',
      rules: [
        { head: 'should: advice, a good idea', eg: ['You look tired. You **should** go to bed early.', 'You **should** drink more water.'] },
        { head: "shouldn't: a bad idea", eg: ["You **shouldn't** eat so many sweets.", "He **shouldn't** drive so fast."] },
        { head: 'Ask for advice with should first: Should I...? What should we...?', eg: ['**Should** I take an umbrella?', 'What **should** we do?'] },
      ],
      tip: 'Must is a rule: "You must stop at a red light." Should is advice: "You should rest." You can ignore advice, but you cannot ignore a rule.',
    }, [
      c('You have a bad cough. You ______ see a doctor.', ['should', 'shoulds', 'should to', 'are should'], 'Use should to give advice. The verb after should stays plain: should see.'),
      c('You ______ eat so many sweets. They are bad for your teeth.', ["shouldn't", 'should', "don't should", 'not should'], "Use shouldn't for a bad idea. Sweets are bad for your teeth, so eating so many is not a good idea."),
      c('Choose the correct question.', ['Should I take an umbrella?', 'Do I should take an umbrella?', 'Should I to take an umbrella?'], 'In a question, should comes first: Should I take...? We do not use do with should.'),
      c('Ngozi does not sleep enough. My advice is: she ______ go to bed earlier.', ['should', 'shoulds', 'should to'], 'My advice is shows that this is advice, so use should. The verb after should stays plain.'),
      c('Choose the correct sentence.', ['You should drink more water.', 'You should to drink more water.', 'You should drinks more water.'], 'After should, the verb stays plain: no to and no -s.'),
      c('Tunde drives far too fast. I think it is a bad idea. He ______ drive so fast.', ["shouldn't", 'should', "don't should"], "A bad idea is shouldn't. Use the plain verb after it: shouldn't drive."),
      c('Choose the correct question.', ['What should we do?', 'What we should do?', 'What do we should?'], 'In a question with a question word, should comes next and then the subject: What should we do?'),
      w("You are very tired. You ______ rest. (should / shouldn't)", ['should'], 'Resting is a good idea when you are very tired, so use should.'),
      a('Put the words in order. Give some advice.', ['You should see a doctor.'], 'Use should to give advice: you should see a doctor.', ['to', 'sees']),
    ], [
      c('It is very cold outside. You ______ wear a warm coat.', ['should', 'shoulds', 'should to'], 'Use should for advice. The verb after should stays plain: should wear.'),
      c('You ______ stay up all night before an exam. You will be too tired.', ["shouldn't", 'should', 'not should'], "Staying up all night is a bad idea, so use shouldn't."),
      c('Choose the correct sentence.', ["He shouldn't eat so much sugar.", "He doesn't should eat so much sugar.", "He shouldn't to eat so much sugar."], "To say something is a bad idea, use shouldn't and the plain verb: shouldn't eat."),
      c('Choose the correct question.', ['Should we call a taxi?', 'Do we should call a taxi?', 'Should we to call a taxi?'], 'Put should first to ask for advice. We do not use do with should, and we do not use to after it.'),
      w("Smoking is bad for you. People ______ smoke. (should / shouldn't)", ["shouldn't"], "Smoking is bad for you, so it is a bad idea. Use shouldn't."),
      a('Put the words in order.', ['You should drink more water.'], 'Use should for advice, then the plain verb: should drink.', ['to', 'drinks']),
    ]),

    // ── 6.4 ──────────────────────────────────────────────────────────────────
    lesson('f6-l4', 'modal-might', {
      intro: 'Use **might** or **may** when something is possible but not certain. Use **will** when you are sure. The verb after might and may stays plain.',
      rules: [
        { head: 'might or may + verb: possible, but not certain', eg: ['I **might** go to the market later. I am not sure.', 'It **may** rain this afternoon.'] },
        { head: 'might not or may not: possibly not', eg: ['She **might not** come. She is not well.', 'We **may not** have time.'] },
        { head: 'will is for things you are sure about', eg: ['I **will** call you at six. I promise.', 'The shop **will** open at nine. It always does.'] },
      ],
      tip: 'Maybe (one word) means perhaps: "Maybe it will rain." May be (two words) comes after the subject: "It may be a long wait."',
    }, [
      c('Take an umbrella. It ______ rain this afternoon.', ['might', 'mights', 'might to', 'is might'], 'Use might for something possible but not certain. The verb after might stays plain: might rain.'),
      c('I am not sure yet. I ______ go to the party.', ['might', 'might to', 'mights', 'am might'], 'I am not sure shows a possibility, so use might. The verb after might stays plain.'),
      c('Ngozi is ill, so she ______ come to the meeting tomorrow. We do not know yet.', ['might not', 'not might', "don't might"], 'Make might negative with not after it: might not come.'),
      c('Choose the correct sentence.', ['She might be at home.', 'She might to be at home.', 'She mights be at home.'], 'After might, the verb stays plain: might be. No to and no -s.'),
      c('I promise I ______ call you tonight. I am sure about it.', ['will', 'might', 'may'], 'I promise and I am sure show that this is certain, so use will, not might or may.'),
      c('Choose the correct sentence.', ['Maybe he is late because of the traffic.', 'May be he is late because of the traffic.', 'Maybe is he late because of the traffic.'], 'Maybe in one word means perhaps and can start a sentence: Maybe he is late.'),
      c('The match ______ start late. The rain has not stopped.', ['may', 'mays', 'may to', 'is may'], 'It is possible but not certain, so use may. The verb after may stays plain.'),
      w('I am not sure about the weekend. I ______ visit my uncle. (might / will)', ['might', 'may'], 'I am not sure shows a possibility, so use might. May is also correct.'),
      a('Put the words in order. Say that something is possible.', ['It might rain tomorrow.', 'Tomorrow it might rain.'], 'Use might for something possible but not certain: it might rain.', ['to', 'rains']),
    ], [
      c('We are not sure about the weather. It ______ be sunny tomorrow.', ['might', 'mights', 'might to'], 'We are not sure, so use might. The verb after might stays plain: might be.'),
      c('I am not sure where Ada is. She ______ be in the library.', ['might', 'mights', 'will to'], 'I am not sure shows a possibility, so use might: she might be in the library.'),
      c('Choose the correct sentence.', ['We might not have time to stop.', 'We not might have time to stop.', "We don't might have time to stop."], 'Make might negative with not after it: might not. We do not use don\'t with might.'),
      c('Choose the correct sentence.', ['It may be a long wait.', 'It maybe a long wait.', 'It may to be a long wait.'], 'May be is two words and comes after the subject: it may be. Maybe in one word means perhaps.'),
      w('I am sure about this: I ______ be there at six. (will / might)', ['will'], 'I am sure shows that it is certain, so use will.'),
      a('Put the words in order.', ['She might not come to the party.'], 'Use might not for something that possibly will not happen: she might not come.', ['comes', 'do']),
    ]),
  ],
}
