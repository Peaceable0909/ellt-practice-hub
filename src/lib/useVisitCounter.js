// Browser side of the visit counter (docs/VISITS.md): when a page opens, tell the server which kind of page it was, in a few plain words.
// Nothing is stored in the browser (no cookie, no storage), nothing identifies the person, and nothing here can show an error.
// The rules for what is sent are in src/lib/visitRules.js.
import { useEffect, useRef } from 'react'
import { postVisit, visitAllowed, visitBody } from './visitRules'
import { isStandalone } from './install'
import { inPlayApp } from './playApp'

/** A short wait before counting, so a page that sends the visitor straight on (the home address, for someone signed in) is counted once, as the page they land on. */
export const VISIT_WAIT_MS = 400

/**
 * Counts a visit when the address changes. `ready` is false until the app knows whether someone is signed in (so the first count is
 * right about that), and `signedIn` says which. The first count after the page loads is the visit itself ("entry"); later ones are pages
 * opened inside it.
 */
export default function useVisitCounter(pathname, ready, signedIn) {
  const entry = useRef(true)
  const who = useRef(false)
  who.current = !!signedIn
  useEffect(() => {
    if (!ready || typeof window === 'undefined' || !visitAllowed(window.navigator, window)) return undefined
    const timer = setTimeout(() => {
      const body = visitBody({
        pathname, search: window.location.search, referrer: entry.current ? document.referrer : '', entry: entry.current,
        width: window.innerWidth, signedIn: who.current, installed: isStandalone(window, window.navigator) || inPlayApp(), ownHost: window.location.hostname.toLowerCase(),
      })
      entry.current = false
      if (body) postVisit(body)
    }, VISIT_WAIT_MS)
    return () => clearTimeout(timer)
  }, [pathname, ready])
}
