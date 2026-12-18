// Section 1, unit 4: Small words that matter. Original lessons written for this app.
// Rules for writing them are at the top of src/lib/learn/build.js and are checked by tests/learn-content.test.mjs.
//
// Small words are the part of English where one question can have two answers that sound fine (in the street / on the street,
// at the weekend / on the weekend, at school / in school). These lessons use only the cases where standard British English has one
// answer, and every question gives enough of a sentence for that answer to be the only sensible one.

import { lesson, c, w, a } from '../../lib/learn/build.js'

export default {
  id: 'f4',
  lessons: [
    // ── 4.1 ──────────────────────────────────────────────────────────────────
    lesson('f4-l1', 'prep-time', {
      intro: 'Three small words tell us **when** something happens: **at**, **on** and **in**. Which one you need depends on the kind of time.',
      rules: [
        { head: 'at: clock times and exact moments', eg: ["**at** 7 o'clock, **at** half past six", '**at** noon, **at** midnight, **at** night'] },
        { head: 'on: days and dates', eg: ['**on** Monday, **on** 5 May, **on** my birthday', '**on** Friday morning (the day comes first)'] },
        { head: 'in: months, years, seasons and parts of the day', eg: ['**in** July, **in** 2026, **in** the summer', '**in** the morning, **in** the evening'] },
      ],
      tip: 'Use no small word before next, last, this, every, tomorrow or yesterday: "next Friday", "every day", "last year".',
    }, [
      c("The film starts ______ 8 o'clock.", ['at', 'on', 'in'], "Use at with clock times: at 8 o'clock."),
      c('My sister was born ______ 2004.', ['in', 'on', 'at'], 'Use in with years: in 2004.'),
      c('We have an English class ______ Tuesday.', ['on', 'in', 'at'], 'Use on with the days of the week: on Tuesday.'),
      c('It is usually very hot ______ August.', ['in', 'on', 'at'], 'Use in with months: in August.'),
      c('I do my homework ______ the evening.', ['in', 'at', 'on'], 'Use in with parts of the day: in the evening.'),
      c('Choose the correct sentence.', ['The meeting is on Friday morning.', 'The meeting is in Friday morning.', 'The meeting is at Friday morning.'], 'When the day is named, the part of the day goes with on: on Friday morning.'),
      c('Choose the correct sentence.', ['I will see you next Monday.', 'I will see you on next Monday.', 'I will see you in next Monday.'], 'Do not use at, on or in before next, last, this or every: next Monday.'),
      w('The exam is ______ 15 June. (at / on / in)', ['on'], 'Use on with dates: on 15 June.'),
      a('Put the words in order. Choose the right small word.', ['The bus leaves at half past six.', 'At half past six the bus leaves.'], 'Use at with clock times: at half past six.', ['on', 'in']),
    ], [
      c('The shop closes ______ midnight.', ['at', 'on', 'in'], 'Use at with exact moments like noon and midnight: at midnight.'),
      c('Many people travel ______ December.', ['in', 'on', 'at'], 'Use in with months: in December.'),
      c('I get presents ______ my birthday.', ['on', 'at', 'in'], 'Use on for a special day: on my birthday.'),
      c('I do not like walking alone ______ night.', ['at', 'in', 'on'], 'We say at night. We say in the morning, in the afternoon and in the evening.'),
      w('It rains a lot here ______ the rainy season. (at / on / in)', ['in'], 'Use in with seasons and long periods of time: in the rainy season.'),
      a('Put the words in order.', ['We eat dinner at eight.', 'At eight we eat dinner.'], 'Use at with clock times: at eight.', ['on', 'in']),
    ]),

    // ── 4.2 ──────────────────────────────────────────────────────────────────
    lesson('f4-l2', 'prep-place', {
      intro: 'To say **where** something is, we mostly use **in**, **on** and **at**. Think about the space: inside something, on a surface, or at a point.',
      rules: [
        { head: 'in: inside a space, or in a town, city or country', eg: ['**in** the room, **in** my bag, **in** a car', '**in** Kano, **in** Nigeria, **in** the world'] },
        { head: 'on: touching a surface, a floor of a building, or public transport', eg: ['**on** the wall, **on** the table, **on** the second floor', '**on** the bus, **on** the train, **on** the plane'] },
        { head: 'at: a point or an event, or an address with a number', eg: ['**at** the bus stop, **at** a party, **at** a wedding', '**at** home, **at** work, **at** 14 Palm Road'] },
      ],
      tip: 'We say "in a car" and "in a taxi", but "on a bus", "on a train" and "on a plane". We say "at home" and "at work" with no "the".',
    }, [
      c('There is a clock ______ the wall.', ['on', 'in', 'at'], 'The clock is touching the surface of the wall, so use on.'),
      c('My cousin lives ______ Port Harcourt.', ['in', 'at', 'on'], 'Use in with a town or a city: in Port Harcourt.'),
      c('We are waiting ______ the bus stop.', ['at', 'in', 'on'], 'Use at for a point where people wait or meet: at the bus stop.'),
      c('I met my old teacher ______ the bus this morning.', ['on', 'in', 'at'], 'We say on a bus, on a train and on a plane. We say in a car or in a taxi.'),
      c('Our classroom is ______ the second floor.', ['on', 'in', 'at'], 'Use on with the floors of a building: on the second floor.'),
      c('Choose the correct sentence.', ['She lives at 14 Palm Road.', 'She lives in 14 Palm Road.', 'She lives on 14 Palm Road.'], 'With a house number, use at: at 14 Palm Road.'),
      c('Choose the correct sentence.', ['The children are at home today.', 'The children are in home today.', 'The children are on home today.'], 'We say at home and at work. Do not say in home or on home.'),
      w('We met ______ a wedding last year. (at / in / on)', ['at'], 'Use at for an event: at a wedding, at a party, at a concert.'),
      a('Put the words in order. Choose the right small word.', ['There are twenty students in my class.', 'In my class there are twenty students.'], 'Use in for being inside a group or a room: in my class.', ['on', 'at']),
    ], [
      c('The answer to question four is ______ page 10.', ['on', 'in', 'at'], 'Use on with pages: on page 10.'),
      c('There is a post office ______ the end of this road.', ['at', 'on', 'in'], 'We say at the end of a road, a street or a corridor.'),
      c('There are many tall buildings ______ Lagos.', ['in', 'at', 'on'], 'Use in with a city: in Lagos.'),
      c('There is a spider ______ the ceiling.', ['on', 'in', 'at'], 'The spider is touching the surface of the ceiling, so use on.'),
      w('I left my umbrella ______ the taxi. (in / on / at)', ['in'], 'We say in a taxi and in a car. We say on a bus, a train or a plane.'),
      a('Put the words in order.', ['We were at a party last night.', 'Last night we were at a party.'], 'Use at for an event: at a party.', ['in', 'on']),
    ]),

    // ── 4.3 ──────────────────────────────────────────────────────────────────
    lesson('f4-l3', 'prep-movement', {
      intro: 'Some small words show **movement**: where someone goes and the way they go. Choose the one that matches the path.',
      rules: [
        { head: 'to: the place you are going. Home needs no small word', eg: ['I walk **to** school. We flew **from** Lagos **to** Abuja.', 'She went home. (not: went to home)'] },
        { head: 'on and off for buses, trains and planes. In and out of for cars and taxis', eg: ['We got **on** the train and got **off** at Kano.', 'She got **in** the taxi. He got **out of** the car.'] },
        { head: 'across, through, along, past: the way you move', eg: ['walk **across** a bridge, drive **through** a tunnel', 'walk **along** a river, run **past** the bank'] },
      ],
      tip: 'Across is for a flat space like a road or a bridge. Through is for a space with sides, like a tunnel, a door or a window.',
    }, [
      c('I am tired, so I am going ______ now.', ['home', 'to home', 'at home'], 'Do not use to with home: go home.'),
      c('The flight from Lagos ______ Abuja takes one hour.', ['to', 'at', 'on'], 'Use from for the place a journey starts and to for the place where it ends: from Lagos to Abuja.'),
      c('The train went ______ a long tunnel under the river.', ['through', 'across', 'past'], 'Through is for a space with sides, like a tunnel: through a tunnel.'),
      c('Look left and right before you walk ______ the road.', ['across', 'through', 'at'], 'Across is for a flat space like a road or a bridge: across the road.'),
      c('The bus did not stop. It drove straight ______ our house.', ['past', 'through', 'under'], 'Past means going by something without stopping: past our house.'),
      c('We got ______ the bus at the market and walked home.', ['off', 'from', 'at'], 'We get off a bus, a train or a plane. We get out of a car or a taxi.'),
      c('She got ______ the taxi and paid the driver.', ['out of', 'off', 'from'], 'We get out of a car or a taxi. We get off a bus, a train or a plane.'),
      w('Our school is on the left. Please walk ______ the bank and turn right. (past / on / at)', ['past'], 'Past means going by something: walk past the bank.'),
      a('Put the words in order. Choose the right small word.', 'The passengers got off the plane.', 'We get off a bus, a train or a plane: got off the plane.', ['out', 'from']),
    ], [
      c('Choose the correct sentence.', ['She went home after work.', 'She went to home after work.', 'She went at home after work.'], 'Do not use to with home: went home.'),
      c('The sun came ______ the window and woke me up.', ['through', 'across', 'along'], 'Through is for an opening like a window or a door: through the window.'),
      c('The bus journey ______ Lagos to Ibadan takes two hours.', ['from', 'since', 'at'], 'Use from for the place a journey starts and to for the place where it ends.'),
      c('Her bedroom is upstairs. She ran ______ the stairs to open the front door.', ['down', 'up', 'across'], 'The front door is downstairs, so she went down the stairs.'),
      w('We got ______ the train at Kano. (on / in / at)', ['on'], 'We get on a bus, a train or a plane.'),
      a('Put the words in order.', 'She took a pen out of her bag.', 'We take something out of a bag, a box or a pocket: out of her bag.', ['off', 'in']),
    ]),

    // ── 4.4 ──────────────────────────────────────────────────────────────────
    lesson('f4-l4', 'verb-prep', {
      intro: 'Many English verbs and adjectives go with one fixed small word. Learn the pair together: the wrong word sounds wrong even when the meaning is clear.',
      rules: [
        { head: 'Verb + small word: learn them in pairs', eg: ['listen **to** music, wait **for** a bus, depend **on** the weather', 'look **at** the board (see it), look **for** my keys (search)'] },
        { head: 'Adjective + small word', eg: ['good **at** maths, interested **in** music, afraid **of** dogs', 'worried **about** an exam, married **to** a doctor'] },
        { head: 'Some verbs take no small word at all', eg: ['We discussed the plan. (not: discussed about)', 'She entered the room. He married her.'] },
      ],
      tip: 'When you learn a new verb, write it with its small word: "depend on", not just "depend". A dictionary shows the pair.',
    }, [
      c('Please listen ______ the teacher.', ['to', 'at', 'for'], 'We say listen to someone or something.'),
      c('I am waiting ______ the bus.', ['for', 'to', 'at'], 'We say wait for someone or something.'),
      c('Success depends ______ hard work.', ['on', 'of', 'from'], 'We say depend on something.'),
      c('She is very good ______ maths.', ['at', 'in', 'on'], 'We say good at a subject or a skill.'),
      c('Are you interested ______ music?', ['in', 'on', 'about'], 'We say interested in something.'),
      c('Choose the correct sentence.', ['We discussed the problem.', 'We discussed about the problem.', 'We discussed on the problem.'], 'Discuss needs no small word after it: discuss the problem.'),
      c('Choose the correct sentence.', ['She is afraid of spiders.', 'She is afraid from spiders.', 'She is afraid with spiders.'], 'We say afraid of something.'),
      w('We arrived ______ the hotel at midnight. (at / to / on)', ['at'], 'We say arrive at a building or a small place. We say arrive in a city or a country.'),
      a('Put the words in order. Choose the right small word.', 'She is married to a doctor.', 'We say married to someone.', ['with', 'at']),
    ], [
      c('My sister is worried ______ her exam results.', ['about', 'of', 'at'], 'We say worried about something.'),
      c('Does this book belong ______ you?', ['to', 'at', 'for'], 'We say belong to someone.'),
      c('I agree ______ you. I think so too.', ['with', 'to', 'at'], 'We say agree with a person or an opinion.'),
      c('Choose the correct sentence.', ['He entered the room quietly.', 'He entered into the room quietly.', 'He entered in the room quietly.'], 'Enter needs no small word after it: enter the room.'),
      w('I am thinking ______ my holiday. (about / to / at)', ['about'], 'We say think about something.'),
      a('Put the words in order.', 'We believe in your plan.', 'We say believe in something or someone.', ['on', 'at']),
    ]),
  ],
}
