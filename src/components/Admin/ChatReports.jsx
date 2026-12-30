// Chat between friends as the owner sees it: the reports students sent about a friend's messages (each with the copy of the last messages that
// came with it), and who chat has been turned off for (docs/CHAT.md). The team never reads anyone's chat: only what a student reports is here.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, MessageCircle } from 'lucide-react'
import { callAdmin, failureText, useAdminData } from '../../lib/adminApi'
import { Avatar, Banner, Btn, Card, Chip, Empty, Head, Kpi, Loaded, LinkBtn, When, useAdmin } from './ui'

const word = (n, one, many) => `${n} ${n === 1 ? one : many}`

export default function ChatReports() {
  const state = useAdminData('chat')
  return (
    <div style={{ marginTop: 30 }}>
      <Head title="Chat between friends" state={state} sub="Messages students have reported, and who chat is turned off for." />
      <Loaded state={state} label="Looking at chat">{d => <ChatBody d={d} state={state} />}</Loaded>
    </div>
  )
}

/** One line of the copy that came with a report. The student who was reported is marked so the owner can see what the report is about. */
function Line({ m, name }) {
  const theirs = m.who === 'target'
  return (
    <li style={{ padding: '7px 10px', borderRadius: 10, background: theirs ? 'var(--coralBg)' : 'var(--bg3)', borderLeft: `4px solid ${theirs ? 'var(--coral)' : 'var(--border)'}`, listStyle: 'none' }}>
      <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--textM)' }}>
        {name}{theirs ? ' (the student who was reported)' : ''}{m.at ? <>, <When at={m.at} /></> : null}
      </div>
      <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.5, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{m.text}</div>
    </li>
  )
}

export function ChatBody({ d, state = null }) {
  const { level } = useAdmin()
  const canAct = level === 'owner'
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)               // { tone, text }
  const [ask, setAsk] = useState('')                 // the report whose "turn chat off" is waiting for "yes"

  if (d.missing) {
    return (
      <Banner tone="amber" title="Chat is not turned on yet" action={<LinkBtn small to="/admin/system">Open System</LinkBtn>}>
        It keeps its messages, who has switched it on and the reports in a few small tables. The System screen has the one step, once, after the friends step.
      </Banner>
    )
  }

  async function run(key, action, params, done) {
    setBusy(key); setMsg(null); setAsk('')
    const res = await callAdmin(action, params)
    setBusy('')
    if (!res.ok) { setMsg({ tone: 'coral', text: failureText(res) }); state?.reload(); return }
    setMsg({ tone: 'green', text: res.logged === false ? `${done} (the history table is not set up, so this was not written down.)` : done })
    state?.reload()
  }

  const t = d.totals
  const waiting = d.reports.length

  return (
    <>
      {!d.on && <Banner tone="amber" title="Chat is switched off for everyone">CHAT is set to "off" in your hosting settings, so students cannot send or read messages. Nothing is deleted. Remove that setting (or set it to "on") and deploy again to open it.</Banner>}
      {msg && <Banner tone={msg.tone} title={msg.tone === 'green' ? 'Done' : 'Could not do that'}>{msg.text}</Banner>}
      {!canAct && (waiting > 0 || t.banned > 0) && <Banner tone="amber" title="View only">Only the people in ADMIN_EMAILS can close a report or turn chat off.</Banner>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}>
        <Kpi value={waiting} label="Chat reports" tone={waiting ? 'bad' : 'good'} sub={waiting ? 'Waiting for you' : 'Nothing waiting'} />
        <Kpi value={t.banned} label="Chat turned off" sub="By you" />
      </div>

      <section aria-labelledby="ch-reports" style={{ marginBottom: 18 }}>
        <h3 id="ch-reports" style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>Reported messages</h3>
        {waiting === 0
          ? <Empty icon={MessageCircle} title="No chat reports waiting">When a student reports a friend's messages, the report is listed here with a copy of the last messages. You never see a chat that was not reported.</Empty>
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {d.reports.map(r => {
                const target = r.target, reporter = r.reporter
                const targetName = r.names.target || target.nickname
                const reporterName = r.names.reporter || reporter.nickname
                const key = `ask:${r.id}`
                return (
                  <Card key={r.id}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Avatar name={targetName} size={40} />
                      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                        <div style={{ fontWeight: 900, fontSize: 15, color: 'var(--text)', overflowWrap: 'anywhere', lineHeight: 1.3 }}>{targetName}</div>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                          <Chip tone="amber">{r.reasonLabel}</Chip>
                          {target.removed && <Chip tone="coral">Removed from the league</Chip>}
                          {!target.pid && <Chip>Left the league</Chip>}
                        </div>
                      </div>
                      {target.userId && target.pid && <Link to={`/admin/users/${target.userId}`} style={{ fontSize: 13, fontWeight: 800, color: 'var(--blueT)' }}>See person</Link>}
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', marginTop: 8 }}>
                      Reported by {reporterName} <When at={r.at} />. The student who was reported is never told who reported them.
                    </div>
                    {r.messages.length === 0
                      ? <p style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--textM)', margin: '8px 0 0' }}>No copy of the messages came with this report.</p>
                      : (
                        <ul aria-label={`Copy of the last messages in the chat between ${reporterName} and ${targetName}`} style={{ margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {r.messages.map((m, i) => <Line key={i} m={m} name={m.who === 'target' ? targetName : reporterName} />)}
                        </ul>
                      )}
                    {canAct && (
                      <>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                          {target.pid && <Btn small tone="blue" disabled={!!busy} aria-label={`Turn chat off for ${targetName}`} onClick={() => setAsk(ask === key ? '' : key)}>Turn chat off for them</Btn>}
                          <Btn small disabled={!!busy} aria-label={`Close this report about ${targetName} and do nothing else`} onClick={() => run(`close:${r.id}`, 'chat_dismiss', { id: r.id }, `Closed the report about ${targetName}.`)}>
                            {busy === `close:${r.id}` ? 'Saving...' : 'Close report'}
                          </Btn>
                        </div>
                        {ask === key && (
                          <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: 12, background: 'var(--amberBg)', border: '2px solid var(--amber)', marginTop: 8 }}>
                            <span style={{ flex: '1 1 220px', fontSize: 12.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.5 }}>
                              Turn chat off for {targetName}? They cannot send or read messages any more, and every open report about them is closed. They stay friends. You can give chat back later, and they must then switch it on again themselves.
                            </span>
                            <Btn small tone="blue" onClick={() => run(`ban:${r.id}`, 'chat_ban', { pid: target.pid, on: true }, `Chat is off for ${targetName}.`)}>Yes, turn it off</Btn>
                            <Btn small onClick={() => setAsk('')}>Cancel</Btn>
                          </div>
                        )}
                      </>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
      </section>

      <section aria-labelledby="ch-off" style={{ marginBottom: 18 }}>
        <h3 id="ch-off" style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>Chat turned off by you</h3>
        {d.banned.length === 0
          ? <Empty icon={Ban} title="Chat is on for everyone who chose it">When you turn chat off for a student after a report, they are listed here so you can give it back.</Empty>
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {d.banned.map(p => (
                <div key={p.pid} style={{ border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', borderRadius: 14, background: 'var(--bg2)', padding: '10px 12px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Avatar name={p.nickname} size={36} />
                  <div style={{ flex: '1 1 190px', minWidth: 0, fontWeight: 900, fontSize: 14, color: 'var(--text)', overflowWrap: 'anywhere' }}>{p.nickname}</div>
                  <Link to={`/admin/users/${p.userId}`} style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--blueT)' }}>See person</Link>
                  {canAct && (
                    <Btn small disabled={!!busy} aria-label={`Give chat back to ${p.nickname}`} onClick={() => run(`back:${p.pid}`, 'chat_ban', { pid: p.pid, on: false }, `${p.nickname} can switch chat on again.`)}>
                      {busy === `back:${p.pid}` ? 'Saving...' : 'Give chat back'}
                    </Btn>
                  )}
                </div>
              ))}
            </div>
          )}
      </section>

      <Card title="What you can do here">
        <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.7 }}>
          <li>Chat is between friends only, and a student has to switch it on first. You cannot read a chat. You only see what a student reports: a copy of the last messages in that chat, kept with the report.</li>
          <li><strong>Turn chat off for them</strong> stops that student from sending or reading messages. Their friendships stay. Use it for someone who is rude, sends spam or asks for personal details.</li>
          <li><strong>Close report</strong> closes it without doing anything to the student, for a report that was a mistake.</li>
          <li><strong>Give chat back</strong> lets the student switch chat on again. It stays off until they choose.</li>
          <li>To stop everything for a while, set CHAT to "off" in your hosting settings. Nothing is deleted.</li>
          <li>A report is deleted with the account of either student. Everything you do here is written to the history on the System screen.</li>
        </ul>
      </Card>
    </>
  )
}
