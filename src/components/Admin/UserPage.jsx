// One person: who they are, what they did, and (for the owner) what can be done about their account.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, Gift, Mail, Trash2, UserCheck } from 'lucide-react'
import { callAdmin, failureText, useAdminData } from '../../lib/adminApi'
import { sameEmail } from '../../lib/account'
import { Avatar, Banner, Btn, Card, Chip, Facts, FlagChip, LinkBtn, Loaded, PersonChips, When, fieldStyle, fmtDay, logWords } from './ui'

const PROVIDER_WORDS = { email: 'Email and password', google: 'Google', facebook: 'Facebook', apple: 'Apple', github: 'GitHub' }
const providerWords = p => PROVIDER_WORDS[p] || (p ? String(p).replace(/^./, c => c.toUpperCase()) : 'Email and password')
const back = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800, color: 'var(--blueT)', textDecoration: 'none', marginBottom: 10 }

export default function UserPage() {
  const { id } = useParams()
  return <Person key={id} id={id} />            // a new person starts from nothing, so nothing of the last one is ever on screen
}

function Person({ id }) {
  const state = useAdminData('user', { userId: id })
  const nav = useNavigate()
  return (
    <>
      <Link to="/admin/users" style={back}><ArrowLeft size={15} aria-hidden="true" /> People</Link>
      <Loaded state={state} label="Loading this person">{d => <UserBody d={d} state={state} onDeleted={() => nav('/admin/users', { replace: true })} />}</Loaded>
    </>
  )
}

const word = (n, one, many) => `${n} ${n === 1 ? one : many}`

function planWords(plan) {
  if (!plan) return 'No plan'
  const where = plan.state === 'active' ? `Day ${plan.dayNum} of ${plan.totalDays}` : plan.state === 'upcoming' ? 'Starts soon' : 'Finished'
  return `${where}. Reminder emails ${plan.reminders ? 'on' : 'off'}`
}
function examWords(exam) {
  if (!exam) return 'Not set'
  const when = exam.daysLeft < 0 ? 'passed' : exam.daysLeft === 0 ? 'today' : `in ${word(exam.daysLeft, 'day', 'days')}`
  return `${exam.type || 'Exam'} on ${exam.date} (${when})${exam.target ? `, aiming for ${exam.target}` : ''}`
}

export function UserBody({ d, state = null, onDeleted = () => {} }) {
  const a = d.account, det = d.details, st = d.student
  const canAct = d.level === 'owner' && !d.isSelf && !d.isStaff
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)             // { tone, text }
  const [ask, setAsk] = useState('')               // which action is waiting for "yes"
  const [typed, setTyped] = useState('')
  const [note, setNote] = useState('')
  const [all, setAll] = useState(false)

  async function run(action, extra, done) {
    setBusy(action); setMsg(null); setAsk('')
    const res = await callAdmin(action, { userId: a.id, ...extra })
    setBusy('')
    if (!res.ok) { setMsg({ tone: 'coral', text: failureText(res) }); return }
    if (action === 'delete') { onDeleted(); return }
    setMsg({ tone: 'green', text: res.logged === false ? `${done} (the history table is not set up, so this was not written down).` : `${done}.` })
    if (action === 'note') setNote('')
    state?.reload()
  }

  const cannotEmail = !a.confirmed ? 'has not confirmed their email address' : a.blocked ? 'is blocked' : a.emailOff ? 'turned off progress emails and news' : ''
  const notes = d.log.rows.filter(r => r.kind === 'note')
  const done = d.log.rows.filter(r => r.kind !== 'note')
  const shown = all ? d.history : d.history.slice(0, 12)
  const confirmRow = (key, text, yes, onYes) => ask === key && (
    <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: 12, background: 'var(--amberBg)', border: '2px solid var(--amber)', marginTop: 8 }}>
      <span style={{ flex: '1 1 220px', fontSize: 12.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.5 }}>{text}</span>
      <Btn small tone="blue" onClick={onYes}>{yes}</Btn>
      <Btn small onClick={() => setAsk('')}>Cancel</Btn>
    </div>
  )

  return (
    <>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <Avatar name={a.name} size={56} avatar={det.buddy} />
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: 'var(--text)', lineHeight: 1.25, overflowWrap: 'anywhere' }}>{a.name}</h2>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', overflowWrap: 'anywhere' }}>{a.email}</div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 }}><PersonChips p={a} />{d.isSelf && <Chip tone="blue">You</Chip>}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!cannotEmail && !a.staff && <LinkBtn small to={`/admin/email?person=${a.id}`}><Mail size={14} aria-hidden="true" /> Email this person</LinkBtn>}
          <LinkBtn small to={`/mentor/students/${a.id}`}>Open in mentor tools</LinkBtn>
          {state && <Btn small onClick={state.reload} disabled={state.status === 'refreshing'}>Refresh</Btn>}
        </div>
      </div>
      {cannotEmail && !a.staff && <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', margin: '0 0 12px' }}>This person cannot be emailed: they {cannotEmail}.</p>}
      {msg && <Banner tone={msg.tone} title={msg.tone === 'green' ? 'Done' : 'Could not do that'}>{msg.text}</Banner>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Card title="Account">
            <Facts items={[
              ['Joined', <>{fmtDay(a.joinedAt)}, <When at={a.joinedAt} /></>],
              ['Last signed in', <When at={a.lastSignInAt} />],
              ['Last practised', a.practised ? <When at={a.lastActiveAt} /> : a.joinedDays != null && a.joinedDays < 30 ? 'Not yet' : 'No practice in the last 30 days'],
              ['Practice, 30 days', a.attempts ? `${word(a.attempts, 'time', 'times')} on ${word(a.activeDays, 'day', 'days')}` : 'None'],
              ['Signed up with', (det.providers || []).map(providerWords).join(', ') || providerWords(a.provider)],
              ['Email address', a.confirmed ? `Confirmed${det.confirmedAt ? ` ${fmtDay(det.confirmedAt)}` : ''}` : 'Not confirmed yet'],
              a.blocked && ['Blocked', 'Cannot sign in'],
              ['Full course', a.course === 'paid' ? `Paid${det.unlock?.at ? ` ${fmtDay(det.unlock.at)}` : ''}` : a.course === 'gift' ? `Gifted${det.unlock?.at ? ` ${fmtDay(det.unlock.at)}` : ''}` : 'No'],
              ['Progress emails and news', a.emailOff ? `Turned off${det.emailOffAt && det.emailOffAt !== 'yes' ? ` on ${det.emailOffAt}` : ''}` : 'On'],
              ['Welcome email', det.welcomedAt ? 'Sent' : 'Not sent yet'],
              ['Study plan', planWords(st.plan)],
              ['Streak', `${word(st.streak, 'day', 'days')}. Longest ${word(st.longest, 'day', 'days')}`],
              ['Exam', examWords(st.exam)],
              det.mentorNote && ['Mentor note', [det.mentorNote.focus, det.mentorNote.note].filter(Boolean).join(': ')],
            ]} />
            {st.flags.length > 0 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 10 }} aria-label="What the mentor tools notice">
                {st.flags.slice(0, 6).map(f => <FlagChip key={f.key} flag={f} />)}
              </div>
            )}
          </Card>

          <Card title="Recent practice" hint={d.history.length ? `${word(d.history.length, 'saved result', 'saved results')}, newest first` : undefined}>
            {d.history.length === 0
              ? <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--textM)', padding: '8px 0' }}>No saved practice yet.</div>
              : shown.map((r, i) => (
                  <div key={`${r.at}${i}`} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', padding: '7px 0', borderTop: i ? '1px solid var(--border)' : 'none' }}>
                    <span style={{ flex: '1 1 180px', fontSize: 13, fontWeight: 700, color: 'var(--text)', overflowWrap: 'anywhere' }}>{r.what.replace(/^a /, '').replace(/^./, c => c.toUpperCase())}{r.title ? `: ${r.title}` : ''}</span>
                    {r.score && <Chip tone="blue">{r.score}</Chip>}
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}><When at={r.at} /></span>
                  </div>
                ))}
            {d.history.length > 12 && <div style={{ paddingTop: 8 }}><Btn small onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${d.history.length}`}</Btn></div>}
          </Card>

          {d.work.length > 0 && (
            <Card title="Writing and speaking" hint="The student's own words and the feedback they were given.">
              {d.work.map((w, i) => (
                <details key={`${w.at}${i}`} style={{ borderTop: i ? '1px solid var(--border)' : 'none', padding: '8px 0' }}>
                  <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>
                    {w.title || (w.skill === 'speaking' ? 'Speaking' : 'Writing')}{w.band != null ? `, band ${w.band}` : ''} <span style={{ fontWeight: 700, color: 'var(--textM)' }}>(<When at={w.at} />)</span>
                  </summary>
                  {w.text && <p style={{ whiteSpace: 'pre-wrap', fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.6, margin: '8px 0 0', overflowWrap: 'anywhere' }}>{w.text}</p>}
                  {w.feedback && <p style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.6, margin: '8px 0 0', overflowWrap: 'anywhere' }}><strong style={{ color: 'var(--text)' }}>Feedback:</strong> {w.feedback}</p>}
                </details>
              ))}
            </Card>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Card title="What you can do" hint={d.isSelf ? 'This is your own account, so it is left alone here.' : d.isStaff ? 'This is a staff account (an admin or a mentor), so it cannot be changed here. Take it off the list in your hosting settings first.' : d.level !== 'owner' ? 'You can look around, but only the people in ADMIN_EMAILS can change an account.' : undefined}>
            {canAct && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ flex: '1 1 180px', fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5 }}>{a.blocked ? 'This person cannot sign in.' : 'Stops them signing in. Their results are kept.'}</span>
                    {a.blocked
                      ? <Btn small disabled={!!busy} onClick={() => run('unblock', {}, 'Unblocked. They can sign in again')}><UserCheck size={14} aria-hidden="true" /> Unblock</Btn>
                      : <Btn small disabled={!!busy} onClick={() => setAsk('block')}><Ban size={14} aria-hidden="true" /> Block</Btn>}
                  </div>
                  {confirmRow('block', `Block ${a.name}? They are signed out and cannot sign in until you unblock them.`, 'Yes, block', () => run('block', {}, 'Blocked'))}
                </div>

                {!a.confirmed && (
                  <div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ flex: '1 1 180px', fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5 }}>They never opened the confirmation email.</span>
                      <Btn small disabled={!!busy} onClick={() => setAsk('confirm')}>Mark as confirmed</Btn>
                    </div>
                    {confirmRow('confirm', 'Only do this if you know the address is theirs. It lets them sign in without the email.', 'Yes, confirm', () => run('confirm', {}, 'Marked as confirmed'))}
                  </div>
                )}

                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ flex: '1 1 180px', fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5 }}>
                      {a.course === 'paid' ? 'This person paid for the full course.' : a.course === 'gift' ? 'You gave them the full course.' : 'Opens every Learn unit for them, free.'}
                    </span>
                    {a.course === 'gift' && <Btn small disabled={!!busy} onClick={() => setAsk('revoke')}>Take it back</Btn>}
                    {!a.course && <Btn small disabled={!!busy} onClick={() => run('gift', {}, 'The full course is now open for them')}><Gift size={14} aria-hidden="true" /> Give the full course</Btn>}
                  </div>
                  {confirmRow('revoke', 'Take the gifted course back? Their finished lessons are kept.', 'Yes, take it back', () => run('revoke', {}, 'The gift is taken back'))}
                </div>
              </div>
            )}
          </Card>

          <Card title="Private notes" hint="Only admins see these. They are never shown to the student.">
            {d.log.missing
              ? <Banner tone="amber" title="One small setup step first" action={<LinkBtn small to="/admin/system">Open System</LinkBtn>}>Notes and history are kept in a table that has not been created yet. System shows the one thing to copy.</Banner>
              : (
                <>
                  {d.level === 'owner' && (
                    <div style={{ marginBottom: 10 }}>
                      <label htmlFor="admin-note" style={{ position: 'absolute', left: -9999 }}>Write a note about this person</label>
                      <textarea id="admin-note" value={note} onChange={e => setNote(e.target.value.slice(0, 600))} rows={3} placeholder="For example: asked to switch emails back on" style={{ ...fieldStyle, resize: 'vertical', fontFamily: 'Nunito, sans-serif' }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--textM)' }}>{note.length}/600</span>
                        <Btn small tone="blue" disabled={!note.trim() || !!busy} onClick={() => run('note', { text: note }, 'Note saved')}>Save note</Btn>
                      </div>
                    </div>
                  )}
                  {notes.length === 0
                    ? <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--textM)' }}>No notes yet.</div>
                    : notes.map((n, i) => (
                        <div key={`${n.at}${i}`} style={{ borderTop: i ? '1px solid var(--border)' : 'none', padding: '8px 0' }}>
                          <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.55, overflowWrap: 'anywhere' }}>{n.detail?.text}</div>
                          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--textM)', marginTop: 2 }}>{n.admin}, <When at={n.at} /></div>
                        </div>
                      ))}
                </>
              )}
          </Card>

          {done.length > 0 && (
            <Card title="What admins did about this person">
              {done.map((r, i) => (
                <div key={`${r.at}${i}`} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', padding: '6px 0', borderTop: i ? '1px solid var(--border)' : 'none', fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                  <span style={{ flex: '1 1 160px' }}>{logWords(r.kind)}</span>
                  <span style={{ fontSize: 11.5, color: 'var(--textM)' }}>{r.admin}, <When at={r.at} /></span>
                </div>
              ))}
            </Card>
          )}

          {canAct && (
            <Card title="Delete this account" hint="Removes the account, every result and the study plan for good. It cannot be undone. Use it when someone asks you to remove their data." style={{ borderColor: 'var(--coral)' }}>
              <label htmlFor="admin-delete" style={{ display: 'block', fontSize: 12.5, fontWeight: 900, color: 'var(--text)', marginBottom: 5 }}>Type their email address to confirm</label>
              <input id="admin-delete" type="email" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} placeholder={a.email} style={fieldStyle} />
              <div style={{ marginTop: 8 }}>
                <Btn small disabled={!sameEmail(typed, a.email) || !!busy} onClick={() => run('delete', { confirm: typed }, 'Deleted')}
                  style={sameEmail(typed, a.email) ? { background: 'var(--coral)', borderColor: 'var(--coral)', borderBottomColor: 'var(--coralT)', color: '#fff' } : undefined}>
                  <Trash2 size={14} aria-hidden="true" /> Delete for good
                </Btn>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}
