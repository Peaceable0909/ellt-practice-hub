import { Link } from 'react-router-dom'
import { footerColumns } from '../lib/trustData'
import './site-footer.css'

// The footer of every public page (the home page, the Daily 5, the privacy page and the information pages): three columns
// of links, then the line that says the site is independent. The links come from src/lib/trustData.js, so they cannot differ
// from page to page.

export default function SiteFooter({ loggedIn = false }) {
  return (
    <div className="sf">
      <nav aria-label="Footer" className="sf-cols">
        {footerColumns(loggedIn).map(col => (
          <div key={col.heading} className="sf-col">
            <h2 className="sf-h">{col.heading}</h2>
            <ul className="sf-list">
              {col.links.map(l => <li key={l.label}><Link to={l.to}>{l.label}</Link></li>)}
            </ul>
          </div>
        ))}
      </nav>
      <p className="sf-note">Independent study tool. Not affiliated with Oxford, Cambridge, IELTS, Duolingo or any exam board.</p>
    </div>
  )
}
