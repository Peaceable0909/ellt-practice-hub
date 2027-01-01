import React from 'react'
import ReactDOM from 'react-dom/client'
import { flushSync } from 'react-dom'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { hasStoredSession, markTakeOver, shownForMs } from './lib/boot.js'
import { preloadFor } from './lib/pages.js'
import { watchInstall } from './lib/install.js'
import { registerServiceWorker } from './lib/serviceWorker.js'
import './index.css'

// The browser says "this can be installed" only once, and early: listen from the first moment, before anything is drawn (src/lib/install.js)
watchInstall()

const root = document.getElementById('root')

function start() {
  if (root.dataset.prerendered) {
    markTakeOver()
    // The home page has a start-up animation. If the ready-made copy is already on screen, the app's copy carries on from where it got to
    // instead of playing it again (src/components/landing/landing.css, ".ellt-resumed").
    const shown = root.dataset.prerendered === '/' ? shownForMs(root, performance, window) : null
    if (shown != null) {
      document.documentElement.style.setProperty('--ellt-resumed', `${shown}ms`)
      document.documentElement.classList.add('ellt-resumed')
    }
  }
  const app = ReactDOM.createRoot(root)
  // One swap, with nothing in between: the page that came in the HTML is replaced by the same page drawn by the app
  flushSync(() => {
    app.render(
      <React.StrictMode>
        {/* useTransitions off keeps the way pages have always changed: the new address shows its own page (or its short loading
            note) at once. Router 7's default holds the old page on screen until the next page's script has arrived. */}
        <BrowserRouter useTransitions={false}>
          <App />
        </BrowserRouter>
      </React.StrictMode>
    )
  })
  delete root.dataset.prerendered
  // Once the page is up: the worker that keeps the app's files for the next visit and for a lost connection (public/sw.js, docs/APP.md)
  registerServiceWorker({ enabled: import.meta.env.PROD })
}

if (root.dataset.prerendered) {
  // Load the page's script first, so the app can draw it straight away instead of showing a loading step over the ready-made page
  let signedIn = false
  try { signedIn = hasStoredSession(window.localStorage) } catch { /* storage is blocked: nobody is signed in here */ }
  preloadFor(window.location.pathname, signedIn).then(start, start)
} else {
  start()
}
