// The live feed: people joining, signing in and practising, newest first, with "Older" to go back in time.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LogIn, PenLine, RefreshCw, UserPlus } from 'lucide-react'
import { callAdmin, failureText } from '../../lib/adminApi'
import { Banner, Btn, Chip, Empty, Head, Spinner, When, pill, quietCard } from './ui'

const KIND = {
  signup: { Icon: UserPlus, tone: 'green' },
  signin: { Icon: LogIn, tone: 'blue' },
  practice: { Icon: PenLine, tone: 'purple' },
}

const dayWords = iso => {
  const d = new Date(iso)
  const today = new Date()
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function Activity() {
  const [events, setEvents] = useState([])
  const [next, setNext] = useState(null)
  const [status, setStatus] = useState('loading')       // loading | ready | error
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [staff, setStaff] = useState(false)
  const [updated, setUpdated] = useState(null)

  const load = useCallback(async before => {
    if (before) setMore(true); else setStatus(s => (s === 'ready' ? 'refreshing' : 'loading'))
    const res = await callAdmin('activity', { includeStaff: staff, ...(before ? { before } : {}) })
    setMore(false)
    if (!res.ok) { setError(failureText(res)); setStatus(events.length ? 'ready' : 'error'); return }
    setError('')
    setEvents(old => {
      if (!before) return res.events
      const seen = new Set(old.map(ev => `${ev.type}|${ev.userId}|${ev.at}`))
      return [...old, ...res.events.filter(ev => !seen.has(`${ev.type}|${ev.userId}|${ev.at}`))]
    })
    setNext(res.next)
    if (!before) setUpdated(new Date())
    setStatus('ready')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff])
  useEffect(() => { load(null) }, [load])

  let lastDay = ''
  return (
    <>
      <Head title="Activity" sub={updated ? `Updated ${updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. People joining, signing in and practising, newest first.` : 'People joining, signing in and practising, newest first.'}
        right={<button type="button" aria-pressed={staff} onClick={() => setStaff(v => !v)} style={pill(staff)}>{staff ? 'Showing staff too' : 'Staff left out'}</button>}
        state={{ reload: () => load(null), status: status === 'refreshing' ? 'refreshing' : status }} />

      {error && <Banner tone="coral" title="Could not load the feed" action={<Btn small onClick={() => load(null)}>Try again</Btn>}>{error}</Banner>}
      {status === 'loading' && <Spinner label="Loading the feed" />}
      {status !== 'loading' && !error && events.length === 0 && <Empty title="Nothing has happened yet">When someone joins or practises, it shows here.</Empty>}

      {events.length > 0 && (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, ...quietCard, paddingTop: 4, paddingBottom: 4, opacity: status === 'refreshing' ? 0.6 : 1 }}>
          {events.map((ev, i) => {
            const day = dayWords(ev.at)
            const head = day !== lastDay
            lastDay = day
            const { Icon, tone } = KIND[ev.type] || KIND.practice
            return (
              <li key={`${ev.type}|${ev.userId}|${ev.at}|${i}`}>
                {head && <div style={{ fontSize: 11.5, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.5px', padding: '12px 0 4px' }}>{day}</div>}
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderTop: head ? 'none' : '1px solid var(--border)' }}>
                  <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: 9, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: `var(--${tone}Bg)`, border: `2px solid var(--${tone})` }}>
                    <Icon size={14} color={`var(--${tone}T)`} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
                    <Link to={`/admin/users/${ev.userId}`} style={{ fontWeight: 900, color: 'var(--text)', textDecoration: 'none' }}>{ev.name}</Link>{' '}
                    {ev.type === 'signup' && <>joined{ev.provider && ev.provider !== 'email' ? ` with ${ev.provider}` : ''} {!ev.confirmed && <Chip tone="amber">Not confirmed</Chip>}</>}
                    {ev.type === 'signin' && 'signed in'}
                    {ev.type === 'practice' && <>did {ev.what}{ev.title ? `: ${ev.title}` : ''} {ev.score && <Chip tone="blue">{ev.score}</Chip>}</>}
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', whiteSpace: 'nowrap' }}><When at={ev.at} /></span>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {next && (
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <Btn onClick={() => load(next)} disabled={more}>{more ? <><RefreshCw size={14} className="det-spin" aria-hidden="true" /> Loading</> : 'Show older'}</Btn>
        </div>
      )}
    </>
  )
}
