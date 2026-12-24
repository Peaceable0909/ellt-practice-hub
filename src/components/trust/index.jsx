import About from './About'
import Accessibility from './Accessibility'
import AiUse from './AiUse'
import Contact from './Contact'
import Cookies from './Cookies'
import DeleteAccount from './DeleteAccount'
import Disclaimer from './Disclaimer'
import Help from './Help'
import Terms from './Terms'
import WhatsNew from './WhatsNew'

// The information pages (see docs/TRUST.md). They load as one piece, on first visit, so they add nothing to the app itself.
// The paths are listed in TRUST_PAGES in src/lib/trust.js, and a test keeps that list and this one equal.
const PAGES = {
  '/about': About,
  '/whats-new': WhatsNew,
  '/help': Help,
  '/contact': Contact,
  '/delete-account': DeleteAccount,
  '/terms': Terms,
  '/cookies': Cookies,
  '/ai': AiUse,
  '/disclaimer': Disclaimer,
  '/accessibility': Accessibility,
}

export default function TrustPage({ path, ...props }) {
  const Page = PAGES[path]
  return Page ? <Page {...props} /> : null
}
