import React from 'react'
import ReactDOM from 'react-dom/client'
import { flushSync } from 'react-dom'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { hasStoredSession, markTakeOver } from './lib/boot.js'
import { preloadFor } from './lib/pages.js'
import './index.css'

const root = document.getElementById('root')

function start() {
  if (root.dataset.prerendered) markTakeOver()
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
}

if (root.dataset.prerendered) {
  // Load the page's script first, so the app can draw it straight away instead of showing a loading step over the ready-made page
  let signedIn = false
  try { signedIn = hasStoredSession(window.localStorage) } catch { /* storage is blocked: nobody is signed in here */ }
  preloadFor(window.location.pathname, signedIn).then(start, start)
} else {
  start()
}
