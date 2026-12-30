// The weekly league as the owner sees it: who is in it, the names students have reported, and what can be done about a name
// (docs/LEAGUE.md). Students only ever see a nickname, a buddy picture and this week's XP; here the owner can also open the account
// behind a name, because a report has to be dealt with.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Flag, Search, Trophy } from 'lucide-react'
import { callAdmin, failureText, useAdminData } from '../../lib/adminApi'
import { LEAGUE_SQL } from '../../lib/leagueSql'
import { TIERS } from '../../lib/league'
import { Avatar, Banner, Btn, Card, Chip, Empty, Head, Kpi, Loaded, SqlSetup, When, fieldStyle, useAdmin } from './ui'
import ChatReports from './ChatReports'

const PAGE = 60
const word = (n, one, many) => `${n} ${n === 1 ? one : many}`

export default function League() {
  const state = useAdminData('league')
  return (
    <>
      <Head title="Weekly league" state={state} sub="Who is playing, and the names students have reported." />
      <Loaded state={state} label="Looking at the league">{d => <LeagueBody d={d} state={state} />}</Loaded>
      {state.data && !state.data.missing && <ChatReports />}
    </>
  )
}

/** The marks beside a name: only what is worth noticing. */
function Marks({ p }) {
  return (
    <>
      <Chip title="The league this student is in">{p.tierName}</Chip>
      {p.removed && <Chip tone="coral">Removed</Chip>}
      {p.resting && <Chip tone="amber" title="No XP for two weeks, so off the boards until they practise again">Resting</Chip>}
    </>
  )
}

export function LeagueBody({ d, state = null }) {
  const { level } = useAdmin()
  const canAct = level === 'owner'
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)               // { tone, text }
  const [ask, setAsk] = useState('')                 // where a removal is waiting for "yes" (the reported card or the list: the same name is in both)
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(PAGE)

  if (d.missing) {
    return (
      <>
        <Banner tone="amber" title="The weekly league is not turned on yet">It keeps its members, the week and the reports in a few small tables, and they are not created yet. One step, once, and students can join from the Today screen.</Banner>
        <SqlSetup sql={LEAGUE_SQL} title="Turn on the weekly league (one step, once)" intro="This creates the league's tables and one small function. It does not touch anything you already have, and it is safe to run twice." />
      </>
    )
  }

  async function run(kind, p, done) {
    setBusy(`${kind}:${p.pid}`); setMsg(null); setAsk('')
    const res = kind === 'dismiss' ? await callAdmin('league_dismiss', { pid: p.pid }) : await callAdmin('league_act', { op: kind, pid: p.pid })
    setBusy('')
    if (!res.ok) { setMsg({ tone: 'coral', text: failureText(res) }); state?.reload(); return }
    const text = typeof done === 'function' ? done(res) : done
    setMsg({ tone: 'green', text: res.logged === false ? `${text} (the history table is not set up, so this was not written down.)` : text })
    state?.reload()
  }

  const needle = q.trim().toLowerCase()
  const people = needle ? d.members.filter(p => p.nickname.toLowerCase().includes(needle)) : d.members
  const t = d.totals
  const waiting = d.reports.length
  const count = n => (d.more ? `${n}+` : String(n))

  const confirmRemove = (p, key) => ask === key && (
    <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: 12, background: 'var(--amberBg)', border: '2px solid var(--amber)', marginTop: 8 }}>
      <span style={{ flex: '1 1 220px', fontSize: 12.5, fontWeight: 700, color: 'var(--text)', lineHeight: 1.5 }}>
        Take {p.nickname} off every board? They cannot leave and come back, and the league is not shown to them again. You can bring them back at any time.
      </span>
      <Btn small tone="blue" onClick={() => run('remove', p, `${p.nickname} is off the boards.`)}>Yes, remove</Btn>
      <Btn small onClick={() => setAsk('')}>Cancel</Btn>
    </div>
  )

  // What the owner can do about one name. A viewer (a mentor, while ADMIN_EMAILS is not set) sees none of it.
  const actions = (p, { reported = false } = {}) => {
    if (!canAct) return null
    const key = `${reported ? 'report' : 'list'}:${p.pid}`
    return (
      <>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          {!p.removed && <Btn small tone={reported ? 'blue' : 'outline'} disabled={!!busy} aria-label={`Reset the name ${p.nickname}`} onClick={() => run('reset_name', p, res => `The name is now "${res.nickname}". They cannot change it for a week.`)}>
            {busy === `reset_name:${p.pid}` ? 'Resetting...' : 'Reset name'}
          </Btn>}
          {p.removed
            ? <Btn small disabled={!!busy} aria-label={`Bring ${p.nickname} back into the league`} onClick={() => run('restore', p, `${p.nickname} is back in the league.`)}>{busy === `restore:${p.pid}` ? 'Saving...' : 'Restore'}</Btn>
            : <Btn small disabled={!!busy} aria-label={`Remove ${p.nickname} from the league`} onClick={() => setAsk(ask === key ? '' : key)}>Remove from league</Btn>}
          {reported && <Btn small disabled={!!busy} aria-label={`Close the reports about ${p.nickname} and do nothing else`} onClick={() => run('dismiss', p, `Closed the reports about ${p.nickname}.`)}>{busy === `dismiss:${p.pid}` ? 'Saving...' : 'Dismiss reports'}</Btn>}
        </div>
        {confirmRemove(p, key)}
      </>
    )
  }

  return (
    <>
      {!d.on && <Banner tone="amber" title="The league is switched off">LEAGUE is set to "off" in your hosting settings, so students do not see it. Everyone below is kept. Remove that setting (or set it to "on") and deploy again to open it.</Banner>}
      {msg && <Banner tone={msg.tone} title={msg.tone === 'green' ? 'Done' : 'Could not do that'}>{msg.text}</Banner>}
      {!canAct && waiting > 0 && <Banner tone="amber" title="View only">Only the people in ADMIN_EMAILS can reset or remove a name.</Banner>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}>
        <Kpi value={count(t.members)} label="Students in the league" sub={d.more ? 'The newest are listed below' : undefined} />
        <Kpi value={waiting} label="Names reported" tone={waiting ? 'bad' : 'good'} sub={waiting ? `${word(t.reports, 'report', 'reports')} waiting` : 'Nothing waiting'} />
        <Kpi value={t.removed} label="Removed by you" />
        <Kpi value={`${d.open} of ${TIERS.length}`} label="Leagues open" sub="A new one opens for every 15 students" />
      </div>

      <section aria-labelledby="lg-reported" style={{ marginBottom: 18 }}>
        <h3 id="lg-reported" style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>Reported names</h3>
        {waiting === 0
          ? <Empty icon={Flag} title="No names waiting">When a student taps the flag next to a name, it is listed here with the reason.</Empty>
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {d.reports.map(p => (
                <Card key={p.pid}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Avatar name={p.nickname} size={44} avatar={p.avatar} />
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <div style={{ fontWeight: 900, fontSize: 15, color: 'var(--text)', overflowWrap: 'anywhere', lineHeight: 1.3 }}>{p.nickname}</div>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}><Marks p={p} /></div>
                    </div>
                    <Link to={`/admin/users/${p.userId}`} style={{ fontSize: 13, fontWeight: 800, color: 'var(--blueT)' }}>See person</Link>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                    <Chip tone="coral">{word(p.count, 'report', 'reports')}</Chip>
                    {p.reasons.map(r => <Chip key={r.id} tone="amber">{r.label}{r.count > 1 ? `, ${r.count} times` : ''}</Chip>)}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', marginTop: 6 }}>
                    First report <When at={p.firstAt} />{p.count > 1 ? <>, latest <When at={p.lastAt} /></> : null}. Who sent a report is not shown to the student, and not shown here either.
                  </div>
                  {actions(p, { reported: true })}
                </Card>
              ))}
            </div>
          )}
      </section>

      <section aria-labelledby="lg-members" style={{ marginBottom: 18 }}>
        <h3 id="lg-members" style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>
          Everyone in the league{d.members.length ? `, newest first` : ''}
        </h3>
        {d.members.length === 0
          ? <Empty icon={Trophy} title="Nobody has joined yet">Students join from the Weekly league card on their Today screen. They appear here as soon as they do.</Empty>
          : (
            <>
              <div style={{ position: 'relative', marginBottom: 10 }}>
                <Search size={16} aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--textM)' }} />
                <input type="search" value={q} onChange={e => { setQ(e.target.value); setShown(PAGE) }} placeholder="Find a league name" aria-label="Find a league name" autoComplete="off" style={{ ...fieldStyle, paddingLeft: 36 }} />
              </div>
              {people.length === 0
                ? <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>No league name has "{q.trim()}" in it{d.more ? ' (only the newest students are searched)' : ''}.</p>
                : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {people.slice(0, shown).map(p => (
                      <div key={p.pid} style={{ border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', borderRadius: 14, background: 'var(--bg2)', padding: '10px 12px' }}>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                          <Avatar name={p.nickname} size={36} avatar={p.avatar} />
                          <div style={{ flex: '1 1 190px', minWidth: 0 }}>
                            <div style={{ fontWeight: 900, fontSize: 14, color: 'var(--text)', overflowWrap: 'anywhere', lineHeight: 1.3 }}>{p.nickname}</div>
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 3, alignItems: 'center' }}>
                              <Marks p={p} />
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>{p.xp} XP this week, joined <When at={p.joinedAt} /></span>
                            </div>
                          </div>
                          <Link to={`/admin/users/${p.userId}`} style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--blueT)' }}>See person</Link>
                        </div>
                        {actions(p)}
                      </div>
                    ))}
                  </div>
                )}
              {people.length > shown && <div style={{ marginTop: 10 }}><Btn small onClick={() => setShown(n => n + PAGE)}>Show {Math.min(PAGE, people.length - shown)} more</Btn></div>}
            </>
          )}
      </section>

      <Card title="What you can do here">
        <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.7 }}>
          <li><strong>Reset name</strong> gives the student a plain name like "Learner 4821", closes the reports about them, and stops them changing it again for a week. Use it for a rude or misleading name.</li>
          <li><strong>Remove from league</strong> takes them off every board. They cannot leave and join again, and they see a short note. Use it for someone who keeps breaking the rules. Restore brings them back.</li>
          <li><strong>Dismiss reports</strong> closes the reports without doing anything, for a name that is fine.</li>
          <li>Other students only ever see a league name, a buddy picture and this week's XP. You can open the account behind a name with See person.</li>
          <li>Everything you do here is written to the history on the System screen.</li>
        </ul>
      </Card>
    </>
  )
}
