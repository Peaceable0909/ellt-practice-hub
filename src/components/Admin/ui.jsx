// Small building blocks for the Admin screens, on top of the ones the mentor screens already use (same look, same colours, light and dark).
import { createContext, useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Minus, RefreshCw, X } from 'lucide-react'
import { Avatar, Banner, Btn, Chip, Spinner, quietCard, sectionLabel } from '../Mentor/ui'
import { failureText } from '../../lib/adminApi'
import { ADMIN_SQL } from '../../lib/adminSql'
import { timeAgo } from '../../lib/adminInsights'

export * from '../Mentor/ui'

/** { level: 'owner' | 'viewer', service, mailer, source } for the signed-in admin (set by the shell). */
export const AdminCtx = createContext({ level: 'viewer', service: true, mailer: false })
export const useAdmin = () => useContext(AdminCtx)

export const pill = on => ({
  padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 800, fontFamily: 'Nunito, sans-serif', cursor: 'pointer',
  border: `2px solid ${on ? 'var(--blue)' : 'var(--border)'}`, background: on ? 'var(--blueBg)' : 'var(--bg2)', color: on ? 'var(--blueT)' : 'var(--textM)',
})

export const fmtDay = iso => {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}
export const fmtTime = iso => {
  const t = Date.parse(iso)
  return Number.isFinite(t) ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
}

/** "3 hours ago", with the exact date and time on hover. */
export function When({ at, never = 'Never' }) {
  if (!at) return <span>{never}</span>
  return <time dateTime={at} title={fmtTime(at)}>{timeAgo(at)}</time>
}

/** A number tile. With `to` it is a link to the screen that explains the number. */
export function Kpi({ value, label, sub, tone, to }) {
  const color = tone === 'bad' ? 'var(--coralT)' : tone === 'good' ? 'var(--greenT)' : 'var(--text)'
  const body = (
    <>
      <div style={{ fontSize: 26, fontWeight: 900, color, lineHeight: 1.15 }}>{value}</div>
      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.4px' }}>{label}</div>
      {sub && <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', marginTop: 3, lineHeight: 1.4 }}>{sub}</div>}
    </>
  )
  const st = { ...quietCard, padding: '12px 12px', textAlign: 'center', display: 'block', textDecoration: 'none', color: 'inherit' }
  return to ? <Link to={to} style={st}>{body}</Link> : <div style={st}>{body}</div>
}

/** Bars for the last days, oldest first. `field` is the number to draw; today (the last bar) is blue. */
export function DayBars({ days, field, title, color = 'var(--green)' }) {
  const max = Math.max(1, ...days.map(d => d[field]))
  const total = days.reduce((n, d) => n + d[field], 0)
  const first = days[0]?.day, last = days[days.length - 1]?.day
  return (
    <div style={{ ...quietCard, padding: '12px 12px 8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--text)' }}>{title}</div>
        <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>{total} in {days.length} days</div>
      </div>
      <div role="img" aria-label={`${title}, last ${days.length} days, oldest first: ${days.map(d => d[field]).join(', ')}`} style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 84 }}>
        {days.map((d, i) => (
          <div key={d.day} title={`${d.day}: ${d[field]}`} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-end', height: '100%' }}>
            <div style={{ width: '100%', height: `${(d[field] / max) * 100}%`, minHeight: d[field] ? 3 : 1, borderRadius: '3px 3px 0 0', background: i === days.length - 1 ? 'var(--blue)' : color, opacity: d[field] ? 1 : 0.25 }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700, color: 'var(--textM)', marginTop: 4 }} aria-hidden="true">
        <span>{first?.slice(5)}</span><span>{last?.slice(5)}</span>
      </div>
    </div>
  )
}

/** A horizontal meter with a label and a number. */
export function Meter({ label, value, max, text, color = 'var(--green)' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div title={label} style={{ width: 'clamp(104px, 36%, 190px)', flexShrink: 0, fontSize: 12.5, fontWeight: 800, color: 'var(--textD)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</div>
      <div style={{ flex: 1, height: 12, borderRadius: 7, background: 'var(--bg3)', overflow: 'hidden' }}>
        <div style={{ width: `${max ? Math.max(2, Math.min(100, (value / max) * 100)) : 0}%`, height: '100%', background: color, borderRadius: 7 }} />
      </div>
      <div style={{ minWidth: 70, textAlign: 'right', fontSize: 12.5, fontWeight: 900, color: 'var(--text)' }}>{text ?? value}</div>
    </div>
  )
}

export function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Pages" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 14 }}>
      <Btn small disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Btn>
      <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--textM)' }}>Page {page} of {pages}</span>
      <Btn small disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Btn>
    </nav>
  )
}

/** Wraps a screen's data: a spinner first, a clear message if it failed, and the screen itself when there is something to show. */
export function Loaded({ state, label = 'Loading', children }) {
  if (state.data) return typeof children === 'function' ? children(state.data) : children
  if (state.status === 'error') {
    return <Banner tone="coral" title="Could not load this" action={<Btn small onClick={state.reload}>Try again</Btn>}>{failureText(state.error)}</Banner>
  }
  return <Spinner label={label} />
}

/** A short list of facts: label on the left, value on the right. */
export function Facts({ items }) {
  return (
    <dl style={{ margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'minmax(110px, 38%) 1fr', rowGap: 0 }}>
      {items.filter(Boolean).map(([k, v], i, all) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt style={{ padding: '9px 0', fontSize: 12.5, fontWeight: 800, color: 'var(--textM)', borderBottom: i < all.length - 1 ? '1px solid var(--border)' : 'none' }}>{k}</dt>
          <dd style={{ margin: 0, padding: '9px 0', fontSize: 13.5, fontWeight: 700, color: 'var(--text)', overflowWrap: 'anywhere', borderBottom: i < all.length - 1 ? '1px solid var(--border)' : 'none' }}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The heading of one screen, with the refresh button that goes with its data. */
export function Head({ title, sub, state, right }) {
  const busy = state && (state.status === 'loading' || state.status === 'refreshing')
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
      <div style={{ flex: 1, minWidth: 180 }}>
        <h2 style={{ fontSize: 18, fontWeight: 900, color: 'var(--text)', margin: 0, lineHeight: 1.25 }}>{title}</h2>
        {sub && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.5 }}>{sub}</div>}
      </div>
      {right}
      {state && (
        <Btn small onClick={state.reload} disabled={busy} aria-label="Refresh">
          <RefreshCw size={14} className={state.status === 'refreshing' ? 'det-spin' : undefined} aria-hidden="true" /> Refresh
        </Btn>
      )}
    </div>
  )
}

/** A titled card. */
export function Card({ title, hint, children, style }) {
  return (
    <section style={{ ...quietCard, padding: '12px 14px', ...style }}>
      {title && <h3 style={{ ...sectionLabel, margin: '0 0 2px' }}>{title}</h3>}
      {hint && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5, marginBottom: 6 }}>{hint}</div>}
      {children}
    </section>
  )
}

/** A form field with its label above and an optional hint below. */
export function Field({ label, hint, htmlFor, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label htmlFor={htmlFor} style={{ display: 'block', fontSize: 12.5, fontWeight: 900, color: 'var(--text)', marginBottom: 5 }}>{label}</label>
      {children}
      {hint && <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', marginTop: 4, lineHeight: 1.5 }}>{hint}</div>}
    </div>
  )
}

const SETUP_STEPS = ['Press Copy.', 'Open your project in Supabase and choose SQL Editor.', 'Paste, then press Run. It is safe to run twice.', 'Come back and press Refresh.']

/** The one-time database setup: the steps, the text to copy, and a Copy button. It is safe to run twice, so it also adds what a later version needs. `sql` is the Admin tables unless another set is given (the league's). `steps` replaces the four usual steps (the security check has its own). */
export function SqlSetup({ title, intro, sql = ADMIN_SQL, steps = SETUP_STEPS }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(sql); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { setCopied(false) }
  }
  return (
    <Card title={title}>
      {intro && <p style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.55, margin: '2px 0 6px' }}>{intro}</p>}
      <ol style={{ margin: '4px 0 10px', paddingLeft: 20, fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.7 }}>
        {steps.map(step => <li key={step}>{step}</li>)}
      </ol>
      <pre style={{ margin: 0, padding: 12, borderRadius: 12, background: 'var(--bg3)', color: 'var(--text)', fontSize: 12, lineHeight: 1.55, overflowX: 'auto', whiteSpace: 'pre', tabSize: 2, maxHeight: 320 }}><code>{sql}</code></pre>
      <div style={{ marginTop: 10 }}><Btn small tone="blue" onClick={copy}><Copy size={14} aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}</Btn></div>
    </Card>
  )
}

const STATUS = {
  good: { Icon: Check, color: 'var(--greenT)', bg: 'var(--greenBg)', line: 'var(--green)', word: 'OK' },
  warn: { Icon: Minus, color: 'var(--amberT)', bg: 'var(--amberBg)', line: 'var(--amber)', word: 'Not set' },
  bad:  { Icon: X, color: 'var(--coralT)', bg: 'var(--coralBg)', line: 'var(--coral)', word: 'Problem' },
}
/** One line of the System screen: a mark, the name of the thing, one word for its state, and what to do about it. */
export function StatusRow({ tone = 'good', label, detail, word, last }) {
  const st = STATUS[tone] || STATUS.good
  const Icon = st.Icon
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 0', borderBottom: last ? 'none' : '1px solid var(--border)' }}>
      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: st.bg, border: `2px solid ${st.line}`, marginTop: 1 }}>
        <Icon size={13} color={st.color} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--text)' }}>{label}</span>
          <span style={{ fontSize: 11, fontWeight: 900, color: st.color, textTransform: 'uppercase', letterSpacing: '.4px' }}>{word || st.word}</span>
        </div>
        {detail && <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.55, marginTop: 2 }}>{detail}</div>}
      </div>
    </div>
  )
}

/** The small marks beside a person: only what is worth noticing. */
export function PersonChips({ p }) {
  return (
    <>
      {p.staff && <Chip tone="purple">Staff</Chip>}
      {p.blocked && <Chip tone="coral">Blocked</Chip>}
      {!p.confirmed && <Chip tone="amber">Not confirmed</Chip>}
      {p.course === 'paid' && <Chip tone="green">Full course</Chip>}
      {p.course === 'gift' && <Chip tone="teal">Gifted course</Chip>}
      {p.emailOff && <Chip>Emails off</Chip>}
    </>
  )
}

/** One person in a list: picture, name, address, and a link to their page. `children` goes on the right. */
export function PersonRow({ p, children }) {
  return (
    <Link to={`/admin/users/${p.id}`} style={{ ...quietCard, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', textDecoration: 'none', color: 'inherit' }}>
      <Avatar name={p.name} size={36} />
      <div style={{ flex: '1 1 190px', minWidth: 0 }}>
        <div style={{ fontWeight: 900, fontSize: 14, color: 'var(--text)', overflowWrap: 'anywhere', lineHeight: 1.3 }}>{p.name}</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', overflowWrap: 'anywhere' }}>{p.email}</div>
      </div>
      {children}
    </Link>
  )
}

/** What an admin did, in words. */
export const LOG_WORDS = {
  block: 'Blocked an account', unblock: 'Unblocked an account', confirm: 'Confirmed an email address by hand', gift: 'Gave the full course',
  revoke: 'Took back a gifted course', note: 'Added a private note', delete: 'Deleted an account', email: 'Sent an email',
  schedule: 'Wrote an email to send later', unschedule: 'Cancelled an email that was waiting',
  league_reset_name: 'Reset a weekly league name', league_remove: 'Removed someone from the weekly league',
  league_restore: 'Let someone back into the weekly league', league_dismiss: 'Closed the reports about a league name',
  chat_dismiss: 'Closed a chat report', chat_off: 'Turned chat off for a student', chat_on: 'Gave chat back to a student',
}
export const logWords = kind => LOG_WORDS[kind] || 'Did something'

