import { Page, H2, P, A, WriteToUs, h2, p } from './Doc'
import { REVIEW_DAYS_SHOWN, CHALLENGE_QUESTIONS, DAILY5_KINDS } from '../../lib/landing'
import { quietCard } from '../PlanBits'
import { ADS_LIVE } from '../../lib/adsense'
import { ADSTERRA_LIVE } from '../../lib/adsterra'
import { XP_EFFORT, XP_ONCE, XP_PROMISE } from '../../lib/xpGuide'
import { ALL_ACHIEVEMENTS } from '../../lib/achievements'
import { WEEK_GOAL_CHOICES } from '../../lib/game'
import { LEAGUE } from '../../lib/league'
import { CHAT } from '../../lib/chat'

// Answers to the questions people ask most. Every answer describes what the app really does (the numbers come from the
// same constants the home page uses, and a test holds those to the app). Add a question when people keep asking it.

const days = REVIEW_DAYS_SHOWN.join(', ').replace(/, (\d+)$/, ' and $1')
const weekChoices = WEEK_GOAL_CHOICES.join(', ').replace(/, (\d+)$/, ' or $1')

const GROUPS = [
  { title: 'Getting started', items: [
    { q: 'Is ELLTPulse free?', a: <>It is free to start: you can make an account and begin practising without paying, and the Daily 5 needs no account at all. If any part of the site ever costs money, the price and what you get are shown before you pay, and you pay on the payment provider's own page. See the <A to="/about">about page</A> for more.</> },
    { q: 'Does ELLTPulse show ads?', a: ADS_LIVE
      ? <>Sometimes. The site can show a short ad before you start a new unit, and pages with something to read can show ads from Google. They are always marked as ads and never appear on practice, lessons, exams or the sign-in screen. Google's ads load only if you tap "Allow ads", and "Cookie settings" at the bottom of any page lets you change your mind. The <A to="/privacy#google-ads">privacy page</A> has the details.</>
      : ADSTERRA_LIVE
        ? <>Sometimes. The site can show a short ad before you start a new unit, and the home page can show one ad from Adsterra. They are always marked as ads and never appear on practice, lessons, exams or the sign-in screen. Adsterra's ad loads only if you tap "Allow ads", and "Cookie settings" at the bottom of any page lets you change your mind. Ads from Google are connected but switched off. The <A to="/privacy#adsterra">privacy page</A> has the details.</>
        : <>The site can show a short ad before you start a new unit, always marked as an ad and never during practice, lessons or exams. Ads from Google are connected but switched off: no code from Google loads on any page. If they are switched on, the site will ask you first. The <A to="/privacy#google-ads">privacy page</A> has the details.</> },
    { q: 'Do I need an account?', a: <>Not for the Daily 5. For lessons, practice tests, your study plan and your progress you do. You can sign up with your email address or with Google.</> },
    { q: 'What do I need to use it?', a: <>A phone, tablet or computer with an up-to-date browser, and headphones for the listening tests. For speaking practice, Chrome, Edge and Safari can turn your speech into text. In other browsers you can type your answer instead.</> },
    { q: 'Can I put it on my phone like an app?', a: <>Yes, and it is free. On an Android phone, open the account menu (your picture, top right) and tap "Install app", or use your browser's menu and choose "Install app" or "Add to Home screen". On an iPhone or iPad, open ELLTPulse in Safari, tap the Share button and choose "Add to Home Screen". It then opens full screen from its own icon, like any other app. Pages you have already opened still open when your connection drops, but your plan and your results need a connection to load.</> },
  ] },
  { title: 'Your account', items: [
    { q: 'I did not get the confirmation email.', a: <>Look in your spam or junk folder and wait a few minutes. Check that you typed your address correctly. If it still does not arrive, <WriteToUs /> and tell us the address you used.</> },
    { q: 'I forgot my password.', a: <>On the Log In screen choose "Forgot password?" and enter your email address. We send you a link to set a new one. If you signed up with Google, choose "Continue with Google" instead.</> },
    { q: 'How do I stop the reminder emails or change my plan?', a: <>Open the account menu (your picture, top right) and choose "Edit My Plan". You can change your plan and switch the reminder emails off there.</> },
    { q: 'How do I stop the welcome, come-back and weekly emails?', a: <>Open any of them and tap "Unsubscribe from progress emails" at the bottom. A page opens with an Unsubscribe button; press it and they stop. The same page lets you turn them back on. Sign-in and password emails, and the daily plan reminders you chose in Edit My Plan, are separate.</> },
    { q: 'How do I delete my account or my information?', a: <>Open the account menu (your picture, top right), choose "Delete my account", type your email address and confirm. It is deleted straight away, with your results and plan, and it cannot be undone. The <A to="/delete-account">delete your account</A> page says exactly what is removed and what is kept. If you cannot log in, <WriteToUs /> from the email address on your account, so that we know it is you.</> },
    { q: 'Who can see my progress?', a: <>You can. If you have a mentor, they can also see your practice progress, written answers and feedback, so that they can help you. The <A to="/privacy">privacy page</A> has the full list.</> },
  ] },
  { title: 'Practising', items: [
    { q: 'How do the lessons work?', a: <>Every lesson on the Learn path opens with one short rule and some examples. Then you answer questions on that idea and see the reason after every answer. A question you miss is asked again before the lesson ends. A finished lesson comes back for a short review {days} days later, and each unit ends with a {CHALLENGE_QUESTIONS}-question challenge.</> },
    { q: 'What is the Daily 5?', a: <>Five questions a day, the same for everyone, one from each of five kinds: {DAILY5_KINDS.join(', ')}. You can play without an account. If you do, your days and streak are kept on your device. With an account, the Daily 5 earns XP.</> },
    { q: 'How do XP, levels and streaks work?', a: <>Finishing a lesson or a practice earns XP, and every right answer earns more. Writing and speaking earn a bonus. {XP_EFFORT} XP builds levels, and every level from 2 to 10 gives your buddy something new to wear. {XP_PROMISE} Your streak is the number of days in a row on which you practised, and a day that has not finished yet does not break it. {XP_ONCE} The full list of what earns XP is under "What is XP for?" on your Today and Progress screens.</> },
    { q: 'What are achievements?', a: <>Badges for things you do: your first lesson, a streak of days, a flawless lesson, a finished unit and more. There are {ALL_ACHIEVEMENTS.length} so far. Open Progress to see the ones you have earned and how close you are to the next. You get a message when you earn one. A badge is a pat on the back: it never costs anything and does not unlock any lesson or test.</> },
    { q: 'How does the weekly goal work?', a: <>On Today you choose how many days a week you want to practise: {weekChoices}. A day counts when you finish a lesson, a practice or the Daily 5 on it, and a week runs from Monday to Sunday on your device's clock. You get a message when you reach your goal. The choice stays on your device, and missing a week takes nothing away.</> },
    { q: 'What is the weekly league?', a: <>An optional board where students compete for the week, a bit like a class league. Open the Weekly League card on Today (or the account menu), pick a league name that is not your real name, and you join a board of up to {LEAGUE.groupSize} students. The XP you earn from lessons and practice decides your place. Each Monday the top of every board moves up a league and the bottom moves down, and everyone starts again from nothing. The week ends on Sunday night, UTC. That is 1 am on Monday in Nigeria. Other students see only your league name, your buddy and your XP for the week. You can leave at any time and your league name is deleted. If you see a name that is rude or shows personal details, tap the flag next to it and the site owner will look at it.</> },
    { q: 'How do friends work in the weekly league?', a: <>Friends are optional and are for students who have joined the league. Open the Weekly League and tap Friends. To add someone, type their friend code (eight letters and numbers, shown on their own Friends tab) or their exact league name and send a request. They choose whether to accept. You can also tap any name on the league board to add, block or report that student. Once you are friends you see each other on a private friends board, ranked by this week's XP. A friend sees only what every student in the league sees: your league name, your buddy, your league and your XP for the week.</> },
    { q: 'How do I stop someone adding me, or remove a friend?', a: <>On the Friends tab you can remove a friend, take back a request you sent, decline a request, or block a student. A student you block cannot send you requests, and they are not told. If you would rather nobody could add you, switch off "Let other students send me friend requests". Your friends stay, and you can still add other students. If a name is rude or shows personal details, tap the flag next to it on the league board and the site owner will look at it.</> },
    { q: 'How does chat with friends work?', a: <>Chat is optional and off until you turn it on. Open the Weekly League, tap Chat and turn it on. You can then write to any friend who has turned chat on too: tap their name in your list and type a message (text only, up to {CHAT.maxLength} characters, with no links, phone numbers or email addresses). Only the two of you can read a chat. We keep the newest {CHAT.keep} messages for each friend, and the chat is deleted if you remove the friend. You can turn chat off at any time, and then nobody can write to you or see your chats until you turn it on again.</> },
    { q: 'Someone is rude in chat, or asks for my details. What do I do?', a: <>Do not answer, and never share your phone number, email address, home address or password with anyone in chat. Tap the flag at the top of the chat, choose a reason and send the report. We get a copy of the last {CHAT.reportMessages} messages in that chat, and the student is not told who reported them. You can also tap their name at the top of the chat and block them, which ends the friendship and deletes the chat. The site owner can turn chat off for a student who breaks the rules.</> },
    { q: 'Can ELLTPulse read my chats?', a: <>We do not read them, and the site has no screen for reading chats. If a student reports a chat, we read the copy of the last {CHAT.reportMessages} messages that comes with the report. Chats are not end-to-end encrypted: like all the data on the site they are stored in our database. So do not send anything private in chat.</> },
    { q: 'Can I turn the sounds and vibration off?', a: <>Yes. Tap the speaker button at the top of a lesson or the Daily 5, or open the account menu (your picture, top right) and use the Sounds and Vibration switches. Your choice stays on your device. Sounds only play after you tap something, and the home page makes none. Vibration works on most Android phones; iPhones and computers do not vibrate.</> },
    { q: 'Can I trust the band scores and the AI feedback?', a: <>Treat them as estimates and a second opinion. They are not official results. Read the <A to="/disclaimer">exam disclaimer</A> and <A to="/ai">how we use AI</A>.</> },
    { q: 'Speaking practice does not work.', a: <>Allow microphone access when your browser asks. If you blocked it by mistake, tap the lock icon next to the address, allow the microphone, and reload. Chrome, Edge and Safari can turn speech into text. If yours cannot, the page shows a box where you can type your answer.</> },
    { q: 'I finished a lesson with no connection. Is it lost?', a: <>No. A finished lesson waits on your device and is sent when it can be. Keep using the same account on the same device, and do not clear your browser data before it has been sent.</> },
  ] },
]

const summary = { cursor: 'pointer', padding: '13px 14px', fontSize: 15, fontWeight: 800, color: 'var(--text)', lineHeight: 1.4 }

// The arrow that shows a question opens, and turns when it does. The browser's own marker is hidden so it looks the same everywhere.
const FAQ_CSS = `
.faq-item > summary { list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.faq-item > summary::-webkit-details-marker { display: none; }
.faq-item > summary::after { content: ''; flex: none; width: 9px; height: 9px; border-right: 2.5px solid var(--textM); border-bottom: 2.5px solid var(--textM); transform: rotate(45deg) translateY(-2px); transition: transform .15s; }
.faq-item[open] > summary::after { transform: rotate(-135deg) translateY(-2px); }
.faq-item > summary:focus-visible { outline: 3px solid var(--blue); outline-offset: -3px; border-radius: 16px; }
@media (prefers-reduced-motion: reduce) { .faq-item > summary::after { transition: none; } }`

export default function Help(props) {
  return (
    <Page {...props} title="Help centre"
      lead="Quick answers to the questions people ask most.">

      <style>{FAQ_CSS}</style>
      {GROUPS.map(g => (
        <section key={g.title} aria-label={g.title}>
          <H2>{g.title}</H2>
          <div style={{ display: 'grid', gap: 8 }}>
            {g.items.map(item => (
              <details key={item.q} className="faq-item" style={{ ...quietCard, overflow: 'hidden' }}>
                <summary style={summary}>{item.q}</summary>
                <div style={{ ...p, padding: '0 14px 12px', margin: 0, color: 'var(--textM)', fontWeight: 600 }}>{item.a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}

      <h2 style={h2}>Still stuck?</h2>
      <P last>If your question is not here, <WriteToUs />. If something is broken, use <A to="/contact#report">report a problem</A>.</P>
    </Page>
  )
}
