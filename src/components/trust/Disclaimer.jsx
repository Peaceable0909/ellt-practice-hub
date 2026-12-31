import { Page, H2, P, UL, A, Short, WriteToUs } from './Doc'

// The exam disclaimer and where the material comes from. It matches the credit in the DET area (DETHome.jsx) and
// the notes in README.md and docs/LEARN.md. If the site starts to use anything from content-sources/ (the openly licensed
// material), add its credit lines from content-sources/CREDITS.md here first: the licences ask for it.

const UPDATED = '31 December 2026'

export default function Disclaimer(props) {
  return (
    <Page {...props} title="Exam disclaimer" updated={UPDATED}>

      <Short items={[
        'ELLTPulse is independent. It is not part of, or approved by, any exam board.',
        'Scores and bands here are practice estimates, not official results.',
        'The real exam can be different from the practice here.',
        'Some practice sets use sample material from exam providers. It belongs to its owners.',
      ]} />

      <H2>Who we are not</H2>
      <P>ELLTPulse is not affiliated with, endorsed by or sponsored by Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL, or any exam board or test provider. The names ELLT, IELTS, Duolingo English Test, PTE and TOEFL belong to their owners. We use them only to say what kind of practice you can do here.</P>

      <H2>What your scores mean</H2>
      <UL>
        <li>Band scores, levels, XP and AI feedback are estimates that ELLTPulse makes to help you study.</li>
        <li>They are not official results, and they cannot be used as proof of your English level.</li>
        <li>Your result in the real exam can be higher or lower. Test providers can change a test's format, timing, scoring and rules at any time, so check with the test provider before you sit it.</li>
        <li>Only the test provider can give you an official score.</li>
      </UL>

      <H2>Where the questions come from</H2>
      <UL>
        <li><b>Learn lessons and the Daily 5.</b> Written for this site. They are not copied from any course, textbook or exam paper.</li>
        <li><b>Practice and mock tests for the ELLT and IELTS.</b> Some sets were written for this site, in the style of the exams. Others use recordings, reading passages or writing prompts from the sample tests that exam providers publish, and from published IELTS practice books. A set names its source when we know it, for example &ldquo;Cambridge IELTS 17&rdquo;. That material belongs to its owners, not to ELLTPulse. It is practice only: a set here is not a full official test and does not give an official result.</li>
        <li><b>Duolingo English Test practice.</b> The questions, audio and photos come from Duolingo's official sample questions booklet (March 2025), which Duolingo publishes for test preparation. That material is &copy; Duolingo, Inc.</li>
      </UL>

      <H2>Other people's work</H2>
      <P>Material from other people keeps its owner's name and licence. We do not claim it as ours. If you own something shown here and want it credited or taken down, <WriteToUs />. Tell us what it is and where you saw it, and we will look at it quickly.</P>

      <P>The sounds you hear when you answer, finish a lesson, level up or earn a badge are short recordings shared as public domain (CC0) on <A href="https://opengameart.org">OpenGameArt.org</A>. They do not ask for credit, and we are glad to give it: <A href="https://opengameart.org/content/chimey-ui-sounds">Chimey UI Sounds</A> by MouseBYTE, <A href="https://opengameart.org/content/7-assorted-sound-effects-menu-level-up">7 Assorted Sound Effects</A> by Snabisch, <A href="https://opengameart.org/content/achievement">Achievement</A> by shoopi, <A href="https://opengameart.org/content/ui-sounds-0">UI Sounds</A> by SIEMPRERETORNA and <A href="https://opengameart.org/content/3-pop-sounds">3 Pop Sounds</A> by megaboots. Thank you.</P>

      <H2>More</H2>
      <P last>The <A to="/terms">terms of use</A> say what you can expect from the site. <A to="/ai">How we use AI</A> says how the AI feedback works.</P>
    </Page>
  )
}
