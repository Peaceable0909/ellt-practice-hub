import { Page, H2, P, UL, A, Short, WriteToUs } from './Doc'

// The terms of use, in plain language. They describe how the app really works (read them next to the privacy page and
// docs/TRUST.md). They have not been reviewed by a lawyer: have someone check them for your country before you rely on
// them for ads or payments. What is deliberately NOT here, because only the owner can decide it: which country's law
// applies, a refund policy, and the legal name of whoever runs the site.

const UPDATED = '28 December 2026'

export default function Terms(props) {
  return (
    <Page {...props} title="Terms of use" updated={UPDATED}>

      <Short items={[
        'ELLTPulse is a practice tool, not an exam. Scores and feedback are estimates.',
        'Be 13 or older, keep your password private and use the site fairly.',
        'What you write is yours. We keep it and share it only as the privacy page says.',
        'The weekly league is optional. Keep your league name kind, and free of personal details.',
        'We may change or stop parts of the site, and we may change these terms.',
      ]} />

      <H2>Using ELLTPulse</H2>
      <P>By making an account or using the site you agree to these terms and to the <A to="/privacy">privacy page</A>. If you do not agree, please do not use ELLTPulse. You can open the Daily 5 and the information pages without an account.</P>

      <H2>Who can use it</H2>
      <P>You must be 13 or older. If you are younger, please do not create an account.</P>

      <H2>Your account</H2>
      <UL>
        <li>Give correct details and keep your password to yourself. You are responsible for what happens on your account.</li>
        <li>One account for one person. Please do not share your login.</li>
        <li>If you think someone else is using your account, change your password and tell us.</li>
      </UL>

      <H2>A practice tool, not an exam</H2>
      <P>ELLTPulse is an independent study tool. Band scores, levels, XP and AI feedback are practice estimates. They are not official results, and they do not tell you what you will get in the real exam. Please do not rely on them for decisions that matter, such as an application or a visa. See the <A to="/disclaimer">exam disclaimer</A> and <A to="/ai">how we use AI</A>.</P>

      <H2>Using the site fairly</H2>
      <P>Please do not:</P>
      <UL>
        <li>try to get into accounts, mentor tools or information that are not yours;</li>
        <li>overload, attack or copy the site in bulk, or use bots to sign up or play;</li>
        <li>cheat the XP, level, streak or weekly league, for example by sending false results;</li>
        <li>put unlawful or abusive text, or other people's private information, in your answers. A mentor may read them, and they are sent to an AI service for feedback;</li>
        <li>copy or sell the lessons, questions, pictures or design, except for your own studying.</li>
      </UL>

      <H2>Your answers and our content</H2>
      <UL>
        <li><b>What you write is yours.</b> By using the site you let us store it, show it to you and to your mentor, and send it to the AI service for feedback, as the privacy page describes. That permission ends when your account is deleted.</li>
        <li><b>The site's content.</b> The lessons, questions, pictures and design belong to ELLTPulse, except material that belongs to someone else and is credited. The Duolingo English Test practice uses sample questions that Duolingo publishes, and those belong to Duolingo (see the <A to="/disclaimer">exam disclaimer</A>). You may use all of it for your own studying.</li>
      </UL>

      <H2>The weekly league</H2>
      <P>The weekly league is optional. You are only in it if you join, and you can leave at any time. Other students see your league name, your buddy picture and your XP for the week.</P>
      <UL>
        <li>Choose a name that is kind and clean. Please do not use a rude or offensive name, a name that pretends to be the ELLTPulse team, a mentor or another person, or a name that shows your real name, phone number, email address or social media account.</li>
        <li>If you see a name that breaks these rules, tap the flag next to it. The site owner reads every report.</li>
        <li>We may reset a league name, take someone out of the league, or switch the league off. A reset gives a plain name such as "Learner 4821" and does not touch your lessons, results or XP.</li>
      </UL>

      <H2>Mentors</H2>
      <P>If you have a mentor, they can see what the privacy page lists, and they can send you notes and emails through the site. A mentor's advice is guidance for your study, not an official assessment.</P>

      <H2>Ads, sponsors and payments</H2>
      <P>The site may show a sponsor link, a short ad before a new unit, or (on pages with something to read) ads from Google that load only if you allow them. They are always marked as ads. If you tap one you leave ELLTPulse, and the advertiser's own terms and privacy rules apply there. We do not control what advertisers say or sell, and showing an ad is not a recommendation. The <A to="/privacy#google-ads">privacy page</A> and the <A to="/cookies">cookies and storage</A> page say what ads involve. Later units could cost a one-time payment. If you choose to pay, you pay on the payment provider's own page, and the price and what you get are shown before you pay. For a question about a payment, <WriteToUs />.</P>

      <H2>The site can change</H2>
      <P>We may add, change, pause or remove features, lessons or the whole site. We cannot promise that it will always be available or free of errors, so please keep your own copy of anything you cannot afford to lose. If we change these terms we will update the date at the top. If you keep using ELLTPulse after that, the new terms apply.</P>

      <H2>Our responsibility</H2>
      <P>ELLTPulse is a study aid, offered as it is. We take care with it, but we do not promise that every question, explanation or piece of feedback is correct, or that using the site will improve your English or your exam result. We are not responsible for decisions you make because of a practice score. Nothing in these terms takes away rights that you have under the law where you live.</P>

      <H2>Ending your use</H2>
      <P>You can stop using ELLTPulse at any time, and you can delete your account yourself (<A to="/delete-account">here is how</A>). We may suspend or close an account that breaks these terms or harms the site or other people.</P>

      <H2>Contact</H2>
      <P last>For any question about these terms, <WriteToUs />.</P>
    </Page>
  )
}
