import { Link } from 'react-router-dom'
import PublicShell from '../game/PublicShell'
import { contactAddress } from '../../lib/contact'
import { quietCard } from '../PlanBits'

// The building blocks of the information pages (About, Terms, Cookies and the rest), so that they read and look like
// the privacy page: the same type sizes, the same quiet card for "the short version", the same way of saying how to reach us.

/** The address people can write to, from the build variable VITE_CONTACT_EMAIL. Empty until the owner sets it. */
export const CONTACT = contactAddress(import.meta.env.VITE_CONTACT_EMAIL)

export const h2 = { fontSize: 19, fontWeight: 900, color: 'var(--text)', margin: '28px 0 8px', scrollMarginTop: 16 }
export const p = { fontSize: 15, fontWeight: 500, lineHeight: 1.7, color: 'var(--text)', margin: '0 0 10px' }
export const ul = { margin: '0 0 10px', paddingLeft: 22, fontSize: 15, fontWeight: 500, lineHeight: 1.7, color: 'var(--text)' }
export const linkStyle = { color: 'var(--blueT)', fontWeight: 800 }

/**
 * The frame of an information page: title, an optional "last updated" line and the shared header and footer.
 * The title and description search engines show are in src/lib/seo.js, not here.
 */
export function Page({ title, updated, lead, children, loggedIn, dark, setDark, width = 680 }) {
  return (
    <PublicShell loggedIn={loggedIn} dark={dark} setDark={setDark} width={width}>
      <h1 style={{ fontSize: 28, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2, marginBottom: 6 }}>{title}</h1>
      {updated && <p style={{ ...p, color: 'var(--textM)', fontWeight: 700 }}>Last updated {updated}</p>}
      {lead && <p style={{ ...p, fontSize: 17, lineHeight: 1.6, color: 'var(--textM)', fontWeight: 600 }}>{lead}</p>}
      {children}
    </PublicShell>
  )
}

export const H2 = ({ id, children }) => <h2 id={id} style={h2}>{children}</h2>
export const P = ({ children, last = false }) => <p style={last ? { ...p, marginBottom: 0 } : p}>{children}</p>
export const UL = ({ children, last = false }) => <ul style={last ? { ...ul, marginBottom: 0 } : ul}>{children}</ul>

/** A link inside the text: `to` for a page of this site, `href` for anything else (another website opens in a new tab, without telling it which page you came from). */
export function A({ to, href, children }) {
  if (to) return <Link to={to} style={linkStyle}>{children}</Link>
  const outside = /^https?:\/\//i.test(href || '')
  return <a href={href} style={linkStyle} {...(outside ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>
}

/** "The short version": the few things most people need, in a quiet card at the top. */
export function Short({ items, title = 'The short version' }) {
  return (
    <div style={{ ...quietCard, padding: '14px 16px', margin: '14px 0 4px' }}>
      <div style={{ fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--textM)', marginBottom: 6 }}>{title}</div>
      <ul style={{ ...ul, marginBottom: 0 }}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  )
}

/** How to reach us: the address when the owner has set one, an honest line until then. */
export function WriteToUs({ what = 'write to' }) {
  return CONTACT
    ? <>{what} <a href={`mailto:${CONTACT}`} style={linkStyle}>{CONTACT}</a></>
    : <>use the <Link to="/contact" style={linkStyle}>contact page</Link></>
}
