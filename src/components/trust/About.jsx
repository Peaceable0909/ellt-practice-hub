import { Page, H2, P, UL, A, WriteToUs } from './Doc'

// What ELLTPulse is. Everything here is a real feature of the app (see README.md); change the page when the app changes.

export default function About(props) {
  return (
    <Page {...props} title="About ELLTPulse"
      lead="ELLTPulse helps you practise English for any English test, such as IELTS, the Oxford ELLT, the Duolingo English Test, Pearson PTE or TOEFL, and build the English underneath them.">

      <H2>What you can do here</H2>
      <UL>
        <li><b>Learn.</b> Short guided lessons, grouped into units. Each one starts with a rule, then questions that explain every answer, and the ones you miss come back.</li>
        <li><b>Practise.</b> Listening, reading, writing and speaking tests in the style of the ELLT and IELTS.</li>
        <li><b>Take a mock test.</b> A full ELLT mock, with all four sections back to back.</li>
        <li><b>Prepare for the DET.</b> Practice for every Duolingo English Test question type.</li>
        <li><b>Play the Daily 5.</b> Five questions a day, the same for everyone, with no account needed.</li>
        <li><b>Keep track.</b> A study plan, reminder emails if you want them, band estimates on your Progress page, and XP, levels and streaks to keep you going.</li>
      </UL>

      <H2>Who it is for</H2>
      <P>People getting ready for an English test, whichever one it is, and anyone who wants steady practice. You need to be 13 or older to make an account.</P>
      <P>The practice tests are in the style of the ELLT and IELTS, and the Duolingo English Test has its own area. For PTE, TOEFL and other tests, the lessons, the Daily 5 and the four-skill practice build the same skills, but the questions are not in the same format as that test.</P>

      <H2>What it is not</H2>
      <P>ELLTPulse is an independent study tool. It is not an exam, it does not give official scores, and it is not connected to Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL or any exam board. The <A to="/disclaimer">exam disclaimer</A> has the details.</P>

      <H2>Where the lessons and the feedback come from</H2>
      <P>The Learn lessons and the Daily 5 questions are written for this site. They are not copied from a course, a textbook or an exam paper. The lessons were written with the help of AI and have not been checked by a teacher yet, so if you spot a mistake, please tell us. AI also gives the feedback on your writing and speaking. <A to="/ai">How we use AI</A> explains where, what is sent, and what to keep in mind.</P>

      <H2>Cost</H2>
      <P>ELLTPulse is free to start. The site may show a clearly marked sponsor link or a short ad, and later units could be offered for a one-time payment. If any of that happens it is marked on the page and explained on the <A to="/privacy">privacy page</A>.</P>

      <H2>Questions</H2>
      <P>The <A to="/help">help centre</A> answers the common ones. For anything else, <WriteToUs />.</P>

      <H2>What changed lately</H2>
      <P last>See <A to="/whats-new">what's new</A>.</P>
    </Page>
  )
}
