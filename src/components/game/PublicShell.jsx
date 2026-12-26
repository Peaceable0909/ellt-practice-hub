import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import SiteFooter from '../SiteFooter'
import { pageFor } from '../../lib/seo'
import { consumeTakeOver } from '../../lib/boot'
import './public-shell.css'

// The frame around the pages anyone can open without signing in (the public Daily 5, the privacy page and the information
// pages in components/trust): the logo, a theme switch, a way into the app, and the footer with the links people look for.

/**
 * "Home / About": where this page sits, for people and for search engines (the structured data in src/lib/seo.js says the same).
 * The home page and addresses that are not public pages have none. `trail` says it outright, for a page that is not in the list of
 * public pages (an article of the library): the places above it, then the page itself: [{ label, to }, { label }].
 */
function Breadcrumb({ pathname, trail }) {
  let steps = trail
  if (!steps) {
    const page = pageFor(pathname)
    if (!page || page.path === '/') return null
    steps = [{ label: page.label }]
  }
  return (
    <nav aria-label="Breadcrumb" style={{ marginBottom: 12 }}>
      <ol style={{ listStyle: 'none', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: 0, padding: 0, fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>
        <li><Link to="/" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Home</Link></li>
        {steps.map((step, i) => [
          <li key={`${i}-sep`} aria-hidden="true">/</li>,
          step.to
            ? <li key={i}><Link to={step.to} style={{ color: 'var(--blueT)', fontWeight: 800 }}>{step.label}</Link></li>
            : <li key={i} aria-current="page">{step.label}</li>,
        ])}
      </ol>
    </nav>
  )
}

// `width` is the width of the page's text column. From 1000px up the header and the footer use the width of the whole site, and a page that
// lays out columns of its own (the study guides) says `wide`, so that its main part can too (src/components/game/public-shell.css).
export default function PublicShell({ children, loggedIn = false, dark, setDark, width = 560, trail, wide = false }) {
  const { hash, pathname } = useLocation()

  // A link such as /privacy#sponsors scrolls to its heading; any other visit starts at the top. The page counts too:
  // the information pages share this frame, so moving from one to the next has to start at the top again. The exception is the app
  // taking over from the ready-made copy of this page, which the reader may already be part-way down.
  useEffect(() => {
    const id = hash ? decodeURIComponent(hash.slice(1)) : ''
    const target = id ? document.getElementById(id) : null
    if (target) target.scrollIntoView(); else if (!consumeTakeOver()) window.scrollTo(0, 0)
  }, [hash, pathname])

  const pill = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 40, padding: '0 14px', borderRadius: 12, fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 13, textDecoration: 'none', cursor: 'pointer',
    border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg2)', color: 'var(--text)' }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)' }}>
      {/* There is no bottom bar on these pages, so the space the app keeps for it is not needed */}
      <style>{'body { padding-bottom: 0 !important; }'}</style>
      <header style={{ background: 'var(--bg2)', borderBottom: '1.5px solid var(--border)' }}>
        <div className="ps-bar" style={{ '--ps-w': `${width}px` }}>
          <Link to="/" aria-label="ELLTPulse home" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none', flex: 1, minWidth: 0 }}>
            <img src="/brand/mascot.webp" alt="" width="45" height="36" style={{ display: 'block', width: 45, height: 36 }} />
            <span style={{ fontWeight: 900, fontSize: 17, color: 'var(--text)', letterSpacing: '-0.3px' }}>ELLT<span style={{ color: 'var(--green)' }}>P</span>ulse</span>
          </Link>
          {setDark && (
            <button type="button" onClick={() => setDark(d => !d)} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} style={{ ...pill, width: 40, padding: 0 }}>
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          )}
          <Link to="/today" style={pill}>{loggedIn ? 'Open the app' : 'Log in'}</Link>
        </div>
      </header>

      <main className={wide ? 'ps-main ps-wide' : 'ps-main'} style={{ '--ps-w': `${width}px` }}><Breadcrumb pathname={pathname} trail={trail} />{children}</main>

      <footer className="ps-foot" style={{ '--ps-w': `${width}px` }}>
        <SiteFooter loggedIn={loggedIn} />
      </footer>
    </div>
  )
}
