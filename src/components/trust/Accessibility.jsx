import { Page, H2, P, UL, A, Short, WriteToUs } from './Doc'

// An honest statement: what the app really does for people who need it to work differently, what it does not do yet,
// and how to tell us. tests/trust.test.mjs keeps the claims tied to the code (zoom allowed, reduced motion, the skip link,
// a typed answer for speaking). Do not add a claim here that the code does not back up, and do not claim a standard
// (such as WCAG) until someone has checked the site against it.

const UPDATED = '19 December 2026'

export default function Accessibility(props) {
  return (
    <Page {...props} title="Accessibility" updated={UPDATED}
      meta="What ELLTPulse does for people who use it in different ways, what it does not do yet, and how to tell us what would help."
      lead="We want everyone to be able to practise here. This page says what we have done, what we know is not good enough yet, and how to tell us.">

      <Short title="In short" items={[
        'You can zoom, switch between a light and a dark theme, and turn motion down.',
        'You can type your answer in speaking practice if you cannot or would rather not speak.',
        'We have not had the site audited, so we do not claim it meets any standard.',
      ]} />

      <H2>What we have done</H2>
      <UL>
        <li>Nothing stops you from zooming in. Pinch-zoom and your browser's zoom both work.</li>
        <li>There is a light and a dark theme. The sun or moon button in the top bar switches between them.</li>
        <li>If your device asks for reduced motion, the moving effects on the home page stop, and so do some other animations.</li>
        <li>The home page has a "Skip to the content" link for people who use a keyboard or a screen reader.</li>
        <li>In speaking practice you can type your answer instead of speaking it. If your browser cannot turn speech into text, the page tells you and shows a box to type in.</li>
        <li>In many places, buttons that show only an icon have a text label for screen readers, and messages such as answers marked right or wrong are announced to them.</li>
        <li>The page language is set to English, and the pages are written in plain language.</li>
      </UL>

      <H2>What is not good enough yet</H2>
      <UL>
        <li>We have not had the site checked against the Web Content Accessibility Guidelines (WCAG), and we have not had it tested by people who use screen readers, switch devices or voice control. So we cannot tell you that it meets a standard.</li>
        <li>Listening practice needs sound, and some tests are timed like the real exam. There may be no alternative for some questions. If that stops you from practising, tell us what you need.</li>
        <li>When you select a text box, it shows this by changing the colour of its border. That can be hard to see for some people.</li>
        <li>Both themes were designed to be readable, but we have not measured the colour contrast on every screen.</li>
      </UL>

      <H2>Tell us what would help</H2>
      <P last>If something is hard to use, tell us the page, the device and browser you use, and what would make it easier. <WriteToUs /> You can also use <A to="/contact#report">report a problem</A>.</P>
    </Page>
  )
}
