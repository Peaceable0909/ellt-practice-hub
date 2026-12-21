// Email a group of students at once: choose who, write once, review, send in safe batches.
import { useMemo, useRef, useState } from 'react'
import { Check, Copy, Mail, Send } from 'lucide-react'
import { callMentor } from '../../lib/mentorApi'
import { mentorMessage } from '../../lib/email/templates'
import { cleanOrigin } from '../../lib/email/brand'
import { useMentor } from './context'
import { Avatar, Banner, Btn, Empty, fieldStyle, quietCard, sectionLabel } from './ui'

const BATCH = 25   // the server accepts at most this many per request

const SEGMENTS = [
  { key: 'all', label: 'Everyone', test: () => true },
  { key: 'attention', label: 'Need a nudge', test: s => s.flags.some(f => f.kind === 'attention') },
  { key: 'quiet', label: 'Quiet 7+ days', test: s => (s.daysSinceActive == null ? (s.joinedDays ?? 0) >= 7 : s.daysSinceActive >= 7) },
  { key: 'active', label: 'Practised this week', test: s => s.daysSinceActive != null && s.daysSinceActive <= 6 },
  { key: 'exam', label: 'Exam within 14 days', test: s => s.flags.some(f => f.key === 'exam_soon') },
  { key: 'new', label: 'New this week', test: s => s.joinedDays != null && s.joinedDays <= 7 },
]

const STARTERS = [
  { label: 'Encouragement', subject: 'You are doing great', body: 'Hi {name}, a quick note to say well done for staying with your English practice. Small steps every day add up. See you on ELLTPulse today.' },
  { label: 'Practice reminder', subject: 'Your practice is waiting', body: 'Hi {name}, a friendly reminder: 10 minutes of practice today keeps your progress going. Open ELLTPulse and do one short session.' },
  { label: 'Exam tips', subject: 'Tips for the final stretch', body: 'Hi {name}, if your exam is coming up: practise a little every day, do one timed practice test, sleep well the night before and arrive early. You have prepared more than you think.' },
  { label: 'Announcement', subject: 'News from your mentor', body: 'Hi {name}, ' },
]

// The automatic emails a mentor can send themself a sample of (api/mentor.js, test_email). Each goes to the mentor only.
const COME_BACK_SAMPLES = [
  { key: 'return-1', label: 'After 3 days without practice', body: { kind: 'nudge', variant: 'return', stage: 1 } },
  { key: 'return-2', label: 'After a week without practice', body: { kind: 'nudge', variant: 'return', stage: 2 } },
  { key: 'return-3', label: 'After two weeks without practice', body: { kind: 'nudge', variant: 'return', stage: 3 } },
  { key: 'start-1', label: 'Joined 3 days ago, not started', body: { kind: 'nudge', variant: 'start', stage: 1 } },
  { key: 'start-2', label: 'Joined a week ago, not started', body: { kind: 'nudge', variant: 'start', stage: 2 } },
  { key: 'start-3', label: 'Joined two weeks ago, not started', body: { kind: 'nudge', variant: 'start', stage: 3 } },
]

const firstName = n => String(n || '').trim().split(/\s+/)[0] || 'there'
const pill = on => ({
  padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 800, fontFamily: 'Nunito, sans-serif', cursor: 'pointer',
  border: `2px solid ${on ? 'var(--blue)' : 'var(--border)'}`, background: on ? 'var(--blueBg)' : 'var(--bg2)', color: on ? 'var(--blueT)' : 'var(--textM)',
})

export default function Broadcast() {
  const { students, mentor } = useMentor()
  const [picked, setPicked] = useState(() => new Set())
  const [segment, setSegment] = useState(null)
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [phase, setPhase] = useState('write')          // write | confirm | sending | done
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [result, setResult] = useState(null)
  const [copied, setCopied] = useState(null)
  const [showEmail, setShowEmail] = useState(false)      // the real-email preview is only built while it is open
  const [test, setTest] = useState({ busy: false, note: null })   // note: { tone: 'ok' | 'bad', text }
  const [comeBack, setComeBack] = useState('return-1')              // which come-back note the sample button sends
  const busy = useRef(false)

  const byId = useMemo(() => new Map(students.map(s => [s.id, s])), [students])
  const chosen = useMemo(() => students.filter(s => picked.has(s.id)), [students, picked])
  const counts = useMemo(() => Object.fromEntries(SEGMENTS.map(g => [g.key, students.filter(g.test).length])), [students])
  const ready = chosen.length > 0 && subject.trim() && message.trim()
  const preview = message.replace(/\{name\}/gi, firstName(chosen[0]?.name))
  const emailHtml = useMemo(
    () => (showEmail ? mentorMessage({ subject: subject || '(no subject)', message, name: chosen[0]?.name, mentorName: mentor.signName, origin: cleanOrigin(window.location.origin) }).html : ''),
    [showEmail, subject, message, chosen, mentor.signName],
  )

  function pickSegment(g) {
    setSegment(g.key)
    setPicked(new Set(students.filter(g.test).map(s => s.id)))
  }
  function toggle(id) {
    setSegment(null)
    setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }
  function startWith(st) { setSubject(st.subject); setMessage(st.body) }

  async function copy(what, text) {
    try { await navigator.clipboard.writeText(text) } catch { /* the text is also on screen */ }
    setCopied(what); setTimeout(() => setCopied(null), 1800)
  }

  async function send() {
    if (busy.current) return
    busy.current = true
    const ids = chosen.map(s => s.id)
    const out = { sent: 0, failed: [], skipped: 0, stopped: null, notTried: 0, remaining: null }
    setPhase('sending'); setProgress({ done: 0, total: ids.length })
    for (let i = 0; i < ids.length; i += BATCH) {
      const res = await callMentor('broadcast', { userIds: ids.slice(i, i + BATCH), subject: subject.trim(), message: message.trim() })
      if (!res.ok) { out.stopped = res.message || 'Sending stopped.'; out.notTried = ids.length - i; break }
      out.sent += res.sent || 0
      out.failed.push(...(res.failed || []))
      out.skipped += res.skipped || 0
      if (typeof res.remaining === 'number') out.remaining = res.remaining
      setProgress({ done: Math.min(ids.length, i + BATCH), total: ids.length })
      // A wrong secret or a used-up daily limit will not fix itself on the next batch, so stop and say why.
      if (['unauthorized', 'not_set_up', 'quota'].includes(res.problem)) {
        out.stopped = res.problemMessage || 'Sending stopped.'
        out.notTried = Math.max(0, ids.length - (i + BATCH))
        break
      }
    }
    busy.current = false
    setResult(out); setPhase('done')
  }

  // `automatic` is one of the ready-made samples (a body with a kind); anything else sends the message being written, as a test.
  async function sendTest(kind, automatic) {
    if (test.busy) return
    setTest({ busy: true, note: null })
    const res = await callMentor('test_email', automatic || { kind, subject: subject.trim(), message: message.trim() })
    if (res.ok && res.sent) setTest({ busy: false, note: { tone: 'ok', text: `Sent to ${res.to}. It can take a minute to arrive, and the first one may land in spam.` } })
    else setTest({ busy: false, note: { tone: 'bad', text: res.problemMessage || res.message || 'The test email could not be sent.' } })
  }

  function retryFailed() {
    setPicked(new Set(result.failed)); setSegment(null); setResult(null); setPhase('write')
  }

  if (!students.length) return <Empty icon={Mail} title="No students to email yet">When people sign up, you can write to all of them here.</Empty>

  if (phase === 'sending') {
    return (
      <div role="status" style={{ ...quietCard, padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--text)' }}>Sending... {progress.done} of {progress.total}</div>
        <div style={{ height: 10, borderRadius: 6, background: 'var(--bg3)', margin: '14px auto 8px', maxWidth: 360, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`, background: 'var(--green)', transition: 'width .3s' }} />
        </div>
        <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600 }}>Please keep this page open until it finishes.</div>
      </div>
    )
  }

  if (phase === 'done' && result) {
    const failedNames = result.failed.map(id => byId.get(id)?.name || 'Unknown')
    return (
      <div style={{ ...quietCard, padding: 18 }} aria-live="polite">
        <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--text)' }}>{result.sent ? `Sent to ${result.sent} ${result.sent === 1 ? 'student' : 'students'}` : 'Nothing was sent'}</div>
        {result.skipped > 0 && <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', marginTop: 6 }}>{result.skipped} had no usable email address and were skipped.</div>}
        {result.failed.length > 0 && (
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--coralT)', marginTop: 6 }}>
            Could not reach {result.failed.length}: {failedNames.slice(0, 8).join(', ')}{failedNames.length > 8 ? ` and ${failedNames.length - 8} more` : ''}.
          </div>
        )}
        {result.stopped && <Banner tone="coral" title="Sending stopped early">{result.stopped}{result.notTried > 0 ? ` ${result.notTried} ${result.notTried === 1 ? 'student was' : 'students were'} not tried.` : ''}</Banner>}
        {result.remaining != null && !result.stopped && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 8 }}>Google will let this sending account send about {result.remaining} more {result.remaining === 1 ? 'email' : 'emails'} today.</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          {result.failed.length > 0 && <Btn tone="blue" small onClick={retryFailed}>Write again for the {result.failed.length} who failed</Btn>}
          <Btn small onClick={() => { setResult(null); setPhase('write') }}>Write another</Btn>
        </div>
      </div>
    )
  }

  const emails = chosen.map(s => s.email).filter(Boolean)
  const mailto = `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message.replace(/\{name\}/gi, 'there'))}`

  return (
    <>
      {!mentor.canBroadcast && (
        <Banner tone="amber" title="Sending from ELLTPulse is not set up yet">
          You can still write your message here and copy it, or open it in your email app. To send straight from ELLTPulse, set up the mailer script (see Setup on the Today tab) and add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.
        </Banner>
      )}

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>1. Who is it for?</h2>
        <div role="group" aria-label="Choose a group" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {SEGMENTS.map(g => (
            <button key={g.key} type="button" aria-pressed={segment === g.key} onClick={() => pickSegment(g)} style={pill(segment === g.key)}>
              {g.label} <span style={{ opacity: 0.75 }}>{counts[g.key]}</span>
            </button>
          ))}
          {picked.size > 0 && <button type="button" onClick={() => { setPicked(new Set()); setSegment(null) }} style={{ ...pill(false), border: '2px solid transparent' }}>Clear</button>}
        </div>
        <details style={{ ...quietCard, padding: '8px 12px' }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>{chosen.length} selected. Choose people one by one</summary>
          <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, maxHeight: 280, overflowY: 'auto' }}>
            {students.map(s => (
              <li key={s.id}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 2px', cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                  <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} style={{ width: 18, height: 18 }} />
                  <Avatar name={s.name} avatar={s.avatar} size={26} />
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                  {!s.email && <span style={{ fontSize: 11, color: 'var(--textM)' }}>no email</span>}
                </label>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>2. What do you want to say?</h2>
        <div role="group" aria-label="Starting points" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {STARTERS.map(st => <button key={st.label} type="button" onClick={() => startWith(st)} style={pill(false)}>{st.label}</button>)}
        </div>
        <label htmlFor="bc-subject" style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>Subject</label>
        <input id="bc-subject" value={subject} maxLength={120} onChange={e => setSubject(e.target.value)} style={{ ...fieldStyle, margin: '4px 0 10px' }} />
        <label htmlFor="bc-message" style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>Message</label>
        <textarea id="bc-message" value={message} maxLength={3000} rows={7} onChange={e => setMessage(e.target.value)} style={{ ...fieldStyle, margin: '4px 0 4px', resize: 'vertical', lineHeight: 1.55 }} />
        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)' }}>Type {'{name}'} and each student's first name is filled in. {message.length}/3000</div>
      </section>

      {message.trim() && chosen.length > 0 && (
        <section style={{ marginBottom: 20 }}>
          <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>3. Preview</h2>
          <div style={{ ...quietCard, padding: '12px 14px' }}>
            <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{subject || '(no subject)'}</div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--textD)', whiteSpace: 'pre-wrap', lineHeight: 1.6, marginTop: 6, overflowWrap: 'anywhere' }}>{preview}</div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--textM)', marginTop: 8 }}>As {firstName(chosen[0].name)} will see it.</div>
          </div>
          <details onToggle={e => setShowEmail(e.currentTarget.open)} style={{ ...quietCard, padding: '8px 12px', marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>See how it will look in their inbox</summary>
            {showEmail && mentor.canBroadcast && (
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.5, marginTop: 8 }}>
                It arrives from “{mentor.signName ? `${mentor.signName} via ELLTPulse` : 'ELLTPulse'}”.{mentor.replyTo ? ` When a student replies, it goes to ${mentor.replyTo}.` : ''}
              </div>
            )}
            {showEmail && (
              <iframe title="How the email will look" sandbox="" srcDoc={emailHtml}
                style={{ display: 'block', width: '100%', height: 560, marginTop: 10, border: '1.5px solid var(--border)', borderRadius: 12, background: '#EEF2F7' }} />
            )}
          </details>
        </section>
      )}

      {phase === 'confirm' ? (
        <Banner tone="blue" title={`Send "${subject.trim()}" to ${chosen.length} ${chosen.length === 1 ? 'student' : 'students'}?`}
          action={<div style={{ display: 'flex', gap: 8 }}><Btn tone="green" small onClick={send}><Send size={14} aria-hidden="true" /> Yes, send now</Btn><Btn small onClick={() => setPhase('write')}>Go back</Btn></div>}>
          Emails cannot be taken back once they are sent.
        </Banner>
      ) : (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {mentor.canBroadcast ? (
            <Btn tone="green" disabled={!ready} onClick={() => setPhase('confirm')}><Send size={15} aria-hidden="true" /> Review and send{chosen.length ? ` to ${chosen.length}` : ''}</Btn>
          ) : (
            <>
              <Btn tone="blue" disabled={!message.trim()} onClick={() => copy('msg', message)}>{copied === 'msg' ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy message</>}</Btn>
              <Btn disabled={!emails.length} onClick={() => copy('addr', emails.join(', '))}>{copied === 'addr' ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy {emails.length || ''} addresses</>}</Btn>
              {emails.length > 0 && mailto.length < 1900 && <Btn href={mailto}><Mail size={15} aria-hidden="true" /> Open in email app</Btn>}
            </>
          )}
          {!ready && mentor.canBroadcast && <span style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 700 }}>Choose who it is for, then add a subject and a message.</span>}
        </div>
      )}
      {mentor.canBroadcast && phase !== 'confirm' && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Btn small disabled={!subject.trim() || !message.trim() || test.busy} onClick={() => sendTest('message')}><Mail size={14} aria-hidden="true" /> {test.busy ? 'Sending...' : 'Send myself a test'}</Btn>
          </div>
          <details style={{ marginTop: 10 }}>
            <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 800, color: 'var(--textM)' }}>Samples of the automatic emails (sent only to you)</summary>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
              <Btn small tone="quiet" disabled={test.busy} onClick={() => sendTest('reminder', { kind: 'reminder' })}>Daily plan reminder</Btn>
              <Btn small tone="quiet" disabled={test.busy} onClick={() => sendTest('welcome', { kind: 'welcome' })}>Welcome</Btn>
              <Btn small tone="quiet" disabled={test.busy} onClick={() => sendTest('weekly', { kind: 'weekly' })}>Weekly summary</Btn>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
              <label htmlFor="bc-comeback" style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>Come-back note:</label>
              <select id="bc-comeback" value={comeBack} onChange={e => setComeBack(e.target.value)} style={{ ...fieldStyle, width: 'auto', padding: '7px 10px', fontSize: 12.5 }}>
                {COME_BACK_SAMPLES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <Btn small tone="quiet" disabled={test.busy} onClick={() => sendTest('nudge', COME_BACK_SAMPLES.find(c => c.key === comeBack).body)}>Send sample</Btn>
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', marginTop: 8, lineHeight: 1.5 }}>
              Made-up details, marked as a sample, and always sent only to your own address. Students get these automatically: the welcome once, come-back notes after a pause in practice, and a summary on Mondays.
            </div>
          </details>
          {test.note && <div role="status" style={{ fontSize: 12, fontWeight: 700, marginTop: 8, lineHeight: 1.5, color: test.note.tone === 'ok' ? 'var(--greenT)' : 'var(--coralT)' }}>{test.note.text}</div>}
        </div>
      )}
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', marginTop: 12, lineHeight: 1.5 }}>
        Sent in batches of {BATCH}. ELLTPulse stops at 150 emails a day, and Google may allow your sending account fewer.
      </div>
    </>
  )
}
