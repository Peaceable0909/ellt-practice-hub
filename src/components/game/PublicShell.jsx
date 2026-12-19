import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import SiteFooter from '../SiteFooter'

// The frame around the pages anyone can open without signing in (the public Daily 5, the privacy page and the information
// pages in components/trust): the logo, a theme switch, a way into the app, and the footer with the links people look for.

/** Sets the browser tab title (and the page description) while a public page is open, then puts the old ones back. */
export function usePageMeta(title, description) {
  useEffect(() => {
    const before = document.title
    const meta = document.querySelector('meta[name="description"]')
    const beforeDescription = meta?.getAttribute('content')
    document.title = title
    if (meta && description) meta.setAttribute('content', description)
    return () => {
      document.title = before
      if (meta && beforeDescription != null) meta.setAttribute('content', beforeDescription)
    }
  }, [title, description])
}

export default function PublicShell({ children, loggedIn = false, dark, setDark, width = 560 }) {
  const { hash, pathname } = useLocation()

  // A link such as /privacy#sponsors scrolls to its heading; any other visit starts at the top. The page counts too:
  // the information pages share this frame, so moving from one to the next has to start at the top again.
  useEffect(() => {
    const id = hash ? decodeURIComponent(hash.slice(1)) : ''
    const target = id ? document.getElementById(id) : null
    if (target) target.scrollIntoView(); else window.scrollTo(0, 0)
  }, [hash, pathname])

  const pill = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 40, padding: '0 14px', borderRadius: 12, fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 13, textDecoration: 'none', cursor: 'pointer',
    border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg2)', color: 'var(--text)' }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)' }}>
      {/* There is no bottom bar on these pages, so the space the app keeps for it is not needed */}
      <style>{'body { padding-bottom: 0 !important; }'}</style>
      <header style={{ background: 'var(--bg2)', borderBottom: '1.5px solid var(--border)' }}>
        <div style={{ maxWidth: width, margin: '0 auto', padding: '0 16px', height: 62, display: 'flex', alignItems: 'center', gap: 8 }}>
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

      <main style={{ maxWidth: width, margin: '0 auto', padding: '22px 16px 28px' }}>{children}</main>

      <footer style={{ maxWidth: width, margin: '0 auto', padding: '8px 16px 40px' }}>
        <SiteFooter loggedIn={loggedIn} />
      </footer>
    </div>
  )
}
