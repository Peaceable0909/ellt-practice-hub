// Small building blocks shared by the mentor screens. Same look as the rest of the app:
// inline styles on the CSS variables in index.css, so light and dark mode both work.
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { quietCard, sectionLabel } from '../PlanBits'
import Buddy from '../Avatar'
import { readAvatar } from '../../lib/avatar'

export { quietCard, sectionLabel }

const TONES = {
  green:  ['var(--green)',  'var(--greenBg)',  'var(--greenT)'],
  blue:   ['var(--blue)',   'var(--blueBg)',   'var(--blueT)'],
  amber:  ['var(--amber)',  'var(--amberBg)',  'var(--amberT)'],
  coral:  ['var(--coral)',  'var(--coralBg)',  'var(--coralT)'],
  purple: ['var(--purple)', 'var(--purpleBg)', 'var(--purpleT)'],
  teal:   ['var(--teal)',   'var(--tealBg)',   'var(--tealT)'],
  gray:   ['var(--border)', 'var(--bg3)',      'var(--textM)'],
}
export const toneVars = tone => TONES[tone] || TONES.gray

export function Chip({ tone = 'gray', children, title, style }) {
  const [line, bg, text] = toneVars(tone)
  return (
    <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 9px', borderRadius: 99, border: `1.5px solid ${line}`, background: bg, color: text, fontSize: 11, fontWeight: 800, lineHeight: 1.3, whiteSpace: 'nowrap', ...style }}>
      {children}
    </span>
  )
}

/** Flag colour: needs attention by severity, celebrations green, context purple. */
export function flagTone(f) {
  if (f.kind === 'celebrate') return 'green'
  if (f.kind === 'info') return f.severity === 'high' ? 'amber' : 'purple'
  return f.severity === 'high' ? 'coral' : f.severity === 'medium' ? 'amber' : 'blue'
}
export const FlagChip = ({ flag }) => <Chip tone={flagTone(flag)} title={flag.reason}>{flag.title}</Chip>

const AVATAR_TONES = ['green', 'blue', 'purple', 'amber', 'coral', 'teal']
// A student's picture: the buddy they chose, or their initials until they choose one. `avatar` is re-read here, so even a
// damaged value from the server can only ever show known parts.
export function Avatar({ name = '?', size = 38, avatar = null }) {
  const buddy = readAvatar(avatar)
  if (buddy) return <Buddy avatar={buddy} size={size} style={{ flexShrink: 0, border: '2px solid var(--borderB)' }} />
  const initials = String(name).trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
  const hash = [...String(name)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  const [line, bg, text] = toneVars(AVATAR_TONES[hash % AVATAR_TONES.length])
  return (
    <div aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${line}`, background: bg, color: text, fontWeight: 900, fontSize: Math.round(size * 0.38) }}>
      {initials}
    </div>
  )
}

const BTN = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 40, padding: '9px 15px',
  borderRadius: 12, fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: 13, cursor: 'pointer', textDecoration: 'none',
  border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', background: 'var(--bg)', color: 'var(--text)',
}
const BTN_TONES = {
  outline: {},
  green: { background: 'var(--green)', borderColor: 'var(--green)', borderBottomColor: 'var(--greenD)', color: '#fff' },
  blue:  { background: 'var(--blue)', borderColor: 'var(--blue)', borderBottomColor: 'var(--blueD)', color: '#fff' },
  quiet: { background: 'transparent', borderColor: 'transparent', borderBottomColor: 'transparent', color: 'var(--textM)' },
}
/** A button, or a link when `href` is given. */
export function Btn({ tone = 'outline', small, href, children, disabled, style, ...rest }) {
  const st = { ...BTN, ...BTN_TONES[tone], ...(small ? { minHeight: 34, padding: '6px 11px', fontSize: 12 } : null), ...(disabled ? { opacity: 0.45, cursor: 'not-allowed' } : null), ...style }
  if (href) return <a href={disabled ? undefined : href} style={st} {...rest}>{children}</a>
  return <button type="button" disabled={disabled} style={st} {...rest}>{children}</button>
}

/** An in-app link that looks like a button. */
export function LinkBtn({ to, tone = 'outline', small, children, style, ...rest }) {
  const st = { ...BTN, ...BTN_TONES[tone], ...(small ? { minHeight: 34, padding: '6px 11px', fontSize: 12 } : null), ...style }
  return <Link to={to} style={st} {...rest}>{children}</Link>
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 48, color: 'var(--textM)', fontWeight: 700, fontSize: 14 }}>
      <RefreshCw size={18} className="det-spin" aria-hidden="true" /> {label}...
    </div>
  )
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div style={{ ...quietCard, padding: '26px 18px', textAlign: 'center' }}>
      {Icon && <Icon size={28} color="var(--textM)" style={{ marginBottom: 8 }} aria-hidden="true" />}
      <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--text)' }}>{title}</div>
      {children && <div style={{ fontSize: 13, color: 'var(--textM)', fontWeight: 600, lineHeight: 1.55, marginTop: 4 }}>{children}</div>}
    </div>
  )
}

export function Section({ title, count, hint, children }) {
  return (
    <section style={{ marginBottom: 22 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
        <h2 style={{ ...sectionLabel, margin: 0 }}>{title}</h2>
        {count != null && <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)' }}>{count}</span>}
      </div>
      {hint && <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, marginBottom: 10, lineHeight: 1.5 }}>{hint}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: hint ? 0 : 8 }}>{children}</div>
    </section>
  )
}

export function Banner({ tone = 'amber', title, children, action }) {
  const [line, bg, text] = toneVars(tone)
  return (
    <div role={tone === 'coral' ? 'alert' : 'note'} style={{ border: `2px solid ${line}`, background: bg, borderRadius: 16, padding: '12px 14px', marginBottom: 14, display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--text)' }}>{title}</div>
        {children && <div style={{ fontSize: 12, fontWeight: 600, color: text, lineHeight: 1.55, marginTop: 3 }}>{children}</div>}
      </div>
      {action}
    </div>
  )
}

/** "Today", "Yesterday", "5 days ago", "Never". */
export function lastSeen(d) {
  if (d == null) return 'Never'
  if (d === 0) return 'Today'
  if (d === 1) return 'Yesterday'
  return `${d} days ago`
}

export const fieldStyle = {
  width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 12, fontSize: 14, fontWeight: 600,
  fontFamily: 'Nunito, sans-serif', border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)',
  background: 'var(--bg)', color: 'var(--text)',
}

/** Saves text as a file. The byte-order mark makes Excel read names with accents correctly. */
export function downloadText(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
