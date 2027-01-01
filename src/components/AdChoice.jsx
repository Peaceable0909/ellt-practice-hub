import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ADS_LIVE, CONSENT_CHANGED_EVENT, CONSENT_EVENT, adsAllowedOn, deviceStorage, loadAdScript, readChoice, saveChoice, shouldLoadAds } from '../lib/adsense'
import { ADSTERRA_LIVE, ADSTERRA_NETWORK, bannerScriptLoaded } from '../lib/adsterra'

// The visitor's choice about ads (see src/lib/adsense.js and docs/ADSENSE.md). It is about ONE company at a time: Google when Google ads
// are switched on, otherwise Adsterra (src/lib/adsterra.js, docs/ADSTERRA.md).
//
// It is only mounted when the owner has switched ads on. For Google it asks once, on a page that can carry ads, with two equal buttons, and
// remembers the answer on the device. For Adsterra the question is on the home page itself (AdBanner.jsx), so this box only opens when
// "Cookie settings" in the footer asks for it. Either way the company's ad code is loaded only after "Allow ads".
// Nothing here is shown on practice, exam, sign-in or legal screens, because those never carry ads.

const button = {
  minHeight: 44, padding: '0 18px', borderRadius: 12, cursor: 'pointer', fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 14,
  border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg2)', color: 'var(--text)',
}

const NETWORK = ADS_LIVE ? 'adsense' : ADSTERRA_NETWORK
const WHO = ADS_LIVE ? 'Google' : 'Adsterra'

export default function AdChoice() {
  const { pathname } = useLocation()
  const [choice, setChoice] = useState(() => readChoice(deviceStorage(), NETWORK))
  const [reopened, setReopened] = useState(false)          // opened from "Cookie settings" in the footer
  const firstButton = useRef(null)

  // Google's ad code runs only when ads are live, the visitor said yes, and this page can carry ads.
  useEffect(() => {
    if (shouldLoadAds({ live: ADS_LIVE, choice, pathname })) loadAdScript()
  }, [choice, pathname])

  useEffect(() => {
    const open = () => setReopened(true)
    // The home page's own question is the other place where the choice can change
    const sync = e => { const d = e.detail; if (d?.network === NETWORK && (d.choice === 'yes' || d.choice === 'no')) setChoice(d.choice) }
    window.addEventListener(CONSENT_EVENT, open)
    window.addEventListener(CONSENT_CHANGED_EVENT, sync)
    return () => { window.removeEventListener(CONSENT_EVENT, open); window.removeEventListener(CONSENT_CHANGED_EVENT, sync) }
  }, [])

  const visible = (ADS_LIVE || ADSTERRA_LIVE) && (reopened || (ADS_LIVE && choice === null && adsAllowedOn(pathname)))

  // Opened on purpose from the footer: move to it, so a keyboard or screen-reader user finds it. The first-visit message is not forced on anyone.
  useEffect(() => { if (reopened) firstButton.current?.focus() }, [reopened])
  useEffect(() => {
    if (!reopened) return undefined
    const onKey = e => { if (e.key === 'Escape') setReopened(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reopened])

  if (!visible) return null

  const choose = ads => {
    const before = choice
    const value = saveChoice(deviceStorage(), ads, new Date(), NETWORK)
    setChoice(value)
    setReopened(false)
    window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: { network: NETWORK, choice: value } }))
    // The company's code cannot be taken back out of a page that has already loaded it, so that page starts again without it.
    if (ads === 'no' && before === 'yes' && (document.querySelector('script[data-ellt-ads-loaded]') || bannerScriptLoaded())) window.location.reload()
  }

  return (
    <div role="dialog" aria-modal="false" aria-labelledby="ad-choice-title" aria-describedby="ad-choice-text"
      style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 1000, maxWidth: 540, margin: '0 auto', padding: '16px 18px', borderRadius: 16,
        background: 'var(--bg2)', color: 'var(--text)', border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', boxShadow: '0 8px 28px rgba(0,0,0,0.28)',
        fontFamily: 'Nunito, sans-serif' }}>
      <div id="ad-choice-title" style={{ fontSize: 16, fontWeight: 900, marginBottom: 4 }}>Ads on ELLTPulse</div>
      <p id="ad-choice-text" style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: 'var(--textM)' }}>
        {`ELLTPulse is free, and ads from ${WHO} help pay for it. If you allow ads, ${WHO} may store cookies on your device to show and measure them. `}
        {`If you say no thanks, no ad code from ${WHO} runs, and the site works the same.`}{' '}
        <Link to="/cookies" style={{ color: 'var(--blueT)', fontWeight: 800 }}>More on the cookies page</Link>.
      </p>
      {reopened && choice && (
        <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>
          {`Your choice now: ${choice === 'yes' ? `ads from ${WHO} are allowed.` : `no ads from ${WHO}.`}`}
        </p>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button ref={firstButton} type="button" style={button} onClick={() => choose('yes')}>Allow ads</button>
        <button type="button" style={button} onClick={() => choose('no')}>No thanks</button>
        {reopened && choice && <button type="button" style={{ ...button, borderColor: 'transparent', background: 'transparent', color: 'var(--textM)' }} onClick={() => setReopened(false)}>Close</button>}
      </div>
    </div>
  )
}
