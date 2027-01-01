// The text behind the information pages: the footer links, what is kept on a device, and what is new. Pure code, so
// tests/trust.test.mjs can hold it to the real app. Only the information pages and the footer load this file
// (the list of page paths they all share is in trust.js).

import { TRUST_PAGES } from './trust.js'
import { TOPIC_PAGES } from './topics.js'
import { ADSTERRA_LIVE } from './adsterra.js'

const link = path => {
  const page = TRUST_PAGES.find(p => p.path === path)
  return { to: page.path, label: page.title }
}

/**
 * The four columns of the footer, the same on every public page. The privacy page is older than the others and
 * lives in game/, and the Daily 5 and the Learning Library are pages of their own, so those are listed here by hand. Someone who is signed in is offered the app instead of the log in page.
 * The study guides (src/lib/topics.js) have their own column, so that every public page links to every guide.
 * `wide` marks a long column: on a phone it takes the whole row and lays its links out in two columns.
 */
export function footerColumns(loggedIn = false) {
  return [
    { heading: 'Explore', links: [
      { to: '/', label: 'Home' },
      { to: '/play', label: 'Daily 5' },
      { to: '/library', label: 'Library' },
      link('/about'),
      link('/whats-new'),
      { to: '/today', label: loggedIn ? 'Open the app' : 'Log in' },
    ] },
    { heading: 'Support', links: [
      link('/help'),
      link('/contact'),
      { to: '/contact#report', label: 'Report a problem' },
      link('/delete-account'),
    ] },
    { heading: 'Guides', wide: true, links: TOPIC_PAGES.map(t => ({ to: t.path, label: t.label })) },
    { heading: 'Legal', wide: true, links: [
      { to: '/privacy', label: 'Privacy' },
      link('/terms'),
      link('/cookies'),
      link('/ai'),
      link('/disclaimer'),
      link('/accessibility'),
    ] },
  ]
}

// ── what the site keeps on a person's own device ────────────────────────────────────────────────────────────────

/**
 * Every item the site keeps in the browser's own storage, in plain words, for the "Cookies and storage" page.
 * The site sets no cookies of its own (a test fails if the code ever touches document.cookie).
 *
 * `file` and `proof` say where the key lives in the code: tests/trust.test.mjs checks that each is still there, and fails
 * when the code starts using a storage key (or a file that touches storage) that is not listed here. So when you add
 * something to a device, add it here and the page tells people.
 *   kind: 'local' stays until it is cleared; 'session' goes when the tab is closed.
 */
export const STORAGE_ITEMS = [
  { title: 'Your sign-in', key: 'sb-…-auth-token', kind: 'local',
    what: 'Keeps you signed in on this device. It holds the sign-in tokens that our sign-in service (Supabase) gives your browser.',
    kept: 'Until you log out.',
    file: 'src/lib/supabase.js', proof: 'persistSession' },
  { title: 'Light or dark theme', key: 'ellt-theme', kind: 'local',
    what: 'Whether you chose the light or the dark theme.',
    kept: 'Until you clear your browser data.',
    file: 'src/App.jsx', proof: "'ellt-theme'" },
  { title: 'Your choice about ads', key: 'ellt-consent', kind: 'local',
    what: ADSTERRA_LIVE
      ? "Whether you allowed ads from Adsterra or said no thanks, and the day you chose. It is only written when the site asks (when ads are switched on), and Adsterra's ad code loads only if it says yes."
      : "Whether you allowed ads from Google or said no thanks, and the day you chose. It is only written when the site asks (when ads are switched on), and Google's ad code loads only if it says yes.",
    kept: 'Until you change it or clear your browser data. You are asked again if the wording of the choice changes.',
    file: 'src/lib/adsense.js', proof: "'ellt-consent'" },
  { title: 'Your daily goal', key: 'ellt-goal', kind: 'local',
    what: 'The daily XP goal you chose.',
    kept: 'Until you clear your browser data.',
    file: 'src/components/game/LevelCard.jsx', proof: "'ellt-goal'" },
  { title: 'Your weekly goal', key: 'ellt-week-goal', kind: 'local',
    what: 'The weekly goal you chose: 3, 5 or 7 days of practice a week.',
    kept: 'Until you clear your browser data.',
    file: 'src/lib/weekGoalChoice.js', proof: "'ellt-week-goal'" },
  { title: 'Sounds on or off', key: 'ellt-sound', kind: 'local',
    what: 'Whether you turned the sounds off. Nothing is kept unless you do.',
    kept: 'Until you turn sounds on again or clear your browser data.',
    file: 'src/lib/feedbackChoice.js', proof: "'ellt-sound'" },
  { title: 'Vibration on or off', key: 'ellt-haptics', kind: 'local',
    what: 'Whether you turned vibration off. Nothing is kept unless you do.',
    kept: 'Until you turn vibration on again or clear your browser data.',
    file: 'src/lib/feedbackChoice.js', proof: "'ellt-haptics'" },
  { title: 'The last level we cheered for', key: 'ellt-level-seen:<account>', kind: 'local',
    what: 'The highest level you have reached on this device, so the level-up message shows once and not on every visit.',
    kept: 'Until you clear your browser data.',
    file: 'src/lib/levelUp.js', proof: "'ellt-level-seen:'" },
  { title: 'Daily 5 without an account', key: 'ellt-daily5:<date>', kind: 'local',
    what: 'Which days you played the Daily 5 and how you did, so the page can show your result and your streak. Only used if you play without an account.',
    kept: 'Until you clear your browser data.',
    file: 'src/lib/daily5Days.js', proof: "'ellt-daily5:'" },
  { title: 'Lessons waiting to be sent', key: 'ellt-learn-pending:<account>', kind: 'local',
    what: 'Finished lessons that could not be sent yet, for example because you had no connection. They wait on your device and are sent when they can be.',
    kept: 'Until they have been sent.',
    file: 'src/lib/learn/pending.js', proof: "'ellt-learn-pending:'" },
  { title: 'Your unfinished test answers', key: 'ellt-draft-<test>', kind: 'local',
    what: 'The answers you have typed or chosen so far in a practice test, so a refresh or a lost connection does not lose them.',
    kept: 'Until you submit the test or start it over.',
    file: 'src/components/Practice/TestTaker.jsx', proof: 'ellt-draft-' },
  { title: 'Mock tests finished', key: 'ellt-mock-count', kind: 'local',
    what: 'How many full mock tests you have finished on this device, so the next one uses a different set of questions.',
    kept: 'Until you clear your browser data.',
    file: 'src/components/FullMockTest.jsx', proof: "'ellt-mock-count'" },
  { title: 'The exam date question', key: 'ellt_exam_prompt_snoozed', kind: 'local',
    what: 'When you chose "Not now" on the question about your exam date, so it does not ask again for two weeks.',
    kept: 'Until you clear your browser data.',
    file: 'src/components/ExamCard.jsx', proof: "'ellt_exam_prompt_snoozed'" },
  { title: 'The question about putting ELLTPulse on your home screen', key: 'ellt-install-snoozed', kind: 'local',
    what: 'When you chose "Not now" (or "Got it") on the card that offers to put the app on your home screen, so the card does not come back for two weeks.',
    kept: 'Until you clear your browser data.',
    file: 'src/lib/install.js', proof: "'ellt-install-snoozed'" },
  { title: 'DET Read and Select timer', key: 'det-rs-timer', kind: 'local',
    what: 'Whether the timer is switched on in the DET Read and Select practice.',
    kept: 'Until you clear your browser data.',
    file: 'src/components/DET/items/ReadSelect.jsx', proof: "'det-rs-timer'" },
  { title: 'DET questions you have done', key: 'det-seen-v1', kind: 'local',
    what: 'Which DET practice questions you have already done, so a new session picks ones you have not seen.',
    kept: 'Until you clear your browser data.',
    file: 'src/lib/det/types.js', proof: "'det-seen-v1'" },
  { title: 'A reminder you closed', key: 'reminder-<date>-<session>', kind: 'session',
    what: 'That you closed a study-session reminder, so it stays closed while the tab is open.',
    kept: 'Until you close the tab.',
    file: 'src/components/SessionReminder.jsx', proof: 'reminder-' },
  { title: 'That you opened ELLTPulse from the Android app', key: 'ellt-play-app', kind: 'session',
    what: 'Only when you open the ELLTPulse app from Google Play: a note that this is the app, so that it can leave out the practice sets that belong to the exam providers. The website itself never writes it.',
    kept: 'Until you close the app or the tab.',
    file: 'src/lib/playApp.js', proof: "'ellt-play-app'" },
  { title: 'A watched ad (only if ads are switched on)', key: 'ellt-ads-seen:<account>', kind: 'local',
    what: 'Which units you have already seen the short ad for, so it is not shown twice. Nothing about it is sent to us.',
    kept: 'Until you clear your browser data.',
    file: 'src/lib/learn/adBreak.js', proof: "'ellt-ads-seen:'" },
  { title: 'A payment you started (only if payments are switched on)', key: 'ellt-unlock-pending', kind: 'local',
    what: 'A note of a payment you started: the payment provider, its reference and the time. It lets the site check on the payment if you close the page before coming back.',
    kept: 'Up to a day.',
    file: 'src/lib/unlockApi.js', proof: "'ellt-unlock-pending'" },
  { title: 'Mentors only: the name on messages', key: 'ellt_mentor_display_name', kind: 'local',
    what: 'The name a mentor chose to sign their messages with.',
    kept: 'Until you clear your browser data.',
    file: 'src/components/Mentor/index.jsx', proof: "'ellt_mentor_display_name'" },
  { title: 'Mentors only: the weekly checklist', key: 'ellt_mentor_week_<week>', kind: 'local',
    what: "Which items a mentor has ticked in this week's checklist.",
    kept: 'Replaced each week.',
    file: 'src/components/Mentor/Playbook.jsx', proof: "'ellt_mentor_week_'" },
]

// ── what is new ─────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Changes people can see, newest first, for the "What's new" page. Dates are the days the change went live.
 * When you ship something a student would notice, add a line at the top. Leave out work behind the scenes.
 */
export const WHATS_NEW = [
  { date: '2027-01-01', title: 'The Learning Library has its first 18 articles. Read them free at elltpulse.com/library, or from the Library link in the footer: how to choose a, an, the or nothing, the present perfect and the past simple, the four conditionals, True, False, Not Given, the Task 2 essay, Task 1 graphs, the Speaking Part 2 cue card, linking words, collocations, paraphrasing, word families, why marks are lost in listening, how to choose a test, a 30-day study plan, an error log and a test-day checklist. The Daily 5 page now explains each kind of question too.' },
  { date: '2026-12-31', title: 'Practice for any English test. ELLTPulse is for IELTS, the ELLT, the Duolingo English Test, Pearson PTE, TOEFL and any other English test. When you add your exam date you can now choose Pearson PTE, and the home page has a card for other tests. The lessons, the Daily 5 and the four-skill practice build the skills every test checks.' },
  { date: '2026-12-30', title: 'Chat with your friends. Chat is off until you turn it on: open the Weekly League, tap Chat and switch it on. Then you can send short text messages to friends who have turned it on too, and practise your English together. Only the two of you can read a chat, there are no links, pictures or phone numbers, and every chat has a Report button. You can block a friend or turn chat off at any time.' },
  { date: '2026-12-30', title: 'Friends in the weekly league. Add a friend with their friend code or league name, say yes to the requests you get, and see you and your friends on a private friends board ranked by this week\'s XP. Tap any name on the league board to add, block or report that student. A friend sees only your league name, your buddy, your league and your weekly XP. You can remove a friend, block anyone, or switch friend requests off at any time.' },
  { date: '2026-12-28', title: 'The weekly league. Join with a league name that is not your real name, earn XP from your lessons and practice, and climb a board of up to 30 students. Every Monday the top of each board moves up a league and the bottom moves down. Find it on Today or in the account menu. It is optional, other students only see your league name, your buddy and your XP for the week, and you can leave at any time.' },
  { date: '2026-12-26', title: 'A better look on a computer. On a big screen the site now uses the whole width instead of one narrow column. Today, Learn and Progress have a second column beside the main one, the study guides keep their contents box in view while you read, the Daily 5 page has a bigger welcome, and a listening test keeps its audio player beside the questions. The footer links sit in four columns. On a phone or a small tablet nothing has changed.' },
  { date: '2026-12-25', title: 'Real recordings for the sounds. The chimes, the little fanfares and the confetti pop now come from recordings of soft bells and chimes instead of being made up by your phone. They download once, the first time you tap in a lesson with sounds on, and are kept for later, offline too. If one has not arrived yet, the old sound plays, so nothing waits. You can turn sounds off any time in the account menu.' },
  { date: '2026-12-24', title: 'You can now delete your account yourself. Open the account menu, choose "Delete my account", type your email address and confirm. Your results, plan and everything else on the account are removed straight away.' },
  { date: '2026-12-24', title: 'ELLTPulse is now an app. Open the account menu and tap "Install app" (on an iPhone, Share, then Add to Home Screen) and it sits on your home screen and opens full screen, like any other app. Pages you have already opened still open when your connection drops.' },
  { date: '2026-12-22', title: 'Cleaner sounds. The chimes, fanfares and confetti pop were made again to sound round and polished, with no buzz or hiss. The note for a wrong answer is now clear on a phone speaker, and every sound plays at about the same volume.' },
  { date: '2026-12-21', title: 'Progress emails: a welcome when you join, a short note if you stop practising for a few days, and a weekly summary on Mondays. They are plain and professional, never more than one study email a day, and each one has a link to unsubscribe in two taps.' },
  { date: '2026-12-21', title: 'Sounds and vibration: a chime for a right answer, a soft low note for a wrong one, and a little fanfare with confetti when you finish, level up, earn an achievement or reach your weekly goal. Your phone buzzes too. Turn them off with the speaker button in a lesson or the Daily 5, or in the account menu.' },
  { date: '2026-12-21', title: 'Achievements and a weekly goal. Earn badges for your first lesson, your streaks, flawless lessons, finished units and more (see them on Progress), and pick a weekly goal of 3, 5 or 7 practice days on Today. You get a message when you earn a badge or reach your goal.' },
  { date: '2026-12-20', title: 'Every level now gives your buddy something new: an explorer hat, a super learner cape, a laurel wreath, a starry night background, a wizard hat and a golden halo join the cap, the gold fur and the crown. You see a level-up message when you reach a new level.' },
  { date: '2026-12-20', title: 'XP is explained: tap "What is XP for?" on Today or Progress to see how XP is earned and what each level gives. Today shows how much XP a lesson or the Daily 5 is worth, and Progress lists your recent XP.' },
  { date: '2026-12-20', title: 'Unit 7 on the Learn path: the Checkpoint. Three lessons that mix what you learned in units 1 to 6, then a 20-question test of the whole section.' },
  { date: '2026-12-20', title: 'Nine free study guides, with exercises: learning English on your own, grammar, vocabulary, reading, listening, writing, speaking, the Duolingo English Test and the Oxford ELLT. They are in the footer of every page.' },
  { date: '2026-12-19', title: 'Handwriting photos now work with big phone pictures. They are made smaller before they are sent, and you can add up to 3 pages.' },
  { date: '2026-12-19', title: 'Fixed: when the AI could not give feedback (for example after the daily limit), its message was saved as a result with a band that was not real. Now the message is shown and nothing is saved.' },
  { date: '2026-12-19', title: 'The light and dark switch now changes the first screen of the home page too.' },
  { date: '2026-12-19', title: 'ELLTPulse has its own address: elltpulse.com.' },
  { date: '2026-12-18', title: 'Three new units on the Learn path: Small words that matter (prepositions), Reading for meaning, and Can, must and should. There are now six units.' },
  { date: '2026-12-16', title: 'A new home page for visitors, with a short tour of the app and a question you can try without signing up.' },
  { date: '2026-12-16', title: 'The Learn path: short guided lessons, a challenge at the end of each unit, reviews that bring lessons back a few days later, and extra practice for the ideas you keep missing.' },
  { date: '2026-12-16', title: 'Buddies: build your own picture for your profile, with extras that unlock as you level up.' },
  { date: '2026-12-15', title: 'XP, levels and a daily goal, and the Daily 5: five questions a day, the same for everyone, that you can play without an account.' },
  { date: '2026-12-15', title: 'Mentor tools, so a teacher can follow progress and send notes and emails.' },
  { date: '2026-12-15', title: 'Practice for the Duolingo English Test: every question type, from the sample questions Duolingo publishes.' },
]
