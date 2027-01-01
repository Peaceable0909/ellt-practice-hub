import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { footerColumns } from '../lib/trustData'
import { CONSENT_EVENT } from '../lib/adsense'
import { ANY_ADS_LIVE } from '../lib/adsterra'
import './site-footer.css'

// The footer of every public page (the home page, the Daily 5, the privacy page, the information pages and the study guides): four columns
// of links, then the line that says the site is independent. The links come from src/lib/trustData.js, so they cannot differ
// from page to page.
//
// When the owner has switched ads on (Google: src/lib/adsense.js, Adsterra: src/lib/adsterra.js), the footer also holds the "Cookie settings"
// button and the place where the choice about ads lives. Until then neither exists, and nothing about ads is downloaded.
const AdChoice = lazy(() => import('./AdChoice'))

export default function SiteFooter({ loggedIn = false }) {
  return (
    <div className="sf">
      <nav aria-label="Footer" className="sf-cols">
        {footerColumns(loggedIn).map(col => (
          <div key={col.heading} className={col.wide ? 'sf-col sf-col--wide' : 'sf-col'}>
            <h2 className="sf-h">{col.heading}</h2>
            <ul className="sf-list">
              {col.links.map(l => <li key={l.label}><Link to={l.to}>{l.label}</Link></li>)}
              {ANY_ADS_LIVE && col.heading === 'Legal' && (
                <li><button type="button" className="sf-btn" onClick={() => window.dispatchEvent(new Event(CONSENT_EVENT))}>Cookie settings</button></li>
              )}
            </ul>
          </div>
        ))}
      </nav>
      <p className="sf-note">Independent study tool. Not affiliated with Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL or any exam board.</p>
      {ANY_ADS_LIVE && <Suspense fallback={null}><AdChoice /></Suspense>}
    </div>
  )
}
