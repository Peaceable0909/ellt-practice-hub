import { Page, H2, P, UL, A, Short, WriteToUs } from './Doc'

// Where AI is used, what is sent to it and what to keep in mind. tests/trust.test.mjs ties each promise to the code:
// the only AI service is the one api/feedback.js calls, and the prompts the app builds never contain a name or an email address.

const UPDATED = '19 December 2026'

export default function AiUse(props) {
  return (
    <Page {...props} title="How we use AI" updated={UPDATED}
      meta="Where ELLTPulse uses AI, what it sends, who sees the feedback and why you should treat it as a second opinion, not an examiner.">

      <Short items={[
        'AI gives the feedback on your writing and speaking practice. It can be wrong.',
        "The AI is Google's Gemini service. It gets your question and your answer, not your name or email address.",
        'A band score from the AI is an estimate, not an exam result.',
        'The Learn lessons were written with the help of AI, and a teacher has not checked them yet.',
      ]} />

      <H2>Where AI is used</H2>
      <UL>
        <li><b>Feedback on writing.</b> When you ask for feedback on an essay, the AI reads it and gives a band estimate, strengths, things to improve and a tip. You can also photograph a handwritten essay, and the AI reads the photos.</li>
        <li><b>Feedback on speaking.</b> For speaking practice, your browser turns your speech into text, and the AI gives feedback on that text. We do not keep a recording of your voice.</li>
        <li><b>DET writing and speaking practice.</b> The same thing, scored the way the Duolingo English Test is scored.</li>
        <li><b>Writing the lessons.</b> The Learn lessons were written with the help of AI. They have not been checked by a teacher yet, so if something in a lesson looks wrong, tell us.</li>
      </UL>
      <P>These are the only places where your answers go to an AI service.</P>

      <H2>What is sent</H2>
      <P>Only what is needed to give you feedback goes to Google: the question or topic, your answer (or the text of your spoken answer) and, if you add them, photos of your handwriting. Your browser first redraws each photo smaller, which also drops the hidden details that phones put inside a photo, such as where it was taken. Your name, your email address and your account number do not go to Google. The request passes through our own server first, which checks that you are signed in and keeps the AI key secret. Google handles what it receives under its own terms and privacy notice for the Gemini service, which say what Google does with it. We do not send it anywhere else.</P>

      <H2>Who sees the feedback</H2>
      <P>You do. If you have a mentor, they can also see your written answers and the feedback, as the <A to="/privacy">privacy page</A> says.</P>

      <H2>Please keep in mind</H2>
      <UL>
        <li><b>The AI can be wrong.</b> It can miss mistakes, mark too high or too low, or give advice that does not fit your exam. Use it as a second opinion, and ask a teacher when it matters.</li>
        <li><b>A band estimate is not an exam score.</b> See the <A to="/disclaimer">exam disclaimer</A>.</li>
        <li><b>Do not put private details in your answers</b>, about yourself or anyone else. They are sent to the AI service.</li>
        <li><b>There is a daily limit</b> on AI feedback, so that it stays available to everyone.</li>
      </UL>

      <H2>If something looks wrong</H2>
      <P last>If the AI said something harmful or plainly wrong, or a lesson has a mistake, <WriteToUs />. Tell us where you saw it.</P>
    </Page>
  )
}
