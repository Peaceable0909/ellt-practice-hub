// Section 1, unit 3: Nouns, articles and quantities. Original lessons written for this app.
// Rules for writing them are at the top of src/lib/learn/build.js and are checked by tests/learn-content.test.mjs.

import { lesson, c, w, a } from '../../lib/learn/build.js'

export default {
  id: 'f3',
  lessons: [
    // ── 3.1 ──────────────────────────────────────────────────────────────────
    lesson('f3-l1', 'plurals', {
      intro: 'Most nouns add **-s** to mean more than one. Some change their spelling, and some have special plurals.',
      rules: [
        { head: 'Add -s. After s, sh, ch, x and some words ending in o, add -es. Consonant + y becomes -ies.', eg: ['book → book**s**, box → box**es**, tomato → tomato**es**', 'city → cit**ies**, baby → bab**ies**, day → day**s**'] },
        { head: 'Irregular plurals: learn these', eg: ['man → **men**, woman → **women**, child → **children**', 'person → **people**, foot → **feet**, tooth → **teeth**'] },
        { head: 'Some nouns stay the same', eg: ['one sheep → two **sheep**', 'one fish → three **fish**'] },
      ],
      tip: 'Say "two women", not "two womans". The word people is already plural: "five people".',
    }, [
      c('There are three ______ in the room.', ['women', 'womans', 'woman'], 'Woman is irregular. The plural is women.'),
      c('I have two ______.', ['brothers', 'brother', 'brotheres'], '"Two" means more than one, so add -s: brothers.'),
      c('She bought some ______ at the market.', ['tomatoes', 'tomatos', 'tomatoe'], 'Tomato is one of the words ending in o that take -es: tomatoes.'),
      c('The ______ are playing in the park.', ['children', 'childs', 'childrens'], 'Child is irregular. The plural is children, and it already means more than one.'),
      c('Choose the correct sentence.', ['Many people were at the party.', 'Many peoples were at the party.', 'Many people was at the party.'], 'People is already plural, so it has no -s, and it takes the plural verb were.'),
      c('The baby has two new ______.', ['teeth', 'tooths', 'tooth'], 'Tooth is irregular. The plural is teeth.'),
      c('Choose the correct plural of "city".', ['cities', 'citys', 'cityes'], 'City ends in consonant + y, so y becomes ies: cities.'),
      w('one box, two ______', ['boxes'], 'After x, add -es: boxes.'),
      a('Put the words in order. Choose the right plurals.', 'The children have two new teachers.', `"Children" is the plural of child, and "two" needs the plural teachers.`, ['childs', 'teacher']),
    ], [
      c('Choose the correct plural of "foot".', ['feet', 'foots', 'feets'], 'Foot is irregular. The plural is feet.'),
      c('There are five ______ on the bus.', ['people', 'peoples', 'person'], 'People is the plural of person.'),
      c('I washed all the ______.', ['dishes', 'dishs', 'dishies'], 'Dish ends in sh, so add -es: dishes.'),
      c('Choose the correct sentence.', ['The two babies are asleep.', 'The two babys are asleep.', 'The two baby are asleep.'], 'Baby ends in consonant + y, so y becomes ies: babies. "Two" needs a plural.'),
      w('one man, two ______', ['men'], 'Man is irregular. The plural is men.'),
      a('Put the words in order.', ['My feet hurt after the long walk.', 'After the long walk my feet hurt.'], 'The plural of foot is feet, and a plural subject takes hurt.', ['foots']),
    ]),

    // ── 3.2 ──────────────────────────────────────────────────────────────────
    lesson('f3-l2', 'articles', {
      intro: 'Use **a** or **an** for one of many things, **the** for something both people know, and **no article** for general plurals and uncountable things.',
      rules: [
        { head: 'a before a consonant sound, an before a vowel sound', eg: ['**a** book, **a** university (it starts with the sound "yoo")', '**an** apple, **an** hour (the h is silent)'] },
        { head: '**the**: a particular thing, or the only one', eg: ['I saw **a** dog. **The** dog was big.', '**The** sun is hot.'] },
        { head: 'No article for things in general', eg: ['I like **music**. Water is important.', '**Students** need to practise.'] },
      ],
      tip: 'Some phrases follow fixed patterns: "play the piano", "go to school", "in the morning". Learn them as they come.',
    }, [
      c('She is ______ engineer.', ['an', 'a', 'the'], 'Engineer starts with a vowel sound, so use an.'),
      c('He has ______ university degree.', ['a', 'an', 'the'], 'University starts with the sound "yoo", which is a consonant sound, so use a.'),
      c('We waited for ______ hour.', ['an', 'a', 'the'], 'The h in hour is silent, so the word starts with a vowel sound: an hour.'),
      c('I bought a car. ______ car is red.', ['The', 'A', 'An'], 'We already know which car (the one I bought), so use the.'),
      c('______ moon goes around the Earth.', ['The', 'A', 'An'], 'There is only one moon, so use the.'),
      c('Choose the best sentence about water in general.', ['Water is important for life.', 'The water is important for life.', 'A water is important for life.'], 'In a general statement, an uncountable noun like water takes no article.'),
      c('She plays ______ piano very well.', ['the', 'a', 'an'], 'With musical instruments we say the: play the piano.'),
      w('Write a or an: I saw ______ elephant at the zoo.', ['an'], 'Elephant starts with a vowel sound, so use an.'),
      a('Put the words in order. Choose the right article.', ['She saw an old man in the park.', 'In the park she saw an old man.'], 'Old starts with a vowel sound, so it needs an, not a.', ['a']),
    ], [
      c('He wants to be ______ pilot.', ['a', 'an', 'the'], 'Pilot starts with a consonant sound, so use a.'),
      c('It was ______ honest answer.', ['an', 'a', 'the'], 'The h in honest is silent, so the word starts with a vowel sound: an honest answer.'),
      c('Please close ______ door. It is cold in here.', ['the', 'a', 'an'], 'Both people know which door, so use the.'),
      c('I had ______ egg and some toast.', ['an', 'a', 'the'], 'Egg starts with a vowel sound, so use an.'),
      w('Write a, an or the: ______ Sun is a star.', ['the'], 'There is only one Sun, so use the.'),
      a('Put the words in order.', 'My father is a taxi driver.', 'Taxi starts with a consonant sound, so use a.', ['an']),
    ]),

    // ── 3.3 ──────────────────────────────────────────────────────────────────
    lesson('f3-l3', 'countable-uncountable', {
      intro: 'Countable nouns can be counted: one book, two books. **Uncountable** nouns cannot (water, advice, information), and they have **no plural**.',
      rules: [
        { head: 'Countable: a / an, many, a few, fewer', eg: ['a chair, two chairs', '**many** students, **a few** ideas'] },
        { head: 'Uncountable: no a / an and no -s. Use much, a little, less', eg: ['some **information** (not: an information, informations)', '**much** water, **a little** money'] },
        { head: 'With both: some, any, a lot of', eg: ['**a lot of** books, **a lot of** advice', "Is there **any** milk? I don't have **any** pens."] },
      ],
      tip: 'Uncountable nouns that often appear in exams: advice, information, homework, furniture, news, luggage, traffic, weather, money.',
    }, [
      c('Can you give me some ______?', ['advice', 'advices', 'an advice'], 'Advice is uncountable: no plural and no a / an.'),
      c('There ______ a lot of traffic today.', ['is', 'are', 'were'], 'Traffic is uncountable, so it takes a singular verb: is.'),
      c('How ______ money do you have?', ['much', 'many', 'few'], 'Money is uncountable, so use much.'),
      c('How ______ students are in your class?', ['many', 'much', 'little'], 'Students can be counted, so use many.'),
      c('Choose the correct sentence.', ['I have a lot of homework.', 'I have a lot of homeworks.', 'I have many homeworks.'], 'Homework is uncountable, so it has no plural.'),
      c('Choose the correct sentence.', ['The news is good.', 'The news are good.', 'The newses are good.'], 'News looks plural but it is uncountable, so it takes the singular verb is.'),
      c("There isn't ______ milk in the fridge.", ['any', 'some', 'many'], 'In a negative sentence, use any with an uncountable noun like milk.'),
      w('I need ______ help with my homework. (a few / a little)', ['a little'], 'Help is uncountable, so use a little, not a few.'),
      a('Put the words in order. Choose the right noun form.', 'She gave me some useful information.', 'Information is uncountable, so it has no -s and no a / an.', ['informations', 'an']),
    ], [
      c('We bought new ______ for the living room.', ['furniture', 'furnitures', 'a furniture'], 'Furniture is uncountable: no plural and no a / an.'),
      c('He has ______ friends in this city.', ['a few', 'a little', 'much'], 'Friends can be counted, so use a few.'),
      c("She doesn't eat ______ sugar.", ['much', 'many', 'few'], 'Sugar is uncountable, so use much.'),
      c('How much ______ do you have?', ['luggage', 'suitcases', 'bag'], 'Luggage is uncountable, so it goes with "how much". Suitcases can be counted, so they need "how many".'),
      w('There are too many ______ on this road. (car)', ['cars'], 'Many goes with plural countable nouns: cars.'),
      a('Put the words in order.', ["I don't have much time today.", "Today I don't have much time."], 'Time is uncountable here, so use much.', ['many']),
    ]),

    // ── 3.4 ──────────────────────────────────────────────────────────────────
    lesson('f3-l4', 'possessives', {
      intro: 'Possessive words show who something belongs to. A few look-alike pairs cause many mistakes in writing.',
      rules: [
        { head: 'Before a noun: my, your, his, her, its, our, their', eg: ['This is **my** bag.', 'The dog wagged **its** tail.'] },
        { head: "'s after a name or one person, s' after a plural", eg: ["**Anna's** book is on the table.", "The **students'** room is upstairs."] },
        { head: "Look-alikes: its / it's, your / you're, their / there / they're", eg: ["**It's** cold, but the cat is in **its** bed.", "**You're** late. Where is **your** coat?", "**They're** at **their** house over **there**."] },
      ],
      tip: 'Test it: if you can say "it is", "you are" or "they are", use the short form with the apostrophe. If not, use its, your or their.',
    }, [
      c('The dog is wagging ______ tail.', ['its', "it's", 'their'], `"Its" shows that the tail belongs to the dog. "It's" means it is.`),
      c('______ cold today.', ["It's", 'Its', "Its'"], `You can say "It is cold today", so use the short form it's.`),
      c('______ going to be late.', ["You're", 'Your', 'Youre'], `You can say "You are going to be late", so use you're.`),
      c('Where is ______ coat?', ['your', "you're", 'you'], `The coat belongs to you, so use your. "You're" means you are.`),
      c('My friends live near here. ______ house is big.', ['Their', 'There', "They're"], 'The house belongs to them, so use their.'),
      c('Choose the correct sentence.', ["Anna's brother is a doctor.", 'Annas brother is a doctor.', "Anna brother's is a doctor."], "To show whose brother it is, add 's to the name: Anna's brother."),
      c('______ is a good restaurant near here.', ['There', 'Their', "They're"], '"There is" says that something exists in a place.'),
      w('She lost ______ keys. (she)', ['her'], 'The keys belong to her, so use the possessive word her.'),
      a('Put the words in order. Choose the right word.', 'The cat is washing its paws.', `The paws belong to the cat, so use its. "It's" means it is.`, ["it's"]),
    ], [
      c('I think ______ going to rain.', ["it's", 'its', "its'"], `You can say "it is going to rain", so use the short form it's.`),
      c('They left ______ umbrellas at home.', ['their', 'there', "they're"], 'The umbrellas belong to them, so use their.'),
      c('Is this ______ pen?', ['your', "you're", 'yours'], `Before a noun (pen), use your. "Yours" is used without a noun: Is this yours?`),
      c('Choose the correct sentence.', ["My sister's name is Ola.", 'My sisters name is Ola.', "My sister name's is Ola."], "Add 's to show the name belongs to my sister."),
      w("Write the short form of 'it is': ______ a lovely day.", ["it's"], `It is becomes it's.`),
      a('Put the words in order.', "They're going to their grandmother's house.", `"They're" means they are. "Their" shows that the grandmother belongs to them.`, ['there']),
    ]),
  ],
}
