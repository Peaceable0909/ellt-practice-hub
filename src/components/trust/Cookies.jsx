import { Page, H2, P, UL, A, Short, WriteToUs } from './Doc'
import { STORAGE_ITEMS } from '../../lib/trustData'
import { quietCard } from '../PlanBits'

// What the site keeps on a person's device. The list comes from STORAGE_ITEMS in src/lib/trustData.js, and
// tests/trust.test.mjs fails if the code starts using a storage key that is not in it. The site sets no cookies of its own.

const UPDATED = '19 December 2026'

const code = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 12.5, fontWeight: 600, background: 'var(--bg3)', borderRadius: 6, padding: '1px 6px', wordBreak: 'break-all' }

export default function Cookies(props) {
  return (
    <Page {...props} title="Cookies and storage" updated={UPDATED}
      meta="ELLTPulse sets no cookies of its own. This page lists everything it keeps in your browser's storage, why, and for how long.">

      <Short items={[
        'ELLTPulse does not set cookies of its own.',
        'It keeps a few small items in your browser\'s storage so the site can remember you and your choices. They are all listed below.',
        'There are no advertising or tracking cookies and no analytics scripts, so there is no cookie banner to click away.',
        'You can clear all of it at any time.',
      ]} />

      <H2>Cookies and storage, in plain words</H2>
      <P>A cookie is a small file that a website asks your browser to keep. Browsers also have "local storage" and "session storage". They work in a similar way: the site's own pages keep small notes on your device. This page covers all three. None of it is used for advertising or tracking.</P>

      <H2>Everything ELLTPulse keeps on your device</H2>
      <P>These items stay on your device. Your account, your results and your study plan are saved on our server instead, as the <A to="/privacy">privacy page</A> explains.</P>
      <ul style={{ listStyle: 'none', margin: '0 0 10px', padding: 0, display: 'grid', gap: 10 }}>
        {STORAGE_ITEMS.map(item => (
          <li key={item.key} style={{ ...quietCard, padding: '12px 14px' }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--text)' }}>{item.title}</div>
            <div style={{ fontSize: 14.5, fontWeight: 500, lineHeight: 1.6, color: 'var(--text)', margin: '3px 0 6px' }}>{item.what}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.7 }}>
              Kept: {item.kept}{' '}
              {item.kind === 'session' ? 'Session storage. ' : ''}
              <span style={{ whiteSpace: 'nowrap' }}>Name: <span style={code}>{item.key}</span></span>
            </div>
          </li>
        ))}
      </ul>

      <H2>On other websites</H2>
      <P>When you use a service run by someone else, that service can set its own cookies on its own page, under its own rules. That is the case when you sign in with Google, and when you pay for something with Stripe, Paystack or Flutterwave. The site also asks Google's servers for its typefaces, which shows Google your IP address. The <A to="/privacy">privacy page</A> says who receives what.</P>

      <H2>Why there is no cookie banner</H2>
      <P>Many countries require a website to ask first before it uses cookies for things like advertising or tracking. ELLTPulse uses none. It keeps only what the site needs to work, or to remember something you chose, so there is nothing to ask about. If we ever add anything else, such as analytics or ads from an advertising network, we will ask you first and list it here before it goes live.</P>

      <H2>Clear it or block it</H2>
      <UL>
        <li><b>Clear it.</b> In your browser's settings, find "Clear browsing data" or "Site settings" and remove the data for elltpulse.com. You will be logged out, and the choices above are forgotten. Lessons that have not been sent yet are lost if you clear before they upload.</li>
        <li><b>Block it.</b> If your browser blocks storage completely, the site still opens, but you will probably have to log in every time, and your choices will not be remembered.</li>
      </UL>

      <H2>Contact</H2>
      <P last>For any question about this page, <WriteToUs />.</P>
    </Page>
  )
}
