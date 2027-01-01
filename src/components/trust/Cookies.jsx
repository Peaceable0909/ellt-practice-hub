import { Page, H2, P, UL, A, Short, WriteToUs } from './Doc'
import { STORAGE_ITEMS } from '../../lib/trustData'
import { ADS_LIVE } from '../../lib/adsense'
import { ADSTERRA_LIVE } from '../../lib/adsterra'
import { quietCard } from '../PlanBits'

// What the site keeps on a person's device. The list comes from STORAGE_ITEMS in src/lib/trustData.js, and
// tests/trust.test.mjs fails if the code starts using a storage key that is not in it. The site sets no cookies of its own.
// An ad company's code is the one thing that could add cookies, and only if the owner switches ads on (Google: ADS_LIVE in src/lib/adsense.js,
// Adsterra: ADSTERRA_LIVE in src/lib/adsterra.js) and the visitor allows them: the wording below follows those two switches, and
// tests/adsense.test.mjs and tests/adsterra.test.mjs hold it to the code.

const UPDATED = '1 January 2027'

const code = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 12.5, fontWeight: 600, background: 'var(--bg3)', borderRadius: 6, padding: '1px 6px', wordBreak: 'break-all' }

export default function Cookies(props) {
  return (
    <Page {...props} title="Cookies and storage" updated={UPDATED}>

      <Short items={[
        'ELLTPulse does not set cookies of its own.',
        'It keeps a few small items in your browser\'s storage so the site can remember you and your choices. They are all listed below.',
        'It also keeps copies of its own pages and files in your browser, so the app opens quickly and still opens without a connection. They hold nothing from your account.',
        ADSTERRA_LIVE
          ? 'There are no analytics scripts from other companies. The site counts visits itself, as plain numbers, with no cookie and nothing kept on your device.'
          : 'There are no analytics scripts from other companies and no tracking cookies. The site counts visits itself, as plain numbers, with no cookie and nothing kept on your device.',
        ADS_LIVE
          ? 'Pages with something to read can show ads from Google, but Google\'s ad code loads only if you tap "Allow ads". If you do, Google may set advertising cookies. "Cookie settings" at the bottom of any page changes your choice.'
          : ADSTERRA_LIVE
            ? 'The home page can show one ad from Adsterra, but Adsterra\'s ad code loads only if you tap "Allow ads". If you do, Adsterra may set advertising cookies. "Cookie settings" at the bottom of any page changes your choice.'
            : 'Ads from Google are connected but switched off, so no advertising cookies are set. If they are switched on, you will be asked first.',
        'You can clear all of it at any time.',
      ]} />

      <H2>Cookies and storage, in plain words</H2>
      <P>A cookie is a small file that a website asks your browser to keep. Browsers also have "local storage" and "session storage". They work in a similar way: the site's own pages keep small notes on your device. This page covers all three. None of what ELLTPulse keeps follows you from one website to another, and none of it is used to target ads.</P>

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

      <H2>Copies of the app's own pages and files</H2>
      <P>ELLTPulse can be installed on a phone or a computer, like an app. To make that work, the site asks your browser to keep copies of its own pages, scripts, styles and pictures in the browser's cache storage (this is done by a small program called a service worker, <span style={code}>sw.js</span>). It is what lets the app open quickly, and open without a connection. These are the same public files that every visitor gets. They hold nothing from your account, your results or your answers, and they are not sent anywhere. Your browser's "Clear browsing data" removes them, and so does removing the app from your phone.</P>

      <H2>Counting visits</H2>
      <P>The site counts how often it is opened, with a small counter of its own. It uses no cookie and keeps nothing on your device: your browser simply tells our server which kind of page opened, and the server adds one to the day's totals. What is stored is whole numbers, not you. Nothing is counted if your browser sends "Do Not Track" or "Global Privacy Control". The <A to="/privacy#visits">privacy page</A> has the details.</P>

      <H2>On other websites</H2>
      <P>When you use a service run by someone else, that service can set its own cookies on its own page, under its own rules. That is the case when you sign in with Google, and when you pay for something with Stripe, Paystack or Flutterwave. The <A to="/privacy">privacy page</A> says who receives what.</P>

      {ADS_LIVE ? (<>
        <H2>Cookies from Google, if you allow ads</H2>
        <P>Pages with something to read, such as the Learning Library, can show ads from Google AdSense. When you tap "Allow ads", the page loads Google's ad code, and Google and the companies that work with it can set cookies and similar identifiers in your browser to show ads and to measure them. They can use them to show ads based on your earlier visits to this site and to other websites. These are Google's cookies, set under Google's rules, and we do not control them or see them. If you tap "No thanks", or have not chosen, none of Google's ad code is loaded and none of these cookies is set by this site.</P>
        <P>To opt out of personalised ads, use <A href="https://adssettings.google.com">Google's Ads Settings</A> or <A href="https://www.aboutads.info">aboutads.info</A>. The <A to="/privacy#google-ads">privacy page</A> says what Google receives.</P>

        <H2>Your choice about ads</H2>
        <P>The first time you open a page that can show ads, a small box asks whether you allow them, with two equal buttons: "Allow ads" and "No thanks". Nothing from Google loads until you tap "Allow ads". Your answer is kept on your device (the item called <span style={code}>ellt-consent</span> above), and the box does not ask again. You can change your mind at any time: "Cookie settings" at the bottom of every page opens it again. If you change from yes to no, the page reloads so that Google's code is gone, and you can clear the cookies Google already set in your browser's settings.</P>
        <P>Ads are never shown on practice, lessons, exams, the Daily 5, the sign-in screen, or the pages about privacy, cookies and the terms, so the box only appears on pages that can show them.</P>
      </>) : ADSTERRA_LIVE ? (<>
        <H2>Cookies from Adsterra, if you allow ads</H2>
        <P>The home page can show one ad from Adsterra. When you tap "Allow ads", the page loads Adsterra's ad code, and Adsterra and the companies that work with it can set cookies and similar identifiers in your browser to show the ad and to measure it. These are Adsterra's cookies, set under Adsterra's rules, and we do not control them or see them. If you tap "No thanks", or have not chosen, none of Adsterra's ad code is loaded and none of these cookies is set by this site. Adsterra's own rules are in its <A href="https://adsterra.com/privacy-policy-managed/">privacy policy</A>. The <A to="/privacy#adsterra">privacy page</A> says what Adsterra receives.</P>

        <H2>Your choice about ads</H2>
        <P>On the home page a small box asks whether you allow the ad, with two equal buttons: "Allow ads" and "No thanks". Nothing from Adsterra loads until you tap "Allow ads". Your answer is kept on your device (the item called <span style={code}>ellt-consent</span> above), and the box does not ask again. You can change your mind at any time: "Cookie settings" at the bottom of every page opens the choice again. If Adsterra's code has loaded and you change from yes to no, or move on from the home page, the page reloads so that the code is gone, and you can clear the cookies Adsterra already set in your browser's settings. If your browser sends "Global Privacy Control", we treat that as "No thanks" and do not ask.</P>
        <P>The ad is never shown on practice, lessons, exams, the Daily 5, the Learning Library, the sign-in screen, or the pages about privacy, cookies and the terms. It is never shown to someone who is signed in, and never in the ELLTPulse Android app.</P>
      </>) : (<>
        <H2>Why there is no cookie banner</H2>
        <P>Many countries require a website to ask first before it uses cookies for things like advertising or tracking. ELLTPulse sets none: it keeps only what the site needs to work, or to remember something you chose, so there is nothing to ask about. The site is connected to Google AdSense, Google's advertising service, but that is switched off: no Google ad code is loaded or run, and no Google cookie is set. If ads are switched on, a box will ask you first, before anything from Google loads, and this page will be updated before then.</P>
      </>)}

      <H2>Clear it or block it</H2>
      <UL>
        <li><b>Clear it.</b> In your browser's settings, find "Clear browsing data" or "Site settings" and remove the data for elltpulse.com. You will be logged out, and the choices above are forgotten. Lessons that have not been sent yet are lost if you clear before they upload.</li>
        <li><b>Delete your account.</b> This also removes what belongs to your account from the device you delete it on: lessons waiting to be sent, unfinished test answers, the last level we cheered for, the units whose ad you watched and any note of a payment you started. Settings such as the theme, sounds and goals stay. <A to="/delete-account">Delete your account</A> says more.</li>
        <li><b>Block it.</b> If your browser blocks storage completely, the site still opens, but you will probably have to log in every time, and your choices will not be remembered.</li>
      </UL>

      <H2>Contact</H2>
      <P last>For any question about this page, <WriteToUs />.</P>
    </Page>
  )
}
