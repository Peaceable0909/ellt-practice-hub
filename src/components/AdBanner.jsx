import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CONSENT_CHANGED_EVENT, deviceStorage, readChoice, saveChoice } from '../lib/adsense'
import { ADSTERRA_BANNER, ADSTERRA_LIVE, ADSTERRA_NETWORK, loadBanner, loadedAtHome, privacySignal, slotPlan } from '../lib/adsterra'
import { hasStoredSession } from '../lib/boot'
import { inPlayApp } from '../lib/playApp'

// The one banner from Adsterra on the home page (rules: src/lib/adsterra.js, steps for the owner: docs/ADSTERRA.md).
//
// It is only mounted when the owner has switched it on, and it draws nothing until the page is on screen, so the ready-made copy of the home
// page (the one search engines read) never holds the question or an ad. Then, for a visitor who can be shown it:
//   1. a small question with two equal buttons, "Allow ads" and "No thanks". Nothing from Adsterra loads before "Allow ads";
//   2. after a yes, a labelled box of the banner's exact size, and Adsterra's script is asked for only when the box is about to be seen;
//   3. if the script is blocked, or nothing appears in a few seconds, the box goes away again.
// Adsterra's code cannot be taken back out of a page that has run it, so leaving the home page (or tapping "Turn it off") starts the page again.

/** The question. Shown instead of the banner until the visitor chooses. */
export function AskBox({ onChoose }) {
  return (
    <aside className="lp-ad" aria-label="Ads">
      <div className="lp-wrap">
        <div className="lp-ad-card">
          <p className="lp-ad-title">Ads on ELLTPulse</p>
          <p className="lp-ad-text">
            ELLTPulse is free, and one ad from Adsterra on this page helps pay for it. If you allow it, Adsterra may store cookies on your device to show and
            measure the ad. If you say no thanks, no ad code runs, and the site works the same.{' '}
            <Link to="/cookies">More on the cookies page</Link>.
          </p>
          <div className="lp-ad-actions">
            <button type="button" className="lp-ad-btn" onClick={() => onChoose('yes')}>Allow ads</button>
            <button type="button" className="lp-ad-btn" onClick={() => onChoose('no')}>No thanks</button>
          </div>
        </div>
      </div>
    </aside>
  )
}

/** The place for the banner: exactly as big as the banner, so nothing around it moves when the banner arrives. */
export function ShowBox({ banner, phase, boxRef, onTurnOff }) {
  return (
    <aside className="lp-ad" aria-label="Advertisement" data-phase={phase}>
      <div className="lp-wrap">
        <div className="lp-ad-frame">
          <span className="lp-ad-tag">Advertisement</span>
          <div ref={boxRef} className="lp-ad-box" style={{ width: banner.width, height: banner.height }} />
        </div>
        <p className="lp-ad-note">
          You allowed ads. <button type="button" className="lp-ad-link" onClick={onTurnOff}>Turn them off</button>
        </p>
      </div>
    </aside>
  )
}

export default function AdBanner() {
  const { pathname } = useLocation()
  // What is known about this visitor, worked out once the page is on screen. Until then nothing is drawn.
  const [facts, setFacts] = useState(null)
  const [phase, setPhase] = useState('waiting')
  const box = useRef(null)
  const ran = useRef(false)

  useEffect(() => {
    const storage = deviceStorage()
    setFacts({
      choice: readChoice(storage, ADSTERRA_NETWORK),
      loadedHome: loadedAtHome(),
      inApp: inPlayApp(),
      signedIn: hasStoredSession(storage),
      optedOut: privacySignal(navigator),
      roomFor: window.innerWidth >= ADSTERRA_BANNER.width + 16,
    })
    // The box opened from "Cookie settings" in the footer is the other place where the choice can change
    const sync = e => {
      const d = e.detail
      if (d?.network === ADSTERRA_NETWORK && (d.choice === 'yes' || d.choice === 'no')) setFacts(f => f && { ...f, choice: d.choice })
    }
    window.addEventListener(CONSENT_CHANGED_EVENT, sync)
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, sync)
  }, [])

  const plan = facts ? slotPlan({ live: ADSTERRA_LIVE, pathname, ...facts }) : 'off'

  // Adsterra's script is asked for only after a yes, and only when its box is about to be seen.
  useEffect(() => {
    if (plan !== 'show' || !box.current) return undefined
    setPhase('waiting')
    let stop = null
    let look = null
    const start = () => {
      if (stop) return
      stop = loadBanner(box.current, ADSTERRA_BANNER, { onLoad: () => { ran.current = true }, onShown: () => setPhase('shown'), onFail: () => setPhase('failed') })
    }
    if (typeof IntersectionObserver === 'function') {
      look = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { look.disconnect(); start() } }, { rootMargin: '300px 0px' })
      look.observe(box.current)
    } else start()
    return () => {
      look?.disconnect()
      stop?.()
      // Adsterra's code cannot be taken back out of a page that has run it (the home page was left, or the yes was taken back): start the page again without it
      if (ran.current) window.location.reload()
    }
  }, [plan])

  const choose = ads => {
    const value = saveChoice(deviceStorage(), ads, new Date(), ADSTERRA_NETWORK)
    setFacts(f => f && { ...f, choice: value })
    window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: { network: ADSTERRA_NETWORK, choice: value } }))
  }

  if (plan === 'ask') return <AskBox onChoose={choose} />
  if (plan === 'show' && phase !== 'failed') return <ShowBox banner={ADSTERRA_BANNER} phase={phase} boxRef={box} onTurnOff={() => choose('no')} />
  return null
}
