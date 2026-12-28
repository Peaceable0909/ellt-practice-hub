// The parts of the Email screen that deal with time: choosing when an email goes out, the list of emails waiting to go out, and the
// owner's morning summary. The server (api/admin.js) decides everything that matters. These only ask, and say what happened.
import { useState } from 'react'
import { callAdmin, failureText } from '../../lib/adminApi'
import { AUDIENCES } from '../../lib/adminInsights'
import { SCHEDULE, SCHEDULE_PROBLEMS, timeProblem, toLocalInput } from '../../lib/adminSchedule'
import { Banner, Btn, Card, Chip, Empty, SqlSetup, fieldStyle, fmtTime, pill, useAdmin } from './ui'

const people = n => `${n} ${n === 1 ? 'person' : 'people'}`
const MINUTE = 60000

/** "20 minutes", "about 3 hours". */
export function spanWords(minutes) {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} minutes`
  const h = Math.round(minutes / 6) / 10
  return `about ${h === 1 ? '1 hour' : `${Number.isInteger(h) ? h : h.toFixed(1)} hours`}`
}

/** How long a group takes: the job writes to one batch of people every few minutes. */
export function finishWords(count) {
  const steps = Math.ceil(count / SCHEDULE.batch)
  return steps > 1 ? spanWords((steps - 1) * SCHEDULE.tickMinutes) : ''
}

/** The device's own time zone, as the device calls it ("Africa/Lagos"), or ''. */
const zoneName = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || '' } catch { return '' } }

/**
 * "Right now" or "At a set time", and the date and time field for the second. `later` is what the server said about sending later
 * ({ ready, missing, jobs }), or null while it is still being asked.
 */
export function WhenPicker({ mode, onMode, value, onValue, count = 0, disabled = false, later = null, now = Date.now() }) {
  const problem = mode === 'later' ? timeProblem(value, now) : 'ok'
  const zone = zoneName()
  const choice = (key, text) => (
    <label key={key} style={{ ...pill(mode === key), display: 'inline-flex', alignItems: 'center', gap: 6, opacity: disabled ? 0.55 : 1, cursor: disabled ? 'not-allowed' : 'pointer' }}>
      <input type="radio" name="email-when" value={key} checked={mode === key} disabled={disabled} onChange={() => onMode(key)} style={{ margin: 0 }} /> {text}
    </label>
  )
  const finish = finishWords(count)
  return (
    <fieldset style={{ border: 0, margin: '0 0 12px', padding: 0, minWidth: 0 }}>
      <legend style={{ padding: 0, fontSize: 12.5, fontWeight: 900, color: 'var(--text)', marginBottom: 6 }}>When should it go out?</legend>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {choice('now', 'Right now')}
        {choice('later', 'At a set time')}
      </div>
      {mode === 'later' && (
        <div style={{ marginTop: 10 }}>
          {later?.missing && <SqlSetup title="Turn on sending later (one step, once)" intro="Emails written for later are kept in one small table, and it is not created yet." />}
          {later && !later.missing && later.jobs === false && (
            <Banner tone="amber" title="The timed job is off">
              An email written for later is kept safely, but nothing sends it until the timed job is on. In your hosting settings set CRON_ENABLED to true and add a Secret named CRON_SECRET. System shows when it is on.
            </Banner>
          )}
          <label htmlFor="email-at" style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: 'var(--textM)', marginBottom: 4 }}>
            Date and time{zone ? ` (your time, ${zone})` : ' (your time)'}
          </label>
          <input id="email-at" type="datetime-local" value={value} min={toLocalInput(now + SCHEDULE.aheadMinutes * MINUTE)} disabled={disabled} onChange={e => onValue(e.target.value)} style={fieldStyle} />
          <div style={{ fontSize: 11.5, fontWeight: 600, color: problem === 'ok' ? 'var(--textM)' : 'var(--coralT)', marginTop: 4, lineHeight: 1.55 }}>
            {problem === 'ok'
              ? <>The people are chosen now: someone who joins before it goes out is not included, and someone who stops the emails before then is skipped. It starts within {SCHEDULE.tickMinutes} minutes of this time{finish ? `, and a group this size takes ${finish} more to finish, ${SCHEDULE.batch} people at a time` : ''}.</>
              : SCHEDULE_PROBLEMS[problem]}
          </div>
        </div>
      )}
    </fieldset>
  )
}

const WORDS = {
  pending: { tone: 'blue', text: () => 'Waiting' },
  sending: { tone: 'amber', text: i => `Sending: ${i.done} of ${i.people}` },
  done: { tone: 'green', text: i => `${i.sent} sent` },
  missed: { tone: 'amber', text: () => 'Did not go out' },
  cancelled: { tone: 'gray', text: () => 'Cancelled' },
}

/**
 * The emails written for later: the ones still to go first, nearest first, then the last few that finished. `d` is the answer of
 * schedule_list ({ items, missing, jobs }); `onChange` runs after one is cancelled.
 */
export function Waiting({ d, onChange = () => {} }) {
  const admin = useAdmin()
  const owner = admin.level === 'owner'
  const [asking, setAsking] = useState('')
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')
  const items = d?.items || []
  const open = items.filter(i => i.status === 'pending' || i.status === 'sending').sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  const past = items.filter(i => !open.includes(i)).slice(0, 5)
  if (!items.length) return null

  async function cancel(id) {
    setBusy(id); setProblem('')
    const res = await callAdmin('schedule_cancel', { id })
    setBusy(''); setAsking('')
    if (!res.ok) { setProblem(failureText(res)); return }
    onChange()
  }

  const row = i => {
    const w = WORDS[i.status] || WORDS.pending
    const going = i.status === 'pending' || i.status === 'sending'
    const group = i.audience === 'custom' ? 'one person' : (AUDIENCES.find(a => a.key === i.audience)?.label || 'a group').toLowerCase()
    return (
      <div key={i.id} style={{ border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', borderRadius: 16, background: 'var(--bg2)', padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)', overflowWrap: 'anywhere' }}>{i.subject}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>
            To {group}, {people(i.people)}. {going ? 'Goes out about' : 'Was set for'} <time dateTime={i.at}>{fmtTime(i.at)}</time>
          </div>
          {i.note && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--amberT)', lineHeight: 1.5, marginTop: 2 }}>{i.note}</div>}
          {!going && i.status === 'done' && (i.skipped > 0 || i.failed > 0) && (
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', marginTop: 2 }}>
              {i.skipped > 0 && `${i.skipped} skipped: stopped the emails, blocked, or gone. `}{i.failed > 0 && `${i.failed} could not be sent.`}
            </div>
          )}
        </div>
        <Chip tone={w.tone}>{w.text(i)}</Chip>
        {going && owner && (asking === i.id
          ? (
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>{i.status === 'sending' ? 'Stop it here?' : 'Cancel it?'}</span>
              <Btn small tone="blue" disabled={busy === i.id} onClick={() => cancel(i.id)}>{busy === i.id ? 'Cancelling' : 'Yes, cancel'}</Btn>
              <Btn small onClick={() => setAsking('')}>Keep it</Btn>
            </span>
          )
          : <Btn small onClick={() => { setProblem(''); setAsking(i.id) }}>Cancel</Btn>)}
      </div>
    )
  }

  return (
    <section style={{ marginTop: 22 }} aria-label="Emails for later">
      <h3 style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>Emails for later</h3>
      {d.jobs === false && open.length > 0 && (
        <Banner tone="amber" title="Nothing will go out yet">The timed job is off, so these wait. Set CRON_ENABLED to true and add CRON_SECRET in your hosting settings. System shows when it is on.</Banner>
      )}
      {problem && <Banner tone="coral" title="Could not cancel">{problem}</Banner>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {open.map(row)}
        {past.map(row)}
      </div>
    </section>
  )
}

// ── the morning summary ──────────────────────────────────────────────────────

/** The hour the summary is sent, on the device's own clock ("6:00 AM"), from its UTC hour. */
export function localHour(utcHour) {
  const d = new Date(Date.UTC(2026, 5, 15, utcHour, 0))
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/**
 * The card: what the morning summary is, whether it is on for you, and a button for one right now. `d` is the answer of digest_get
 * ({ on, receives, jobs, canSend, hour }).
 */
export function DigestBody({ d, busy = '', note = null, onToggle = () => {}, onNow = () => {} }) {
  const admin = useAdmin()
  const owner = admin.level === 'owner'
  return (
    <Card title="Your morning summary" hint={`A short email each morning, at about ${localHour(d.hour)} your time: who joined yesterday, who practised, who may need a nudge, and the emails you have waiting.`}>
      {!d.jobs && (
        <Banner tone="amber" title="Not sent by itself yet">The timed job is off. Set CRON_ENABLED to true and add CRON_SECRET in your hosting settings, then deploy again. System shows when it is on.</Banner>
      )}
      {d.jobs && !d.canSend && (
        <Banner tone="amber" title="Email is not set up yet">The summary is sent by email, so it needs APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.</Banner>
      )}
      {!d.receives
        ? <p style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.55, margin: '4px 0 8px' }}>The summary goes to the addresses in ADMIN_EMAILS. Yours is not on that list, so you do not get it. You can still ask for one now to see what it looks like.</p>
        : (
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 800, color: 'var(--text)', margin: '6px 0 10px' }}>
            <input type="checkbox" checked={d.on} disabled={!owner || busy === 'set'} onChange={e => onToggle(e.target.checked)} /> Send me the morning summary
          </label>
        )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Btn small disabled={!d.canSend || busy === 'now'} onClick={onNow}>{busy === 'now' ? 'Sending' : 'Send me one now'}</Btn>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)' }}>It is marked Test, so you can tell it from the real one.</span>
      </div>
      {note && <div style={{ marginTop: 10 }}><Banner tone={note.tone} title={note.title}>{note.text}</Banner></div>}
    </Card>
  )
}

export function Digest({ state }) {
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState(null)
  const d = state.data
  if (!d) return state.status === 'error' ? <Empty title="Could not load the morning summary">{failureText(state.error)}</Empty> : null

  async function toggle(on) {
    setBusy('set'); setNote(null)
    const res = await callAdmin('digest_set', { on })
    setBusy('')
    if (!res.ok) setNote({ tone: 'coral', title: 'Not saved', text: failureText(res) })
    else { setNote({ tone: 'green', title: on ? 'Turned on' : 'Turned off', text: on ? 'You will get the summary tomorrow morning.' : 'You will not get the summary. Turn it on again here any time.' }); state.reload() }
  }
  async function now() {
    setBusy('now'); setNote(null)
    const res = await callAdmin('digest_now')
    setBusy('')
    if (!res.ok) setNote({ tone: 'coral', title: 'Not sent', text: failureText(res) })
    else if (res.problemMessage) setNote({ tone: 'amber', title: 'Not sent', text: res.problemMessage })
    else setNote({ tone: 'green', title: 'Sent', text: `One was sent to ${res.to}. It can take a minute to arrive. Check the spam folder too.` })
  }
  return <DigestBody d={d} busy={busy} note={note} onToggle={toggle} onNow={now} />
}
