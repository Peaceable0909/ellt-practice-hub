// One student, coach style: what to do next, what they see from you, how each skill is moving,
// what they did lately, and a printable progress report.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, FileText, Flame, MessageSquare, Minus, Printer, TrendingDown, TrendingUp } from 'lucide-react'
import { callMentor, tzMinutes } from '../../lib/mentorApi'
import { SKILLS, dayKey, daysBetween, suggestionsFor } from '../../lib/mentorInsights'
import { SKILL_META, typeById } from '../../lib/det/types'
import { formatPrice } from '../../lib/learn/access'
import { useMentor } from './context'
import { Avatar, Banner, Btn, Chip, Empty, FlagChip, LinkBtn, Spinner, fieldStyle, lastSeen, quietCard, sectionLabel } from './ui'

const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const pctOf = h => (Number(h.band) > 0 ? (Number(h.band) / 9) * 100 : Number(h.total) > 0 ? (Number(h.score) / Number(h.total)) * 100 : null)
const resultText = h => (Number(h.band) > 0 ? `Band ${h.band}` : Number(h.total) > 0 ? `${h.score}/${h.total}` : '')
const fmtDate = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Loads one student's detail. Returns [state, reload]. */
export function useStudentDetail(id) {
  const [state, setState] = useState({ status: 'loading' })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    setState({ status: 'loading' })
    callMentor('student', { userId: id }).then(res => {
      if (!live) return
      setState(res.ok ? { status: 'ready', data: res } : { status: res.status === 404 ? 'missing' : 'error', error: res })
    })
    return () => { live = false }
  }, [id, tick])
  return [state, () => setTick(t => t + 1)]
}

// Each skill's results over time, oldest first, as comparable 0-100 numbers.
function seriesBySkill(history = []) {
  const out = Object.fromEntries(SKILLS.map(k => [k, []]))
  for (const h of [...history].reverse()) {
    if (h.kind !== 'ellt' || !out[h.skill]) continue
    const p = pctOf(h)
    if (p != null) out[h.skill].push(Math.round(p))
  }
  return out
}

function Sparkline({ values, color, label }) {
  if (values.length < 2) return null
  const w = 110, h = 30, pad = 3
  const min = Math.min(...values), span = Math.max(...values) - min || 1
  const pts = values.map((v, i) => `${(pad + (i * (w - 2 * pad)) / (values.length - 1)).toFixed(1)},${(h - pad - ((v - min) / span) * (h - 2 * pad)).toFixed(1)}`).join(' ')
  return (
    <svg width={w} height={h} role="img" aria-label={label} style={{ display: 'block' }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Tile({ label, value, sub }) {
  return (
    <div style={{ ...quietCard, padding: '11px 12px', minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.4px' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--text)', lineHeight: 1.25, marginTop: 2 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', marginTop: 1 }}>{sub}</div>}
    </div>
  )
}

function planTile(s) {
  const p = s.plan
  if (!p) return { value: 'No plan', sub: 'Has not set one up' }
  if (p.state === 'active') return { value: `Day ${p.dayNum} of ${p.totalDays}`, sub: `${plural(p.daysTouched, 'day')} with practice` }
  if (p.state === 'upcoming') return { value: 'Starts soon', sub: `${plural(-p.dayNum + 1, 'day')} to go` }
  return { value: 'Finished', sub: `${plural(p.daysTouched, 'day')} with practice` }
}
function examTile(s) {
  const e = s.exam
  if (!e) return { value: 'Not set', sub: 'Worth asking' }
  const when = new Date(`${e.date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  const sub = [e.type, when, e.target && `aim ${e.target}`].filter(Boolean).join(' · ')
  if (e.daysLeft < 0) return { value: 'Date passed', sub }
  return { value: e.daysLeft === 0 ? 'Today' : `In ${plural(e.daysLeft, 'day')}`, sub }
}

function trendLine(st) {
  if (st.n === 0) return { text: 'Not tried yet', tone: 'gray', Icon: Minus }
  if (st.trend == null) return { text: 'Trend shows after 6 attempts', tone: 'gray', Icon: Minus }
  if (st.trend >= 5) return { text: `Up ${st.trend} points`, tone: 'green', Icon: TrendingUp }
  if (st.trend <= -5) return { text: `Down ${-st.trend} points`, tone: 'coral', Icon: TrendingDown }
  return { text: 'Steady', tone: 'blue', Icon: Minus }
}

function SkillCard({ skill, st, series, tag }) {
  const meta = SKILL_META[skill]
  const average = st.avgBand != null ? `Band ${st.avgBand}` : st.avgPct != null ? `${st.avgPct}%` : '–'
  const t = trendLine(st)
  return (
    <div style={{ ...quietCard, padding: 14, borderTop: `4px solid ${meta.color}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{meta.label}</div>
        {tag && <Chip tone={tag === 'Strongest' ? 'green' : 'amber'}>{tag}</Chip>}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, margin: '8px 0 4px' }}>
        <div>
          <div style={{ fontSize: 24, fontWeight: 900, color: meta.text, lineHeight: 1.1 }}>{average}</div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--textM)' }}>average · {plural(st.n, 'attempt')}</div>
        </div>
        <Sparkline values={series.slice(-12)} color={meta.color} label={`${meta.label} results over time, oldest to newest: ${series.slice(-12).join(', ')} percent`} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 800, color: t.tone === 'gray' ? 'var(--textM)' : `var(--${t.tone}T)` }}>
        <t.Icon size={14} aria-hidden="true" /> {t.text}
      </div>
      {st.last && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', marginTop: 3 }}>Latest: {st.last.band ? `Band ${st.last.band}` : `${st.last.pct}%`} on {fmtDate(st.last.at)}</div>}
    </div>
  )
}

function NoteEditor({ student, current, canNote, onSaved, earlier }) {
  const [focus, setFocus] = useState(current?.focus || '')
  const [note, setNote] = useState(current?.note || '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const same = focus.trim() === (current?.focus || '') && note.trim() === (current?.note || '')

  // A note pinned from the message window changes `current` behind our back: show it. Our own saves are skipped.
  const ownAt = useRef(current?.at ?? null)
  useEffect(() => {
    if ((current?.at ?? null) === ownAt.current) return
    ownAt.current = current?.at ?? null
    setFocus(current?.focus || '')
    setNote(current?.note || '')
  }, [current])

  async function save(clear = false) {
    setBusy(true); setMsg(null)
    const res = await callMentor('note', { userId: student.id, focus: clear ? '' : focus, note: clear ? '' : note })
    setBusy(false)
    if (!res.ok) { setMsg({ tone: 'bad', text: res.message || 'Could not save. Please try again.' }); return }
    if (clear) { setFocus(''); setNote('') }
    setMsg({ tone: 'ok', text: clear ? 'Removed from their Today screen.' : 'Saved. They will see it the next time they open Today.' })
    ownAt.current = res.mentor?.at ?? null
    onSaved(res.mentor)
  }

  return (
    <div style={{ ...quietCard, padding: 14 }}>
      <div style={{ ...sectionLabel, marginBottom: 4 }}>What {student.name.split(' ')[0]} sees from you</div>
      <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, lineHeight: 1.5, marginBottom: 10 }}>
        A short focus and note, pinned at the top of their Today screen. One clear thing to do works better than a long list.
      </div>
      {!canNote && (
        <Banner tone="amber" title="Pinned notes are switched off">Add SUPABASE_SERVICE_ROLE_KEY in your hosting settings (see Setup on the Today tab) to turn them on.</Banner>
      )}
      <label htmlFor="mentor-focus" style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>This week's focus</label>
      <input id="mentor-focus" value={focus} maxLength={160} disabled={!canNote || busy} onChange={e => { setFocus(e.target.value); setMsg(null) }}
        placeholder="For example: 3 short listening practices before Friday" style={{ ...fieldStyle, margin: '4px 0 2px' }} />
      <div style={{ fontSize: 11, color: 'var(--textM)', fontWeight: 700, textAlign: 'right', marginBottom: 8 }}>{focus.length}/160</div>
      <label htmlFor="mentor-note" style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>Note</label>
      <textarea id="mentor-note" value={note} maxLength={400} rows={3} disabled={!canNote || busy} onChange={e => { setNote(e.target.value); setMsg(null) }}
        placeholder="A few kind, specific words" style={{ ...fieldStyle, margin: '4px 0 2px', resize: 'vertical', lineHeight: 1.5 }} />
      <div style={{ fontSize: 11, color: 'var(--textM)', fontWeight: 700, textAlign: 'right', marginBottom: 10 }}>{note.length}/400</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Btn tone="blue" small disabled={!canNote || busy || same || (!focus.trim() && !note.trim())} onClick={() => save(false)}>{busy ? 'Saving...' : 'Save'}</Btn>
        {current && <Btn small disabled={!canNote || busy} onClick={() => save(true)}>Remove from their screen</Btn>}
        {current?.at && <span style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 700 }}>Last updated {fmtDate(current.at)}</span>}
      </div>
      <div aria-live="polite" style={{ minHeight: 20, marginTop: 8, fontSize: 13, fontWeight: 800, color: msg?.tone === 'bad' ? 'var(--coralT)' : 'var(--greenT)' }}>{msg?.text}</div>
      {earlier.length > 0 && (
        <details style={{ marginTop: 4 }}>
          <summary style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)', cursor: 'pointer' }}>Earlier notes ({earlier.length})</summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12.5, color: 'var(--textD)', fontWeight: 600, lineHeight: 1.5 }}>
            {earlier.map((h, i) => <li key={i}>{h.note}{h.at ? <span style={{ color: 'var(--textM)' }}> ({fmtDate(h.at)})</span> : null}</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

const PROVIDER = { stripe: 'Stripe', paystack: 'Paystack', flutterwave: 'Flutterwave' }

/**
 * Who can open every Learn unit: Unit 1 is free, the rest needs the one-time payment (docs/PAYMENTS.md). A mentor can open it for
 * a student as a gift and take that back. A payment is never changed from here.
 */
function CourseAccess({ student, unlock, payments, canGrant, onChanged }) {
  const first = student.name.split(' ')[0]
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const gift = unlock?.provider === 'mentor'
  const paid = !!unlock && !gift
  const price = formatPrice({ amount: unlock?.amount, currency: unlock?.currency })

  async function change(on) {
    setBusy(true); setMsg(null)
    const res = await callMentor('unlock', { userId: student.id, on })
    setBusy(false)
    if (!res.ok) { setMsg({ tone: 'bad', text: res.message || 'Could not change this. Please try again.' }); return }
    onChanged(res.unlock || null)
    setMsg({ tone: 'ok', text: on ? `The full course is open for ${first}.` : `Taken back. ${first} keeps Unit 1 and everything they finished.` })
  }

  const line = paid
    ? `${first} paid${price ? ` ${price}` : ''}${PROVIDER[unlock.provider] ? ` with ${PROVIDER[unlock.provider]}` : ''} on ${fmtDate(unlock.at)}. The full course stays open for them.`
    : gift
      ? `You opened the full course for ${first} on ${fmtDate(unlock.at)}.`
      : payments?.enabled
        ? `${first} has Unit 1. The other units need the one-time payment${payments.price?.label ? ` of ${payments.price.label}` : ''}.`
        : 'Payments are switched off, so every unit is open for everyone. Giving access now only records it for when you switch payments on.'

  return (
    <div data-course-access style={{ ...quietCard, padding: 14 }}>
      <div style={{ ...sectionLabel, marginBottom: 4 }}>Full course</div>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--textD)', lineHeight: 1.55 }}>{line}</div>
      {!paid && !canGrant && (
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5, marginTop: 6 }}>
          Giving access needs SUPABASE_SERVICE_ROLE_KEY in your hosting settings (see Setup on the Today tab).
        </div>
      )}
      {!paid && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
          {gift
            ? <Btn small disabled={!canGrant || busy} onClick={() => change(false)}>{busy ? 'Saving...' : 'Take the gift back'}</Btn>
            : <Btn tone="blue" small disabled={!canGrant || busy} onClick={() => change(true)}>{busy ? 'Saving...' : 'Give full access'}</Btn>}
        </div>
      )}
      <div aria-live="polite" style={{ minHeight: 20, marginTop: 8, fontSize: 13, fontWeight: 800, color: msg?.tone === 'bad' ? 'var(--coralT)' : 'var(--greenT)' }}>{msg?.text}</div>
    </div>
  )
}

function dayHeading(key, todayKey) {
  const d = daysBetween(key, todayKey)
  if (d === 0) return 'Today'
  if (d === 1) return 'Yesterday'
  return new Date(`${key}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

function Timeline({ history }) {
  const [shown, setShown] = useState(20)
  const tz = tzMinutes()
  const todayKey = dayKey(Date.now(), tz)
  const groups = useMemo(() => {
    const out = []
    for (const h of history.slice(0, shown)) {
      const k = dayKey(h.at, tz)
      if (!k) continue
      if (!out.length || out[out.length - 1].key !== k) out.push({ key: k, items: [] })
      out[out.length - 1].items.push(h)
    }
    return out
  }, [history, shown, tz])
  if (!history.length) return <Empty title="No practice yet">When they finish a practice, it appears here.</Empty>
  return (
    <div style={{ ...quietCard, padding: '6px 14px 12px' }}>
      {groups.map(g => (
        <div key={g.key} style={{ paddingTop: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', marginBottom: 4 }}>{dayHeading(g.key, todayKey)}</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {g.items.map((h, i) => (
              <li key={`${h.at}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderTop: i ? '1px solid var(--border)' : 'none', fontSize: 13, fontWeight: 700, color: 'var(--textD)' }}>
                <span style={{ flexShrink: 0, width: 8, height: 8, borderRadius: 4, background: (h.kind === 'game' || h.kind === 'learn' ? null : SKILL_META[h.skill]?.color) || 'var(--textM)' }} aria-hidden="true" />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.kind === 'game' || h.kind === 'learn' ? (h.title || cap(h.skill)) : `${cap(h.skill)}${h.title ? ` · ${h.title}` : ''}`}</span>
                {h.kind === 'det' && <Chip tone="purple">DET</Chip>}
                {h.kind === 'game' && <Chip tone="teal">Game</Chip>}
                {h.kind === 'learn' && <Chip tone="green">Lesson</Chip>}
                <span style={{ flexShrink: 0, color: 'var(--text)', fontWeight: 900 }}>{resultText(h)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {history.length > shown && (
        <div style={{ paddingTop: 12 }}><Btn small onClick={() => setShown(n => n + 25)}>Show more</Btn></div>
      )}
    </div>
  )
}

function Work({ items }) {
  if (!items.length) return null
  return (
    <section style={{ marginBottom: 22 }}>
      <h2 style={{ ...sectionLabel, margin: '0 0 4px' }}>Latest writing and speaking</h2>
      <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, marginBottom: 10 }}>What they wrote or said, and the feedback they were given. Open one to read it.</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map((w, i) => (
          <details key={i} style={{ ...quietCard, padding: '10px 14px' }}>
            <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>
              {cap(w.skill)}{w.title ? ` · ${w.title}` : ''}{Number(w.band) > 0 ? ` · Band ${w.band}` : ''} · {fmtDate(w.at)}
            </summary>
            {w.text && (
              <>
                <div style={{ ...sectionLabel, margin: '12px 0 4px' }}>Their answer</div>
                <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 13, lineHeight: 1.6, color: 'var(--textD)', fontWeight: 600 }}>{w.text}</div>
              </>
            )}
            {w.feedback && (
              <>
                <div style={{ ...sectionLabel, margin: '12px 0 4px' }}>Feedback they got</div>
                <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 13, lineHeight: 1.6, color: 'var(--textD)', fontWeight: 600 }}>{w.feedback}</div>
              </>
            )}
          </details>
        ))}
      </div>
    </section>
  )
}

function DetCard({ det }) {
  if (!det || !det.sessions) return null
  return (
    <section style={{ marginBottom: 22 }}>
      <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>Duolingo English Test practice</h2>
      <div style={{ ...quietCard, padding: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{plural(det.sessions, 'practice session')}</div>
        <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {det.types.map(t => (
            <li key={t.type} style={{ display: 'flex', gap: 8, fontSize: 13, fontWeight: 700, color: 'var(--textD)' }}>
              <span style={{ flex: 1, minWidth: 0 }}>{typeById(t.type)?.title || t.type}</span>
              <span style={{ color: 'var(--textM)' }}>{plural(t.n, 'attempt')}</span>
              <span style={{ minWidth: 70, textAlign: 'right', color: 'var(--text)', fontWeight: 900 }}>
                {t.avgDet != null ? `AI est. ${t.avgDet}` : t.avgPct != null ? `${t.avgPct}%` : '–'}
              </span>
            </li>
          ))}
        </ul>
        <div style={{ fontSize: 11, color: 'var(--textM)', fontWeight: 600, marginTop: 8 }}>Practice results and AI estimates, not official scores. They are kept out of the ELLT averages above.</div>
      </div>
    </section>
  )
}

// ── the page ─────────────────────────────────────────────────────────────────

export default function StudentView() {
  const { id } = useParams()
  return <StudentPage key={id} id={id} />
}

function StudentPage({ id }) {
  const { students, mentor, patchStudent, openComposer } = useMentor()
  const [detail, reload] = useStudentDetail(id)
  const [saved, setSaved] = useState(undefined)
  const [savedUnlock, setSavedUnlock] = useState(undefined)
  const fromRoster = students.find(s => s.id === id)
  const s = detail.data?.student || fromRoster

  const back = (
    <LinkBtn to="/mentor/students" tone="quiet" small style={{ marginBottom: 8, paddingLeft: 0 }}><ArrowLeft size={14} aria-hidden="true" /> All students</LinkBtn>
  )

  if (!s) {
    return (
      <>
        {back}
        {detail.status === 'loading' && <Spinner label="Loading student" />}
        {detail.status === 'missing' && <Empty title="That student could not be found">They may have deleted their account.</Empty>}
        {detail.status === 'error' && <Banner tone="coral" title="Could not load this student" action={<Btn small onClick={reload}>Try again</Btn>}>{detail.error?.message}</Banner>}
      </>
    )
  }

  const history = detail.data?.history || []
  const series = seriesBySkill(history)
  const suggestions = suggestionsFor(s)
  // The roster entry is kept current by every save (here and in the message window), so it wins.
  // A student reached by a direct link may not be in the roster: then our own last save is what we know.
  const current = (fromRoster ? fromRoster.mentor : saved !== undefined ? saved : s.mentor) || null
  const unlock = (fromRoster ? fromRoster.unlock : savedUnlock !== undefined ? savedUnlock : s.unlock) || null
  const plan = planTile(s)
  const exam = examTile(s)
  const attention = s.flags.filter(f => f.kind !== 'celebrate')
  const wins = s.flags.filter(f => f.kind === 'celebrate')

  return (
    <>
      {back}
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <Avatar name={s.name} avatar={s.avatar} size={56} />
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <h2 style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', margin: 0, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{s.name}</h2>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--textM)', overflowWrap: 'anywhere' }}>
            {s.email || 'No email on file'}{s.joinedDays != null ? ` · joined ${s.joinedDays === 0 ? 'today' : `${plural(s.joinedDays, 'day')} ago`}` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Btn tone="blue" small onClick={() => openComposer(s, suggestions[0]?.template || 'blank')}><MessageSquare size={14} aria-hidden="true" /> Message</Btn>
          <LinkBtn to={`/mentor/students/${id}/report`} small><FileText size={14} aria-hidden="true" /> Progress report</LinkBtn>
        </div>
      </div>

      {s.flags.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>{[...attention, ...wins].map(f => <FlagChip key={f.key} flag={f} />)}</div>
      )}

      {detail.status === 'error' && <Banner tone="amber" title="Some details did not load" action={<Btn small onClick={reload}>Try again</Btn>}>{detail.error?.message}</Banner>}

      {suggestions.length > 0 && (
        <section style={{ marginBottom: 22 }}>
          <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>What to do next</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {suggestions.map(sg => (
              <div key={sg.template} style={{ ...quietCard, padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 220px', fontSize: 13.5, fontWeight: 700, color: 'var(--textD)', lineHeight: 1.5 }}>{sg.text}</div>
                <Btn small onClick={() => openComposer(s, sg.template)}>Write it</Btn>
              </div>
            ))}
          </div>
        </section>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: 10, marginBottom: 22 }}>
        <Tile label="Last active" value={lastSeen(s.daysSinceActive)} sub={s.attemptsTotal ? plural(s.attemptsTotal, 'attempt') + ' in all' : 'Nothing yet'} />
        <Tile label="Streak" value={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Flame size={17} color="var(--streak)" fill="var(--streak)" aria-hidden="true" />{plural(s.streak, 'day')}</span>} sub={`Best ${plural(s.longest, 'day')}`} />
        <Tile label="This week" value={`${s.activeDays7} of 7 days`} sub={plural(s.attempts7, 'attempt')} />
        <Tile label="Last 30 days" value={plural(s.activeDays30, 'day')} sub={plural(s.attempts30, 'attempt')} />
        <Tile label="Study plan" value={plan.value} sub={plan.sub} />
        <Tile label="Exam" value={exam.value} sub={exam.sub} />
      </div>

      <section style={{ marginBottom: 22 }}>
        <NoteEditor student={s} current={current} canNote={mentor.canNote}
          earlier={detail.data?.mentorHistory || []}
          onSaved={m => { setSaved(m); patchStudent(id, { mentor: m }) }} />
      </section>

      <section style={{ marginBottom: 22 }}>
        <CourseAccess student={s} unlock={unlock} payments={mentor.payments} canGrant={mentor.canNote}
          onChanged={u => { setSavedUnlock(u); patchStudent(id, { unlock: u }) }} />
      </section>

      <section style={{ marginBottom: 22 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>Skills</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          {SKILLS.map(k => <SkillCard key={k} skill={k} st={s.skills[k]} series={series[k]} tag={s.weakest === k ? 'Needs most work' : s.strongest === k ? 'Strongest' : null} />)}
        </div>
      </section>

      <DetCard det={detail.data?.det} />
      <Work items={detail.data?.work || []} />

      <section style={{ marginBottom: 22 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>Recent activity</h2>
        {detail.status === 'loading' ? <Spinner label="Loading activity" /> : <Timeline history={history} />}
      </section>
    </>
  )
}

// ── printable progress report ────────────────────────────────────────────────

export function Report() {
  const { id } = useParams()
  const { students, mentor } = useMentor()
  const [detail] = useStudentDetail(id)
  const s = detail.data?.student || students.find(x => x.id === id)
  const back = `/mentor/students/${id}`

  if (!s) {
    return (
      <>
        <LinkBtn to={back} tone="quiet" small style={{ paddingLeft: 0 }}><ArrowLeft size={14} aria-hidden="true" /> Back</LinkBtn>
        {detail.status === 'loading' ? <Spinner label="Preparing report" /> : <Empty title="That student could not be found" />}
      </>
    )
  }

  const rosterNote = students.find(x => x.id === id)?.mentor
  const note = rosterNote !== undefined ? rosterNote : s.mentor
  const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
  const plan = planTile(s)
  const exam = examTile(s)
  const th = { textAlign: 'left', padding: '6px 8px', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.4px', color: 'var(--textM)', borderBottom: '2px solid var(--border)' }
  const td = { padding: '8px', fontSize: 13, fontWeight: 700, color: 'var(--text)', borderBottom: '1px solid var(--border)' }

  return (
    <>
      <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <LinkBtn to={back} small><ArrowLeft size={14} aria-hidden="true" /> Back</LinkBtn>
        <Btn tone="blue" small onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> Print or save as PDF</Btn>
      </div>
      <article className="mentor-report" aria-label={`Progress report for ${s.name}`} style={{ ...quietCard, padding: 22 }}>
        <header style={{ borderBottom: '3px solid var(--green)', paddingBottom: 12, marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--greenT)', letterSpacing: '.6px', textTransform: 'uppercase' }}>ELLTPulse progress report</div>
          <h2 style={{ fontSize: 26, fontWeight: 900, color: 'var(--text)', margin: '2px 0', lineHeight: 1.2 }}>{s.name}</h2>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>{today} · prepared by {mentor.name}</div>
        </header>

        <h3 style={{ ...sectionLabel, margin: '0 0 6px' }}>This period</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 18 }}>
          <tbody>
            <tr><td style={td}>Practice days, last 7 days</td><td style={{ ...td, textAlign: 'right' }}>{s.activeDays7} of 7</td></tr>
            <tr><td style={td}>Practice days, last 30 days</td><td style={{ ...td, textAlign: 'right' }}>{s.activeDays30} of 30</td></tr>
            <tr><td style={td}>Attempts, last 30 days</td><td style={{ ...td, textAlign: 'right' }}>{s.attempts30}</td></tr>
            <tr><td style={td}>Current streak (best)</td><td style={{ ...td, textAlign: 'right' }}>{plural(s.streak, 'day')} ({s.longest})</td></tr>
            <tr><td style={td}>Study plan</td><td style={{ ...td, textAlign: 'right' }}>{plan.value}</td></tr>
            <tr><td style={td}>Exam</td><td style={{ ...td, textAlign: 'right' }}>{exam.value}{exam.sub ? ` (${exam.sub})` : ''}</td></tr>
          </tbody>
        </table>

        <h3 style={{ ...sectionLabel, margin: '0 0 6px' }}>Skills</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 8 }}>
          <thead><tr><th style={th}>Skill</th><th style={th}>Attempts</th><th style={th}>Average</th><th style={th}>Latest</th><th style={th}>Trend</th></tr></thead>
          <tbody>
            {SKILLS.map(k => {
              const st = s.skills[k]
              const t = trendLine(st)
              return (
                <tr key={k}>
                  <td style={td}>{SKILL_META[k].label}</td>
                  <td style={td}>{st.n}</td>
                  <td style={td}>{st.avgBand != null ? `Band ${st.avgBand}` : st.avgPct != null ? `${st.avgPct}%` : '–'}</td>
                  <td style={td}>{st.last ? (st.last.band ? `Band ${st.last.band}` : `${st.last.pct}%`) : '–'}</td>
                  <td style={td}>{st.n === 0 ? '–' : st.trend == null ? 'Too early' : t.text}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--textD)', lineHeight: 1.6, margin: '8px 0 18px' }}>
          {s.strongest && s.weakest ? <>Strongest skill so far: <b>{s.strongest}</b>. Most room to grow: <b>{s.weakest}</b>.</> : 'Practise at least two skills to see where to focus.'}
        </p>

        {(note?.focus || note?.note) && (
          <>
            <h3 style={{ ...sectionLabel, margin: '0 0 6px' }}>From your mentor</h3>
            <div style={{ border: '2px solid var(--blue)', background: 'var(--blueBg)', borderRadius: 14, padding: '10px 14px', marginBottom: 18, fontSize: 13.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.6 }}>
              {note.focus && <div><b>Focus:</b> {note.focus}</div>}
              {note.note && <div style={{ marginTop: note.focus ? 4 : 0 }}>{note.note}</div>}
            </div>
          </>
        )}

        {detail.data?.det?.sessions > 0 && (
          <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--textD)', lineHeight: 1.6, marginBottom: 18 }}>
            Duolingo English Test practice: {plural(detail.data.det.sessions, 'session')} so far.
          </p>
        )}

        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--textM)', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          These are practice results, not official exam scores. Bands are on a 0 to 9 scale.
        </div>
      </article>
    </>
  )
}
