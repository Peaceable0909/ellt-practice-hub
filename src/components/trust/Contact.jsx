import { Page, H2, P, UL, A, CONTACT, linkStyle } from './Doc'

// How to reach us and how to report a problem. The address comes from the build variable VITE_CONTACT_EMAIL (see
// docs/TRUST.md). Until it is set the page says so, instead of showing a made-up address.

// A report that opens in the person's own email app, with the questions we always have to ask already in it.
const REPORT = encodeURIComponent('What happened:\n\n\nWhat I expected:\n\n\nThe page (copy the address from your browser):\n\n\nMy phone or computer, and browser:\n')
const reportHref = CONTACT ? `mailto:${CONTACT}?subject=${encodeURIComponent('ELLTPulse: a problem')}&body=${REPORT}` : ''

const button = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 46, padding: '0 20px', borderRadius: 14, background: 'var(--green)', color: '#fff', border: 'none', borderBottom: '4px solid var(--greenD)', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: 15, textDecoration: 'none' }

export default function Contact(props) {
  return (
    <Page {...props} title="Contact us"
      meta="How to reach ELLTPulse, report a problem, ask about your information, or tell us about a mistake in a lesson."
      lead="Questions, problems and requests about your information all start here.">

      <H2>Write to us</H2>
      <P>{CONTACT
        ? <>For a question about the site or your account, write to <a href={`mailto:${CONTACT}`} style={linkStyle}>{CONTACT}</a>.</>
        : 'Our contact address is being set up. Until it is shown here, ask your mentor, who can pass your message on to us.'}</P>
      <P>Please do not send your password or any card details. We will never ask for them.</P>

      <H2 id="report">Report a problem</H2>
      <P>If something is broken, wrong or hard to use, tell us. It helps if you include:</P>
      <UL>
        <li>the page where it happened (copy the address from the top of your browser);</li>
        <li>what you did, what happened, and what you expected;</li>
        <li>your phone or computer and your browser, for example Chrome on Android or Safari on iPhone;</li>
        <li>a screenshot, if you can take one.</li>
      </UL>
      {reportHref && <p style={{ margin: '14px 0 4px' }}><a href={reportHref} style={button}>Write a report</a></p>}

      <H2>A mistake in a lesson or a question</H2>
      <P>If an answer, an explanation or a piece of AI feedback looks wrong, tell us which lesson or test it was and which question. Lessons are written with the help of AI and have not all been checked by a teacher, so we want to know.</P>

      <H2>Your information</H2>
      <P>To see, correct or delete what we keep about you, write to us from the email address on your account, so that we know it is you. The <A to="/privacy">privacy page</A> says what we keep and who can see it.</P>

      <H2>Something of yours on the site</H2>
      <P last>If you own something shown here and want it credited or taken down, tell us what it is and where you saw it. See the <A to="/disclaimer">exam disclaimer</A> for where our material comes from.</P>
    </Page>
  )
}
