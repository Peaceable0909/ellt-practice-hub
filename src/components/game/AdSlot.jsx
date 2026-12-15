import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { sponsorConfig } from '../../lib/sponsor'

// One labelled sponsor link, shown only when a sponsor is set in the build variables (see src/lib/sponsor.js).
// It is used on the public Daily 5 page and after the Daily 5 in the app, and nowhere near practice or exam screens.
// A plain link: no ad-network script, no tracking pixel. The picture, if any, is the only thing loaded from the sponsor,
// and it is fetched without telling the sponsor which page you were on.

const SPONSOR = sponsorConfig(import.meta.env)

export const sponsorIsOn = !!SPONSOR

export default function AdSlot() {
  if (!SPONSOR) return null
  return (
    <aside aria-label="Sponsored" data-testid="sponsor-slot" style={{ marginTop: 18, padding: '12px 14px', borderRadius: 16, border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', background: 'var(--bg2)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>
          Sponsored{SPONSOR.name ? ` · ${SPONSOR.name}` : ''}
        </span>
        <Link to="/privacy#sponsors" style={{ fontSize: 11, fontWeight: 800, color: 'var(--textM)', textDecoration: 'underline' }}>Why am I seeing this?</Link>
      </div>
      <a href={SPONSOR.url} target="_blank" rel="sponsored noopener noreferrer"
        style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit', minHeight: 48 }}>
        {SPONSOR.image && (
          <img src={SPONSOR.image} alt="" width="56" height="56" loading="lazy" referrerPolicy="no-referrer" style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: 10, flexShrink: 0, background: 'var(--bg3)' }} />
        )}
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 900, color: 'var(--text)', lineHeight: 1.3 }}>{SPONSOR.title}</span>
          {SPONSOR.text && <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.45, marginTop: 2 }}>{SPONSOR.text}</span>}
        </span>
        <ExternalLink size={16} color="var(--textM)" aria-hidden="true" style={{ flexShrink: 0 }} />
      </a>
    </aside>
  )
}
