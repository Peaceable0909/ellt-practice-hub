// Write to the people who have an account: news, a thank-you, a nudge. Preview first, send yourself a test, then send in batches.
// The server decides who may receive it (api/admin.js checks every person again); this screen only asks.
import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarClock, Send } from 'lucide-react'
import { callAdmin, failureText, useAdminData } from '../../lib/adminApi'
import { AUDIENCES, GROUP_SETS, campaignId, isAudience } from '../../lib/adminInsights'
import { BUTTON_PAGES, announcementEmail, cleanButtonLabel } from '../../lib/email/announcement'
import { SCHEDULE_PROBLEMS, fromLocalInput, scheduleTime, suggestedTime, timeProblem, toLocalInput } from '../../lib/adminSchedule'
import { Banner, Btn, Card, Chip, Empty, Field, Head, LinkBtn, Loaded, When, fieldStyle, fmtTime, useAdmin } from './ui'
import { Digest, WhenPicker, Waiting, finishWords } from './Schedule'

const BATCH = 25
const LIMITS = { subject: 120, message: 3000 }
const people = n => `${n} ${n === 1 ? 'person' : 'people'}`

/** What the email will look like. The frame is sandboxed: nothing in it can run or open anything. */
export function Preview({ subject, message, button, replyable = true }) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://elltpulse.com'
  const html = useMemo(() => announcementEmail({
    subject: subject.trim() || 'Your subject goes here', message: message.trim() || 'Your message goes here.\n\nWrite it the way you would speak to one student.',
    name: 'Amina Yusuf', origin, replyable, unsubscribeUrl: `${origin}/api/email?a=off`, button,
  }).html, [subject, message, button, replyable, origin])
  return <iframe title="Preview of the email" sandbox="" srcDoc={html} style={{ display: 'block', width: '100%', height: 740, border: '2px solid var(--border)', borderRadius: 14, background: '#fff' }} />
}

export default function Email() {
  const state = useAdminData('email_audiences')
  const history = useAdminData('email_history')
  const queue = useAdminData('schedule_list')
  const digest = useAdminData('digest_get')
  const reloadAll = () => { state.reload(); history.reload(); queue.reload() }
  return (
    <>
      <Head title="Email" state={{ ...state, reload: reloadAll }} sub="Write to people who have an account. Everyone gets a way to stop, and people who stopped are skipped." />
      <Loaded state={state} label="Counting who can be reached">
        {d => <Compose mail={d.mail} audiences={d.audiences} queue={queue.data} onSent={() => { history.reload(); state.reload() }} onScheduled={() => { queue.reload(); history.reload() }} />}
      </Loaded>
      {queue.data && <Waiting d={queue.data} onChange={() => { queue.reload(); history.reload() }} />}
      <section style={{ marginTop: 22 }}><Digest state={digest} /></section>
      <History state={history} />
    </>
  )
}

/** `queue` is what the server said about sending later ({ ready, missing, jobs }), or null until it has answered. */
export function Compose({ mail, audiences, queue = null, onSent = () => {}, onScheduled = () => {} }) {
  const admin = useAdmin()
  const [sp] = useSearchParams()
  const person = /^[0-9a-f-]{36}$/i.test(sp.get('person') || '') ? sp.get('person') : ''
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [useButton, setUseButton] = useState(false)
  const [page, setPage] = useState(BUTTON_PAGES[0].path)
  const [label, setLabel] = useState('')
  const [audience, setAudience] = useState(isAudience(sp.get('audience')) ? sp.get('audience') : '')
  const [stage, setStage] = useState('edit')              // edit | confirm | sending | scheduling | done | scheduled
  const [when, setWhen] = useState(sp.get('when') === 'later' ? 'later' : 'now')   // now | later
  const [at, setAt] = useState(() => toLocalInput(suggestedTime()))
  const [booked, setBooked] = useState(null)               // { item, capped } or { error }
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [result, setResult] = useState(null)
  const [test, setTest] = useState(null)                  // { busy } or { tone, text }
  const stop = useRef(false)

  const owner = admin.level === 'owner'
  const mailOn = !!mail.configured
  const group = audiences.find(a => a.key === audience)
  const recipients = person ? 1 : group ? group.count : 0
  const button = useButton && cleanButtonLabel(label) ? { label: cleanButtonLabel(label), path: page } : null
  const ready = !!subject.trim() && !!message.trim() && (!useButton || !!cleanButtonLabel(label))
  const later = when === 'later' && !person
  const problem = later ? timeProblem(at) : 'ok'
  const planned = later && problem === 'ok' ? scheduleTime(fromLocalInput(at)).at : null
  const working = stage === 'sending' || stage === 'scheduling'
  const blocked = !mailOn ? 'Email is not set up yet.' : !owner ? 'Only the owner can send to people.' : !ready ? 'Write a subject and a message first.' : !recipients ? (person ? '' : 'Choose who to write to.')
    : later && !queue ? 'Checking that sending later is ready.' : later && queue.missing ? 'Run the one-time setup first.' : later && problem !== 'ok' ? SCHEDULE_PROBLEMS[problem] : ''

  async function sendTest() {
    setTest({ busy: true })
    const res = await callAdmin('email_test', { subject, message, button })
    if (!res.ok) setTest({ tone: 'coral', text: failureText(res) })
    else if (res.problemMessage) setTest({ tone: 'amber', text: res.problemMessage })
    else setTest({ tone: 'green', text: `A test was sent to ${res.to}. It can take a minute to arrive. Check the spam folder too.` })
  }

  async function schedule() {
    setStage('scheduling'); setBooked(null); setTest(null)
    const res = await callAdmin('schedule_create', { audience, subject, message, button, sendAt: new Date(fromLocalInput(at)).toISOString() })
    if (!res.ok) { setBooked({ error: failureText(res) }); setStage('edit'); return }
    setBooked({ item: res.item, capped: !!res.capped })
    setStage('scheduled'); onScheduled()
  }

  async function send(only = null) {
    stop.current = false
    setStage('sending'); setResult(null); setTest(null)
    const campaign = await campaignId([subject.trim(), message.trim(), button?.label || '', button?.path || ''])
    const out = { sent: 0, duplicates: 0, failed: [], skipped: 0, problem: '', error: '', stopped: false, total: 0 }
    let ids = only
    if (!ids && person) ids = [person]
    if (!ids) {
      const found = await callAdmin('email_ids', { audience })
      if (!found.ok) { out.error = failureText(found); setResult(out); setStage('done'); return }
      ids = found.ids
    }
    out.total = ids.length
    setProgress({ done: 0, total: ids.length })
    for (let i = 0; i < ids.length; i += BATCH) {
      if (stop.current) { out.stopped = true; break }
      const chunk = ids.slice(i, i + BATCH)
      const res = await callAdmin('email_send', { userIds: chunk, subject, message, button, campaign, audience: person ? 'custom' : audience })
      if (!res.ok) { out.error = failureText(res); break }
      out.sent += res.sent - (res.duplicates || 0)
      out.duplicates += res.duplicates || 0
      out.skipped += res.skippedTotal || 0
      out.failed.push(...res.failed)
      setProgress({ done: Math.min(ids.length, i + chunk.length), total: ids.length })
      if (res.problem) { out.problem = res.problemMessage || res.problem; break }
    }
    setResult(out); setStage('done'); onSent()
  }

  const finished = stage === 'done' && result
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14, alignItems: 'start' }}>
      <div>
        {!mailOn && <Banner tone="amber" title="Email is not set up yet">Add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings. docs/EMAIL.md has the steps. You can still write and preview here.</Banner>}
        {mailOn && !owner && <Banner tone="amber" title="View only">You can write and send a test to yourself. Sending to people needs your address in ADMIN_EMAILS (see System).</Banner>}

        <Card>
          {person
            ? <Who id={person} />
            : (
              <Field label="Who is it for?" htmlFor="email-audience" hint={group ? `${people(group.count)} can be reached${group.total > group.count ? `. ${group.total - group.count} more are skipped: not confirmed, blocked or stopped the emails.` : '.'} ${group.hint}` : 'Only people who confirmed their address and have not turned emails off are written to.'}>
                <select id="email-audience" value={audience} onChange={e => setAudience(e.target.value)} disabled={working} style={fieldStyle}>
                  <option value="">Choose a group</option>
                  {GROUP_SETS.map(set => {
                    const here = audiences.filter(a => (a.set || AUDIENCES.find(x => x.key === a.key)?.set) === set.key)
                    return here.length ? <optgroup key={set.key} label={set.label}>{here.map(a => <option key={a.key} value={a.key}>{a.label}: {people(a.count)}</option>)}</optgroup> : null
                  })}
                </select>
              </Field>
            )}

          <Field label="Subject" htmlFor="email-subject" hint="It is also the big heading inside the email.">
            <input id="email-subject" value={subject} maxLength={LIMITS.subject} onChange={e => setSubject(e.target.value)} disabled={working} style={fieldStyle} placeholder="For example: Unit 8 is open" />
          </Field>
          <Field label="Message" htmlFor="email-message" hint={`Write {name} to put their first name. ${message.length}/${LIMITS.message}`}>
            <textarea id="email-message" value={message} maxLength={LIMITS.message} onChange={e => setMessage(e.target.value)} disabled={working} rows={9}
              placeholder={'Hi {name},\n\nA short, warm note. Say what is new and why it helps them.'} style={{ ...fieldStyle, resize: 'vertical', fontFamily: 'Nunito, sans-serif', lineHeight: 1.55 }} />
          </Field>

          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 800, color: 'var(--text)', marginBottom: 10 }}>
            <input type="checkbox" checked={useButton} onChange={e => { setUseButton(e.target.checked); if (e.target.checked && !label) setLabel('Open ELLTPulse') }} disabled={working} /> Add a button
          </label>
          {useButton && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <label style={{ flex: '1 1 150px', fontSize: 12.5, fontWeight: 800, color: 'var(--textM)' }}>Opens
                <select value={page} onChange={e => setPage(e.target.value)} style={{ ...fieldStyle, marginTop: 4 }}>{BUTTON_PAGES.map(p => <option key={p.path} value={p.path}>{p.label}</option>)}</select>
              </label>
              <label style={{ flex: '1 1 150px', fontSize: 12.5, fontWeight: 800, color: 'var(--textM)' }}>Words on the button
                <input value={label} maxLength={40} onChange={e => setLabel(e.target.value)} style={{ ...fieldStyle, marginTop: 4 }} />
              </label>
            </div>
          )}

          {!person && (stage === 'edit' || stage === 'confirm') && (
            <WhenPicker mode={when} onMode={setWhen} value={at} onValue={setAt} count={recipients} disabled={stage !== 'edit'} later={queue} />
          )}
          {booked?.error && stage === 'edit' && <Banner tone="coral" title="It was not scheduled">{booked.error}</Banner>}

          {stage === 'edit' && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Btn tone="blue" disabled={!!blocked} onClick={() => setStage('confirm')}>
                {later ? <CalendarClock size={15} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />} {later ? (recipients ? `Schedule for ${people(recipients)}` : 'Schedule it') : person ? 'Send to this person' : recipients ? `Send to ${people(recipients)}` : 'Send'}
              </Btn>
              <Btn disabled={!mailOn || !ready || test?.busy} onClick={sendTest}>{test?.busy ? 'Sending a test' : 'Send me a test'}</Btn>
              {blocked && <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>{blocked}</span>}
            </div>
          )}
          {test?.text && <Banner tone={test.tone} title={test.tone === 'green' ? 'Test sent' : 'Test not sent'}>{test.text}</Banner>}

          {stage === 'confirm' && (
            <div role="alert" style={{ border: '2px solid var(--amber)', background: 'var(--amberBg)', borderRadius: 14, padding: '12px 14px' }}>
              <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{later ? `Schedule "${subject.trim()}" for ${people(recipients)}?` : `Send "${subject.trim()}" to ${people(recipients)}?`}</div>
              {later
                ? (
                  <p style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.55, margin: '6px 0 10px' }}>
                    It goes out about {fmtTime(planned)}, your time{finishWords(recipients) ? `, and takes ${finishWords(recipients)} more to reach everyone` : ''}. The {people(recipients)} in this group are chosen now. You can cancel it from the list below until it starts. Check the preview first: after it starts, what has been sent cannot be taken back.
                  </p>
                )
                : (
                  <p style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.55, margin: '6px 0 10px' }}>
                    An email cannot be taken back. Check the preview first. It goes out in batches of {BATCH}, and you can stop at any time.
                    {typeof mail.allowance === 'number' && ` Google says about ${mail.allowance} emails are left in today's allowance${mail.allowance < recipients ? ', so the rest will wait: send this same email again tomorrow and nobody gets it twice' : ''}.`}
                    {typeof mail.allowance !== 'number' && recipients > 100 && ' A free Gmail account can send about 100 emails a day, a Google Workspace one about 1,500. If the limit is reached, send the same email again tomorrow: nobody gets it twice.'}
                  </p>
                )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Btn tone="blue" onClick={() => (later ? schedule() : send())}>{later ? 'Yes, schedule it' : 'Yes, send now'}</Btn>
                <Btn onClick={() => setStage('edit')}>Back to editing</Btn>
              </div>
            </div>
          )}

          {stage === 'sending' && (
            <div role="status" aria-live="polite">
              <div style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--text)', marginBottom: 6 }}>Sending: {progress.done} of {progress.total}</div>
              <div style={{ height: 12, borderRadius: 7, background: 'var(--bg3)', overflow: 'hidden', marginBottom: 10 }}>
                <div style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`, height: '100%', background: 'var(--green)', transition: 'width .3s' }} />
              </div>
              <Btn small onClick={() => { stop.current = true }}>Stop after this batch</Btn>
            </div>
          )}

          {stage === 'scheduling' && <div role="status" aria-live="polite" style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--text)' }}>Saving it for later...</div>}

          {stage === 'scheduled' && booked?.item && (
            <div>
              <div style={{ border: '2px solid var(--green)', background: 'var(--greenBg)', borderRadius: 14, padding: '12px 14px' }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>Scheduled</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.6, marginTop: 4 }}>
                  "{booked.item.subject}" goes out about {fmtTime(booked.item.at)}, your time, to {people(booked.item.people)}. It is in the list below, where you can cancel it until it starts.
                  {booked.capped && ' The group was larger than one email can hold, so only the first part is included.'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <Btn small onClick={() => { setStage('edit'); setBooked(null); setSubject(''); setMessage(''); setWhen('now') }}>Write another</Btn>
              </div>
            </div>
          )}

          {finished && (
            <div>
              {result.error && <Banner tone="coral" title="Sending stopped">{result.error} Send the same email again when it is fixed: nobody who already got it gets it twice.</Banner>}
              {result.problem && <Banner tone="amber" title="The email service paused sending">{result.problem} Send the same email again later: nobody who already got it gets it twice.</Banner>}
              {result.stopped && <Banner tone="amber" title="Stopped">You stopped it. Send the same email again to carry on: nobody who already got it gets it twice.</Banner>}
              <div style={{ border: `2px solid ${result.error || result.problem || result.stopped ? 'var(--amber)' : 'var(--green)'}`, background: result.error || result.problem || result.stopped ? 'var(--amberBg)' : 'var(--greenBg)', borderRadius: 14, padding: '12px 14px' }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{result.sent} sent</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.6, marginTop: 4 }}>
                  {result.duplicates > 0 && <div>{result.duplicates} already had this email, so they were not sent it again.</div>}
                  {result.skipped > 0 && <div>{result.skipped} skipped: not confirmed, blocked, or stopped the emails.</div>}
                  {result.failed.length > 0 && <div>{result.failed.length} could not be sent.</div>}
                  {result.total === 0 && !result.error && <div>Nobody could be reached in that group.</div>}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                {result.failed.length > 0 && <Btn small tone="blue" onClick={() => send(result.failed)}>Try the {result.failed.length} again</Btn>}
                <Btn small onClick={() => { setStage('edit'); setResult(null) }}>Write another</Btn>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div>
        <h3 style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>Preview</h3>
        <Preview subject={subject} message={message} button={button} replyable={!!mail.replyTo} />
        <p style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.55, marginTop: 8 }}>
          Shown with the name "Amina". Each person sees their own first name, and their own link to stop the emails.
          {!mail.replyTo && ' Replies are not promised, because EMAIL_REPLY_TO is not set.'}
        </p>
      </div>
    </div>
  )
}

/** "To: Name (address)" for an email aimed at one person. */
function Who({ id }) {
  const state = useAdminData('user', { userId: id })
  const a = state.data?.account
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 12.5, fontWeight: 900, color: 'var(--text)', marginBottom: 4 }}>Who is it for?</div>
      <div style={{ ...fieldStyle, background: 'var(--bg3)', fontSize: 13.5 }}>{a ? `${a.name} (${a.email})` : state.status === 'error' ? 'That person could not be found.' : 'Loading...'}</div>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', marginTop: 4 }}>
        {a && <Link to={`/admin/users/${id}`} style={{ color: 'var(--blueT)', fontWeight: 800 }}>Back to their page</Link>}
        {a && ' or '}<Link to="/admin/email" style={{ color: 'var(--blueT)', fontWeight: 800 }}>write to a group instead</Link>
      </div>
    </div>
  )
}

/** The emails that were sent, one line each. */
export function History({ state }) {
  return (
    <section style={{ marginTop: 22 }}>
      <h3 style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>Sent emails</h3>
      <Loaded state={state} label="Loading what was sent">
        {d => d.missing
          ? <Banner tone="amber" title="No record is kept yet" action={<LinkBtn small to="/admin/system">Open System</LinkBtn>}>Sending works without it, but the list of sent emails needs one small setup step. System shows what to copy.</Banner>
          : d.campaigns.length === 0
            ? <Empty title="Nothing sent yet">Emails you send appear here, one line each.</Empty>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {d.campaigns.map(c => (
                  <div key={c.campaign} style={{ border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', borderRadius: 16, background: 'var(--bg2)', padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)', overflowWrap: 'anywhere' }}>{c.subject}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>To {c.audience === 'custom' ? 'one person' : AUDIENCES.find(a => a.key === c.audience)?.label.toLowerCase() || 'a group'}. {c.by}, <When at={c.lastAt} /></div>
                    </div>
                    <Chip tone="green">{c.sent} sent</Chip>
                    {c.skipped > 0 && <Chip>{c.skipped} skipped</Chip>}
                    {c.failed > 0 && <Chip tone="coral">{c.failed} failed</Chip>}
                  </div>
                ))}
              </div>}
      </Loaded>
    </section>
  )
}
