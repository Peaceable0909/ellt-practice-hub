import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ADS_LIVE, CONSENT_EVENT, adsAllowedOn, deviceStorage, loadAdScript, readChoice, saveChoice, shouldLoadAds } from '../lib/adsense'

// The visitor's choice about ads from Google (see src/lib/adsense.js and docs/ADSENSE.md).
//
// It is only mounted when the owner has switched ads on. It asks once, on a page that can carry ads, with two equal buttons, and
// remembers the answer on the device. "Cookie settings" in the footer opens it again. Google's ad code is loaded only after "Allow ads".
// Nothing here is shown on practice, exam, sign-in or legal screens, because those never carry ads.

const button = {
  minHeight: 44, padding: '0 18px', borderRadius: 12, cursor: 'pointer', fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 14,
  border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg2)', color: 'var(--text)',
}

export default function AdChoice() {
  const { pathname } = useLocation()
  const [choice, setChoice] = useState(() => readChoice(deviceStorage()))
  const [reopened, setReopened] = useState(false)          // opened from "Cookie settings" in the footer
  const firstButton = useRef(null)

  // Google's ad code runs only when ads are live, the visitor said yes, and this page can carry ads.
  useEffect(() => {
    if (shouldLoadAds({ live: ADS_LIVE, choice, pathname })) loadAdScript()
  }, [choice, pathname])

  useEffect(() => {
    const open = () => setReopened(true)
    window.addEventListener(CONSENT_EVENT, open)
    return () => window.removeEventListener(CONSENT_EVENT, open)
  }, [])

  const visible = ADS_LIVE && (reopened || (choice === null && adsAllowedOn(pathname)))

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
    setChoice(saveChoice(deviceStorage(), ads))
    setReopened(false)
    // Google's code cannot be taken back out of a page that has already loaded it, so that page starts again without it.
    if (ads === 'no' && before === 'yes' && document.querySelector('script[data-ellt-ads-loaded]')) window.location.reload()
  }

  return (
    <div role="dialog" aria-modal="false" aria-labelledby="ad-choice-title" aria-describedby="ad-choice-text"
      style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 1000, maxWidth: 540, margin: '0 auto', padding: '16px 18px', borderRadius: 16,
        background: 'var(--bg2)', color: 'var(--text)', border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', boxShadow: '0 8px 28px rgba(0,0,0,0.28)',
        fontFamily: 'Nunito, sans-serif' }}>
      <div id="ad-choice-title" style={{ fontSize: 16, fontWeight: 900, marginBottom: 4 }}>Ads on ELLTPulse</div>
      <p id="ad-choice-text" style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: 'var(--textM)' }}>
        ELLTPulse is free, and ads from Google help pay for it. If you allow ads, Google may store cookies on your device to show and measure them.
        If you say no thanks, no ad code from Google runs, and the site works the same.{' '}
        <Link to="/cookies" style={{ color: 'var(--blueT)', fontWeight: 800 }}>More on the cookies page</Link>.
      </p>
      {reopened && choice && (
        <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>
          Your choice now: {choice === 'yes' ? 'ads from Google are allowed.' : 'no ads from Google.'}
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
